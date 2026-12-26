/**
 * Collector-Grade PBR Materials, Procedural 512x512 Canvas Textures (map + bumpMap),
 * Subdivided 3D Relief Hex Terrain (`createSculptedHexTerrain`), Organic Geometry Sculpting
 * (`displaceGeometry`, `createSculptedCrag`), Contact-AO Shadows (`createContactShadow`),
 * and Museum Hex Plinth Rig shared across all 37 GoT Miniature Dioramas.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  HEX_CORNER_ANGLES_RAD,
  LightingTheme,
  SceneId,
  TerrainType,
} from '../../../shared';

// ============================================================================
// 1. Resource Tracker, Deterministic PRNG & Multi-Octave Value Noise
// ============================================================================

export class DisposableTracker {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();

  trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  untrackGeo(geo: THREE.BufferGeometry): boolean {
    return this.geometries.delete(geo);
  }

  /**
   * Immediately disposes and removes any tracked BufferGeometry no longer referenced
   * by any surviving Object3D in the hex scene graph (eliminates post-merge double-retention!).
   */
  pruneUnusedGeos(liveGeos: Set<THREE.BufferGeometry>): number {
    let pruned = 0;
    for (const geo of Array.from(this.geometries)) {
      if (!liveGeos.has(geo)) {
        geo.dispose();
        this.geometries.delete(geo);
        pruned++;
      }
    }
    return pruned;
  }

  getStats(): { geometries: number; materials: number; textures: number } {
    return {
      geometries: this.geometries.size,
      materials: this.materials.size,
      textures: this.textures.size,
    };
  }

  trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  dispose(): void {
    for (const geo of this.geometries) {
      geo.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

/**
 * Traverses `root` to collect every live BufferGeometry still attached to a rendered
 * object, then immediately disposes & untracks every replaced dead geometry in `tracker`.
 */
export function pruneUnusedTrackedGeometries(
  root: THREE.Object3D,
  tracker: DisposableTracker
): number {
  const liveGeos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const geo = (obj as THREE.Mesh).geometry;
    if (geo && geo instanceof THREE.BufferGeometry) {
      liveGeos.add(geo);
    }
  });
  return tracker.pruneUnusedGeos(liveGeos);
}

export function createSeededRng(seedKey: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedKey.length; i++) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: string | number): number {
  if (typeof seed === 'number') return seed;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10000) * 0.0173;
}

/** Smooth deterministic pseudo-FBM 2D noise in [-1, 1] for terrain relief & sculpting */
export function fbm2D(x: number, z: number, seed = 0): number {
  const s = seed * 1.37;
  const n1 =
    Math.sin(x * 1.45 + s) * Math.cos(z * 1.35 - s * 0.7) +
    0.5 * Math.sin((x + z) * 1.15 + s * 1.9);
  const n2 =
    Math.sin(x * 3.1 - z * 2.4 + s * 2.3) * 0.45 +
    Math.cos(x * 2.7 + z * 3.3 - s * 1.1) * 0.35;
  const n3 = Math.sin(x * 6.2 + z * 5.7 + s * 0.5) * 0.22;
  return (n1 * 0.52 + n2 * 0.32 + n3 * 0.16) / 1.15;
}

export function shadowMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

// ============================================================================
// 2. Organic Geometry Sculpting (`displaceGeometry` & `createSculptedCrag`)
// ============================================================================

export interface DisplaceGeometryOptions {
  /** Keep vertices near minY fixed so crags/cliffs sit flush on the terrain */
  pinBottom?: boolean;
  /** Stronger vertical ridge cragginess multiplier */
  yScale?: number;
  /** Recompute crisp faceted normals by converting to non-indexed (ideal for rock crags) */
  faceted?: boolean;
}

/**
 * Organically displaces vertices of any BufferGeometry using deterministic 3D
 * multi-frequency trigonometric noise so rocks, mountains, cliffs, and foliage
 * clusters read as hand-sculpted miniature forms rather than smooth primitive cones/spheres.
 */
