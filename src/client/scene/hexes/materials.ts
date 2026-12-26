/**
 * Collector-Grade PBR Materials, Procedural 512x512 Canvas Textures (map + bumpMap),
 * Subdivided 3D Relief Hex Terrain (`createSculptedHexTerrain`), Organic Geometry Sculpting
 * (`displaceGeometry`, `createSculptedCrag`), Contact-AO Shadows (`createContactShadow`),
 * and Museum Hex Plinth Rig shared across all 37 GoT Miniature Dioramas.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BoardTopology,
  HEX_CORNER_ANGLES_RAD,
  HexTile,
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
    inlayHex: 0x457448,
    inlayEmissiveHex: 0x162f1a,
    baseGroundHex: 0x5c7c49,
    subGroundHex: 0x3b5438,
    slopeRockHex: 0x6c7566,
    ridgeHighlightHex: 0x829f5e,
  },
  pasture: {
    inlayHex: 0x7ea252,
    inlayEmissiveHex: 0x263b18,
    baseGroundHex: 0x8ea95e,
    subGroundHex: 0x5f7a46,
    slopeRockHex: 0x859076,
    ridgeHighlightHex: 0xb2c87a,
  },
  fields: {
    inlayHex: 0xd8a846,
    inlayEmissiveHex: 0x4e340a,
    baseGroundHex: 0xd8b66c,
    subGroundHex: 0xa27e42,
    slopeRockHex: 0xa6895a,
    ridgeHighlightHex: 0xf0d684,
  },
  hills: {
    inlayHex: 0xc96e4a,
    inlayEmissiveHex: 0x481e10,
    baseGroundHex: 0xc97b52,
    subGroundHex: 0x8e4c36,
    slopeRockHex: 0x9c5c44,
    ridgeHighlightHex: 0xe6a272,
  },
  mountains: {
    inlayHex: 0x6e849e,
    inlayEmissiveHex: 0x1c2c40,
    baseGroundHex: 0x7a8ea4,
    subGroundHex: 0x4d6078,
    slopeRockHex: 0x8a9cae,
    ridgeHighlightHex: 0xc2d2e2,
  },
  desert: {
    inlayHex: 0x6aa8c8,
    inlayEmissiveHex: 0x18425c,
    baseGroundHex: 0xbad6e8,
    subGroundHex: 0x5e829e,
    slopeRockHex: 0x7ca4be,
    ridgeHighlightHex: 0xe2f0f8,
  },
};

/**
 * Curated Sunlit Storybook Hand-Inked Watercolor Palette Matching Concept Sheets 01–06 (all 37 scenes).
 */
export const SCENE_GROUND_HEX: Record<
  SceneId,
  { upper: number; lower: number }
