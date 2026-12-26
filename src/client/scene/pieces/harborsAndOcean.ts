import * as THREE from 'three';
import type {
  BoardTopology,
  HarborState,
  HarborType,
  LightingTheme,
  ResourceType,
} from '../../../shared/types';
import { HEX_RADIUS } from '../../../shared/hexTopology';

export interface OceanAndAstrolabeHandle {
  group: THREE.Group;
  /** Invisible annular hit collider covering the physical Astrolabe bezel for 1:1 mouse grab-and-spin! */
  astrolabeGrabTarget: THREE.Mesh;
  /**
   * Dynamically scales the GoT Celestial Brass Astrolabe border, coastal surf halo,
   * and Narrow Sea expanse to fit 19-hex (4p), 30-hex (5-6p), and 37-hex (7-8p) maps!
   */
  syncTopology(topology: BoardTopology): void;
  /** Softly illuminates brushed champagne-gold bezel rails when hovered or actively grabbed. */
  setBezelHover(hovered: boolean, grabbing: boolean): void;
  /** Sets manual Astrolabe bezel rotation (rad) with counter-rotating inner vernier gear ratio (-1.5x). */
  setManualRotation(angleRad: number): void;
  getManualRotation(): number;
  update(elapsedSec: number): void;
  setTheme(theme: LightingTheme): void;
  dispose(): void;
}

export function computeTopologyOuterRadius(topology: BoardTopology): number {
  let maxR = 0;
  for (const h of topology.harborSlots) {
    const r = Math.hypot(h.oceanPos.x, h.oceanPos.z) + 0.92;
    if (r > maxR) maxR = r;
  }
  for (const v of topology.vertices) {
    const r = Math.hypot(v.pos.x, v.pos.z) + 2.85;
    if (r > maxR) maxR = r;
  }
  return Math.max(12.25, maxR);
}