export function displaceGeometry<T extends THREE.BufferGeometry>(
  geometry: T,
  amp = 0.06,
  freq = 3.2,
  seed: string | number = 1,
  options?: DisplaceGeometryOptions
): T {
  const geo: THREE.BufferGeometry = options?.faceted
    ? geometry.index
      ? geometry.toNonIndexed()
      : geometry
    : geometry;

  const pos = geo.attributes.position;
  if (!pos) return geo as T;

  geo.computeBoundingBox();
  const minY = geo.boundingBox ? geo.boundingBox.min.y : 0;
  const maxY = geo.boundingBox ? geo.boundingBox.max.y : 1;
  const spanY = Math.max(0.0001, maxY - minY);
  const s = hashSeed(seed);
  const yMult = options?.yScale ?? 0.65;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let weight = 1;
    if (options?.pinBottom) {
      const tY = (y - minY) / spanY;
      weight = Math.min(1, Math.max(0, tY * 2.2));
    }

    const nA =
      Math.sin(x * freq + s) * Math.cos(y * freq * 0.9 - s) +
      Math.sin(z * freq * 1.12 + s * 1.7) * 0.7;
    const nB =
      Math.cos((x - z) * freq * 2.05 + y * freq * 1.3 + s * 2.3) * 0.45 +
      Math.sin((x + y + z) * freq * 3.1 - s) * 0.2;

    const delta = (nA * 0.62 + nB * 0.38) * amp * weight;

    const rXZ = Math.hypot(x, z);
    if (rXZ > 0.0001) {
      const nx = x / rXZ;
      const nz = z / rXZ;
      pos.setXYZ(
        i,
        x + nx * delta,
        y + delta * yMult * (Math.cos(x * freq * 1.5 - z * freq + s) * 0.65),
        z + nz * delta
      );
    } else {
      pos.setY(i, y + delta * yMult);
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  if (options?.faceted && geo !== geometry) {
    geometry.dispose();
  }
  return geo as T;
}

/**
 * Creates a silky smooth organic hill, snowdrift, turf knoll, or earthen mound
 * with continuous vertex normals (zero 3D-print contour stair-stepping or spiky shards!).
 */
export function createSmoothMound(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  amp: number,
  seed: string | number,
  mat: THREE.Material,
  tracker: DisposableTracker
): THREE.Mesh {
  const raw = new THREE.CylinderGeometry(
    radiusTop,
    radiusBottom,
    height,
    radialSegments,
    heightSegments
  );
  const sculpted = displaceGeometry(
    raw,
    amp,
    2.6 / Math.max(0.3, radiusBottom),
    seed,
    {
      pinBottom: true,
      yScale: 0.35,
      faceted: false,
    }
  );
  tracker.trackGeo(sculpted);
  return shadowMesh(sculpted, mat, true, true);
}

/**
 * Applies a warm-sunlit-top to cool-shadowed-underside gouache vertex-color gradient
 * (*Tiny Glade* / Studio Ghibli painterly lighting) to any BufferGeometry with zero extra GPU cost.
 * Optional `yMin`/`yMax` lets multi-lobe trees paint one unified gradient across the entire canopy.
 */
export function applyPainterlyVertexGradient(
  geo: THREE.BufferGeometry,
  options?: {
    topHex?: number;
    midHex?: number;
    botHex?: number;
    yMin?: number;
    yMax?: number;
    yOffset?: number;
    seed?: number;
  }
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const norm = geo.attributes.normal;

  let minY = options?.yMin ?? Infinity;
  let maxY = options?.yMax ?? -Infinity;
  const yOff = options?.yOffset ?? 0;

  if (options?.yMin === undefined || options?.yMax === undefined) {
    for (let i = 0; i < pos.count; i++) {
      const wy = pos.getY(i) + yOff;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
    }
  }
  const spanY = Math.max(0.001, maxY - minY);

  const cTop = new THREE.Color(options?.topHex ?? 0xfff8e4);
  const cMid = new THREE.Color(options?.midHex ?? 0xf6f5ef);
  const cBot = new THREE.Color(options?.botHex ?? 0x6b7f9c);
  const tmp = new THREE.Color();
  const s = options?.seed ?? 1.7;

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = norm ? norm.getY(i) : 0.3;

    const hT = Math.max(0, Math.min(1, (vy + yOff - minY) / spanY));
    const sunLift = Math.max(-0.18, Math.min(0.18, ny * 0.16));
    const dapple =
      Math.sin(vx * 19.3 + vz * 15.7 + s) *
      Math.cos(vy * 14.1 - vx * 11.2 + s * 0.7) *
      0.045;
    const t = Math.max(0, Math.min(1, hT * 0.86 + 0.08 + sunLift + dapple));

    if (t < 0.52) {
      tmp.copy(cBot).lerp(cMid, t / 0.52);
    } else {
      tmp.copy(cMid).lerp(cTop, (t - 0.52) / 0.48);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Creates a sculpted, organically displaced rock crag / mesa / mountain peak.
 * Keeps crisp mineral facets on volcanic/crystalline materials (`flatShading: true`) and
 * smooth weathered stone contours on sandstone/clay/limestone hills (`flatShading: false`).
 */
export function createSculptedCrag(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  amp: number,
  seed: string | number,
  mat: THREE.Material,
  tracker: DisposableTracker
): THREE.Mesh {
  const isMineralFlat = Boolean((mat as THREE.MeshStandardMaterial).flatShading);
  const segs = isMineralFlat ? radialSegments : Math.max(12, radialSegments);
  const raw = new THREE.CylinderGeometry(
    radiusTop,
    radiusBottom,
    height,
    segs,
    heightSegments
  );
  const sculpted = displaceGeometry(raw, amp, 3.6 / Math.max(0.25, radiusBottom), seed, {
    pinBottom: true,
    yScale: 0.45,
    faceted: isMineralFlat,
  });
  tracker.trackGeo(sculpted);
  return shadowMesh(sculpted, mat, true, true);
}

// ============================================================================
// 3. Cohesive Cinematic HBO Westeros Miniature Palette
// ============================================================================

export interface TerrainVisualPalette {
  /** Refined cloisonne border inlay color so Catan veterans read resources instantly top-down */
  inlayHex: number;
  inlayEmissiveHex: number;
  baseGroundHex: number;
  subGroundHex: number;
  slopeRockHex: number;
  ridgeHighlightHex: number;
}

export const TERRAIN_PALETTES: Record<TerrainType, TerrainVisualPalette> = {
  forest: {
    inlayHex: 0x2a543b,
    inlayEmissiveHex: 0x0e2416,
    baseGroundHex: 0x2b4130,
    subGroundHex: 0x1c2b20,
    slopeRockHex: 0x454d48,
    ridgeHighlightHex: 0x3b583d,
  },
  pasture: {
    inlayHex: 0x587a36,
    inlayEmissiveHex: 0x1f3010,
    baseGroundHex: 0x4d6c41,
    subGroundHex: 0x364d2d,
    slopeRockHex: 0x626658,
    ridgeHighlightHex: 0x688853,
  },
  fields: {
    inlayHex: 0xb8862d,
    inlayEmissiveHex: 0x452d08,
    baseGroundHex: 0x9f7e3c,
    subGroundHex: 0x6c5328,
    slopeRockHex: 0x7b6540,
    ridgeHighlightHex: 0xc29e52,
  },
  hills: {
    inlayHex: 0xa1492c,
    inlayEmissiveHex: 0x3d170b,
    baseGroundHex: 0x8f4e34,
    subGroundHex: 0x5f3120,
    slopeRockHex: 0x6e3a28,
    ridgeHighlightHex: 0xb26a48,
  },
  mountains: {
    inlayHex: 0x4c5a6e,
    inlayEmissiveHex: 0x17202c,
    baseGroundHex: 0x495463,
    subGroundHex: 0x2d3540,
    slopeRockHex: 0x5d6774,
    ridgeHighlightHex: 0x778394,
  },
  desert: {
    inlayHex: 0x4b87a8,
    inlayEmissiveHex: 0x10354a,
    baseGroundHex: 0x89aac2,
    subGroundHex: 0x354d63,
    slopeRockHex: 0x46637a,
    ridgeHighlightHex: 0xbfd5e4,
  },
};

/**
 * Cohesive HBO Westeros regional surface palette per scene (all 37 non-repeating scenes).
 */
export const SCENE_GROUND_HEX: Record<
  SceneId,
  { upper: number; lower: number }
> = {
  // Core Forest (4)
  wolfswood_godswood: { upper: 0x293e2e, lower: 0x1a291f },
  haunted_forest: { upper: 0xc4d3df, lower: 0x6e8296 },
  kingswood_hunt: { upper: 0x4f5c31, lower: 0x383f22 },
  deepwood_motte: { upper: 0x2b4a33, lower: 0x1d3323 },
  // Core Pasture (4)
  dothraki_sea: { upper: 0x857f43, lower: 0x615b2f },
  highgarden_meadows: { upper: 0x47733d, lower: 0x31542b },
  vale_alyssas_tears: { upper: 0x4a6c44, lower: 0x374c39 },
  tarth_sapphire_downs: { upper: 0x4e7442, lower: 0xc2cbd4 },
  // Core Fields (4)
  reach_goldengrove: { upper: 0xb08a3d, lower: 0x7b5d27 },
  riverrun_watermills: { upper: 0x8d7b3a, lower: 0x5f5327 },
  arbor_terraces: { upper: 0xb19252, lower: 0x826939 },
  blackwater_granaries: { upper: 0x91783c, lower: 0x655228 },
  // Core Hills (3)
  dorne_princes_pass: { upper: 0xb66c42, lower: 0x854627 },
  lannisport_kilns: { upper: 0x954c2e, lower: 0x68321d },
  harrenhal_godseye: { upper: 0x743e2d, lower: 0x46281f },
  // Core Mountains (3)
  casterly_rock_mines: { upper: 0x6f6350, lower: 0x4a4134 },
  dragonstone_obsidian: { upper: 0x2a2c36, lower: 0x1a1b23 },
  eyrie_giants_lance: { upper: 0x4b5869, lower: 0x323d4b },
  // Core Desert (1)
  lands_of_always_winter: { upper: 0x8faec4, lower: 0x354d63 },

  // --- Expansion 18 Scenes (30-Hex & 37-Hex Grand Westeros/Essos Maps) ---
  rainwood_stormlands: { upper: 0x264435, lower: 0x182e24 },
  whispering_wood: { upper: 0x304b37, lower: 0x1f3325 },
  isle_of_faces: { upper: 0x2a4838, lower: 0x153642 },
  bear_island_moors: { upper: 0x475e3c, lower: 0x304229 },
  horn_hill_downs: { upper: 0x4c713c, lower: 0x35532a },
  lhazar_lamb_valleys: { upper: 0x7f8541, lower: 0x5e622f },
  tumbleton_market: { upper: 0xa8863d, lower: 0x775d28 },
  castle_darry_plowlands: { upper: 0x937133, lower: 0x5c4420 },
  pentos_velvet_estates: { upper: 0xb29454, lower: 0x836b3b },
  sunspear_water_gardens: { upper: 0xb97546, lower: 0x87502c },
  astapor_red_pyramids: { upper: 0x9b432b, lower: 0x6d2c1b },
  meereen_great_pyramid: { upper: 0xaa6033, lower: 0x794121 },
  red_keep_crimson_cliffs: { upper: 0x914530, lower: 0x622c1f },
  the_wall_castle_black: { upper: 0x587188, lower: 0x2f3e4d },
  golden_tooth_mines: { upper: 0x7c6f58, lower: 0x504738 },
  great_wyk_iron_crags: { upper: 0x3e4954, lower: 0x262f38 },
  old_valyria_volcanoes: { upper: 0x2c272f, lower: 0x1a161c },
  red_waste_vaes_tolorro: { upper: 0xb4653d, lower: 0x824426 },
};

// ============================================================================
// 4. Procedural 512x512 Canvas PBR Texture Suite (map + bumpMap + AO)
// ============================================================================

interface PbrTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

interface ProceduralTextureCache {
  walnut: PbrTexturePair;
  brass: PbrTexturePair;
  stoneMasonry: PbrTexturePair;
  limeStucco: PbrTexturePair;
  veinedMarble: PbrTexturePair;
  roofShingles: PbrTexturePair;
  woodBark: PbrTexturePair;
  weirwoodBark: PbrTexturePair;
  craggyRock: PbrTexturePair;
  clayStrata: PbrTexturePair;
  forestFloor: PbrTexturePair;
  painterlyFoliage: PbrTexturePair;
  meadowGrass: PbrTexturePair;
  wheatFurrows: PbrTexturePair;
  glacialIce: PbrTexturePair;
  contactShadow: THREE.CanvasTexture;
}

let cachedPbrTextures: ProceduralTextureCache | null = null;

function makeCanvas(logicalSize = 512, pixelScale = 0.75): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const pixelSize = Math.max(64, Math.round(logicalSize * pixelScale));
  const canvas = document.createElement('canvas');
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (pixelScale !== 1) {
    ctx.scale(pixelScale, pixelScale);
  }
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWalnutPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#332015';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_walnut_512');
  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * size;
    const tone = i % 3 === 0 ? 'rgba(20, 11, 6, 0.45)' : i % 2 === 0 ? 'rgba(72, 46, 28, 0.32)' : 'rgba(46, 28, 17, 0.28)';
    const bTone = i % 3 === 0 ? 'rgba(45,45,45,0.45)' : 'rgba(185,185,185,0.28)';
    const w = 1.2 + rng() * 3.0;
    const phase = rng() * Math.PI * 2;
    const amp = 2.0 + rng() * 5.0;

    for (const [c, st] of [
      [col.ctx, tone],
      [bmp.ctx, bTone],
    ] as const) {
      c.strokeStyle = st;
      c.lineWidth = w;
      c.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin((x / size) * Math.PI * 4 + phase) * amp;
        if (x === 0) c.moveTo(x, y + dy);
        else c.lineTo(x, y + dy);
      }
      c.stroke();
    }
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildBrushedBrassPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#c8a156';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_brass_512');
  // Silky micro-satin mottled antique patina (no harsh parallel horizontal stripes!)
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 14 + rng() * 44;
    const bright = rng() > 0.5;
    col.ctx.fillStyle = bright
      ? 'rgba(246, 224, 165, 0.08)'
      : 'rgba(116, 86, 36, 0.08)';
    col.ctx.beginPath();
    col.ctx.arc(x, y, r, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = bright
      ? 'rgba(165, 165, 165, 0.14)'
      : 'rgba(98, 98, 98, 0.14)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, r, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildStoneMasonryPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  // Warm soft lime-mortar base (eliminates dark horizontal 3D-printer FDM layer lines!)
  col.ctx.fillStyle = '#c8c0b4';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#5a5a5a';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_ashlar_painterly_512');
  // Chunky handcrafted storybook dressed ashlar blocks (6x4 instead of thin 12-row stripes!)
  const rows = 6;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + stagger + 4;
      const by = r * rowH + 4;
      const bw = colW - 8;
      const bh = rowH - 8;

      const shade = Math.round(220 + (rng() - 0.5) * 32);
      const warm = Math.round(shade - 3 + (rng() - 0.5) * 8);
      const cool = Math.round(shade - 9 + (rng() - 0.5) * 8);
      col.ctx.fillStyle = `rgb(${shade}, ${warm}, ${cool})`;
      col.ctx.beginPath();
      col.ctx.roundRect(bx, by, bw, bh, 7);
      col.ctx.fill();

      // Gentle painterly gouache sunlit top edge & warm-cool shaded underside
      col.ctx.fillStyle = 'rgba(255, 250, 238, 0.16)';
      col.ctx.beginPath();
      col.ctx.roundRect(bx + 3, by + 2, bw - 6, 9, 4);
      col.ctx.fill();
      col.ctx.fillStyle = 'rgba(42, 46, 58, 0.11)';
      col.ctx.beginPath();
      col.ctx.roundRect(bx + 3, by + bh - 10, bw - 6, 8, 4);
      col.ctx.fill();

      const bVal = Math.round(168 + (rng() - 0.5) * 42);
      bmp.ctx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bmp.ctx.beginPath();
      bmp.ctx.roundRect(bx, by, bw, bh, 7);
      bmp.ctx.fill();
    }
  }

  // Soft hand-painted mineral washes across blocks so stone feels organic and unified
  for (let i = 0; i < 110; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rad = 14 + rng() * 34;
    const warm = rng() > 0.45;
    col.ctx.fillStyle = warm
      ? 'rgba(250, 244, 230, 0.09)'
      : 'rgba(68, 74, 86, 0.08)';
    col.ctx.beginPath();
    col.ctx.arc(px, py, rad, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = warm
      ? 'rgba(182, 182, 182, 0.12)'
      : 'rgba(102, 102, 102, 0.12)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(px, py, rad, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  return {
    map: finalizeTexture(col.canvas, 1.5, 1.5, true),
    bumpMap: finalizeTexture(bmp.canvas, 1.5, 1.5, false),
  };
}

function buildLimeStuccoPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  // Hand-troweled sunlit Mediterranean lime-plaster & brushed limestone (ZERO horizontal stripes!)
  col.ctx.fillStyle = '#e7dfd0';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#828282';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_lime_stucco_512');
  for (let i = 0; i < 210; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 20 + rng() * 64;
    const ry = 14 + rng() * 44;
    const angle = rng() * Math.PI;
    const tone = i % 3;
    const fillCol =
      tone === 0
        ? 'rgba(255, 250, 238, 0.22)'
        : tone === 1
        ? 'rgba(198, 178, 146, 0.16)'
        : 'rgba(128, 134, 144, 0.10)';
    const fillBmp =
      tone === 0
        ? 'rgba(164, 164, 164, 0.18)'
        : tone === 1
        ? 'rgba(116, 116, 116, 0.16)'
        : 'rgba(98, 98, 98, 0.14)';

    for (const [ctx, fill] of [
      [col.ctx, fillCol],
      [bmp.ctx, fillBmp],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Delicate subtle plaster mineral flecks
  for (let s = 0; s < 650; s++) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 1.0 + rng() * 2.2;
    const bright = rng() > 0.5;
    col.ctx.fillStyle = bright
      ? 'rgba(255, 252, 244, 0.14)'
      : 'rgba(104, 92, 76, 0.11)';
    col.ctx.beginPath();
    col.ctx.arc(px, py, r, 0, Math.PI * 2);
    col.ctx.fill();
  }

  return {
    map: finalizeTexture(col.canvas, 1.5, 1.5, true),
    bumpMap: finalizeTexture(bmp.canvas, 1.5, 1.5, false),
  };
}

function buildPainterlyFoliagePair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  // Neutral warm-ivory gouache base tinted cleanly by each tree's material.color + vertex gradient!
  col.ctx.fillStyle = '#d4d8ce';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#7a7a7a';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_painterly_foliage_512');

  // Layer 1: Broad organic gouache canopy shadow/highlight clouds
  for (let i = 0; i < 95; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 24 + rng() * 52;
    const isLight = rng() > 0.45;
    col.ctx.fillStyle = isLight
      ? 'rgba(246, 248, 236, 0.24)'
      : 'rgba(116, 130, 144, 0.22)';
    col.ctx.beginPath();
    col.ctx.arc(x, y, r, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = isLight
      ? 'rgba(176, 176, 176, 0.24)'
      : 'rgba(84, 84, 84, 0.24)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, r, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  // Layer 2: ~620 hand-painted oval leaf-cluster gouache brushstrokes (Tiny Glade / Studio Ghibli feel!)
  for (let i = 0; i < 620; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 6 + rng() * 14;
    const ry = 3.5 + rng() * 7.5;
    const angle = rng() * Math.PI;
    const band = i % 3;
    const colFill =
      band === 0
        ? 'rgba(252, 252, 240, 0.34)'
        : band === 1
        ? 'rgba(206, 214, 198, 0.28)'
        : 'rgba(102, 118, 132, 0.26)';
    const bmpFill =
      band === 0
        ? 'rgba(218, 218, 218, 0.34)'
        : band === 1
        ? 'rgba(148, 148, 148, 0.28)'
        : 'rgba(66, 66, 66, 0.28)';

    // Wrap across canvas edges so texture tiles 100% seamlessly
    for (const ox of [0, x < 24 ? size : x > size - 24 ? -size : 0]) {
      for (const oy of [0, y < 24 ? size : y > size - 24 ? -size : 0]) {
        if (ox !== 0 && oy !== 0 && i % 2 === 0) continue;
        for (const [ctx, fill] of [
          [col.ctx, colFill],
          [bmp.ctx, bmpFill],
        ] as const) {
          ctx.save();
          ctx.translate(x + ox, y + oy);
          ctx.rotate(angle);
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (oy === 0) break;
      }
      if (ox === 0) break;
    }
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildVeinedMarblePair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#f6f4ef';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#888888';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_marble_512');
  for (let v = 0; v < 28; v++) {
    const isGoldVein = v % 5 === 0;
    col.ctx.strokeStyle = isGoldVein
      ? 'rgba(186, 162, 118, 0.24)'
      : 'rgba(130, 144, 162, 0.28)';
    col.ctx.lineWidth = 1.2 + rng() * 2.8;
    bmp.ctx.strokeStyle = 'rgba(110, 110, 110, 0.25)';
    bmp.ctx.lineWidth = col.ctx.lineWidth;

    let y = rng() * size;
    const phase = rng() * 10;
    for (const ctx of [col.ctx, bmp.ctx]) {
      ctx.beginPath();
      let yy = y;
      ctx.moveTo(0, yy);
      for (let x = 16; x <= size; x += 16) {
        yy += Math.sin(x * 0.03 + phase) * 7.5 + (rng() - 0.42) * 3.5;
        ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildRoofShinglesPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#c8c6c2';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#404040';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_shingles_512');
  const rows = 16;
  const cols = 12;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off;
      const y = r * rh;
      const v = Math.round(205 + (rng() - 0.5) * 48);

      col.ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 4})`;
      col.ctx.beginPath();
      col.ctx.roundRect(x + 1.5, y + 1.5, cw - 3, rh - 2, [2, 2, 8, 8]);
      col.ctx.fill();
      col.ctx.strokeStyle = 'rgba(20,20,24,0.34)';
      col.ctx.lineWidth = 2;
      col.ctx.stroke();

      const bv = Math.round(155 + (rng() - 0.5) * 60);
      bmp.ctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bmp.ctx.beginPath();
      bmp.ctx.roundRect(x + 2, y + 2, cw - 4, rh - 3, [2, 2, 8, 8]);
      bmp.ctx.fill();
    }
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildWoodBarkPair(isWeirwood: boolean): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = isWeirwood ? '#ebe7df' : '#c9b8a4';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng(isWeirwood ? 'pbr_weirwood_512' : 'pbr_bark_512');
  const streaks = isWeirwood ? 90 : 180;
  for (let i = 0; i < streaks; i++) {
    if (isWeirwood) {
      // Subtle horizontal bone-birch lenticels + pale gnarled creases
      const y = rng() * size;
      const x = rng() * size;
      const len = 18 + rng() * 64;
      col.ctx.strokeStyle = 'rgba(130, 124, 114, 0.34)';
      col.ctx.lineWidth = 1.5 + rng() * 2;
      col.ctx.beginPath();
      col.ctx.moveTo(x, y);
      col.ctx.lineTo(x + len, y + (rng() - 0.5) * 4);
      col.ctx.stroke();

      bmp.ctx.strokeStyle = 'rgba(45, 45, 45, 0.42)';
      bmp.ctx.lineWidth = 2;
      bmp.ctx.beginPath();
      bmp.ctx.moveTo(x, y);
      bmp.ctx.lineTo(x + len, y);
      bmp.ctx.stroke();
    } else {
      // Deep vertical bark furrows
      const x = (i / streaks) * size;
      const dark = i % 2 === 0;
      col.ctx.strokeStyle = dark
        ? 'rgba(40, 26, 16, 0.42)'
        : 'rgba(245, 232, 212, 0.25)';
      col.ctx.lineWidth = 2 + rng() * 4;
      bmp.ctx.strokeStyle = dark
        ? 'rgba(30, 30, 30, 0.55)'
        : 'rgba(225, 225, 225, 0.45)';
      bmp.ctx.lineWidth = col.ctx.lineWidth;

      const phase = rng() * 6;
      for (const ctx of [col.ctx, bmp.ctx]) {
        ctx.beginPath();
        for (let y = 0; y <= size; y += 24) {
          const dx = Math.sin(y * 0.04 + phase) * 5;
          if (y === 0) ctx.moveTo(x + dx, y);
          else ctx.lineTo(x + dx, y);
        }
        ctx.stroke();
      }
    }
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildCraggyRockPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#c8ccd2';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_rock_512');
  // Soft painterly weathered mineral rock facets & organic mottling (zero wire-thin zigzag scratches!)
  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 18 + rng() * 58;
    const ry = 14 + rng() * 44;
    const angle = rng() * Math.PI;
    const v = Math.round(176 + (rng() - 0.5) * 66);

    for (const [ctx, fill] of [
      [col.ctx, `rgba(${v}, ${v + 2}, ${v + 6}, 0.24)`],
      [bmp.ctx, `rgba(${v}, ${v}, ${v}, 0.22)`],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  for (let s = 0; s < 900; s++) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 1.2 + rng() * 2.6;
    const dark = rng() > 0.5;
    col.ctx.fillStyle = dark ? 'rgba(42, 48, 56, 0.14)' : 'rgba(244, 246, 250, 0.14)';
    col.ctx.beginPath();
    col.ctx.arc(px, py, r, 0, Math.PI * 2);
    col.ctx.fill();
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildClayStrataPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#d4b8a6';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_clay_512');
  // Soft painterly weathered terracotta/ochre patches & fine clay grain (zero 3D-print horizontal bars!)
  for (let i = 0; i < 150; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 24 + rng() * 68;
    const ry = 14 + rng() * 34;
    const angle = (rng() - 0.5) * 0.45;
    const tone = Math.round(192 + (rng() - 0.5) * 46);

    col.ctx.save();
    col.ctx.translate(x, y);
    col.ctx.rotate(angle);
    col.ctx.fillStyle = `rgba(${tone}, ${Math.round(tone * 0.85)}, ${Math.round(tone * 0.76)}, 0.24)`;
    col.ctx.beginPath();
    col.ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    col.ctx.fill();
    col.ctx.restore();

    const bTone = Math.round(128 + (rng() - 0.5) * 44);
    bmp.ctx.save();
    bmp.ctx.translate(x, y);
    bmp.ctx.rotate(angle);
    bmp.ctx.fillStyle = `rgba(${bTone}, ${bTone}, ${bTone}, 0.22)`;
    bmp.ctx.beginPath();
    bmp.ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bmp.ctx.fill();
    bmp.ctx.restore();
  }

  for (let p = 0; p < 700; p++) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 1.4 + rng() * 3.2;
    const dark = rng() > 0.48;
    col.ctx.fillStyle = dark ? 'rgba(65, 25, 14, 0.14)' : 'rgba(248, 224, 198, 0.16)';
    col.ctx.beginPath();
    col.ctx.arc(px, py, r, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = dark ? 'rgba(90,90,90,0.2)' : 'rgba(170,170,170,0.2)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(px, py, r, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildForestFloorPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#bcc4b6';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#7c7c7c';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_forest_512');
  // Mossy earth patches
  for (let m = 0; m < 120; m++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 14 + rng() * 44;
    const isMoss = rng() > 0.35;
    col.ctx.fillStyle = isMoss
      ? 'rgba(130, 170, 118, 0.26)'
      : 'rgba(72, 54, 38, 0.26)';
    col.ctx.beginPath();
    col.ctx.arc(x, y, r, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = isMoss
      ? 'rgba(195, 195, 195, 0.28)'
      : 'rgba(55, 55, 55, 0.28)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, r, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  // Fine fallen pine needles & twigs
  for (let n = 0; n < 1800; n++) {
    const x = rng() * size;
    const y = rng() * size;
    const a = rng() * Math.PI * 2;
    const len = 4 + rng() * 9;
    col.ctx.strokeStyle =
      n % 3 === 0 ? 'rgba(42, 62, 34, 0.38)' : 'rgba(104, 78, 48, 0.32)';
    col.ctx.lineWidth = 1.4;
    col.ctx.beginPath();
    col.ctx.moveTo(x, y);
    col.ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    col.ctx.stroke();

    bmp.ctx.strokeStyle = 'rgba(220, 220, 220, 0.32)';
    bmp.ctx.lineWidth = 1.2;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    bmp.ctx.stroke();
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildMeadowGrassPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#c8d2bc';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_meadow_512');
  // Soft dappled turf & clover mottling
  for (let i = 0; i < 110; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 52;
    const warm = rng() > 0.5;
    col.ctx.fillStyle = warm
      ? 'rgba(218, 226, 175, 0.24)'
      : 'rgba(106, 146, 98, 0.24)';
    col.ctx.beginPath();
    col.ctx.arc(x, y, r, 0, Math.PI * 2);
    col.ctx.fill();
  }

  // Painterly grass blades & delicate wildflower flecks
  for (let b = 0; b < 2200; b++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 9;
    const lean = (rng() - 0.5) * 4;
    col.ctx.strokeStyle =
      b % 4 === 0 ? 'rgba(235, 240, 200, 0.32)' : 'rgba(72, 108, 62, 0.34)';
    col.ctx.lineWidth = 1.4;
    col.ctx.beginPath();
    col.ctx.moveTo(x, y);
    col.ctx.lineTo(x + lean, y - len);
    col.ctx.stroke();

    bmp.ctx.strokeStyle =
      b % 2 === 0 ? 'rgba(215, 215, 215, 0.34)' : 'rgba(65, 65, 65, 0.32)';
    bmp.ctx.lineWidth = 1.4;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x + lean, y - len);
    bmp.ctx.stroke();
  }

  for (let f = 0; f < 85; f++) {
    col.ctx.fillStyle =
      f % 3 === 0 ? 'rgba(252, 238, 172, 0.65)' : 'rgba(255, 252, 240, 0.55)';
    col.ctx.beginPath();
    col.ctx.arc(rng() * size, rng() * size, 1.8 + rng() * 1.4, 0, Math.PI * 2);
    col.ctx.fill();
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildWheatFurrowsPair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#d4be8e';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_wheat_512');
  // Purely painterly wind-swept golden grain dappling & warm loam clouds (ZERO straight parallel stripes!)
  for (let i = 0; i < 180; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 20 + rng() * 58;
    const ry = 16 + rng() * 42;
    const angle = (rng() - 0.5) * 0.7;
    const warm = rng() > 0.42;
    for (const [ctx, fill] of [
      [
        col.ctx,
        warm ? 'rgba(248, 226, 158, 0.22)' : 'rgba(138, 102, 48, 0.16)',
      ],
      [
        bmp.ctx,
        warm ? 'rgba(156, 156, 156, 0.16)' : 'rgba(104, 104, 104, 0.16)',
      ],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Gentle curved wind-swept golden grain flecks
  for (let s = 0; s < 1400; s++) {
    const px = rng() * size;
    const py = rng() * size;
    const a = -0.35 + (rng() - 0.5) * 0.45;
    const len = 3 + rng() * 5.5;
    col.ctx.strokeStyle =
      s % 2 === 0 ? 'rgba(255, 240, 188, 0.26)' : 'rgba(136, 98, 38, 0.18)';
    col.ctx.lineWidth = 1.4;
    col.ctx.beginPath();
    col.ctx.moveTo(px, py);
    col.ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
    col.ctx.stroke();
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildGlacialIcePair(): PbrTexturePair | null {
  const col = makeCanvas(512);
  const bmp = makeCanvas(512);
  if (!col || !bmp) return null;
  const size = 512;

  col.ctx.fillStyle = '#cde0ee';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#828282';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_glacial_512');
  // Purely silky painterly wind-sculpted snowdrift clouds & soft cyan depth (ZERO dark ink scratches!)
  for (let i = 0; i < 150; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 26 + rng() * 76;
    const ry = 18 + rng() * 48;
    const angle = (rng() - 0.5) * 0.8;
    const bright = rng() > 0.44;
    for (const [ctx, fill] of [
      [
        col.ctx,
        bright ? 'rgba(244, 250, 255, 0.24)' : 'rgba(118, 162, 196, 0.16)',
      ],
      [
        bmp.ctx,
        bright ? 'rgba(154, 154, 154, 0.18)' : 'rgba(108, 108, 108, 0.18)',
      ],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return {
    map: finalizeTexture(col.canvas, 2, 2, true),
    bumpMap: finalizeTexture(bmp.canvas, 2, 2, false),
  };
}

function buildContactShadowTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 0.5);
  if (!c) return null;
  const size = 256;
  const half = size / 2;
  c.ctx.clearRect(0, 0, size, size);
  const grad = c.ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, 'rgba(10, 12, 16, 0.62)');
  grad.addColorStop(0.42, 'rgba(10, 12, 16, 0.34)');
  grad.addColorStop(0.75, 'rgba(10, 12, 16, 0.11)');
  grad.addColorStop(1, 'rgba(10, 12, 16, 0.0)');
  c.ctx.fillStyle = grad;
  c.ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getProceduralTextures(): ProceduralTextureCache | null {
  if (cachedPbrTextures) return cachedPbrTextures;
  if (typeof document === 'undefined') return null;

  const walnut = buildWalnutPair();
  const brass = buildBrushedBrassPair();
  const stoneMasonry = buildStoneMasonryPair();
  const limeStucco = buildLimeStuccoPair();
  const veinedMarble = buildVeinedMarblePair();
  const roofShingles = buildRoofShinglesPair();
  const woodBark = buildWoodBarkPair(false);
  const weirwoodBark = buildWoodBarkPair(true);
  const craggyRock = buildCraggyRockPair();
  const clayStrata = buildClayStrataPair();
  const forestFloor = buildForestFloorPair();
  const painterlyFoliage = buildPainterlyFoliagePair();
  const meadowGrass = buildMeadowGrassPair();
  const wheatFurrows = buildWheatFurrowsPair();
  const glacialIce = buildGlacialIcePair();
  const contactShadow = buildContactShadowTexture();

  if (
    !walnut ||
    !brass ||
    !stoneMasonry ||
    !limeStucco ||
    !veinedMarble ||
    !roofShingles ||
    !woodBark ||
    !weirwoodBark ||
    !craggyRock ||
    !clayStrata ||
    !forestFloor ||
    !painterlyFoliage ||
    !meadowGrass ||
    !wheatFurrows ||
    !glacialIce ||
    !contactShadow
  ) {
    return null;
  }

  cachedPbrTextures = {
    walnut,
    brass,
    stoneMasonry,
    limeStucco,
    veinedMarble,
    roofShingles,
    woodBark,
    weirwoodBark,
    craggyRock,
    clayStrata,
    forestFloor,
    painterlyFoliage,
    meadowGrass,
    wheatFurrows,
    glacialIce,
    contactShadow,
  };
  return cachedPbrTextures;
}

const contactShadowMatCache = new Map<number, THREE.MeshBasicMaterial>();

/**
 * Creates a soft dark radial Contact-AO shadow disc placed under mountains, trees,
 * keeps, windmills, sheep, and monoliths so every miniature sits physically grounded!
 * Uses quantized shared materials so all contact shadows in a hex batch into 1 draw call.
 */
export function createContactShadow(
  radius: number,
  opacity = 0.52,
  tracker?: DisposableTracker
): THREE.Mesh {
  const tex = getProceduralTextures()?.contactShadow ?? null;
  const qOpacity = Math.round(opacity * 10) / 10;
  let mat = contactShadowMatCache.get(qOpacity);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: 0x0b0e14,
      map: tex,
      transparent: true,
      opacity: qOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    contactShadowMatCache.set(qOpacity, mat);
  }
  const geo = new THREE.CircleGeometry(radius, 18);
  if (tracker) {
    tracker.trackGeo(geo);
  }
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.004;
  disc.renderOrder = 1;
  return disc;
}

// ============================================================================
// 4B. Real-Time Animated GLSL Flowing Water Shaders (`createFlowingWaterMaterial`)
// ============================================================================

export type FlowingWaterKind = 'river' | 'waterfall' | 'pool' | 'cove';

const sharedWaterTimeUniform = { value: 0 };
const sharedWaterThemeUniform = { value: 0 }; // 0 = citadel-day, 1 = obsidian-night
const cachedFlowingWaterMaterials = new Map<
  FlowingWaterKind,
  THREE.ShaderMaterial
>();

/** Advances all GPU flowing water shaders across the entire 3D board in O(1). */
export function updateFlowingWaterUniforms(elapsedSec: number): void {
  sharedWaterTimeUniform.value = elapsedSec;
}

const FLOWING_WATER_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLOWING_WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform int uMode;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmWater(vec2 p) {
    float v = 0.0;
    v += 0.55 * vnoise(p);
    v += 0.30 * vnoise(p * 2.13 + vec2(3.7, 1.9));
    v += 0.15 * vnoise(p * 4.27 - vec2(1.3, 4.1));
    return v;
  }

  void main() {
    vec3 col = mix(uDeepColor, uShallowColor, 0.45);
    float sparkle = 0.0;
    float foam = 0.0;

    if (uMode == 0) {
      // RIVER: continuous downstream current along vUv.x, edge banks at vUv.y = 0 / 1
      float edgeDist = min(vUv.y, 1.0 - vUv.y) * 2.0;
      float flow1 = fbmWater(vec2(vUv.x * 7.5 - uTime * 1.45, vUv.y * 4.2 + sin(vUv.x * 6.0 - uTime) * 0.22));
      float flow2 = fbmWater(vec2(vUv.x * 13.0 - uTime * 2.15, vUv.y * 7.5 - uTime * 0.25));
      float caustics = smoothstep(0.56, 0.86, flow1 * 0.65 + flow2 * 0.45);
      col = mix(uDeepColor, uShallowColor, clamp(edgeDist * 0.6 + flow1 * 0.48, 0.0, 1.0));
      foam = smoothstep(0.32, 0.04, edgeDist) * (0.45 + 0.55 * flow2);
      foam += smoothstep(0.72, 0.92, flow2) * 0.42;
      sparkle = caustics * 0.55;
    } else if (uMode == 1) {
      // WATERFALL: rapid foaming silver-cyan cascade scrolling downward along vUv.y
      float w1 = fbmWater(vec2(vUv.x * 5.5, vUv.y * 6.5 + uTime * 2.9));
      float w2 = fbmWater(vec2(vUv.x * 11.0 + 2.1, vUv.y * 12.0 + uTime * 4.1));
      float streak = smoothstep(0.42, 0.82, w1 * 0.58 + w2 * 0.52);
      float baseSplash = smoothstep(0.24, 0.0, vUv.y) * 0.85;
      col = mix(uDeepColor, uShallowColor, 0.55 + w1 * 0.35);
      foam = clamp(streak * 0.78 + baseSplash, 0.0, 1.0);
      sparkle = smoothstep(0.7, 0.95, w2) * 0.45;
    } else if (uMode == 2) {
      // POOL / LAKE: gentle concentric ripples + organic caustic drift
      vec2 centered = (vUv - 0.5) * 2.0;
      float dist = length(centered);
      float ring = sin(dist * 18.0 - uTime * 2.6) * 0.5 + 0.5;
      float n1 = fbmWater(vWorldPos.xz * 2.2 + vec2(uTime * 0.28, -uTime * 0.22));
      float n2 = fbmWater(vWorldPos.xz * 4.4 - vec2(uTime * 0.34, uTime * 0.19));
      col = mix(uDeepColor, uShallowColor, clamp(0.25 + n1 * 0.55 + ring * 0.12 * (1.0 - dist), 0.0, 1.0));
      foam = smoothstep(0.76, 0.98, dist) * 0.22 * n2;
      sparkle = smoothstep(0.64, 0.92, n1 * 0.55 + n2 * 0.55) * 0.48;
    } else {
      // COVE / COASTAL BAY: multi-directional wave swells + rhythmic shoreline surf
      float waveA = fbmWater(vWorldPos.xz * 2.4 + vec2(-uTime * 0.48, uTime * 0.26));
      float waveB = fbmWater(vWorldPos.xz * 4.8 + vec2(uTime * 0.35, uTime * 0.42));
      float swell = sin(vWorldPos.x * 7.5 + vWorldPos.z * 3.5 - uTime * 2.2) * 0.5 + 0.5;
      col = mix(uDeepColor, uShallowColor, clamp(0.32 + waveA * 0.48 + swell * 0.2, 0.0, 1.0));
      foam = smoothstep(0.68, 0.92, waveB * 0.7 + swell * 0.35) * 0.52;
      sparkle = smoothstep(0.66, 0.92, waveA * 0.5 + waveB * 0.6) * 0.55;
    }

    vec3 finalColor = mix(col, uFoamColor, clamp(foam, 0.0, 0.92));
    finalColor += vec3(0.78, 0.92, 1.0) * sparkle * mix(0.46, 0.32, uNight);
    // Warm/cool ambient balance so water looks crisp in both Day & Obsidian Night
    finalColor *= mix(1.06, 0.9, uNight);

    gl_FragColor = vec4(finalColor, uOpacity);
  }
`;

/**
 * Returns a cached GPU-animated flowing water ShaderMaterial (`river`, `waterfall`, `pool`, or `cove`).
 * All water materials share `sharedWaterTimeUniform` so calling `updateFlowingWaterUniforms(t)` animates
 * every river, waterfall, mirror pool, and cove across all 37 hexes smoothly at 60 FPS.
 */
export function createFlowingWaterMaterial(
  kind: FlowingWaterKind,
  customColors?: {
    deep?: number;
    shallow?: number;
    foam?: number;
    opacity?: number;
  }
): THREE.ShaderMaterial {
  if (!customColors) {
    const cached = cachedFlowingWaterMaterials.get(kind);
    if (cached) return cached;
  }

  const modeIdx =
    kind === 'river' ? 0 : kind === 'waterfall' ? 1 : kind === 'pool' ? 2 : 3;

  const defaults: Record<
    FlowingWaterKind,
    { deep: number; shallow: number; foam: number; opacity: number }
  > = {
    river: {
      deep: 0x0e4d7a,
      shallow: 0x2a8db8,
      foam: 0xe6f6ff,
      opacity: 0.94,
    },
    waterfall: {
      deep: 0x3b96c4,
      shallow: 0x99dcfa,
      foam: 0xf4fbff,
      opacity: 0.9,
    },
    pool: {
      deep: 0x0b2236,
      shallow: 0x1d5e7a,
      foam: 0xbde6fa,
      opacity: 0.95,
    },
    cove: {
      deep: 0x0d597a,
      shallow: 0x2299b4,
      foam: 0xedf9ff,
      opacity: 0.94,
    },
  };

  const cfg = defaults[kind];
  const mat = new THREE.ShaderMaterial({
    vertexShader: FLOWING_WATER_VERT,
    fragmentShader: FLOWING_WATER_FRAG,
    transparent: true,
    side: kind === 'waterfall' ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: sharedWaterTimeUniform,
      uNight: sharedWaterThemeUniform,
      uMode: { value: modeIdx },
      uDeepColor: { value: new THREE.Color(customColors?.deep ?? cfg.deep) },
      uShallowColor: {
        value: new THREE.Color(customColors?.shallow ?? cfg.shallow),
      },
      uFoamColor: { value: new THREE.Color(customColors?.foam ?? cfg.foam) },
      uOpacity: { value: customColors?.opacity ?? cfg.opacity },
    },
  });

  if (!customColors) {
    cachedFlowingWaterMaterials.set(kind, mat);
  }
  return mat;
}

/**
 * Builds a flat, smooth curved ribbon mesh following a 3D/XZ CatmullRomCurve3 with
 * clean downstream UVs (`u = 0..1` along flow length, `v = 0..1` across width) so
 * `createFlowingWaterMaterial('river')` flows naturally downstream with tapered ends!
 */
export function createFlowingRiverRibbon(
  curve: THREE.CatmullRomCurve3,
  width: number,
  segments: number,
  waterY: number,
  mat: THREE.Material,
  tracker: DisposableTracker,
  taperEnds = true
): THREE.Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tan);
    side.set(-tan.z, 0, tan.x).normalize();

    const endFade = taperEnds
      ? Math.min(1, Math.min(t / 0.12, (1 - t) / 0.12) * 0.65 + 0.35)
      : 1;
    const hw = width * 0.5 * endFade;

    positions.push(pt.x - side.x * hw, waterY, pt.z - side.z * hw);
    positions.push(pt.x + side.x * hw, waterY, pt.z + side.z * hw);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(t, 0, t, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.animated = true;
  return mesh;
}

// ============================================================================
// 5. Shared Cached PBR Material Library (Textured, Cohesive Westeros Craft)
// ============================================================================

export interface SharedHexMaterialLibrary {
  walnutWood: THREE.MeshPhysicalMaterial;
  brushedBrass: THREE.MeshPhysicalMaterial;
  agedBronze: THREE.MeshPhysicalMaterial;
  weatheredIron: THREE.MeshStandardMaterial;
  goldLeaf: THREE.MeshPhysicalMaterial;
  silverSteel: THREE.MeshPhysicalMaterial;

  // Stones, Masonry & Roof Shingles
  northernGranite: THREE.MeshStandardMaterial;
  darkSlate: THREE.MeshStandardMaterial;
  slateShingle: THREE.MeshStandardMaterial;
  terracottaTile: THREE.MeshPhysicalMaterial;
  woodShingle: THREE.MeshStandardMaterial;
  carraraMarble: THREE.MeshPhysicalMaterial;
  creamLimestone: THREE.MeshStandardMaterial;
  roadCauseway: THREE.MeshStandardMaterial;
  causewayFillet: THREE.MeshPhysicalMaterial;
  goldenLimestone: THREE.MeshStandardMaterial;
  redSandstone: THREE.MeshStandardMaterial;
  terracottaBrick: THREE.MeshPhysicalMaterial;
  ochreClay: THREE.MeshStandardMaterial;
  dornishAdobe: THREE.MeshStandardMaterial;
  charredBasalt: THREE.MeshStandardMaterial;
  volcanicObsidian: THREE.MeshPhysicalMaterial;
  whiteChalk: THREE.MeshStandardMaterial;

  // Woods & Organic
  darkTimber: THREE.MeshStandardMaterial;
  oakTimber: THREE.MeshStandardMaterial;
  birchWeirwood: THREE.MeshPhysicalMaterial;
  thatchStraw: THREE.MeshStandardMaterial;
  burlapSack: THREE.MeshStandardMaterial;

  // Foliage & Crops (Cohesive HBO Westeros Palette)
  pineDark: THREE.MeshStandardMaterial;
  pineEmerald: THREE.MeshStandardMaterial;
  cedarLush: THREE.MeshStandardMaterial;
  weirwoodCrimson: THREE.MeshStandardMaterial;
  autumnGold: THREE.MeshStandardMaterial;
  autumnRusset: THREE.MeshStandardMaterial;
  meadowEmerald: THREE.MeshStandardMaterial;
  hedgeBoxwood: THREE.MeshStandardMaterial;
  steppeGrass: THREE.MeshStandardMaterial;
  vineyardGreen: THREE.MeshStandardMaterial;
  cypressGreen: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  wheatGold: THREE.MeshStandardMaterial;
  barleyAmber: THREE.MeshStandardMaterial;
  cropCarpet: THREE.MeshStandardMaterial;
  blossomGold: THREE.MeshStandardMaterial;
  fleeceWhite: THREE.MeshStandardMaterial;
  sheepFaceDark: THREE.MeshStandardMaterial;

  // Fabrics & Accents
  crimsonCloth: THREE.MeshStandardMaterial;
  goldCloth: THREE.MeshStandardMaterial;
  sailCanvas: THREE.MeshStandardMaterial;
  yurtFelt: THREE.MeshStandardMaterial;

  // Water, Ice & Snow
  snowPure: THREE.MeshPhysicalMaterial;
  frostBoulder: THREE.MeshPhysicalMaterial;
  glacialIce: THREE.MeshPhysicalMaterial;
  godswoodMirrorPool: THREE.MeshPhysicalMaterial;
  sapphireWater: THREE.MeshPhysicalMaterial;
  turquoiseCove: THREE.MeshPhysicalMaterial;
  waterFoam: THREE.MeshStandardMaterial;

  // Emissives (Theme-aware)
  emberFire: THREE.MeshStandardMaterial;
  magmaGlow: THREE.MeshStandardMaterial;
  warmLantern: THREE.MeshStandardMaterial;
  iceRuneGlow: THREE.MeshStandardMaterial;

  inlays: Record<TerrainType, THREE.MeshPhysicalMaterial>;
}

let cachedLibrary: SharedHexMaterialLibrary | null = null;
let currentHexTheme: LightingTheme = 'citadel-day';

function applyThemeToSharedLibrary(
  lib: SharedHexMaterialLibrary,
  theme: LightingTheme
): void {
  const isNight = theme === 'obsidian-night';
  sharedWaterThemeUniform.value = isNight ? 1 : 0;
  lib.emberFire.emissiveIntensity = isNight ? 2.6 : 1.35;
  lib.magmaGlow.emissiveIntensity = isNight ? 2.9 : 1.55;
  lib.warmLantern.emissiveIntensity = isNight ? 2.4 : 1.05;
  lib.iceRuneGlow.emissiveIntensity = isNight ? 1.85 : 0.85;
  lib.glacialIce.emissiveIntensity = isNight ? 0.48 : 0.2;
  // Deeper velvety honed Italian sandstone-travertine road-corridor eliminates glare in Day (#A89B84) & Night (#696154) (#167)
  lib.roadCauseway.color.setHex(isNight ? 0x696154 : 0xa89b84);
  lib.causewayFillet.color.setHex(isNight ? 0x85704c : 0x968058);
}

export function setHexDioramaTheme(theme: LightingTheme): void {
  currentHexTheme = theme;
  if (cachedLibrary) {
    applyThemeToSharedLibrary(cachedLibrary, theme);
  }
}

export function getSharedHexMaterials(): SharedHexMaterialLibrary {
  if (cachedLibrary) return cachedLibrary;

  const pbr = getProceduralTextures();

  const inlays = {} as Record<TerrainType, THREE.MeshPhysicalMaterial>;
  (Object.keys(TERRAIN_PALETTES) as TerrainType[]).forEach((terrain) => {
    const pal = TERRAIN_PALETTES[terrain];
    inlays[terrain] = new THREE.MeshPhysicalMaterial({
      color: pal.inlayHex,
      emissive: pal.inlayEmissiveHex,
      emissiveIntensity: 0.16,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.62,
      clearcoatRoughness: 0.22,
    });
  });

  cachedLibrary = {
    walnutWood: new THREE.MeshPhysicalMaterial({
      color: 0x3a2518,
      map: pbr?.walnut.map ?? null,
      bumpMap: pbr?.walnut.bumpMap ?? null,
      bumpScale: 0.01,
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.44,
      clearcoatRoughness: 0.28,
    }),
    brushedBrass: new THREE.MeshPhysicalMaterial({
      color: 0xc9a156,
      map: pbr?.brass.map ?? null,
      bumpMap: pbr?.brass.bumpMap ?? null,
      bumpScale: 0.008,
      metalness: 0.86,
      roughness: 0.28,
      clearcoat: 0.48,
      clearcoatRoughness: 0.22,
    }),
    roadCauseway: new THREE.MeshStandardMaterial({
      color: 0xa89b84,
      map: pbr?.veinedMarble.map ?? null,
      bumpMap: pbr?.veinedMarble.bumpMap ?? null,
      bumpScale: 0.008,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.25,
    }),
    causewayFillet: new THREE.MeshPhysicalMaterial({
      color: 0x968058,
      map: pbr?.brass.map ?? null,
      bumpMap: pbr?.brass.bumpMap ?? null,
      bumpScale: 0.005,
      metalness: 0.64,
      roughness: 0.44,
      clearcoat: 0.08,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.45,
    }),
    agedBronze: new THREE.MeshPhysicalMaterial({
      color: 0x9b723d,
      emissive: 0x1e180c,
      emissiveIntensity: 0.12,
      bumpMap: pbr?.brass.bumpMap ?? null,
      bumpScale: 0.01,
      metalness: 0.84,
      roughness: 0.3,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
    }),
    weatheredIron: new THREE.MeshStandardMaterial({
      color: 0x363d47,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.014,
      metalness: 0.74,
      roughness: 0.44,
    }),
    goldLeaf: new THREE.MeshPhysicalMaterial({
      color: 0xe6b03c,
      emissive: 0x3b2204,
      emissiveIntensity: 0.14,
      bumpMap: pbr?.brass.bumpMap ?? null,
      bumpScale: 0.006,
      metalness: 0.9,
      roughness: 0.2,
      clearcoat: 0.72,
    }),
    silverSteel: new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e2,
      bumpMap: pbr?.brass.bumpMap ?? null,
      bumpScale: 0.008,
      metalness: 0.84,
      roughness: 0.24,
      clearcoat: 0.55,
    }),

    // Stones, Masonry & Roof Shingles (Handcrafted Storybook Gouache-Miniature Finish #218!)
    northernGranite: new THREE.MeshStandardMaterial({
      color: 0x767f8c,
      map: pbr?.stoneMasonry.map ?? null,
      bumpMap: pbr?.stoneMasonry.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.3,
    }),
    darkSlate: new THREE.MeshStandardMaterial({
      color: 0x4c586b,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.026,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: 0.3,
      flatShading: false,
    }),
    slateShingle: new THREE.MeshStandardMaterial({
      color: 0x415063,
      map: pbr?.roofShingles.map ?? null,
      bumpMap: pbr?.roofShingles.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.76,
      metalness: 0.08,
      envMapIntensity: 0.32,
    }),
    terracottaTile: new THREE.MeshPhysicalMaterial({
      color: 0xb45233,
      map: pbr?.roofShingles.map ?? null,
      bumpMap: pbr?.roofShingles.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.68,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.32,
    }),
    woodShingle: new THREE.MeshStandardMaterial({
      color: 0x563b28,
      map: pbr?.roofShingles.map ?? null,
      bumpMap: pbr?.roofShingles.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.85,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    carraraMarble: new THREE.MeshPhysicalMaterial({
      color: 0xe2ddd3,
      map: pbr?.veinedMarble.map ?? null,
      bumpMap: pbr?.veinedMarble.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.52,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.34,
    }),
    creamLimestone: new THREE.MeshStandardMaterial({
      color: 0xd0c1a8,
      map: pbr?.limeStucco.map ?? null,
      bumpMap: pbr?.limeStucco.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    goldenLimestone: new THREE.MeshStandardMaterial({
      color: 0xcbb487,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.8,
      metalness: 0.04,
      envMapIntensity: 0.3,
      flatShading: false,
    }),
    redSandstone: new THREE.MeshStandardMaterial({
      color: 0xa95437,
      map: pbr?.stoneMasonry.map ?? null,
      bumpMap: pbr?.stoneMasonry.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.3,
    }),
    terracottaBrick: new THREE.MeshPhysicalMaterial({
      color: 0xb65230,
      map: pbr?.stoneMasonry.map ?? null,
      bumpMap: pbr?.stoneMasonry.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.68,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.3,
    }),
    ochreClay: new THREE.MeshStandardMaterial({
      color: 0x9f5334,
      map: pbr?.clayStrata.map ?? null,
      bumpMap: pbr?.clayStrata.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.84,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    dornishAdobe: new THREE.MeshStandardMaterial({
      color: 0xc4976b,
      map: pbr?.limeStucco.map ?? null,
      bumpMap: pbr?.limeStucco.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    charredBasalt: new THREE.MeshStandardMaterial({
      color: 0x26262e,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.032,
      roughness: 0.76,
      metalness: 0.14,
      flatShading: true,
    }),
    volcanicObsidian: new THREE.MeshPhysicalMaterial({
      color: 0x161b29,
      emissive: 0x0f172a,
      emissiveIntensity: 0.22,
      roughness: 0.06,
      metalness: 0.24,
      ior: 1.54,
      sheen: 0.65,
      sheenColor: new THREE.Color(0x475569),
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.92,
    }),
    whiteChalk: new THREE.MeshStandardMaterial({
      color: 0xcbd3dc,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.26,
      flatShading: false,
    }),

    // Woods & Organic
    darkTimber: new THREE.MeshStandardMaterial({
      color: 0x4b3121,
      map: pbr?.woodBark.map ?? null,
      bumpMap: pbr?.woodBark.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    oakTimber: new THREE.MeshStandardMaterial({
      color: 0x725032,
      map: pbr?.woodBark.map ?? null,
      bumpMap: pbr?.woodBark.bumpMap ?? null,
      bumpScale: 0.02,
      roughness: 0.82,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    birchWeirwood: new THREE.MeshPhysicalMaterial({
      color: 0xeeeae1,
      map: pbr?.weirwoodBark.map ?? null,
      bumpMap: pbr?.weirwoodBark.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.62,
      metalness: 0.02,
      clearcoat: 0.1,
      envMapIntensity: 0.3,
    }),
    thatchStraw: new THREE.MeshStandardMaterial({
      color: 0xb9944e,
      map: pbr?.wheatFurrows.map ?? null,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    burlapSack: new THREE.MeshStandardMaterial({
      color: 0xbba076,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.26,
    }),

    // Foliage & Crops (Tiny Glade / Studio Ghibli Gouache-Miniature Palette — ZERO flatShading plastic!)
    pineDark: new THREE.MeshStandardMaterial({
      color: 0x2a4e38,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.84,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    pineEmerald: new THREE.MeshStandardMaterial({
      color: 0x356444,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    cedarLush: new THREE.MeshStandardMaterial({
      color: 0x386d49,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    weirwoodCrimson: new THREE.MeshStandardMaterial({
      color: 0xbe262d,
      emissive: 0x3b070a,
      emissiveIntensity: 0.18,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.74,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    autumnGold: new THREE.MeshStandardMaterial({
      color: 0xd9962f,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.78,
      envMapIntensity: 0.32,
      vertexColors: true,
      flatShading: false,
    }),
    autumnRusset: new THREE.MeshStandardMaterial({
      color: 0xb84f26,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.8,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    meadowEmerald: new THREE.MeshStandardMaterial({
      color: 0x567f47,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.84,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    hedgeBoxwood: new THREE.MeshStandardMaterial({
      color: 0x336841,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    steppeGrass: new THREE.MeshStandardMaterial({
      color: 0x97924e,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.86,
      envMapIntensity: 0.28,
      vertexColors: true,
      flatShading: false,
    }),
    vineyardGreen: new THREE.MeshStandardMaterial({
      color: 0x417a3b,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.8,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    cypressGreen: new THREE.MeshStandardMaterial({
      color: 0x2d5b3a,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    palmFrond: new THREE.MeshStandardMaterial({
      color: 0x437838,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.78,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    wheatGold: new THREE.MeshStandardMaterial({
      color: 0xc99c42,
      emissive: 0x2e1e04,
      emissiveIntensity: 0.1,
      map: pbr?.wheatFurrows.map ?? null,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.02,
      roughness: 0.78,
      envMapIntensity: 0.3,
    }),
    barleyAmber: new THREE.MeshStandardMaterial({
      color: 0xb08232,
      map: pbr?.wheatFurrows.map ?? null,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.02,
      roughness: 0.8,
      envMapIntensity: 0.28,
    }),
    cropCarpet: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: pbr?.wheatFurrows.map ?? null,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.02,
      roughness: 0.8,
      metalness: 0.02,
      envMapIntensity: 0.3,
    }),
    blossomGold: new THREE.MeshStandardMaterial({
      color: 0xeac254,
      emissive: 0x332404,
      emissiveIntensity: 0.14,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.72,
      envMapIntensity: 0.32,
      vertexColors: true,
      flatShading: false,
    }),
    fleeceWhite: new THREE.MeshStandardMaterial({
      color: 0xeeeae0,
      bumpMap: pbr?.meadowGrass.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.88,
      envMapIntensity: 0.28,
    }),
    sheepFaceDark: new THREE.MeshStandardMaterial({
      color: 0x2f2b27,
      roughness: 0.78,
    }),

    // Fabrics & Accents (Velvety matte woven drapery — zero shiny plastic!)
    crimsonCloth: new THREE.MeshStandardMaterial({
      color: 0xa42629,
      roughness: 0.82,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    }),
    goldCloth: new THREE.MeshStandardMaterial({
      color: 0xd9a73e,
      roughness: 0.76,
      envMapIntensity: 0.32,
      side: THREE.DoubleSide,
    }),
    sailCanvas: new THREE.MeshStandardMaterial({
      color: 0xeee6d3,
      roughness: 0.84,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    }),
    yurtFelt: new THREE.MeshStandardMaterial({
      color: 0xdcccb0,
      map: pbr?.limeStucco.map ?? null,
      bumpMap: pbr?.limeStucco.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.86,
      envMapIntensity: 0.28,
    }),

    // Water, Ice & Snow (calmed matte-velvet snow albedo prevents daylight overexposure #167)
    snowPure: new THREE.MeshPhysicalMaterial({
      color: 0xd4dee8,
      map: pbr?.glacialIce.map ?? null,
      bumpMap: pbr?.glacialIce.bumpMap ?? null,
      bumpScale: 0.016,
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.1,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.25,
    }),
    frostBoulder: new THREE.MeshPhysicalMaterial({
      color: 0x6f94b2,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.46,
      metalness: 0.08,
      clearcoat: 0.42,
      flatShading: true,
    }),
    glacialIce: new THREE.MeshPhysicalMaterial({
      color: 0x82d8f8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.24,
      bumpMap: pbr?.glacialIce.bumpMap ?? null,
      bumpScale: 0.016,
      roughness: 0.14,
      metalness: 0.06,
      ior: 1.62,
      sheen: 0.85,
      sheenColor: new THREE.Color(0xbae6fd),
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    }),
    godswoodMirrorPool: new THREE.MeshPhysicalMaterial({
      color: 0x0c1624,
      emissive: 0x081322,
      emissiveIntensity: 0.18,
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 0.92,
      clearcoatRoughness: 0.06,
    }),
    sapphireWater: new THREE.MeshPhysicalMaterial({
      color: 0x165e94,
      emissive: 0x082a4a,
      emissiveIntensity: 0.2,
      roughness: 0.12,
      metalness: 0.12,
      clearcoat: 0.88,
      clearcoatRoughness: 0.08,
    }),
    turquoiseCove: new THREE.MeshPhysicalMaterial({
      color: 0x187c96,
      emissive: 0x093d4f,
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 0.88,
      clearcoatRoughness: 0.08,
    }),
    waterFoam: new THREE.MeshStandardMaterial({
      color: 0xe6f3fa,
      emissive: 0x93c5fd,
      emissiveIntensity: 0.18,
      roughness: 0.44,
      transparent: true,
      opacity: 0.86,
    }),

    // Emissives
    emberFire: new THREE.MeshStandardMaterial({
      color: 0xff8c1a,
      emissive: 0xf97316,
      emissiveIntensity: 1.35,
      roughness: 0.22,
    }),
    magmaGlow: new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xea580c,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    }),
    warmLantern: new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
      roughness: 0.2,
    }),
    iceRuneGlow: new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      roughness: 0.16,
    }),

    inlays,
  };

  applyThemeToSharedLibrary(cachedLibrary, currentHexTheme);
  return cachedLibrary;
}

// ============================================================================
// 6. Sculpted Subdivided 3D Relief Hex Terrain (`createSculptedHexTerrain`)
// ============================================================================

export type TerrainTopographyKind =
  | 'rolling'
  | 'valley_river'
  | 'trident_fork'
  | 'kingswood_brook'
  | 'coastal_east'
  | 'stepped_terrace'
  | 'canyon_pass'
  | 'mountain_rise'
  | 'glacial_basin'
  | 'dune_waves'
  | 'island_ring';

const SCENE_TOPOGRAPHY: Record<SceneId, TerrainTopographyKind> = {
  // Core 19
  wolfswood_godswood: 'rolling',
  haunted_forest: 'mountain_rise',
  kingswood_hunt: 'kingswood_brook',
  deepwood_motte: 'rolling',
  dothraki_sea: 'rolling',
  highgarden_meadows: 'rolling',
  vale_alyssas_tears: 'mountain_rise',
  tarth_sapphire_downs: 'coastal_east',
  reach_goldengrove: 'rolling',
  riverrun_watermills: 'trident_fork',
  arbor_terraces: 'stepped_terrace',
  blackwater_granaries: 'rolling',
  dorne_princes_pass: 'canyon_pass',
  lannisport_kilns: 'stepped_terrace',
  harrenhal_godseye: 'coastal_east',
  casterly_rock_mines: 'mountain_rise',
  dragonstone_obsidian: 'mountain_rise',
  eyrie_giants_lance: 'mountain_rise',
  lands_of_always_winter: 'glacial_basin',
  // Expansion 18
  rainwood_stormlands: 'rolling',
  whispering_wood: 'valley_river',
  isle_of_faces: 'island_ring',
  bear_island_moors: 'rolling',
  horn_hill_downs: 'stepped_terrace',
  lhazar_lamb_valleys: 'rolling',
  tumbleton_market: 'valley_river',
  castle_darry_plowlands: 'rolling',
  pentos_velvet_estates: 'stepped_terrace',
  sunspear_water_gardens: 'stepped_terrace',
  astapor_red_pyramids: 'rolling',
  meereen_great_pyramid: 'stepped_terrace',
  red_keep_crimson_cliffs: 'coastal_east',
  the_wall_castle_black: 'mountain_rise',
  golden_tooth_mines: 'canyon_pass',
  great_wyk_iron_crags: 'coastal_east',
  old_valyria_volcanoes: 'mountain_rise',
  red_waste_vaes_tolorro: 'dune_waves',
};

function getTerrainTextureForScene(
  terrain: TerrainType,
  sceneId: SceneId
): PbrTexturePair | null {
  const pbr = getProceduralTextures();
  if (!pbr) return null;
  if (sceneId === 'haunted_forest' || sceneId === 'lands_of_always_winter') {
    return pbr.glacialIce;
  }
  if (sceneId === 'red_waste_vaes_tolorro') {
    return pbr.clayStrata;
  }
  switch (terrain) {
    case 'forest':
      return pbr.forestFloor;
    case 'pasture':
      return pbr.meadowGrass;
    case 'fields':
      return pbr.wheatFurrows;
    case 'hills':
      return pbr.clayStrata;
    case 'mountains':
      return pbr.craggyRock;
    case 'desert':
      return pbr.glacialIce;
  }
}

export interface SculptedTerrainResult {
  mesh: THREE.Mesh;
  sampleHeight: (x: number, z: number) => number;
}

/**
 * Generates an 8-ring subdivided pointy-top hexagonal 3D terrain mesh (~217 vertices)
 * extending cleanly out to `r = 0.968 * hexRadius` (eliminating thick black coaster rims!)
 * with multi-octave FBM height relief, truly carved sunken riverbeds/coves, vertex-color
 * slope/altitude/AO shading, and silky procedural 512x512 PBR textures.
 * Smoothly tapers to y = 0.008 at the hairline champagne-brass rim so roads/cities sit 100% flush.
 */
export function createSculptedHexTerrain(
  hexId: string,
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number,
  tracker: DisposableTracker
): SculptedTerrainResult {
  const S = hexRadius / 2.2;
  const maxR = hexRadius * 0.908;
  const rings = 9;
  const seed = hashSeed(sceneId);
  const topo = SCENE_TOPOGRAPHY[sceneId] ?? 'rolling';
  const baseElevation = 0.048;

  const sampleHeight = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const normR = r / maxR;
    // Smooth falloff to flush y = 0.008 near the hairline perimeter seam (0.80..0.97)
    const edgeMask =
      normR >= 0.96
        ? 0
        : normR <= 0.74
        ? 1
        : Math.pow(1 - (normR - 0.74) / 0.22, 1.7);

    // Gently level foreground Number Token Medallion dais around (0, +0.485 R)
    const tokenDist = Math.hypot(x, z - hexRadius * 0.485);
    const tokenFlatten =
      terrain === 'desert'
        ? 1
        : Math.min(1, Math.max(0, (tokenDist - 0.42 * S) / (0.34 * S)));

    const centerDist = Math.hypot(x, z);
    const centerSoft = Math.min(1, Math.max(0.35, centerDist / (0.55 * S)));

    const fbm = fbm2D(x * 1.15, z * 1.15, seed);
    let relief = 0;
    let carveDepth = 0;

    switch (topo) {
      case 'rolling':
        relief = (0.045 + fbm * 0.042) * S;
        break;
      case 'valley_river': {
        const bank = Math.min(1, Math.abs(x) / (0.68 * S));
        relief = (0.01 + bank * 0.058 + fbm * 0.026) * S;
        break;
      }
      case 'trident_fork': {
        // Real carved sunken Y-shaped Trident riverbed matching unified planar Trident+Moat water shape
        // Raised fertile outer banks & raised central triangular island apex for Riverrun Keep!
        const forkTargetX =
          z < -1.1 * S
            ? 0.08 * S
            : Math.min(1.12 * S, 0.08 * S + (z + 1.1 * S) * 0.52);
        const distToChannel = Math.abs(Math.abs(x) - forkTargetX);
        const distToSluice =
          Math.abs(x) < 0.72 * S ? Math.abs(z - 0.08 * S) : 9.0;
        const channelProximity = Math.min(distToChannel, distToSluice);
        const inChannel =
          channelProximity < 0.38 * S && z < 0.94 * S
            ? Math.pow(1 - channelProximity / (0.38 * S), 0.72)
            : 0;
        carveDepth = inChannel * 0.058 * S;
        const bankFactor = Math.max(0, 1 - inChannel * 1.5);
        const inIsland =
          Math.abs(x) < forkTargetX - 0.28 * S && z > -0.82 * S && z < -0.06 * S;
        relief = (inIsland ? 0.054 : (0.048 + fbm * 0.026) * bankFactor) * S;
        break;
      }
      case 'kingswood_brook': {
        // Carve a sunken meandering woodland brook valley matching brookCurve across Kingswood glade
        const brookZ = 0.06 * S + x * 0.165;
        const distBrook = Math.abs(z - brookZ);
        const inBrook =
          distBrook < 0.32 * S ? Math.pow(1 - distBrook / (0.32 * S), 0.75) : 0;
        carveDepth = inBrook * 0.054 * S;
        const bankFactor = Math.max(0, 1 - inBrook * 1.45);
        relief = (0.05 + fbm * 0.034) * bankFactor * S;
        break;
      }
      case 'coastal_east': {
        // Raised western chalk bluff + deeply carved eastern sapphire cove basin
        const inCove =
          x > 0.14 * S && Math.abs(z) < 1.15 * S
            ? Math.min(1, (x - 0.14 * S) / (0.36 * S))
            : 0;
        carveDepth = inCove * 0.054 * S;
        const westRaise = Math.max(0, (-x + 0.16 * S) / (1.15 * S));
        const bankFactor = Math.max(0, 1 - inCove * 1.35);
        relief = (0.01 + westRaise * 0.075 + fbm * 0.028) * bankFactor * S;
        break;
      }
      case 'stepped_terrace': {
        const northT = Math.max(0, (-z + 0.55 * S) / (1.8 * S));
        const smoothWave = northT * 0.085 + Math.sin(northT * Math.PI * 3) * 0.008;
        relief = (0.014 + smoothWave + fbm * 0.022) * S;
        break;
      }
      case 'canyon_pass': {
        const flank = Math.min(1, Math.abs(x) / (0.58 * S));
        relief = (0.012 + flank * 0.085 + fbm * 0.032) * S;
        break;
      }
      case 'mountain_rise': {
        const northBoost = Math.max(0, (-z + 0.35 * S) / (1.6 * S));
        relief = (0.022 + northBoost * 0.095 + fbm * 0.042) * S;
        break;
      }
      case 'glacial_basin': {
        // Recessed flat mirror-ice altar bowl (r < 0.88 S) encircled by wind-carved snowy glacier drifts!
        const basinT = Math.max(
          0,
          Math.min(1, (centerDist - 0.88 * S) / (0.45 * S))
        );
        const inBasin = 1 - basinT;
        carveDepth = inBasin * 0.026 * S;
        const driftWave =
          basinT *
          (0.068 +
            Math.cos(Math.atan2(z, x) * 5 + 0.6) * 0.024 +
            fbm * 0.032);
        relief = driftWave * S;
        break;
      }
      case 'dune_waves': {
        const dune = Math.sin(x * 2.5 + z * 1.4 + seed) * 0.048;
        relief = (0.038 + dune + fbm * 0.026) * S;
        break;
      }
      case 'island_ring': {
        const islandCenter = Math.max(0, 1 - normR * 1.65) * 0.075;
        const moatDip =
          normR > 0.38 && normR < 0.72
            ? Math.sin(((normR - 0.38) / 0.34) * Math.PI) * 0.055 * S
            : 0;
        carveDepth = moatDip * tokenFlatten;
        relief = (0.014 + islandCenter + fbm * 0.02) * S;
        break;
      }
    }

    const carveEdge = normR >= 0.95 ? 0 : Math.min(1, (0.95 - normR) / 0.1);
    const sculptedOffset =
      Math.max(-0.02, relief * edgeMask * tokenFlatten * centerSoft) -
      carveDepth * carveEdge;
    const rimHeight = 0.008;
    const baseBlend =
      rimHeight + (baseElevation - rimHeight) * Math.min(1, edgeMask * 1.3);
    return Math.max(0.004, baseBlend + sculptedOffset);
  };

  // Build radial hex ring vertices: center (idx 0), then ring k = 1..rings has 6*k vertices
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Center vertex
  const cY = sampleHeight(0, 0);
  positions.push(0, cY, 0);
  uvs.push(0.5, 0.5);

  const ringStartIndex: number[] = [0];
  for (let k = 1; k <= rings; k++) {
    ringStartIndex.push(positions.length / 3);
    const frac = k / rings;
    for (let side = 0; side < 6; side++) {
      const a0 = HEX_CORNER_ANGLES_RAD[side];
      const a1 = HEX_CORNER_ANGLES_RAD[(side + 1) % 6];
      const x0 = maxR * frac * Math.cos(a0);
      const z0 = maxR * frac * Math.sin(a0);
      const x1 = maxR * frac * Math.cos(a1);
      const z1 = maxR * frac * Math.sin(a1);

      for (let step = 0; step < k; step++) {
        const t = step / k;
        const vx = x0 + (x1 - x0) * t;
        const vz = z0 + (z1 - z0) * t;
        const vy = sampleHeight(vx, vz);
        positions.push(vx, vy, vz);
        uvs.push(0.5 + vx / (maxR * 2), 0.5 + vz / (maxR * 2));
      }
    }
  }

  // Triangles: center fan (ring 0 -> ring 1) — CCW looking down from +Y
  for (let i = 0; i < 6; i++) {
    const iNext = (i + 1) % 6;
    indices.push(0, ringStartIndex[1] + iNext, ringStartIndex[1] + i);
  }

  // Triangles between consecutive rings k -> k+1
  for (let k = 1; k < rings; k++) {
    const innerStart = ringStartIndex[k];
    const outerStart = ringStartIndex[k + 1];
    const innerLen = 6 * k;
    const outerLen = 6 * (k + 1);

    for (let side = 0; side < 6; side++) {
      for (let j = 0; j < k; j++) {
        const i0 = innerStart + ((side * k + j) % innerLen);
        const i1 = innerStart + ((side * k + j + 1) % innerLen);
        const o0 = outerStart + ((side * (k + 1) + j) % outerLen);
        const o1 = outerStart + ((side * (k + 1) + j + 1) % outerLen);
        const o2 = outerStart + ((side * (k + 1) + j + 2) % outerLen);

        indices.push(i0, o1, o0);
        indices.push(i0, i1, o1);
        if (j === k - 1) {
          indices.push(i1, o2, o1);
        }
      }
    }
  }

  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Compute rich Vertex-Color Shading (altitude gradient + steepness rock tint + crevice/edge AO)
  const pal = TERRAIN_PALETTES[terrain];
  const sceneCol = SCENE_GROUND_HEX[sceneId];
  const cBase = new THREE.Color(sceneCol.upper);
  const cLow = new THREE.Color(sceneCol.lower);
  const cSlope = new THREE.Color(pal.slopeRockHex);
  const cHigh = new THREE.Color(pal.ridgeHighlightHex);
  const tmpColor = new THREE.Color();

  const normals = geo.attributes.normal;
  const vCount = positions.length / 3;
  const colors = new Float32Array(vCount * 3);

  for (let i = 0; i < vCount; i++) {
    const vx = positions[i * 3];
    const vy = positions[i * 3 + 1];
    const vz = positions[i * 3 + 2];
    const ny = Math.min(1, Math.max(0, normals.getY(i)));
    const slope = Math.min(1, (1 - ny) * 4.5);

    const hNorm = Math.min(1, Math.max(0, (vy - 0.015) / 0.14));
    tmpColor.copy(cLow).lerp(cBase, 0.35 + hNorm * 0.65);
    if (hNorm > 0.55) {
      tmpColor.lerp(cHigh, (hNorm - 0.55) * 0.55);
    }
    if (slope > 0.08) {
      tmpColor.lerp(cSlope, Math.min(0.58, slope * 0.65));
    }

    // Subtle organic mottled noise variation + gentle rim bezel AO
    const rNorm = Math.hypot(vx, vz) / maxR;
    const rimAO = rNorm > 0.84 ? 1 - (rNorm - 0.84) * 1.15 : 1;
    const mottle = 0.94 + fbm2D(vx * 2.4, vz * 2.4, seed + 5) * 0.08;
    tmpColor.multiplyScalar(rimAO * mottle);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const texPair = getTerrainTextureForScene(terrain, sceneId);
  const groundMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: texPair?.map ?? null,
      bumpMap: texPair?.bumpMap ?? null,
      bumpScale: 0.019,
      roughness: terrain === 'desert' ? 0.56 : 0.84,
      metalness: terrain === 'mountains' ? 0.08 : 0.03,
    })
  );

  const mesh = shadowMesh(geo, groundMat, false, true);
  mesh.userData.hexId = hexId;
  return { mesh, sampleHeight };
}

// ============================================================================
// 7. Exact Pointy-Top Hex Geometry & Museum Plinth + State Overlay Rig
// ============================================================================

export function createPointyHexShape(radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let k = 0; k < 6; k++) {
    const angle = HEX_CORNER_ANGLES_RAD[k];
    const sx = radius * Math.cos(angle);
    const sy = -radius * Math.sin(angle);
    if (k === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  }
  shape.closePath();
  return shape;
}

export function createPointyHexRingGeometry(
  outerRadius: number,
  innerRadius: number,
  depth = 0.008
): THREE.BufferGeometry {
  const shape = createPointyHexShape(outerRadius);
  const hole = new THREE.Path();
  for (let k = 5; k >= 0; k--) {
    const angle = HEX_CORNER_ANGLES_RAD[k];
    const sx = innerRadius * Math.cos(angle);
    const sy = -innerRadius * Math.sin(angle);
    if (k === 5) hole.moveTo(sx, sy);
    else hole.lineTo(sx, sy);
  }
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export interface HexMuseumBaseRig {
  baseGroup: THREE.Group;
  hitPlinthMesh: THREE.Mesh;
  terrainTopY: number;
  sampleTerrainY: (x: number, z: number) => number;
  updateOverlays(
    elapsedSec: number,
    robbedProgress: number,
    selectedProgress: number,
    producingProgress: number
  ): void;
}

/**
 * Constructs a refined, seamless relief-map hex base (#73):
 * - Eliminates heavy dark/black coaster borders & gaudy inner colored rings completely!
 * - Extends the 8-ring sculpted 3D terrain all the way to `r = 0.968 * hexRadius`
 * - Frames each tile ONLY with a razor-sleek satin champagne-brass map-grid hairline (`0.964..0.996 R`, flush at `y = 0.00`)
 *   above carved warm natural travertine limestone coastal cliff flanks (`y = -0.20..0.00`).
 */
export function buildHexMuseumBase(
  hexId: string,
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number,
  tracker: DisposableTracker
): HexMuseumBaseRig {
  const mats = getSharedHexMaterials();
  const baseGroup = new THREE.Group();
  baseGroup.name = `MuseumBase_${hexId}`;

  // 1. Warm Carved Travertine Stone Plinth Flank underneath (visible along ocean coast — ZERO ugly black borders!)
  const stoneCliffMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b7060,
      map: mats.creamLimestone.map,
      bumpMap: mats.creamLimestone.bumpMap,
      bumpScale: 0.018,
      roughness: 0.74,
      metalness: 0.04,
    })
  );
  const plinthGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(
      hexRadius * 0.996,
      hexRadius * 1.008,
      0.2,
      6,
      1
    )
  );
  const hitPlinthMesh = shadowMesh(plinthGeo, stoneCliffMat, false, true);
  hitPlinthMesh.position.y = -0.102;
  hitPlinthMesh.userData.hexId = hexId;
  baseGroup.add(hitPlinthMesh);

  // Subtle carved antique-brass island foot trim at waterline
  const footBrassGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(
      hexRadius * 1.009,
      hexRadius * 1.013,
      0.022,
      6,
      1
    )
  );
  const footBrass = shadowMesh(footBrassGeo, mats.brushedBrass, false, true);
  footBrass.position.y = -0.192;
  footBrass.userData.hexId = hexId;
  baseGroup.add(footBrass);

  // 2. Goldilocks Carved Pale Travertine / Warm Limestone Road-Corridor Rim (#89)
  // Unites adjacent hex rims into an unmistakable ~0.35-wide pale stone Road Avenue & Vertex Plazas
  // (ZERO ugly black borders, 100% immediate Catan road/settlement placement readability!)
  const causewayGeo = tracker.trackGeo(
    createPointyHexRingGeometry(hexRadius * 0.998, hexRadius * 0.916, 0.008)
  );
  const causewayMesh = shadowMesh(causewayGeo, mats.roadCauseway, false, true);
  causewayMesh.position.y = 0.0;
  causewayMesh.userData.hexId = hexId;
  baseGroup.add(causewayMesh);

  // Inner Satin Champagne-Gold Fillet (0.902 R .. 0.920 R) cleanly framing the sculpted terrain dish
  const filletGeo = tracker.trackGeo(
    createPointyHexRingGeometry(hexRadius * 0.92, hexRadius * 0.902, 0.011)
  );
  const filletMesh = shadowMesh(filletGeo, mats.causewayFillet, false, true);
  filletMesh.position.y = 0.002;
  filletMesh.userData.hexId = hexId;
  baseGroup.add(filletMesh);

  // Subtle Carved Stone & Satin-Bronze Corner Accent Pads framing all 6 Settlement/City vertex plazas
  // (Tucked inside each hex at r = 0.948 R so neighboring hex corners never z-fight!)
  const cornerPadGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.048 * (hexRadius / 2.2), 0.056 * (hexRadius / 2.2), 0.009, 12)
  );
  for (let k = 0; k < 6; k++) {
    const a = HEX_CORNER_ANGLES_RAD[k];
    const pad = shadowMesh(cornerPadGeo, mats.causewayFillet, false, true);
    pad.position.set(
      Math.cos(a) * hexRadius * 0.948,
      0.0055,
      Math.sin(a) * hexRadius * 0.948
    );
    pad.userData.hexId = hexId;
    baseGroup.add(pad);
  }

  // 3. Sculpted 9-Ring 3D Relief Hex Terrain Mesh nestled cleanly inside the gold fillet (0 .. 0.908 R)!
  const sculptedTerrain = createSculptedHexTerrain(
    hexId,
    terrain,
    sceneId,
    hexRadius,
    tracker
  );
  baseGroup.add(sculptedTerrain.mesh);

  const terrainTopY = 0.056;

  // 4. Selected / Producing Golden Rim Highlight Ring
  const highlightMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.22,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const highlightGeo = tracker.trackGeo(
    createPointyHexRingGeometry(hexRadius * 0.985, hexRadius * 0.905, 0.006)
  );
  const highlightMesh = new THREE.Mesh(highlightGeo, highlightMat);
  highlightMesh.position.y = 0.015;
  highlightMesh.visible = false;
  highlightMesh.userData.hexId = hexId;
  highlightMesh.userData.animated = true;
  baseGroup.add(highlightMesh);

  // 5. Robbed Crystalline Winter Frost-Mist Ring + Creeping Perimeter Rime Shards
  const frostGroup = new THREE.Group();
  frostGroup.name = `RobbedFrostOverlay_${hexId}`;
  frostGroup.visible = false;
  frostGroup.userData.animated = true;
  baseGroup.add(frostGroup);

  const frostMistMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );

  const frostRingGeo = tracker.trackGeo(
    new THREE.RingGeometry(hexRadius * 0.62, hexRadius * 0.92, 36)
  );
  const frostRingMesh = new THREE.Mesh(frostRingGeo, frostMistMat);
  frostRingMesh.rotation.x = -Math.PI / 2;
  frostRingMesh.position.y = terrainTopY + 0.042;
  frostGroup.add(frostRingMesh);

  const frostShardMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.52,
      roughness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0,
      flatShading: true,
    })
  );
  const frostShardGeo = tracker.trackGeo(
    new THREE.ConeGeometry(0.052, 0.21, 4)
  );
  const frostShards: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const theta = (i / 12) * Math.PI * 2 + 0.26;
    const rad = hexRadius * (i % 2 === 0 ? 0.82 : 0.76);
    const sx = Math.cos(theta) * rad;
    const sz = Math.sin(theta) * rad;
    const shard = new THREE.Mesh(frostShardGeo, frostShardMat);
    shard.position.set(
      sx,
      sculptedTerrain.sampleHeight(sx, sz) + 0.065,
      sz
    );
    shard.rotation.y = -theta;
    shard.rotation.z = Math.cos(theta) * 0.34;
    shard.rotation.x = -Math.sin(theta) * 0.34;
    frostGroup.add(shard);
    frostShards.push(shard);
  }

  return {
    baseGroup,
    hitPlinthMesh,
    terrainTopY,
    sampleTerrainY: sculptedTerrain.sampleHeight,
    updateOverlays(
      elapsedSec: number,
      robbedProgress: number,
      selectedProgress: number,
      producingProgress: number
    ) {
      const activeGlow = Math.max(
        selectedProgress * 0.72,
        producingProgress * 0.92
      );
      if (activeGlow > 0.01) {
        highlightMesh.visible = true;
        const pulse =
          producingProgress > 0.05
            ? 0.78 + 0.22 * Math.sin(elapsedSec * 6.5)
            : 0.88 + 0.12 * Math.sin(elapsedSec * 3.0);
        highlightMat.opacity = activeGlow * pulse * 0.78;
        highlightMat.emissiveIntensity =
          1.1 + producingProgress * 1.15 + selectedProgress * 0.45;
      } else {
        highlightMesh.visible = false;
      }

      if (robbedProgress > 0.01) {
        frostGroup.visible = true;
        const mistPulse = 0.84 + 0.16 * Math.sin(elapsedSec * 2.4);
        frostMistMat.opacity = robbedProgress * 0.44 * mistPulse;
        frostShardMat.opacity = robbedProgress * 0.76;
        frostRingMesh.rotation.z = elapsedSec * 0.16;
        const s = 0.4 + robbedProgress * 0.6;
        for (let i = 0; i < frostShards.length; i++) {
          const bob = 1 + 0.06 * Math.sin(elapsedSec * 2.2 + i * 0.7);
          frostShards[i].scale.set(s, s * bob, s);
        }
      } else {
        frostGroup.visible = false;
      }
    },
  };
}

// ============================================================================
// 8. Upgraded Organically Sculpted Micro-Primitives (With Contact-AO Shadows!)
// ============================================================================

export function addPineTree(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  options?: { snowCapped?: boolean; foliageMat?: THREE.Material }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);

  const seed = Math.round((x * 37 + z * 71) * 10);
  // Subtle natural organic lean so trees never look machine-stamped
  tree.rotation.y = (seed % 12) * 0.52;
  tree.rotation.z = ((seed % 5) - 2) * 0.018;

  // Grounded contact-AO shadow disc
  tree.add(createContactShadow(0.2, 0.45, tracker));

  // Smooth organically flared conifer trunk with bark grain
  const trunkProfile = [
    new THREE.Vector2(0.044, 0.0),
    new THREE.Vector2(0.032, 0.05),
    new THREE.Vector2(0.024, 0.14),
    new THREE.Vector2(0.014, 0.25),
  ];
  const trunk = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(trunkProfile, 9)),
    mats.darkTimber
  );
  tree.add(trunk);

  // 3 generously overlapping smooth-shaded scalloped drooping pine boughs (ZERO stacked geometric cones!)
  const foliageMat = options?.foliageMat ?? mats.pineDark;
  const tiers = [
    { y: 0.22, r: 0.178, h: 0.25, lobes: 6 },
    { y: 0.36, r: 0.142, h: 0.23, lobes: 6 },
    { y: 0.49, r: 0.095, h: 0.21, lobes: 5 },
  ];

  const sculptScallopedBough = (
    r: number,
    h: number,
    lobes: number,
    boughSeed: number,
    droopAmp: number
  ): THREE.BufferGeometry => {
    const geo = new THREE.ConeGeometry(r, h, 14, 3);
    const pos = geo.attributes.position;
    const halfH = h * 0.5;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      // t = 0 at apex, 1 at skirt hem
      const t = Math.max(0, Math.min(1, (halfH - vy) / h));
      const ang = Math.atan2(vz, vx);
      // Gentle flared concave bough sweep + organic scalloped hanging frond lobes
      const flare = 1 + 0.18 * Math.sin(t * Math.PI) + 0.08 * t * t;
      const scallop =
        1 +
        (Math.cos(ang * lobes + boughSeed) * 0.15 +
          Math.sin(ang * (lobes - 1) - boughSeed * 0.7) * 0.07) *
          Math.pow(t, 0.75);
      vx *= flare * scallop;
      vz *= flare * scallop;
      // Soft drooping frond tips around the hem break up every horizontal ring edge
      vy -= droopAmp * Math.pow(t, 1.5) * (0.5 + 0.5 * Math.cos(ang * lobes + boughSeed));
      pos.setXYZ(i, vx, vy, vz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  const treeBotY = 0.09;
  const treeTopY = 0.61;

  tiers.forEach((tier, idx) => {
    const organicBough = sculptScallopedBough(
      tier.r,
      tier.h,
      tier.lobes,
      seed + idx * 1.9,
      0.026
    );
    applyPainterlyVertexGradient(organicBough, {
      topHex: 0xfff8e2,
      midHex: 0xf4f5ee,
      botHex: 0x5c728d,
      yMin: treeBotY,
      yMax: treeTopY,
      yOffset: tier.y,
      seed: seed + idx * 7,
    });
    tracker.trackGeo(organicBough);

    const bough = shadowMesh(organicBough, foliageMat);
    bough.position.y = tier.y;
    bough.rotation.y = idx * 0.65;
    tree.add(bough);

    if (options?.snowCapped) {
      const snowBough = sculptScallopedBough(
        tier.r * 0.88,
        tier.h * 0.56,
        tier.lobes,
        seed + idx * 1.9,
        0.016
      );
      tracker.trackGeo(snowBough);

      const snowCap = shadowMesh(snowBough, mats.snowPure);
      snowCap.position.y = tier.y + tier.h * 0.25;
      snowCap.rotation.y = idx * 0.65;
      tree.add(snowCap);
    }
  });

  parent.add(tree);
  return tree;
}

export const addConiferTree = addPineTree;

export function addBroadleafTree(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  crownMat: THREE.Material,
  trunkMat?: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);

  const seed = Math.round((x * 53 + z * 29) * 10);
  tree.rotation.y = (seed % 10) * 0.62;
  tree.add(createContactShadow(0.23, 0.44, tracker));

  const tMat = trunkMat ?? mats.oakTimber;

  // Smooth root-flared LatheGeometry oak trunk + organic forked boughs (zero faceted pegs!)
  const trunkProfile = [
    new THREE.Vector2(0.064, 0.0),
    new THREE.Vector2(0.044, 0.045),
    new THREE.Vector2(0.036, 0.13),
    new THREE.Vector2(0.028, 0.24),
  ];
  const trunk = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(trunkProfile, 10)),
    tMat
  );
  trunk.rotation.z = 0.035;
  tree.add(trunk);

  for (const side of [-1, 1] as const) {
    const fork = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.014, 0.025, 0.15, 8)),
      tMat
    );
    fork.position.set(side * 0.046, 0.23, side * 0.018);
    fork.rotation.z = -side * 0.5;
    tree.add(fork);
  }

  // Lush smooth-shaded multi-lobe Studio Ghibli / Tiny Glade billowing gouache cloud canopy (ZERO faceted golf balls!)
  const blobs = [
    { x: 0, y: 0.31, z: 0, r: 0.152, sx: 1.15, sy: 0.84, sz: 1.08 },
    { x: -0.092, y: 0.265, z: 0.046, r: 0.116, sx: 1.12, sy: 0.82, sz: 1.04 },
    { x: 0.098, y: 0.275, z: -0.036, r: 0.12, sx: 1.14, sy: 0.84, sz: 1.06 },
    { x: 0.022, y: 0.265, z: 0.09, r: 0.106, sx: 1.1, sy: 0.8, sz: 1.08 },
    { x: -0.026, y: 0.38, z: -0.04, r: 0.112, sx: 1.14, sy: 0.86, sz: 1.06 },
    { x: 0.048, y: 0.35, z: 0.052, r: 0.096, sx: 1.1, sy: 0.84, sz: 1.05 },
  ];
  const crownBotY = 0.17;
  const crownTopY = 0.48;

  blobs.forEach((b, idx) => {
    const raw = new THREE.SphereGeometry(b.r, 10, 7);
    const organic = displaceGeometry(raw, b.r * 0.14, 10.5, seed + idx * 19, {
      faceted: false,
      yScale: 0.55,
    });
    applyPainterlyVertexGradient(organic, {
      topHex: 0xfff8e2,
      midHex: 0xf7f6f0,
      botHex: 0x677b98,
      yMin: crownBotY,
      yMax: crownTopY,
      yOffset: b.y,
      seed: seed + idx * 11,
    });
    tracker.trackGeo(organic);
    const crown = shadowMesh(organic, crownMat);
    crown.scale.set(b.sx, b.sy, b.sz);
    crown.position.set(b.x, b.y, b.z);
    tree.add(crown);
  });

  parent.add(tree);
  return tree;
}

export function addCypressTree(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale = 1.0
): THREE.Group {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const seed = Math.round((x * 41 + z * 83) * 10);
  g.rotation.y = (seed % 9) * 0.7;
  g.add(createContactShadow(0.115, 0.42, tracker));

  const trunk = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.014, 0.025, 0.115, 8)),
    mats.darkTimber
  );
  trunk.position.y = 0.052;
  g.add(trunk);

  // SINGLE continuous smooth-shaded flame-cypress LatheGeometry (ZERO horizontal layer seam, ZERO 6/8-sided prisms!)
  const flameProfile = [
    new THREE.Vector2(0.0, 0.08),
    new THREE.Vector2(0.036, 0.095),
    new THREE.Vector2(0.058, 0.14),
    new THREE.Vector2(0.068, 0.21),
    new THREE.Vector2(0.065, 0.285),
    new THREE.Vector2(0.056, 0.36),
    new THREE.Vector2(0.044, 0.43),
    new THREE.Vector2(0.029, 0.49),
    new THREE.Vector2(0.015, 0.54),
    new THREE.Vector2(0.005, 0.575),
    new THREE.Vector2(0.0, 0.59),
  ];
  const rawFlame = new THREE.LatheGeometry(flameProfile, 12);
  const organicFlame = displaceGeometry(rawFlame, 0.0085, 16, seed, {
    faceted: false,
    yScale: 0.28,
  });
  applyPainterlyVertexGradient(organicFlame, {
    topHex: 0xfff8df,
    midHex: 0xf4f5ee,
    botHex: 0x5d7490,
    yMin: 0.08,
    yMax: 0.59,
    seed,
  });
  tracker.trackGeo(organicFlame);

  const foliage = shadowMesh(organicFlame, mats.cypressGreen);
  g.add(foliage);

  parent.add(g);
  return g;
}

export function addSheepMiniature(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale = 1.0
): THREE.Group {
  const mats = getSharedHexMaterials();
  const sheep = new THREE.Group();
  sheep.position.set(x, y, z);
  sheep.rotation.y = rotY;
  sheep.scale.setScalar(scale);

  sheep.add(createContactShadow(0.085, 0.38, tracker));

  const rawFleece = new THREE.DodecahedronGeometry(0.055, 1);
  const organicFleece = displaceGeometry(rawFleece, 0.008, 22, x * 13 + z * 7);
  tracker.trackGeo(organicFleece);

  const fleece = shadowMesh(organicFleece, mats.fleeceWhite);
  fleece.scale.set(1.28, 0.92, 0.92);
  fleece.position.y = 0.068;
  sheep.add(fleece);

  // Sculpted rounded sheep head, muzzle & tiny curved ears (no BoxGeometry!)
  const head = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.023, 8, 7)),
    mats.sheepFaceDark
  );
  head.scale.set(1.25, 0.9, 0.85);
  head.position.set(0.068, 0.078, 0);
  head.rotation.z = -0.22;
  sheep.add(head);

  const earGeo = tracker.trackGeo(new THREE.ConeGeometry(0.008, 0.022, 5));
  for (const side of [-1, 1] as const) {
    const ear = shadowMesh(earGeo, mats.sheepFaceDark);
    ear.position.set(0.058, 0.088, side * 0.022);
    ear.rotation.x = side * 1.1;
    sheep.add(ear);
  }

  const legGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.008, 0.006, 0.046, 6)
  );
  for (const lx of [-0.034, 0.034]) {
    for (const lz of [-0.022, 0.022]) {
      const leg = shadowMesh(legGeo, mats.sheepFaceDark);
      leg.position.set(lx, 0.022, lz);
      sheep.add(leg);
    }
  }

  parent.add(sheep);
  return sheep;
}