> = {
  // Core Forest (4)
  wolfswood_godswood: { upper: 0x768552, lower: 0x4d5d3e },
  haunted_forest: { upper: 0xdde8f0, lower: 0x8ea6ba },
  kingswood_hunt: { upper: 0x98964e, lower: 0x686e3b },
  deepwood_motte: { upper: 0x6d8b4b, lower: 0x435e3a },
  // Core Pasture (4)
  dothraki_sea: { upper: 0xc8b26a, lower: 0x988248 },
  highgarden_meadows: { upper: 0x8ea95c, lower: 0x5c7d46 },
  vale_alyssas_tears: { upper: 0x88a45c, lower: 0x5c7352 },
  tarth_sapphire_downs: { upper: 0x92ad60, lower: 0xd6dfe4 },
  // Core Fields (4)
  reach_goldengrove: { upper: 0xd8b870, lower: 0xa48244 },
  riverrun_watermills: { upper: 0x8fa65a, lower: 0x5c7344 },
  arbor_terraces: { upper: 0xdcc27c, lower: 0xa88a50 },
  blackwater_granaries: { upper: 0xcab06c, lower: 0x927844 },
  // Core Hills (3)
  dorne_princes_pass: { upper: 0xdca068, lower: 0xa8643c },
  lannisport_kilns: { upper: 0xcc8052, lower: 0x924f34 },
  harrenhal_godseye: { upper: 0xc27658, lower: 0x844e44 },
  // Core Mountains (3)
  casterly_rock_mines: { upper: 0xbea476, lower: 0x7e6d54 },
  dragonstone_obsidian: { upper: 0x6c6e7e, lower: 0x4a4d5c },
  eyrie_giants_lance: { upper: 0xb4c6d6, lower: 0x687e96 },
  // Core Desert (1)
  lands_of_always_winter: { upper: 0xc4ddeb, lower: 0x668ca8 },

  // --- Expansion 18 Scenes (30-Hex & 37-Hex Grand Westeros/Essos Maps) ---
  rainwood_stormlands: { upper: 0x6f9660, lower: 0x486e52 },
  whispering_wood: { upper: 0x84a45e, lower: 0x56784e },
  isle_of_faces: { upper: 0x689056, lower: 0x3b7688 },
  bear_island_moors: { upper: 0x7e965e, lower: 0x54684a },
  horn_hill_downs: { upper: 0x90ab5e, lower: 0x5d7d48 },
  lhazar_lamb_valleys: { upper: 0xc6b66c, lower: 0x928a4a },
  tumbleton_market: { upper: 0xd4b672, lower: 0x9c7e46 },
  castle_darry_plowlands: { upper: 0xc4a25e, lower: 0x8a6a3c },
  pentos_velvet_estates: { upper: 0xdcc480, lower: 0xa48c56 },
  sunspear_water_gardens: { upper: 0xdec088, lower: 0xa68052 },
  astapor_red_pyramids: { upper: 0xd09264, lower: 0x98563a },
  meereen_great_pyramid: { upper: 0xd8a068, lower: 0x9e643e },
  red_keep_crimson_cliffs: { upper: 0xc67652, lower: 0x8a4c38 },
  the_wall_castle_black: { upper: 0xc4d8e6, lower: 0x6c8aa4 },
  golden_tooth_mines: { upper: 0xb6a47e, lower: 0x786c58 },
  great_wyk_iron_crags: { upper: 0x788870, lower: 0x4a5a68 },
  old_valyria_volcanoes: { upper: 0x645b68, lower: 0x443f4d },
  red_waste_vaes_tolorro: { upper: 0xdc9460, lower: 0xa45e3a },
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

  // Hand-inked warm sepia mortar base (matching concept sheets 01-06 inked storybook masonry!)
  col.ctx.fillStyle = '#7c6b58';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#3c3c3c';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_ashlar_inked_512');
  // Chunky handcrafted storybook dressed ashlar blocks with fine sepia pen-and-ink joints!
  const rows = 6;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + stagger + 3.5;
      const by = r * rowH + 3.5;
      const bw = colW - 7;
      const bh = rowH - 7;

      const shade = Math.round(224 + (rng() - 0.5) * 34);
      const warm = Math.round(shade - 4 + (rng() - 0.5) * 14);
      const cool = Math.round(shade - 12 + (rng() - 0.5) * 16);
      col.ctx.fillStyle = `rgb(${shade}, ${warm}, ${cool})`;
      col.ctx.beginPath();
      col.ctx.roundRect(bx, by, bw, bh, 6);
      col.ctx.fill();

      // Delicate sepia ink outline around each hand-laid stone block
      col.ctx.strokeStyle = 'rgba(56, 42, 30, 0.42)';
      col.ctx.lineWidth = 2.2;
      col.ctx.stroke();

      // Sunlit watercolor highlight along upper lip & warm-slate underside wash
      col.ctx.fillStyle = 'rgba(255, 250, 236, 0.22)';
      col.ctx.beginPath();
      col.ctx.roundRect(bx + 3, by + 2, bw - 6, 9, 4);
      col.ctx.fill();
      col.ctx.fillStyle = 'rgba(54, 52, 64, 0.14)';
      col.ctx.beginPath();
      col.ctx.roundRect(bx + 3, by + bh - 10, bw - 6, 8, 4);
      col.ctx.fill();

      const bVal = Math.round(174 + (rng() - 0.5) * 44);
      bmp.ctx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bmp.ctx.beginPath();
      bmp.ctx.roundRect(bx, by, bw, bh, 6);
      bmp.ctx.fill();
    }
  }

  // Soft watercolor washes & paper speckles across masonry
  for (let i = 0; i < 120; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rad = 12 + rng() * 32;
    const warm = rng() > 0.45;
    col.ctx.fillStyle = warm
      ? 'rgba(252, 245, 228, 0.11)'
      : 'rgba(66, 62, 74, 0.09)';
    col.ctx.beginPath();
    col.ctx.arc(px, py, rad, 0, Math.PI * 2);
    col.ctx.fill();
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

  // Crisp sunlit ivory-sage gouache base (keeps Dorfromantik tree crowns vibrant & airy — never dull grey-olive!)
  col.ctx.fillStyle = '#dfe5d4';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_painterly_foliage_512');

  // Layer 1: Broad clean gouache canopy highlight/cool-teal shadow clouds
  for (let i = 0; i < 95; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 26 + rng() * 54;
    const isLight = rng() > 0.42;
    col.ctx.fillStyle = isLight
      ? 'rgba(250, 252, 234, 0.24)'
      : 'rgba(134, 160, 162, 0.16)';
    col.ctx.beginPath();
    col.ctx.arc(x, y, r, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = isLight
      ? 'rgba(176, 176, 176, 0.22)'
      : 'rgba(92, 92, 92, 0.20)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, r, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  // Layer 2: ~520 clean sunlit oval leaf-cluster gouache brushstrokes (Dorfromantik / Ghibli clarity!)
  for (let i = 0; i < 520; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 7 + rng() * 14;
    const ry = 4 + rng() * 7.5;
    const angle = rng() * Math.PI;
    const band = i % 3;
    const colFill =
      band === 0
        ? 'rgba(254, 254, 238, 0.30)'
        : band === 1
        ? 'rgba(218, 228, 206, 0.24)'
        : 'rgba(124, 152, 156, 0.17)';
    const bmpFill =
      band === 0
        ? 'rgba(212, 212, 212, 0.28)'
        : band === 1
        ? 'rgba(148, 148, 148, 0.22)'
        : 'rgba(78, 78, 78, 0.22)';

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

  // Clean, airy Dorfromantik woodland sage-moss watercolor wash (zero dark muddy speckles!)
  col.ctx.fillStyle = '#d8e2cc';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_forest_512');
  // Broad velvety sunlit moss & cool woodland-sage watercolor clouds (lets cast sun shadows pop!)
  for (let m = 0; m < 135; m++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 22 + rng() * 52;
    const ry = 14 + rng() * 34;
    const ang = rng() * Math.PI;
    const tone = m % 3;
    col.ctx.save();
    col.ctx.translate(x, y);
    col.ctx.rotate(ang);
    col.ctx.fillStyle =
      tone === 0
        ? 'rgba(232, 242, 194, 0.24)'
        : tone === 1
        ? 'rgba(154, 194, 140, 0.20)'
        : 'rgba(116, 152, 128, 0.14)';
    col.ctx.beginPath();
    col.ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    col.ctx.fill();
    col.ctx.restore();

    bmp.ctx.fillStyle =
      tone === 0 ? 'rgba(168, 168, 168, 0.16)' : 'rgba(104, 104, 104, 0.14)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, rx * 0.72, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  // Delicate, sparse hand-painted woodland moss & clover strokes (zero busy dark twig noise!)
  for (let n = 0; n < 340; n++) {
    const x = rng() * size;
    const y = rng() * size;
    const a = rng() * Math.PI * 2;
    const len = 4 + rng() * 7;
    col.ctx.strokeStyle =
      n % 3 === 0 ? 'rgba(244, 248, 212, 0.26)' : 'rgba(98, 134, 92, 0.18)';
    col.ctx.lineWidth = 1.3;
    col.ctx.beginPath();
    col.ctx.moveTo(x, y);
    col.ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    col.ctx.stroke();

    bmp.ctx.strokeStyle = 'rgba(176, 176, 176, 0.18)';
    bmp.ctx.lineWidth = 1.1;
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

  // Luminous sunlit Dorfromantik chartreuse-sage meadow wash (clean & shadow-receptive!)
  col.ctx.fillStyle = '#e0e8c6';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng('pbr_meadow_gouache_512');
  // Broad velvety chartreuse / sunlit-sage / emerald gouache brush dabs
  for (let i = 0; i < 165; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 20 + rng() * 52;
    const ry = 12 + rng() * 32;
    const ang = rng() * Math.PI;
    const tone = i % 3;
    col.ctx.save();
    col.ctx.translate(x, y);
    col.ctx.rotate(ang);
    col.ctx.fillStyle =
      tone === 0
        ? 'rgba(240, 246, 186, 0.26)'
        : tone === 1
        ? 'rgba(154, 192, 120, 0.20)'
        : 'rgba(116, 158, 114, 0.14)';
    col.ctx.beginPath();
    col.ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    col.ctx.fill();
    col.ctx.restore();
  }

  // Soft, light storybook grass blade flicks (cleanly reduced from noisy 2000 -> airy 420!)
  for (let b = 0; b < 420; b++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 4.5 + rng() * 7.5;
    const lean = (rng() - 0.5) * 3.5;
    col.ctx.strokeStyle =
      b % 2 === 0 ? 'rgba(248, 250, 210, 0.28)' : 'rgba(104, 142, 88, 0.18)';
    col.ctx.lineWidth = 1.3;
    col.ctx.beginPath();
    col.ctx.moveTo(x, y);
    col.ctx.lineTo(x + lean, y - len);
    col.ctx.stroke();

    bmp.ctx.strokeStyle =
      b % 2 === 0 ? 'rgba(176, 176, 176, 0.18)' : 'rgba(102, 102, 102, 0.16)';
    bmp.ctx.lineWidth = 1.2;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x, y);
    bmp.ctx.lineTo(x + lean, y - len);
    bmp.ctx.stroke();
  }

  // Cheerful storybook micro wildflower dots (buttercup gold, daisy ivory, rose blush, periwinkle)
  const flowerCols = [
    'rgba(255, 232, 138, 0.78)',
    'rgba(255, 252, 240, 0.74)',
    'rgba(242, 170, 152, 0.62)',
    'rgba(182, 202, 246, 0.58)',
  ];
  for (let f = 0; f < 130; f++) {
    col.ctx.fillStyle = flowerCols[f % flowerCols.length];
    col.ctx.beginPath();
    col.ctx.arc(rng() * size, rng() * size, 1.8 + rng() * 1.6, 0, Math.PI * 2);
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
  attribute float aIsRibbon;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vIsRibbon;
  void main() {
    vUv = uv;
    vIsRibbon = aIsRibbon;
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
  varying float vIsRibbon;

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
    // Calm Dorfromantik watercolor slate-cerulean calibration (kills neon-cyan plastic tape saturation!)
    vec3 deepWc = pow(max(uDeepColor, vec3(0.0001)), vec3(0.58)) * 0.78;
    vec3 shallowWc = pow(max(uShallowColor, vec3(0.0001)), vec3(0.58)) * 0.80;
    vec3 foamWc = pow(max(uFoamColor, vec3(0.0001)), vec3(0.55)) * 0.90;

    vec3 col = mix(deepWc, shallowWc, 0.45);
    float sparkle = 0.0;
    float foam = 0.0;
    float alpha = uOpacity;

    if (uMode == 0) {
      // RIVER / BROOK: soft recessed watercolor slate-cerulean stream with feathered mossy banks!
      if (vIsRibbon > 0.5) {
        float edgeDist = min(vUv.y, 1.0 - vUv.y) * 2.0;
        float endDist = min(vUv.x, 1.0 - vUv.x);
        float edgeFeather = smoothstep(0.0, 0.22, edgeDist) * smoothstep(0.0, 0.07, endDist);
        float flow1 = fbmWater(vec2(vUv.x * 6.2 - uTime * 1.15, vUv.y * 3.6 + sin(vUv.x * 5.0 - uTime * 0.85) * 0.18));
        float flow2 = fbmWater(vec2(vUv.x * 11.5 - uTime * 1.65, vUv.y * 6.5 - uTime * 0.2));
        float caustics = smoothstep(0.62, 0.88, flow1 * 0.65 + flow2 * 0.45);
        col = mix(deepWc, shallowWc, clamp(0.18 + edgeDist * 0.46 + flow1 * 0.34, 0.0, 1.0));
        // Subtle wet-bank shadow darkening so stream sits recessed inside its earthen bed
        col = mix(deepWc * 0.66, col, smoothstep(0.0, 0.34, edgeDist));
        // Delicate subtle watercolor foam curls (no thick white plastic stripes!)
        float bankWisp = smoothstep(0.24, 0.08, edgeDist) * smoothstep(0.02, 0.14, edgeDist) * (0.16 + 0.16 * flow2);
        float midCurl = smoothstep(0.75, 0.93, flow2) * 0.22 * edgeFeather;
        foam = bankWisp + midCurl;
        sparkle = caustics * 0.18 * edgeFeather;
        alpha *= edgeFeather;
      } else {
        // Planar ShapeGeometry rivers (e.g. Riverrun Y-fork): seamless world-space watercolor current
        float flow1 = fbmWater(vWorldPos.xz * 2.4 + vec2(-uTime * 0.32, uTime * 0.48));
        float flow2 = fbmWater(vWorldPos.xz * 4.8 + vec2(uTime * 0.24, uTime * 0.72));
        float caustics = smoothstep(0.62, 0.88, flow1 * 0.6 + flow2 * 0.45);
        col = mix(deepWc, shallowWc, clamp(0.26 + flow1 * 0.48, 0.0, 1.0));
        foam = smoothstep(0.74, 0.93, flow2) * 0.22;
        sparkle = caustics * 0.18;
      }
    } else if (uMode == 1) {
      // WATERFALL: foaming cream-white cascade scrolling downward along vUv.y
      float w1 = fbmWater(vec2(vUv.x * 5.5, vUv.y * 6.5 + uTime * 2.9));
      float w2 = fbmWater(vec2(vUv.x * 11.0 + 2.1, vUv.y * 12.0 + uTime * 4.1));
      float streak = smoothstep(0.40, 0.80, w1 * 0.58 + w2 * 0.52);
      float baseSplash = smoothstep(0.28, 0.0, vUv.y) * 0.88;
      col = mix(deepWc, shallowWc, 0.58 + w1 * 0.32);
      foam = clamp(streak * 0.76 + baseSplash, 0.0, 1.0);
      sparkle = smoothstep(0.72, 0.95, w2) * 0.26;
    } else if (uMode == 2) {
      // POOL / LAKE: gentle concentric watercolor ripples + soft shoreline foam collar
      vec2 centered = (vUv - 0.5) * 2.0;
      float dist = length(centered);
      float ring = sin(dist * 14.0 - uTime * 2.0) * 0.5 + 0.5;
      float n1 = fbmWater(vWorldPos.xz * 2.2 + vec2(uTime * 0.22, -uTime * 0.18));
      float n2 = fbmWater(vWorldPos.xz * 4.2 - vec2(uTime * 0.26, uTime * 0.16));
      col = mix(deepWc, shallowWc, clamp(0.28 + n1 * 0.44 + ring * 0.10 * max(0.0, 1.0 - dist), 0.0, 1.0));
      foam = smoothstep(0.76, 0.98, dist) * (0.24 + 0.22 * n2) * step(dist, 1.05);
      sparkle = smoothstep(0.66, 0.92, n1 * 0.55 + n2 * 0.55) * 0.20;
    } else {
      // COVE / COASTAL BAY: calm watercolor slate-turquoise swells + delicate cream lapping surf
      float waveA = fbmWater(vWorldPos.xz * 2.2 + vec2(-uTime * 0.38, uTime * 0.22));
      float waveB = fbmWater(vWorldPos.xz * 4.4 + vec2(uTime * 0.28, uTime * 0.32));
      float swell = sin(vWorldPos.x * 6.8 + vWorldPos.z * 3.2 - uTime * 1.8) * 0.5 + 0.5;
      col = mix(deepWc, shallowWc, clamp(0.30 + waveA * 0.44 + swell * 0.16, 0.0, 1.0));
      foam = smoothstep(0.68, 0.92, waveB * 0.68 + swell * 0.34) * 0.34;
      sparkle = smoothstep(0.68, 0.93, waveA * 0.5 + waveB * 0.55) * 0.20;
    }

    vec3 finalColor = mix(col, foamWc, clamp(foam, 0.0, 0.84));
    finalColor += vec3(0.86, 0.92, 0.95) * sparkle * mix(0.28, 0.20, uNight);
    // Subtle cold-pressed watercolor paper grain unifying streams with terrain & Narrow Sea
    float paperGrain = (vnoise(vWorldPos.xz * 7.5) - 0.5) * 0.055;
    finalColor *= (1.0 + paperGrain) * mix(1.0, 0.80, uNight);

    if (alpha < 0.015) discard;
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

/**
 * Returns a cached GPU-animated flowing water ShaderMaterial (`river`, `waterfall`, `pool`, or `cove`).
 * Tuned to calm Dorfromantik watercolor slate-cerulean & soft edge blending (no neon plastic tape!).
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
      deep: 0x326880,
      shallow: 0x4f8ea6,
      foam: 0xebe6d6,
      opacity: 0.9,
    },
    waterfall: {
      deep: 0x4d8ea8,
      shallow: 0xa4d6e8,
      foam: 0xf7f4eb,
      opacity: 0.9,
    },
    pool: {
      deep: 0x2a5a70,
      shallow: 0x4b879e,
      foam: 0xe6efe8,
      opacity: 0.92,
    },
    cove: {
      deep: 0x326880,
      shallow: 0x5292aa,
      foam: 0xefeadd,
      opacity: 0.92,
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
  const isRibbon = new Float32Array((segments + 1) * 2).fill(1.0);
  geo.setAttribute('aIsRibbon', new THREE.BufferAttribute(isRibbon, 1));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.animated = true;
  return mesh;
}

// ============================================================================
// 4C. Custom Painterly *Tiny Glade* / Studio Ghibli Gouache Shader (`applyPainterlyStyle`)
// ============================================================================

export type PainterlyPreset = 'foliage' | 'stone' | 'wood' | 'terrain';

const sharedPainterlyNightUniform = { value: 0 };

interface PainterlyPresetConfig {
  rimStrength: number;
  grainAmp: number;
  shadowLift: number;
  groundAO: number;
  vibrance: number;
  sunWarmth: number;
  inkStrength: number;
  silStrength: number;
  crownWarmth: number;
  coolTintRgb: readonly [number, number, number];
  warmTintRgb: readonly [number, number, number];
  shadowFillRgb: readonly [number, number, number];
}

const PAINTERLY_PRESET_CONFIG: Record<PainterlyPreset, PainterlyPresetConfig> = {
  foliage: {
    rimStrength: 0.24,
    grainAmp: 0.092,
    shadowLift: 1.05,
    groundAO: 0.2,
    vibrance: 0.22,
    sunWarmth: 1.0,
    inkStrength: 0.74,
    silStrength: 0.76,
    crownWarmth: 0.075,
    // Dorfromantik split: rich cool pine-teal (#294E52) shadows vs sunlit golden-chartreuse (#E8F2A0) crowns!
    coolTintRgb: [0.5, 0.79, 0.88],
    warmTintRgb: [1.24, 1.22, 0.84],
    shadowFillRgb: [0.016, 0.056, 0.064],
  },
  stone: {
    rimStrength: 0.14,
    grainAmp: 0.114,
    shadowLift: 0.9,
    groundAO: 0.24,
    vibrance: 0.08,
    sunWarmth: 0.96,
    inkStrength: 0.84,
    silStrength: 0.72,
    crownWarmth: 0.0,
    coolTintRgb: [0.64, 0.75, 1.15],
    warmTintRgb: [1.17, 1.09, 0.9],
    shadowFillRgb: [0.026, 0.04, 0.068],
  },
  wood: {
    rimStrength: 0.14,
    grainAmp: 0.108,
    shadowLift: 0.86,
    groundAO: 0.23,
    vibrance: 0.09,
    sunWarmth: 0.98,
    inkStrength: 0.82,
    silStrength: 0.74,
    crownWarmth: 0.0,
    coolTintRgb: [0.64, 0.75, 1.15],
    warmTintRgb: [1.17, 1.09, 0.9],
    shadowFillRgb: [0.026, 0.04, 0.068],
  },
  terrain: {
    rimStrength: 0.055,
    grainAmp: 0.086,
    shadowLift: 0.86,
    groundAO: 0.0,
    vibrance: 0.15,
    sunWarmth: 0.92,
    inkStrength: 0.44,
    silStrength: 0.0,
    crownWarmth: 0.0,
    coolTintRgb: [0.64, 0.77, 1.12],
    warmTintRgb: [1.18, 1.12, 0.88],
    shadowFillRgb: [0.024, 0.044, 0.068],
  },
};

interface TerrainBiomeContourData {
  hexCenter: THREE.Vector2;
  hexApothem: number;
  hexRadius: number;
  selfBiomeCol: THREE.Color;
  neighborCols: THREE.Color[];
  neighborMask: number[];
  coastSlopeBlend?: number;
}

export interface GlobalHexFieldTile {
  x: number;
  z: number;
  terrain: TerrainType;
  sceneId: SceneId;
  radius?: number;
}

const MAX_GLOBAL_HEXES = 37;
const sharedGlobalHexPosUniform = {
  value: Array.from({ length: MAX_GLOBAL_HEXES }, () => new THREE.Vector4(0, 0, 0, 2.2)),
};
const sharedGlobalHexColUniform = {
  value: Array.from({ length: MAX_GLOBAL_HEXES }, () => new THREE.Vector4(0.5, 0.55, 0.3, 0)),
};
const sharedGlobalHexCoreColUniform = {
  value: Array.from({ length: MAX_GLOBAL_HEXES }, () => new THREE.Vector4(0.5, 0.55, 0.3, 0.45)),
};
const sharedGlobalHexCountUniform = { value: 0 };

function getBiomeShaderCode(terrain: TerrainType, sceneId: SceneId): number {
  if (
    sceneId === 'lands_of_always_winter' ||
    sceneId === 'haunted_forest' ||
    sceneId === 'the_wall_castle_black'
  ) {
    return 6.0; // Glacial snow & northern frost
  }
  if (sceneId === 'red_waste_vaes_tolorro') {
    return 7.0; // Arid sunlit sand-ochre desert
  }
  if (sceneId === 'kingswood_hunt') {
    return 1.0; // Golden-russet autumn woodland
  }
  switch (terrain) {
    case 'forest':
      return 0.0;
    case 'pasture':
      return 2.0;
    case 'fields':
      return 3.0;
    case 'hills':
      return 4.0;
    case 'mountains':
      return 5.0;
    case 'desert':
      return 6.0;
  }
}

/**
 * Returns the Concept-Sheet-08 UNIFIED Continental Meadow-Earth Ground Color (`#420`):
 * ~85% of the entire Westeros landmass shares ONE cohesive sunlit olive-sage / warm meadow-gold
 * ground fabric (`#8FA65E` <-> `#A3B86A` <-> `#B5B96F` <-> `#B8AC79` <-> `#9EA97E`), completely
 * eliminating the "19 separate colored sticker blobs" look while keeping every resource type
 * unmistakable via 3D landmarks, biome micro-detail, and localized core earth washes!
 */
export function getHarmonizedContinentGroundColor(
  sceneId: SceneId,
  target = new THREE.Color()
): THREE.Color {
  // Winter / Glacial / Alpine Snow-Capped: cool pale-sage alpine frost meadow (NO stark baby-blue/white sticker!)
  if (
    sceneId === 'lands_of_always_winter' ||
    sceneId === 'haunted_forest' ||
    sceneId === 'the_wall_castle_black'
  ) {
    return target.setHex(0xb4c2ab);
  }
  if (sceneId === 'eyrie_giants_lance') {
    return target.setHex(0xa7b49a);
  }
  // Arid Dorne / Red Waste: warm sunlit golden-ochre steppe meadow harmonizing seamlessly with fields & hills
  if (sceneId === 'dorne_princes_pass' || sceneId === 'red_waste_vaes_tolorro') {
    return target.setHex(0xc2b57e);
  }
  // Forest (`lumber`): rich mossy sunlit olive-sage
  if (sceneId === 'kingswood_hunt') {
    return target.setHex(0x9eab62);
  }
  if (
    sceneId === 'wolfswood_godswood' ||
    sceneId === 'deepwood_motte' ||
    sceneId === 'rainwood_stormlands' ||
    sceneId === 'whispering_wood' ||
    sceneId === 'isle_of_faces'
  ) {
    return target.setHex(0x8fa65e);
  }
  // Pasture (`wool`): sunlit clover olive-meadow (flows invisibly into Forest!)
  if (sceneId === 'dothraki_sea' || sceneId === 'lhazar_lamb_valleys') {
    return target.setHex(0xb4b66f);
  }
  if (
    sceneId === 'highgarden_meadows' ||
    sceneId === 'vale_alyssas_tears' ||
    sceneId === 'tarth_sapphire_downs' ||
    sceneId === 'bear_island_moors' ||
    sceneId === 'horn_hill_downs'
  ) {
    return target.setHex(0xa3b86a);
  }
  // Fields (`grain`): warm sunlit olive-gold meadow (NOT canary yellow — 3D golden wheat patches give instant grain readability!)
  if (sceneId === 'riverrun_watermills') {
    return target.setHex(0x9cb365);
  }
  if (
    sceneId === 'reach_goldengrove' ||
    sceneId === 'arbor_terraces' ||
    sceneId === 'blackwater_granaries' ||
    sceneId === 'tumbleton_market' ||
    sceneId === 'castle_darry_plowlands' ||
    sceneId === 'pentos_velvet_estates'
  ) {
    return target.setHex(0xb5b96f);
  }
  // Hills (`brick`): warm sunlit sage-ochre meadow (NOT pumpkin-orange — localized terracotta earth lives tightly under kilns/ruins!)
  if (
    sceneId === 'lannisport_kilns' ||
    sceneId === 'harrenhal_godseye' ||
    sceneId === 'sunspear_water_gardens' ||
    sceneId === 'astapor_red_pyramids' ||
    sceneId === 'meereen_great_pyramid' ||
    sceneId === 'red_keep_crimson_cliffs'
  ) {
    return target.setHex(0xb8ac79);
  }
  // Mountains (`ore`): alpine olive-slate foothills (NOT a grey/white sticker — craggy peaks rise out of alpine grass!)
  return target.setHex(0x9ea97e);
}

/**
 * Returns the localized core earth wash color & radius fraction (`coreR / hexRadius`) appearing
 * strictly beneath each diorama's real 3D landmark (`r < 0.44..0.54 R`) before feathering seamlessly
 * into the unified Concept-Sheet-08 continental meadow-earth fabric!
 */
export function getCoreLandmarkGroundColor(
  sceneId: SceneId,
  target = new THREE.Color()
): { color: THREE.Color; radiusFrac: number } {
  if (
    sceneId === 'lands_of_always_winter' ||
    sceneId === 'haunted_forest' ||
    sceneId === 'the_wall_castle_black'
  ) {
    return { color: target.setHex(0xd6e4eb), radiusFrac: 0.54 };
  }
  if (sceneId === 'eyrie_giants_lance') {
    return { color: target.setHex(0xc8d4d4), radiusFrac: 0.48 };
  }
  if (
    sceneId === 'lannisport_kilns' ||
    sceneId === 'harrenhal_godseye' ||
    sceneId === 'astapor_red_pyramids' ||
    sceneId === 'meereen_great_pyramid' ||
    sceneId === 'red_keep_crimson_cliffs'
  ) {
    return { color: target.setHex(0xc48e63), radiusFrac: 0.47 };
  }
  if (
    sceneId === 'dorne_princes_pass' ||
    sceneId === 'red_waste_vaes_tolorro' ||
    sceneId === 'sunspear_water_gardens'
  ) {
    return { color: target.setHex(0xcfa370), radiusFrac: 0.50 };
  }
  if (sceneId === 'dragonstone_obsidian' || sceneId === 'old_valyria_volcanoes') {
    return { color: target.setHex(0x767c80), radiusFrac: 0.45 };
  }
  if (
    sceneId === 'casterly_rock_mines' ||
    sceneId === 'golden_tooth_mines' ||
    sceneId === 'great_wyk_iron_crags'
  ) {
    return { color: target.setHex(0xa8a488), radiusFrac: 0.45 };
  }
  if (sceneId === 'kingswood_hunt') {
    return { color: target.setHex(0xaa9e5b), radiusFrac: 0.48 };
  }
  if (
    sceneId === 'wolfswood_godswood' ||
    sceneId === 'deepwood_motte' ||
    sceneId === 'rainwood_stormlands' ||
    sceneId === 'whispering_wood' ||
    sceneId === 'isle_of_faces'
  ) {
    return { color: target.setHex(0x76904f), radiusFrac: 0.50 };
  }
  if (
    sceneId === 'reach_goldengrove' ||
    sceneId === 'arbor_terraces' ||
    sceneId === 'blackwater_granaries' ||
    sceneId === 'tumbleton_market' ||
    sceneId === 'castle_darry_plowlands' ||
    sceneId === 'pentos_velvet_estates'
  ) {
    return { color: target.setHex(0xc3ba70), radiusFrac: 0.46 };
  }
  if (sceneId === 'dothraki_sea' || sceneId === 'lhazar_lamb_valleys') {
    return { color: target.setHex(0xc0b570), radiusFrac: 0.46 };
  }
  return { color: target.setHex(0xa7bb6c), radiusFrac: 0.45 };
}

/**
 * Updates the shared global 37-hex World-Space Domain-Warped Voronoi Biome Field uniforms
 * evaluated identically on BOTH sides of every shared interior hex seam (eliminating 100%
 * of visible 60° straight hexagon boundaries without recompiling any shader program!).
 */
export function setTerrainGlobalHexField(
  tiles: HexTile[] | Record<string, HexTile> | ReadonlyArray<GlobalHexFieldTile>,
  topology?: BoardTopology
): void {
  const posArr = sharedGlobalHexPosUniform.value;
  const colArr = sharedGlobalHexColUniform.value;
  const coreArr = sharedGlobalHexCoreColUniform.value;
  const tmpCol = new THREE.Color();
  const tmpCore = new THREE.Color();
  let count = 0;

  if (topology) {
    const tileMap = new Map<string, HexTile>();
    const list = Array.isArray(tiles)
      ? (tiles as HexTile[])
      : Object.values(tiles as Record<string, HexTile>);
    for (const t of list) {
      if (t && 'id' in t) tileMap.set(t.id, t);
    }
    const R = topology.hexRadius || 2.2;
    for (const hNode of topology.hexes) {
      if (count >= MAX_GLOBAL_HEXES) break;
      const tile = tileMap.get(hNode.id);
      if (!tile) continue;
      const bCode = getBiomeShaderCode(tile.terrain, tile.sceneId);
      getHarmonizedContinentGroundColor(tile.sceneId, tmpCol);
      const coreInfo = getCoreLandmarkGroundColor(tile.sceneId, tmpCore);
      posArr[count].set(hNode.center.x, hNode.center.z, bCode, R);
      colArr[count].set(tmpCol.r, tmpCol.g, tmpCol.b, 1.0);
      coreArr[count].set(coreInfo.color.r, coreInfo.color.g, coreInfo.color.b, coreInfo.radiusFrac);
      count++;
    }
  } else if (Array.isArray(tiles)) {
    for (const entry of tiles as unknown as ReadonlyArray<GlobalHexFieldTile>) {
      if (count >= MAX_GLOBAL_HEXES) break;
      if (typeof entry.x !== 'number' || typeof entry.z !== 'number') continue;
      const bCode = getBiomeShaderCode(entry.terrain, entry.sceneId);
      getHarmonizedContinentGroundColor(entry.sceneId, tmpCol);
      const coreInfo = getCoreLandmarkGroundColor(entry.sceneId, tmpCore);
      posArr[count].set(entry.x, entry.z, bCode, entry.radius ?? 2.2);
      colArr[count].set(tmpCol.r, tmpCol.g, tmpCol.b, 1.0);
      coreArr[count].set(coreInfo.color.r, coreInfo.color.g, coreInfo.color.b, coreInfo.radiusFrac);
      count++;
    }
  }

  for (let i = count; i < MAX_GLOBAL_HEXES; i++) {
    posArr[i].set(0, 0, 0, 2.2);
    colArr[i].set(0, 0, 0, 0);
    coreArr[i].set(0, 0, 0, 0.45);
  }
  sharedGlobalHexCountUniform.value = count;
}

/**
 * Injects our unmistakable Hand-Inked Watercolor / Gouache Maquette shader (matching Concept Sheets 01–06)
 * onto any MeshStandardMaterial / MeshPhysicalMaterial via `onBeforeCompile` with deterministic
 * `customProgramCacheKey` (strictly 4 compiled WebGL shader programs shared across all 37 hexes!):
 *
 * 1. Real-time Warm-Sepia Pen-and-Ink Crease & Ridge Linework (`fwidth(nV)`) + Organic Silhouette Contour (`1 - |N·V|`)
 *    with distance-adaptive ink weight (0 silhouette darkening on `terrain`!)
 * 2. Luminous Sunlit Watercolor / 3-Band Velvety Gouache Wash (honey-cream `#FFF2D0` sun -> airy slate-periwinkle `#3D4E70` shadows)
 * 3. Analytical Cold-Pressed Watercolor Paper Tooth & Gouache Brush-Grain (`±9–11%`, zero extra texture fetches!)
 * 4. Warm-Sepia Grounding Base Contact-AO Footing (`smoothstep(0.0, 0.15, vPaintWorldPos.y)`)
 * 5. Delicate Backlit Velvet Rim & AgX-tuned Storybook Vibrance
 * 6. On `'terrain'`: Crisp Per-Pixel *Dorfromantik* Scalloped Organic Biome Contours (ZERO muddy Gaussian vertex blur!)
 */
export function applyPainterlyStyle<T extends THREE.Material>(
  mat: T,
  preset: PainterlyPreset
): T {
  if (mat.userData?.painterlyPreset) return mat;
  const cfg = PAINTERLY_PRESET_CONFIG[preset];
  mat.userData = { ...mat.userData, painterlyPreset: preset };
  mat.customProgramCacheKey = () => `wc_gouache_v1_${preset}`;

  const prevOnBeforeCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }
    shader.uniforms.uPaintNight = sharedPainterlyNightUniform;
    if (preset === 'terrain') {
      const tc = mat.userData?.terrainContour as TerrainBiomeContourData | undefined;
      shader.uniforms.uHexCenter = {
        value: tc ? tc.hexCenter : new THREE.Vector2(0, 0),
      };
      shader.uniforms.uHexApothem = {
        value: tc ? tc.hexApothem : 2.2 * Math.sqrt(3) * 0.5,
      };
      shader.uniforms.uHexRadius = {
        value: tc ? tc.hexRadius : 2.2,
      };
      shader.uniforms.uSelfBiomeCol = {
        value: tc ? tc.selfBiomeCol : new THREE.Color(0x88aa66),
      };
      // 0.0 = local diorama terrain prop (Godsway road, sandy beach, mounds -> preserve local material color!),
      // 1.0 = HexTerrain_* full Global Voronoi continent ground + core landmark wash,
      // 2.0 = OrganicIslandCoast & HarborLandwardTerrace slope-blended Voronoi turf crest!
      shader.uniforms.uCoastSlopeBlend = {
        value: tc ? (tc.coastSlopeBlend ?? 1.0) : 0.0,
      };
      shader.uniforms.uAllHexPos = sharedGlobalHexPosUniform;
      shader.uniforms.uAllHexCol = sharedGlobalHexColUniform;
      shader.uniforms.uAllHexCoreCol = sharedGlobalHexCoreColUniform;
      shader.uniforms.uHexCount = sharedGlobalHexCountUniform;
    }

    // 1. Vertex shader: pass world position, world normal & view-space normal (`transformedNormal`) cleanly
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        /* glsl */ `
        varying vec3 vPaintWorldPos;
        varying vec3 vPaintWorldNormal;
        varying vec3 vWcViewNormal;
        void main() {
        `
      )
      .replace(
        '#include <defaultnormal_vertex>',
        /* glsl */ `
        #include <defaultnormal_vertex>
        vWcViewNormal = normalize( transformedNormal );
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        #include <project_vertex>
        vec4 wcPaintWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wcPaintWp = instanceMatrix * wcPaintWp;
        #endif
        wcPaintWp = modelMatrix * wcPaintWp;
        vPaintWorldPos = wcPaintWp.xyz;
        vPaintWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
        `
      );

    // 2. Fragment shader: hand-inked sepia linework + airy 3-band watercolor/gouache wash + cold-pressed paper tooth
    const rimStr = cfg.rimStrength.toFixed(4);
    const grainStr = cfg.grainAmp.toFixed(4);
    const liftStr = cfg.shadowLift.toFixed(4);
    const aoStr = cfg.groundAO.toFixed(4);
    const vibStr = cfg.vibrance.toFixed(4);
    const warmStr = cfg.sunWarmth.toFixed(4);
    const inkStr = cfg.inkStrength.toFixed(4);
    const silStr = cfg.silStrength.toFixed(4);
    const crownStr = cfg.crownWarmth.toFixed(4);
    const coolTint = cfg.coolTintRgb.map((v) => v.toFixed(3)).join(', ');
    const warmTint = cfg.warmTintRgb.map((v) => v.toFixed(3)).join(', ');
    const shadowFill = cfg.shadowFillRgb.map((v) => v.toFixed(4)).join(', ');

    const terrainContourUniformsDecl =
      preset === 'terrain'
        ? /* glsl */ `
        uniform vec2 uHexCenter;
        uniform float uHexApothem;
        uniform float uHexRadius;
        uniform vec3 uSelfBiomeCol;
        uniform float uCoastSlopeBlend;
        uniform vec4 uAllHexPos[37];
        uniform vec4 uAllHexCol[37];
        uniform vec4 uAllHexCoreCol[37];
        uniform int uHexCount;
        `
        : '';

    const terrainContourBlock =
      preset === 'terrain'
        ? /* glsl */ `
          // 0. TRUE GLOBAL WORLD-SPACE DOMAIN-WARPED VORONOI BIOME FIELD (#390 — 0% visible 60° hex borders!)
          float wcInteriorInkFade = 1.0;
          {
            // Compute local hex distance ONLY to fade terrain pen-and-ink cleanly to 0 near shared interior seams
            if ( uCoastSlopeBlend > 1.5 ) {
              // Mode 2 (OrganicIslandCoast & HarborLandwardTerrace): 0 ink on flat turf seams, crisp Concept-08 ink on steep cliffs!
              wcInteriorInkFade = smoothstep( 0.84, 0.48, vPaintWorldNormal.y ) * 0.72;
            } else if ( uCoastSlopeBlend > 0.5 ) {
              // Mode 1 (HexTerrain_*): fade terrain crease ink cleanly to 0 near shared 60° interior seams!
              vec2 wcLp = vPaintWorldPos.xz - uHexCenter;
              float wcHexD = 0.0;
              for ( int e = 0; e < 6; e++ ) {
                float aMid = 1.04719755 + float( e ) * 1.04719755;
                float dE = dot( wcLp, vec2( cos( aMid ), sin( aMid ) ) ) / max( uHexApothem, 0.1 );
                wcHexD = max( wcHexD, dE );
              }
              wcInteriorInkFade = smoothstep( 0.86, 0.66, wcHexD );
            } else {
              // Mode 0 (local scene terrain props like Godsway road / beach / steppe swells): preserve native material color!
              wcInteriorInkFade = 0.45;
            }

            if ( uHexCount > 0 && uCoastSlopeBlend > 0.5 ) {
              vec2 wp2 = vPaintWorldPos.xz;
              // Sweeping 3-octave world-space FBM domain warp (±32–42% of hex radius -> ZERO 60° lines!)
              vec2 warp1 = vec2(
                wcPaintNoise( vec3( wp2 * 0.38, 11.3 ) ) - 0.5,
                wcPaintNoise( vec3( wp2 * 0.38, 37.9 ) ) - 0.5
              );
              vec2 warp2 = vec2(
                wcPaintNoise( vec3( wp2 * 1.08, 73.1 ) ) - 0.5,
                wcPaintNoise( vec3( wp2 * 1.08, 97.7 ) ) - 0.5
              );
              vec2 warp3 = vec2(
                wcPaintNoise( vec3( wp2 * 3.15, 141.7 ) ) - 0.5,
                wcPaintNoise( vec3( wp2 * 3.15, 193.3 ) ) - 0.5
              );
              vec2 pWarp = wp2 + warp1 * 1.48 + warp2 * 0.48 + warp3 * 0.16;

              // Pass 1: find true global minimum warped distance (protecting inner landmark sanctuary < 0.44 R!)
              float dMin = 1e9;
              for ( int i = 0; i < 37; i++ ) {
                if ( i >= uHexCount ) break;
                vec4 hp = uAllHexPos[i];
                float rTrue = length( wp2 - hp.xy );
                float rWarp = length( pWarp - hp.xy );
                float corePull = smoothstep( hp.w * 0.56, hp.w * 0.24, rTrue );
                float d = mix( rWarp, rTrue, corePull * 0.88 );
                dMin = min( dMin, d );
              }

              // Pass 2: C∞ smooth watercolor softmax across nearby warped Voronoi cells + localized core landmark earth wash (#420!)
              vec3 wcVorCol = vec3( 0.0 );
              float wcVorW = 0.0;
              float wForest = 0.0;
              float wPasture = 0.0;
              float wField = 0.0;
              float wHill = 0.0;
              float wMtn = 0.0;
              float wSnow = 0.0;
              vec2 pCoreWarp = wp2 + warp2 * 0.28 + warp3 * 0.12;
              for ( int i = 0; i < 37; i++ ) {
                if ( i >= uHexCount ) break;
                vec4 hp = uAllHexPos[i];
                float rTrue = length( wp2 - hp.xy );
                float rWarp = length( pWarp - hp.xy );
                float corePull = smoothstep( hp.w * 0.54, hp.w * 0.22, rTrue );
                float d = mix( rWarp, rTrue, corePull * 0.85 );
                float dd = d - dMin;
                if ( dd > 0.85 ) continue;
                // Gentle broad continental watercolor blend (sigma = 0.22 -> ONE unified living world, 0 sticker blobs!)
                float w = exp( -dd / 0.22 );
                // Localized core earth accent (warm clay under kilns, snow under White Walker altar, moss under trees) ONLY near landmark!
                vec4 hc = uAllHexCoreCol[i];
                float rCore = length( pCoreWarp - hp.xy );
                float coreRad = hp.w * hc.w;
                float coreMix = smoothstep( coreRad * 1.18, coreRad * 0.36, rCore );
                vec3 cellCol = mix( uAllHexCol[i].rgb, hc.rgb, coreMix );
                wcVorCol += cellCol * w;
                wcVorW += w;
                float bCode = hp.z;
                if ( bCode < 1.5 ) wForest += w;
                else if ( bCode < 2.5 ) wPasture += w;
                else if ( bCode < 3.5 ) wField += w;
                else if ( bCode < 4.5 ) wHill += w;
                else if ( bCode < 5.5 ) wMtn += w;
                else if ( bCode < 6.5 ) wSnow += w;
              }
              float invW = 1.0 / max( wcVorW, 0.0001 );
              vec3 globalBiomeCol = wcVorCol * invW;
              // Gentle organic continental sunlight-cloud undulation uniting the entire island fabric (Concept Sheet 08!)
              float continentWash = wcPaintNoise( vec3( wp2 * 0.19, 61.3 ) );
              globalBiomeCol *= mix( vec3( 0.94, 0.96, 0.93 ), vec3( 1.06, 1.04, 0.95 ), continentWash );
              wForest *= invW; wPasture *= invW; wField *= invW;
              wHill *= invW; wMtn *= invW; wSnow *= invW;

              // 100% Continuous World-Space Procedural Biome Micro-Detail (ZERO clipped UV stripes!)
              float mMed = wcPaintNoise( vec3( wp2 * 2.9, 13.7 ) );
              float mFine = wcPaintNoise( vec3( wp2 * 7.4, 4.1 ) );
              float mSpec = wcPaintNoise( vec3( wp2 * 14.8, 29.3 ) );

              vec3 forestDetail = mix( vec3( 0.90, 0.94, 0.88 ), vec3( 1.08, 1.07, 0.92 ), mMed )
                                * ( 0.96 + 0.08 * smoothstep( 0.62, 0.86, mFine ) );
              vec3 pastureDetail = mix( vec3( 0.94, 0.97, 0.90 ), vec3( 1.07, 1.08, 0.94 ), mMed )
                                 + vec3( 0.085, 0.075, 0.030 ) * smoothstep( 0.85, 0.96, mSpec );
              vec3 fieldDetail = mix( vec3( 0.93, 0.90, 0.82 ), vec3( 1.09, 1.05, 0.89 ), mMed * 0.6 + mFine * 0.4 );
              vec3 hillDetail = mix( vec3( 0.90, 0.86, 0.82 ), vec3( 1.08, 1.03, 0.95 ), mFine );
              vec3 mtnDetail = mix( vec3( 0.88, 0.90, 0.92 ), vec3( 1.08, 1.08, 1.05 ), mFine * 0.7 + mSpec * 0.3 );
              vec3 snowDetail = mix( vec3( 0.94, 0.96, 1.00 ), vec3( 1.05, 1.06, 1.08 ), mMed )
                              + vec3( 0.045, 0.065, 0.085 ) * smoothstep( 0.83, 0.96, mSpec );
              float wRest = max( 0.0, 1.0 - ( wForest + wPasture + wField + wHill + wMtn + wSnow ) );

              vec3 microMul = vec3( 1.0 ) * wRest
                            + forestDetail * wForest + pastureDetail * wPasture + fieldDetail * wField
                            + hillDetail * wHill + mtnDetail * wMtn + snowDetail * wSnow;
              globalBiomeCol *= microMul;

              if ( uCoastSlopeBlend > 1.5 ) {
                // Mode 2 — Slope-Blended Global Voronoi Turf Crest (#404/#420):
                // Flat/gentle upper turf (normal.y >= 0.76, y >= 0.028) -> 100% EXACT Global Voronoi Continental Turf
                // Steep coastal sea-cliffs (normal.y < 0.74) & sandy cove bays (y < 0.025) -> warm stratified sandstone cliff / golden sand!
                float coastLipNoise = ( wcPaintNoise( vec3( wp2 * 2.1, 5.5 ) ) - 0.5 ) * 0.016;
                float turfFactor = smoothstep( 0.55, 0.80, vPaintWorldNormal.y )
                                 * smoothstep( 0.010, 0.030, vPaintWorldPos.y + coastLipNoise );
                #ifdef USE_COLOR
                  vec3 baseSrc = max( vColor.rgb, vec3( 0.025 ) );
                #else
                  vec3 baseSrc = max( uSelfBiomeCol, vec3( 0.025 ) );
                #endif
                vec3 voronoiLit = gl_FragColor.rgb * clamp( globalBiomeCol / baseSrc, vec3( 0.12 ), vec3( 12.0 ) );
                // Subtle organic horizontal sedimentary cliff-strata grain strictly on exposed cliff rock / beach slopes!
                float cliffStrata = 0.92 + 0.16 * wcPaintNoise( vec3( wp2 * 2.6, vPaintWorldPos.y * 18.0 ) );
                vec3 cliffLit = gl_FragColor.rgb * mix( cliffStrata, 1.0, turfFactor );
                gl_FragColor.rgb = mix( cliffLit, voronoiLit, turfFactor );
              } else {
                // Mode 1 — Exact bit-for-bit replacement of self hex color with global Voronoi color while preserving 100% of PBR lighting & real-time shadows!
                vec3 ratio = clamp( globalBiomeCol / max( uSelfBiomeCol, vec3( 0.025 ) ), vec3( 0.12 ), vec3( 12.0 ) );
                gl_FragColor.rgb *= ratio;
              }
            }
          }
        `
        : 'float wcInteriorInkFade = 1.0;';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float uPaintNight;
        ${terrainContourUniformsDecl}
        varying vec3 vPaintWorldPos;
        varying vec3 vPaintWorldNormal;
        varying vec3 vWcViewNormal;

        float wcPaintHash( vec3 p ) {
          p = fract( p * 0.3183099 + 0.1 );
          p *= 17.0;
          return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
        }

        float wcPaintNoise( vec3 x ) {
          vec3 i = floor( x );
          vec3 f = fract( x );
          f = f * f * ( 3.0 - 2.0 * f );
          return mix(
            mix(
              mix( wcPaintHash( i + vec3( 0.0, 0.0, 0.0 ) ), wcPaintHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
              mix( wcPaintHash( i + vec3( 0.0, 1.0, 0.0 ) ), wcPaintHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ),
              f.y
            ),
            mix(
              mix( wcPaintHash( i + vec3( 0.0, 0.0, 1.0 ) ), wcPaintHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
              mix( wcPaintHash( i + vec3( 0.0, 1.0, 1.0 ) ), wcPaintHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ),
              f.y
            ),
            f.z
          );
        }

        void main() {
        `
      )
      .replace(
        '#include <tonemapping_fragment>',
        /* glsl */ `
        {
          ${terrainContourBlock}
          vec3 wcN = normalize( vPaintWorldNormal );
          vec3 wcV = normalize( cameraPosition - vPaintWorldPos );
          vec3 wcNV = normalize( vWcViewNormal );
          vec3 wcViewDir = normalize( vViewPosition );
          vec3 wcSun = normalize( mix( vec3( 0.56, 0.78, 0.42 ), vec3( -0.36, 0.74, 0.56 ), uPaintNight ) );
          float wcSunWrap = clamp( dot( wcN, wcSun ) * 0.5 + 0.5, 0.0, 1.0 );

          // 1. Soft 3-Band Velvety Gouache Tonal Quantization (~42% blend) + Dorfromantik Warm Crown / Cool Shadow Split
          float wcGouacheStep = smoothstep( 0.16, 0.30, wcSunWrap ) * 0.46 + smoothstep( 0.54, 0.70, wcSunWrap ) * 0.54;
          float wcBand = mix( smoothstep( 0.14, 0.86, wcSunWrap ), wcGouacheStep, 0.42 );

          vec3 wcCoolTint = mix( vec3( ${coolTint} ), vec3( 0.60, 0.72, 1.18 ), uPaintNight );
          vec3 wcWarmTint = mix( vec3( ${warmTint} ), vec3( 0.96, 1.06, 1.16 ), uPaintNight );
          vec3 wcTint = mix( wcCoolTint, wcWarmTint, wcBand );
          gl_FragColor.rgb *= mix( vec3( 1.0 ), wcTint, ${warmStr} );

          // Dorfromantik sunlit golden-chartreuse crown warmth (#E8F2A0) on sunlit foliage crowns (NaN-safe for Metal!)
          float wcDirectSun = clamp( dot( wcN, wcSun ), 0.0, 1.0 );
          gl_FragColor.rgb += vec3( 0.91, 0.95, 0.63 ) * pow( max( 0.0001, wcDirectSun ), 1.7 ) * ${crownStr} * ( 1.0 - uPaintNight );

          // Airy watercolor cool-teal / slate-periwinkle shadow bounce so shaded undersides stay luminous!
          vec3 wcShadowFill = mix( vec3( ${shadowFill} ), vec3( 0.012, 0.022, 0.048 ), uPaintNight );
          gl_FragColor.rgb += wcShadowFill * ( 1.0 - wcBand ) * ${liftStr};

          // 2. Cold-Pressed Watercolor Paper Tooth & Tri-Octave Gouache Wash Grain (visible at both overview & close-up!)
          float wcN0 = wcPaintNoise( vPaintWorldPos * 2.4 );
          float wcN1 = wcPaintNoise( vPaintWorldPos * 6.8 );
          float wcN2 = wcPaintNoise( vPaintWorldPos * 21.5 );
          float wcBrush = ( wcN0 * 0.34 + wcN1 * 0.40 + wcN2 * 0.26 ) - 0.5;
          gl_FragColor.rgb *= ( 1.0 + wcBrush * ( ${grainStr} * 2.0 ) );
          vec3 wcPigmentSplit = mix( vec3( 0.948, 0.985, 1.046 ), vec3( 1.048, 1.012, 0.944 ), clamp( wcBrush + 0.5, 0.0, 1.0 ) );
          gl_FragColor.rgb *= wcPigmentSplit;

          // 3. Delicate Backlit Velvet Rim (NaN-safe for Metal/WebGL2)
          float wcFres = pow( max( 0.0001, 1.0 - max( dot( wcN, wcV ), 0.0 ) ), 2.7 );
          vec3 wcRimCol = mix( vec3( 1.0, 0.94, 0.78 ), vec3( 0.68, 0.86, 1.0 ), uPaintNight );
          gl_FragColor.rgb += wcRimCol * wcFres * ( 0.25 + 0.75 * wcSunWrap ) * ${rimStr};

          // 4. Warm-Sepia Grounded Base Contact-AO Footing (kills CGI "plopped-on-slab" look!)
          float wcFootT = smoothstep( 0.01, 0.15, vPaintWorldPos.y );
          vec3 wcBaseTint = mix( vec3( 1.0 - ${aoStr}, 1.0 - ${aoStr} * 1.12, 1.0 - ${aoStr} * 1.24 ), vec3( 1.0 ), wcFootT );
          gl_FragColor.rgb *= wcBaseTint;

          // 5. Gentle Storybook Watercolor Vibrance Lift
          float wcLuma = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
          gl_FragColor.rgb = max( vec3( 0.0 ), mix( vec3( wcLuma ), gl_FragColor.rgb, 1.0 + ${vibStr} ) );

          // 6. Real-Time Warm-Sepia Pen-and-Ink Crease & Silhouette Linework (crisp on landmarks; 0 along interior hex seams!)
          float wcNGrad = length( fwidth( wcNV ) );
          float wcCreaseInk = smoothstep( 0.21, 0.62, wcNGrad ) * ${inkStr} * wcInteriorInkFade;
          float wcNdotV = clamp( abs( dot( wcNV, wcViewDir ) ), 0.0, 1.0 );
          float wcSilInk = smoothstep( 0.62, 0.84, 1.0 - wcNdotV ) * ${silStr};
          float wcInkFade = clamp( 1.25 - length( vViewPosition ) * 0.011, 0.68, 1.0 );
          float wcInkAmt = clamp( max( wcCreaseInk, wcSilInk ) * wcInkFade, 0.0, 0.82 );
          vec3 wcSepiaInk = mix( vec3( 0.048, 0.028, 0.017 ), vec3( 0.022, 0.022, 0.038 ), uPaintNight );
          vec3 wcFinalInk = min( gl_FragColor.rgb * 0.44, wcSepiaInk );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, wcFinalInk, wcInkAmt );
        }
        #include <tonemapping_fragment>
        `
      );
  };
  mat.needsUpdate = true;
  return mat;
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
  rimInkHairline: THREE.MeshStandardMaterial;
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
  sharedPainterlyNightUniform.value = isNight ? 1 : 0;
  lib.emberFire.emissiveIntensity = isNight ? 2.6 : 1.35;
  lib.magmaGlow.emissiveIntensity = isNight ? 2.9 : 1.55;
  lib.warmLantern.emissiveIntensity = isNight ? 2.4 : 1.05;
  lib.iceRuneGlow.emissiveIntensity = isNight ? 1.85 : 0.85;
  lib.glacialIce.emissiveIntensity = isNight ? 0.48 : 0.2;
  // Warm carved parchment-limestone road-corridor matching Concept Sheets 01-06 (#243)
  lib.roadCauseway.color.setHex(isNight ? 0x766e60 : 0xd4c8b2);
  lib.causewayFillet.color.setHex(isNight ? 0x85704c : 0xa68e62);
  lib.rimInkHairline.color.setHex(isNight ? 0x252c3d : 0x523d2c);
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
      color: 0xd4c8b2,
      map: pbr?.stoneMasonry.map ?? null,
      bumpMap: pbr?.stoneMasonry.bumpMap ?? null,
      bumpScale: 0.008,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.24,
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
    rimInkHairline: new THREE.MeshStandardMaterial({
      color: 0x523d2c,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.22,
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
      color: 0x5d6a7e,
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
      color: 0xc96c4a,
      map: pbr?.roofShingles.map ?? null,
      bumpMap: pbr?.roofShingles.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.72,
      metalness: 0.03,
      clearcoat: 0.1,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.3,
    }),
    woodShingle: new THREE.MeshStandardMaterial({
      color: 0x6d4e35,
      map: pbr?.roofShingles.map ?? null,
      bumpMap: pbr?.roofShingles.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.85,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    carraraMarble: new THREE.MeshPhysicalMaterial({
      color: 0xeae4d8,
      map: pbr?.veinedMarble.map ?? null,
      bumpMap: pbr?.veinedMarble.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.56,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.32,
    }),
    creamLimestone: new THREE.MeshStandardMaterial({
      color: 0xe2d5bc,
      map: pbr?.limeStucco.map ?? null,
      bumpMap: pbr?.limeStucco.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    goldenLimestone: new THREE.MeshStandardMaterial({
      color: 0xd8c296,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.82,
      metalness: 0.03,
      envMapIntensity: 0.28,
      flatShading: false,
    }),
    redSandstone: new THREE.MeshStandardMaterial({
      color: 0xc46b4b,
      map: pbr?.stoneMasonry.map ?? null,
      bumpMap: pbr?.stoneMasonry.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.82,
      metalness: 0.03,
      envMapIntensity: 0.3,
    }),
    terracottaBrick: new THREE.MeshPhysicalMaterial({
      color: 0xc86442,
      map: pbr?.stoneMasonry.map ?? null,
      bumpMap: pbr?.stoneMasonry.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.72,
      metalness: 0.03,
      clearcoat: 0.1,
      clearcoatRoughness: 0.46,
      envMapIntensity: 0.3,
    }),
    ochreClay: new THREE.MeshStandardMaterial({
      color: 0xb86844,
      map: pbr?.clayStrata.map ?? null,
      bumpMap: pbr?.clayStrata.bumpMap ?? null,
      bumpScale: 0.024,
      roughness: 0.84,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    dornishAdobe: new THREE.MeshStandardMaterial({
      color: 0xd4b284,
      map: pbr?.limeStucco.map ?? null,
      bumpMap: pbr?.limeStucco.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    charredBasalt: new THREE.MeshStandardMaterial({
      color: 0x565c69,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.1,
      envMapIntensity: 0.32,
      flatShading: true,
    }),
    volcanicObsidian: new THREE.MeshPhysicalMaterial({
      color: 0x2d3250,
      emissive: 0x262248,
      emissiveIntensity: 0.34,
      roughness: 0.08,
      metalness: 0.22,
      ior: 1.54,
      sheen: 0.85,
      sheenColor: new THREE.Color(0x9a8fd8),
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.94,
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

    // Woods & Organic (Sunlit Honey-Oak & Warm Walnut Timber matching Concept Sheets 01-06)
    darkTimber: new THREE.MeshStandardMaterial({
      color: 0x62442c,
      map: pbr?.woodBark.map ?? null,
      bumpMap: pbr?.woodBark.bumpMap ?? null,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    oakTimber: new THREE.MeshStandardMaterial({
      color: 0x8e6743,
      map: pbr?.woodBark.map ?? null,
      bumpMap: pbr?.woodBark.bumpMap ?? null,
      bumpScale: 0.02,
      roughness: 0.82,
      metalness: 0.03,
      envMapIntensity: 0.28,
    }),
    birchWeirwood: new THREE.MeshPhysicalMaterial({
      color: 0xf0ece2,
      map: pbr?.weirwoodBark.map ?? null,
      bumpMap: pbr?.weirwoodBark.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.64,
      metalness: 0.02,
      clearcoat: 0.08,
      envMapIntensity: 0.3,
    }),
    thatchStraw: new THREE.MeshStandardMaterial({
      color: 0xcfa85c,
      map: pbr?.wheatFurrows.map ?? null,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    burlapSack: new THREE.MeshStandardMaterial({
      color: 0xc9ae82,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.26,
    }),

    // Foliage & Crops (Vibrant Sunlit Dorfromantik Storybook Watercolor Palette!)
    pineDark: new THREE.MeshStandardMaterial({
      color: 0x487a52,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.84,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    pineEmerald: new THREE.MeshStandardMaterial({
      color: 0x589056,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    cedarLush: new THREE.MeshStandardMaterial({
      color: 0x609858,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    weirwoodCrimson: new THREE.MeshStandardMaterial({
      color: 0xd4383a,
      emissive: 0x3b070a,
      emissiveIntensity: 0.14,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.76,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    autumnGold: new THREE.MeshStandardMaterial({
      color: 0xe6a83e,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.8,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    autumnRusset: new THREE.MeshStandardMaterial({
      color: 0xcf6038,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.8,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    meadowEmerald: new THREE.MeshStandardMaterial({
      color: 0x7eab58,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.84,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    hedgeBoxwood: new THREE.MeshStandardMaterial({
      color: 0x52884c,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    steppeGrass: new THREE.MeshStandardMaterial({
      color: 0xbca85c,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.86,
      envMapIntensity: 0.28,
      vertexColors: true,
      flatShading: false,
    }),
    vineyardGreen: new THREE.MeshStandardMaterial({
      color: 0x5e964a,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.8,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    cypressGreen: new THREE.MeshStandardMaterial({
      color: 0x44784a,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.014,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    palmFrond: new THREE.MeshStandardMaterial({
      color: 0x4d8a3f,
      map: pbr?.painterlyFoliage.map ?? null,
      bumpMap: pbr?.painterlyFoliage.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.78,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    wheatGold: new THREE.MeshStandardMaterial({
      color: 0xe6bc56,
      emissive: 0x2e1e04,
      emissiveIntensity: 0.08,
      map: pbr?.wheatFurrows.map ?? null,
      bumpMap: pbr?.wheatFurrows.bumpMap ?? null,
      bumpScale: 0.02,
      roughness: 0.78,
      envMapIntensity: 0.3,
    }),
    barleyAmber: new THREE.MeshStandardMaterial({
      color: 0xcf963a,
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
      color: 0xf8f5ec,
      bumpMap: pbr?.meadowGrass.bumpMap ?? null,
      bumpScale: 0.012,
      roughness: 0.88,
      envMapIntensity: 0.28,
      vertexColors: true,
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

  // Attach our cohesive *Tiny Glade* / Studio Ghibli gouache shader to all organic, stone, wood & fabric materials
  // (Strictly excluding metals, crystal glass, water shaders, glowing emissives, and token medallions!)
  for (const m of [
    cachedLibrary.pineDark,
    cachedLibrary.pineEmerald,
    cachedLibrary.cedarLush,
    cachedLibrary.weirwoodCrimson,
    cachedLibrary.autumnGold,
    cachedLibrary.autumnRusset,
    cachedLibrary.meadowEmerald,
    cachedLibrary.hedgeBoxwood,
    cachedLibrary.steppeGrass,
    cachedLibrary.vineyardGreen,
    cachedLibrary.cypressGreen,
    cachedLibrary.palmFrond,
    cachedLibrary.wheatGold,
    cachedLibrary.barleyAmber,
    cachedLibrary.cropCarpet,
    cachedLibrary.blossomGold,
    cachedLibrary.fleeceWhite,
  ]) {
    applyPainterlyStyle(m, 'foliage');
  }
  for (const m of [
    cachedLibrary.northernGranite,
    cachedLibrary.darkSlate,
    cachedLibrary.slateShingle,
    cachedLibrary.terracottaTile,
    cachedLibrary.carraraMarble,
    cachedLibrary.creamLimestone,
    cachedLibrary.goldenLimestone,
    cachedLibrary.redSandstone,
    cachedLibrary.terracottaBrick,
    cachedLibrary.ochreClay,
    cachedLibrary.dornishAdobe,
    cachedLibrary.charredBasalt,
    cachedLibrary.whiteChalk,
    cachedLibrary.roadCauseway,
    cachedLibrary.snowPure,
    cachedLibrary.frostBoulder,
    cachedLibrary.yurtFelt,
    cachedLibrary.crimsonCloth,
    cachedLibrary.goldCloth,
    cachedLibrary.sailCanvas,
  ]) {
    applyPainterlyStyle(m, 'stone');
  }
  for (const m of [
    cachedLibrary.darkTimber,
    cachedLibrary.oakTimber,
    cachedLibrary.birchWeirwood,
    cachedLibrary.woodShingle,
    cachedLibrary.thatchStraw,
    cachedLibrary.burlapSack,
    cachedLibrary.walnutWood,
  ]) {
    applyPainterlyStyle(m, 'wood');
  }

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
export interface HexNeighborEdgeInfo {
  /**
   * Neighbor SceneId across each of the 6 pointy-top hex edges (`e = 0..5`), or `null` if open ocean.
   * Edge `e` connects vertex angle `a0 = Math.PI / 6 + e * Math.PI / 3` to `a1 = a0 + Math.PI / 3`,
   * with outward normal angle `aMid = Math.PI / 3 + e * Math.PI / 3`:
   *   e=0: SE (dq= 0, dr=+1) | e=1: SW (dq=-1, dr=+1) | e=2: W  (dq=-1, dr= 0)
   *   e=3: NW (dq= 0, dr=-1) | e=4: NE (dq=+1, dr=-1) | e=5: E  (dq=+1, dr= 0)
   */
  edgeNeighborSceneIds: (SceneId | null)[];
  /** Optional world-space hex center for deterministic cross-seam fBM biome feathering */
  worldPos?: { x: number; z: number };
}

export const HEX_EDGE_OUTWARD_ANGLES: readonly number[] = [
  Math.PI / 3,
  (2 * Math.PI) / 3,
  Math.PI,
  (4 * Math.PI) / 3,
  (5 * Math.PI) / 3,
  0,
] as const;

export const HEX_EDGE_AXIAL_OFFSETS: ReadonlyArray<{ dq: number; dr: number }> = [
  { dq: 0, dr: 1 },   // e=0: SE
  { dq: -1, dr: 1 },  // e=1: SW
  { dq: -1, dr: 0 },  // e=2: W
  { dq: 0, dr: -1 },  // e=3: NW
  { dq: 1, dr: -1 },  // e=4: NE
  { dq: 1, dr: 0 },   // e=5: E
];

const FOREST_OR_PASTURE_SCENES = new Set<SceneId>([
  'wolfswood_godswood',
  'haunted_forest',
  'kingswood_hunt',
  'deepwood_motte',
  'rainwood_stormlands',
  'whispering_wood',
  'isle_of_faces',
  'dothraki_sea',
  'highgarden_meadows',
  'vale_alyssas_tears',
  'tarth_sapphire_downs',
  'bear_island_moors',
  'horn_hill_downs',
  'lhazar_lamb_valleys',
]);

function getCanonicalBiomeGroundColor(sceneId: SceneId, target: THREE.Color): THREE.Color {
  return getHarmonizedContinentGroundColor(sceneId, target);
}

function getCoastalGeologyColors(
  terrain: TerrainType,
  sceneId: SceneId
): { shoulder: number; cliff: number; toe: number } {
  if (
    sceneId === 'lands_of_always_winter' ||
    sceneId === 'the_wall_castle_black' ||
    sceneId === 'haunted_forest' ||
    sceneId === 'eyrie_giants_lance'
  ) {
    return { shoulder: 0xcce4f0, cliff: 0x8eb8d0, toe: 0x547d98 };
  }
  if (
    sceneId === 'dragonstone_obsidian' ||
    sceneId === 'old_valyria_volcanoes' ||
    sceneId === 'great_wyk_iron_crags'
  ) {
    return { shoulder: 0x6a7280, cliff: 0x4d5462, toe: 0x353b47 };
  }
  if (sceneId === 'tarth_sapphire_downs') {
    return { shoulder: 0xd0dad8, cliff: 0xc2ccd4, toe: 0x8799a6 };
  }
  if (sceneId === 'casterly_rock_mines' || sceneId === 'golden_tooth_mines') {
    return { shoulder: 0xcfb482, cliff: 0xa89064, toe: 0x74664e };
  }
  if (
    terrain === 'fields' ||
    sceneId === 'dorne_princes_pass' ||
    sceneId === 'red_waste_vaes_tolorro' ||
    sceneId === 'sunspear_water_gardens' ||
    sceneId === 'astapor_red_pyramids' ||
    sceneId === 'meereen_great_pyramid'
  ) {
    // Warm sunlit golden sandy cove beaches
    return { shoulder: 0xdfce9f, cliff: 0xd0b786, toe: 0x998866 };
  }
  if (terrain === 'hills') {
    // Red-sandstone / terracotta sea-bluffs
    return { shoulder: 0xc47e5a, cliff: 0x9e5d44, toe: 0x6f4638 };
  }
  // Default Forest / Pasture: mossy pale-limestone coastal headlands
  return { shoulder: 0x93a476, cliff: 0xa8a08e, toe: 0x746f62 };
}

let cachedCoastalSkirtMat: THREE.MeshStandardMaterial | null = null;
let cachedCoastalRockMat: THREE.MeshStandardMaterial | null = null;

/**
 * Shared Slope-Blended Global Voronoi Coastal Land Material (#404) used by Hex `CoastalSkirt_*`,
 * `OrganicIslandCoast`, AND `@pieces`'s `HarborLandwardTerrace`!
 * Shares the exact same `wc_gouache_v1_terrain` compiled shader program (0 extra compiles!),
 * rendering 100% pixel-identical Global Voronoi Continental Turf on flat/gentle tops (`ny >= 0.76, y >= 0.028`)
 * and warm stratified sandstone coastal cliffs / golden crescent beaches on steep slopes & coves!
 */
export function getSharedCoastalSkirtMaterial(): THREE.MeshStandardMaterial {
  if (cachedCoastalSkirtMat) return cachedCoastalSkirtMat;
  const pbr = getProceduralTextures();
  const rawMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: null,
    bumpMap: pbr?.meadowGrass.bumpMap ?? null,
    bumpScale: 0.009,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });
  rawMat.userData = {
    ...rawMat.userData,
    terrainContour: {
      hexCenter: new THREE.Vector2(0, 0),
      hexApothem: 2.2 * Math.sqrt(3) * 0.5,
      hexRadius: 2.2,
      selfBiomeCol: new THREE.Color(1, 1, 1),
      neighborCols: [],
      neighborMask: [],
      coastSlopeBlend: 2.0,
    } satisfies TerrainBiomeContourData,
  };
  cachedCoastalSkirtMat = applyPainterlyStyle(rawMat, 'terrain');
  return cachedCoastalSkirtMat;
}

/**
 * Shared painterly craggy rock material for standalone offshore sea-stacks, golden sandbars,
 * and rocky mountain ridge spurs (non-Voronoi so crag peaks stay crisp stone!).
 */
export function getSharedCoastalRockMaterial(): THREE.MeshStandardMaterial {
  if (cachedCoastalRockMat) return cachedCoastalRockMat;
  const pbr = getProceduralTextures();
  cachedCoastalRockMat = applyPainterlyStyle(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: pbr?.craggyRock.map ?? null,
      bumpMap: pbr?.craggyRock.bumpMap ?? null,
      bumpScale: 0.018,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    'stone'
  );
  return cachedCoastalRockMat;
}

const COASTAL_SURF_FOAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const COASTAL_SURF_FOAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float h21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float n2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
      mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // vUv.y = 0 at cliff toe, 1 at seaward surf edge; vUv.x = 0..1 along coastal edge
    float noise = n2(vWorldPos.xz * 2.8 + vec2(uTime * 0.12, -uTime * 0.09));
    float swell = sin(uTime * 1.35 + vWorldPos.x * 1.1 + vWorldPos.z * 0.9 + noise * 2.6) * 0.06;
    float d = vUv.y + swell + (noise - 0.5) * 0.14;

    // Delicate 2-line painted cream-ivory surf crescents matching watercolorCoastlines.ts!
    float innerFoam = smoothstep(0.14, 0.0, abs(d - 0.24)) * 0.72;
    float outerRipple = smoothstep(0.11, 0.0, abs(d - 0.62)) * 0.42;
    float shallowGlow = smoothstep(0.72, 0.08, vUv.y) * smoothstep(0.0, 0.14, vUv.y) * 0.18;
    float edgeFade = smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.80, vUv.y);

    float alpha = clamp((innerFoam + outerRipple + shallowGlow) * edgeFade, 0.0, 0.78);
    if (alpha < 0.015) discard;

    vec3 foamCol = mix(vec3(0.95, 0.94, 0.89), vec3(0.58, 0.74, 0.86), uNight);
    vec3 shallowCol = mix(vec3(0.42, 0.66, 0.74), vec3(0.20, 0.36, 0.52), uNight);
    vec3 col = mix(shallowCol, foamCol, clamp((innerFoam + outerRipple) * 1.25, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

let cachedCoastalFoamMat: THREE.ShaderMaterial | null = null;
function getSharedCoastalFoamMaterial(): THREE.ShaderMaterial {
  if (cachedCoastalFoamMat) return cachedCoastalFoamMat;
  cachedCoastalFoamMat = new THREE.ShaderMaterial({
    vertexShader: COASTAL_SURF_FOAM_VERT,
    fragmentShader: COASTAL_SURF_FOAM_FRAG,
    uniforms: {
      uTime: sharedWaterTimeUniform,
      uNight: sharedWaterThemeUniform,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  cachedCoastalFoamMat.customProgramCacheKey = () => 'coastal_surf_foam_v1';
  return cachedCoastalFoamMat;
}

function smoothstepRange(e0: number, e1: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic multi-octave world-space scalloped shoreline displacement for outer ocean edges (`neighbor === null`).
 * - Pinned cleanly to 0.0 near both coastal hex vertices (`t <= 0.10` or `t >= 0.90`, smooth ramp across `0.10..0.24`)
 *   so adjacent coastal hexes & coastal Settlements/Cities remain 100% watertight.
 * - Headlands jut generously up to +0.148 * R while coves indent gently down to -0.042 * R (never exposing a gap
 *   behind any Harbor quay's landward abutment at -0.103!).
 */
function computeCoastalScallopOffset(
  t: number,
  bx: number,
  bz: number,
  worldPos: { x: number; z: number },
  hexRadius: number
): number {
  const pin =
    smoothstepRange(0.08, 0.24, t) * smoothstepRange(0.08, 0.24, 1 - t);
  if (pin <= 0) return 0;
  const wx = worldPos.x + bx;
  const wz = worldPos.z + bz;
  const w1 =
    Math.sin(wx * 0.44 + wz * 0.37) * 0.54 +
    Math.cos(wx * 0.31 - wz * 0.49) * 0.46;
  const w2 = (fbm2D(wx * 0.92, wz * 0.92, 7331) - 0.48) * 1.45;
  const raw = w1 * 0.56 + w2 * 0.44;
  const clamped =
    raw >= 0
      ? Math.min(0.148, raw * 0.162)
      : Math.max(-0.042, raw * 0.068);
  return pin * clamped * hexRadius;
}

export function createHexTerrainHeightSampler(
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number
): (x: number, z: number) => number {
  const S = hexRadius / 2.2;
  const apothem = hexRadius * (Math.sqrt(3) * 0.5);
  const seed = hashSeed(sceneId);
  const topo = SCENE_TOPOGRAPHY[sceneId] ?? 'rolling';
  const baseElevation = 0.052;
  const rimHeight = 0.045;

  const edgeNormals: ReadonlyArray<readonly [number, number]> =
    HEX_EDGE_OUTWARD_ANGLES.map((a) => [Math.cos(a), Math.sin(a)] as const);

  const computeHexDist = (x: number, z: number): number => {
    let maxD = 0;
    for (let e = 0; e < 6; e++) {
      const d = (x * edgeNormals[e][0] + z * edgeNormals[e][1]) / apothem;
      if (d > maxD) maxD = d;
    }
    return maxD;
  };

  return (x: number, z: number): number => {
    const hexD = computeHexDist(x, z);
    const normR = Math.min(1, hexD);
    // Exact flat-tangent taper to watertight y = 0.045 across outer rings (hexD >= 0.84 -> 0 geometric/SSAO seam!)
    const edgeMask =
      hexD >= 0.84
        ? 0
        : hexD <= 0.62
        ? 1
        : Math.pow(1 - (hexD - 0.62) / 0.22, 1.8);

    // Gently level front-south inner rim Number Plaque pocket around (0, +0.715 R)
    // leaving 100% of the diorama interior foreground naturally sculpted!
    const plaqueNormDist = Math.hypot(
      x / (0.38 * S),
      (z - hexRadius * 0.715) / (0.26 * S)
    );
    const tokenFlatten =
      terrain === 'desert'
        ? 1
        : Math.min(1, Math.max(0, (plaqueNormDist - 0.92) / 0.75));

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

    const carveEdge = hexD >= 0.9 ? 0 : Math.min(1, (0.9 - hexD) / 0.14);
    const sculptedOffset =
      Math.max(-0.02, relief * edgeMask * tokenFlatten * centerSoft) -
      carveDepth * carveEdge;
    const baseBlend =
      rimHeight + (baseElevation - rimHeight) * Math.min(1, edgeMask * 1.3);
    return Math.max(0.004, baseBlend + sculptedOffset);
  };
}

export function createSculptedHexTerrain(
  hexId: string,
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number,
  tracker: DisposableTracker,
  neighbors?: HexNeighborEdgeInfo
): SculptedTerrainResult {
  const maxR = hexRadius * 1.0;
  const apothem = hexRadius * (Math.sqrt(3) * 0.5);
  const rings = 7;
  const seed = hashSeed(sceneId);
  const rimHeight = 0.045;
  const worldX0 = neighbors?.worldPos?.x ?? 0;
  const worldZ0 = neighbors?.worldPos?.z ?? 0;
  const edgeNeighbors: (SceneId | null)[] =
    neighbors?.edgeNeighborSceneIds && neighbors.edgeNeighborSceneIds.length === 6
      ? neighbors.edgeNeighborSceneIds
      : [null, null, null, null, null, null];

  const edgeNormals: ReadonlyArray<readonly [number, number]> =
    HEX_EDGE_OUTWARD_ANGLES.map((a) => [Math.cos(a), Math.sin(a)] as const);

  const computeHexDist = (x: number, z: number): number => {
    let maxD = 0;
    for (let e = 0; e < 6; e++) {
      const d = (x * edgeNormals[e][0] + z * edgeNormals[e][1]) / apothem;
      if (d > maxD) maxD = d;
    }
    return maxD;
  };

  const sampleHeight = createHexTerrainHeightSampler(terrain, sceneId, hexRadius);

  // Build radial hex ring vertices: center (idx 0), then ring k = 1..rings has 6*k vertices
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Center vertex (world-space UVs so matching adjacent biomes tile seamlessly across boundaries!)
  const cY = sampleHeight(0, 0);
  positions.push(0, cY, 0);
  uvs.push(worldX0 / (hexRadius * 2), worldZ0 / (hexRadius * 2));

  const ringStartIndex: number[] = [0];
  const worldPosObj = { x: worldX0, z: worldZ0 };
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
      // Edge convention: side 0..5 maps to edge index e = (side + 4) % 6
      const edgeIdx = (side + 4) % 6;
      const isCoastalSide = edgeNeighbors[edgeIdx] === null;
      const enx = edgeNormals[edgeIdx][0];
      const enz = edgeNormals[edgeIdx][1];

      for (let step = 0; step < k; step++) {
        const t = step / k;
        let vx = x0 + (x1 - x0) * t;
        let vz = z0 + (z1 - z0) * t;
        // Scallop outer coastal ocean-facing rims organically (exact 0 displacement on interior edges & corners!)
        if (isCoastalSide && k >= rings - 1 && step > 0) {
          const edgeBaseX = (x0 + (x1 - x0) * t) / frac;
          const edgeBaseZ = (z0 + (z1 - z0) * t) / frac;
          const scallop = computeCoastalScallopOffset(
            t,
            edgeBaseX,
            edgeBaseZ,
            worldPosObj,
            hexRadius
          );
          const ringWeight = k === rings ? 1.0 : 0.48;
          vx += enx * scallop * ringWeight;
          vz += enz * scallop * ringWeight;
        }
        const vy =
          isCoastalSide && k === rings ? rimHeight : sampleHeight(vx, vz);
        positions.push(vx, vy, vz);
        uvs.push((worldX0 + vx) / (hexRadius * 2), (worldZ0 + vz) / (hexRadius * 2));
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

  // Lock outer perimeter normals smoothly upright (0, 1, 0) on rings k=6 & k=7 so shared interior seams have ZERO lighting/SSAO crease!
  const normals = geo.attributes.normal;
  const vCount = positions.length / 3;
  const outerRingStart = ringStartIndex[rings];
  const prevRingStart = ringStartIndex[rings - 1];
  for (let i = prevRingStart; i < outerRingStart; i++) {
    const nx = normals.getX(i) * 0.15;
    const ny = normals.getY(i) * 0.15 + 0.85;
    const nz = normals.getZ(i) * 0.15;
    const len = Math.hypot(nx, ny, nz) || 1;
    normals.setXYZ(i, nx / len, ny / len, nz / len);
  }
  for (let i = outerRingStart; i < vCount; i++) {
    normals.setXYZ(i, 0, 1, 0);
  }
  normals.needsUpdate = true;

  // Compute unified continental vertex-color relief shading around harmonized cSelfCanonical (#420)
  // so baked .wcmesh.gz AND WebGL never carry loud orange/canary/baby-blue coaster blobs!
  const cSelfCanonical = getCanonicalBiomeGroundColor(sceneId, new THREE.Color());
  const cBase = cSelfCanonical.clone();
  const cLow = cSelfCanonical.clone().multiplyScalar(0.86);
  const cSlope = cSelfCanonical.clone().lerp(new THREE.Color(0x96907c), 0.34);
  const cHigh = cSelfCanonical.clone().lerp(new THREE.Color(0xebe5c4), 0.16);
  const tmpColor = new THREE.Color();

  // Prepare per-hex neighbor contour uniforms (same/harmonious biome vs crisp scalloped contrasting contour!)
  const neighborCols6: THREE.Color[] = [];
  const neighborMask6: number[] = [];
  for (let e = 0; e < 6; e++) {
    const nId = edgeNeighbors[e];
    if (!nId) {
      neighborCols6.push(cSelfCanonical.clone());
      neighborMask6.push(0.0);
    } else {
      const nCol = getCanonicalBiomeGroundColor(nId, new THREE.Color());
      neighborCols6.push(nCol);
      const colDist = Math.hypot(
        cSelfCanonical.r - nCol.r,
        cSelfCanonical.g - nCol.g,
        cSelfCanonical.b - nCol.b
      );
      const signLex = sceneId < nId ? 1.0 : -1.0;
      // Harmonious same/nearby biomes (forest<->forest, pasture<->pasture, forest<->pasture, fields<->fields)
      // use mask ±2.0 (soft moss/grass overlap, 0 ink line); contrasting biomes use ±1.0 (crisp 0.024 scalloped contour + ink!)
      const isHarmonious = colDist < 0.22;
      neighborMask6.push(isHarmonious ? signLex * 2.0 : signLex * 1.0);
    }
  }

  const smoothstep01 = (edge0: number, edge1: number, val: number): number => {
    const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  const colors = new Float32Array(vCount * 3);

  for (let i = 0; i < vCount; i++) {
    const vx = positions[i * 3];
    const vy = positions[i * 3 + 1];
    const vz = positions[i * 3 + 2];
    const wx = worldX0 + vx;
    const wz = worldZ0 + vz;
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

    const hexD = computeHexDist(vx, vz);
    const localMottle = 0.95 + fbm2D(vx * 2.2, vz * 2.2, seed + 5) * 0.07;
    const worldMottle = 0.96 + fbm2D(wx * 1.45, wz * 1.45, 9137) * 0.06;
    const mottleBlend = smoothstep01(0.74, 0.96, hexD);
    const mottle = localMottle * (1 - mottleBlend) + worldMottle * mottleBlend;

    // Stabilize outer apron (hexD >= 0.72) cleanly to canonical harmonized biome tone so global Voronoi
    // replacement cancels bit-for-bit identically across EVERY shared 60° interior seam!
    const edgeStabilize = smoothstep01(0.68, 0.84, hexD);
    tmpColor.lerp(cSelfCanonical, edgeStabilize);

    // Subtle interior-only mottle (tapers to 1.000 at hexD >= 0.74 so seam ratios stay exact!)
    tmpColor.multiplyScalar(1.0 + (mottle - 1.0) * (1.0 - edgeStabilize));

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // UNIFIED ISOTROPIC CONTINENTAL WATERCOLOR PAPER SURFACE across ALL 37 hexes:
  // ZERO directional wheat-furrow / clay-brick / ice-crack UV stripes clipping across 60° borders!
  // Identical matte PBR roughness/metalness + world-space procedural per-biome micro-detail in wc_gouache_v1_terrain!
  const pbr = getProceduralTextures();
  const rawGroundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: null,
    bumpMap: pbr?.meadowGrass.bumpMap ?? null,
    bumpScale: 0.009,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });
  rawGroundMat.userData = {
    ...rawGroundMat.userData,
    terrainContour: {
      hexCenter: new THREE.Vector2(worldX0, worldZ0),
      hexApothem: apothem,
      hexRadius,
      selfBiomeCol: cSelfCanonical.clone(),
      neighborCols: neighborCols6,
      neighborMask: neighborMask6,
    } satisfies TerrainBiomeContourData,
  };
  const groundMat = tracker.trackMat(applyPainterlyStyle(rawGroundMat, 'terrain'));

  const mesh = shadowMesh(geo, groundMat, false, true);
  mesh.name = `HexTerrain_${hexId}`;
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
 * Builds organic scalloped Coastal Cliff-and-Beach Headland Skirts, scattered low
 * waterline boulders/sea-stacks, and delicate painted cream-white shoreline surf-foam
 * crescents strictly along ocean-facing outer hex edges (`edgeNeighborSceneIds[e] === null`),
 * plus a tiny watertight vertical backing lip beneath interior edges.
 */
function buildCoastalHeadlandSkirt(
  hexId: string,
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number,
  edgeNeighbors: (SceneId | null)[],
  worldPos: { x: number; z: number },
  tracker: DisposableTracker
): { skirtMesh: THREE.Mesh | null; foamMesh: THREE.Mesh | null } {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const foamPositions: number[] = [];
  const foamUvs: number[] = [];
  const foamIndices: number[] = [];

  const geoCols = getCoastalGeologyColors(terrain, sceneId);
  const cTop = getCanonicalBiomeGroundColor(sceneId, new THREE.Color()).lerp(
    new THREE.Color(geoCols.shoulder),
    0.42
  );
  const cShoulder = new THREE.Color(geoCols.shoulder);
  const cCliff = new THREE.Color(geoCols.cliff);
  const cToe = new THREE.Color(geoCols.toe);
  const cSub = new THREE.Color(geoCols.toe).multiplyScalar(0.76);
  const ringCols = [cTop, cShoulder, cCliff, cToe, cSub] as const;

  // Match `segs = 7` exactly to `createSculptedHexTerrain` rings = 7 for bit-for-bit watertight coastal seams!
  const segs = 7;
  // 5-tier sculpted natural headland/beach profile crossing Narrow Sea waterline (y = -0.125)
  const ringProfiles: ReadonlyArray<readonly [number, number, number]> = [
    // [outwardOffsetFrac, y, extraJutMult]
    [0.0, 0.045, 0.0],      // Ring 0: exact scalloped grassy/meadow top lip locked to HexTerrain!
    [0.026, 0.022, 0.42],   // Ring 1: mossy turf overhang / sandy beach crest
    [0.064, -0.046, 0.85],  // Ring 2: terraced limestone/sandstone/basalt cliff ledge or sandy slope
    [0.112, -0.122, 1.05],  // Ring 3: wet cliff toe / tidal beach kissing Narrow Sea surface (-0.125)
    [0.162, -0.255, 0.9],   // Ring 4: submerged seabed toe tucked cleanly below Narrow Sea
  ];

  // Helper to append a faceted coastal sea-rock / boulder directly into the merged skirt geometry (0 extra draws!)
  const appendCoastalBoulder = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    yaw: number,
    col: THREE.Color
  ) => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const baseIdx = positions.length / 3;
    // Octahedral-dome 6-sided coastal sea-stack boulder (8 verts, 12 tris, outward normals!)
    const ringCount = 6;
    // Top apex (0) & bottom base (7)
    positions.push(cx, cy + ry, cz);
    uvs.push(0.5, 1);
    colors.push(Math.min(1, col.r * 1.12), Math.min(1, col.g * 1.12), Math.min(1, col.b * 1.1));
    for (let k = 0; k < ringCount; k++) {
      const a = (k / ringCount) * Math.PI * 2;
      const radMod = 0.86 + ((k * 37) % 10) * 0.03;
      const lx = Math.cos(a) * rx * radMod;
      const lz = Math.sin(a) * rz * radMod;
      const wx = cx + lx * cosY - lz * sinY;
      const wz = cz + lx * sinY + lz * cosY;
      positions.push(wx, cy, wz);
      uvs.push(k / ringCount, 0.45);
      colors.push(col.r, col.g, col.b);
    }
    positions.push(cx, cy - ry * 0.9, cz);
    uvs.push(0.5, 0);
    colors.push(col.r * 0.72, col.g * 0.72, col.b * 0.72);

    const botIdx = baseIdx + 1 + ringCount;
    for (let k = 0; k < ringCount; k++) {
      const n1 = baseIdx + 1 + k;
      const n2 = baseIdx + 1 + ((k + 1) % ringCount);
      // Outward CCW from outside looking in
      indices.push(baseIdx, n2, n1);
      indices.push(botIdx, n1, n2);
    }
  };

  for (let e = 0; e < 6; e++) {
    const a0 = Math.PI / 6 + e * (Math.PI / 3);
    const a1 = a0 + Math.PI / 3;
    const x0 = Math.cos(a0) * hexRadius;
    const z0 = Math.sin(a0) * hexRadius;
    const x1 = Math.cos(a1) * hexRadius;
    const z1 = Math.sin(a1) * hexRadius;

    if (edgeNeighbors[e] !== null) {
      // Interior shared edge: lean 1-quad downward crack-seal lip tucked invisibly beneath y=0.045
      const baseV = positions.length / 3;
      const inScale = 0.9994;
      const lipVerts: ReadonlyArray<readonly [number, number, number]> = [
        [x0 * inScale, 0.044, z0 * inScale],
        [x1 * inScale, 0.044, z1 * inScale],
        [x0 * inScale, -0.06, z0 * inScale],
        [x1 * inScale, -0.06, z1 * inScale],
      ];
      for (const [lx, ly, lz] of lipVerts) {
        positions.push(lx, ly, lz);
        uvs.push(0, 0);
        colors.push(cSub.r, cSub.g, cSub.b);
      }
      indices.push(baseV, baseV + 1, baseV + 2);
      indices.push(baseV + 1, baseV + 3, baseV + 2);
      continue;
    }

    // Coastal ocean-facing edge: organic scalloped headland/cove cliff-and-beach skirt!
    const aMid = Math.PI / 3 + e * (Math.PI / 3);
    const nx = Math.cos(aMid);
    const nz = Math.sin(aMid);
    const d0x = Math.cos(a0);
    const d0z = Math.sin(a0);
    const d1x = Math.cos(a1);
    const d1z = Math.sin(a1);

    const prevCoastal = edgeNeighbors[(e + 5) % 6] === null;
    const nextCoastal = edgeNeighbors[(e + 1) % 6] === null;

    // Precompute Ring 0 scalloped shoreline points (exact match to HexTerrain ring 7!)
    const rimPts: Array<{ x: number; z: number; ox: number; oz: number; t: number; nVal: number }> = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const bx = x0 + (x1 - x0) * t;
      const bz = z0 + (z1 - z0) * t;
      const scallop =
        s === 0 || s === segs
          ? 0
          : computeCoastalScallopOffset(t, bx, bz, worldPos, hexRadius);
      const sx = bx + nx * scallop;
      const sz = bz + nz * scallop;

      let ox = nx;
      let oz = nz;
      if (t < 0.25 && prevCoastal) {
        const w = 1 - t / 0.25;
        ox = nx * (1 - w) + d0x * w;
        oz = nz * (1 - w) + d0z * w;
      } else if (t > 0.75 && nextCoastal) {
        const w = (t - 0.75) / 0.25;
        ox = nx * (1 - w) + d1x * w;
        oz = nz * (1 - w) + d1z * w;
      }
      const oLen = Math.hypot(ox, oz) || 1;
      ox /= oLen;
      oz /= oLen;

      const nVal = fbm2D((worldPos.x + sx) * 1.45, (worldPos.z + sz) * 1.45, 4242);
      rimPts.push({ x: sx, z: sz, ox, oz, t, nVal });
    }

    const baseV = positions.length / 3;
    for (let r = 0; r < ringProfiles.length; r++) {
      const [outFrac, yBase, jutMult] = ringProfiles[r];
      const rc = ringCols[r];
      for (let s = 0; s <= segs; s++) {
        const rp = rimPts[s];
        const endTaper = Math.sin(rp.t * Math.PI);
        const cornerScale =
          (s === 0 && !prevCoastal) || (s === segs && !nextCoastal) ? 0.0 : 1.0;
        const jut = endTaper * (0.008 + rp.nVal * 0.032) * hexRadius * jutMult;
        const outDist = outFrac * hexRadius * cornerScale + jut;
        const yJitter =
          r === 1 || r === 2
            ? (rp.nVal - 0.5) * 0.024 * endTaper
            : 0;

        positions.push(rp.x + rp.ox * outDist, yBase + yJitter, rp.z + rp.oz * outDist);
        uvs.push(rp.t * 1.6, r / (ringProfiles.length - 1));
        const shade = 0.93 + rp.nVal * 0.14;
        colors.push(
          Math.min(1, rc.r * shade),
          Math.min(1, rc.g * shade),
          Math.min(1, rc.b * shade)
        );
      }
    }

    const rowStride = segs + 1;
    for (let r = 0; r < ringProfiles.length - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const a = baseV + r * rowStride + s;
        const b = a + 1;
        const c = baseV + (r + 1) * rowStride + s;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    // Delicate painted cream-white shoreline surf-foam crescent ribbon riding flush at y = -0.114 (+0.011 above Narrow Sea -0.125!)
    const foamBase = foamPositions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const rp = rimPts[s];
      const endTaper = Math.sin(rp.t * Math.PI);
      const cornerScale =
        (s === 0 && !prevCoastal) || (s === segs && !nextCoastal) ? 0.0 : 1.0;
      const baseJut = endTaper * (0.008 + rp.nVal * 0.032) * hexRadius;
      const innerOut = 0.092 * hexRadius * cornerScale + baseJut * 0.9;
      const outerOut = 0.215 * hexRadius * cornerScale + baseJut * 1.25;
      foamPositions.push(rp.x + rp.ox * innerOut, -0.114, rp.z + rp.oz * innerOut);
      foamUvs.push(rp.t, 0.0);
      foamPositions.push(rp.x + rp.ox * outerOut, -0.114, rp.z + rp.oz * outerOut);
      foamUvs.push(rp.t, 1.0);
    }
    for (let s = 0; s < segs; s++) {
      const f0 = foamBase + s * 2;
      const f1 = f0 + 1;
      const f2 = f0 + 2;
      const f3 = f0 + 3;
      foamIndices.push(f0, f2, f1);
      foamIndices.push(f2, f3, f1);
    }

    // Scattered low waterline coastal boulders / mini sea-stacks hugging the wet surf toe (maxY <= -0.025 -> 0 Harbor deck pokes!)
    const rockRng = createSeededRng(`coastal_rocks_${sceneId}_${e}`);
    for (const sampleS of [2, 5]) {
      const rp = rimPts[sampleS];
      const endTaper = Math.sin(rp.t * Math.PI);
      const baseJut = endTaper * (0.008 + rp.nVal * 0.032) * hexRadius;
      const rockOut = (0.118 + rockRng() * 0.035) * hexRadius + baseJut;
      const rx = (0.068 + rockRng() * 0.042) * (hexRadius / 2.2);
      const ry = (0.058 + rockRng() * 0.036) * (hexRadius / 2.2);
      const rz = (0.058 + rockRng() * 0.036) * (hexRadius / 2.2);
      const bx = rp.x + rp.ox * rockOut;
      const bz = rp.z + rp.oz * rockOut;
      // Top sits at -0.125 + ry (~ -0.03 to -0.06: clearly visible emerging from surf foam, strictly below Harbor decks!)
      appendCoastalBoulder(bx, -0.126, bz, rx, ry, rz, rockRng() * Math.PI * 2, cCliff);
      // Companion smaller tidal pebble rock beside it
      if (rockRng() > 0.35) {
        const sideAng = rockRng() * Math.PI * 2;
        appendCoastalBoulder(
          bx + Math.cos(sideAng) * rx * 1.15,
          -0.132,
          bz + Math.sin(sideAng) * rz * 1.15,
          rx * 0.56,
          ry * 0.52,
          rz * 0.56,
          sideAng,
          cToe
        );
      }
    }
  }

  let skirtMesh: THREE.Mesh | null = null;
  if (positions.length > 0) {
    const geo = tracker.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    skirtMesh = shadowMesh(geo, getSharedCoastalSkirtMaterial(), false, true);
    skirtMesh.name = `CoastalSkirt_${hexId}`;
    skirtMesh.userData.hexId = hexId;
  }

  let foamMesh: THREE.Mesh | null = null;
  if (foamPositions.length > 0) {
    const fGeo = tracker.trackGeo(new THREE.BufferGeometry());
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(foamPositions, 3));
    fGeo.setAttribute('uv', new THREE.Float32BufferAttribute(foamUvs, 2));
    fGeo.setIndex(foamIndices);
    fGeo.computeVertexNormals();

    foamMesh = new THREE.Mesh(fGeo, getSharedCoastalFoamMaterial());
    foamMesh.name = `CoastalFoam_${hexId}`;
    foamMesh.userData.hexId = hexId;
    foamMesh.userData.animated = true;
    foamMesh.renderOrder = 2;
  }

  return { skirtMesh, foamMesh };
}

/**
 * Constructs a 100% Seamless *Dorfromantik* Neighbor-Blended Continent Hex Base (#332):
 * - ZERO beige brick/stone borders, ZERO walnut coaster rims, ZERO interior edge seams!
 * - Extends the sculpted 9-ring 3D relief terrain cleanly out to `r = 1.000 * hexRadius`
 *   locked at exact `y = 0.045` along shared edges with organic world-space multi-neighbor biome feathering.
 * - Generates sculpted natural coastal cliff-and-beach headland skirts ONLY along ocean-facing edges.
 * - Preserves subtle hidden-at-rest selection/producing glow and robbed frost-mist overlays.
 */
export function buildHexMuseumBase(
  hexId: string,
  terrain: TerrainType,
  sceneId: SceneId,
  hexRadius: number,
  tracker: DisposableTracker,
  neighbors?: HexNeighborEdgeInfo
): HexMuseumBaseRig {
  const baseGroup = new THREE.Group();
  baseGroup.name = `MuseumBase_${hexId}`;

  const edgeNeighbors: (SceneId | null)[] =
    neighbors?.edgeNeighborSceneIds && neighbors.edgeNeighborSceneIds.length === 6
      ? neighbors.edgeNeighborSceneIds
      : [null, null, null, null, null, null];
  const worldPos = neighbors?.worldPos ?? { x: 0, z: 0 };

  // 1. Sculpted 9-Ring Seamless 3D Relief Hex Terrain Mesh extending cleanly to r = 1.000 * hexRadius!
  const sculptedTerrain = createSculptedHexTerrain(
    hexId,
    terrain,
    sceneId,
    hexRadius,
    tracker,
    { edgeNeighborSceneIds: edgeNeighbors, worldPos }
  );
  baseGroup.add(sculptedTerrain.mesh);
  const hitPlinthMesh = sculptedTerrain.mesh;

  // 2. Scalloped Natural Coastal Cliff-and-Beach Headland Skirts + Waterline Boulders + Surf-Foam Crescents (#339)
  const { skirtMesh: coastalSkirt, foamMesh: coastalFoam } =
    buildCoastalHeadlandSkirt(
      hexId,
      terrain,
      sceneId,
      hexRadius,
      edgeNeighbors,
      worldPos,
      tracker
    );
  if (coastalSkirt) {
    baseGroup.add(coastalSkirt);
  }
  if (coastalFoam) {
    baseGroup.add(coastalFoam);
  }

  const terrainTopY = 0.056;

  // 3. Subtle Selected / Producing Golden Halo Ring (100% hidden at rest — 0 visual noise!)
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
    createPointyHexRingGeometry(hexRadius * 0.99, hexRadius * 0.96, 0.004)
  );
  const highlightMesh = new THREE.Mesh(highlightGeo, highlightMat);
  highlightMesh.position.y = 0.052;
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
        selectedProgress * 0.42,
        producingProgress * 0.85
      );
      if (activeGlow > 0.01) {
        highlightMesh.visible = true;
        const pulse =
          producingProgress > 0.05
            ? 0.78 + 0.22 * Math.sin(elapsedSec * 6.5)
            : 0.88 + 0.12 * Math.sin(elapsedSec * 3.0);
        highlightMat.opacity =
          producingProgress > 0.05
            ? activeGlow * pulse * 0.56
            : activeGlow * pulse * 0.66; // ~0.28 soft translucent whisper on selection!
        highlightMat.emissiveIntensity =
          0.95 + producingProgress * 1.1 + selectedProgress * 0.35;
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

  // Lush soft-billowing Studio Ghibli painterly evergreen spruce (ZERO spiky sawtooth gear cones!)
  const foliageMat = options?.foliageMat ?? mats.pineDark;
  const tiers = [
    { y: 0.11, r: 0.175, h: 0.22 },
    { y: 0.24, r: 0.145, h: 0.21 },
    { y: 0.36, r: 0.11, h: 0.19 },
    { y: 0.47, r: 0.072, h: 0.16 },
  ];

  const buildSoftSpruceBell = (
    r: number,
    h: number,
    boughSeed: number,
    isSnow = false
  ): THREE.BufferGeometry => {
    // Graceful curved rounded-bell spruce silhouette via LatheGeometry (soft rounded bough skirts, zero sharp teeth!)
    const prof = isSnow
      ? [
          new THREE.Vector2(r * 0.94, h * 0.34),
          new THREE.Vector2(r * 0.88, h * 0.46),
          new THREE.Vector2(r * 0.62, h * 0.72),
          new THREE.Vector2(r * 0.28, h * 0.92),
          new THREE.Vector2(0.0, h * 1.03),
        ]
      : [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(r * 0.78, h * 0.02),
          new THREE.Vector2(r * 1.0, h * 0.16),
          new THREE.Vector2(r * 0.86, h * 0.44),
          new THREE.Vector2(r * 0.54, h * 0.76),
          new THREE.Vector2(r * 0.2, h * 0.94),
          new THREE.Vector2(0.0, h),
        ];
    const geo = new THREE.LatheGeometry(prof, 14);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);
      const rad = Math.hypot(vx, vz);
      if (rad > 0.002) {
        const ang = Math.atan2(vz, vx);
        // Very gentle organic pillowy foliage swell (6% max — lush Ghibli fir, never spiky!)
        const swell =
          1 +
          0.065 * Math.sin(ang * 5 + boughSeed) +
          0.045 * Math.cos(ang * 3 - boughSeed * 0.8);
        vx *= swell;
        vz *= swell;
        const droop = Math.max(0, 1 - vy / h) * 0.012 * Math.sin(ang * 5 + boughSeed);
        vy -= droop;
        pos.setXYZ(i, vx, vy, vz);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  const treeBotY = 0.09;
  const treeTopY = 0.64;

  tiers.forEach((tier, idx) => {
    const boughGeo = buildSoftSpruceBell(tier.r, tier.h, seed + idx * 2.1, false);
    applyPainterlyVertexGradient(boughGeo, {
      topHex: 0xfff8df,
      midHex: 0xf4f5ee,
      botHex: 0x556c8a,
      yMin: treeBotY,
      yMax: treeTopY,
      yOffset: tier.y,
      seed: seed + idx * 7,
    });
    tracker.trackGeo(boughGeo);

    const bough = shadowMesh(boughGeo, foliageMat);
    bough.position.y = tier.y;
    bough.rotation.y = idx * 0.85;
    tree.add(bough);

    if (options?.snowCapped) {
      const snowGeo = buildSoftSpruceBell(tier.r * 0.96, tier.h * 0.96, seed + idx * 2.1, true);
      tracker.trackGeo(snowGeo);
      const snowCap = shadowMesh(snowGeo, mats.snowPure);
      snowCap.position.y = tier.y + 0.014;
      snowCap.rotation.y = idx * 0.85;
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

interface LoftStation {
  x: number;
  y: number;
  z?: number;
  /** Dorsal (+U) radius above spine axis */
  rTop: number;
  /** Ventral (-U) radius below spine axis */
  rBot: number;
  /** Lateral (±V) half-width */
  rSide: number;
  /** Optional subtle dorsal crest pinch (e.g. horse withers & arched neck crest) */
  crestPinch?: number;
}

/**
 * Builds a continuous, silky smooth, indexed anatomical lofted BufferGeometry along an
 * ordered sequence of cross-section stations with distinct dorsal (`rTop`), ventral (`rBot`),
 * and lateral (`rSide`) radii and strictly outward-wound triangles.
 */
function buildAnatomicalLoft(
  stations: readonly LoftStation[],
  ringSegs = 14
): THREE.BufferGeometry {
  const m = stations.length;
  const cols = ringSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const centers = stations.map((s) => new THREE.Vector3(s.x, s.y, s.z ?? 0));
  const T = new THREE.Vector3();
  const U = new THREE.Vector3();
  const V = new THREE.Vector3();
  const prevV = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < m; i++) {
    const st = stations[i];
    if (i === 0) {
      T.subVectors(centers[1], centers[0]).normalize();
    } else if (i === m - 1) {
      T.subVectors(centers[m - 1], centers[m - 2]).normalize();
    } else {
      T.subVectors(centers[i + 1], centers[i - 1]).normalize();
    }

    // Keep lateral axis V aligned close to +Z (symmetry plane XY) when moving in XY,
    // or smoothly parallel-transported for 3D curves (limbs/tails).
    if (Math.abs(T.z) < 0.92) {
      V.set(0, 0, 1);
      U.crossVectors(V, T).normalize();
      V.crossVectors(T, U).normalize();
    } else {
      V.copy(prevV);
      U.crossVectors(V, T).normalize();
      V.crossVectors(T, U).normalize();
    }
    prevV.copy(V);

    const uCoord = i / Math.max(1, m - 1);
    const pinch = st.crestPinch ?? 0;

    for (let j = 0; j <= ringSegs; j++) {
      const frac = j / ringSegs;
      const theta = frac * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Separate dorsal (cosT >= 0) vs ventral (cosT < 0) radii for true equine anatomy!
      const rU = cosT >= 0 ? st.rTop : st.rBot;
      const crest = cosT > 0 ? Math.pow(cosT, 3) * pinch : 0;
      const localU = cosT * rU + crest;
      // Subtle anatomical side taper near top crest so neck & withers aren't tube-round
      const sidePinch = cosT > 0.35 ? 1 - (cosT - 0.35) * 0.28 : 1;
      const localV = sinT * st.rSide * sidePinch;

      const px = centers[i].x + U.x * localU + V.x * localV;
      const py = centers[i].y + U.y * localU + V.y * localV;
      const pz = centers[i].z + U.z * localU + V.z * localV;

      positions.push(px, py, pz);
      uvs.push(uCoord, frac);
    }
  }

  // Strictly outward-wound side quads: (c - a) x (b - a) = V x T = +U (outward!)
  for (let i = 0; i < m - 1; i++) {
    const row0 = i * cols;
    const row1 = (i + 1) * cols;
    for (let j = 0; j < ringSegs; j++) {
      const a = row0 + j;
      const b = row1 + j;
      const c = row0 + j + 1;
      const d = row1 + j + 1;
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  // Clean start & end caps
  const startCenterIdx = positions.length / 3;
  positions.push(centers[0].x, centers[0].y, centers[0].z);
  uvs.push(0, 0.5);
  for (let j = 0; j < ringSegs; j++) {
    indices.push(startCenterIdx, j + 1, j);
  }

  const endCenterIdx = positions.length / 3;
  const lastRow = (m - 1) * cols;
  positions.push(centers[m - 1].x, centers[m - 1].y, centers[m - 1].z);
  uvs.push(1, 0.5);
  for (let j = 0; j < ringSegs; j++) {
    indices.push(endCenterIdx, lastRow + j, lastRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated multi-joint anatomical limb / tail loft along 3D keypoints with varying radii.
 */
function buildLimbLoft(
  points: ReadonlyArray<{ x: number; y: number; z: number; r: number; rSide?: number }>,
  ringSegs = 8
): THREE.BufferGeometry {
  const stations: LoftStation[] = points.map((p) => ({
    x: p.x,
    y: p.y,
    z: p.z,
    rTop: p.r,
    rBot: p.r,
    rSide: p.rSide ?? p.r * 0.9,
  }));
  return buildAnatomicalLoft(stations, ringSegs);
}

/**
 * Soft multi-puff sculpted collector sheep (silky pillowy wool lobes, downward-canted dark ovine head,
 * drooping ears & slender legs — zero blocky cylinders or faceted rocks!).
 */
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

  const seed = Math.round((x * 37 + z * 53) * 10);
  sheep.add(createContactShadow(0.088, 0.36, tracker));

  // 4 overlapping smooth pillowy wool cloud puffs + tiny cotton tail (unified painterly gradient!)
  const woolPuffs = [
    { px: 0.0, py: 0.068, pz: 0.0, r: 0.048, sx: 1.24, sy: 0.94, sz: 0.98 },
    { px: -0.028, py: 0.066, pz: 0.012, r: 0.036, sx: 1.08, sy: 0.92, sz: 0.96 },
    { px: 0.026, py: 0.07, pz: -0.012, r: 0.035, sx: 1.08, sy: 0.92, sz: 0.96 },
    { px: 0.004, py: 0.086, pz: 0.0, r: 0.034, sx: 1.22, sy: 0.82, sz: 0.9 },
    { px: -0.064, py: 0.064, pz: 0.0, r: 0.017, sx: 1.0, sy: 0.95, sz: 0.95 }, // cotton tail
  ];
  woolPuffs.forEach((wp, idx) => {
    const raw = new THREE.SphereGeometry(wp.r, 9, 7);
    const geo = displaceGeometry(raw, wp.r * 0.08, 22, seed + idx * 7, {
      faceted: false,
    });
    applyPainterlyVertexGradient(geo, {
      topHex: 0xfffdf5,
      midHex: 0xf7f5ef,
      botHex: 0x8c98ad,
      yMin: 0.025,
      yMax: 0.115,
      yOffset: wp.py,
      seed: seed + idx,
    });
    tracker.trackGeo(geo);
    const puff = shadowMesh(geo, mats.fleeceWhite);
    puff.scale.set(wp.sx, wp.sy, wp.sz);
    puff.position.set(wp.px, wp.py, wp.pz);
    sheep.add(puff);
  });

  // Sculpted downward-canted dark ovine head + tapered muzzle + soft drooping ears
  const headGroup = new THREE.Group();
  headGroup.position.set(0.062, 0.072, 0);
  headGroup.rotation.z = -0.34;
  sheep.add(headGroup);

  const cranium = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.02, 8, 7)),
    mats.sheepFaceDark
  );
  cranium.scale.set(1.15, 0.92, 0.86);
  headGroup.add(cranium);

  const muzzle = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.01, 0.017, 0.03, 8)),
    mats.sheepFaceDark
  );
  muzzle.rotation.z = -Math.PI / 2;
  muzzle.position.set(0.022, -0.004, 0);
  headGroup.add(muzzle);

  // Cute softly drooping sheep ears
  const earGeo = tracker.trackGeo(new THREE.SphereGeometry(0.011, 6, 5));
  for (const side of [-1, 1] as const) {
    const ear = shadowMesh(earGeo, mats.sheepFaceDark);
    ear.scale.set(0.75, 0.42, 1.55);
    ear.position.set(-0.004, 0.004, side * 0.02);
    ear.rotation.x = side * 0.42;
    headGroup.add(ear);
  }

  // Slender tapered ovine legs planted cleanly into the meadow
  const legGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.0075, 0.0055, 0.048, 7)
  );
  for (const lx of [-0.034, 0.034]) {
    for (const lz of [-0.021, 0.021]) {
      const leg = shadowMesh(legGeo, mats.sheepFaceDark);
      leg.position.set(lx, 0.022, lz);
      sheep.add(leg);
    }
  }

  parent.add(sheep);
  return sheep;
}

/**
 * Builds a monumental, anatomically sculpted rearing stallion statue (e.g. Vaes Dothrak
 * Horse Gate Arch) in local space where `y = 0` is the pedestal top, `+X` is forward toward
 * the gate center, and the raised forehooves reach `localX = +0.46, localY = 0.755` so two
 * opposing stallions placed at `x = ±0.46 * scale` form the iconic arched Horse Gate!
 */
export function buildSculptedRearingStallion(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  bronzeMat: THREE.Material,
  scale = 1.0,
  mirrorZ = false
): THREE.Group {
  const stallion = new THREE.Group();
  stallion.position.set(x, y, z);
  stallion.rotation.y = rotY;
  stallion.scale.setScalar(scale);

  const paintBronze = (geo: THREE.BufferGeometry, yOffset = 0, seed = 3.1) => {
    // Rich museum antique-bronze patina gradient: sunlit burnished gold crests -> oxidized olive-verdigris undersides!
    return applyPainterlyVertexGradient(geo, {
      topHex: 0xf4dca8,
      midHex: 0xc2a173,
      botHex: 0x465850,
      yMin: 0.0,
      yMax: 0.92,
      yOffset,
      seed,
    });
  };

  // 1. Proud Upright Compact Muscular Torso -> Deep Barrel Chest -> High Arched Stallion Neck (Concept Sheet 02 #1!)
  // Compact span: hind legs at x = 0, proud chest at x = 0.14, forehooves clash cleanly at x = +0.392!
  const torsoNeckStations: LoftStation[] = [
    { x: -0.095, y: 0.215, rTop: 0.04, rBot: 0.04, rSide: 0.046 },   // croup
    { x: -0.045, y: 0.262, rTop: 0.096, rBot: 0.082, rSide: 0.084 }, // powerful muscular rump
    { x: 0.01, y: 0.315, rTop: 0.082, rBot: 0.068, rSide: 0.068 },   // muscular flank
    { x: 0.058, y: 0.375, rTop: 0.072, rBot: 0.064, rSide: 0.06 },   // athletic loin
    { x: 0.102, y: 0.442, rTop: 0.096, rBot: 0.094, rSide: 0.076 },  // deep powerful barrel
    { x: 0.142, y: 0.518, rTop: 0.112, rBot: 0.108, rSide: 0.084, crestPinch: 0.016 }, // proud deep chest & withers!
    { x: 0.164, y: 0.608, rTop: 0.084, rBot: 0.07, rSide: 0.056, crestPinch: 0.018 },  // thick stallion neck base
    { x: 0.184, y: 0.698, rTop: 0.07, rBot: 0.052, rSide: 0.044, crestPinch: 0.016 },  // high proud crest arch
    { x: 0.214, y: 0.778, rTop: 0.056, rBot: 0.04, rSide: 0.036, crestPinch: 0.012 },  // upper sweeping crest
    { x: 0.252, y: 0.832, rTop: 0.044, rBot: 0.034, rSide: 0.029, crestPinch: 0.008 }, // poll bend
    { x: 0.278, y: 0.838, rTop: 0.035, rBot: 0.032, rSide: 0.026 },  // throatlatch
  ];
  const bodyGeo = tracker.trackGeo(paintBronze(buildAnatomicalLoft(torsoNeckStations, 16), 0, 1.3));
  stallion.add(shadowMesh(bodyGeo, bronzeMat));

  // 2. Sculpted Proud Equine Head (muzzle stops at x = +0.348 -> crisp 0.088 open space between facing stallion noses!)
  const headStations: LoftStation[] = [
    { x: 0.264, y: 0.844, rTop: 0.036, rBot: 0.036, rSide: 0.029 },
    { x: 0.292, y: 0.814, rTop: 0.034, rBot: 0.052, rSide: 0.033 }, // broad muscular jaw/jowl
    { x: 0.314, y: 0.778, rTop: 0.027, rBot: 0.037, rSide: 0.026 }, // brow & cheekbone
    { x: 0.336, y: 0.734, rTop: 0.019, rBot: 0.023, rSide: 0.019 }, // tapered nasal bridge
    { x: 0.35, y: 0.702, rTop: 0.018, rBot: 0.019, rSide: 0.017 },  // flared nostrils
    { x: 0.354, y: 0.692, rTop: 0.011, rBot: 0.012, rSide: 0.012 }, // lip tip
  ];
  const headGeo = tracker.trackGeo(paintBronze(buildAnatomicalLoft(headStations, 14), 0, 2.7));
  stallion.add(shadowMesh(headGeo, bronzeMat));

  // Twin pointed forward-pricked sculpted stallion ears atop the poll
  const earGeo = tracker.trackGeo(
    paintBronze(
      buildLimbLoft(
        [
          { x: 0, y: 0, z: 0, r: 0.011, rSide: 0.008 },
          { x: 0.008, y: 0.025, z: 0.002, r: 0.008, rSide: 0.0055 },
          { x: 0.014, y: 0.05, z: 0.004, r: 0.0025, rSide: 0.002 },
        ],
        8
      ),
      0.86,
      4.1
    )
  );
  for (const side of [-1, 1] as const) {
    const ear = shadowMesh(earGeo, bronzeMat);
    ear.position.set(0.27, 0.862, side * 0.02);
    ear.rotation.x = side * 0.22;
    stallion.add(ear);
  }

  // 3. Flowing Wind-Swept Cast-Bronze Stallion Mane (3 layered sculpted crest locks fanning backward!)
  const maneConfigs = [
    { zOff: 0, scaleW: 1.0, waveBack: 0.0 },
    { zOff: -0.019, scaleW: 0.84, waveBack: -0.015 },
    { zOff: 0.019, scaleW: 0.84, waveBack: -0.015 },
  ];
  for (const mc of maneConfigs) {
    const maneStations: LoftStation[] = [
      { x: 0.095 + mc.waveBack, y: 0.565, z: mc.zOff, rTop: 0.018, rBot: 0.013, rSide: 0.011 * mc.scaleW },
      { x: 0.115 + mc.waveBack, y: 0.652, z: mc.zOff * 1.1, rTop: 0.036, rBot: 0.018, rSide: 0.014 * mc.scaleW },
      { x: 0.142 + mc.waveBack, y: 0.742, z: mc.zOff * 1.1, rTop: 0.038, rBot: 0.018, rSide: 0.014 * mc.scaleW },
      { x: 0.184 + mc.waveBack, y: 0.818, z: mc.zOff, rTop: 0.03, rBot: 0.016, rSide: 0.012 * mc.scaleW },
      { x: 0.236 + mc.waveBack * 0.5, y: 0.862, z: mc.zOff * 0.7, rTop: 0.019, rBot: 0.012, rSide: 0.009 * mc.scaleW },
      { x: 0.278, y: 0.866, z: mc.zOff * 0.4, rTop: 0.01, rBot: 0.008, rSide: 0.006 * mc.scaleW },
    ];
    const maneGeo = tracker.trackGeo(paintBronze(buildAnatomicalLoft(maneStations, 10), 0, 5.2));
    stallion.add(shadowMesh(maneGeo, bronzeMat));
  }

  // 4. Sweeping Dramatic Cast-Bronze Tail Anchoring Solidly into the Pedestal at y = -0.012
  const tailGeo = tracker.trackGeo(
    paintBronze(
      buildLimbLoft(
        [
          { x: -0.09, y: 0.238, z: 0.0, r: 0.024, rSide: 0.022 },
          { x: -0.142, y: 0.218, z: 0.008, r: 0.034, rSide: 0.028 },
          { x: -0.168, y: 0.155, z: 0.014, r: 0.038, rSide: 0.03 },
          { x: -0.152, y: 0.09, z: 0.008, r: 0.033, rSide: 0.026 },
          { x: -0.118, y: 0.032, z: 0.0, r: 0.027, rSide: 0.023 },
          { x: -0.102, y: -0.012, z: 0.0, r: 0.025, rSide: 0.022 },
        ],
        10
      ),
      0,
      6.4
    )
  );
  stallion.add(shadowMesh(tailGeo, bronzeMat));

  // 5. True Jointed Muscular Hind Legs Planted Solidly on Pedestal
  for (const side of [-1, 1] as const) {
    const zPos = side * 0.056;
    const xStride = (mirrorZ ? -side : side) === 1 ? 0.022 : -0.02;
    const hindGeo = tracker.trackGeo(
      paintBronze(
        buildLimbLoft(
          [
            { x: -0.038, y: 0.262, z: zPos * 0.9, r: 0.058, rSide: 0.045 },
            { x: 0.008 + xStride * 0.5, y: 0.19, z: zPos, r: 0.038, rSide: 0.03 },
            { x: -0.054 + xStride * 0.6, y: 0.114, z: zPos, r: 0.024, rSide: 0.019 },
            { x: -0.036 + xStride * 0.85, y: 0.046, z: zPos, r: 0.017, rSide: 0.015 },
            { x: -0.014 + xStride, y: 0.018, z: zPos, r: 0.016, rSide: 0.014 },
            { x: -0.006 + xStride, y: -0.01, z: zPos, r: 0.023, rSide: 0.021 },
          ],
          10
        ),
        0,
        7.1 + side
      )
    );
    stallion.add(shadowMesh(hindGeo, bronzeMat));
  }

  // 6. True Jointed Arching Forelegs Reaching UP & INWARD to Clash Cleanly at localX = +0.392!
  for (const side of [-1, 1] as const) {
    const zBase = side * 0.058;
    const isHigh = mirrorZ ? side === -1 : side === 1;
    const foreGeo = tracker.trackGeo(
      paintBronze(
        buildLimbLoft(
          isHigh
            ? [
                { x: 0.138, y: 0.512, z: zBase * 0.92, r: 0.05, rSide: 0.04 },
                { x: 0.214, y: 0.58, z: zBase * 0.84, r: 0.033, rSide: 0.026 },
                { x: 0.292, y: 0.672, z: zBase * 0.64, r: 0.024, rSide: 0.02 },
                { x: 0.344, y: 0.728, z: zBase * 0.46, r: 0.017, rSide: 0.015 },
                { x: 0.372, y: 0.738, z: zBase * 0.36, r: 0.016, rSide: 0.014 },
                { x: 0.392, y: 0.724, z: zBase * 0.32, r: 0.023, rSide: 0.021 },
              ]
            : [
                { x: 0.132, y: 0.496, z: zBase * 0.92, r: 0.05, rSide: 0.04 },
                { x: 0.208, y: 0.548, z: zBase * 0.84, r: 0.032, rSide: 0.025 },
                { x: 0.288, y: 0.624, z: zBase * 0.66, r: 0.023, rSide: 0.02 },
                { x: 0.34, y: 0.666, z: zBase * 0.48, r: 0.017, rSide: 0.015 },
                { x: 0.37, y: 0.666, z: zBase * 0.36, r: 0.016, rSide: 0.014 },
                { x: 0.39, y: 0.644, z: zBase * 0.32, r: 0.022, rSide: 0.02 },
              ],
          10
        ),
        0,
        8.3 + side
      )
    );
    stallion.add(shadowMesh(foreGeo, bronzeMat));
  }

  parent.add(stallion);
  return stallion;
}

/**
 * Anatomically sculpted grazing, alert, or rearing miniature horse — continuous lofted torso,
 * arched neck, equine head with jaw/muzzle/pointed ears, flowing mane & curved tail, and 4 slender
 * jointed striding legs with dark hooves (ZERO sausage capsules and ZERO straight toothpicks!).
 */
export function addHorseMiniature(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  bodyMat: THREE.Material,
  options?: {
    rearing?: boolean;
    pose?: 'alert' | 'grazing' | 'rearing';
    maneMat?: THREE.Material;
    scale?: number;
  }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const poseMode = options?.rearing ? 'rearing' : (options?.pose ?? 'alert');
  if (poseMode === 'rearing') {
    return buildSculptedRearingStallion(
      parent,
      tracker,
      x,
      y,
      z,
      rotY,
      bodyMat,
      (options?.scale ?? 1.0) * 0.48
    );
  }

  const horse = new THREE.Group();
  horse.position.set(x, y, z);
  horse.rotation.y = rotY;
  horse.scale.setScalar(options?.scale ?? 1.0);

  horse.add(createContactShadow(0.13, 0.38, tracker));

  const isGrazing = poseMode === 'grazing';
  const maneMat = options?.maneMat ?? mats.sheepFaceDark;
  const hoofMat = mats.sheepFaceDark;
  const seed = Math.round((x * 41 + z * 29) * 10);

  const paintCoat = (geo: THREE.BufferGeometry) => {
    const std = bodyMat as THREE.MeshStandardMaterial;
    if (std.vertexColors) {
      applyPainterlyVertexGradient(geo, {
        topHex: 0xfff8e8,
        midHex: 0xf7f5ef,
        botHex: 0x6f7c92,
        yMin: 0.0,
        yMax: 0.25,
        seed,
      });
    }
    return geo;
  };

  // 1. Continuous Anatomical Horse Body -> Withers -> Arched Neck (alert upright OR grazing down to meadow!)
  const neckStations: LoftStation[] = isGrazing
    ? [
        { x: 0.088, y: 0.146, rTop: 0.036, rBot: 0.032, rSide: 0.024, crestPinch: 0.007 },
        { x: 0.126, y: 0.116, rTop: 0.029, rBot: 0.023, rSide: 0.019, crestPinch: 0.006 },
        { x: 0.158, y: 0.078, rTop: 0.022, rBot: 0.018, rSide: 0.015 },
      ]
    : [
        { x: 0.086, y: 0.166, rTop: 0.036, rBot: 0.031, rSide: 0.024, crestPinch: 0.007 },
        { x: 0.112, y: 0.204, rTop: 0.028, rBot: 0.021, rSide: 0.018, crestPinch: 0.006 },
        { x: 0.132, y: 0.232, rTop: 0.021, rBot: 0.017, rSide: 0.015 },
      ];

  const bodyStations: LoftStation[] = [
    { x: -0.095, y: 0.128, rTop: 0.024, rBot: 0.026, rSide: 0.024 }, // croup
    { x: -0.062, y: 0.142, rTop: 0.044, rBot: 0.042, rSide: 0.04 },  // rounded hindquarters
    { x: -0.015, y: 0.138, rTop: 0.036, rBot: 0.034, rSide: 0.033 }, // athletic waist/loin
    { x: 0.034, y: 0.142, rTop: 0.043, rBot: 0.046, rSide: 0.038 },  // deep barrel/ribcage
    { x: 0.066, y: 0.148, rTop: 0.047, rBot: 0.046, rSide: 0.038, crestPinch: 0.008 }, // withers & broad chest
    ...neckStations,
  ];
  horse.add(shadowMesh(tracker.trackGeo(paintCoat(buildAnatomicalLoft(bodyStations, 12))), bodyMat));

  // 2. Sculpted Anatomical Equine Head (distinct jowl/cheekbone + slender tapered muzzle + pointed ears!)
  const headStations: LoftStation[] = isGrazing
    ? [
        { x: 0.15, y: 0.082, rTop: 0.018, rBot: 0.02, rSide: 0.015 },
        { x: 0.166, y: 0.064, rTop: 0.017, rBot: 0.024, rSide: 0.016 }, // jowl
        { x: 0.175, y: 0.038, rTop: 0.012, rBot: 0.014, rSide: 0.011 }, // nasal bridge
        { x: 0.178, y: 0.018, rTop: 0.01, rBot: 0.01, rSide: 0.01 },    // grazing muzzle near grass!
      ]
    : [
        { x: 0.126, y: 0.236, rTop: 0.018, rBot: 0.019, rSide: 0.015 }, // poll
        { x: 0.144, y: 0.228, rTop: 0.017, rBot: 0.025, rSide: 0.016 }, // broad cheek/jowl
        { x: 0.168, y: 0.208, rTop: 0.012, rBot: 0.014, rSide: 0.011 }, // nasal bridge
        { x: 0.184, y: 0.194, rTop: 0.01, rBot: 0.01, rSide: 0.01 },    // soft muzzle
      ];
  horse.add(shadowMesh(tracker.trackGeo(paintCoat(buildAnatomicalLoft(headStations, 10))), bodyMat));

  // Twin pointed ears atop poll
  const earGeo = tracker.trackGeo(paintCoat(new THREE.ConeGeometry(0.0055, 0.022, 6)));
  for (const side of [-1, 1] as const) {
    const ear = shadowMesh(earGeo, bodyMat);
    if (isGrazing) {
      ear.position.set(0.156, 0.095, side * 0.011);
      ear.rotation.set(side * 0.2, 0, -0.55);
    } else {
      ear.position.set(0.132, 0.252, side * 0.011);
      ear.rotation.set(side * 0.18, 0, -0.2);
    }
    horse.add(ear);
  }

  // 3. Flowing Contrasting Horsehair Mane & Sweeping Curved Tail
  const manePts = isGrazing
    ? [
        { x: 0.068, y: 0.192, z: 0, r: 0.009, rSide: 0.006 },
        { x: 0.108, y: 0.162, z: 0, r: 0.012, rSide: 0.007 },
        { x: 0.146, y: 0.114, z: 0, r: 0.01, rSide: 0.006 },
        { x: 0.162, y: 0.088, z: 0, r: 0.006, rSide: 0.004 },
      ]
    : [
        { x: 0.062, y: 0.192, z: 0, r: 0.009, rSide: 0.006 },
        { x: 0.084, y: 0.214, z: 0, r: 0.012, rSide: 0.007 },
        { x: 0.11, y: 0.238, z: 0, r: 0.011, rSide: 0.006 },
        { x: 0.134, y: 0.246, z: 0, r: 0.006, rSide: 0.004 },
      ];
  horse.add(shadowMesh(tracker.trackGeo(buildLimbLoft(manePts, 7)), maneMat));

  const tailPts = [
    { x: -0.092, y: 0.142, z: 0, r: 0.01, rSide: 0.009 },
    { x: -0.114, y: 0.124, z: 0.004, r: 0.015, rSide: 0.013 },
    { x: -0.124, y: 0.082, z: 0.006, r: 0.016, rSide: 0.013 },
    { x: -0.116, y: 0.042, z: 0.003, r: 0.009, rSide: 0.008 },
  ];
  horse.add(shadowMesh(tracker.trackGeo(buildLimbLoft(tailPts, 7)), maneMat));

  // 4. Four Slender Jointed Anatomical Legs in Natural Stride + Distinct Dark Hooves!
  for (const side of [-1, 1] as const) {
    const zL = side * 0.025;
    const hindOff = side === 1 ? 0.012 : -0.01;
    const foreOff = side === 1 ? -0.008 : 0.014;

    // Hind leg (muscular haunch -> forward stifle -> backward equine hock -> slender cannon -> hoof)
    const hindGeo = tracker.trackGeo(
      paintCoat(
        buildLimbLoft(
          [
            { x: -0.062, y: 0.126, z: zL * 0.9, r: 0.024, rSide: 0.019 },
            { x: -0.052 + hindOff * 0.4, y: 0.092, z: zL, r: 0.015, rSide: 0.012 },
            { x: -0.072 + hindOff * 0.7, y: 0.054, z: zL, r: 0.01, rSide: 0.009 },
            { x: -0.064 + hindOff, y: 0.014, z: zL, r: 0.007, rSide: 0.0065 },
          ],
          7
        )
      )
    );
    horse.add(shadowMesh(hindGeo, bodyMat));

    const hindHoof = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.007, 0.0095, 0.016, 7)),
      hoofMat
    );
    hindHoof.position.set(-0.062 + hindOff, 0.007, zL);
    horse.add(hindHoof);

    // Foreleg (muscular shoulder -> tapered forearm -> front knee -> slender cannon -> hoof)
    const foreGeo = tracker.trackGeo(
      paintCoat(
        buildLimbLoft(
          [
            { x: 0.058, y: 0.124, z: zL * 0.9, r: 0.021, rSide: 0.017 },
            { x: 0.06 + foreOff * 0.4, y: 0.084, z: zL, r: 0.012, rSide: 0.01 },
            { x: 0.062 + foreOff * 0.75, y: 0.048, z: zL, r: 0.009, rSide: 0.008 },
            { x: 0.06 + foreOff, y: 0.014, z: zL, r: 0.0068, rSide: 0.0065 },
          ],
          7
        )
      )
    );
    horse.add(shadowMesh(foreGeo, bodyMat));

    const foreHoof = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.0068, 0.0092, 0.016, 7)),
      hoofMat
    );
    foreHoof.position.set(0.061 + foreOff, 0.007, zL);
    horse.add(foreHoof);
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
    isSteppe ? 0x627436 : isBarley ? 0x9c6a22 : 0xb3822e
  );
  const cMid = new THREE.Color(
    isSteppe ? 0x969e4a : isBarley ? 0xd99f3a : 0xe8bc52
  );
  const cCrest = new THREE.Color(
    isSteppe ? 0xc4c06c : isBarley ? 0xf2c662 : 0xfae086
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

// ============================================================================
// 9B. Ultra-Lean Concept-Plate Micro-Storytelling Builders (#240 / #243)
// ============================================================================

/**
 * Winding cobbled / stepping-stone footpath conforming cleanly to terrain `sampleY` (zero floating!).
 */
export function addCobbledFootpath(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  points: ReadonlyArray<[number, number]>,
  width: number,
  sampleY: (x: number, z: number) => number,
  S = 1.0,
  stoneMat?: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const pathGroup = new THREE.Group();
  const mat = stoneMat ?? mats.creamLimestone;
  const rng = createSeededRng(`cobble_${points[0]?.[0] ?? 0}_${points[0]?.[1] ?? 0}`);
  const slabGeo = tracker.trackGeo(new THREE.CylinderGeometry(width * 0.48, width * 0.54, 0.018 * S, 8));

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.round(segLen / (width * 0.68)));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.4) / steps;
      const px = x0 + (x1 - x0) * t + (rng() - 0.5) * width * 0.16;
      const pz = z0 + (z1 - z0) * t + (rng() - 0.5) * width * 0.16;
      const py = sampleY(px, pz);
      const slab = shadowMesh(slabGeo, mat, false, true);
      slab.scale.set(0.85 + rng() * 0.35, 1, 0.72 + rng() * 0.34);
      slab.rotation.y = Math.atan2(z1 - z0, x1 - x0) + (rng() - 0.5) * 0.4;
      slab.position.set(px, py + 0.008 * S, pz);
      pathGroup.add(slab);
    }
  }
  parent.add(pathGroup);
  return pathGroup;
}

/**
 * Hand-laid low curving dry-stone wall embedded cleanly into terrain with beveled capstones.
 */
export function addDryStoneWall(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  points: ReadonlyArray<[number, number]>,
  height: number,
  thickness: number,
  sampleY: (x: number, z: number) => number,
  S = 1.0,
  wallMat?: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  const mat = wallMat ?? mats.northernGranite;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const my = Math.min(sampleY(x0, z0), sampleY(x1, z1), sampleY(mx, mz));
    const embed = 0.035 * S;
    const body = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(len + thickness * 0.35, height + embed, thickness)),
      mat
    );
    body.position.set(mx, my - embed + (height + embed) * 0.5, mz);
    body.rotation.y = -Math.atan2(dz, dx);
    g.add(body);

    const cap = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(len + thickness * 0.42, 0.018 * S, thickness * 1.18)),
      mats.creamLimestone
    );
    cap.position.set(mx, my + height + 0.006 * S, mz);
    cap.rotation.y = -Math.atan2(dz, dx);
    g.add(cap);
  }
  parent.add(g);
  return g;
}

/**
 * Tapered stone/brick cottage chimney crowned with soft drifting cream watercolor smoke wisps.
 */
export function addChimneyWithSmoke(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  height: number,
  S = 1.0,
  matOverride?: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const stack = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.052 * S, height, 0.052 * S)),
    matOverride ?? mats.northernGranite
  );
  stack.position.y = height * 0.5;
  g.add(stack);

  const rim = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.066 * S, 0.016 * S, 0.066 * S)),
    mats.creamLimestone
  );
  rim.position.y = height + 0.006 * S;
  g.add(rim);

  const smokeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4efe4,
      roughness: 0.95,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  for (let i = 0; i < 3; i++) {
    const r = (0.022 + i * 0.012) * S;
    const puff = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(r, 7, 6)),
      smokeMat
    );
    puff.position.set(
      (0.015 + i * 0.024) * S,
      height + (0.036 + i * 0.045) * S,
      (-0.008 - i * 0.012) * S
    );
    puff.scale.set(1.15, 0.82, 1.05);
    g.add(puff);
  }

  parent.add(g);
  return g;
}

/**
 * Delicate painted white sea-foam surf rim & green riverbank reed clusters hugging shorelines cleanly.
 */
export function addShorelineReedsAndFoam(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  points: ReadonlyArray<[number, number]>,
  waterY: number,
  S = 1.0,
  options?: { foam?: boolean; reeds?: boolean; foamWidth?: number }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  const showFoam = options?.foam ?? true;
  const showReeds = options?.reeds ?? true;
  const foamW = options?.foamWidth ?? 0.048 * S;

  if (showFoam && points.length >= 2) {
    const foamGeo = tracker.trackGeo(new THREE.CircleGeometry(foamW, 10));
    foamGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i];
      const [x1, z1] = points[i + 1];
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const count = Math.max(2, Math.round(dist / (foamW * 1.15)));
      for (let k = 0; k < count; k++) {
        const t = k / count;
        const fx = x0 + (x1 - x0) * t;
        const fz = z0 + (z1 - z0) * t;
        const puff = new THREE.Mesh(foamGeo, mats.waterFoam);
        puff.scale.set(1.25, 1, 0.65);
        puff.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        puff.position.set(fx, waterY + 0.004 * S, fz);
        g.add(puff);
      }
    }
  }

  if (showReeds) {
    const reedGeo = tracker.trackGeo(
      applyPainterlyVertexGradient(new THREE.ConeGeometry(0.01 * S, 0.095 * S, 5), {
        topHex: 0xfff8dc,
        midHex: 0xdfe8c6,
        botHex: 0x4b6254,
        seed: 4.2,
      })
    );
    for (let i = 0; i < points.length; i++) {
      const [rx, rz] = points[i];
      for (let r = 0; r < 3; r++) {
        const a = r * 2.1 + i * 1.3;
        const stalk = shadowMesh(reedGeo, mats.meadowEmerald, false, true);
        stalk.position.set(
          rx + Math.cos(a) * 0.022 * S,
          waterY + 0.036 * S,
          rz + Math.sin(a) * 0.022 * S
        );
        stalk.rotation.set(Math.sin(a) * 0.16, a, Math.cos(a) * 0.16);
        g.add(stalk);
      }
    }
  }

  parent.add(g);
  return g;
}

/**
 * Cheerful miniature storybook wildflower & clover tuft tucked at wall/cottage/tree bases.
 */
export function addWildflowerCluster(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  S = 1.0,
  flowerMat?: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const fMat = flowerMat ?? mats.blossomGold;
  const leafGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.SphereGeometry(0.026 * S, 6, 5), {
      topHex: 0xfff8de,
      midHex: 0xeaf0d4,
      botHex: 0x526b5c,
      seed: x * 17 + z * 23,
    })
  );
  const budGeo = tracker.trackGeo(new THREE.SphereGeometry(0.012 * S, 6, 5));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09 + x * 5;
    const lx = Math.cos(a) * 0.026 * S;
    const lz = Math.sin(a) * 0.026 * S;
    const lf = shadowMesh(leafGeo, mats.meadowEmerald, false, true);
    lf.scale.set(1.2, 0.55, 1.1);
    lf.position.set(lx, 0.012 * S, lz);
    g.add(lf);

    const bud = new THREE.Mesh(budGeo, fMat);
    bud.position.set(lx * 1.1, 0.026 * S, lz * 1.1);
    g.add(bud);
  }
  parent.add(g);
  return g;
}

/**
 * Handcrafted timber crates & iron-hooped oak barrels for farmyards, docks, kilns & camps.
 */
export function addCratesAndBarrels(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S = 1.0
): THREE.Group {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const crate = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.068 * S, 0.058 * S, 0.062 * S)),
    mats.oakTimber
  );
  crate.position.set(-0.036 * S, 0.029 * S, 0);
  g.add(crate);

  const barrelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.024 * S, 0.026 * S, 0.064 * S, 10));
  for (const [bx, bz] of [
    [0.038, -0.014],
    [0.022, 0.034],
  ] as const) {
    const b = shadowMesh(barrelGeo, mats.darkTimber);
    b.position.set(bx * S, 0.032 * S, bz * S);
    g.add(b);
  }

  parent.add(g);
  return g;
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
  sampleY: (x: number, z: number) => number,
  neighbors?: HexNeighborEdgeInfo
): void {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const rng = createSeededRng(`full_circle_rim_${sceneId}`);
  const rimGroup = new THREE.Group();
  rimGroup.name = `FullCircleRim_${sceneId}`;

  const hasRimPlaque = terrain !== 'desert';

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

    // Keep front-south inner rim bronze nameplate pocket clear (plaque box |x|<0.314, z in 1.38..1.76
    // plus ~0.18 S canopy/boulder radius margin so zero rim leaves/rocks clip the bronze plaque!)
    if (
      hasRimPlaque &&
      Math.abs(px) < 0.52 * S &&
      pz > 1.14 * S &&
      pz < 1.92 * S
    ) {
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

  // Organic Edge-Knitting Micro-Foliage (matching Forest/Pasture seams) & Tiny Transition Pebbles
  // along contrasting biome contours (#332/#346) — strictly clear of vertices (>=0.68), roads (>=0.19), fluids & plaques!
  if (
    neighbors?.edgeNeighborSceneIds &&
    neighbors.edgeNeighborSceneIds.length === 6
  ) {
    const apothem = hexRadius * (Math.sqrt(3) * 0.5);
    const isSelfLush = terrain === 'forest' || terrain === 'pasture';
    for (let e = 0; e < 6; e++) {
      const nId = neighbors.edgeNeighborSceneIds[e];
      if (!nId) continue;
      const a0 = Math.PI / 6 + e * (Math.PI / 3);
      const a1 = a0 + Math.PI / 3;
      const x0 = Math.cos(a0) * hexRadius;
      const z0 = Math.sin(a0) * hexRadius;
      const x1 = Math.cos(a1) * hexRadius;
      const z1 = Math.sin(a1) * hexRadius;
      const aMid = HEX_EDGE_OUTWARD_ANGLES[e];
      const nx = Math.cos(aMid);
      const nz = Math.sin(aMid);

      if (isSelfLush && FOREST_OR_PASTURE_SCENES.has(nId)) {
        for (const fracAlong of [0.36, 0.5, 0.64]) {
          const inset = (0.11 + rng() * 0.05) * apothem; // ~0.21..0.30 inward from road centerline (> 0.14!)
          const ex = x0 + (x1 - x0) * fracAlong - nx * inset;
          const ez = z0 + (z1 - z0) * fracAlong - nz * inset;
          if (
            hasRimPlaque &&
            Math.abs(ex) < 0.52 * S &&
            ez > 1.14 * S &&
            ez < 1.92 * S
          ) {
            continue;
          }
          if (isNearFluid(ex, ez, 0.18 * S)) continue;
          const ey = sampleY(ex, ez);
          if (terrain === 'forest') {
            const knitMat = isAutumn
              ? mats.autumnGold
              : isSnowy
              ? mats.pineDark
              : mats.cedarLush;
            addOrganicShrub(
              rimGroup,
              tracker,
              ex,
              ey,
              ez,
              (0.62 + rng() * 0.24) * S,
              knitMat
            );
          } else {
            const knitMat =
              sceneId === 'dothraki_sea' || sceneId === 'lhazar_lamb_valleys'
                ? mats.steppeGrass
                : mats.meadowEmerald;
            addOrganicShrub(
              rimGroup,
              tracker,
              ex,
              ey,
              ez,
              (0.54 + rng() * 0.22) * S,
              knitMat,
              mats.blossomGold
            );
          }
        }
      } else {
        // Contrasting biome contour: scatter 2 subtle weathered transition pebbles hugging the scalloped edge
        for (const fracAlong of [0.34, 0.66]) {
          const inset = (0.12 + rng() * 0.04) * apothem;
          const ex = x0 + (x1 - x0) * fracAlong - nx * inset;
          const ez = z0 + (z1 - z0) * fracAlong - nz * inset;
          if (
            hasRimPlaque &&
            Math.abs(ex) < 0.52 * S &&
            ez > 1.14 * S &&
            ez < 1.92 * S
          ) {
            continue;
          }
          if (isNearFluid(ex, ez, 0.18 * S)) continue;
          const ey = sampleY(ex, ez);
          const pebbleMat = isSnowy
            ? mats.frostBoulder
            : isVolcanic
            ? mats.charredBasalt
            : isArid
            ? mats.dornishAdobe
            : mats.northernGranite;
          const pebbleR = (0.044 + rng() * 0.016) * S;
          const pebble = shadowMesh(
            tracker.trackGeo(new THREE.IcosahedronGeometry(pebbleR, 0)),
            pebbleMat,
            false,
            true
          );
          pebble.scale.set(1.22, 0.56, 0.94);
          pebble.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
          pebble.position.set(ex, ey + pebbleR * 0.24, ez);
          rimGroup.add(pebble);
        }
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

    // Keep EVERY bucket 100% indexed so a single non-indexed rock/roof NEVER forces
    // indexed meshes in the same bucket to explode 3x via .toNonIndexed()!
    const geos: THREE.BufferGeometry[] = [];

    for (const entry of bucket.entries) {
      const srcGeo = entry.mesh.geometry;
      const rawGeo = srcGeo.clone();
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
      if (!rawGeo.index) {
        const idxArr =
          posCount <= 65535
            ? new Uint16Array(posCount)
            : new Uint32Array(posCount);
        for (let k = 0; k < posCount; k++) idxArr[k] = k;
        rawGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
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

