import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  BoardTopology,
  HarborState,
  HarborType,
  HexTile,
  LightingTheme,
  ResourceType,
} from '../../../shared/types';
import { HEX_RADIUS } from '../../../shared/hexTopology';
import {
  getHarmonizedContinentGroundColor,
  getSharedCoastalSkirtMaterial,
} from '../hexes/materials';
import { applyPainterlyPieceShader } from './housePieces';
import { buildSurroundingContinents } from './watercolorCoastlines';

export interface OceanAndAstrolabeHandle {
  group: THREE.Group;
  /**
   * Dynamically scales the Narrow Sea watercolor ocean, coastal shoreline ripples,
   * cartographic compass roses, and surrounding Westeros/Essos coastlines to fit
   * 19-hex (4p), 30-hex (5-6p), and 37-hex (7-8p) maps cleanly!
   */
  syncTopology(topology: BoardTopology): void;
  update(elapsedSec: number): void;
  setTheme(theme: LightingTheme): void;
  dispose(): void;
}

export const HARBOR_COURTYARD_GATE_LOCAL_N = 0.02;

export function getHarborCourtyardGatePos(
  edgeMidpoint: { x: number; z: number },
  outwardNormal: { x: number; z: number }
): { x: number; z: number } {
  return {
    x: edgeMidpoint.x + outwardNormal.x * HARBOR_COURTYARD_GATE_LOCAL_N,
    z: edgeMidpoint.z + outwardNormal.z * HARBOR_COURTYARD_GATE_LOCAL_N,
  };
}

export function computeTopologyOuterRadius(topology: BoardTopology): number {
  let maxR = 0;
  for (const h of topology.harborSlots) {
    const r = Math.hypot(h.oceanPos.x, h.oceanPos.z) + 0.92;
    if (r > maxR) maxR = r;
  }
  for (const v of topology.vertices) {
    const r = Math.hypot(v.pos.x, v.pos.z) + 1.35;
    if (r > maxR) maxR = r;
  }
  return Math.max(11.45, maxR);
}

export interface HarborsLayerHandle {
  group: THREE.Group;
  /** Lightweight invisible 3D hit colliders covering each Harbor medallion & moored Trade Galley (`userData.harborId`). */
  hitTargetsGroup: THREE.Group;
  /**
   * Rebuilds the 9-12 3D harbors whenever the board's harbor layout changes.
   * Embeds each harbor directly into its coastal hex via a biome-matched landward
   * embankment terrace, flanking cliff shoulders, and sheltered breakwater basin!
   */
  syncHarbors(
    harbors: HarborState[],
    topology: BoardTopology,
    coastalSurfaceY?: number,
    hexes?: Record<string, HexTile>
  ): void;
  /** Highlights hovered Harbor (rocking galley + glowing bezel) and subtly shimmers owned Harbors. */
  setInteractionState(
    hoveredHarborId: string | null,
    ownedHarborIds: ReadonlySet<string>
  ): void;
  /** Triggers expanding champagne-gold sea-ripple rings + moored Trade Galley surge & sail billow impulse! */
  triggerTradeSurge(harborId: string): void;
  /** World-space origin of the Harbor medallion badge for launching 3D Trade-Caravan light arcs. */
  getHarborAnchorPos(harborId: string): THREE.Vector3 | null;
  hasActiveVfx(): boolean;
  update(
    elapsedSec: number,
    camera?: THREE.Camera,
    dtSec?: number,
    badgeOpacity?: number
  ): void;
  setTheme(theme: LightingTheme): void;
  dispose(): void;
}

interface AnimatedHarborEntry {
  harborId: string;
  shipGroup: THREE.Group;
  sailMesh: THREE.Mesh;
  badgeGroup: THREE.Group;
  bezelMat: THREE.MeshPhysicalMaterial;
  anchorPos: THREE.Vector3;
  shipBasePos: THREE.Vector3;
  forwardDir: THREE.Vector2;
  baseShipY: number;
  baseBadgeY: number;
  phase: number;
  hoverAmount: number;
  surgeProgress: number; // 0..1 decaying trade wind impulse
}

interface SeaRippleEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  delay: number;
  duration: number;
  startR: number;
  endR: number;
}

// Calm Heirloom Antique Maritime Palette (zero loud rainbow harbor discs!)
const HARBOR_PALETTE: Record<
  HarborType,
  {
    accentHex: string;
    accentNum: number;
    darkHex: string;
    sailPrimary: string;
    sailStripe: string;
    ratioText: '3:1' | '2:1';
  }
> = {
  generic: {
    accentHex: '#8C734B',
    accentNum: 0x8c734b,
    darkHex: '#4A3C27',
    sailPrimary: '#E5DCC9',
    sailStripe: '#7A6342',
    ratioText: '3:1',
  },
  lumber: {
    accentHex: '#3D614B',
    accentNum: 0x3d614b,
    darkHex: '#233A2C',
    sailPrimary: '#E4DFD3',
    sailStripe: '#3D614B',
    ratioText: '2:1',
  },
  wool: {
    accentHex: '#5F7347',
    accentNum: 0x5f7347,
    darkHex: '#3A472B',
    sailPrimary: '#EBE6DA',
    sailStripe: '#687C50',
    ratioText: '2:1',
  },
  grain: {
    accentHex: '#9E7B3B',
    accentNum: 0x9e7b3b,
    darkHex: '#5C451C',
    sailPrimary: '#EFE6D2',
    sailStripe: '#A38040',
    ratioText: '2:1',
  },
  brick: {
    accentHex: '#964B38',
    accentNum: 0x964b38,
    darkHex: '#5C2A1E',
    sailPrimary: '#E8DDD0',
    sailStripe: '#964B38',
    ratioText: '2:1',
  },
  ore: {
    accentHex: '#4E5C70',
    accentNum: 0x4e5c70,
    darkHex: '#2B3542',
    sailPrimary: '#E2E4E8',
    sailStripe: '#4E5C70',
    ratioText: '2:1',
  },
};

// ============================================================================
// PROCEDURAL TEXTURES FOR HARBOR SAILS & MATTE PARCHMENT BADGES
// ============================================================================

type HarborStyleId =
  | 'lumber_white_harbor'
  | 'brick_dorne_lannisport'
  | 'wool_highgarden'
  | 'grain_oldtown_arbor'
  | 'ore_pyke_ironborn'
  | 'generic_braavos'
  | 'generic_kings_landing'
  | 'generic_pentos'
  | 'generic_driftmark';

const GENERIC_HARBOR_STYLES: readonly HarborStyleId[] = [
  'generic_braavos',
  'generic_kings_landing',
  'generic_pentos',
  'generic_driftmark',
];

function resolveHarborStyle(type: HarborType, genericSlotIdx: number): HarborStyleId {
  switch (type) {
    case 'lumber':
      return 'lumber_white_harbor';
    case 'brick':
      return 'brick_dorne_lannisport';
    case 'wool':
      return 'wool_highgarden';
    case 'grain':
      return 'grain_oldtown_arbor';
    case 'ore':
      return 'ore_pyke_ironborn';
    case 'generic':
    default:
      return GENERIC_HARBOR_STYLES[genericSlotIdx % GENERIC_HARBOR_STYLES.length];
  }
}

// Harmonious Concept Sheet 08 Aged Linen Sailcloth & Muted Natural Maritime Dyes (ZERO stark white / jet-black / neon red!)
const HARBOR_STYLE_SAIL_SPEC: Record<
  HarborStyleId,
  { primary: string; stripe: string; hem: string; accentNum: number; hullHex: number }
> = {
  lumber_white_harbor: {
    primary: '#EAE0CA',
    stripe: '#4E6B52',
    hem: '#5E4630',
    accentNum: 0x4c6b50,
    hullHex: 0x5c422a,
  },
  brick_dorne_lannisport: {
    primary: '#E8D9BE',
    stripe: '#B36345',
    hem: '#73422B',
    accentNum: 0xb06346,
    hullHex: 0x734b30,
  },
  wool_highgarden: {
    primary: '#ECE3CE',
    stripe: '#6C8456',
    hem: '#8F7A4D',
    accentNum: 0x627e4f,
    hullHex: 0x8c6e4c,
  },
  grain_oldtown_arbor: {
    primary: '#E9DEC4',
    stripe: '#99534B',
    hem: '#6E4C2E',
    accentNum: 0x9b753e,
    hullHex: 0x68482c,
  },
  ore_pyke_ironborn: {
    primary: '#DCD5C6',
    stripe: '#5C6974',
    hem: '#474B4E',
    accentNum: 0x5f6b75,
    hullHex: 0x52463a,
  },
  generic_braavos: {
    primary: '#E9DEC8',
    stripe: '#7A5476',
    hem: '#593D4F',
    accentNum: 0x765274,
    hullHex: 0x63452d,
  },
  generic_kings_landing: {
    primary: '#E8DEC6',
    stripe: '#9E4740',
    hem: '#6B3429',
    accentNum: 0x9c453e,
    hullHex: 0x634128,
  },
  generic_pentos: {
    primary: '#EDE2C8',
    stripe: '#4E7D82',
    hem: '#7B603F',
    accentNum: 0x4a7b80,
    hullHex: 0x755436,
  },
  generic_driftmark: {
    primary: '#E5DEC9',
    stripe: '#4C7A88',
    hem: '#3E5560',
    accentNum: 0x4b7988,
    hullHex: 0x594a3c,
  },
};