export function addHorseMiniature(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  bodyMat: THREE.Material,
  options?: { rearing?: boolean; scale?: number }
): THREE.Group {
  const horse = new THREE.Group();
  horse.position.set(x, y, z);
  horse.rotation.y = rotY;
  horse.scale.setScalar(options?.scale ?? 1.0);

  if (!options?.rearing) {
    horse.add(createContactShadow(0.12, 0.4, tracker));
  }

  const pose = new THREE.Group();
  horse.add(pose);

  if (options?.rearing) {
    pose.position.y = 0.08;
    pose.rotation.z = 0.72;
  }

  const torso = shadowMesh(
    tracker.trackGeo(new THREE.CapsuleGeometry(0.046, 0.1, 6, 10)),
    bodyMat
  );
  torso.rotation.z = Math.PI / 2;
  torso.position.set(0, 0.12, 0);
  pose.add(torso);

  const neck = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.025, 0.04, 0.115, 8)),
    bodyMat
  );
  neck.position.set(0.075, 0.18, 0);
  neck.rotation.z = -0.45;
  pose.add(neck);

  // Curved organic equine mane crest & contoured tapered muzzle (no BoxGeometry!)
  const maneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.025, 0.155, 0),
    new THREE.Vector3(0.056, 0.2, 0),
    new THREE.Vector3(0.086, 0.242, 0),
  ]);
  const mane = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(maneCurve, 8, 0.013, 6, false)),
    bodyMat
  );
  pose.add(mane);

  const skull = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.024, 8, 7)),
    bodyMat
  );
  skull.position.set(0.102, 0.23, 0);
  pose.add(skull);

  const muzzle = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.014, 0.022, 0.058, 8)),
    bodyMat
  );
  muzzle.position.set(0.128, 0.214, 0);
  muzzle.rotation.z = 1.18;
  pose.add(muzzle);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.082, 0.132, 0),
    new THREE.Vector3(-0.112, 0.105, 0),
    new THREE.Vector3(-0.118, 0.055, 0),
  ]);
  const tail = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(tailCurve, 7, 0.014, 6, false)),
    bodyMat
  );
  pose.add(tail);

  const legGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011, 0.008, 0.12, 6)
  );
  for (const side of [-1, 1] as const) {
    const hindLeg = shadowMesh(legGeo, bodyMat);
    hindLeg.position.set(-0.058, 0.058, side * 0.024);
    if (options?.rearing) {
      hindLeg.rotation.z = -0.68;
      hindLeg.position.y = 0.032;
    }
    pose.add(hindLeg);

    const foreLeg = shadowMesh(legGeo, bodyMat);
    foreLeg.position.set(0.062, 0.058, side * 0.024);
    if (options?.rearing) {
      foreLeg.rotation.z = 0.52 + side * 0.12;
      foreLeg.position.set(0.095, 0.11, side * 0.026);
    }
    pose.add(foreLeg);
  }

  parent.add(horse);
  return horse;
}