export interface HarborsLayerHandle {
  group: THREE.Group;
  /** Lightweight invisible 3D hit colliders covering each Harbor medallion & moored Trade Galley (`userData.harborId`). */
  hitTargetsGroup: THREE.Group;
  /**
   * Rebuilds the 9-12 3D harbors whenever the board's harbor layout changes.
   * Connects each harbor with twin wooden-and-stone jetties directly from its 2 coastal vertices!
   */
  syncHarbors(
    harbors: HarborState[],
    topology: BoardTopology,
    coastalSurfaceY?: number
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
  update(elapsedSec: number, camera?: THREE.Camera, dtSec?: number): void;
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
// PROCEDURAL TEXTURES FOR ASTROLABE ENGRAVINGS, SAILS & HARBOR BADGES
// ============================================================================

interface HorologicalEnamelTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface HorologicalAtlasTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Builds a flat annular ring in the XZ plane with exact tiled polar strip UVs:
 * - u ∈ [0, uRepeat] runs clockwise 360° starting from North (-Z -> +X -> +Z -> -X)
 * - v ∈ [0, 1] spans 100% of the radial dial width (innerR -> outerR)
 * Tiling uRepeat = 12 gives 2048px per 30° arc (~68px per degree!) with near-1:1 aspect ratio.
 */
function createPolarAnnulusGeometry(
  innerR: number,
  outerR: number,
  segments = 144,
  uRepeat = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    // Inner edge vertex (v = 0)
    positions.push(sinA * innerR, 0, -cosA * innerR);
    normals.push(0, 1, 0);
    uvs.push(t * uRepeat, 0);

    // Outer edge vertex (v = 1)
    positions.push(sinA * outerR, 0, -cosA * outerR);
    normals.push(0, 1, 0);
    uvs.push(t * uRepeat, 1);

    if (i < segments) {
      const base = i * 2;
      // Winding ordered so face normals point cleanly UP (+Y)
      indices.push(base, base + 2, base + 1);
      indices.push(base + 2, base + 3, base + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Layer 1: Seamless 12x-tiled Grand-Feu Deep Royal-Navy Horological Enamel & Gold Graduation Track
 * (1536x384 per 30° arc -> razor-sharp ~51px per degree on 2x Retina displays!).
 */
function createHorologicalEnamelTextures(): HorologicalEnamelTextures {
  const W = 2048;
  const H = 512;
  const outW = 1536;
  const outH = 384;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = outW;
  colorCanvas.height = outH;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = outW;
  bumpCanvas.height = outH;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = outW;
  roughCanvas.height = outH;
  const rCtx = roughCanvas.getContext('2d');

  if (cCtx && bCtx && rCtx) {
    cCtx.scale(outW / W, outH / H);
    bCtx.scale(outW / W, outH / H);
    rCtx.scale(outW / W, outH / H);
    // 1. Deep glossy Grand-Feu obsidian-navy enamel base (modulated smoothly per theme via material.color!)
    const enamelGrad = cCtx.createLinearGradient(0, 0, 0, H);
    enamelGrad.addColorStop(0.0, '#121B2B');
    enamelGrad.addColorStop(0.14, '#1B2B44');
    enamelGrad.addColorStop(0.5, '#223554');
    enamelGrad.addColorStop(0.86, '#1B2B44');
    enamelGrad.addColorStop(1.0, '#121B2B');
    cCtx.fillStyle = enamelGrad;
    cCtx.fillRect(0, 0, W, H);

    // Glossy enamel recessed base (bump = 96, roughness ~ 0.30 -> #4E4E4E)
    bCtx.fillStyle = '#606060';
    bCtx.fillRect(0, 0, W, H);
    rCtx.fillStyle = '#4E4E4E';
    rCtx.fillRect(0, 0, W, H);

    // 2. Subtle engine-turned guilloché shimmer waves inside the deep enamel field
    cCtx.strokeStyle = 'rgba(247, 227, 178, 0.08)';
    cCtx.lineWidth = 2.2;
    for (const cy of [150, 256, 362]) {
      cCtx.beginPath();
      for (let i = 0; i <= 128; i++) {
        const px = (i / 128) * W;
        const py = cy + Math.sin((i / 128) * Math.PI * 2 * 16) * 10;
        if (i === 0) cCtx.moveTo(px, py);
        else cCtx.lineTo(px, py);
      }
      cCtx.stroke();
    }

    // 3. Bright burnished-gold border fillets & inner chapter frame rails (clear of central emblem corridor!)
    const drawGoldBand = (y: number, h: number, bright = true) => {
      cCtx.fillStyle = bright ? '#F7E3B2' : '#D4B677';
      cCtx.fillRect(0, y, W, h);
      bCtx.fillStyle = bright ? '#EBEBEB' : '#C8C8C8';
      bCtx.fillRect(0, y, W, h);
      rCtx.fillStyle = '#2B2B2B';
      rCtx.fillRect(0, y, W, h);
    };

    drawGoldBand(8, 12, true);
    drawGoldBand(78, 5, false);
    drawGoldBand(429, 5, false);
    drawGoldBand(492, 12, true);

    // 4. Crisp high-contrast 5° & 15° luminous gold watchmaker graduation ticks (6 intervals per 30° tile)
    const drawTick = (x: number, y0: number, y1: number, w: number, major: boolean) => {
      const stamp = (dx: number) => {
        cCtx.fillStyle = major ? '#FCEBC0' : '#D9BC7E';
        cCtx.fillRect(dx - w * 0.5, y0, w, y1 - y0);
        bCtx.fillStyle = major ? '#F4F4F4' : '#CCCCCC';
        bCtx.fillRect(dx - w * 0.5, y0, w, y1 - y0);
        rCtx.fillStyle = '#242424';
        rCtx.fillRect(dx - w * 0.5, y0, w, y1 - y0);
      };
      stamp(x);
      if (x < 32) stamp(x + W);
      if (x > W - 32) stamp(x - W);
    };

    for (let deg = 0; deg < 30; deg++) {
      const x = (deg / 30) * W;
      const is15 = deg % 15 === 0;
      const is5 = deg % 5 === 0;
      if (is15) {
        drawTick(x, 20, 74, 15, true);
        drawTick(x, 438, 492, 15, true);
      } else if (is5) {
        drawTick(x, 22, 68, 9.5, true);
        drawTick(x, 444, 490, 9.5, true);
      } else {
        drawTick(x, 22, 46, 3.4, false);
        drawTick(x, 466, 490, 3.4, false);
      }
    }
  }

  const configureTex = (
    canvas: HTMLCanvasElement,
    isColor: boolean
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapNearestFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 16;
    tex.userData = { ...(tex.userData || {}), sharpText: true };
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(colorCanvas, true),
    bumpMap: configureTex(bumpCanvas, false),
    roughnessMap: configureTex(roughCanvas, false),
  };
}

type AstrolabeEmblemId =
  | 'N'
  | 'E'
  | 'S'
  | 'W'
  | 'I'
  | 'II'
  | 'IV'
  | 'V'
  | 'VII'
  | 'VIII'
  | 'X'
  | 'XI'
  | 'stark'
  | 'lannister'
  | 'targaryen'
  | 'baratheon'
  | 'tyrell'
  | 'greyjoy'
  | 'martell'
  | 'arryn'
  | 'sunstar';

const ATLAS_GRID = 5;
const ATLAS_TILE_ORDER: readonly AstrolabeEmblemId[] = [
  'N', 'E', 'S', 'W', 'sunstar',
  'I', 'II', 'IV', 'V', 'VII',
  'VIII', 'X', 'XI', 'stark', 'lannister',
  'targaryen', 'baratheon', 'tyrell', 'greyjoy', 'martell',
  'arryn',
] as const;

/**
 * Draws a single bold, museum-sculpted burnished-gold Westeros emblem, Roman numeral, or cardinal
 * into a 1:1 square tile (centered at 0,0, radius ~180) with ZERO aspect distortion!
 */
function drawAstrolabeTile(
  ctx: CanvasRenderingContext2D,
  id: AstrolabeEmblemId,
  isBump: boolean
): void {
  const goldBright = isBump ? '#FFFFFF' : '#FFF1C7';
  const goldMain = isBump ? '#E8E8E8' : '#F7E3B2';
  const goldDeep = isBump ? '#B0B0B0' : '#CCA85E';
  const enamelDark = isBump ? '#222222' : '#121B2B';

  const makeGoldGrad = (r: number) => {
    if (isBump) return '#F0F0F0';
    const g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#FFF6D8');
    g.addColorStop(0.5, '#F5DC9F');
    g.addColorStop(1, '#CFA657');
    return g;
  };

  // Bold gilded double circular medallion ring for Great House emblems
  const drawHouseMedallionFrame = () => {
    ctx.beginPath();
    ctx.arc(0, 0, 174, 0, Math.PI * 2);
    ctx.fillStyle = isBump ? '#303030' : 'rgba(13, 21, 35, 0.9)';
    ctx.fill();

    ctx.strokeStyle = makeGoldGrad(174);
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 168, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = goldDeep;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 148, 0, Math.PI * 2);
    ctx.stroke();
  };

  // 1. Cardinal Compass Cartouches (N · E · S · W)
  if (id === 'N' || id === 'E' || id === 'S' || id === 'W') {
    const romanMap: Record<'N' | 'E' | 'S' | 'W', string> = {
      N: 'XII',
      E: 'III',
      S: 'VI',
      W: 'IX',
    };
    ctx.fillStyle = isBump ? '#383838' : 'rgba(12, 20, 34, 0.95)';
    ctx.strokeStyle = makeGoldGrad(170);
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.roundRect(-176, -158, 352, 316, 36);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = goldDeep;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-156, -138, 312, 276, 26);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 188px Cinzel, "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = !isBump && id === 'N' ? '#D6F0FF' : makeGoldGrad(120);
    ctx.fillText(id, 0, -24);

    ctx.font = '700 62px Cinzel, Georgia, serif';
    ctx.fillStyle = goldMain;
    ctx.fillText(romanMap[id], 0, 102);
    return;
  }

  // 2. Bold Thick Engraved Roman Numerals (I, II, IV, V, VII, VIII, X, XI)
  if (
    id === 'I' ||
    id === 'II' ||
    id === 'IV' ||
    id === 'V' ||
    id === 'VII' ||
    id === 'VIII' ||
    id === 'X' ||
    id === 'XI'
  ) {
    ctx.fillStyle = goldDeep;
    ctx.fillRect(-130, -148, 260, 11);
    ctx.fillRect(-130, 137, 260, 11);

    for (const sx of [-166, 166]) {
      ctx.fillStyle = goldMain;
      ctx.beginPath();
      ctx.moveTo(sx, -18);
      ctx.lineTo(sx + 16, 0);
      ctx.lineTo(sx, 18);
      ctx.lineTo(sx - 16, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = id === 'VIII' ? 176 : id === 'VII' ? 198 : 236;
    ctx.font = `800 ${fontSize}px Cinzel, "Cormorant Garamond", Georgia, serif`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = isBump ? '#181818' : 'rgba(11, 17, 28, 0.78)';
    ctx.strokeText(id, 0, 6);
    ctx.fillStyle = makeGoldGrad(140);
    ctx.fillText(id, 0, 6);
    return;
  }

  // 3. Radiant 8-Pointed GoT Celestial Astrolabe Sun-Star
  if (id === 'sunstar') {
    ctx.fillStyle = makeGoldGrad(165);
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? (i % 4 === 0 ? 174 : 132) : 52;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = enamelDark;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = goldBright;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 4. 8 Iconic Game of Thrones Great House Emblems inside Gilded Medallion Cartouches!
  drawHouseMedallionFrame();
  ctx.fillStyle = makeGoldGrad(135);
  ctx.strokeStyle = makeGoldGrad(135);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (id) {
    case 'stark': {
      // Bold Proud Direwolf Head Profile facing right
      ctx.beginPath();
      ctx.moveTo(-98, 92);
      ctx.lineTo(-104, 18);
      ctx.lineTo(-68, -28);
      ctx.lineTo(-82, -108);
      ctx.lineTo(-22, -62);
      ctx.lineTo(6, -112);
      ctx.lineTo(28, -48);
      ctx.lineTo(118, -14);
      ctx.lineTo(114, 18);
      ctx.lineTo(62, 26);
      ctx.lineTo(94, 54);
      ctx.lineTo(42, 62);
      ctx.lineTo(14, 102);
      ctx.lineTo(-32, 74);
      ctx.lineTo(-64, 108);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = enamelDark;
      ctx.beginPath();
      ctx.moveTo(14, -22);
      ctx.lineTo(46, -12);
      ctx.lineTo(24, 2);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'lannister': {
      // Bold Radiant Crowned Lion Head
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 128 : 88;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r + 14;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-62, -74);
      ctx.lineTo(-76, -132);
      ctx.lineTo(-26, -100);
      ctx.lineTo(0, -142);
      ctx.lineTo(26, -100);
      ctx.lineTo(76, -132);
      ctx.lineTo(62, -74);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = enamelDark;
      ctx.beginPath();
      ctx.arc(-30, 0, 13, 0, Math.PI * 2);
      ctx.arc(30, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-22, 34);
      ctx.lineTo(22, 34);
      ctx.lineTo(0, 62);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'targaryen': {
      // Bold Iconic Spread-Winged Dragon Silhouette
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 12, -16);
        ctx.quadraticCurveTo(side * 66, -110, side * 128, -56);
        ctx.quadraticCurveTo(side * 116, 12, side * 124, 58);
        ctx.quadraticCurveTo(side * 86, 36, side * 72, 68);
        ctx.quadraticCurveTo(side * 44, 34, side * 24, 58);
        ctx.lineTo(side * 12, 18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, -124);
      ctx.lineTo(28, -82);
      ctx.lineTo(18, -32);
      ctx.lineTo(24, 48);
      ctx.lineTo(44, 108);
      ctx.lineTo(0, 132);
      ctx.lineTo(-44, 108);
      ctx.lineTo(-24, 48);
      ctx.lineTo(-18, -32);
      ctx.lineTo(-28, -82);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'baratheon': {
      // Bold Crowned Stag Head & Sweeping Branching Antlers
      ctx.beginPath();
      ctx.moveTo(0, 126);
      ctx.lineTo(36, 46);
      ctx.lineTo(42, -10);
      ctx.lineTo(0, 8);
      ctx.lineTo(-42, -10);
      ctx.lineTo(-36, 46);
      ctx.closePath();
      ctx.fill();

      ctx.lineWidth = 16;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 22, -4);
        ctx.quadraticCurveTo(side * 110, -24, side * 108, -108);
        ctx.stroke();

        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(side * 64, -22);
        ctx.lineTo(side * 54, -84);
        ctx.moveTo(side * 96, -54);
        ctx.lineTo(side * 130, -82);
        ctx.moveTo(side * 94, -82);
        ctx.lineTo(side * 66, -124);
        ctx.stroke();
        ctx.lineWidth = 16;
      }

      ctx.beginPath();
      ctx.moveTo(-36, -42);
      ctx.lineTo(-42, -88);
      ctx.lineTo(-16, -66);
      ctx.lineTo(0, -102);
      ctx.lineTo(16, -66);
      ctx.lineTo(42, -88);
      ctx.lineTo(36, -42);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'tyrell': {
      // Bold 5-Petal Highgarden Tudor Rose
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 68, Math.sin(a) * 68, 58, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = enamelDark;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + Math.PI / 5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 32);
        ctx.lineTo(Math.cos(a) * 116, Math.sin(a) * 116);
        ctx.stroke();
      }
      ctx.fillStyle = goldBright;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'greyjoy': {
      // Bold Ironborn Golden Kraken Silhouette
      ctx.beginPath();
      ctx.moveTo(0, -128);
      ctx.lineTo(66, -34);
      ctx.lineTo(44, 14);
      ctx.lineTo(-44, 14);
      ctx.lineTo(-66, -34);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 16;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 34, 6);
        ctx.bezierCurveTo(side * 124, 10, side * 126, 86, side * 78, 92);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(side * 22, 12);
        ctx.bezierCurveTo(side * 82, 54, side * 72, 118, side * 34, 122);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(side * 10, 14);
        ctx.bezierCurveTo(side * 34, 72, side * 20, 112, side * 6, 128);
        ctx.stroke();
      }
      break;
    }

    case 'martell': {
      // Bold Radiant 8-Ray Dorne Sun Pierced by Diagonal Golden Spear
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 === 0 ? 112 : 66;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = enamelDark;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-118, 118);
      ctx.lineTo(118, -118);
      ctx.stroke();

      ctx.strokeStyle = goldBright;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(-116, 116);
      ctx.lineTo(108, -108);
      ctx.stroke();

      ctx.fillStyle = goldBright;
      ctx.beginPath();
      ctx.moveTo(132, -132);
      ctx.lineTo(104, -68);
      ctx.lineTo(68, -104);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'arryn': {
      // Bold Crescent Moon Cradling a Soaring Eyrie Falcon
      ctx.beginPath();
      ctx.arc(-8, 4, 114, 0.45, Math.PI * 2 - 0.45, false);
      ctx.arc(34, 4, 92, Math.PI * 2 - 0.62, 0.62, true);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-18, -82);
      ctx.lineTo(44, -22);
      ctx.lineTo(114, -46);
      ctx.lineTo(64, 16);
      ctx.lineTo(94, 72);
      ctx.lineTo(20, 32);
      ctx.lineTo(-22, 64);
      ctx.lineTo(-6, 8);
      ctx.lineTo(-56, -24);
      ctx.lineTo(2, -32);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

/**
 * Layer 2: Single 1536x1536 (5x5 grid) transparent burnished-gold Emblem & Numeral Atlas
 * giving ~307x307 square 1:1 Retina resolution per medallion with zero circumferential stretch!
 */
function createHorologicalAtlasTextures(): HorologicalAtlasTextures {
  const SIZE = 1536;
  const CELL = SIZE / ATLAS_GRID;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = SIZE;
  colorCanvas.height = SIZE;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = SIZE;
  bumpCanvas.height = SIZE;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    cCtx.clearRect(0, 0, SIZE, SIZE);
    bCtx.fillStyle = '#000000';
    bCtx.fillRect(0, 0, SIZE, SIZE);

    ATLAS_TILE_ORDER.forEach((id, idx) => {
      const col = idx % ATLAS_GRID;
      const row = Math.floor(idx / ATLAS_GRID);
      const cx = (col + 0.5) * CELL;
      const cy = (row + 0.5) * CELL;
      const tileScale = (CELL * 0.47) / 180;

      cCtx.save();
      cCtx.translate(cx, cy);
      cCtx.scale(tileScale, tileScale);
      drawAstrolabeTile(cCtx, id, false);
      cCtx.restore();

      bCtx.save();
      bCtx.translate(cx, cy);
      bCtx.scale(tileScale, tileScale);
      drawAstrolabeTile(bCtx, id, true);
      bCtx.restore();
    });
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapNearestFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 16;
    tex.userData = { ...(tex.userData || {}), sharpText: true };
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(colorCanvas, true),
    bumpMap: configure(bumpCanvas, false),
  };
}

/**
 * Builds ONE single merged BufferGeometry containing all 24 curved 1:1 burnished-gold
 * House Medallions, Roman Numerals, Celestial Sun-Stars, and N·E·S·W Cardinal Cartouches
 * flush on the recessed enamel dial! Front-half stations (105°..255°) flip upright toward player.
 */
function createAstrolabePlaqueAtlasGeometry(
  innerR: number,
  outerR: number
): THREE.BufferGeometry {
  const meanR = (innerR + outerR) * 0.5;
  const radialH = outerR - innerR;

  const stations: Array<{ azDeg: number; id: AstrolabeEmblemId; widthFactor: number }> = [
    { azDeg: 0, id: 'N', widthFactor: 1.24 },
    { azDeg: 15, id: 'stark', widthFactor: 1.02 },
    { azDeg: 30, id: 'I', widthFactor: 1.05 },
    { azDeg: 45, id: 'sunstar', widthFactor: 1.02 },
    { azDeg: 60, id: 'II', widthFactor: 1.08 },
    { azDeg: 75, id: 'arryn', widthFactor: 1.02 },
    { azDeg: 90, id: 'E', widthFactor: 1.24 },
    { azDeg: 105, id: 'targaryen', widthFactor: 1.02 },
    { azDeg: 120, id: 'IV', widthFactor: 1.12 },
    { azDeg: 135, id: 'sunstar', widthFactor: 1.02 },
    { azDeg: 150, id: 'V', widthFactor: 1.08 },
    { azDeg: 165, id: 'baratheon', widthFactor: 1.02 },
    { azDeg: 180, id: 'S', widthFactor: 1.24 },
    { azDeg: 195, id: 'martell', widthFactor: 1.02 },
    { azDeg: 210, id: 'VII', widthFactor: 1.16 },
    { azDeg: 225, id: 'sunstar', widthFactor: 1.02 },
    { azDeg: 240, id: 'VIII', widthFactor: 1.24 },
    { azDeg: 255, id: 'tyrell', widthFactor: 1.02 },
    { azDeg: 270, id: 'W', widthFactor: 1.24 },
    { azDeg: 285, id: 'lannister', widthFactor: 1.02 },
    { azDeg: 300, id: 'X', widthFactor: 1.08 },
    { azDeg: 315, id: 'sunstar', widthFactor: 1.02 },
    { azDeg: 330, id: 'XI', widthFactor: 1.12 },
    { azDeg: 345, id: 'greyjoy', widthFactor: 1.02 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const subSegs = 6;
  const pad = 0.004;

  let vertCursor = 0;

  for (const st of stations) {
    const tileIdx = ATLAS_TILE_ORDER.indexOf(st.id);
    if (tileIdx < 0) continue;
    const col = tileIdx % ATLAS_GRID;
    const row = Math.floor(tileIdx / ATLAS_GRID);

    const uMin = col / ATLAS_GRID + pad;
    const uMax = (col + 1) / ATLAS_GRID - pad;
    const vTop = 1 - row / ATLAS_GRID - pad;
    const vBot = 1 - (row + 1) / ATLAS_GRID + pad;

    const centerAngle = THREE.MathUtils.degToRad(st.azDeg);
    const arcRad = (radialH * st.widthFactor) / meanR;
    const flipFront = st.azDeg > 100 && st.azDeg < 260;

    for (let s = 0; s <= subSegs; s++) {
      const f = s / subSegs;
      const a = centerAngle + (f - 0.5) * arcRad;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);

      const lu = flipFront ? 1 - f : f;
      const texU = uMin + lu * (uMax - uMin);
      const texVInner = flipFront ? vTop : vBot;
      const texVOuter = flipFront ? vBot : vTop;

      positions.push(sinA * innerR, 0, -cosA * innerR);
      normals.push(0, 1, 0);
      uvs.push(texU, texVInner);

      positions.push(sinA * outerR, 0, -cosA * outerR);
      normals.push(0, 1, 0);
      uvs.push(texU, texVOuter);

      if (s < subSegs) {
        const b = vertCursor + s * 2;
        indices.push(b, b + 2, b + 1);
        indices.push(b + 2, b + 3, b + 1);
      }
    }
    vertCursor += (subSegs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createSailTexture(harborType: HarborType): THREE.CanvasTexture {
  const pal = HARBOR_PALETTE[harborType];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base woven sailcloth
    ctx.fillStyle = pal.sailPrimary;
    ctx.fillRect(0, 0, size, size);

    // Vertical heraldic maritime stripes
    ctx.fillStyle = pal.sailStripe;
    const stripes = 5;
    const stripeW = size / (stripes * 2 - 1);
    for (let i = 1; i < stripes * 2 - 1; i += 2) {
      ctx.fillRect(i * stripeW, 0, stripeW, size);
    }

    // Subtle canvas stitching & wind shading gradient
    const shade = ctx.createLinearGradient(0, 0, 0, size);
    shade.addColorStop(0, 'rgba(255,255,255,0.16)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);

    // Top & bottom hem borders
    ctx.fillStyle = '#78350f';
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

// Module-level global texture caches shared across all harbors & remounts (6 pairs total -> ~2 MB VRAM!)
const globalHarborBadgeTextures = new Map<HarborType, THREE.CanvasTexture>();
const globalHarborSailTextures = new Map<HarborType, THREE.CanvasTexture>();

function getCachedHarborSailTexture(type: HarborType): THREE.CanvasTexture {
  let tex = globalHarborSailTextures.get(type);
  if (!tex) {
    tex = createSailTexture(type);
    globalHarborSailTextures.set(type, tex);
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
  const size = 512;
  const outSize = 512;
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Deep antique-bronze perimeter band framing the calm matte parchment coin
    ctx.fillStyle = '#6B5436';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.496, 0, Math.PI * 2);
    ctx.fill();

    // Calm matte warm antique parchment face (#D8CBB2 -> #CBBBA0) — zero glare, zero inner clutter!
    const faceGrad = ctx.createRadialGradient(cx, cy - 22, 16, cx, cy, size * 0.46);
    faceGrad.addColorStop(0, '#D8CBB2');
    faceGrad.addColorStop(0.75, '#D1C2A6');
    faceGrad.addColorStop(1, '#CBBBA0');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.462, 0, Math.PI * 2);
    ctx.fill();

    // Single crisp resource-tinted rim inlay (no cluttered inner hairline rings!)
    ctx.strokeStyle = pal.accentHex;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.436, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp bold language-neutral vector emblem cleanly seated in upper half
    ctx.save();
    ctx.translate(cx, cy - 102);
    ctx.scale(0.92, 0.92);
    drawHarborResourceEmblem(ctx, type, 0, 0);
    ctx.restore();

    // Clean high-contrast divider bar separating emblem and large ratio numeral
    ctx.strokeStyle = 'rgba(56, 44, 28, 0.48)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 118, cy - 2);
    ctx.lineTo(cx + 118, cy - 2);
    ctx.stroke();

    // Large heavy-weight 196px obsidian-navy ratio numeral ("3:1" or "2:1") — effortlessly readable!
    ctx.font = '900 196px Cinzel, "Cormorant Garamond", Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.strokeText(pal.ratioText, cx, cy + 104);
    ctx.fillStyle = '#0F172A';
    ctx.fillText(pal.ratioText, cx, cy + 104);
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
// 1. NARROW SEA / SUNSET SEA & GOT CELESTIAL BRASS ASTROLABE BORDER
// ============================================================================

// ============================================================================
// LIVE FLOWING GLSL NARROW SEA / SUNSET SEA SHADER (Multi-Directional Swells,
// Coastal Turquoise Shoal Caustics, Sun/Moon Specular Sparkles & Lapping Surf!)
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
  uniform float uAstrolabeRadius;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSpecColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunDir;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  // Smooth value noise for organic non-repeating ocean swells & caustics (zero stripes!)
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

  // Multi-directional flowing wave heightfield (drifts organically with uTime!)
  float waveHeight(vec2 p, float t) {
    // Domain-warped directional current sweeping smoothly NE -> SW across the Narrow Sea
    vec2 flowA = p * 0.42 + vec2(t * 0.34, t * 0.22);
    vec2 flowB = p * 0.74 + vec2(-t * 0.26, t * 0.31);
    vec2 flowC = p * 1.35 + vec2(t * 0.42, -t * 0.28);

    float w1 = vnoise(flowA + vec2(vnoise(flowB * 0.6) * 0.65));
    float w2 = vnoise(flowB * 1.15);
    float w3 = vnoise(flowC);

    // Gentle swell undulation
    float swell = 0.5 + 0.5 * sin(dot(p, vec2(0.46, 0.31)) + t * 1.25 + w1 * 2.1);
    return w1 * 0.44 + w2 * 0.28 + w3 * 0.14 + swell * 0.14;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float distCenter = length(p);

    // Analytical finite-difference normal for shimmering live wave slopes
    float eps = 0.14;
    float hC = waveHeight(p, uTime);
    float hX = waveHeight(p + vec2(eps, 0.0), uTime);
    float hZ = waveHeight(p + vec2(0.0, eps), uTime);
    vec3 N = normalize(vec3((hC - hX) * 1.15, 1.0, (hC - hZ) * 1.15));

    // Radial bathymetry: shallow turquoise lagoon around Westeros -> sapphire mid -> deep Narrow Sea
    float shoalT = smoothstep(uCoastRadius * 0.72, uAstrolabeRadius * 1.02, distCenter);
    float deepT = smoothstep(uAstrolabeRadius * 0.92, uAstrolabeRadius * 2.45, distCenter);
    vec3 baseWater = mix(uShallowColor, uMidColor, shoalT);
    baseWater = mix(baseWater, uDeepColor, deepT);

    // Flowing sunlit/moonlit turquoise current ribbons & underwater caustic lattice in the lagoon
    float c1 = vnoise(p * 0.85 + vec2(uTime * 0.45, uTime * 0.28));
    float c2 = vnoise(p * 1.05 - vec2(uTime * 0.32, -uTime * 0.41));
    float caustic = pow(clamp(1.0 - abs(c1 - c2) * 2.8, 0.0, 1.0), 3.0);
    float lagoonMask = 1.0 - smoothstep(uCoastRadius * 0.85, uAstrolabeRadius * 1.18, distCenter);
    baseWater += mix(uShallowColor, uSpecColor, 0.35) * caustic * (0.22 * lagoonMask + 0.07);

    // Visible flowing current shimmer crests across the sea
    float crest = smoothstep(0.62, 0.86, hC);
    baseWater = mix(baseWater, baseWater * 1.24 + uSpecColor * 0.08, crest * 0.55);

    // Animated lapping coastal surf waves around the Westeros island & harbor shore
    float shoreBand = exp(-pow((distCenter - uCoastRadius * 0.98) / (uCoastRadius * 0.16), 2.0));
    float surfWave = 0.5 + 0.5 * sin(distCenter * 3.8 - uTime * 2.2 + hC * 4.5);
    float surfFoam = shoreBand * smoothstep(0.55, 0.9, surfWave) * 0.46;

    // Gentle wake-foam ripple right inside the Astrolabe inner rim
    float rimBand = exp(-pow((distCenter - uAstrolabeRadius * 0.985) / 0.38, 2.0));
    float rimFoam = rimBand * (0.3 + 0.7 * smoothstep(0.45, 0.85, hC)) * 0.22;

    // Fresnel sky reflection + sunlit/moonlit wave-crest specular glints
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.34;
    float specSparkle = pow(max(dot(N, H), 0.0), 110.0) * 0.65 * smoothstep(0.52, 0.8, hC);

    vec3 color = baseWater;
    color = mix(color, uSpecColor * 0.55 + baseWater * 0.65, fresnel * 0.42);
    color += uSpecColor * (specBroad + specSparkle);
    color = mix(color, uFoamColor, clamp(surfFoam + rimFoam, 0.0, 0.62));

    // Radial-from-island horizon blend starting ONLY well outside the Astrolabe ring:
    // 0% haze around Westeros & harbors, seamless blend into coastal sky dome at the far horizon!
    float fogFactor = smoothstep(uAstrolabeRadius * 1.45, uAstrolabeRadius * 4.8, distCenter);
    color = mix(color, uHorizonColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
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
    // Serene deep coastal gradient (zero blinding white fog sheet at front/eye-level views!)
    vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenithColor, smoothstep(0.20, 0.80, h));
    // Whisper-subtle atmospheric coastal mist sheen right along the distant horizon line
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
  group.name = 'NarrowSeaAndAstrolabe';

  const scale = hexRadius / 2.2;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Live Flowing GLSL Narrow Sea / Sunset Sea Ocean Plane ---
  const oceanUniforms = {
    uTime: { value: 0 },
    uCoastRadius: { value: 9.6 * scale },
    uAstrolabeRadius: { value: 12.25 * scale },
    uShallowColor: { value: new THREE.Color(0x166d88) },
    uMidColor: { value: new THREE.Color(0x0c4766) },
    uDeepColor: { value: new THREE.Color(0x082940) },
    uHorizonColor: { value: new THREE.Color(0x0b2636) },
    uSpecColor: { value: new THREE.Color(0xffe9be) },
    uFoamColor: { value: new THREE.Color(0xd8f1fb) },
    uSunDir: { value: new THREE.Vector3(15, 24, 14).normalize() },
    uFogDensity: { value: 0.0065 },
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
    trackGeo(new THREE.CircleGeometry(130 * scale, 84)),
    waterMat
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.125;
  group.add(waterMesh);

  // --- Atmospheric Coastal Horizon Sky Dome (eliminates white fog wall on front/low camera angles!) ---
  const skyUniforms = {
    uHorizonColor: { value: new THREE.Color(0x2e4d66) },
    uMidSkyColor: { value: new THREE.Color(0x223c52) },
    uZenithColor: { value: new THREE.Color(0x172b3d) },
    uHorizonSheen: { value: new THREE.Color(0x1a2630) },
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

  // =========================================================================
  // PRECISION HOROLOGICAL MUSEUM ASTROLABE BEZEL (CNC TITANIUM + ENGRAVED DIAL)
  // =========================================================================
  const astrolabeGroup = new THREE.Group();
  astrolabeGroup.name = 'GoTCelestialAstrolabeFrame';
  group.add(astrolabeGroup);

  // Silky isotropic micro-satin grain for machined titanium bevels (128x128 low-VRAM, zero scanlines!)
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 128;
  grainCanvas.height = 128;
  const gCtx = grainCanvas.getContext('2d');
  if (gCtx) {
    const img = gCtx.createImageData(128, 128);
    const d = img.data;
    const twoPi = Math.PI * 2;
    for (let y = 0; y < 128; y++) {
      const v = (y / 128) * twoPi;
      for (let x = 0; x < 128; x++) {
        const u = (x / 128) * twoPi;
        const n =
          0.45 * Math.sin(u * 2 + Math.sin(v * 2)) +
          0.35 * Math.cos(v * 3 + Math.cos(u * 2)) +
          0.2 * Math.sin(u * 5 - v * 4);
        const c = Math.max(0, Math.min(255, Math.round(128 + n * 20)));
        const idx = (y * 128 + x) * 4;
        d[idx] = c;
        d[idx + 1] = c;
        d[idx + 2] = c;
        d[idx + 3] = 255;
      }
    }
    gCtx.putImageData(img, 0, 0);
  }
  const fineGrainTex = new THREE.CanvasTexture(grainCanvas);
  fineGrainTex.wrapS = THREE.RepeatWrapping;
  fineGrainTex.wrapT = THREE.RepeatWrapping;
  fineGrainTex.anisotropy = 8;
  fineGrainTex.repeat.set(6, 6);
  fineGrainTex.needsUpdate = true;
  textures.push(fineGrainTex);

  // Theme-adaptive stepped architectural titanium chassis (Slate-Titanium Night / Brushed Titanium-Silver Day)
  const caseTitaniumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2c3440,
      metalness: 0.68,
      roughness: 0.24,
      bumpMap: fineGrainTex,
      bumpScale: 0.0022,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    })
  );

  // Contrasting chamfer inlay rail (Bright Machined Silver Night / Anodized Graphite-Slate Day)
  const chamferInlayMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8a97a8,
      metalness: 0.84,
      roughness: 0.2,
      clearcoat: 0.68,
      clearcoatRoughness: 0.14,
    })
  );

  // Satin champagne-gold / pale-brass precision trim for dial lips, cardinal spines & micro-indices
  const champagneGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6cf9b,
      emissive: 0xc99c45,
      emissiveIntensity: 0.04,
      metalness: 0.9,
      roughness: 0.2,
      bumpMap: fineGrainTex,
      bumpScale: 0.0018,
      clearcoat: 0.56,
      clearcoatRoughness: 0.16,
    })
  );

  const deepBronzeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x7c6745,
      metalness: 0.84,
      roughness: 0.28,
      clearcoat: 0.44,
    })
  );