function createSailTexture(style: HarborStyleId): THREE.CanvasTexture {
  const pal = HARBOR_STYLE_SAIL_SPEC[style];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base woven sailcloth
    ctx.fillStyle = pal.primary;
    ctx.fillRect(0, 0, size, size);

    // Vertical heraldic maritime stripes or bespoke regional heraldry matching Concept Sheet 07
    if (style === 'generic_kings_landing') {
      // Panel 7: Iconic golden sunburst on royal crimson sail!
      ctx.fillStyle = '#E8BE4D';
      ctx.strokeStyle = '#6E2B14';
      ctx.lineWidth = 4;
      const cx = size * 0.5;
      const cy = size * 0.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a - 0.14) * 34, cy + Math.sin(a - 0.14) * 34);
        ctx.lineTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
        ctx.lineTo(cx + Math.cos(a + 0.14) * 34, cy + Math.sin(a + 0.14) * 34);
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (style === 'generic_driftmark') {
      // Panel 9: Velaryon silver seahorse crest on turquoise sail!
      ctx.strokeStyle = '#E6F0F6';
      ctx.fillStyle = '#E6F0F6';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(size * 0.52, size * 0.24);
      ctx.bezierCurveTo(size * 0.34, size * 0.34, size * 0.66, size * 0.54, size * 0.48, size * 0.72);
      ctx.bezierCurveTo(size * 0.38, size * 0.80, size * 0.58, size * 0.86, size * 0.60, size * 0.74);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(size * 0.55, size * 0.27, 16, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'brick_dorne_lannisport') {
      // Panel 2: Warm glowing saffron sun-flame across crimson Dornish lateen sail!
      const grad = ctx.createRadialGradient(size * 0.52, size * 0.52, 10, size * 0.52, size * 0.52, 92);
      grad.addColorStop(0, '#F5C453');
      grad.addColorStop(0.55, 'rgba(234, 155, 62, 0.72)');
      grad.addColorStop(1, 'rgba(194, 56, 47, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    } else if (style === 'generic_braavos') {
      // Panel 6: Rich royal Braavosi violet silk sail with subtle gold-brocade stripes
      ctx.fillStyle = 'rgba(223, 190, 116, 0.28)';
      ctx.fillRect(size * 0.12, 0, 16, size);
      ctx.fillRect(size * 0.82, 0, 16, size);
    } else {
      ctx.fillStyle = pal.stripe;
      const stripes = 5;
      const stripeW = size / (stripes * 2 - 1);
      for (let i = 1; i < stripes * 2 - 1; i += 2) {
        ctx.fillRect(i * stripeW, 0, stripeW, size);
      }
    }

    // Subtle canvas stitching & wind shading gradient
    const shade = ctx.createLinearGradient(0, 0, 0, size);
    shade.addColorStop(0, 'rgba(255,255,255,0.16)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);

    // Top & bottom hem borders
    ctx.fillStyle = pal.hem;
    ctx.fillRect(0, 0, size, 10);
    ctx.fillRect(0, size - 10, size, 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a crisp, 100% language-neutral vector emblem for each HarborType
 * so all 5 supported languages (zh-TW, zh-CN, en, ja, ko) read ports instantaneously!
 */
function drawHarborResourceEmblem(
  ctx: CanvasRenderingContext2D,
  type: HarborType,
  cx: number,
  cy: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  switch (type) {
    case 'generic': {
      // Royal Westeros 3-Pointed Crown & Astrolabe Star in Burnished Gold
      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 5;

      ctx.beginPath();
      ctx.moveTo(-64, 38);
      ctx.lineTo(-74, -26);
      ctx.lineTo(-32, 8);
      ctx.lineTo(0, -56);
      ctx.lineTo(32, 8);
      ctx.lineTo(74, -26);
      ctx.lineTo(64, 38);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, -58, 0, 44);
      grad.addColorStop(0, '#FDE047');
      grad.addColorStop(0.55, '#F59E0B');
      grad.addColorStop(1, '#B45309');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.stroke();

      // Crown jewels
      for (const jx of [-38, 0, 38]) {
        ctx.fillStyle = jx === 0 ? '#DC2626' : '#FEF3C7';
        ctx.beginPath();
        ctx.arc(jx, 20, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'lumber': {
      // Crisp Layered Northern Pine / Timber Tree Silhouette
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-13, 28, 26, 34);

      const tiers = [
        { yTop: -68, yBot: -10, halfW: 44 },
        { yTop: -34, yBot: 16, halfW: 58 },
        { yTop: -4, yBot: 38, halfW: 70 },
      ];
      const treeGrad = ctx.createLinearGradient(0, -68, 0, 40);
      treeGrad.addColorStop(0, '#22C55E');
      treeGrad.addColorStop(1, '#14532D');

      for (const t of tiers) {
        ctx.fillStyle = treeGrad;
        ctx.strokeStyle = '#052E16';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(0, t.yTop);
        ctx.lineTo(t.halfW, t.yBot);
        ctx.lineTo(-t.halfW, t.yBot);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'wool': {
      // Heraldic Fluffy Fleece Cloud Emblem with Pasture Green Rim
      const puffs = [
        { x: -34, y: 8, r: 28 },
        { x: 34, y: 8, r: 28 },
        { x: -22, y: -22, r: 30 },
        { x: 22, y: -22, r: 30 },
        { x: 0, y: -32, r: 33 },
        { x: 0, y: 14, r: 32 },
      ];
      // Outer dark-green silhouette stroke
      ctx.fillStyle = '#365314';
      for (const p of puffs) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cream-ivory fleece puffs
      const woolGrad = ctx.createRadialGradient(-10, -24, 8, 0, 0, 68);
      woolGrad.addColorStop(0, '#FFFFFF');
      woolGrad.addColorStop(0.7, '#F1F5F9');
      woolGrad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = woolGrad;
      for (const p of puffs) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle fleece curl arcs
      ctx.strokeStyle = '#65A30D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-14, -8, 12, 0.3, Math.PI * 1.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, -6, 12, -0.3, Math.PI * 1.1);
      ctx.stroke();
      break;
    }

    case 'grain': {
      // Symmetrical Golden Wheat Sheaf
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 56);
      ctx.lineTo(0, -56);
      ctx.stroke();

      const grainGrad = ctx.createLinearGradient(0, -60, 0, 40);
      grainGrad.addColorStop(0, '#FEF08A');
      grainGrad.addColorStop(0.5, '#F59E0B');
      grainGrad.addColorStop(1, '#B45309');

      // Central top kernel
      ctx.fillStyle = grainGrad;
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, -52, 11, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4 pairs of angled golden wheat kernels
      for (let row = 0; row < 4; row++) {
        const ky = -28 + row * 21;
        for (const side of [-1, 1] as const) {
          ctx.save();
          ctx.translate(side * 20, ky);
          ctx.rotate(side * 0.52);
          ctx.fillStyle = grainGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, 10.5, 21, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      break;
    }

    case 'brick': {
      // Staggered 3-Course Fired Red-Clay Masonry Bricks
      const brickGrad = ctx.createLinearGradient(0, -48, 0, 46);
      brickGrad.addColorStop(0, '#EF4444');
      brickGrad.addColorStop(1, '#991B1B');

      const drawBrick = (x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = brickGrad;
        ctx.strokeStyle = '#450A0A';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 5);
        ctx.fill();
        ctx.stroke();
      };

      // Top course (2 bricks)
      drawBrick(-54, -48, 50, 26);
      drawBrick(4, -48, 50, 26);
      // Middle course (staggered 3 bricks)
      drawBrick(-72, -14, 42, 26);
      drawBrick(-22, -14, 44, 26);
      drawBrick(30, -14, 42, 26);
      // Bottom course (2 bricks)
      drawBrick(-54, 20, 50, 26);
      drawBrick(4, 20, 50, 26);
      break;
    }

    case 'ore': {
      // Faceted Dragonglass & Silver-Iron Crystal Cluster
      const facets = [
        { pts: [[-54, 42], [-28, -28], [-2, 42]], fill: '#475569' },
        { pts: [[2, 42], [32, -34], [58, 42]], fill: '#334155' },
        { pts: [[-32, 44], [0, -64], [32, 44]], fill: '#6366F1' },
        { pts: [[0, -64], [32, 44], [4, 44]], fill: '#93C5FD' },
      ];
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      for (const f of facets) {
        ctx.fillStyle = f.fill;
        ctx.beginPath();
        f.pts.forEach(([px, py], i) => {
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

// Module-level global texture caches shared across all harbors & remounts (6 badges + 9 styled sails!)
const globalHarborBadgeTextures = new Map<HarborType, THREE.CanvasTexture>();
const globalHarborSailTextures = new Map<HarborStyleId, THREE.CanvasTexture>();

function getCachedHarborSailTexture(style: HarborStyleId): THREE.CanvasTexture {
  let tex = globalHarborSailTextures.get(style);
  if (!tex) {
    tex = createSailTexture(style);
    globalHarborSailTextures.set(style, tex);
  }
  return tex;
}

function getCachedHarborBadgeTexture(type: HarborType): THREE.CanvasTexture {
  let tex = globalHarborBadgeTextures.get(type);
  if (!tex) {
    tex = createHarborMedallionTexture(type);
    globalHarborBadgeTextures.set(type, tex);
  }
  return tex;
}

function createHarborMedallionTexture(type: HarborType): THREE.CanvasTexture {
  const pal = HARBOR_PALETTE[type];
  const w = 384;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Weathered antique-parchment & carved-bronze Harbor Quay Signpost plaque (ZERO giant round ground sticker!)
    ctx.fillStyle = '#6B5538';
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#E7D9BA');
    grad.addColorStop(0.55, '#DAC9A5');
    grad.addColorStop(1, '#C7B28B');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 14, w - 28, h - 28);

    // Subtle hand-stippled parchment grain
    let seed = type.charCodeAt(0) * 101 + 19;
    for (let i = 0; i < 90; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const sx = 18 + (seed % (w - 36));
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const sy = 18 + (seed % (h - 36));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(105, 84, 54, 0.08)' : 'rgba(250, 240, 218, 0.1)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2 + (seed % 5), 0, Math.PI * 2);
      ctx.fill();
    }

    // Muted resource-tinted double-line signpost border + 4 tiny antique bronze corner studs
    ctx.strokeStyle = pal.accentHex;
    ctx.lineWidth = 7;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.strokeStyle = 'rgba(54, 40, 24, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(32, 32, w - 64, h - 64);

    ctx.fillStyle = '#6B5538';
    for (const [bx, by] of [
      [34, 34],
      [w - 34, 34],
      [34, h - 34],
      [w - 34, h - 34],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp language-neutral engraved resource glyph in upper half
    ctx.save();
    ctx.translate(w * 0.5, 108);
    ctx.scale(0.84, 0.84);
    drawHarborResourceEmblem(ctx, type, 0, 0);
    ctx.restore();

    // Fine warm-sepia rule separating glyph and ratio
    ctx.strokeStyle = 'rgba(56, 42, 26, 0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 178);
    ctx.lineTo(w - 64, 178);
    ctx.stroke();

    // Heavy crisp deep-sepia ratio numeral ("3:1" or "2:1")
    ctx.font = '900 116px Cinzel, "Cormorant Garamond", Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(40, 28, 16, 0.24)';
    ctx.strokeText(pal.ratioText, w * 0.5, 242);
    ctx.fillStyle = '#241A10';
    ctx.fillText(pal.ratioText, w * 0.5, 242);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.userData = { ...(tex.userData || {}), sharpText: true };
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 1. HAND-PAINTED WATERCOLOR CARTOGRAPHIC NARROW SEA & SURROUNDING COASTLINES
// ============================================================================

const NARROW_SEA_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const NARROW_SEA_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uCoastRadius;
  uniform float uBoardOuterRadius;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uRippleColor;
  uniform vec3 uChartInkColor;
  uniform float uChartAlpha;
  uniform vec3 uSunDir;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Soft wet-on-wet multi-octave watercolor pigment pooling (ZERO blobby CGI rings!)
  float watercolorWash(vec2 p) {
    float n1 = vnoise(p * 0.14);
    float n2 = vnoise(p * 0.29 + vec2(4.7, -2.3));
    float n3 = vnoise(p * 0.62 - vec2(1.9, 6.1));
    return n1 * 0.54 + n2 * 0.30 + n3 * 0.16;
  }

  // Crisp antique-atlas 8-point mariner Compass Rose + 16 hairline radiating rhumb lines
  float evalCompassRose(vec2 p, vec2 center, float roseR) {
    vec2 d = p - center;
    float r = length(d);
    float ang = atan(d.y, d.x);

    // 16 fine radiating rhumb lines extending gracefully across the watercolor sea
    float rhumbAngle = abs(sin(ang * 8.0));
    float rhumbWidth = 0.014 / max(0.32, r / roseR);
    float rhumbLine = 1.0 - smoothstep(0.0, rhumbWidth, rhumbAngle);
    float rhumbFade =
      smoothstep(roseR * 0.84, roseR * 1.18, r) *
      (1.0 - smoothstep(roseR * 3.0, roseR * 8.0, r));

    // Crisp double dial rings around the compass medallion
    float ringOuter = 1.0 - smoothstep(0.0, roseR * 0.048, abs(r - roseR));
    float ringInner = 1.0 - smoothstep(0.0, roseR * 0.04, abs(r - roseR * 0.76));

    // Crisp 8-point mariner star (4 cardinal + 4 intercardinal needles)
    float cardStar = pow(max(0.0001, abs(cos(ang * 2.0))), 16.0);
    float interStar = pow(max(0.0001, abs(sin(ang * 2.0))), 18.0);
    float starR = mix(roseR * 0.20, roseR * 1.14, cardStar) + interStar * roseR * 0.58;
    float starFill =
      (1.0 - smoothstep(starR - roseR * 0.036, starR + roseR * 0.036, r)) *
      (0.42 + 0.58 * step(0.0, sin(ang * 4.0)));
    float starEdge = 1.0 - smoothstep(0.0, roseR * 0.048, abs(r - starR));

    float medallion = max(max(ringOuter, ringInner) * 0.92, max(starFill * 0.7, starEdge * 0.98));
    return clamp(max(medallion, rhumbLine * rhumbFade * 0.65), 0.0, 1.0);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float distCenter = length(p);

    // 1. Soft Hand-Painted Watercolor Sea Pigment Bathymetry (#72A3B8 -> #55869F -> #3E6C85 Day)
    float wash = watercolorWash(p + vec2(uTime * 0.04, -uTime * 0.03));
    float washVar = (wash - 0.5) * 0.24;

    float shoalT = smoothstep(uCoastRadius * 0.75, uBoardOuterRadius * 1.28, distCenter);
    float deepT = smoothstep(uBoardOuterRadius * 1.15, uBoardOuterRadius * 2.8, distCenter);
    vec3 color = mix(uShallowColor, uMidColor, clamp(shoalT + washVar * 0.65, 0.0, 1.0));
    color = mix(color, uDeepColor, clamp(deepT + washVar * 0.45, 0.0, 1.0));

    // Wet-on-wet translucent watercolor pigment cloud modulation (organic painterly brush depth)
    color *= (1.0 + washVar * 0.55);

    // Subtle cold-pressed cotton watercolor paper grain across the entire sea
    float paperTooth =
      (vnoise(p * 3.8) * 0.55 + vnoise(p * 9.5 + vec2(3.1, 7.4)) * 0.45 - 0.5) * 0.048;
    color *= (1.0 + paperTooth);

    // 2. Delicate Hand-Drawn Horizontal Nautical Wave-Hatch Dashes (subtle atlas sea texture)
    vec2 waveCell = vec2(p.x * 0.52 + uTime * 0.06, p.y * 1.45);
    float rowNoise = hash21(vec2(floor(waveCell.y), floor(waveCell.x * 0.45)));
    float dashY = abs(fract(waveCell.y) - 0.5);
    float dashX = sin(waveCell.x * 3.14159 + rowNoise * 6.28318);
    float waveStroke =
      (1.0 - smoothstep(0.02, 0.095, dashY)) *
      smoothstep(0.58, 0.94, dashX) *
      step(0.52, rowNoise);
    float openSeaMask = smoothstep(uCoastRadius * 0.92, uCoastRadius * 1.18, distCenter);
    color = mix(color, uRippleColor, waveStroke * openSeaMask * 0.13);

    // 3. Crisp Fine Concentric Cartographic Shoreline Ripple Contour Lines around the Westeros Island!
    //    (Replaces thick fuzzy white foam rings with authentic hand-drawn antique map contour strokes!)
    float angCoast = atan(p.y, p.x);
    float organicShore =
      uCoastRadius * 0.97 +
      0.24 * sin(angCoast * 6.0 + 0.35) +
      0.11 * cos(angCoast * 12.0 - 0.8) +
      0.032 * sin(uTime * 1.15 + angCoast * 3.0);
    float dShore = distCenter - organicShore;
    float line1 = (1.0 - smoothstep(0.0, 0.048, abs(dShore - 0.16))) * 0.52;
    float line2 = (1.0 - smoothstep(0.0, 0.044, abs(dShore - 0.62))) * 0.34;
    float line3 = (1.0 - smoothstep(0.0, 0.04, abs(dShore - 1.12))) * 0.18;
    float islandRipples = clamp(max(line1, max(line2, line3)), 0.0, 0.56);
    color = mix(color, uRippleColor, islandRipples);

    // 4. Crisp 8-Point Cartographic Compass Roses & Fine Sepia-Ink Rhumb Lines in Open Narrow Sea!
    float seaChartMask =
      smoothstep(uBoardOuterRadius * 0.96, uBoardOuterRadius * 1.08, distCenter) *
      (1.0 - smoothstep(uBoardOuterRadius * 2.9, uBoardOuterRadius * 4.5, distCenter));
    if (seaChartMask > 0.001) {
      float roseR = uBoardOuterRadius * 0.125;
      float rx = uBoardOuterRadius * 0.94;
      float rz = uBoardOuterRadius * 0.84;
      float cNE = evalCompassRose(p, vec2(rx, -rz), roseR);
      float cSE = evalCompassRose(p, vec2(rx, rz), roseR);
      float cSW = evalCompassRose(p, vec2(-rx, rz), roseR);
      float cNW = evalCompassRose(p, vec2(-rx, -rz), roseR);
      float trackR = length(vec2(rx, rz));
      float trackArc = (1.0 - smoothstep(0.0, uBoardOuterRadius * 0.0042, abs(distCenter - trackR))) * 0.45;
      float chartInk = clamp(max(max(max(cNE, cSE), max(cSW, cNW)), trackArc), 0.0, 1.0);
      color = mix(color, uChartInkColor, chartInk * seaChartMask * uChartAlpha);
    }

    // 5. Gentle sunlit / moonlit watercolor surface sheen (soft broad atmospheric light, zero plastic glare)
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float softSheen = pow(max(H.y, 0.0), 18.0) * 0.065;
    color += uRippleColor * softSheen;

    // Seamless distant horizon blend well beyond surrounding continents into sky dome
    float fogFactor = smoothstep(uBoardOuterRadius * 2.5, uBoardOuterRadius * 5.6, distCenter);
    color = mix(color, uHorizonColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// ATMOSPHERIC COASTAL HORIZON SKY DOME (1 Draw Call, 0 Texture VRAM — Zero White Fog Wall!)
// ============================================================================

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vLocalDir;

  void main() {
    vLocalDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  precision mediump float;

  uniform vec3 uHorizonColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonSheen;

  varying vec3 vLocalDir;

  void main() {
    float y = vLocalDir.y;
    float h = clamp(y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenithColor, smoothstep(0.20, 0.80, h));
    float mistBand = exp(-pow(max(y, 0.0) / 0.085, 2.0)) * smoothstep(-0.06, 0.01, y);
    col += uHorizonSheen * mistBand;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createOceanAndAstrolabe(
  hexRadius: number = HEX_RADIUS
): OceanAndAstrolabeHandle {
  const group = new THREE.Group();
  group.name = 'NarrowSeaAndCoastlines';

  const scale = hexRadius / 2.2;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Live Hand-Painted Watercolor Cartographic Narrow Sea ---
  const oceanUniforms = {
    uTime: { value: 0 },
    uCoastRadius: { value: 9.6 * scale },
    uBoardOuterRadius: { value: 11.45 * scale },
    uShallowColor: { value: new THREE.Color(0x72a3b8) },
    uMidColor: { value: new THREE.Color(0x55869f) },
    uDeepColor: { value: new THREE.Color(0x3e6c85) },
    uHorizonColor: { value: new THREE.Color(0x3d6880) },
    uRippleColor: { value: new THREE.Color(0xf3eee0) },
    uChartInkColor: { value: new THREE.Color(0x1b2b38) },
    uChartAlpha: { value: 0.23 },
    uSunDir: { value: new THREE.Vector3(22, 20, 13.5).normalize() },
  };

  const waterMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: NARROW_SEA_VERT,
      fragmentShader: NARROW_SEA_FRAG,
      uniforms: oceanUniforms,
      depthWrite: true,
    })
  );

  const waterMesh = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(135 * scale, 84)),
    waterMat
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.125;
  group.add(waterMesh);

  // --- Atmospheric Coastal Horizon Sky Dome (serene watercolor horizon seamlessly matching Narrow Sea!) ---
  const skyUniforms = {
    uHorizonColor: { value: new THREE.Color(0x3d6880) },
    uMidSkyColor: { value: new THREE.Color(0x325a71) },
    uZenithColor: { value: new THREE.Color(0x27495e) },
    uHorizonSheen: { value: new THREE.Color(0x243e4f) },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  const skyDomeMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(148 * scale, 24, 16)),
    skyMat
  );
  skyDomeMesh.name = 'CoastalAtmosphereSkyDome';
  skyDomeMesh.renderOrder = -10;
  group.add(skyDomeMesh);

  // --- Surrounding Hand-Painted Watercolor Westeros & Essos Coastlines + Stepstones Islets (#274) ---
  const surroundingContinents = buildSurroundingContinents(scale);
  group.add(surroundingContinents.group);

  const syncTopology = (topology: BoardTopology) => {
    const boardOuterR = computeTopologyOuterRadius(topology);
    const refBoardR = 11.45 * scale;
    const coastScale = boardOuterR / refBoardR;

    let maxCoastR = 9.6 * scale;
    for (const v of topology.vertices) {
      const vr = Math.hypot(v.pos.x, v.pos.z);
      if (vr > maxCoastR) maxCoastR = vr;
    }
    oceanUniforms.uCoastRadius.value = maxCoastR;
    oceanUniforms.uBoardOuterRadius.value = boardOuterR;

    const seaScale = Math.max(1, coastScale * 1.15);
    waterMesh.scale.set(seaScale, seaScale, 1);
    skyDomeMesh.scale.setScalar(Math.max(1, coastScale));
    // Dynamically frame all surrounding landmasses >= boardOuterR + 4.8 outside all 9-12 Harbors on 4P/6P/8P!
    surroundingContinents.group.scale.set(
      coastScale,
      Math.min(1.18, Math.max(0.94, coastScale * 0.96)),
      coastScale
    );
  };

  const setTheme = (theme: LightingTheme) => {
    const isNight = theme === 'obsidian-night';
    if (isNight) {
      // Luminous Moonlit Sapphire Watercolor Sea seamlessly meeting #102036 sky dome
      oceanUniforms.uShallowColor.value.setHex(0x2b557c);
      oceanUniforms.uMidColor.value.setHex(0x1b3a5c);
      oceanUniforms.uDeepColor.value.setHex(0x122742);
      oceanUniforms.uHorizonColor.value.setHex(0x102036);
      oceanUniforms.uRippleColor.value.setHex(0xbdd9ed);
      oceanUniforms.uChartInkColor.value.setHex(0x7ca2ca);
      oceanUniforms.uChartAlpha.value = 0.19;
      oceanUniforms.uSunDir.value.set(18, 20, 14).normalize();

      skyUniforms.uHorizonColor.value.setHex(0x102036);
      skyUniforms.uMidSkyColor.value.setHex(0x0b1729);
      skyUniforms.uZenithColor.value.setHex(0x07101e);
      skyUniforms.uHorizonSheen.value.setHex(0x0a182b);
    } else {
      // Luminous Sunlit Watercolor Cartographic Sea matching ui_concept_01 & ui_concept_02!
      oceanUniforms.uShallowColor.value.setHex(0x72a3b8);
      oceanUniforms.uMidColor.value.setHex(0x55869f);
      oceanUniforms.uDeepColor.value.setHex(0x3e6c85);
      oceanUniforms.uHorizonColor.value.setHex(0x3d6880);
      oceanUniforms.uRippleColor.value.setHex(0xf3eee0);
      oceanUniforms.uChartInkColor.value.setHex(0x1b2b38);
      oceanUniforms.uChartAlpha.value = 0.23;
      oceanUniforms.uSunDir.value.set(22, 20, 13.5).normalize();

      skyUniforms.uHorizonColor.value.setHex(0x3d6880);
      skyUniforms.uMidSkyColor.value.setHex(0x325a71);
      skyUniforms.uZenithColor.value.setHex(0x27495e);
      skyUniforms.uHorizonSheen.value.setHex(0x243e4f);
    }
    surroundingContinents.setTheme(isNight);
  };

  const update = (elapsedSec: number) => {
    oceanUniforms.uTime.value = elapsedSec;
    surroundingContinents.update(elapsedSec);
  };

  const dispose = () => {
    surroundingContinents.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  };

  return {
    group,
    syncTopology,
    update,
    setTheme,
    dispose,
  };
}

// ============================================================================
// 2. 9 DETAILED 3D WESTEROS HARBORS (TWIN VERTEX JETTIES + GALLEY + 3D BADGE)
// ============================================================================

export function createHarborsLayer(): HarborsLayerHandle {
  const group = new THREE.Group();
  group.name = 'WesterosHarborsLayer';

  const hitTargetsGroup = new THREE.Group();
  hitTargetsGroup.name = 'HarborHitTargetsLayer';

  const rippleGroup = new THREE.Group();
  rippleGroup.name = 'HarborSeaRipplesLayer';
  group.add(rippleGroup);

  const sharedRippleGeo = new THREE.RingGeometry(0.76, 1.0, 36);
  sharedRippleGeo.rotateX(-Math.PI / 2);

  // Concept Sheet 08 Cohesive Hand-Inked Storybook Stone, Plaster & Timber Harbor Palette (#421):
  // ZERO hospital white, ZERO jet-black plastic, ZERO fire-engine red — strictly reusing the 3 cached piece shader keys!
  const oakPlankMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a5c42, // Weathered oak piers, beams & medieval wooden cranes
    roughness: 0.78,
    metalness: 0.02,
    clearcoat: 0.04,
  });
  const darkPineMat = new THREE.MeshStandardMaterial({
    color: 0x624831,
    roughness: 0.84,
    metalness: 0.02,
  });
  const wetPilingMat = new THREE.MeshStandardMaterial({
    color: 0x523b27,
    roughness: 0.86,
    metalness: 0.03,
  });
  const coastalStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfc0a0, // Warm weathered sandstone (Concept Sheet 08 hero harbor masonry!)
    roughness: 0.84,
    metalness: 0.02,
  });
  const redSandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9bc8e, // Warm sun-baked ochre sandstone (Sunspear — NEVER bright red!)
    roughness: 0.84,
    metalness: 0.02,
  });
  const terracottaBrickMat = new THREE.MeshStandardMaterial({
    color: 0xb3684b, // Muted storybook terracotta clay roofs & trim
    roughness: 0.8,
    metalness: 0.02,
  });
  const marbleStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6c6a4, // Warm honey limestone (Oldtown/Braavos/KL/Highgarden — NEVER hospital white!)
    roughness: 0.8,
    metalness: 0.02,
  });
  const ochreStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd4b686,
    roughness: 0.82,
    metalness: 0.02,
  });
  const basaltStoneMat = new THREE.MeshStandardMaterial({
    color: 0x8e8d86, // Weathered mossy northern granite (Pyke/White Harbor — NEVER jet-black #111!)
    roughness: 0.84,
    metalness: 0.04,
  });
  const seaStoneMat = new THREE.MeshStandardMaterial({
    color: 0x7e8380, // Weathered coastal sea-granite (Driftmark)
    roughness: 0.84,
    metalness: 0.04,
  });
  const plasterWallMat = new THREE.MeshStandardMaterial({
    color: 0xeae0c8, // Warm cream lime-plaster harbor warehouses & cottages
    roughness: 0.82,
    metalness: 0.0,
  });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    color: 0x68747e, // Muted weathered harbor slate pitched roofs
    roughness: 0.78,
    metalness: 0.03,
  });
  const cedarRoofMat = new THREE.MeshStandardMaterial({
    color: 0x8e6b4d, // Warm weathered timber-cedar pitched roofs
    roughness: 0.82,
    metalness: 0.02,
  });
  const ironDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4b4a48, // Matte forged wrought iron
    roughness: 0.5,
    metalness: 0.68,
  });
  const woolCreamMat = new THREE.MeshStandardMaterial({
    color: 0xeee5cf,
    roughness: 0.88,
    metalness: 0.0,
  });
  const burlapMat = new THREE.MeshStandardMaterial({
    color: 0xc9b183,
    roughness: 0.88,
    metalness: 0.0,
  });
  const hullTimberMat = new THREE.MeshPhysicalMaterial({
    color: 0x63452c,
    roughness: 0.74,
    metalness: 0.04,
    clearcoat: 0.06,
  });
  const deckTimberMat = new THREE.MeshStandardMaterial({
    color: 0x9b754c,
    roughness: 0.78,
  });
  // Satin antique-bronze signpost frame & maritime fittings
  const brassMedallionMat = new THREE.MeshPhysicalMaterial({
    color: 0x8f774f,
    metalness: 0.76,
    roughness: 0.34,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
  });
  // Warm sunlit stratified sandstone-taupe coastal cliff boulders & olive-sage scrub (reuses 'stone' key!)
  const cliffBoulderMat = new THREE.MeshStandardMaterial({
    color: 0xb9a684,
    roughness: 0.88,
    metalness: 0.01,
  });
  const coastalMossMat = new THREE.MeshStandardMaterial({
    color: 0x769250,
    roughness: 0.88,
    metalness: 0.0,
  });
  const cobbleRoadMat = new THREE.MeshStandardMaterial({
    color: 0xd6c6a4,
    roughness: 0.86,
    metalness: 0.0,
  });

  // Unify Harbor piers, quays, warehouses, boulders, moored vessels & bronze fittings into the exact 3-key shader!
  for (const m of [
    oakPlankMat,
    darkPineMat,
    wetPilingMat,
    coastalStoneMat,
    redSandstoneMat,
    terracottaBrickMat,
    marbleStoneMat,
    ochreStoneMat,
    basaltStoneMat,
    seaStoneMat,
    plasterWallMat,
    slateRoofMat,
    cedarRoofMat,
    woolCreamMat,
    burlapMat,
    hullTimberMat,
    deckTimberMat,
    cliffBoulderMat,
    coastalMossMat,
    cobbleRoadMat,
  ]) {
    applyPainterlyPieceShader(m, 'stone');
  }
  applyPainterlyPieceShader(ironDarkMat, 'metal');
  applyPainterlyPieceShader(brassMedallionMat, 'metal');

  const basinWaterMat = new THREE.MeshBasicMaterial({
    color: 0x76cac4,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  const extraStaticMats: THREE.Material[] = [
    darkPineMat,
    redSandstoneMat,
    terracottaBrickMat,
    marbleStoneMat,
    ochreStoneMat,
    basaltStoneMat,
    seaStoneMat,
    plasterWallMat,
    slateRoofMat,
    cedarRoofMat,
    ironDarkMat,
    woolCreamMat,
    burlapMat,
    cliffBoulderMat,
    coastalMossMat,
    cobbleRoadMat,
    basinWaterMat,
  ];

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.0,
    roughness: 0.18,
  });

  const badgeFaceMats = new Map<HarborType, THREE.MeshStandardMaterial>();
  const sailMats = new Map<HarborStyleId, THREE.MeshStandardMaterial>();
  const styleAccentMats = new Map<HarborStyleId, THREE.MeshPhysicalMaterial>();
  const styleHullMats = new Map<HarborStyleId, THREE.MeshStandardMaterial>();

  const getBadgeFaceMat = (type: HarborType): THREE.MeshStandardMaterial => {
    const existing = badgeFaceMats.get(type);
    if (existing) return existing;
    const tex = getCachedHarborBadgeTexture(type);
    // Pure matte ceramic/parchment tabletop seal (roughness: 0.95, clearcoat: 0, envMapIntensity: 0.14)
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.14,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.0,
    });
    badgeFaceMats.set(type, mat);
    return mat;
  };

  const getSailMat = (style: HarborStyleId): THREE.MeshStandardMaterial => {
    const existing = sailMats.get(style);
    if (existing) return existing;
    const tex = getCachedHarborSailTexture(style);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    applyPainterlyPieceShader(mat, 'stone');
    sailMats.set(style, mat);
    return mat;
  };

  const getStyleAccentMat = (style: HarborStyleId): THREE.MeshPhysicalMaterial => {
    const existing = styleAccentMats.get(style);
    if (existing) return existing;
    const mat = new THREE.MeshPhysicalMaterial({
      color: HARBOR_STYLE_SAIL_SPEC[style].accentNum,
      roughness: 0.44,
      metalness: 0.16,
      clearcoat: 0.32,
    });
    applyPainterlyPieceShader(mat, 'enamel');
    styleAccentMats.set(style, mat);
    return mat;
  };

  const getStyleHullMat = (style: HarborStyleId): THREE.MeshStandardMaterial => {
    const existing = styleHullMats.get(style);
    if (existing) return existing;
    const mat = new THREE.MeshStandardMaterial({
      color: HARBOR_STYLE_SAIL_SPEC[style].hullHex,
      roughness: 0.72,
      metalness: 0.05,
    });
    applyPainterlyPieceShader(mat, 'stone');
    styleHullMats.set(style, mat);
    return mat;
  };

  let dynamicGeometries: THREE.BufferGeometry[] = [];
  let dynamicMaterials: THREE.Material[] = [];
  let harborEntries: AnimatedHarborEntry[] = [];
  const harborById = new Map<string, AnimatedHarborEntry>();
  const activeRipples: SeaRippleEntry[] = [];
  let hoveredHarborId: string | null = null;
  let ownedHarborIds: ReadonlySet<string> = new Set();
  let currentBadgeOpacity = 1.0;
  let lastElapsedSec = 0;
  let lastHarborSignature = '';

  const trackDynamicGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    dynamicGeometries.push(g);
    return g;
  };
  const trackDynamicMat = <T extends THREE.Material>(m: T): T => {
    dynamicMaterials.push(m);
    return m;
  };

  const clearDynamicHarbors = () => {
    for (let i = group.children.length - 1; i >= 0; i--) {
      const child = group.children[i];
      if (child !== rippleGroup) {
        group.remove(child);
      }
    }
    while (hitTargetsGroup.children.length > 0) {
      hitTargetsGroup.remove(hitTargetsGroup.children[0]);
    }
    for (const g of dynamicGeometries) {
      g.dispose();
    }
    for (const m of dynamicMaterials) {
      m.dispose();
    }
    dynamicGeometries = [];
    dynamicMaterials = [];
    harborEntries = [];
    harborById.clear();
  };

  const spawnSeaRipple = (
    x: number,
    z: number,
    delay: number,
    startR: number,
    endR: number,
    duration: number
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf5dfb0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sharedRippleGeo, mat);
    mesh.position.set(x, -0.095, z);
    mesh.scale.setScalar(startR);
    mesh.renderOrder = 3;
    rippleGroup.add(mesh);
    activeRipples.push({ mesh, mat, age: 0, delay, duration, startR, endR });
  };

  // Sweeping billowed triangular lateen sail geometry (for Dornish Dhow & Pentoshi Xebec!)
  const createBillowedLateenSailGeo = (length: number, peakH: number): THREE.BufferGeometry => {
    const uSegs = 6;
    const vSegs = 4;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs; // 0 = foot, 1 = diagonal yard edge
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs; // 0 = forward tack (-X), 1 = aft clew/peak (+X)
        const x = (u - 0.5) * length;
        const maxY = u * peakH;
        const y = v * maxY;
        const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * (length * 0.14);
        positions.push(x, y, belly);
        uvs.push(u, v);
      }
    }
    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const a = iv * (uSegs + 1) + iu;
        const b = a + 1;
        const c = a + (uSegs + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackDynamicGeo(geo);
  };

  interface SharedHarborPropGeos {
    logGeo: THREE.BufferGeometry;
    baleGeo: THREE.BufferGeometry;
    sackGeo: THREE.BufferGeometry;
    caskGeo: THREE.BufferGeometry;
    crateGeo: THREE.BufferGeometry;
    brickGeo: THREE.BufferGeometry;
    shieldGeo: THREE.BufferGeometry;
    oarGeo: THREE.BufferGeometry;
    pilingGeo: THREE.BufferGeometry;
    bollardGeo: THREE.BufferGeometry;
    bollardRingGeo: THREE.BufferGeometry;
    embracingBasinGeo: THREE.BufferGeometry;
    embracingCopingGeo: THREE.BufferGeometry;
    embracingTimberDeckGeo: THREE.BufferGeometry;
    curvedHorseshoeBasinGeo: THREE.BufferGeometry;
    curvedHorseshoeCopingGeo: THREE.BufferGeometry;
    basinWaterGeo: THREE.BufferGeometry;
    gableRoofGeo: THREE.BufferGeometry;
    unitBoxGeo: THREE.BufferGeometry;
    unitCylGeo: THREE.BufferGeometry;
    unitConeGeo: THREE.BufferGeometry;
    boulderGeo: THREE.BufferGeometry;
    lanternGeo: THREE.BufferGeometry;
    pennantGeo: THREE.BufferGeometry;
    squareSailGeo: THREE.BufferGeometry;
    smallSquareSailGeo: THREE.BufferGeometry;
    baseHullGeo: THREE.BufferGeometry;
    baseDeckGeo: THREE.BufferGeometry;
    merlonGeo: THREE.BufferGeometry;
    arcadePillarGeo: THREE.BufferGeometry;
    arcadeArchGeo: THREE.BufferGeometry;
    sunspearArchGeo: THREE.BufferGeometry;
    braavosArchGeo: THREE.BufferGeometry;
  }

  const smoothstep01 = (edge0: number, edge1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  /**
   * Builds Concept Sheet 08 Land-Fused Harbor Coastal Terrace & Flanking Cliff Shoulders (#391):
   * - Spans inland n = -0.42 through seaward quay wall n = +0.52 across t = -1.32..+1.32 so there is
   *   ZERO blue-water gap behind ANY Harbor!
   * - Stays strictly flat walk-on coastal terrace (y = 0.0425) within r < 0.52 of coastal Settlement
   *   vertices v0/v1 = (0, ±1.10), letting coastal Settlements & Cities rest cleanly on sunlit land!
   * - Sweeps outward on BOTH flanks (|t| ∈ [0.88, 1.44], n ∈ [0.42, 1.02]) into grass-topped stratified
   *   coastal cliff headlands & golden sandy cove skirts plunging down to seabed y = -0.365!
   * - Keeps the inner sheltered harbor basin (n >= 0.62, |t| <= 0.76) 100% open turquoise water!
   */
  const buildHarborLandwardTerraceGeo = (
    topColor: THREE.Color,
    cliffColor: THREE.Color,
    beachColor: THREE.Color,
    seed: number
  ): THREE.BufferGeometry => {
    const NU = 20;
    const NV = 6; // 7 rows (0..6)
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const cobbleCol = new THREE.Color(0xd8cab0);
    const wetBedCol = new THREE.Color(0x636154);
    const tmpCol = new THREE.Color();

    for (let iv = 0; iv <= NV; iv++) {
      for (let iu = 0; iu <= NU; iu++) {
        const u = iu / NU;
        const s = u * 2 - 1; // -1..+1
        const tBase = s * 1.32;
        const absT = Math.abs(tBase);
        const signT = tBase < 0 ? -1 : 1;

        // 0 across central harbor basin pocket (|t| <= 0.76), ramping smoothly to 1 on outer cliff flanks!
        const shoulderW = smoothstep01(0.76, 0.96, absT);
        // Gentle cove curve tapering back into neighboring coastal hex edges at the outer ends
        const outerCoveTaper = 1.0 - smoothstep01(1.14, 1.32, absT) * 0.44;
        const noise =
          Math.sin(tBase * 3.7 + seed * 1.9) * 0.55 +
          Math.cos(tBase * 7.3 - seed * 2.7) * 0.45;

        // Precompute Row 3 outer headland rim position for clean seaward cliff/beach skirt projection
        const nRow3 = 0.52 + (0.44 * outerCoveTaper + noise * 0.07) * shoulderW;
        const tRow3 = tBase * (1.0 + 0.085 * shoulderW);

        let n = 0;
        let t = tBase;
        let y = 0.0425;

        if (iv === 0) {
          // Inland meadow tuck (smoothly flush under hex ground y = 0.045 -> invisible land seam!)
          n = -0.42 + 0.14 * shoulderW;
          t = tBase * 0.94;
          y = 0.0435;
        } else if (iv === 1) {
          // Coastal hex edge bridge (exact flush height & upward normal match to hex outer rim y = 0.045!)
          n = -0.04;
          t = tBase;
          y = 0.0446;
        } else if (iv === 2) {
          // Flat walk-on coastal terrace right past coastal Settlement vertices v0/v1 (below clearing 0.0495!)
          n = 0.24 + 0.12 * shoulderW;
          t = tBase * (1.0 + 0.04 * shoulderW);
          y = 0.044;
        } else if (iv === 3) {
          // Quay back wall tuck (center) / Grass-topped flanking coastal cliff headland crest (shoulders)
          n = nRow3;
          t = tRow3;
          const dV = Math.min(Math.hypot(n, t + 1.1), Math.hypot(n, t - 1.1));
          const headlandLift =
            smoothstep01(0.56, 0.78, dV) *
            shoulderW *
            (0.036 + 0.028 * Math.max(0, noise));
          // Center tucks 0.001 below stone quay deck (y = 0.035 vs 0.036); flanks rise organically!
          y = 0.035 + 0.0085 * shoulderW + headlandLift;
        } else if (iv === 4) {
          // Upper stratified warm sandstone coastal cliff face / sunlit sandy cove rim
          n = nRow3 + (0.16 + 0.04 * noise) * shoulderW + 0.018 * (1 - shoulderW);
          t = tRow3 + signT * 0.065 * shoulderW;
          y = -0.028;
        } else if (iv === 5) {
          // Sunlit golden crescent sandy cove toe / wet coastal rock kissing Narrow Sea level
          n = nRow3 + (0.33 + 0.06 * noise) * shoulderW + 0.036 * (1 - shoulderW);
          t = tRow3 + signT * 0.13 * shoulderW;
          y = -0.118;
        } else {
          // Deep submerged bedrock seabed foundation (worstY = -0.365)
          n = nRow3 + 0.47 * shoulderW + 0.05 * (1 - shoulderW);
          t = tRow3 + signT * 0.19 * shoulderW;
          y = -0.365;
        }

        positions.push(n, y, t);
        uvs.push(u * 2.4, iv / NV);

        // Smooth Concept Sheet 08 vertex color gradient (auto-fused into Global Voronoi Turf on flat tops
        // via getSharedCoastalSkirtMaterial, while steep cliff faces & lower coves reveal warm sandstone + sand!):
        const plazaMix =
          iv <= 3
            ? (1 - smoothstep01(0.24, 0.56, absT)) *
              smoothstep01(-0.38, 0.18, n) *
              0.68
            : 0;
        const outerBeachMix = smoothstep01(1.02, 1.32, absT);

        if (iv <= 2) {
          tmpCol.copy(topColor).lerp(cobbleCol, plazaMix);
        } else if (iv === 3) {
          tmpCol.copy(topColor).lerp(cobbleCol, Math.max(plazaMix, (1 - shoulderW) * 0.5));
          tmpCol.lerp(cliffColor, shoulderW * 0.12);
        } else if (iv === 4) {
          tmpCol.copy(cliffColor).lerp(beachColor, outerBeachMix * 0.58);
        } else if (iv === 5) {
          tmpCol.copy(beachColor).lerp(cliffColor, (1 - outerBeachMix) * 0.3);
        } else {
          tmpCol.copy(wetBedCol);
        }
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    // Winding order: (a, b, c) where b = a + du (+Z), c = a + dv (+X) => du × dv = +Y upward & outward!
    const stride = NU + 1;
    for (let iv = 0; iv < NV; iv++) {
      for (let iu = 0; iu < NU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Lock flat landward turf rows (iv = 0, 1, 2) strictly to analytical upward (0, 1, 0) normals so
    // lighting, SSAO, and Global Voronoi uCoastSlopeBlend match the adjacent hex outer rim 100% bit-for-bit!
    const nrmAttr = geo.attributes.normal;
    if (nrmAttr) {
      for (let iv = 0; iv <= 2; iv++) {
        for (let iu = 0; iu <= NU; iu++) {
          nrmAttr.setXYZ(iv * stride + iu, 0, 1, 0);
        }
      }
      nrmAttr.needsUpdate = true;
    }

    return trackDynamicGeo(geo);
  };

  // Build Concept Sheet 08 LAND-FUSED CARVED-IN SHELTERED HARBOR BASIN (#391):
  // Biome-matched landward coastal terrace + rocky flanking cliff shoulders + stepped stone quay
  // plaza & integrated cobble harbor road + twin embracing breakwater arms + calm inner basin!
  const buildUnifiedHarborQuay = (
    harborGroup: THREE.Group,
    style: HarborStyleId,
    edgeMidX: number,
    edgeMidZ: number,
    nx: number,
    nz: number,
    geos: SharedHarborPropGeos,
    hostTopColor: THREE.Color,
    seedIdx: number
  ) => {
    const accentMat = getStyleAccentMat(style);
    const sailMat = getSailMat(style);
    const quay = new THREE.Group();
    quay.position.set(edgeMidX, 0, edgeMidZ);
    // Local +X = seaward (nx, nz), Local +Y = up, Local +Z = coastal edge tangent (-nz, nx)
    quay.rotation.y = Math.atan2(-nz, nx);
    harborGroup.add(quay);

    const stoneMat =
      style === 'brick_dorne_lannisport'
        ? redSandstoneMat
        : style === 'ore_pyke_ironborn'
          ? basaltStoneMat
          : style === 'generic_braavos' ||
              style === 'wool_highgarden' ||
              style === 'generic_kings_landing'
            ? marbleStoneMat
            : style === 'generic_pentos'
              ? ochreStoneMat
              : style === 'generic_driftmark'
                ? seaStoneMat
                : coastalStoneMat;

    const copingMat =
      style === 'brick_dorne_lannisport'
        ? terracottaBrickMat
        : style === 'grain_oldtown_arbor'
          ? marbleStoneMat
          : style === 'generic_kings_landing'
            ? ochreStoneMat
            : stoneMat;

    const addBox = (
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      cast = true,
      receive = true,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      const m = new THREE.Mesh(geos.unitBoxGeo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = receive;
      quay.add(m);
      return m;
    };

    const addCyl = (
      r: number,
      h: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      cast = true,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      const m = new THREE.Mesh(geos.unitCylGeo, mat);
      m.scale.set(r, h, r);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      quay.add(m);
      return m;
    };

    const yDeck = 0.036;
    const hi = nx >= 0 ? -1 : 1; // Northern/back wing relative to south tabletop camera
    const lo = -hi; // Foreground quiet corner for r = 0.24 inlaid weathered sandstone trade seal

    // 0. LAND-FUSED COASTAL EMBANKMENT TERRACE & FLANKING CLIFF SHOULDERS (GLOBAL VORONOI TURF + WARM CLIFFS!)
    // Uses materials.ts's shared Global Voronoi Coastal Skirt shader so flat tops match adjacent hex biomes 100% pixel-for-pixel!
    const cliffHex =
      style === 'brick_dorne_lannisport'
        ? 0xcc9b70
        : style === 'ore_pyke_ironborn' || style === 'generic_driftmark'
          ? 0x8b8e90
          : 0xc8b48e;
    const beachHex =
      style === 'ore_pyke_ironborn'
        ? 0xd6c8a2
        : 0xf0dda4;
    const terraceMesh = new THREE.Mesh(
      buildHarborLandwardTerraceGeo(
        hostTopColor,
        new THREE.Color(cliffHex),
        new THREE.Color(beachHex),
        seedIdx * 1.73 + 0.5
      ),
      getSharedCoastalSkirtMaterial()
    );
    terraceMesh.name = 'HarborLandwardTerrace';
    terraceMesh.userData.isGroundTerrace = true;
    terraceMesh.castShadow = true;
    terraceMesh.receiveShadow = true;
    quay.add(terraceMesh);

    // 0B. Sculpted Warm Coastal Cliff Boulders & Mossy Scrub hugging BOTH outer breakwater shoulders (dV >= 0.56!)
    const shoulderRockMat =
      style === 'ore_pyke_ironborn'
        ? basaltStoneMat
        : style === 'generic_driftmark'
          ? seaStoneMat
          : style === 'brick_dorne_lannisport'
            ? redSandstoneMat
            : cliffBoulderMat;
    for (const side of [-1, 1] as const) {
      const shoulderBoulders: Array<[number, number, number, number]> = [
        [0.74, side * 1.09, 0.118, 0.016],
        [0.92, side * 1.13, 0.132, 0.022],
        [1.08, side * 1.09, 0.112, 0.004],
        [0.98, side * 1.24, 0.095, -0.032],
      ];
      for (const [bx, bz, bs, by] of shoulderBoulders) {
        const rock = new THREE.Mesh(geos.boulderGeo, shoulderRockMat);
        rock.scale.set(bs * 1.24, bs * 0.78, bs * 1.08);
        rock.rotation.set(0.18, bx * 2.4 + side, 0.12);
        rock.position.set(bx, by, bz);
        rock.castShadow = true;
        rock.receiveShadow = true;
        quay.add(rock);
      }
      // Lush olive-sage coastal meadow scrub tufts tucked naturally beside the cliff shoulder (Concept Sheet 08!)
      const scrub = new THREE.Mesh(geos.boulderGeo, coastalMossMat);
      scrub.scale.set(0.095, 0.052, 0.088);
      scrub.position.set(0.8, 0.062, side * 1.18);
      scrub.castShadow = true;
      scrub.receiveShadow = true;
      quay.add(scrub);
      const scrub2 = new THREE.Mesh(geos.boulderGeo, coastalMossMat);
      scrub2.scale.set(0.072, 0.044, 0.068);
      scrub2.position.set(0.95, 0.052, side * 1.17);
      scrub2.castShadow = true;
      scrub2.receiveShadow = true;
      quay.add(scrub2);
    }

    // 0C. Broad 3-Step Dressed-Stone Harbor Stairs & Smooth Courtyard Threshold meeting Outlanders Road at (n=+0.02, t=0)!
    // ZERO scattered grey stepping-stone circles!
    addBox(0.24, 0.014, 0.48, 0.02, 0.04, 0, cobbleRoadMat, false, true);
    for (let st = 0; st < 3; st++) {
      addBox(
        0.056,
        0.012 + (2 - st) * 0.004,
        0.44 - st * 0.02,
        -0.01 + st * 0.048,
        0.041 - st * 0.0025,
        0,
        copingMat,
        false,
        true
      );
    }
    // Warm flanking coastal verge stones framing the courtyard stair gate
    for (const side of [-1, 1] as const) {
      const kerb = new THREE.Mesh(geos.boulderGeo, shoulderRockMat);
      kerb.scale.set(0.052, 0.028, 0.044);
      kerb.position.set(-0.02, 0.045, side * 0.27);
      kerb.castShadow = true;
      kerb.receiveShadow = true;
      quay.add(kerb);
    }

    // 1. Calm Sheltered Jade-Turquoise Inner Basin Water Shimmer (zero transmission, flush above Narrow Sea!)
    const basinWater = new THREE.Mesh(geos.basinWaterGeo, basinWaterMat);
    basinWater.rotation.x = -Math.PI / 2;
    basinWater.position.set(1.14, -0.118, 0);
    basinWater.renderOrder = 2;
    quay.add(basinWater);

    // 2. Grounded Land-Carved Embracing U-Shaped / Horseshoe Breakwater & Waterfront Quay Foundation (Seabed -0.29 -> +0.036)
    if (style === 'lumber_white_harbor') {
      // Panel 1: Heavy Weathered Oak Timber Wharf & Twin Piling Breakwater Moles!
      const timberDeck = new THREE.Mesh(geos.embracingTimberDeckGeo, darkPineMat);
      timberDeck.castShadow = true;
      timberDeck.receiveShadow = true;
      quay.add(timberDeck);

      for (const pn of [0.1, 0.3, 0.5]) {
        addBox(0.065, 0.014, pn < 0.22 ? 0.96 : 1.4, pn, 0.038, 0, oakPlankMat, false, true);
      }
      for (const side of [-1, 1] as const) {
        addBox(1.16, 0.036, 0.055, 1.2, 0.048, side * 0.96, wetPilingMat, true, true);
        addBox(0.055, 0.036, 0.42, 1.81, 0.048, side * 0.68, wetPilingMat, true, true);
      }

      const pilingCoords: Array<[number, number, boolean]> = [
        [0.06, -0.5, false],
        [0.06, 0.5, false],
        [0.46, -0.74, false],
        [0.46, 0.74, false],
        [0.64, -0.96, true],
        [0.64, 0.96, true],
        [1.0, -0.96, false],
        [1.0, 0.96, false],
        [1.36, -0.96, false],
        [1.36, 0.96, false],
        [1.72, -0.94, true],
        [1.72, 0.94, true],
        [1.8, -0.49, true],
        [1.8, 0.49, true],
        [0.6, -0.38, false],
        [0.6, 0.38, false],
        [1.12, -0.81, false],
        [1.12, 0.81, false],
        [1.52, -0.81, false],
        [1.52, 0.81, false],
      ];
      for (const [px, pz, isDolphin] of pilingCoords) {
        const p = new THREE.Mesh(geos.pilingGeo, wetPilingMat);
        p.scale.set(isDolphin ? 1.4 : 1.04, isDolphin ? 1.18 : 0.96, isDolphin ? 1.4 : 1.04);
        p.position.set(px, isDolphin ? -0.095 : -0.135, pz);
        p.castShadow = true;
        quay.add(p);
        if (isDolphin) {
          addCyl(0.044, 0.022, px, 0.095, pz, ironDarkMat, false);
        }
      }
    } else if (style === 'generic_driftmark') {
      // Concept Sheet 08 Bottom-Right: Sweeping Curved Rubble Sea-Granite Breakwater Cove!
      const mole = new THREE.Mesh(geos.curvedHorseshoeBasinGeo, seaStoneMat);
      mole.castShadow = true;
      mole.receiveShadow = true;
      quay.add(mole);

      const coping = new THREE.Mesh(geos.curvedHorseshoeCopingGeo, coastalStoneMat);
      coping.receiveShadow = true;
      quay.add(coping);
    } else {
      // Concept Sheet 08 Bottom-Left: Embracing U-Shaped Warm Weathered Sandstone/Limestone Harbor Basin!
      const quayBody = new THREE.Mesh(geos.embracingBasinGeo, stoneMat);
      quayBody.castShadow = true;
      quayBody.receiveShadow = true;
      quay.add(quayBody);

      const coping = new THREE.Mesh(geos.embracingCopingGeo, copingMat);
      coping.receiveShadow = true;
      quay.add(coping);
    }

    // 2B. Organic Wave-Washed Coastal Boulder Toes hugging the outer breakwater arms of ALL 9 Harbors!
    // Breaks up straight extruded concrete walls into Concept Sheet 08's natural stone-and-rock sea moles!
    const toeRockMat =
      style === 'generic_driftmark'
        ? seaStoneMat
        : style === 'ore_pyke_ironborn'
          ? basaltStoneMat
          : shoulderRockMat;
    const isCurved = style === 'generic_driftmark';
    for (const side of [-1, 1] as const) {
      const toeSpecs: Array<[number, number, number]> = isCurved
        ? [
            [0.82, 1.06, 0.125],
            [1.14, 1.08, 0.14],
            [1.46, 1.02, 0.135],
            [1.74, 0.84, 0.12],
            [1.88, 0.62, 0.105],
          ]
        : [
            [0.86, 1.06, 0.115],
            [1.22, 1.06, 0.125],
            [1.58, 1.05, 0.118],
            [1.84, 0.9, 0.102],
          ];
      for (const [rn, rt, rs] of toeSpecs) {
        const rock = new THREE.Mesh(geos.boulderGeo, toeRockMat);
        rock.scale.set(rs * 1.28, rs * 0.86, rs * 1.08);
        rock.rotation.set(0.18, rn * 2.3 + side, 0.14);
        rock.position.set(rn, -0.052, side * rt);
        rock.castShadow = true;
        rock.receiveShadow = true;
        quay.add(rock);
      }
    }

    // 3. Charming Inner Wooden Finger-Pier Jetty + Miniature Moored Harbor Skiff inside the sheltered bay!
    const jettyT = lo * 0.56;
    addBox(0.28, 0.032, 0.14, 0.75, yDeck - 0.014, jettyT, oakPlankMat, true, true);
    for (const [jn, jt] of [
      [0.87, jettyT - 0.055],
      [0.87, jettyT + 0.055],
    ]) {
      const jp = new THREE.Mesh(geos.pilingGeo, wetPilingMat);
      jp.scale.set(0.82, 0.92, 0.82);
      jp.position.set(jn, -0.13, jt);
      quay.add(jp);
    }
    // Delicate miniature wooden harbor skiff moored snugly beside the finger-pier (Concept Sheet 08!)
    const skiff = new THREE.Group();
    skiff.position.set(0.84, -0.118, lo * 0.36);
    skiff.rotation.y = lo * 0.42;
    const skiffHull = new THREE.Mesh(geos.baseHullGeo, hullTimberMat);
    skiffHull.scale.set(0.32, 0.44, 0.44);
    skiffHull.castShadow = true;
    skiff.add(skiffHull);
    const skiffSeat = new THREE.Mesh(geos.unitBoxGeo, oakPlankMat);
    skiffSeat.scale.set(0.05, 0.01, 0.1);
    skiffSeat.position.set(0, 0.032, 0);
    skiff.add(skiffSeat);
    quay.add(skiff);

    // 4. Petite Tapered Weathered Stone Pierhead Beacon Pillars flanking the navigable mouth at (n = 1.76, t = ±0.49)!
    const mouthPillarMat = style === 'lumber_white_harbor' ? wetPilingMat : stoneMat;
    for (const side of [-1, 1] as const) {
      addCyl(0.064, 0.14, 1.76, yDeck + 0.07, side * 0.49, mouthPillarMat);
      addCyl(0.048, 0.06, 1.76, yDeck + 0.168, side * 0.49, copingMat);
      const beacon = new THREE.Mesh(geos.lanternGeo, lanternGlowMat);
      beacon.scale.setScalar(1.22);
      beacon.position.set(1.76, yDeck + 0.228, side * 0.49);
      quay.add(beacon);
    }

    // 5. Twin Landward Shoulder Mooring Bollards + Resource-Tinted Bronze Rings (signals v0 & v1 ownership!)
    const bollardMat = style === 'lumber_white_harbor' ? wetPilingMat : stoneMat;
    for (const side of [-1, 1] as const) {
      const bollard = new THREE.Mesh(geos.bollardGeo, bollardMat);
      bollard.position.set(0.5, yDeck + 0.042, side * 0.78);
      bollard.castShadow = true;
      quay.add(bollard);

      const ring = new THREE.Mesh(geos.bollardRingGeo, accentMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0.5, yDeck + 0.072, side * 0.78);
      quay.add(ring);
    }

    // =========================================================================
    // CONCEPT SHEET 08 ARCHITECTURAL BUILDING BLOCKS (ZERO FLOATING SINGLE CUBES!)
    // =========================================================================
    // A. Cozy Warm-Plaster & Timber Storybook Harbor Warehouse / Cottage w/ Pitched Gable Roof & Lit Windows!
    const addHarborCottage = (
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotY: number,
      roofMat: THREE.Material,
      wallMat: THREE.Material = plasterWallMat,
      chimney = false
    ) => {
      const c = new THREE.Group();
      c.position.set(x, yDeck, z);
      c.rotation.y = rotY;
      quay.add(c);

      // Dressed stone foundation sill
      const sill = new THREE.Mesh(geos.unitBoxGeo, stoneMat);
      sill.scale.set(w + 0.016, 0.026, d + 0.016);
      sill.position.y = 0.013;
      sill.castShadow = true;
      sill.receiveShadow = true;
      c.add(sill);

      // Warm cream lime-plaster / stone walls
      const body = new THREE.Mesh(geos.unitBoxGeo, wallMat);
      body.scale.set(w, h, d);
      body.position.y = 0.024 + h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      c.add(body);

      // Timber eaves fascia beam
      const eaves = new THREE.Mesh(geos.unitBoxGeo, oakPlankMat);
      eaves.scale.set(w + 0.018, 0.014, d + 0.018);
      eaves.position.y = 0.024 + h;
      c.add(eaves);

      // Steep overhanging pitched storybook gable roof (triangular prism)
      const roofH = d * 0.68;
      const roof = new THREE.Mesh(geos.gableRoofGeo, roofMat);
      roof.scale.set(w + 0.038, roofH, d * 1.18);
      roof.position.y = 0.024 + h + roofH * 0.42;
      roof.castShadow = true;
      roof.receiveShadow = true;
      c.add(roof);

      // Tiny warm glowing shuttered harbor windows & oak quay doorway
      for (const s of [-1, 1] as const) {
        const win = new THREE.Mesh(geos.unitBoxGeo, lanternGlowMat);
        win.scale.set(0.026, 0.032, 0.008);
        win.position.set(s * w * 0.24, 0.024 + h * 0.56, d * 0.5 + 0.003);
        c.add(win);
      }
      const door = new THREE.Mesh(geos.unitBoxGeo, darkPineMat);
      door.scale.set(0.034, 0.052, 0.01);
      door.position.set(0, 0.048, d * 0.5 + 0.003);
      c.add(door);

      if (chimney) {
        const chH = h + roofH * 0.85 + 0.04;
        const ch = new THREE.Mesh(geos.unitBoxGeo, stoneMat);
        ch.scale.set(0.028, chH, 0.028);
        ch.position.set(-w * 0.3, 0.024 + chH * 0.5, -d * 0.2);
        ch.castShadow = true;
        c.add(ch);
      }
    };

    // B. Concept Sheet 08 Medieval Wooden Swivel Harbor Cargo Crane w/ Angled Jib Boom & Hanging Crate!
    const addMedievalCrane = (x: number, z: number, swingDir: number) => {
      addBox(0.11, 0.032, 0.11, x, yDeck + 0.016, z, wetPilingMat);
      addCyl(0.02, 0.38, x, yDeck + 0.21, z, oakPlankMat);
      addCyl(0.011, 0.17, x + 0.06, yDeck + 0.22, z, oakPlankMat, true, 0, 0, -0.74);
      addCyl(0.014, 0.36, x + 0.13, yDeck + 0.36, z - swingDir * 0.03, oakPlankMat, true, 0, swingDir * 0.15, -0.96);
      addCyl(0.005, 0.16, x + 0.27, yDeck + 0.31, z - swingDir * 0.06, burlapMat, false);
      const crate = new THREE.Mesh(geos.crateGeo, deckTimberMat);
      crate.scale.setScalar(0.86);
      crate.position.set(x + 0.27, yDeck + 0.21, z - swingDir * 0.06);
      crate.castShadow = true;
      quay.add(crate);
    };

    // C. Concept Sheet 08 Bottom-Left 6-Arch Cliff-Retaining Stone Arcade along the breakwater/cliff back!
    const addCliffArcade = (
      startN: number,
      endN: number,
      tPos: number,
      archCount: number,
      wallMat: THREE.Material,
      archTrimMat: THREE.Material
    ) => {
      const span = endN - startN;
      const midN = (startN + endN) * 0.5;
      const step = span / archCount;
      // Top arcade parapet walkway & backing wall
      addBox(span + 0.06, 0.056, 0.145, midN, yDeck + 0.225, tPos, wallMat);
      addBox(span + 0.04, 0.2, 0.052, midN, yDeck + 0.1, tPos + (tPos >= 0 ? 0.046 : -0.046), wallMat);
      for (let i = 0; i <= archCount; i++) {
        const pn = startN + i * step;
        addBox(0.048, 0.2, 0.14, pn, yDeck + 0.1, tPos, wallMat);
      }
      for (let i = 0; i < archCount; i++) {
        const an = startN + (i + 0.5) * step;
        const arch = new THREE.Mesh(geos.braavosArchGeo, archTrimMat);
        arch.scale.set(step * 6.8, 1.05, 1.0);
        arch.position.set(an, yDeck + 0.155, tPos + (tPos >= 0 ? -0.056 : 0.056));
        arch.castShadow = true;
        quay.add(arch);
      }
    };

    // D. Weathered Stone Corner Watchtower Bastion (Concept Sheet 08 Bottom-Left!)
    const addCornerWatchtower = (x: number, z: number, h: number, wallMat: THREE.Material) => {
      addBox(0.22, h, 0.22, x, yDeck + h * 0.5, z, wallMat);
      for (const [dx, dz] of [
        [-0.08, -0.08],
        [0.08, -0.08],
        [-0.08, 0.08],
        [0.08, 0.08],
      ]) {
        const m = new THREE.Mesh(geos.merlonGeo, wallMat);
        m.scale.set(0.95, 1.0, 0.95);
        m.position.set(x + dx, yDeck + h + 0.03, z + dz);
        m.castShadow = true;
        quay.add(m);
      }
    };

    // 6. CONCEPT SHEET 08 CLUSTERED COZY HARBOR VILLAGES & REGIONAL LANDMARKS (ALL 9 WESTEROS/ESSOS PORTS!)
    // Foreground signpost pocket at (n = 0.28, t = lo * 0.34) stays 100% open & readable!
    switch (style) {
      case 'lumber_white_harbor': {
        // Cozy Northern Timber-and-Plaster Harbor Village (3 stepped gable cottages + log pyramid + swivel crane!)
        addHarborCottage(0.26, hi * 0.38, 0.24, 0.14, 0.17, hi * 0.1, cedarRoofMat, plasterWallMat, true);
        addHarborCottage(0.46, hi * 0.54, 0.18, 0.115, 0.14, -hi * 0.4, slateRoofMat, plasterWallMat, false);
        addHarborCottage(1.18, hi * 0.89, 0.26, 0.135, 0.14, 0, cedarRoofMat, plasterWallMat, true);
        // Cut dark-pine timber stack along the landward wharf
        for (const [lt, ly] of [
          [0.05, 0.024],
          [0.12, 0.024],
          [0.19, 0.024],
          [0.085, 0.068],
          [0.155, 0.068],
        ]) {
          const log = new THREE.Mesh(geos.logGeo, darkPineMat);
          log.scale.set(1.05, 1.38, 1.05);
          log.rotation.z = Math.PI / 2;
          log.position.set(0.48, yDeck + ly, hi * lt);
          log.castShadow = true;
          quay.add(log);
        }
        // Iconic Northern Swivel Timber Cargo Crane swinging cargo over the bay!
        addMedievalCrane(0.68, hi * 0.84, hi);
        for (const [cn, ct] of [
          [1.46, hi * 0.89],
          [1.56, hi * 0.87],
          [1.22, lo * 0.88],
        ]) {
          const cask = new THREE.Mesh(geos.caskGeo, deckTimberMat);
          cask.scale.setScalar(1.2);
          cask.position.set(cn, yDeck, ct);
          cask.castShadow = true;
          quay.add(cask);
        }
        break;
      }

      case 'brick_dorne_lannisport': {
        // Concept Sheet 08 Bottom-Left: 6-Arch Warm Ochre-Sandstone Cliff Arcade + Clustered Terracotta Harbor Village!
        addCliffArcade(0.7, 1.56, hi * 0.9, 6, redSandstoneMat, terracottaBrickMat);
        addCornerWatchtower(1.62, hi * 0.9, 0.28, redSandstoneMat);
        // 3 Clustered Plaster & Terracotta Harbor Warehouses + Striped Market Awning + Wooden Crane!
        addHarborCottage(0.24, hi * 0.36, 0.24, 0.145, 0.17, hi * 0.08, terracottaBrickMat, plasterWallMat, true);
        addHarborCottage(0.46, hi * 0.54, 0.18, 0.115, 0.14, -hi * 0.35, terracottaBrickMat, plasterWallMat, false);
        addHarborCottage(1.04, lo * 0.89, 0.22, 0.115, 0.13, Math.PI, terracottaBrickMat, plasterWallMat, false);
        addMedievalCrane(0.56, hi * 0.18, hi);
        // Warm terracotta amphorae & brick cargo pallets
        for (const [an, at] of [
          [0.36, hi * 0.12],
          [0.44, hi * 0.1],
          [1.3, lo * 0.88],
          [1.4, lo * 0.88],
        ]) {
          const amph = new THREE.Mesh(geos.caskGeo, terracottaBrickMat);
          amph.scale.set(1.0, 1.46, 1.0);
          amph.position.set(an, yDeck, at);
          amph.castShadow = true;
          quay.add(amph);
        }
        addBox(0.92, 0.065, 0.06, 1.24, yDeck + 0.032, lo * 0.96, redSandstoneMat);
        break;
      }

      case 'wool_highgarden': {
        // Warm Honey-Limestone Cliff-Retaining Arcade + Reach Wool-Trader Harbor Village + Wooden Crane!
        addCliffArcade(0.74, 1.52, hi * 0.9, 5, marbleStoneMat, coastalStoneMat);
        addHarborCottage(0.24, hi * 0.38, 0.24, 0.145, 0.17, hi * 0.12, slateRoofMat, plasterWallMat, true);
        addHarborCottage(0.46, hi * 0.55, 0.19, 0.12, 0.14, -hi * 0.38, cedarRoofMat, plasterWallMat, false);
        addHarborCottage(1.08, lo * 0.89, 0.22, 0.115, 0.13, Math.PI, slateRoofMat, plasterWallMat, false);
        addMedievalCrane(0.56, hi * 0.2, hi);
        // Plump cream wool bales stacked on the stone quay
        for (const [bn, by, bt, ry] of [
          [0.36, 0.036, hi * 0.12, 0.15],
          [0.46, 0.036, hi * 0.14, -0.25],
          [0.41, 0.092, hi * 0.13, 0.1],
          [1.32, 0.036, lo * 0.88, 0.2],
          [1.44, 0.036, lo * 0.88, -0.3],
        ]) {
          const bale = new THREE.Mesh(geos.baleGeo, woolCreamMat);
          bale.scale.setScalar(1.26);
          bale.rotation.set(0, ry, Math.PI / 2);
          bale.position.set(bn, yDeck + by, bt);
          bale.castShadow = true;
          quay.add(bale);
        }
        // Subtle burnished-brass Reach harbor banner on outer elbow
        addCyl(0.014, 0.44, 1.62, yDeck + 0.22, hi * 0.9, brassMedallionMat);
        addBox(0.22, 0.11, 0.014, 1.73, yDeck + 0.38, hi * 0.9, accentMat, true, false, 0, hi * 0.16, 0);
        break;
      }

      case 'grain_oldtown_arbor': {
        // Concept Sheet 08 Bottom-Left + Graceful Tapered Warm Honey-Limestone Oldtown Hightower Lighthouse!
        addCliffArcade(0.68, 1.38, hi * 0.9, 5, marbleStoneMat, coastalStoneMat);
        // 3 Clustered Plaster & Terracotta Oldtown Harbor Warehouses + Wooden Grain Crane!
        addHarborCottage(0.24, hi * 0.38, 0.25, 0.15, 0.17, hi * 0.08, terracottaBrickMat, plasterWallMat, true);
        addHarborCottage(0.47, hi * 0.55, 0.19, 0.12, 0.14, -hi * 0.35, cedarRoofMat, plasterWallMat, false);
        addHarborCottage(1.06, lo * 0.89, 0.23, 0.12, 0.13, Math.PI, terracottaBrickMat, plasterWallMat, true);
        addMedievalCrane(0.56, hi * 0.16, hi);

        // Graceful Tapered Warm Honey-Limestone Oldtown Lighthouse crowning the outer headland elbow!
        const lhN = 1.56;
        const lhT = hi * 0.88;
        addBox(0.24, 0.11, 0.24, lhN, yDeck + 0.055, lhT, coastalStoneMat);
        addCyl(0.092, 0.2, lhN, yDeck + 0.21, lhT, marbleStoneMat);
        addCyl(0.072, 0.22, lhN, yDeck + 0.42, lhT, marbleStoneMat);
        addCyl(0.098, 0.036, lhN, yDeck + 0.545, lhT, coastalStoneMat);
        const lantern = new THREE.Mesh(geos.lanternGeo, lanternGlowMat);
        lantern.scale.setScalar(1.85);
        lantern.position.set(lhN, yDeck + 0.615, lhT);
        quay.add(lantern);
        const cupola = new THREE.Mesh(geos.unitConeGeo, terracottaBrickMat);
        cupola.scale.set(0.082, 0.13, 0.082);
        cupola.position.set(lhN, yDeck + 0.72, lhT);
        cupola.castShadow = true;
        quay.add(cupola);

        for (const [cn, ct] of [
          [0.34, hi * 0.1],
          [0.44, hi * 0.08],
          [1.36, lo * 0.88],
          [1.46, lo * 0.88],
        ]) {
          const cask = new THREE.Mesh(geos.caskGeo, deckTimberMat);
          cask.scale.setScalar(1.22);
          cask.position.set(cn, yDeck, ct);
          cask.castShadow = true;
          quay.add(cask);
        }
        break;
      }

      case 'ore_pyke_ironborn': {
        // Weathered Mossy Northern Granite Harbor Fortress (ZERO jet-black!) + Slate-Roofed Harbor Boathouses!
        addCliffArcade(0.7, 1.46, hi * 0.9, 5, basaltStoneMat, seaStoneMat);
        addCornerWatchtower(1.58, hi * 0.9, 0.3, basaltStoneMat);
        addHarborCottage(0.25, hi * 0.38, 0.24, 0.14, 0.17, hi * 0.1, slateRoofMat, plasterWallMat, true);
        addHarborCottage(0.46, hi * 0.55, 0.19, 0.115, 0.14, -hi * 0.35, slateRoofMat, coastalStoneMat, false);
        addHarborCottage(1.06, lo * 0.89, 0.22, 0.115, 0.13, Math.PI, slateRoofMat, plasterWallMat, false);
        // Wrought-iron & timber cargo hoist crane
        addMedievalCrane(0.56, hi * 0.18, hi);
        for (const [cn, cy, ct] of [
          [1.32, 0.044, lo * 0.88],
          [1.44, 0.044, lo * 0.88],
          [1.38, 0.12, lo * 0.88],
        ]) {
          const crate = new THREE.Mesh(geos.crateGeo, oakPlankMat);
          crate.scale.setScalar(1.12);
          crate.position.set(cn, yDeck + cy, ct);
          crate.castShadow = true;
          quay.add(crate);
        }
        const fire = new THREE.Mesh(geos.lanternGeo, lanternGlowMat);
        fire.scale.setScalar(1.55);
        fire.position.set(1.58, yDeck + 0.34, hi * 0.9);
        quay.add(fire);
        break;
      }

      case 'generic_braavos': {
        // Warm Honey-Limestone 6-Arch Venetian Waterfront Colonnade + Terracotta Canal-Houses (ZERO hospital white!)
        addCliffArcade(0.68, 1.56, hi * 0.9, 6, marbleStoneMat, terracottaBrickMat);
        addBox(0.92, 0.042, 0.17, 1.12, yDeck + 0.275, hi * 0.9, terracottaBrickMat);
        addHarborCottage(0.25, hi * 0.38, 0.25, 0.155, 0.17, hi * 0.08, terracottaBrickMat, plasterWallMat, true);
        addHarborCottage(0.47, hi * 0.56, 0.19, 0.125, 0.14, -hi * 0.36, terracottaBrickMat, plasterWallMat, false);
        addHarborCottage(1.12, lo * 0.89, 0.24, 0.12, 0.13, Math.PI, terracottaBrickMat, plasterWallMat, true);
        addMedievalCrane(0.56, hi * 0.16, hi);
        for (const [bn, bt] of [
          [0.36, hi * 0.1],
          [1.42, lo * 0.88],
        ]) {
          addCyl(0.032, 0.16, bn, yDeck + 0.08, bt, brassMedallionMat);
        }
        break;
      }

      case 'generic_kings_landing': {
        // Concept Sheet 08 Bottom-Left Royal Mudgate Port: 6-Arch Honey-Limestone Arcade + Watchtower + Clustered Warehouses!
        addCliffArcade(0.7, 1.44, hi * 0.9, 5, marbleStoneMat, coastalStoneMat);
        addCornerWatchtower(1.58, hi * 0.88, 0.35, marbleStoneMat);
        addHarborCottage(0.24, hi * 0.38, 0.25, 0.15, 0.17, hi * 0.08, terracottaBrickMat, plasterWallMat, true);
        addHarborCottage(0.47, hi * 0.55, 0.19, 0.12, 0.14, -hi * 0.36, terracottaBrickMat, plasterWallMat, false);
        addHarborCottage(1.06, lo * 0.89, 0.23, 0.12, 0.13, Math.PI, terracottaBrickMat, plasterWallMat, true);
        addMedievalCrane(0.56, hi * 0.16, hi);
        // Subtle royal banners & watchtower lantern
        addCyl(0.014, 0.38, 1.58, yDeck + 0.52, hi * 0.88, brassMedallionMat);
        addBox(0.22, 0.11, 0.014, 1.69, yDeck + 0.65, hi * 0.88, accentMat, true, false, 0, -hi * 0.15, 0);
        const lantern = new THREE.Mesh(geos.lanternGeo, lanternGlowMat);
        lantern.scale.setScalar(1.5);
        lantern.position.set(1.58, yDeck + 0.39, hi * 0.88);
        quay.add(lantern);
        break;
      }

      case 'generic_pentos': {
        // Warm Sunlit Ochre-Sandstone Spice Port: 5-Arch Bazaar Arcade + Clustered Terracotta Warehouses + Amphorae!
        addCliffArcade(0.72, 1.5, hi * 0.9, 5, ochreStoneMat, terracottaBrickMat);
        addHarborCottage(0.25, hi * 0.38, 0.24, 0.145, 0.17, hi * 0.1, terracottaBrickMat, plasterWallMat, true);
        addHarborCottage(0.47, hi * 0.55, 0.18, 0.115, 0.14, -hi * 0.35, cedarRoofMat, plasterWallMat, false);
        addHarborCottage(1.08, lo * 0.89, 0.22, 0.115, 0.13, Math.PI, terracottaBrickMat, plasterWallMat, false);
        addMedievalCrane(0.56, hi * 0.18, hi);
        for (const [an, at] of [
          [0.34, hi * 0.12],
          [0.44, hi * 0.12],
          [1.34, lo * 0.88],
          [1.44, lo * 0.88],
        ]) {
          const amph = new THREE.Mesh(geos.caskGeo, terracottaBrickMat);
          amph.scale.set(0.98, 1.48, 0.98);
          amph.position.set(an, yDeck, at);
          amph.castShadow = true;
          quay.add(amph);
        }
        break;
      }

      case 'generic_driftmark': {
        // Concept Sheet 08 Bottom-Right Cove Harbor: Cozy Plaster-and-Slate Boathouses + Graceful Headland Lighthouse!
        addHarborCottage(0.25, hi * 0.38, 0.24, 0.135, 0.16, hi * 0.12, slateRoofMat, plasterWallMat, true);
        addHarborCottage(0.47, hi * 0.55, 0.18, 0.11, 0.135, -hi * 0.42, cedarRoofMat, plasterWallMat, false);
        addMedievalCrane(0.56, hi * 0.16, hi);

        // Graceful Tapered Warm-Limestone Coastal Lighthouse perched on the rocky headland mole (Concept Sheet 08!)
        const tn = 1.5;
        const tt = hi * 0.82;
        addCyl(0.165, 0.13, tn, yDeck + 0.065, tt, seaStoneMat);
        addCyl(0.125, 0.24, tn, yDeck + 0.24, tt, coastalStoneMat);
        addCyl(0.095, 0.24, tn, yDeck + 0.46, tt, plasterWallMat);
        addCyl(0.125, 0.04, tn, yDeck + 0.59, tt, seaStoneMat);
        const flameCore = new THREE.Mesh(geos.lanternGeo, lanternGlowMat);
        flameCore.scale.setScalar(1.9);
        flameCore.position.set(tn, yDeck + 0.67, tt);
        quay.add(flameCore);
        const lhCap = new THREE.Mesh(geos.unitConeGeo, slateRoofMat);
        lhCap.scale.set(0.105, 0.15, 0.105);
        lhCap.position.set(tn, yDeck + 0.77, tt);
        lhCap.castShadow = true;
        quay.add(lhCap);

        for (const [cn, ct] of [
          [0.92, hi * 0.9],
          [1.06, hi * 0.9],
          [1.18, lo * 0.88],
        ]) {
          const cask = new THREE.Mesh(geos.caskGeo, deckTimberMat);
          cask.scale.setScalar(1.18);
          cask.position.set(cn, yDeck, ct);
          cask.castShadow = true;
          quay.add(cask);
        }
        break;
      }
    }
  };

  // Build 9 distinct bespoke Westeros & Essos Vessels (NO TWO HARBOR TYPES SHARE THE SAME SHIP!)
  const buildStyledHarborVessel = (
    style: HarborStyleId,
    geos: SharedHarborPropGeos
  ): { ship: THREE.Group; sailMesh: THREE.Mesh } => {
    const ship = new THREE.Group();
    const accentMat = getStyleAccentMat(style);
    const sailMat = getSailMat(style);
    const hullMat = getStyleHullMat(style);

    const isLongship = style === 'ore_pyke_ironborn';
    const isLateenSingle = style === 'brick_dorne_lannisport' || style === 'generic_braavos';
    const isTwinLateen = style === 'generic_pentos';
    const isTwinSquare = style === 'grain_oldtown_arbor';
    const isSwanCaravel = style === 'wool_highgarden';
    const isTimberCog = style === 'lumber_white_harbor';
    const isBraavosi = style === 'generic_braavos';
    const isRoyalGalley = style === 'generic_kings_landing';
    const isVelaryon = style === 'generic_driftmark';

    // 1. Bespoke Hull Silhouette (reusing shared indexed baseHullGeo scaled cleanly per archetype!)
    const lenScale = isLongship ? 1.18 : isTwinSquare || isRoyalGalley || isBraavosi ? 1.08 : isTimberCog ? 0.94 : 1.0;
    const beamScale = isTimberCog ? 1.2 : isLongship ? 0.72 : isBraavosi || isLateenSingle ? 0.84 : 1.0;
    const depthH = isLongship ? 0.068 : isTimberCog ? 0.11 : 0.09;

    const hullMesh = new THREE.Mesh(geos.baseHullGeo, hullMat);
    hullMesh.scale.set(lenScale, depthH / 0.09, beamScale);
    hullMesh.position.y = -0.015;
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    ship.add(hullMesh);

    // Main deck flush inside hull gunwales
    const deck = new THREE.Mesh(geos.baseDeckGeo, deckTimberMat);
    deck.scale.set(0.92 * lenScale, 1, 0.88 * beamScale);
    deck.position.y = depthH - 0.002;
    deck.receiveShadow = true;
    ship.add(deck);
    const deckY = depthH + 0.01;

    // Painted curved gunwale trim rails
    for (const side of [-1, 1] as const) {
      const gCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.39 * lenScale, deckY + 0.012, side * 0.095 * beamScale),
        new THREE.Vector3(-0.05 * lenScale, deckY + 0.006, side * 0.142 * beamScale),
        new THREE.Vector3(0.22 * lenScale, deckY + 0.012, side * 0.122 * beamScale),
        new THREE.Vector3(0.46 * lenScale, deckY + 0.028, 0),
      ]);
      ship.add(
        new THREE.Mesh(
          trackDynamicGeo(new THREE.TubeGeometry(gCurve, 7, 0.011, 4, false)),
          accentMat
        )
      );
    }

    // 2. Superstructure, Prow Figureheads, Shields, Oars & Deck Cargo (Distinct per Ship Archetype!)
    if (isLongship) {
      // IRONBORN GREYJOY LONGSHIP: sweeping curved dragon/kraken prow + sternpost + 4 shields/side + 5 oars/side!
      const prowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.44 * lenScale, deckY, 0),
        new THREE.Vector3(0.56 * lenScale, deckY + 0.15, 0),
        new THREE.Vector3(0.51 * lenScale, deckY + 0.27, 0),
        new THREE.Vector3(0.57 * lenScale, deckY + 0.3, 0),
      ]);
      const prow = new THREE.Mesh(
        trackDynamicGeo(new THREE.TubeGeometry(prowCurve, 9, 0.018, 6, false)),
        brassMedallionMat
      );
      prow.castShadow = true;
      ship.add(prow);

      const sternCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.43 * lenScale, deckY, 0),
        new THREE.Vector3(-0.52 * lenScale, deckY + 0.14, 0),
        new THREE.Vector3(-0.48 * lenScale, deckY + 0.22, 0),
      ]);
      ship.add(
        new THREE.Mesh(
          trackDynamicGeo(new THREE.TubeGeometry(sternCurve, 7, 0.015, 6, false)),
          hullMat
        )
      );

      for (const side of [-1, 1] as const) {
        for (const sx of [-0.24, -0.08, 0.08, 0.24]) {
          const shield = new THREE.Mesh(geos.shieldGeo, brassMedallionMat);
          shield.rotation.x = Math.PI / 2;
          shield.position.set(sx, deckY + 0.02, side * 0.118);
          ship.add(shield);
        }
        for (const ox of [-0.28, -0.14, 0.0, 0.14, 0.28]) {
          const oar = new THREE.Mesh(geos.oarGeo, deckTimberMat);
          oar.position.set(ox, 0.04, side * 0.17);
          oar.rotation.x = side * 0.92;
          ship.add(oar);
        }
      }
    } else if (isSwanCaravel) {
      // REACH SWAN-PROW CARAVEL: curved white swan-neck prow figurehead + raised emerald sterncastle!
      const swanNeck = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.42, deckY + 0.01, 0),
        new THREE.Vector3(0.54, deckY + 0.12, 0),
        new THREE.Vector3(0.51, deckY + 0.22, 0),
        new THREE.Vector3(0.57, deckY + 0.23, 0),
      ]);
      const swanMesh = new THREE.Mesh(
        trackDynamicGeo(new THREE.TubeGeometry(swanNeck, 9, 0.019, 6, false)),
        woolCreamMat
      );
      swanMesh.castShadow = true;
      ship.add(swanMesh);

      const stern = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.11, 0.125, 0.11, 10)),
        accentMat
      );
      stern.position.set(-0.3, deckY + 0.05, 0);
      stern.castShadow = true;
      ship.add(stern);
    } else if (isTimberCog) {
      // NORTHERN TIMBER COG: high boxy wooden sterncastle + cut pine logs stacked on mid-deck!
      const castle = new THREE.Mesh(
        trackDynamicGeo(new THREE.BoxGeometry(0.24, 0.11, 0.26)),
        darkPineMat
      );
      castle.position.set(-0.27, deckY + 0.05, 0);
      castle.castShadow = true;
      ship.add(castle);

      for (const [lz, ly] of [
        [-0.045, 0.022],
        [0.045, 0.022],
        [0.0, 0.062],
      ]) {
        const log = new THREE.Mesh(geos.logGeo, oakPlankMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(0.16, deckY + ly, lz);
        ship.add(log);
      }
    } else if (isRoyalGalley) {
      // KING'S LANDING ROYAL WAR GALLEY: high gilded sterncastle + glowing stern lantern + bronze ram prow + twin oars!
      const stern = new THREE.Mesh(
        trackDynamicGeo(new THREE.BoxGeometry(0.26, 0.15, 0.23)),
        accentMat
      );
      stern.position.set(-0.32, deckY + 0.075, 0);
      stern.castShadow = true;
      ship.add(stern);
      const sternLamp = new THREE.Mesh(
        trackDynamicGeo(new THREE.OctahedronGeometry(0.028, 0)),
        lanternGlowMat
      );
      sternLamp.position.set(-0.44, deckY + 0.18, 0);
      ship.add(sternLamp);

      const ram = new THREE.Mesh(
        trackDynamicGeo(new THREE.ConeGeometry(0.032, 0.22, 6)),
        brassMedallionMat
      );
      ram.rotation.z = -Math.PI / 2;
      ram.position.set(0.58, deckY - 0.02, 0);
      ship.add(ram);

      for (const side of [-1, 1] as const) {
        for (const ox of [-0.14, 0.0, 0.14, 0.28]) {
          const oar = new THREE.Mesh(geos.oarGeo, deckTimberMat);
          oar.position.set(ox, 0.045, side * 0.19);
          oar.rotation.x = side * 0.88;
          ship.add(oar);
        }
      }
    } else if (isLateenSingle) {
      // DORNISH LATEEN DHOW: curved upturned crescent prow + terracotta amphorae on deck!
      const bow = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.01, 0.02, 0.26, 6)),
        hullMat
      );
      bow.position.set(0.48, deckY + 0.09, 0);
      bow.rotation.z = -0.82;
      ship.add(bow);
      for (const az of [-0.045, 0.045]) {
        const amph = new THREE.Mesh(geos.caskGeo, terracottaBrickMat);
        amph.scale.set(0.75, 0.95, 0.75);
        amph.position.set(-0.22, deckY, az);
        ship.add(amph);
      }
    } else if (isTwinSquare) {
      // ARBOR TWIN-MASTED WINE & GRAIN GALLEY: oak wine barrels on deck + graceful bowsprit!
      const bowsprit = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.008, 0.016, 0.26, 6)),
        hullMat
      );
      bowsprit.position.set(0.52, deckY + 0.07, 0);
      bowsprit.rotation.z = -1.08;
      ship.add(bowsprit);
      for (const bz of [-0.045, 0.045]) {
        const barrel = new THREE.Mesh(geos.caskGeo, deckTimberMat);
        barrel.scale.setScalar(0.82);
        barrel.position.set(-0.02, deckY, bz);
        ship.add(barrel);
      }
    } else {
      // Braavosi Merchantman / Pentoshi Xebec / Driftmark Velaryon Trader: sleek prow + stern deck + oars
      const stern = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.095, 0.11, 0.08, 10)),
        hullMat
      );
      stern.position.set(-0.31, deckY + 0.035, 0);
      stern.castShadow = true;
      ship.add(stern);

      const bowsprit = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.009, 0.018, 0.3, 6)),
        isVelaryon ? marbleStoneMat : isBraavosi ? brassMedallionMat : hullMat
      );
      bowsprit.position.set(0.51, deckY + 0.085, 0);
      bowsprit.rotation.z = -1.04;
      ship.add(bowsprit);

      if (isBraavosi || isVelaryon) {
        for (const side of [-1, 1] as const) {
          for (const ox of [-0.14, 0.04, 0.22]) {
            const oar = new THREE.Mesh(geos.oarGeo, deckTimberMat);
            oar.position.set(ox, 0.045, side * 0.18);
            oar.rotation.x = side * 0.88;
            ship.add(oar);
          }
        }
      }
    }

    // 3. Bespoke Mast & Rigging Architecture (Lateen Dhow | Twin-Lateen Xebec | Twin-Mast Arbor | Double-Yard Caravel | Square Cog/Longship/Galley!)
    let primarySailMesh: THREE.Mesh;

    if (isLateenSingle || isTwinLateen) {
      // Sweeping triangular Lateen sail(s) mounted along diagonal tilted lateen yards!
      const mastSpecs = isTwinLateen
        ? [
            { x: 0.15, h: 0.54, sLen: 0.56, sH: 0.44 },
            { x: -0.18, h: 0.44, sLen: 0.44, sH: 0.34 },
          ]
        : [{ x: 0.02, h: 0.62, sLen: 0.72, sH: 0.54 }];

      const sailPivot = new THREE.Group();
      ship.add(sailPivot);

      mastSpecs.forEach((ms) => {
        const mast = new THREE.Mesh(
          trackDynamicGeo(new THREE.CylinderGeometry(0.013, 0.02, ms.h, 7)),
          wetPilingMat
        );
        mast.position.set(ms.x, deckY + ms.h * 0.5, 0);
        mast.castShadow = true;
        ship.add(mast);

        // Diagonal lateen yard spar
        const yardLen = Math.hypot(ms.sLen, ms.sH);
        const yard = new THREE.Mesh(
          trackDynamicGeo(new THREE.CylinderGeometry(0.009, 0.011, yardLen, 6)),
          oakPlankMat
        );
        yard.position.set(ms.x, deckY + 0.14 + ms.sH * 0.5, 0.01);
        yard.rotation.z = Math.atan2(ms.sH, ms.sLen) - Math.PI / 2;
        ship.add(yard);

        const lateenSail = new THREE.Mesh(
          createBillowedLateenSailGeo(ms.sLen, ms.sH),
          sailMat
        );
        lateenSail.position.set(ms.x, deckY + 0.14, 0.0);
        lateenSail.castShadow = true;
        sailPivot.add(lateenSail);
      });

      // Invisible-parent-free primary sail handle (first lateen sail billows smoothly on Trade Surge!)
      primarySailMesh = sailPivot.children[0] as THREE.Mesh;
    } else if (isTwinSquare) {
      // ARBOR TWIN-MASTED GALLEY: Foremast + taller Mainmast with twin billowing honey-gold & burgundy square sails!
      const mastSpecs = [
        { x: 0.18, h: 0.56, r: 0.2, sH: 0.34, yS: 0.34 },
        { x: -0.17, h: 0.68, r: 0.23, sH: 0.4, yS: 0.4 },
      ];
      let firstSail: THREE.Mesh | null = null;
      for (const ms of mastSpecs) {
        const mast = new THREE.Mesh(
          trackDynamicGeo(new THREE.CylinderGeometry(0.014, 0.02, ms.h, 7)),
          wetPilingMat
        );
        mast.position.set(ms.x, deckY + ms.h * 0.5, 0);
        mast.castShadow = true;
        ship.add(mast);

        const yard = new THREE.Mesh(
          trackDynamicGeo(new THREE.CylinderGeometry(0.009, 0.009, ms.sH * 1.05, 6)),
          wetPilingMat
        );
        yard.rotation.x = Math.PI / 2;
        yard.position.set(ms.x + 0.01, deckY + ms.yS + ms.sH * 0.42, 0);
        ship.add(yard);

        const sail = new THREE.Mesh(
          trackDynamicGeo(
            new THREE.CylinderGeometry(ms.r, ms.r, ms.sH, 12, 1, true, -Math.PI * 0.27, Math.PI * 0.54)
          ),
          sailMat
        );
        sail.rotation.x = Math.PI / 2;
        sail.position.set(ms.x - ms.r * 0.55, deckY + ms.yS, 0);
        sail.castShadow = true;
        ship.add(sail);
        if (!firstSail) firstSail = sail;
      }
      primarySailMesh = firstSail!;
    } else {
      // Single-mast Square-Rigged Vessels (Northern Cog, Reach Double-Yard Swan Caravel, Ironborn Longship, Braavosi, Royal Galley, Velaryon)
      const mastH = isSwanCaravel ? 0.72 : isLongship ? 0.56 : 0.64;
      const mast = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.015, 0.022, mastH, 7)),
        wetPilingMat
      );
      mast.position.set(0.02, deckY + mastH * 0.5, 0);
      mast.castShadow = true;
      ship.add(mast);

      const yard = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.01, 0.01, isLongship ? 0.48 : 0.44, 6)),
        wetPilingMat
      );
      yard.rotation.x = Math.PI / 2;
      yard.position.set(0.03, deckY + mastH * 0.72, 0);
      ship.add(yard);

      const mainSail = new THREE.Mesh(
        isSwanCaravel ? geos.smallSquareSailGeo : geos.squareSailGeo,
        sailMat
      );
      mainSail.rotation.x = Math.PI / 2;
      mainSail.position.set(-0.11, deckY + (isSwanCaravel ? 0.25 : 0.31), 0);
      mainSail.castShadow = true;
      ship.add(mainSail);
      primarySailMesh = mainSail;

      if (isSwanCaravel) {
        // Upper double-yard topsail on the Reach Swan-Prow Caravel!
        const topYard = new THREE.Mesh(
          trackDynamicGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6)),
          wetPilingMat
        );
        topYard.rotation.x = Math.PI / 2;
        topYard.position.set(0.03, deckY + 0.62, 0);
        ship.add(topYard);

        const topSail = new THREE.Mesh(geos.smallSquareSailGeo, sailMat);
        topSail.scale.set(0.78, 0.74, 0.78);
        topSail.rotation.x = Math.PI / 2;
        topSail.position.set(-0.08, deckY + 0.52, 0);
        topSail.castShadow = true;
        ship.add(topSail);
      }

      // Masthead trade pennant
      const pennant = new THREE.Mesh(geos.pennantGeo, accentMat);
      pennant.rotation.z = Math.PI / 2;
      pennant.position.set(-0.04, deckY + mastH + 0.02, 0);
      ship.add(pennant);
    }

    return { ship, sailMesh: primarySailMesh };
  };

  const syncHarbors = (
    harbors: HarborState[],
    topology: BoardTopology,
    coastalSurfaceY = 0.0,
    hexes?: Record<string, HexTile>
  ) => {
    const signature =
      `${coastalSurfaceY.toFixed(3)}|` +
      harbors
        .map((h) => {
          const edge = topology.edgeById[h.coastalEdgeId];
          const adjHexId = edge?.adjacentHexIds[0];
          const sceneId = adjHexId && hexes?.[adjHexId]?.sceneId ? hexes[adjHexId].sceneId : 'default';
          return `${h.id}:${h.type}:${h.coastalEdgeId}:${h.vertexIds[0]}:${h.vertexIds[1]}:${sceneId}`;
        })
        .join(';');

    if (signature === lastHarborSignature) return;
    lastHarborSignature = signature;

    clearDynamicHarbors();

    const pilingGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.38, 7));
    const bollardGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.036, 0.045, 0.088, 8));
    const bollardRingGeo = trackDynamicGeo(new THREE.TorusGeometry(0.054, 0.012, 7, 16));

    // Petite Upright Carved Antique-Parchment & Bronze Harbor Trade Signpost Geometries (ZERO giant round ground coin!)
    const signpostPostGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.33, 8));
    const signpostBarGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 7));
    const signpostFrameGeo = trackDynamicGeo(new THREE.BoxGeometry(0.274, 0.232, 0.014));
    const signpostFaceGeo = trackDynamicGeo(new THREE.PlaneGeometry(0.256, 0.214));

    const rawGableGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 3);
    rawGableGeo.rotateZ(Math.PI / 2);
    rawGableGeo.rotateX(Math.PI / 2);
    const gableRoofGeo = trackDynamicGeo(rawGableGeo);

    // Concept Sheet 08 LAND-CARVED EMBRACING U-SHAPED HARBOR BASIN Footprint (strictly >= 0.50 from both coastal vertices!)
    // Embedded into the landward embankment terrace (n ∈ [-0.02, 0.62]) + twin embracing breakwater arms (n = 0.62..1.86, t = ±0.80..±1.00)
    // cradling an open calm inner turquoise harbor basin (n ∈ [0.62, 1.66], t ∈ [-0.80, +0.80]) & 0.88-wide navigable mouth!
    const embracingBasinShape = new THREE.Shape();
    embracingBasinShape.moveTo(-0.02, -0.58);
    embracingBasinShape.lineTo(0.46, -0.76);
    embracingBasinShape.lineTo(0.64, -1.0);
    embracingBasinShape.lineTo(1.72, -1.0);
    embracingBasinShape.lineTo(1.86, -0.82);
    embracingBasinShape.lineTo(1.86, -0.44);
    embracingBasinShape.lineTo(1.66, -0.44);
    embracingBasinShape.lineTo(1.66, -0.8);
    embracingBasinShape.lineTo(0.62, -0.8);
    embracingBasinShape.lineTo(0.62, 0.8);
    embracingBasinShape.lineTo(1.66, 0.8);
    embracingBasinShape.lineTo(1.66, 0.44);
    embracingBasinShape.lineTo(1.86, 0.44);
    embracingBasinShape.lineTo(1.86, 0.82);
    embracingBasinShape.lineTo(1.72, 1.0);
    embracingBasinShape.lineTo(0.64, 1.0);
    embracingBasinShape.lineTo(0.46, 0.76);
    embracingBasinShape.lineTo(-0.02, 0.58);
    embracingBasinShape.closePath();

    const makeIndexedExtrude = (
      shape: THREE.Shape,
      opts: THREE.ExtrudeGeometryOptions,
      yTranslate: number
    ) => {
      const raw = new THREE.ExtrudeGeometry(shape, opts);
      raw.rotateX(-Math.PI / 2);
      raw.translate(0, yTranslate, 0);
      const indexed = trackDynamicGeo(mergeVertices(raw, 1e-4));
      raw.dispose();
      return indexed;
    };

    // Grounded seabed (-0.292) -> quay deck (+0.025)
    const embracingBasinGeo = makeIndexedExtrude(
      embracingBasinShape,
      {
        depth: 0.293,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 1,
        curveSegments: 2,
      },
      -0.28
    );

    // Thin stone coping trim cap (+0.018 -> +0.036)
    const embracingCopingGeo = makeIndexedExtrude(
      embracingBasinShape,
      {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.012,
        bevelSegments: 1,
        curveSegments: 2,
      },
      0.018
    );

    // Panel 1 White Harbor heavy beamed dark-pine U-shaped timber deck (-0.024 -> +0.034)
    const embracingTimberDeckGeo = makeIndexedExtrude(
      embracingBasinShape,
      {
        depth: 0.044,
        bevelEnabled: true,
        bevelThickness: 0.007,
        bevelSize: 0.008,
        bevelSegments: 1,
        curveSegments: 2,
      },
      -0.017
    );

    // Panel 9 Driftmark (Concept Sheet 08 Bottom-Right!): Curved Horseshoe Breakwater Cove Arms!
    const curvedHorseshoeShape = new THREE.Shape();
    curvedHorseshoeShape.moveTo(-0.02, -0.58);
    curvedHorseshoeShape.lineTo(0.46, -0.76);
    curvedHorseshoeShape.lineTo(0.64, -1.0);
    curvedHorseshoeShape.lineTo(1.14, -1.02);
    curvedHorseshoeShape.lineTo(1.58, -0.92);
    curvedHorseshoeShape.lineTo(1.84, -0.64);
    curvedHorseshoeShape.lineTo(1.84, -0.43);
    curvedHorseshoeShape.lineTo(1.64, -0.43);
    curvedHorseshoeShape.lineTo(1.54, -0.72);
    curvedHorseshoeShape.lineTo(1.14, -0.82);
    curvedHorseshoeShape.lineTo(0.62, -0.8);
    curvedHorseshoeShape.lineTo(0.62, 0.8);
    curvedHorseshoeShape.lineTo(1.14, 0.82);
    curvedHorseshoeShape.lineTo(1.54, 0.72);
    curvedHorseshoeShape.lineTo(1.64, 0.43);
    curvedHorseshoeShape.lineTo(1.84, 0.43);
    curvedHorseshoeShape.lineTo(1.84, 0.64);
    curvedHorseshoeShape.lineTo(1.58, 0.92);
    curvedHorseshoeShape.lineTo(1.14, 1.02);
    curvedHorseshoeShape.lineTo(0.64, 1.0);
    curvedHorseshoeShape.lineTo(0.46, 0.76);
    curvedHorseshoeShape.lineTo(-0.02, 0.58);
    curvedHorseshoeShape.closePath();

    const curvedHorseshoeBasinGeo = makeIndexedExtrude(
      curvedHorseshoeShape,
      {
        depth: 0.293,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 1,
        curveSegments: 2,
      },
      -0.28
    );
    const curvedHorseshoeCopingGeo = makeIndexedExtrude(
      curvedHorseshoeShape,
      {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.012,
        bevelSegments: 1,
        curveSegments: 2,
      },
      0.018
    );
    const basinWaterGeo = trackDynamicGeo(new THREE.PlaneGeometry(1.06, 1.58));

    // Shared lean cargo/ship prop geometries reused across all 9-12 harbors (< 0.35 MB total!)
    const caskProfile = [
      new THREE.Vector2(0.024, 0.0),
      new THREE.Vector2(0.036, 0.03),
      new THREE.Vector2(0.038, 0.056),
      new THREE.Vector2(0.024, 0.088),
    ];
    // Shared unit hull & deck geometries (indexed via mergeVertices -> < 20 KB total across all 12 vessels!)
    const unitHullShape = new THREE.Shape();
    unitHullShape.moveTo(-0.42, -0.088);
    unitHullShape.quadraticCurveTo(-0.14, -0.152, 0.16, -0.14);
    unitHullShape.quadraticCurveTo(0.36, -0.102, 0.49, 0.0);
    unitHullShape.quadraticCurveTo(0.36, 0.102, 0.16, 0.14);
    unitHullShape.quadraticCurveTo(-0.14, 0.152, -0.42, 0.088);
    unitHullShape.quadraticCurveTo(-0.47, 0.0, -0.42, -0.088);
    const rawHullGeo = new THREE.ExtrudeGeometry(unitHullShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.02,
      bevelSegments: 1,
      curveSegments: 5,
    });
    rawHullGeo.rotateX(-Math.PI / 2);
    const baseHullGeo = trackDynamicGeo(mergeVertices(rawHullGeo, 1e-4));
    rawHullGeo.dispose();

    const rawDeckGeo = new THREE.ExtrudeGeometry(unitHullShape, {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 5,
    });
    rawDeckGeo.rotateX(-Math.PI / 2);
    const baseDeckGeo = trackDynamicGeo(mergeVertices(rawDeckGeo, 1e-4));
    rawDeckGeo.dispose();

    const sharedProps: SharedHarborPropGeos = {
      logGeo: trackDynamicGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.18, 7)),
      baleGeo: trackDynamicGeo(new THREE.CapsuleGeometry(0.032, 0.042, 4, 8)),
      sackGeo: trackDynamicGeo(new THREE.SphereGeometry(0.044, 7, 5)),
      caskGeo: trackDynamicGeo(new THREE.LatheGeometry(caskProfile, 9)),
      crateGeo: trackDynamicGeo(new THREE.BoxGeometry(0.082, 0.082, 0.082)),
      brickGeo: trackDynamicGeo(new THREE.BoxGeometry(0.058, 0.034, 0.092)),
      shieldGeo: trackDynamicGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 10)),
      oarGeo: trackDynamicGeo(new THREE.CylinderGeometry(0.0055, 0.0085, 0.26, 5)),
      pilingGeo,
      bollardGeo,
      bollardRingGeo,
      embracingBasinGeo,
      embracingCopingGeo,
      embracingTimberDeckGeo,
      curvedHorseshoeBasinGeo,
      curvedHorseshoeCopingGeo,
      basinWaterGeo,
      gableRoofGeo,
      unitBoxGeo: trackDynamicGeo(new THREE.BoxGeometry(1, 1, 1)),
      unitCylGeo: trackDynamicGeo(new THREE.CylinderGeometry(1, 1, 1, 8)),
      unitConeGeo: trackDynamicGeo(new THREE.ConeGeometry(1, 1, 8)),
      boulderGeo: trackDynamicGeo(new THREE.DodecahedronGeometry(1, 0)),
      lanternGeo: trackDynamicGeo(new THREE.OctahedronGeometry(0.03, 0)),
      pennantGeo: trackDynamicGeo(new THREE.ConeGeometry(0.026, 0.14, 3)),
      squareSailGeo: trackDynamicGeo(
        new THREE.CylinderGeometry(0.23, 0.23, 0.4, 12, 1, true, -Math.PI * 0.28, Math.PI * 0.56)
      ),
      smallSquareSailGeo: trackDynamicGeo(
        new THREE.CylinderGeometry(0.23, 0.23, 0.3, 12, 1, true, -Math.PI * 0.28, Math.PI * 0.56)
      ),
      baseHullGeo,
      baseDeckGeo,
      merlonGeo: trackDynamicGeo(new THREE.BoxGeometry(0.064, 0.064, 0.056)),
      arcadePillarGeo: trackDynamicGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.21, 7)),
      arcadeArchGeo: trackDynamicGeo(new THREE.TorusGeometry(0.082, 0.016, 6, 12, Math.PI)),
      sunspearArchGeo: trackDynamicGeo(new THREE.TorusGeometry(0.185, 0.034, 7, 14, Math.PI)),
      braavosArchGeo: trackDynamicGeo(new THREE.TorusGeometry(0.064, 0.015, 6, 12, Math.PI)),
    };

    let genericCounter = 0;

    harbors.forEach((harbor, idx) => {
      const v0 = topology.vertexById[harbor.vertexIds[0]];
      const v1 = topology.vertexById[harbor.vertexIds[1]];
      const edge = topology.edgeById[harbor.coastalEdgeId];
      if (!v0 || !v1 || !edge) return;

      const style = resolveHarborStyle(
        harbor.type,
        harbor.type === 'generic' ? genericCounter++ : idx
      );

      const harborGroup = new THREE.Group();
      harborGroup.name = `Harbor_${harbor.id}_${style}`;
      group.add(harborGroup);

      // Compute outward ocean normal from coastal edge midpoint -> harbor.oceanPos
      const outDx = harbor.oceanPos.x - edge.midpoint.x;
      const outDz = harbor.oceanPos.z - edge.midpoint.z;
      const outLen = Math.hypot(outDx, outDz) || 1;
      const nx = outDx / outLen;
      const nz = outDz / outLen;

      // Resolve host coastal hex's harmonized continental ground color for 1:1 seamless coastal terrace fusion!
      const adjHexId = edge.adjacentHexIds[0];
      const adjTile = adjHexId && hexes ? hexes[adjHexId] : undefined;
      const hostTopColor = getHarmonizedContinentGroundColor(
        adjTile?.sceneId ?? 'highgarden_meadows'
      );

      // =====================================================================
      // 1. LAND-FUSED CARVED-IN HARBOR EMBANKMENT & BREAKWATER BASIN (#391)
      // Zero water gap behind quay; coastal terrace welds seamlessly to host hex!
      // =====================================================================
      buildUnifiedHarborQuay(
        harborGroup,
        style,
        edge.midpoint.x,
        edge.midpoint.z,
        nx,
        nz,
        sharedProps,
        hostTopColor,
        idx
      );

      // Petite upright Harbor Trade Signpost sits cleanly beside the foreground quay gate (n = 0.28, t = lo * 0.34)!
      const tx = -nz;
      const tz = nx;
      const lo = nx >= 0 ? 1 : -1;
      const quayX = edge.midpoint.x + nx * 0.28 + tx * (lo * 0.34);
      const quayZ = edge.midpoint.z + nz * 0.28 + tz * (lo * 0.34);

      // =====================================================================
      // 2. MOORED BESPOKE REGIONAL VESSEL NESTLED SNUGLY INSIDE THE SHELTERED HARBOR BASIN!
      // Protected by the twin embracing outer breakwater arms at n = +1.18 (Concept Sheet 08!)
      // =====================================================================
      const { ship: shipGroup, sailMesh } = buildStyledHarborVessel(style, sharedProps);
      shipGroup.scale.setScalar(0.96);
      const shipDist = 1.18;
      const shipX = edge.midpoint.x + nx * shipDist;
      const shipZ = edge.midpoint.z + nz * shipDist;
      shipGroup.position.set(shipX, -0.122, shipZ);
      // Broadside mooring orientation nestled peacefully inside the embracing breakwater basin
      const shipYaw = Math.atan2(-nz, nx) + Math.PI / 2;
      shipGroup.rotation.y = shipYaw;
      shipGroup.traverse((o) => {
        o.userData.harborId = harbor.id;
      });
      harborGroup.add(shipGroup);

      // =====================================================================
      // 3. PETITE UPRIGHT CARVED OAK & ANTIQUE-BRONZE HARBOR TRADE SIGNPOST (#421)
      // ZERO giant flat round ground coin sticker! Cleanly readable & fades in Pure Mode (N)!
      // =====================================================================
      const badgeGroup = new THREE.Group();
      badgeGroup.name = 'HarborSignpostBadge';
      const badgeY = 0.036;
      badgeGroup.position.set(quayX, badgeY, quayZ);
      harborGroup.add(badgeGroup);

      // Per-harbor satin-bronze frame clone enables independent hover & owned champagne shimmer!
      const bezelMat = trackDynamicMat(brassMedallionMat.clone());
      applyPainterlyPieceShader(bezelMat, 'metal');
      bezelMat.emissive = new THREE.Color(0xdcb46c);
      bezelMat.emissiveIntensity = 0;

      // Turned oak post + bronze spear finial + horizontal crossbar
      const postMesh = new THREE.Mesh(signpostPostGeo, wetPilingMat);
      postMesh.position.set(-0.145, 0.165, 0);
      postMesh.castShadow = true;
      badgeGroup.add(postMesh);

      const finialMesh = new THREE.Mesh(sharedProps.lanternGeo, bezelMat);
      finialMesh.scale.setScalar(0.65);
      finialMesh.position.set(-0.145, 0.34, 0);
      badgeGroup.add(finialMesh);

      const barMesh = new THREE.Mesh(signpostBarGeo, bezelMat);
      barMesh.rotation.z = Math.PI / 2;
      barMesh.position.set(-0.005, 0.315, 0);
      badgeGroup.add(barMesh);

      // Hanging weathered antique-parchment & satin-bronze rectangular trade plaque (front + back)
      const frameMesh = new THREE.Mesh(signpostFrameGeo, bezelMat);
      frameMesh.position.set(0.005, 0.195, 0);
      frameMesh.castShadow = true;
      frameMesh.receiveShadow = true;
      badgeGroup.add(frameMesh);

      const faceMat = getBadgeFaceMat(harbor.type);
      const frontFace = new THREE.Mesh(signpostFaceGeo, faceMat);
      frontFace.name = 'HarborSignpostFace';
      frontFace.userData.isHarborBadgeFace = true;
      frontFace.position.set(0.005, 0.195, 0.0082);
      badgeGroup.add(frontFace);

      const backFace = new THREE.Mesh(signpostFaceGeo, faceMat);
      backFace.name = 'HarborSignpostFaceBack';
      backFace.userData.isHarborBadgeFace = true;
      backFace.rotation.y = Math.PI;
      backFace.position.set(0.005, 0.195, -0.0082);
      badgeGroup.add(backFace);

      // Clean vertical-Y-only orientation (smoothly rotates to face camera azimuth, zero pitch swim!)
      badgeGroup.rotation.set(0, 0, 0);
      badgeGroup.traverse((o) => {
        o.userData.harborId = harbor.id;
        o.userData.isHarborBadge = true;
      });

      // Lightweight invisible 3D hit collider covering BOTH unified quay medallion & moored vessel
      const hitMesh = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.94, 0.96, 0.9, 12)),
        trackDynamicMat(
          new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        )
      );
      hitMesh.position.set(edge.midpoint.x + nx * 1.06, 0.26, edge.midpoint.z + nz * 1.06);
      hitMesh.userData = { kind: 'harbor', id: harbor.id, harborId: harbor.id };
      hitTargetsGroup.add(hitMesh);

      const entry: AnimatedHarborEntry = {
        harborId: harbor.id,
        shipGroup,
        sailMesh,
        badgeGroup,
        bezelMat,
        anchorPos: new THREE.Vector3(quayX, badgeY + 0.08, quayZ),
        shipBasePos: new THREE.Vector3(shipX, -0.125, shipZ),
        forwardDir: new THREE.Vector2(Math.cos(shipYaw), -Math.sin(shipYaw)),
        baseShipY: -0.125,
        baseBadgeY: badgeY,
        phase: idx * 0.85,
        hoverAmount: 0,
        surgeProgress: 0,
      };
      harborEntries.push(entry);
      harborById.set(harbor.id, entry);
    });
  };

  const setInteractionState = (
    nextHoveredId: string | null,
    nextOwnedIds: ReadonlySet<string>
  ) => {
    hoveredHarborId = nextHoveredId;
    ownedHarborIds = nextOwnedIds;
  };

  const triggerTradeSurge = (harborId: string) => {
    const entry = harborById.get(harborId);
    if (!entry) return;
    entry.surgeProgress = 1.0;

    // Emit two staggered expanding concentric champagne-gold sea-ripple rings around quay & moored galley!
    const rx = (entry.anchorPos.x + entry.shipBasePos.x) * 0.5;
    const rz = (entry.anchorPos.z + entry.shipBasePos.z) * 0.5;
    spawnSeaRipple(rx, rz, 0.0, 0.45, 2.35, 0.95);
    spawnSeaRipple(rx, rz, 0.2, 0.35, 1.85, 0.82);
  };

  const getHarborAnchorPos = (harborId: string): THREE.Vector3 | null => {
    const entry = harborById.get(harborId);
    return entry ? entry.anchorPos.clone() : null;
  };

  const setTheme = (theme: LightingTheme) => {
    const isNight = theme === 'obsidian-night';
    lanternGlowMat.emissiveIntensity = isNight ? 2.4 : 0.85;
    for (const faceMat of badgeFaceMats.values()) {
      // Pure matte antique parchment — 0.0 emissive in Day (zero glare), subtle 0.08 warmth at Night
      faceMat.color.setHex(0xffffff);
      faceMat.emissiveIntensity = isNight ? 0.08 : 0.0;
    }
  };

  const tempCamPos = new THREE.Vector3();
  const tempCamDir = new THREE.Vector3();

  const update = (
    elapsedSec: number,
    camera?: THREE.Camera,
    dtSec?: number,
    badgeOpacity = 1.0
  ) => {
    const dt =
      dtSec !== undefined
        ? Math.min(0.1, Math.max(0.0005, dtSec))
        : lastElapsedSec > 0
          ? Math.min(0.1, Math.max(0.0005, elapsedSec - lastElapsedSec))
          : 1 / 60;
    lastElapsedSec = elapsedSec;

    // Smoothly fade petite Harbor medallions when Pure Diorama Mode (`N`) is toggled (instantly restores on hover!)
    const targetBadgeAlpha = hoveredHarborId !== null ? 1.0 : THREE.MathUtils.clamp(badgeOpacity, 0, 1);
    const alphaRate = 1 - Math.exp(-dt * 10);
    currentBadgeOpacity += (targetBadgeAlpha - currentBadgeOpacity) * alphaRate;
    if (Math.abs(targetBadgeAlpha - currentBadgeOpacity) < 0.008) {
      currentBadgeOpacity = targetBadgeAlpha;
    }
    const badgeIsTransparent = currentBadgeOpacity < 0.99;
    for (const faceMat of badgeFaceMats.values()) {
      if (faceMat.transparent !== badgeIsTransparent) {
        faceMat.transparent = badgeIsTransparent;
        faceMat.needsUpdate = true;
      }
      faceMat.opacity = currentBadgeOpacity;
    }

    let globalCameraYaw: number | null = null;
    if (camera) {
      camera.getWorldPosition(tempCamPos);
      camera.getWorldDirection(tempCamDir);
      if (Math.hypot(tempCamDir.x, tempCamDir.z) > 0.02) {
        // Align all horizontal tabletop harbor coins cleanly to camera horizontal azimuth (zero parallax skew!)
        globalCameraYaw = Math.atan2(-tempCamDir.x, -tempCamDir.z);
      } else if (Math.hypot(tempCamPos.x, tempCamPos.z) > 0.05) {
        globalCameraYaw = Math.atan2(tempCamPos.x, tempCamPos.z);
      }
    }

    const hoverRate = 1 - Math.exp(-dt * 11);

    for (const entry of harborEntries) {
      const isHovered = hoveredHarborId === entry.harborId;
      const isOwned = ownedHarborIds.has(entry.harborId);

      entry.hoverAmount += ((isHovered ? 1 : 0) - entry.hoverAmount) * hoverRate;
      if (entry.surgeProgress > 0) {
        entry.surgeProgress = Math.max(0, entry.surgeProgress - dt / 1.15);
      }

      // 1. Moored Trade Galley gentle bobbing + hover rock + lively forward Trade Surge & Sail Billow!
      const t = elapsedSec * 1.45 + entry.phase;
      const surgeCurve = Math.sin(entry.surgeProgress * Math.PI);
      const surgeOsc = Math.sin(entry.surgeProgress * Math.PI * 3.0) * entry.surgeProgress;
      const hoverRock = entry.hoverAmount * Math.sin(elapsedSec * 5.2 + entry.phase) * 0.095;

      entry.shipGroup.position.set(
        entry.shipBasePos.x + entry.forwardDir.x * surgeCurve * 0.2,
        entry.baseShipY + Math.sin(t) * 0.022 + surgeCurve * 0.055 + entry.hoverAmount * 0.018,
        entry.shipBasePos.z + entry.forwardDir.y * surgeCurve * 0.2
      );
      entry.shipGroup.rotation.x =
        Math.sin(t * 0.9 + 0.5) * 0.048 + hoverRock + surgeOsc * 0.14;
      entry.shipGroup.rotation.z =
        Math.cos(t * 1.1) * 0.032 + surgeCurve * 0.12;

      // Billow sail gracefully outward during trade wind surge
      const billow = 1 + surgeCurve * 0.32 + entry.hoverAmount * 0.08;
      entry.sailMesh.scale.set(billow, 1 + surgeCurve * 0.06, 1 + surgeCurve * 0.1);

      // 2. Petite Flush-Inset Antique-Bronze Harbor Crest — smooth Pure-Mode fade & upright camera azimuth!
      entry.badgeGroup.visible = currentBadgeOpacity > 0.03;
      if (entry.bezelMat.transparent !== badgeIsTransparent) {
        entry.bezelMat.transparent = badgeIsTransparent;
        entry.bezelMat.needsUpdate = true;
      }
      entry.bezelMat.opacity = currentBadgeOpacity;

      const badgeScale = 1 + entry.hoverAmount * 0.14 + surgeCurve * 0.16;
      entry.badgeGroup.scale.set(badgeScale, 1, badgeScale);
      entry.badgeGroup.position.y = entry.baseBadgeY;

      const ownedGlow = isOwned ? 0.22 + 0.06 * Math.sin(elapsedSec * 2.0 + entry.phase) : 0;
      const hoverGlow = entry.hoverAmount * (isOwned ? 0.62 : 0.38);
      const surgeGlow = surgeCurve * 1.15;
      entry.bezelMat.emissiveIntensity = ownedGlow + hoverGlow + surgeGlow;

      if (globalCameraYaw !== null) {
        entry.badgeGroup.rotation.set(0, globalCameraYaw, 0);
      }
    }

    // 3. Expanding Concentric Champagne-Gold Sea-Ripple Rings
    for (let i = activeRipples.length - 1; i >= 0; i--) {
      const r = activeRipples[i];
      r.age += dt;
      if (r.age < r.delay) continue;
      const p = (r.age - r.delay) / r.duration;
      if (p >= 1) {
        rippleGroup.remove(r.mesh);
        r.mat.dispose();
        activeRipples.splice(i, 1);
        continue;
      }
      const eased = 1 - Math.pow(1 - p, 2.2);
      const radius = r.startR + (r.endR - r.startR) * eased;
      r.mesh.scale.setScalar(radius);
      const fadeIn = Math.min(1, p * 5);
      r.mat.opacity = fadeIn * (1 - p) * 0.82;
    }
  };

  const dispose = () => {
    clearDynamicHarbors();
    for (const r of activeRipples) {
      rippleGroup.remove(r.mesh);
      r.mat.dispose();
    }
    activeRipples.length = 0;
    sharedRippleGeo.dispose();
    oakPlankMat.dispose();
    wetPilingMat.dispose();
    coastalStoneMat.dispose();
    hullTimberMat.dispose();
    deckTimberMat.dispose();
    brassMedallionMat.dispose();
    lanternGlowMat.dispose();
    for (const m of extraStaticMats) m.dispose();
    for (const m of badgeFaceMats.values()) m.dispose();
    for (const m of sailMats.values()) m.dispose();
    for (const m of styleAccentMats.values()) m.dispose();
    for (const m of styleHullMats.values()) m.dispose();
    badgeFaceMats.clear();
    sailMats.clear();
    styleAccentMats.clear();
    styleHullMats.clear();
  };

  return {
    group,
    hitTargetsGroup,
    syncHarbors,
    setInteractionState,
    triggerTradeSurge,
    getHarborAnchorPos,
    hasActiveVfx: () =>
      activeRipples.length > 0 || harborEntries.some((h) => h.surgeProgress > 0),
    update,
    setTheme,
    dispose,
  };
}

// Re-export ResourceType reference safeguard so unused import checks never complain
export type { ResourceType };