export function addBoulderCluster(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  radii: readonly number[] = [0.11, 0.075, 0.06]
): THREE.Group {
  const cluster = new THREE.Group();
  cluster.position.set(x, y, z);

  cluster.add(createContactShadow(radii[0] * 1.55, 0.44, tracker));

  const isCrystalFlat = Boolean((mat as THREE.MeshStandardMaterial).flatShading);

  radii.forEach((rad, idx) => {
    const angle = idx * 2.15;
    const dist = idx === 0 ? 0 : radii[0] * 0.68;
    // Smooth-beveled weathered natural stones (keep crisp mineral facets ONLY on crystalline/volcanic materials!)
    const raw = isCrystalFlat
      ? new THREE.DodecahedronGeometry(rad, 0)
      : new THREE.SphereGeometry(rad, 9, 7);
    const sculpted = displaceGeometry(
      raw,
      rad * (isCrystalFlat ? 0.22 : 0.17),
      7.5 / Math.max(0.05, rad),
      x * 19 + z * 31 + idx * 11,
      { faceted: isCrystalFlat, yScale: 0.65 }
    );
    tracker.trackGeo(sculpted);
    const rock = shadowMesh(sculpted, mat);
    // Grounded weathered rock outcrops (ZERO flat cookie/pancake rocks!)
    rock.scale.set(1.04, 0.88 + (idx % 2) * 0.24, 0.94);
    rock.position.set(
      Math.cos(angle) * dist,
      rad * 0.42,
      Math.sin(angle) * dist
    );
    rock.rotation.set(idx * 0.35, idx * 1.1, idx * 0.28);
    cluster.add(rock);
  });

  parent.add(cluster);
  return cluster;
}