  const northIceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42,
      metalness: 0.12,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const sunOrbMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4dca2,
      emissive: 0xd9a441,
      emissiveIntensity: 0.45,
      metalness: 0.84,
      roughness: 0.2,
      clearcoat: 0.72,
    })
  );

  const enamelTextures = createHorologicalEnamelTextures();
  const atlasTextures = createHorologicalAtlasTextures();
  textures.push(
    enamelTextures.map,
    enamelTextures.bumpMap,
    enamelTextures.roughnessMap,
    atlasTextures.map,
    atlasTextures.bumpMap
  );

  // Layer 1: Deep Grand-Feu Obsidian/Royal-Navy Enamel Dial Band + Luminous Gold 5°/15° Graduation Ticks (glare-controlled!)
  const enamelDialMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: enamelTextures.map,
      bumpMap: enamelTextures.bumpMap,
      bumpScale: 0.012,
      roughnessMap: enamelTextures.roughnessMap,
      color: 0xffffff,
      metalness: 0.22,
      roughness: 1.0,
      envMapIntensity: 0.55,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
    })
  );

  // Layer 2: Bold High-Contrast Burnished-Gold House Emblems, Roman Numerals & N·E·S·W Cartouches (1:1 Zero-Stretch!)
  const goldInlayAtlasMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: atlasTextures.map,
      bumpMap: atlasTextures.bumpMap,
      bumpScale: 0.015,
      color: 0xfff5dc,
      emissive: 0xd9ad52,
      emissiveMap: atlasTextures.map,
      emissiveIntensity: 0.2,
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      transparent: true,
      alphaTest: 0.06,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Rotatable physical Astrolabe Wheel Assembly (turns 1:1 under mouse grab while Narrow Sea stays steady!)
  const astrolabeWheelGroup = new THREE.Group();
  astrolabeWheelGroup.name = 'RotatableAstrolabeWheel';
  astrolabeGroup.add(astrolabeWheelGroup);

  // Invisible Annular Grab Collider covering the entire Astrolabe Bezel (r = 12.02 .. 13.86)
  const astrolabeGrabTarget = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(12.02 * scale, 13.86 * scale, 72)),
    trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  astrolabeGrabTarget.rotation.x = -Math.PI / 2;
  astrolabeGrabTarget.position.y = 0.145;
  astrolabeGrabTarget.userData = { kind: 'astrolabe', astrolabeGrab: true };
  astrolabeGroup.add(astrolabeGrabTarget);

  // 1. Multi-Stepped CNC-Machined Titanium Bezel Chassis with Widened Recessed Enamel Channel (width = 1.02!)
  const bezelProfile = [
    new THREE.Vector2(12.12 * scale, -0.22),
    new THREE.Vector2(12.12 * scale, 0.03),
    new THREE.Vector2(12.18 * scale, 0.098), // Crisp inner 45° chamfer shoulder
    new THREE.Vector2(12.27 * scale, 0.104), // Inner titanium flange lip
    new THREE.Vector2(12.29 * scale, 0.072), // Step DOWN into widened recessed enamel dial channel!
    new THREE.Vector2(13.3 * scale, 0.072), // Recessed enamel dial channel floor (1.01 wide!)
    new THREE.Vector2(13.34 * scale, 0.122), // Step UP to outer machined titanium bezel crown wall
    new THREE.Vector2(13.52 * scale, 0.128), // Outer titanium terrace
    new THREE.Vector2(13.62 * scale, 0.068), // Crisp outer 45° chamfer bevel
    new THREE.Vector2(13.65 * scale, -0.22),
  ];
  const bezelChassis = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(bezelProfile, 128)),
    caseTitaniumMat
  );
  bezelChassis.castShadow = true;
  bezelChassis.receiveShadow = true;
  astrolabeWheelGroup.add(bezelChassis);

  // 4 Gleaming Precision-Machined Chamfer & Retainer Rails framing the deep enamel band
  const chamferSpecs: Array<{ r: number; tube: number; y: number; mat: THREE.Material }> = [
    { r: 12.165 * scale, tube: 0.022 * scale, y: 0.1, mat: champagneGoldMat },
    { r: 12.28 * scale, tube: 0.024 * scale, y: 0.106, mat: champagneGoldMat },
    { r: 13.32 * scale, tube: 0.026 * scale, y: 0.122, mat: champagneGoldMat },
    { r: 13.54 * scale, tube: 0.024 * scale, y: 0.128, mat: chamferInlayMat },
  ];
  for (const spec of chamferSpecs) {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(spec.r, spec.tube, 12, 128)),
      spec.mat
    );
    rail.rotation.x = Math.PI / 2;
    rail.position.y = spec.y;
    astrolabeWheelGroup.add(rail);
  }

  // 2A. Layer 1: Deep Grand-Feu Enamel Band + Luminous Gold 5°/15° Graduation Ticks (12x Tiled!)
  const engravedDialBand = new THREE.Mesh(
    trackGeo(createPolarAnnulusGeometry(12.285 * scale, 13.315 * scale, 144, 12)),
    enamelDialMat
  );
  engravedDialBand.position.y = 0.082;
  engravedDialBand.receiveShadow = true;
  astrolabeWheelGroup.add(engravedDialBand);

  // 2B. Layer 2: 24 Bold High-Contrast Burnished-Gold House Emblems, Roman Numerals & N·E·S·W Cartouches!
  const emblemAtlasMesh = new THREE.Mesh(
    trackGeo(createAstrolabePlaqueAtlasGeometry(12.34 * scale, 13.26 * scale)),
    goldInlayAtlasMat
  );
  emblemAtlasMesh.position.y = 0.091;
  emblemAtlasMesh.renderOrder = 2;
  astrolabeWheelGroup.add(emblemAtlasMesh);

  // 3. Outer Machined Titanium Bezel Fluting (72 Instanced Knurled Watch-Bezel Ribs — 1 draw call!)
  const fluteCount = 72;
  const fluteGeo = trackGeo(new THREE.BoxGeometry(0.044 * scale, 0.06, 0.092 * scale));
  const fluteMesh = new THREE.InstancedMesh(fluteGeo, chamferInlayMat, fluteCount);
  const instDummy = new THREE.Object3D();
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    instDummy.position.set(
      Math.sin(a) * 13.59 * scale,
      0.088,
      -Math.cos(a) * 13.59 * scale
    );
    instDummy.rotation.set(0, -a, 0);
    instDummy.scale.set(1, 1, 1);
    instDummy.updateMatrix();
    fluteMesh.setMatrixAt(i, instDummy.matrix);
  }
  fluteMesh.instanceMatrix.needsUpdate = true;
  astrolabeWheelGroup.add(fluteMesh);

  // 8 Royal-Oak Style Flush Architectural Bezel Hex Bolts seated on the outer titanium terrace (between cardinals)
  const boltCount = 8;
  const boltRingGeo = trackGeo(new THREE.CylinderGeometry(0.072 * scale, 0.078 * scale, 0.022, 6));
  const boltCoreGeo = trackGeo(new THREE.CylinderGeometry(0.044 * scale, 0.044 * scale, 0.028, 6));
  const boltRings = new THREE.InstancedMesh(boltRingGeo, champagneGoldMat, boltCount);
  const boltCores = new THREE.InstancedMesh(boltCoreGeo, caseTitaniumMat, boltCount);
  const boltAngles = [30, 60, 120, 150, 210, 240, 300, 330];
  boltAngles.forEach((deg, idx) => {
    const a = THREE.MathUtils.degToRad(deg);
    instDummy.position.set(
      Math.sin(a) * 13.435 * scale,
      0.132,
      -Math.cos(a) * 13.435 * scale
    );
    instDummy.rotation.set(0, -a, 0);
    instDummy.scale.set(1, 1, 1);
    instDummy.updateMatrix();
    boltRings.setMatrixAt(idx, instDummy.matrix);
    boltCores.setMatrixAt(idx, instDummy.matrix);
  });
  boltRings.instanceMatrix.needsUpdate = true;
  boltCores.instanceMatrix.needsUpdate = true;
  astrolabeWheelGroup.add(boltRings, boltCores);

  // 4. Mechanical Counter-Rotating Inner Clockwork Vernier Ring (counter-meshes at -1.5x as you spin bezel!)
  const innerVernierRing = new THREE.Group();
  astrolabeWheelGroup.add(innerVernierRing);

  const vernierBand = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(12.165 * scale, 12.265 * scale, 96)),
    chamferInlayMat
  );
  vernierBand.rotation.x = -Math.PI / 2;
  vernierBand.position.y = 0.106;
  vernierBand.receiveShadow = true;
  innerVernierRing.add(vernierBand);

  const batonCount = 24;
  const batonGeo = trackGeo(new THREE.BoxGeometry(0.032 * scale, 0.02, 0.09 * scale));
  const batonInst = new THREE.InstancedMesh(batonGeo, champagneGoldMat, batonCount);
  for (let i = 0; i < batonCount; i++) {
    const a = (i / batonCount) * Math.PI * 2;
    instDummy.position.set(
      Math.sin(a) * 12.215 * scale,
      0.114,
      -Math.cos(a) * 12.215 * scale
    );
    instDummy.rotation.set(0, -a, 0);
    instDummy.scale.set(i % 2 === 0 ? 1.35 : 0.88, 1, i % 2 === 0 ? 1.05 : 0.78);
    instDummy.updateMatrix();
    batonInst.setMatrixAt(i, instDummy.matrix);
  }
  batonInst.instanceMatrix.needsUpdate = true;
  innerVernierRing.add(batonInst);

  // 5. 4 Sculpted Architectural Faceted Diamond-Bevel Cardinal Pointers (N · E · S · W — Zero Blobs!)
  const buildFacetedPointer = (
    length: number,
    halfW: number,
    height: number
  ): THREE.BufferGeometry => {
    const tail = -length * 0.34;
    const tip = length * 0.66;
    const verts = new Float32Array([
      0, height, 0,  -halfW, 0, 0,  0, 0.01, tip,
      0, height, 0,  0, 0.01, tip,  halfW, 0, 0,
      0, height, 0,  0, 0.01, tail,  -halfW, 0, 0,
      0, height, 0,  halfW, 0, 0,  0, 0.01, tail,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return trackGeo(g);
  };

  const mainPointerGeo = buildFacetedPointer(0.58 * scale, 0.165 * scale, 0.135);
  const innerSpineGeo = buildFacetedPointer(0.44 * scale, 0.068 * scale, 0.172);
  const plinthGeo = trackGeo(new THREE.CylinderGeometry(0.24 * scale, 0.31 * scale, 0.095, 8));
  const plinthCapGeo = trackGeo(new THREE.CylinderGeometry(0.18 * scale, 0.22 * scale, 0.048, 8));

  const cardinals = [
    { azDeg: 0, isNorth: true, isSouth: false },
    { azDeg: 90, isNorth: false, isSouth: false },
    { azDeg: 180, isNorth: false, isSouth: true },
    { azDeg: 270, isNorth: false, isSouth: false },
  ];

  const southMiniRingGroup = new THREE.Group();
  const northStarCrown = new THREE.Group();

  for (const card of cardinals) {
    const a = THREE.MathUtils.degToRad(card.azDeg);
    const mount = new THREE.Group();
    // Seat cleanly across outer titanium terrace (r = 13.50) so diamond tip kisses N·E·S·W cartouche cleanly!
    mount.position.set(
      Math.sin(a) * 13.5 * scale,
      0.118,
      -Math.cos(a) * 13.5 * scale
    );
    mount.rotation.y = -a;
    astrolabeWheelGroup.add(mount);

    const plinth = new THREE.Mesh(plinthGeo, caseTitaniumMat);
    plinth.position.y = 0.032;
    plinth.rotation.y = Math.PI / 8;
    plinth.castShadow = true;
    mount.add(plinth);

    const plinthRim = new THREE.Mesh(plinthCapGeo, chamferInlayMat);
    plinthRim.position.y = 0.09;
    plinthRim.rotation.y = Math.PI / 8;
    mount.add(plinthRim);

    const pointerBody = new THREE.Mesh(
      mainPointerGeo,
      card.isNorth ? champagneGoldMat : caseTitaniumMat
    );
    pointerBody.position.set(0, 0.096, -0.09 * scale);
    pointerBody.castShadow = true;
    mount.add(pointerBody);

    const pointerSpine = new THREE.Mesh(
      innerSpineGeo,
      card.isNorth ? northIceMat : champagneGoldMat
    );
    pointerSpine.position.set(0, 0.102, -0.09 * scale);
    mount.add(pointerSpine);

    if (card.isNorth) {
      northStarCrown.position.set(0, 0.135, -0.04 * scale);
      mount.add(northStarCrown);

      const spireCollar = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.11 * scale, 0.018 * scale, 8, 24)),
        champagneGoldMat
      );
      spireCollar.rotation.x = Math.PI / 2;
      northStarCrown.add(spireCollar);

      const spireNeedle = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.082 * scale, 0.44 * scale, 4)),
        champagneGoldMat
      );
      spireNeedle.position.y = 0.23 * scale;
      spireNeedle.castShadow = true;
      northStarCrown.add(spireNeedle);

      for (let r = 0; r < 4; r++) {
        const ray = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.034 * scale, 0.2 * scale, 4)),
          champagneGoldMat
        );
        const ra = (r / 4) * Math.PI * 2;
        ray.position.set(Math.cos(ra) * 0.1 * scale, 0.06 * scale, Math.sin(ra) * 0.1 * scale);
        ray.rotation.z = -Math.PI / 2;
        ray.rotation.y = -ra;
        northStarCrown.add(ray);
      }

      const northGem = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.062 * scale, 0)),
        northIceMat
      );
      northGem.position.y = 0.47 * scale;
      northStarCrown.add(northGem);
    } else if (card.isSouth) {
      southMiniRingGroup.position.set(0, 0.245, -0.02 * scale);
      mount.add(southMiniRingGroup);

      const sunCore = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.088 * scale, 1)),
        sunOrbMat
      );
      southMiniRingGroup.add(sunCore);

      const sunRingA = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.175 * scale, 0.015 * scale, 10, 28)),
        champagneGoldMat
      );
      southMiniRingGroup.add(sunRingA);

      const sunRingB = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.22 * scale, 0.012 * scale, 10, 28)),
        deepBronzeMat
      );
      sunRingB.rotation.y = Math.PI / 2;
      southMiniRingGroup.add(sunRingB);
    } else {
      const jewelCap = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.082 * scale, 0)),
        champagneGoldMat
      );
      jewelCap.scale.set(1, 0.72, 1);
      jewelCap.position.set(0, 0.158, -0.02 * scale);
      mount.add(jewelCap);
    }
  }

  let manualRotation = 0;
  let bezelHighlightTarget = 0;
  let bezelHighlightCurrent = 0;
  let lastElapsed = 0;
  let currentThemeIsNight = false;

  const setBezelHover = (hovered: boolean, grabbing: boolean) => {
    bezelHighlightTarget = grabbing ? 1.0 : hovered ? 0.55 : 0.0;
  };

  const setManualRotation = (angleRad: number) => {
    manualRotation = angleRad;
    // Keep Astrolabe bezel locked in true N·E·S·W alignment with the Westeros island during turntable orbit,
    // while driving live counter-meshing mechanical motion on the inner vernier ring & South sun-armillary!
    innerVernierRing.rotation.y = lastElapsed * 0.022 - manualRotation * 1.5;
  };

  const getManualRotation = () => manualRotation;

  const syncTopology = (topology: BoardTopology) => {
    const outerR = computeTopologyOuterRadius(topology);
    const refInnerR = 12.25 * scale;
    const ringScale = outerR / refInnerR;
    astrolabeGroup.scale.set(ringScale, 1, ringScale);

    let maxCoastR = 9.6 * scale;
    for (const v of topology.vertices) {
      const vr = Math.hypot(v.pos.x, v.pos.z);
      if (vr > maxCoastR) maxCoastR = vr;
    }
    oceanUniforms.uCoastRadius.value = maxCoastR;
    oceanUniforms.uAstrolabeRadius.value = outerR;

    const seaScale = Math.max(1, ringScale * 1.15);
    waterMesh.scale.set(seaScale, seaScale, 1);
    skyDomeMesh.scale.setScalar(Math.max(1, ringScale));
  };

  const setTheme = (theme: LightingTheme) => {
    const isNight = theme === 'obsidian-night';
    currentThemeIsNight = isNight;
    if (isNight) {
      // Jewel-toned Royal Midnight-Sapphire seamlessly meeting velvety #0D1B2E -> #081222 -> #050B16 sky dome
      oceanUniforms.uShallowColor.value.setHex(0x24507a);
      oceanUniforms.uMidColor.value.setHex(0x18395e);
      oceanUniforms.uDeepColor.value.setHex(0x112744);
      // Display-space sRGB horizon value matching SKY_DOME_FRAG (#0D1B2E) pixel-for-pixel with zero seam!
      oceanUniforms.uHorizonColor.value.setRGB(
        0x0d / 255,
        0x1b / 255,
        0x2e / 255,
        THREE.LinearSRGBColorSpace
      );
      oceanUniforms.uSpecColor.value.setHex(0xcbe2fa);
      oceanUniforms.uFoamColor.value.setHex(0xb8dbf2);
      oceanUniforms.uSunDir.value.set(16, 22, 16).normalize();
      oceanUniforms.uFogDensity.value = 0.0068;

      skyUniforms.uHorizonColor.value.setHex(0x0d1b2e);
      skyUniforms.uMidSkyColor.value.setHex(0x081222);
      skyUniforms.uZenithColor.value.setHex(0x050b16);
      skyUniforms.uHorizonSheen.value.setHex(0x0a1728);

      caseTitaniumMat.color.setHex(0x364050);
      caseTitaniumMat.metalness = 0.68;
      caseTitaniumMat.roughness = 0.24;
      caseTitaniumMat.clearcoat = 0.62;

      chamferInlayMat.color.setHex(0x96a4b6);
      chamferInlayMat.metalness = 0.84;
      chamferInlayMat.roughness = 0.2;

      champagneGoldMat.color.setHex(0xf2dbab);
      enamelDialMat.color.setHex(0xd8e2f4);
      goldInlayAtlasMat.emissiveIntensity = 0.3;
    } else {
      // Deep calm coastal Mediterranean slate-cerulean seamlessly meeting #2E4D66 -> #223C52 -> #172B3D sky dome (zero white wall!)
      oceanUniforms.uShallowColor.value.setHex(0x458099);
      oceanUniforms.uMidColor.value.setHex(0x336982);
      oceanUniforms.uDeepColor.value.setHex(0x264962);
      // Display-space sRGB horizon value matching SKY_DOME_FRAG (#2E4D66) pixel-for-pixel with zero seam!
      oceanUniforms.uHorizonColor.value.setRGB(
        0x2e / 255,
        0x4d / 255,
        0x66 / 255,
        THREE.LinearSRGBColorSpace
      );
      oceanUniforms.uSpecColor.value.setHex(0xfff5e4);
      oceanUniforms.uFoamColor.value.setHex(0xdfedf2);
      oceanUniforms.uSunDir.value.set(18, 22, 14).normalize();
      oceanUniforms.uFogDensity.value = 0.0058;

      skyUniforms.uHorizonColor.value.setHex(0x2e4d66);
      skyUniforms.uMidSkyColor.value.setHex(0x223c52);
      skyUniforms.uZenithColor.value.setHex(0x172b3d);
      skyUniforms.uHorizonSheen.value.setHex(0x18232c);

      caseTitaniumMat.color.setHex(0x8e98a6);
      caseTitaniumMat.metalness = 0.72;
      caseTitaniumMat.roughness = 0.26;
      caseTitaniumMat.clearcoat = 0.48;

      chamferInlayMat.color.setHex(0x434d5b);
      chamferInlayMat.metalness = 0.68;
      chamferInlayMat.roughness = 0.28;

      champagneGoldMat.color.setHex(0xe8ce98);
      enamelDialMat.color.setHex(0xf2f6ff);
      goldInlayAtlasMat.emissiveIntensity = 0.22;
    }
    sunOrbMat.emissiveIntensity = isNight ? 0.72 : 0.42;
    northIceMat.emissiveIntensity = isNight ? 0.68 : 0.38;
  };

  const update = (elapsedSec: number) => {
    const dt =
      lastElapsed > 0 ? Math.min(0.1, Math.max(0.001, elapsedSec - lastElapsed)) : 1 / 60;
    lastElapsed = elapsedSec;

    // Live flowing Narrow Sea shader time uniform (visible flowing swells, caustics & surf!)
    oceanUniforms.uTime.value = elapsedSec;

    // Smooth brushed-gold bezel highlight pulse on hover / active grab!
    const hRate = 1 - Math.exp(-dt * 12);
    bezelHighlightCurrent += (bezelHighlightTarget - bezelHighlightCurrent) * hRate;
    champagneGoldMat.emissiveIntensity =
      (currentThemeIsNight ? 0.08 : 0.04) + bezelHighlightCurrent * 0.42;
    goldInlayAtlasMat.emissiveIntensity =
      (currentThemeIsNight ? 0.3 : 0.22) + bezelHighlightCurrent * 0.22;

    // Gentle living horological vernier glide + counter-meshed mechanical glint (-1.5x) during turntable spin
    innerVernierRing.rotation.y = elapsedSec * 0.022 - manualRotation * 1.5;

    southMiniRingGroup.rotation.y = elapsedSec * 0.75 + manualRotation * 3.0;
    southMiniRingGroup.rotation.x = Math.sin(elapsedSec * 0.6) * 0.32;
    northStarCrown.rotation.y = Math.sin(elapsedSec * 0.5) * 0.06;
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    group,
    astrolabeGrabTarget,
    syncTopology,
    setBezelHover,
    setManualRotation,
    getManualRotation,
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

  // Shared materials & cached textures across the 9 harbors (warm-stained maritime oak & antique brass)
  const oakPlankMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c4e29,
    roughness: 0.58,
    metalness: 0.05,
    clearcoat: 0.28,
    clearcoatRoughness: 0.35,
  });
  const wetPilingMat = new THREE.MeshStandardMaterial({
    color: 0x3e2714,
    roughness: 0.84,
    metalness: 0.04,
  });
  const coastalStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    roughness: 0.64,
    metalness: 0.08,
  });
  const hullTimberMat = new THREE.MeshPhysicalMaterial({
    color: 0x4a2c16,
    roughness: 0.56,
    metalness: 0.08,
    clearcoat: 0.25,
  });
  const deckTimberMat = new THREE.MeshStandardMaterial({
    color: 0x855832,
    roughness: 0.68,
  });
  // Deep satin antique-bronze medallion body & rim (never shows a bright white underside from eye-level views!)
  const brassMedallionMat = new THREE.MeshPhysicalMaterial({
    color: 0x8f774f,
    metalness: 0.78,
    roughness: 0.32,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.0,
    roughness: 0.18,
  });

  const badgeFaceMats = new Map<HarborType, THREE.MeshStandardMaterial>();
  const sailMats = new Map<HarborType, THREE.MeshStandardMaterial>();
  const accentMats = new Map<HarborType, THREE.MeshPhysicalMaterial>();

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

  const getSailMat = (type: HarborType): THREE.MeshStandardMaterial => {
    const existing = sailMats.get(type);
    if (existing) return existing;
    const tex = getCachedHarborSailTexture(type);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    sailMats.set(type, mat);
    return mat;
  };

  const getAccentMat = (type: HarborType): THREE.MeshPhysicalMaterial => {
    const existing = accentMats.get(type);
    if (existing) return existing;
    const mat = new THREE.MeshPhysicalMaterial({
      color: HARBOR_PALETTE[type].accentNum,
      roughness: 0.32,
      metalness: 0.25,
      clearcoat: 0.6,
    });
    accentMats.set(type, mat);
    return mat;
  };

  let dynamicGeometries: THREE.BufferGeometry[] = [];
  let dynamicMaterials: THREE.Material[] = [];
  let harborEntries: AnimatedHarborEntry[] = [];
  const harborById = new Map<string, AnimatedHarborEntry>();
  const activeRipples: SeaRippleEntry[] = [];
  let hoveredHarborId: string | null = null;
  let ownedHarborIds: ReadonlySet<string> = new Set();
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

  const buildCargoProps = (parent: THREE.Group, type: HarborType, yBase: number) => {
    const accentMat = getAccentMat(type);
    // Curved bulging oak wine/grain cask profile (LatheGeometry — zero boxy cargo!)
    const caskProfile = [
      new THREE.Vector2(0.028, 0.0),
      new THREE.Vector2(0.04, 0.032),
      new THREE.Vector2(0.042, 0.056),
      new THREE.Vector2(0.028, 0.092),
    ];

    if (type === 'lumber') {
      const logGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8));
      for (const [ox, oy] of [
        [-0.03, 0.026],
        [0.03, 0.026],
        [0, 0.072],
      ]) {
        const log = new THREE.Mesh(logGeo, oakPlankMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(ox, yBase + oy, 0.08);
        log.castShadow = true;
        parent.add(log);
      }
    } else if (type === 'wool') {
      // Tied rounded fleece sacks
      for (const [ox, oz] of [
        [-0.045, 0.075],
        [0.045, 0.085],
      ]) {
        const bale = new THREE.Mesh(
          trackDynamicGeo(new THREE.CapsuleGeometry(0.034, 0.04, 6, 10)),
          accentMat
        );
        bale.rotation.z = Math.PI / 2;
        bale.position.set(ox, yBase + 0.034, oz);
        bale.castShadow = true;
        parent.add(bale);
      }
    } else {
      // Sculpted bulging trade cask + domed harbor treasure/grain amphora
      const cask = new THREE.Mesh(
        trackDynamicGeo(new THREE.LatheGeometry(caskProfile, 12)),
        deckTimberMat
      );
      cask.position.set(0.052, yBase, 0.075);
      cask.castShadow = true;
      parent.add(cask);

      const amphora = new THREE.Mesh(
        trackDynamicGeo(new THREE.LatheGeometry(caskProfile, 12)),
        accentMat
      );
      amphora.scale.set(0.92, 1.12, 0.92);
      amphora.position.set(-0.048, yBase, 0.08);
      amphora.castShadow = true;
      parent.add(amphora);
    }
  };

  const buildTradeGalley = (
    type: HarborType
  ): { ship: THREE.Group; sailMesh: THREE.Mesh } => {
    const ship = new THREE.Group();
    const accentMat = getAccentMat(type);
    const sailMat = getSailMat(type);

    // Sculpted Curved Medieval Cog / Westerosi Trade Galley Hull (beveled curved boat Shape — zero boxy blocks!)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.42, -0.09);
    hullShape.quadraticCurveTo(-0.15, -0.155, 0.16, -0.145);
    hullShape.quadraticCurveTo(0.36, -0.11, 0.48, 0.0);
    hullShape.quadraticCurveTo(0.36, 0.11, 0.16, 0.145);
    hullShape.quadraticCurveTo(-0.15, 0.155, -0.42, 0.09);
    hullShape.quadraticCurveTo(-0.47, 0.0, -0.42, -0.09);

    const hullGeo = trackDynamicGeo(
      new THREE.ExtrudeGeometry(hullShape, {
        depth: 0.095,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.025,
        bevelSegments: 3,
      })
    );
    hullGeo.rotateX(-Math.PI / 2);
    const hullMesh = new THREE.Mesh(hullGeo, hullTimberMat);
    hullMesh.position.y = -0.015;
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    ship.add(hullMesh);

    // Curved inlaid oak main deck
    const deckGeo = trackDynamicGeo(
      new THREE.ExtrudeGeometry(hullShape, {
        depth: 0.014,
        bevelEnabled: false,
      })
    );
    deckGeo.rotateX(-Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, deckTimberMat);
    deck.scale.set(0.92, 1, 0.88);
    deck.position.y = 0.096;
    deck.receiveShadow = true;
    ship.add(deck);

    // Curved Raised Forecastle (+X prow) & Rounded Sterncastle (-X stern)
    const foreArch = new THREE.Mesh(
      trackDynamicGeo(new THREE.CylinderGeometry(0.088, 0.105, 0.068, 12, 1, false, -Math.PI * 0.5, Math.PI)),
      hullTimberMat
    );
    foreArch.rotation.y = Math.PI / 2;
    foreArch.scale.set(1.0, 1.0, 1.35);
    foreArch.position.set(0.27, 0.125, 0);
    foreArch.castShadow = true;
    ship.add(foreArch);

    const sternDeck = new THREE.Mesh(
      trackDynamicGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.085, 12)),
      hullTimberMat
    );
    sternDeck.scale.set(1.15, 1.0, 0.96);
    sternDeck.position.set(-0.3, 0.135, 0);
    sternDeck.castShadow = true;
    ship.add(sternDeck);

    // Heraldic painted curved gunwale trim rails (TubeGeometry along curved hull sides!)
    for (const side of [-1, 1] as const) {
      const gunwaleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.4, 0.118, side * 0.098),
        new THREE.Vector3(-0.08, 0.112, side * 0.145),
        new THREE.Vector3(0.22, 0.118, side * 0.125),
        new THREE.Vector3(0.45, 0.135, 0),
      ]);
      const gunwale = new THREE.Mesh(
        trackDynamicGeo(new THREE.TubeGeometry(gunwaleCurve, 14, 0.013, 6, false)),
        accentMat
      );
      ship.add(gunwale);

      // 3 Galley sweeps / oars per side dipping gracefully into the Narrow Sea
      for (const ox of [-0.14, 0.02, 0.18]) {
        const oar = new THREE.Mesh(
          trackDynamicGeo(new THREE.CylinderGeometry(0.006, 0.009, 0.26, 6)),
          deckTimberMat
        );
        oar.position.set(ox, 0.045, side * 0.185);
        oar.rotation.x = side * 0.88;
        ship.add(oar);
      }
    }

    // Carved upturned bowsprit
    const bowsprit = new THREE.Mesh(
      trackDynamicGeo(new THREE.CylinderGeometry(0.009, 0.018, 0.28, 7)),
      hullTimberMat
    );
    bowsprit.position.set(0.49, 0.18, 0);
    bowsprit.rotation.z = -1.05;
    ship.add(bowsprit);

    // Mainmast, crow's nest, yardarm & billowing painted square sail
    const mast = new THREE.Mesh(
      trackDynamicGeo(new THREE.CylinderGeometry(0.016, 0.024, 0.66, 8)),
      wetPilingMat
    );
    mast.position.set(0.03, 0.41, 0);
    mast.castShadow = true;
    ship.add(mast);

    const crowsNest = new THREE.Mesh(
      trackDynamicGeo(new THREE.CylinderGeometry(0.044, 0.034, 0.048, 10)),
      hullTimberMat
    );
    crowsNest.position.set(0.03, 0.63, 0);
    ship.add(crowsNest);

    const yardarm = new THREE.Mesh(
      trackDynamicGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.46, 8)),
      wetPilingMat
    );
    yardarm.rotation.x = Math.PI / 2;
    yardarm.position.set(0.04, 0.55, 0);
    ship.add(yardarm);

    // Curved billowing square sail catching the sea breeze (+X windward)
    const curvedSail = new THREE.Mesh(
      trackDynamicGeo(
        new THREE.CylinderGeometry(
          0.24,
          0.24,
          0.42,
          16,
          1,
          true,
          -Math.PI * 0.28,
          Math.PI * 0.56
        )
      ),
      sailMat
    );
    curvedSail.rotation.x = Math.PI / 2;
    curvedSail.position.set(-0.11, 0.39, 0);
    curvedSail.castShadow = true;
    ship.add(curvedSail);

    // Masthead trade pennant
    const pennant = new THREE.Mesh(
      trackDynamicGeo(new THREE.ConeGeometry(0.028, 0.14, 3)),
      accentMat
    );
    pennant.rotation.z = Math.PI / 2;
    pennant.position.set(-0.04, 0.73, 0);
    ship.add(pennant);

    return { ship, sailMesh: curvedSail };
  };

  const syncHarbors = (
    harbors: HarborState[],
    topology: BoardTopology,
    coastalSurfaceY = 0.0
  ) => {
    const signature =
      `${coastalSurfaceY.toFixed(3)}|` +
      harbors
        .map(
          (h) =>
            `${h.id}:${h.type}:${h.coastalEdgeId}:${h.vertexIds[0]}:${h.vertexIds[1]}`
        )
        .join(';');

    if (signature === lastHarborSignature) return;
    lastHarborSignature = signature;

    clearDynamicHarbors();

    const pilingGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.026, 0.03, 0.38, 8));
    const bollardGeo = trackDynamicGeo(new THREE.CylinderGeometry(0.038, 0.046, 0.1, 10));
    const bollardRingGeo = trackDynamicGeo(new THREE.TorusGeometry(0.056, 0.012, 8, 18));
    // Sculpted grounded stone-and-bronze pedestal supporting the calm horizontal tabletop Harbor coin!
    const pedestalCollarGeo = trackDynamicGeo(
      new THREE.CylinderGeometry(0.455, 0.49, 0.18, 12)
    );
    const medallionBodyGeo = trackDynamicGeo(
      new THREE.CylinderGeometry(0.464, 0.482, 0.048, 36)
    );
    const medallionRimGeo = trackDynamicGeo(new THREE.TorusGeometry(0.468, 0.022, 10, 36));
    const medallionFaceGeo = trackDynamicGeo(new THREE.CircleGeometry(0.45, 36));

    harbors.forEach((harbor, idx) => {
      const v0 = topology.vertexById[harbor.vertexIds[0]];
      const v1 = topology.vertexById[harbor.vertexIds[1]];
      const edge = topology.edgeById[harbor.coastalEdgeId];
      if (!v0 || !v1 || !edge) return;

      const harborGroup = new THREE.Group();
      harborGroup.name = `Harbor_${harbor.id}_${harbor.type}`;
      group.add(harborGroup);

      const accentMat = getAccentMat(harbor.type);

      // Compute outward ocean normal from coastal edge midpoint -> harbor.oceanPos
      const outDx = harbor.oceanPos.x - edge.midpoint.x;
      const outDz = harbor.oceanPos.z - edge.midpoint.z;
      const outLen = Math.hypot(outDx, outDz) || 1;
      const nx = outDx / outLen;
      const nz = outDz / outLen;

      // Central stone-and-oak quay platform at 60% toward oceanPos (leaves generous clear channel to moored Galley!)
      const quayDist = outLen * 0.6;
      const quayX = edge.midpoint.x + nx * quayDist;
      const quayZ = edge.midpoint.z + nz * quayDist;
      const quayDeckY = -0.045;

      const quayStone = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.5, 0.56, 0.34, 12)),
        coastalStoneMat
      );
      quayStone.position.set(quayX, quayDeckY - 0.17, quayZ);
      quayStone.castShadow = true;
      quayStone.receiveShadow = true;
      harborGroup.add(quayStone);

      const quayDeck = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.51, 0.51, 0.03, 12)),
        oakPlankMat
      );
      quayDeck.position.set(quayX, quayDeckY + 0.013, quayZ);
      quayDeck.receiveShadow = true;
      harborGroup.add(quayDeck);

      // Solid grounded pedestal plinth rising cleanly from quay deck to seat the calm horizontal Harbor coin!
      const pedestalCollar = new THREE.Mesh(pedestalCollarGeo, coastalStoneMat);
      pedestalCollar.position.set(quayX, quayDeckY + 0.115, quayZ);
      pedestalCollar.castShadow = true;
      pedestalCollar.receiveShadow = true;
      harborGroup.add(pedestalCollar);

      // Warm seaward harbor lantern post embedded solidly into the outer stone quay rim (clear of r=0.49 coin rim!)
      const lampX = quayX + nx * 0.505 - nz * 0.1;
      const lampZ = quayZ + nz * 0.505 + nx * 0.1;
      const lampPost = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.015, 0.02, 0.34, 7)),
        wetPilingMat
      );
      lampPost.position.set(lampX, quayDeckY + 0.08, lampZ);
      harborGroup.add(lampPost);

      const lantern = new THREE.Mesh(
        trackDynamicGeo(new THREE.OctahedronGeometry(0.03, 0)),
        lanternGlowMat
      );
      lantern.position.set(lampX, quayDeckY + 0.265, lampZ);
      harborGroup.add(lantern);

      // =====================================================================
      // TWIN COASTAL VERTEX JETTIES (Unmistakably pointing to v0 & v1!)
      // =====================================================================
      for (const vertex of [v0, v1]) {
        const vx = vertex.pos.x;
        const vz = vertex.pos.z;
        const toQuayX = quayX - vx;
        const toQuayZ = quayZ - vz;
        const totalSpan = Math.hypot(toQuayX, toQuayZ) || 1;
        const ux = toQuayX / totalSpan;
        const uz = toQuayZ / totalSpan;

        // Leave 0.38 radius clear right around vertex center for Settlement/City plinths; dock cleanly into r=0.50 quay
        const startOffset = 0.38;
        const endOffset = totalSpan - 0.44;
        const jettyLen = Math.max(0.32, endOffset - startOffset);

        // Glowing brass & resource-colored Port Anchor Bollard right next to the coastal vertex!
        const anchorX = vx + ux * 0.4;
        const anchorZ = vz + uz * 0.4;
        const bollard = new THREE.Mesh(bollardGeo, coastalStoneMat);
        bollard.position.set(anchorX, coastalSurfaceY + 0.025, anchorZ);
        bollard.castShadow = true;
        harborGroup.add(bollard);

        const portRing = new THREE.Mesh(bollardRingGeo, accentMat);
        portRing.rotation.x = Math.PI / 2;
        portRing.position.set(anchorX, coastalSurfaceY + 0.068, anchorZ);
        harborGroup.add(portRing);

        // Sloped timber jetty stringer + transverse oak planks from coastal vertex down to quay
        const midDist = (startOffset + endOffset) * 0.5;
        const jx = vx + ux * midDist;
        const jz = vz + uz * midDist;
        const yStart = coastalSurfaceY + 0.015;
        const yEnd = quayDeckY + 0.02;
        const dy = yEnd - yStart;
        const slopeLen = Math.hypot(jettyLen, dy);
        const yaw = Math.atan2(-uz, ux);
        const pitch = Math.asin(dy / (slopeLen || 1));

        const jettyBridge = new THREE.Group();
        jettyBridge.position.set(jx, (yStart + yEnd) * 0.5, jz);
        jettyBridge.rotation.y = yaw;
        jettyBridge.rotation.z = pitch;
        harborGroup.add(jettyBridge);

        // Longitudinal rounded timber log stringer beams beneath oak deck planks
        for (const railSide of [-1, 1] as const) {
          const beam = new THREE.Mesh(
            trackDynamicGeo(new THREE.CylinderGeometry(0.019, 0.019, slopeLen, 7)),
            wetPilingMat
          );
          beam.rotation.z = Math.PI / 2;
          beam.position.set(0, -0.018, railSide * 0.088);
          jettyBridge.add(beam);
        }

        // Individual transverse oak deck planks for crisp miniature craftsmanship
        const plankCount = Math.max(5, Math.round(slopeLen / 0.13));
        const plankGeo = trackDynamicGeo(new THREE.BoxGeometry(0.095, 0.022, 0.23));
        for (let p = 0; p < plankCount; p++) {
          const t = plankCount === 1 ? 0 : p / (plankCount - 1) - 0.5;
          const plank = new THREE.Mesh(plankGeo, oakPlankMat);
          plank.position.set(t * (slopeLen - 0.09), 0.008, 0);
          plank.castShadow = true;
          plank.receiveShadow = true;
          jettyBridge.add(plank);
        }

        // Sea pilings driven beneath the jetty into the water
        for (const f of [0.28, 0.72]) {
          const pd = startOffset + jettyLen * f;
          for (const side of [-1, 1] as const) {
            const px = vx + ux * pd - uz * (side * 0.095);
            const pz = vz + uz * pd + ux * (side * 0.095);
            const piling = new THREE.Mesh(pilingGeo, wetPilingMat);
            piling.position.set(px, -0.15, pz);
            piling.castShadow = true;
            harborGroup.add(piling);
          }
        }
      }

      // =====================================================================
      // MOORED MEDIEVAL TRADE GALLEY WITH PAINTED HERALDIC SAILS
      // =====================================================================
      const { ship: shipGroup, sailMesh } = buildTradeGalley(harbor.type);
      const shipDist = outLen + 0.24;
      const shipX = edge.midpoint.x + nx * shipDist;
      const shipZ = edge.midpoint.z + nz * shipDist;
      shipGroup.position.set(shipX, -0.125, shipZ);
      // Broadside mooring orientation parallel to the coastal edge
      const shipYaw = Math.atan2(-nz, nx) + Math.PI / 2;
      shipGroup.rotation.y = shipYaw;
      shipGroup.traverse((o) => {
        o.userData.harborId = harbor.id;
      });
      harborGroup.add(shipGroup);

      // =====================================================================
      // CALM GROUNDED TABLETOP HARBOR COIN (Flat Face-Up, Azimuth-Only Y Tracking!)
      // =====================================================================
      const badgeGroup = new THREE.Group();
      const badgeY = 0.165;
      badgeGroup.position.set(quayX, badgeY, quayZ);
      harborGroup.add(badgeGroup);

      // Per-harbor dark satin-bronze bezel clone enables independent hover & owned champagne shimmer!
      const bezelMat = trackDynamicMat(brassMedallionMat.clone());
      bezelMat.emissive = new THREE.Color(0xdcb46c);
      bezelMat.emissiveIntensity = 0;

      // Solid dark satin-bronze coin body seated directly onto the stone quay pedestal (zero blank white underside!)
      const coinBody = new THREE.Mesh(medallionBodyGeo, bezelMat);
      coinBody.position.y = 0.024;
      coinBody.castShadow = true;
      coinBody.receiveShadow = true;
      badgeGroup.add(coinBody);

      const coinRim = new THREE.Mesh(medallionRimGeo, bezelMat);
      coinRim.rotation.x = Math.PI / 2;
      coinRim.position.y = 0.048;
      badgeGroup.add(coinRim);

      // Calm horizontal face-up 384x384 matte parchment medallion (matches hex number tokens — zero dizziness!)
      const coinFace = new THREE.Mesh(medallionFaceGeo, getBadgeFaceMat(harbor.type));
      coinFace.rotation.x = -Math.PI / 2;
      coinFace.position.y = 0.05;
      coinFace.receiveShadow = true;
      badgeGroup.add(coinFace);

      // Clean vertical-Y-only orientation (zero 3D pitch swim, zero floating wobble!)
      badgeGroup.rotation.set(0, 0, 0);
      badgeGroup.traverse((o) => {
        o.userData.harborId = harbor.id;
      });

      // Lightweight invisible 3D hit collider covering BOTH Harbor medallion & moored Trade Galley
      const hitMesh = new THREE.Mesh(
        trackDynamicGeo(new THREE.CylinderGeometry(0.84, 0.88, 0.9, 12)),
        trackDynamicMat(
          new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        )
      );
      hitMesh.position.set((quayX + shipX) * 0.5, 0.28, (quayZ + shipZ) * 0.5);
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

  const update = (elapsedSec: number, camera?: THREE.Camera, dtSec?: number) => {
    const dt =
      dtSec !== undefined
        ? Math.min(0.1, Math.max(0.0005, dtSec))
        : lastElapsedSec > 0
          ? Math.min(0.1, Math.max(0.0005, elapsedSec - lastElapsedSec))
          : 1 / 60;
    lastElapsedSec = elapsedSec;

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

      // 2. Rock-Steady Grounded Tabletop Harbor Coin — ZERO vertical bobbing, ZERO 3D pitch swim!
      const badgeScale = 1 + entry.hoverAmount * 0.09 + surgeCurve * 0.12;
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
    for (const m of badgeFaceMats.values()) m.dispose();
    for (const m of sailMats.values()) m.dispose();
    for (const m of accentMats.values()) m.dispose();
    badgeFaceMats.clear();
    sailMats.clear();
    accentMats.clear();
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