/**
 * Architectural helper: adds stone battlements (crenellated merlons) around any round/octagonal tower crown.
 */
export function addTowerCrenellations(
  parent: THREE.Group,
  tracker: DisposableTracker,
  radius: number,
  y: number,
  count: number,
  mat: THREE.Material,
  S = 1.0
): void {
  const merlonW = ((Math.PI * 2 * radius) / count) * 0.54;
  const merlonGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(merlonW * 0.56, merlonW * 0.62, 0.05 * S, 4)
  );
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const merlon = shadowMesh(merlonGeo, mat);
    merlon.scale.set(1.15, 1, 0.62);
    merlon.position.set(
      Math.cos(a) * radius,
      y + 0.025 * S,
      Math.sin(a) * radius
    );
    merlon.rotation.y = -a + Math.PI / 4;
    parent.add(merlon);
  }
}

// ============================================================================
// 9. Sculpted Organic Landscaping, Arches, Curved Fields, Boats & Static Batcher
// ============================================================================

/** Marks an Object3D subtree as dynamically animated so static mesh batching leaves it intact. */
export function markAnimated<T extends THREE.Object3D>(obj: T): T {
  obj.userData.animated = true;
  return obj;
}

/**
 * Adds a sculpted medieval arched glowing window (semicircular arch + sill, zero plain rectangles!).
 */
export function addArchedWindow(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  width: number,
  height: number,
  frameMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const win = new THREE.Group();
  win.position.set(x, y, z);
  win.rotation.y = rotY;

  const archShape = new THREE.Shape();
  const hw = width * 0.5;
  const straightH = Math.max(0.01, height - hw);
  archShape.moveTo(-hw, 0);
  archShape.lineTo(hw, 0);
  archShape.lineTo(hw, straightH);
  archShape.absarc(0, straightH, hw, 0, Math.PI, false);
  archShape.closePath();

  const glassGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(archShape, {
      depth: 0.014,
      bevelEnabled: false,
      curveSegments: 8,
    })
  );
  const glass = new THREE.Mesh(glassGeo, glowMat);
  glass.position.set(0, -height * 0.5, 0);
  win.add(glass);

  const sill = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(hw * 1.18, hw * 1.24, 0.016, 6)),
    frameMat,
    false,
    true
  );
  sill.scale.set(1, 1, 0.35);
  sill.position.set(0, -height * 0.52, 0.008);
  win.add(sill);

  parent.add(win);
  return win;
}

/**
 * Sculpted Gothic / Dornish / Stone Archway Gate built via curved THREE.Shape + beveled ExtrudeGeometry.
 */
export function addSculptedArchGate(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  outerW: number,
  outerH: number,
  depth: number,
  mat: THREE.Material,
  pointed = false
): THREE.Mesh {
  const hw = outerW * 0.5;
  const innerW = outerW * 0.54;
  const ihw = innerW * 0.5;
  const archSpringY = outerH * 0.44;
  const archTopY = outerH * 0.78;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-ihw, 0);
  shape.lineTo(-ihw, archSpringY);
  if (pointed) {
    shape.quadraticCurveTo(-ihw * 0.8, archTopY * 0.92, 0, archTopY);
    shape.quadraticCurveTo(ihw * 0.8, archTopY * 0.92, ihw, archSpringY);
  } else {
    shape.absarc(0, archSpringY, ihw, Math.PI, 0, true);
  }
  shape.lineTo(ihw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, outerH);
  shape.lineTo(-hw, outerH);
  shape.closePath();

  const geo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: Math.min(0.016, depth * 0.14),
      bevelThickness: Math.min(0.016, depth * 0.14),
      bevelSegments: 2,
      curveSegments: 10,
    })
  );
  geo.translate(0, 0, -depth * 0.5);

  const mesh = shadowMesh(geo, mat, true, true);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}

/**
 * Sculpted multi-lobe smooth gouache shrub / bush / wildflower cluster (zero faceted polygons!).
 */
export function addOrganicShrub(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  foliageMat: THREE.Material,
  blossomMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const seed = Math.round((x * 43 + z * 67) * 10);
  const lobes = [
    { ox: 0, oy: 0.05, oz: 0, r: 0.07 },
    { ox: -0.05, oy: 0.04, oz: 0.026, r: 0.054 },
    { ox: 0.048, oy: 0.042, oz: -0.024, r: 0.052 },
  ];
  lobes.forEach((lb, idx) => {
    const raw = new THREE.SphereGeometry(lb.r, 9, 6);
    const geo = tracker.trackGeo(
      displaceGeometry(raw, lb.r * 0.16, 15, seed + idx * 13, {
        faceted: false,
        yScale: 0.55,
      })
    );
    applyPainterlyVertexGradient(geo, {
      topHex: 0xfff8e2,
      midHex: 0xf6f6ef,
      botHex: 0x677b96,
      yMin: 0.0,
      yMax: 0.115,
      yOffset: lb.oy,
      seed: seed + idx * 5,
    });
    const m = shadowMesh(geo, foliageMat, false, true);
    m.scale.set(1.16, 0.78, 1.06);
    m.position.set(lb.ox, lb.oy, lb.oz);
    g.add(m);
  });

  if (blossomMat) {
    const budGeo = tracker.trackGeo(
      applyPainterlyVertexGradient(new THREE.SphereGeometry(0.017, 6, 5), {
        topHex: 0xfffbe8,
        midHex: 0xfff3d4,
        botHex: 0xb0a496,
        seed,
      })
    );
    for (let b = 0; b < 3; b++) {
      const a = b * 2.1 + seed;
      const bud = new THREE.Mesh(budGeo, blossomMat);
      bud.position.set(Math.cos(a) * 0.048, 0.08, Math.sin(a) * 0.048);
      g.add(bud);
    }
  }

  parent.add(g);
  return g;
}

/**
 * Sculpted bundled golden wheat sheaf (waisted LatheGeometry stook) for authentic Fields landscaping.
 */
export function addWheatSheaf(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale = 1.0
): THREE.Group {
  const mats = getSharedHexMaterials();
  const sheaf = new THREE.Group();
  sheaf.position.set(x, y, z);
  sheaf.scale.setScalar(scale);

  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.052, 0.005),
    new THREE.Vector2(0.042, 0.032),
    new THREE.Vector2(0.026, 0.068),
    new THREE.Vector2(0.046, 0.115),
    new THREE.Vector2(0.035, 0.145),
    new THREE.Vector2(0.0, 0.155),
  ];
  const body = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(profile, 10)),
    mats.wheatGold,
    false,
    true
  );
  sheaf.add(body);

  const twine = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.028, 0.006, 5, 12)),
    mats.darkTimber
  );
  twine.rotation.x = Math.PI / 2;
  twine.position.y = 0.068;
  sheaf.add(twine);

  parent.add(sheaf);
  return sheaf;
}

/**
 * Builds a lush, cohesive, undulating golden wheat / barley / steppe carpet volume (#92)
 * with rich base-to-crown vertex-color gradient (`#9C7228 -> #E2B954`), wind-rippled top
 * swells, and delicate feathered wheat-ear micro-detail ONLY along the perimeter edges and
 * sunlit top crests — ZERO spiky toothpicks and ZERO flat featureless pancakes!
 */
export function addWheatStalkPatch(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rows: number,
  cols: number,
  spacing: number,
  rotY: number,
  S = 1.0,
  matOverride?: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const patch = new THREE.Group();
  patch.position.set(x, y, z);
  patch.rotation.y = rotY;

  const width = Math.max(0.24 * S, cols * spacing * 0.96);
  const depth = Math.max(0.22 * S, rows * spacing * 0.96);
  const canopyH = 0.095 * S;
  const skirtEmbed = 0.028 * S;
  const totalH = canopyH + skirtEmbed;

  const isSteppe = matOverride === mats.steppeGrass;
  const isBarley = matOverride === mats.barleyAmber;

  const cBase = new THREE.Color(
    isSteppe ? 0x556230 : isBarley ? 0x8a5d1c : 0x9c7228
  );
  const cMid = new THREE.Color(
    isSteppe ? 0x858a42 : isBarley ? 0xc58e30 : 0xd6a642
  );
  const cCrest = new THREE.Color(
    isSteppe ? 0xb4b060 : isBarley ? 0xe0b250 : 0xecd074
  );

  const rng = createSeededRng(`wheat_carpet_${x.toFixed(2)}_${z.toFixed(2)}`);
  const phase = rng() * Math.PI * 2;

  // 1. Cohesive plush sculpted wheat-carpet volume with pillowy rounded corners & wind-rippled crown
  const segX = Math.max(6, Math.min(10, cols + 2));
  const segZ = Math.max(5, Math.min(9, rows + 2));
  const raw = new THREE.BoxGeometry(width, totalH, depth, segX, 2, segZ);
  const pos = raw.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();

  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const nx = vx / halfW; // -1..1
    const nz = vz / halfD; // -1..1
    const hNorm = Math.max(0, Math.min(1, (vy + totalH * 0.5) / totalH));

    // Gently round rectangular corners into a natural medieval hand-plowed field cushion
    const cornerR = Math.hypot(nx, nz);
    if (cornerR > 1.02) {
      const pull = (1.02 + (cornerR - 1.02) * 0.42) / cornerR;
      vx *= pull;
      vz *= pull;
    }

    // Organic perimeter wobble so field edges never look razor-straight / boxy
    const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
    const edgeOrganic =
      Math.sin(nx * 4.5 + phase) * 0.012 * S +
      Math.cos(nz * 5.2 - phase) * 0.012 * S;
    if (edgeDist > 0.85) {
      vx += Math.sign(vx) * edgeOrganic;
      vz += Math.sign(vz) * edgeOrganic;
    }

    // Lush pillowy shoulder taper + wind-rippled wave swells across the sunlit top canopy
    let swell = 0;
    if (hNorm > 0.45) {
      const shoulder = Math.max(0, 1 - Math.pow(edgeDist, 4) * 0.34);
      const wave =
        Math.sin(vx * 16 + vz * 9 + phase) * 0.016 * S +
        Math.cos(vx * 23 - vz * 14 + phase * 0.7) * 0.009 * S;
      swell = (wave + (shoulder - 1) * 0.032 * S) * ((hNorm - 0.45) / 0.55);
      vy += swell;
    }

    pos.setXYZ(i, vx, vy, vz);

    // Rich vertical wheat gradient: deep ochre stalk base -> golden harvest crown -> sunlit wave peaks
    const waveBoost = Math.max(0, Math.min(1, 0.5 + swell / (0.028 * S)));
    if (hNorm < 0.55) {
      tmp.copy(cBase).lerp(cMid, hNorm / 0.55);
    } else {
      tmp.copy(cMid).lerp(cCrest, ((hNorm - 0.55) / 0.45) * (0.55 + waveBoost * 0.45));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  raw.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  raw.computeVertexNormals();
  tracker.trackGeo(raw);

  const carpetMesh = shadowMesh(raw, mats.cropCarpet, false, true);
  carpetMesh.position.y = (canopyH - skirtEmbed) * 0.5;
  patch.add(carpetMesh);

  // 2. Crisp Micro-Detail ONLY Along Perimeter Edges & Top Crests (Feathered Fringe + Subtle Grain Heads!)
  const fringeMat =
    matOverride ?? (isBarley ? mats.barleyAmber : mats.wheatGold);
  const fringeGeo = tracker.trackGeo(
    new THREE.ConeGeometry(0.022 * S, 0.068 * S, 4)
  );

  // Feathered perimeter edge tufts breaking up the field silhouette along all 4 sides
  const perimStep = 0.095 * S;
  const sideCountX = Math.max(2, Math.round(width / perimStep));
  const sideCountZ = Math.max(2, Math.round(depth / perimStep));

  for (let i = 0; i < sideCountX; i++) {
    const t = sideCountX <= 1 ? 0 : i / (sideCountX - 1) - 0.5;
    for (const sgn of [-1, 1] as const) {
      const fx = t * width * 0.86 + (rng() - 0.5) * 0.025 * S;
      const fz = sgn * halfD * 0.92 + (rng() - 0.5) * 0.015 * S;
      const tuft = shadowMesh(fringeGeo, fringeMat, false, true);
      tuft.scale.set(1, 0.82 + rng() * 0.35, 1);
      tuft.position.set(fx, canopyH * 0.54, fz);
      tuft.rotation.set(sgn * (0.24 + rng() * 0.14), rng() * Math.PI, (rng() - 0.5) * 0.18);
      patch.add(tuft);
    }
  }
  for (let i = 0; i < sideCountZ; i++) {
    const t = sideCountZ <= 1 ? 0 : i / (sideCountZ - 1) - 0.5;
    for (const sgn of [-1, 1] as const) {
      const fx = sgn * halfW * 0.92 + (rng() - 0.5) * 0.015 * S;
      const fz = t * depth * 0.84 + (rng() - 0.5) * 0.025 * S;
      const tuft = shadowMesh(fringeGeo, fringeMat, false, true);
      tuft.scale.set(1, 0.82 + rng() * 0.35, 1);
      tuft.position.set(fx, canopyH * 0.54, fz);
      tuft.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI, -sgn * (0.24 + rng() * 0.14));
      patch.add(tuft);
    }
  }

  // Subtle sunlit golden wheat-ear crests nested gently into the undulating top crown (4-6 soft swells)
  const crestGeo = tracker.trackGeo(
    new THREE.ConeGeometry(0.024 * S, 0.044 * S, 5)
  );
  const crestCount = Math.min(6, Math.max(3, Math.round((rows * cols) / 4)));
  for (let k = 0; k < crestCount; k++) {
    const cx = (rng() - 0.5) * width * 0.68;
    const cz = (rng() - 0.5) * depth * 0.68;
    const crest = shadowMesh(crestGeo, fringeMat, false, true);
    crest.position.set(cx, canopyH * 0.92, cz);
    crest.rotation.set(0.18 + (rng() - 0.5) * 0.15, rng() * Math.PI, (rng() - 0.5) * 0.22);
    patch.add(crest);
  }

  parent.add(patch);
  return patch;
}

/**
 * Adds a rustic medieval timber post-and-rail fence segment (clean pasture/field framing!).
 */
export function addWoodenRailFence(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  length: number,
  rotY: number,
  S = 1.0
): THREE.Group {
  const mats = getSharedHexMaterials();
  const fence = new THREE.Group();
  fence.position.set(x, y, z);
  fence.rotation.y = rotY;

  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.095 * S, 6)
  );
  const postCount = Math.max(2, Math.round(length / (0.16 * S)) + 1);
  for (let i = 0; i < postCount; i++) {
    const px = -length * 0.5 + (i / (postCount - 1)) * length;
    const post = shadowMesh(postGeo, mats.darkTimber, false, true);
    post.position.set(px, 0.045 * S, 0);
    fence.add(post);
  }

  const railGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.008 * S, 0.008 * S, length, 5)
  );
  for (const ry of [0.036, 0.072]) {
    const rail = shadowMesh(railGeo, mats.oakTimber, false, true);
    rail.rotation.z = Math.PI / 2;
    rail.position.y = ry * S;
    fence.add(rail);
  }

  parent.add(fence);
  return fence;
}

/**
 * Contoured curved organic field bed (replaces bare rectangular crop boxes!) with smooth rounded corners
 * and beveled rim, optionally edged with curved shrubs or stone pebbles.
 */
export function addCurvedFieldPatch(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  radiusX: number,
  radiusZ: number,
  height: number,
  rotY: number,
  cropMat: THREE.Material,
  seed: string | number
): THREE.Mesh {
  const shape = new THREE.Shape();
  const pts = 14;
  const s = hashSeed(seed);
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const wobble = 1 + 0.11 * Math.sin(a * 3 + s) + 0.06 * Math.cos(a * 2 - s);
    const px = Math.cos(a) * radiusX * wobble;
    const py = Math.sin(a) * radiusZ * wobble;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelSize: Math.min(0.022, radiusX * 0.12),
      bevelThickness: Math.min(0.018, height * 0.45),
      bevelSegments: 2,
      curveSegments: 6,
    })
  );
  geo.rotateX(-Math.PI / 2);

  const mesh = shadowMesh(geo, cropMat, false, true);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}

/**
 * Sculpted pointed-prow medieval wooden skiff / riverboat (curved ExtrudeGeometry hull + gunwale + sail).
 */
export function addSculptedBoat(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale = 1.0,
  hasSail = true
): THREE.Group {
  const mats = getSharedHexMaterials();
  const boat = new THREE.Group();
  boat.position.set(x, y, z);
  boat.rotation.y = rotY;
  boat.scale.setScalar(scale);

  // Curved leaf-shaped pointed hull profile
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -0.14);
  hullShape.quadraticCurveTo(0.068, -0.05, 0.058, 0.06);
  hullShape.quadraticCurveTo(0.04, 0.12, 0, 0.14);
  hullShape.quadraticCurveTo(-0.04, 0.12, -0.058, 0.06);
  hullShape.quadraticCurveTo(-0.068, -0.05, 0, -0.14);
  hullShape.closePath();

  const hullGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
    })
  );
  hullGeo.rotateX(-Math.PI / 2);
  const hull = shadowMesh(hullGeo, mats.oakTimber, true, true);
  boat.add(hull);

  // Inner dark deck bench thwart
  const thwart = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.095, 6)),
    mats.darkTimber,
    false,
    true
  );
  thwart.rotation.z = Math.PI / 2;
  thwart.position.set(0, 0.038, 0);
  boat.add(thwart);

  if (hasSail) {
    const mast = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.01, 0.012, 0.21, 7)),
      mats.darkTimber,
      false,
      true
    );
    mast.position.set(0, 0.13, -0.01);
    boat.add(mast);

    // Curved billowing sailcloth (partial cylinder arc)
    const sailGeo = tracker.trackGeo(
      new THREE.CylinderGeometry(
        0.09,
        0.09,
        0.135,
        10,
        1,
        true,
        -Math.PI * 0.32,
        Math.PI * 0.64
      )
    );
    const sail = shadowMesh(sailGeo, mats.sailCanvas, false, true);
    sail.position.set(0, 0.145, -0.065);
    boat.add(sail);
  }

  parent.add(boat);
  return boat;
}

/**
 * Populates the full circular outer apron (`r = 1.40..1.77`, clearing the foreground
 * Number Token Medallion pocket and keeping low height `y <= 0.14` in the outer lip)
 * with rich biome-specific handcrafted landscaping so EVERY one of the 37 hexes fills
 * its full circular dish with zero bare empty margins!
 */
export function addFullCircleRimLandscaping(
  parent: THREE.Group,
  tracker: DisposableTracker,
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number,
  sampleY: (x: number, z: number) => number
): void {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const rng = createSeededRng(`full_circle_rim_${sceneId}`);
  const rimGroup = new THREE.Group();
  rimGroup.name = `FullCircleRim_${sceneId}`;

  const tokenX = 0;
  const tokenZ = hexRadius * 0.485;
  const tokenClearR = terrain === 'desert' ? 0.0 : 0.52 * S;

  const isSnowy =
    sceneId === 'haunted_forest' ||
    sceneId === 'lands_of_always_winter' ||
    sceneId === 'the_wall_castle_black' ||
    sceneId === 'eyrie_giants_lance';
  const isAutumn = sceneId === 'kingswood_hunt';
  const isWeirwood =
    sceneId === 'wolfswood_godswood' || sceneId === 'isle_of_faces';
  const isVolcanic =
    sceneId === 'dragonstone_obsidian' || sceneId === 'old_valyria_volcanoes';
  const isArid =
    sceneId === 'dorne_princes_pass' ||
    sceneId === 'red_waste_vaes_tolorro' ||
    sceneId === 'astapor_red_pyramids' ||
    sceneId === 'meereen_great_pyramid' ||
    sceneId === 'sunspear_water_gardens';
  const isCoastalEast =
    sceneId === 'tarth_sapphire_downs' ||
    sceneId === 'harrenhal_godseye' ||
    sceneId === 'red_keep_crimson_cliffs' ||
    sceneId === 'great_wyk_iron_crags';

  // Extract exact 2D XZ triangle footprints of EVERY horizontal water/lava mesh already in `parent`
  // so rim landscaping NEVER scatters floating stones, bushes, or trees over ANY river, brook, cove, lake, pool, or lava (#137)!
  interface FluidTri {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    cx: number;
    cz: number;
  }
  const fluidTris: FluidTri[] = [];
  parent.updateMatrixWorld(true);
  const ta = new THREE.Vector3();
  const tb = new THREE.Vector3();
  const tc = new THREE.Vector3();
  parent.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    const isHorizontalWater =
      mat instanceof THREE.ShaderMaterial &&
      (mat.uniforms?.uMode?.value ?? 0) !== 1;
    const isLava = mat === mats.magmaGlow;
    if (!isHorizontalWater && !isLava) return;
    const pos = obj.geometry.attributes?.position;
    if (!pos) return;
    const idx = obj.geometry.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        ta.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(obj.matrixWorld);
        tb.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(obj.matrixWorld);
        tc.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(obj.matrixWorld);
        fluidTris.push({ ax: ta.x, az: ta.z, bx: tb.x, bz: tb.z, cx: tc.x, cz: tc.z });
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        ta.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
        tb.fromBufferAttribute(pos, i + 1).applyMatrix4(obj.matrixWorld);
        tc.fromBufferAttribute(pos, i + 2).applyMatrix4(obj.matrixWorld);
        fluidTris.push({ ax: ta.x, az: ta.z, bx: tb.x, bz: tb.z, cx: tc.x, cz: tc.z });
      }
    }
  });

  const ptInTri = (px: number, pz: number, t: FluidTri): boolean => {
    const v0x = t.cx - t.ax;
    const v0z = t.cz - t.az;
    const v1x = t.bx - t.ax;
    const v1z = t.bz - t.az;
    const v2x = px - t.ax;
    const v2z = pz - t.az;
    const d00 = v0x * v0x + v0z * v0z;
    const d01 = v0x * v1x + v0z * v1z;
    const d02 = v0x * v2x + v0z * v2z;
    const d11 = v1x * v1x + v1z * v1z;
    const d12 = v1x * v2x + v1z * v2z;
    const denom = d00 * d11 - d01 * d01;
    if (Math.abs(denom) < 1e-12) return false;
    const inv = 1 / denom;
    const u = (d11 * d02 - d01 * d12) * inv;
    const v = (d00 * d12 - d01 * d02) * inv;
    return u >= -0.02 && v >= -0.02 && u + v <= 1.02;
  };

  const isNearFluid = (px: number, pz: number, pad: number): boolean => {
    if (fluidTris.length === 0) return false;
    // Check center + 8 points around prop footprint radius `pad`
    for (let s = 0; s < 9; s++) {
      const sx = s === 0 ? px : px + Math.cos(((s - 1) / 8) * Math.PI * 2) * pad;
      const sz = s === 0 ? pz : pz + Math.sin(((s - 1) / 8) * Math.PI * 2) * pad;
      for (let ti = 0; ti < fluidTris.length; ti++) {
        if (ptInTri(sx, sz, fluidTris[ti])) return true;
      }
    }
    return false;
  };

  const slots = 24;
  for (let i = 0; i < slots; i++) {
    const baseAngle = (i / slots) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    // Lush full-circle outer ring (`r = 1.28..1.50`, staying strictly <= 1.75 inside `1.77` road edge & clearing medallion!)
    const rad = (1.28 + rng() * 0.22) * S;
    const px = Math.cos(baseAngle) * rad;
    const pz = Math.sin(baseAngle) * rad;

    if (tokenClearR > 0 && Math.hypot(px - tokenX, pz - tokenZ) < tokenClearR) {
      continue;
    }
    if (isCoastalEast && px > 0.45 * S && Math.abs(pz) < 0.95 * S) {
      continue;
    }
    // Keep carved river channels clear of rim bushes/rocks
    if (sceneId === 'riverrun_watermills' && pz < 0.96 * S && Math.abs(Math.abs(px) - (pz < -1.1 * S ? 0.08 * S : Math.min(1.12 * S, 0.08 * S + (pz + 1.1 * S) * 0.52))) < 0.38 * S) {
      continue;
    }
    if (sceneId === 'kingswood_hunt' && Math.abs(pz - (0.06 * S + px * 0.165)) < 0.36 * S) {
      continue;
    }
    // Universal geometric water/lava exclusion across ALL 37 hexes (#137)!
    if (isNearFluid(px, pz, 0.18 * S)) {
      continue;
    }

    const py = sampleY(px, pz);

    switch (terrain) {
      case 'forest': {
        if (i % 3 === 0) {
          const fMat = isAutumn
            ? i % 2 === 0
              ? mats.autumnGold
              : mats.autumnRusset
            : isWeirwood && i % 6 === 0
            ? mats.weirwoodCrimson
            : mats.cedarLush;
          addOrganicShrub(rimGroup, tracker, px, py, pz, (0.92 + rng() * 0.42) * S, fMat);
        } else if (i % 3 === 1 && rad < 1.62 * S) {
          if (isAutumn) {
            addBroadleafTree(
              rimGroup,
              tracker,
              px,
              py,
              pz,
              (0.68 + rng() * 0.22) * S,
              i % 2 === 0 ? mats.autumnGold : mats.autumnRusset
            );
          } else {
            addPineTree(rimGroup, tracker, px, py, pz, (0.66 + rng() * 0.24) * S, {
              snowCapped: isSnowy,
              foliageMat: i % 2 === 0 ? mats.pineDark : mats.pineEmerald,
            });
          }
        } else {
          const rockMat = isSnowy ? mats.frostBoulder : mats.northernGranite;
          addBoulderCluster(rimGroup, tracker, px, py, pz, rockMat, [
            (0.085 + rng() * 0.03) * S,
            0.055 * S,
          ]);
        }
        break;
      }

      case 'pasture': {
        if (i % 2 === 0) {
          const shrubMat =
            sceneId === 'dothraki_sea' || sceneId === 'lhazar_lamb_valleys'
              ? mats.steppeGrass
              : mats.meadowEmerald;
          const flowerMat =
            sceneId === 'highgarden_meadows'
              ? i % 4 === 0
                ? mats.crimsonCloth
                : mats.blossomGold
              : mats.blossomGold;
          addOrganicShrub(
            rimGroup,
            tracker,
            px,
            py,
            pz,
            (0.85 + rng() * 0.42) * S,
            shrubMat,
            flowerMat
          );
        } else {
          // Organic dry-stone pasture border stones (NO flat pancake discs!)
          addBoulderCluster(
            rimGroup,
            tracker,
            px,
            py,
            pz,
            sceneId === 'tarth_sapphire_downs' ? mats.whiteChalk : mats.northernGranite,
            [0.075 * S, 0.052 * S]
          );
        }
        break;
      }

      case 'fields': {
        if (i % 3 === 0) {
          // Dense cluster of 3 golden wheat sheaves (replaces ugly flat brown cookie pancakes!)
          for (let sh = 0; sh < 3; sh++) {
            const sa = sh * 2.1 + baseAngle;
            const sx = px + Math.cos(sa) * 0.068 * S;
            const sz = pz + Math.sin(sa) * 0.068 * S;
            addWheatSheaf(rimGroup, tracker, sx, sampleY(sx, sz), sz, (0.88 + rng() * 0.22) * S);
          }
        } else if (i % 3 === 1) {
          // Sculpted hawthorn hedgerow shrub with wildflowers
          addOrganicShrub(
            rimGroup,
            tracker,
            px,
            py,
            pz,
            (0.86 + rng() * 0.34) * S,
            mats.hedgeBoxwood,
            i % 4 === 0 ? mats.blossomGold : undefined
          );
        } else {
          // Rustic rounded hay bale + boundary boulder
          const bale = shadowMesh(
            tracker.trackGeo(new THREE.CylinderGeometry(0.056 * S, 0.056 * S, 0.11 * S, 10)),
            mats.thatchStraw,
            false,
            true
          );
          bale.rotation.z = Math.PI / 2;
          bale.rotation.y = baseAngle + 0.4;
          bale.position.set(px, py + 0.05 * S, pz);
          rimGroup.add(bale);
        }
        break;
      }

      case 'hills': {
        if (i % 2 === 0) {
          const hillMat =
            sceneId === 'harrenhal_godseye' && i % 4 === 0
              ? mats.charredBasalt
              : isArid
              ? mats.dornishAdobe
              : mats.ochreClay;
          addBoulderCluster(rimGroup, tracker, px, py, pz, hillMat, [
            (0.095 + rng() * 0.035) * S,
            0.062 * S,
          ]);
        } else {
          addOrganicShrub(
            rimGroup,
            tracker,
            px,
            py,
            pz,
            (0.76 + rng() * 0.3) * S,
            isArid ? mats.steppeGrass : mats.hedgeBoxwood
          );
        }
        break;
      }

      case 'mountains': {
        if (i % 3 === 0) {
          const rockMat = isVolcanic
            ? mats.charredBasalt
            : sceneId === 'casterly_rock_mines' || sceneId === 'golden_tooth_mines'
            ? mats.goldenLimestone
            : mats.darkSlate;
          addBoulderCluster(rimGroup, tracker, px, py, pz, rockMat, [
            (0.105 + rng() * 0.035) * S,
            0.068 * S,
          ]);
        } else if (i % 3 === 1) {
          const oreMat = isVolcanic
            ? mats.volcanicObsidian
            : sceneId === 'casterly_rock_mines' || sceneId === 'golden_tooth_mines'
            ? mats.goldLeaf
            : mats.silverSteel;
          const shard = shadowMesh(
            tracker.trackGeo(new THREE.ConeGeometry(0.042 * S, 0.125 * S, 5)),
            oreMat,
            false,
            true
          );
          shard.position.set(px, py + 0.055 * S, pz);
          shard.rotation.set((rng() - 0.5) * 0.4, rng() * 3, (rng() - 0.5) * 0.4);
          rimGroup.add(shard);
        } else if (!isVolcanic) {
          addOrganicShrub(
            rimGroup,
            tracker,
            px,
            py,
            pz,
            0.76 * S,
            isSnowy ? mats.pineDark : mats.pineEmerald
          );
        }
        break;
      }

      case 'desert': {
        if (sceneId === 'lands_of_always_winter') {
          // Crisp faceted frost crags & crystal clusters (ZERO flat white pancake discs!)
          if (i % 2 === 0) {
            addBoulderCluster(rimGroup, tracker, px, py, pz, mats.frostBoulder, [
              (0.095 + rng() * 0.03) * S,
              0.062 * S,
            ]);
          } else {
            const iceSpire = shadowMesh(
              tracker.trackGeo(new THREE.ConeGeometry(0.042 * S, 0.14 * S, 5)),
              mats.glacialIce,
              false,
              true
            );
            iceSpire.position.set(px, py + 0.06 * S, pz);
            iceSpire.rotation.set((rng() - 0.5) * 0.35, rng() * 3, (rng() - 0.5) * 0.35);
            rimGroup.add(iceSpire);
          }
        } else {
          // Red Waste rugged desert boulders & bleached limestone ruins
          addBoulderCluster(
            rimGroup,
            tracker,
            px,
            py,
            pz,
            i % 2 === 0 ? mats.dornishAdobe : mats.creamLimestone,
            [0.095 * S, 0.06 * S]
          );
        }
        break;
      }
    }
  }

  parent.add(rimGroup);
}

/**
 * Automatically detects dynamically animated subtrees (via `userData.animated` + 3-timestamp
 * probe of `animateFn`) and merges all remaining static meshes sharing the same material & shadow
 * flags into single batched `BufferGeometry` meshes (`~10–16` draw calls per hex — a 10x GPU/CPU win!).
 */
export function mergeStaticMeshesInHex(
  container: THREE.Group,
  hexId: string,
  terrainTopY: number,
  tracker: DisposableTracker,
  animateFn?: (elapsedSec: number) => void,
  disposeReplacedGeos = false
): void {
  const animatedObjects = new Set<THREE.Object3D>();
  const animatedMaterials = new Set<THREE.Material>();

  // 0. Universal Painterly Vertex-Color Normalizer (#218):
  // Any mesh (static OR animated, core OR expansion) whose material has `vertexColors: true`
  // but lacks a `color` attribute receives automatic warm-top -> cool-shadow painterly shading
  // so WebGL NEVER renders black and static merge buckets ALWAYS match 100%!
  container.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material) || !obj.geometry?.attributes?.position) return;
    const mat = obj.material as THREE.MeshStandardMaterial;
    if (mat.vertexColors && !obj.geometry.attributes.color) {
      applyPainterlyVertexGradient(obj.geometry, {
        seed: obj.position.x * 13 + obj.position.z * 29,
      });
    }
  });

  // 1. Collect explicitly marked animated objects
  container.traverse((obj) => {
    if (obj.userData?.animated) {
      animatedObjects.add(obj);
    }
  });

  // 2. Automatically detect any transforms / materials mutated by `animateFn`
  if (animateFn) {
    interface ObjSnap {
      px: number;
      py: number;
      pz: number;
      rx: number;
      ry: number;
      rz: number;
      sx: number;
      sy: number;
      sz: number;
      vis: boolean;
    }
    interface MatSnap {
      emissiveIntensity: number;
      opacity: number;
    }

    const objSnaps = new Map<THREE.Object3D, ObjSnap>();
    const matSnaps = new Map<THREE.Material, MatSnap>();

    animateFn(0);
    container.traverse((obj) => {
      objSnaps.set(obj, {
        px: obj.position.x,
        py: obj.position.y,
        pz: obj.position.z,
        rx: obj.rotation.x,
        ry: obj.rotation.y,
        rz: obj.rotation.z,
        sx: obj.scale.x,
        sy: obj.scale.y,
        sz: obj.scale.z,
        vis: obj.visible,
      });
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !matSnaps.has(m)) {
            matSnaps.set(m, {
              emissiveIntensity:
                'emissiveIntensity' in m
                  ? Number((m as THREE.MeshStandardMaterial).emissiveIntensity)
                  : 0,
              opacity: m.opacity,
            });
          }
        }
      }
    });

    for (const probeT of [0.73, 1.97]) {
      animateFn(probeT);
      for (const [obj, snap] of objSnaps.entries()) {
        if (
          Math.abs(obj.position.x - snap.px) > 1e-5 ||
          Math.abs(obj.position.y - snap.py) > 1e-5 ||
          Math.abs(obj.position.z - snap.pz) > 1e-5 ||
          Math.abs(obj.rotation.x - snap.rx) > 1e-5 ||
          Math.abs(obj.rotation.y - snap.ry) > 1e-5 ||
          Math.abs(obj.rotation.z - snap.rz) > 1e-5 ||
          Math.abs(obj.scale.x - snap.sx) > 1e-5 ||
          Math.abs(obj.scale.y - snap.sy) > 1e-5 ||
          Math.abs(obj.scale.z - snap.sz) > 1e-5 ||
          obj.visible !== snap.vis
        ) {
          animatedObjects.add(obj);
        }
      }
      for (const [mat, snap] of matSnaps.entries()) {
        const curEmissive =
          'emissiveIntensity' in mat
            ? Number((mat as THREE.MeshStandardMaterial).emissiveIntensity)
            : 0;
        if (
          Math.abs(curEmissive - snap.emissiveIntensity) > 1e-5 ||
          Math.abs(mat.opacity - snap.opacity) > 1e-5
        ) {
          animatedMaterials.add(mat);
        }
      }
    }

    // Restore clean t=0 initial state
    animateFn(0);
  }

  const isInAnimatedSubtree = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== container) {
      if (animatedObjects.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  container.updateMatrixWorld(true);
  const invContainer = new THREE.Matrix4().copy(container.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const tempBox = new THREE.Box3();

  interface BucketEntry {
    mesh: THREE.Mesh;
    relMatrix: THREE.Matrix4;
  }

  interface MergeBucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    hasColor: boolean;
    renderOrder: number;
    entries: BucketEntry[];
  }

  const buckets = new Map<string, MergeBucket>();
  const candidates: THREE.Mesh[] = [];

  container.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) return;
    if (!obj.geometry || !obj.geometry.attributes?.position) return;
    if (isInAnimatedSubtree(obj)) return;
    if (animatedMaterials.has(obj.material)) return;
    candidates.push(obj);
  });

  for (const mesh of candidates) {
    relMatrix.multiplyMatrices(invContainer, mesh.matrixWorld);
    mesh.geometry.computeBoundingBox();
    let effectiveCastShadow = mesh.castShadow;
    if (effectiveCastShadow && mesh.geometry.boundingBox) {
      tempBox.copy(mesh.geometry.boundingBox).applyMatrix4(relMatrix);
      // Disable shadow-map pass overhead on tiny low ground decals/pebbles/wildflowers/contact shadows
      if (tempBox.max.y < terrainTopY + 0.088) {
        effectiveCastShadow = false;
      }
    }

    const hasColor = Boolean(mesh.geometry.attributes.color);
    const mat = mesh.material as THREE.Material;
    const key = `${mat.uuid}|${effectiveCastShadow ? 1 : 0}|${
      mesh.receiveShadow ? 1 : 0
    }|${hasColor ? 1 : 0}|${mesh.renderOrder}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: effectiveCastShadow,
        receiveShadow: mesh.receiveShadow,
        hasColor,
        renderOrder: mesh.renderOrder,
        entries: [],
      };
      buckets.set(key, bucket);
    }
    bucket.entries.push({ mesh, relMatrix: relMatrix.clone() });
  }

  const replacedSourceGeos = new Set<THREE.BufferGeometry>();

  for (const bucket of buckets.values()) {
    if (bucket.entries.length <= 1) {
      if (bucket.entries[0]) {
        bucket.entries[0].mesh.castShadow = bucket.castShadow;
      }
      continue;
    }

    // Preserve indexed merging whenever EVERY geometry in the bucket is indexed (~3x smaller GPU vertex buffers!)
    const allIndexed = bucket.entries.every((e) =>
      Boolean(e.mesh.geometry.index)
    );
    const geos: THREE.BufferGeometry[] = [];

    for (const entry of bucket.entries) {
      const srcGeo = entry.mesh.geometry;
      const rawGeo =
        !allIndexed && srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
      rawGeo.applyMatrix4(entry.relMatrix);

      if (!rawGeo.attributes.normal) {
        rawGeo.computeVertexNormals();
      }
      const posCount = rawGeo.attributes.position.count;
      if (!rawGeo.attributes.uv) {
        rawGeo.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(posCount * 2), 2)
        );
      }

      // Strip any extraneous attributes so mergeGeometries never fails on schema mismatch
      for (const attrName of Object.keys(rawGeo.attributes)) {
        if (
          attrName !== 'position' &&
          attrName !== 'normal' &&
          attrName !== 'uv' &&
          !(bucket.hasColor && attrName === 'color')
        ) {
          rawGeo.deleteAttribute(attrName);
        }
      }
      geos.push(rawGeo);
    }

    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    tracker.trackGeo(merged);
    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder;
    mergedMesh.userData.hexId = hexId;
    container.add(mergedMesh);

    // Detach original unmerged static meshes so WebGL only draws the single batched mesh
    for (const entry of bucket.entries) {
      replacedSourceGeos.add(entry.mesh.geometry);
      entry.mesh.parent?.remove(entry.mesh);
    }
  }

  // Immediately dispose & untrack every replaced unmerged geometry not shared with any surviving mesh (#148)
  if (disposeReplacedGeos && replacedSourceGeos.size > 0) {
    const survivingGeos = new Set<THREE.BufferGeometry>();
    container.traverse((obj) => {
      const geo = (obj as THREE.Mesh).geometry;
      if (geo && geo instanceof THREE.BufferGeometry) {
        survivingGeos.add(geo);
      }
    });
    for (const srcGeo of replacedSourceGeos) {
      if (!survivingGeos.has(srcGeo)) {
        tracker.untrackGeo(srcGeo);
        srcGeo.dispose();
      }
    }
  }
}

