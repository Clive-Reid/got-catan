/**
 * Seamless Cross-Hex World Connections & Organic Non-Hexagonal Island Coastlines (`worldConnections.ts`)
 * Implements all 6 Concept Sheet 08 living-continent integrations dynamically for ANY randomized
 * 4P (`standard_19`), 6P (`extended_30`), or 8P (`grand_37`) board:
 *  1. Continuous Cross-Hex Flowing Rivers + Bifurcated Sandy Estuarine Deltas
 *  2. Continuous Cross-Hex Braided Country Roads (Bronze Horse Gate Godsway + Regional Trails + Harbor Access Roads)
 *  3. Truly Non-Hexagonal Organic Island Coastlines (Golden Crescent Cove Beaches, Stratified Sea-Cliffs,
 *     Translucent Pale-Jade Shallow Cove Water Shelf, Animated White Wave-Curl Arcs & Offshore Sea-Stacks)
 *  4. Cross-Hex Woodland Canopy Bridges (`forest <-> forest`)
 *  5. Cross-Hex Mountain Ridge Spurs (`mountains <-> mountains/hills`)
 *  6. Cross-Hex Pastoral Hedgerows & Mossy Dry-Stone Farm Walls (`pasture <-> fields/pasture`)
 *
 * Strictly <= 1.25 MB total GPU Geo RAM across 37 hexes, 0 `transmission > 0`, 0 Harbor/Vertex/Road collisions.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BoardTopology,
  EdgeTopologyNode,
  HarborSlotTopology,
  HexTile,
  LightingTheme,
  SceneId,
  TerrainType,
} from '../../../shared';
import {
  applyPainterlyStyle,
  createFlowingRiverRibbon,
  createFlowingWaterMaterial,
  createHexTerrainHeightSampler,
  createSeededRng,
  DisposableTracker,
  fbm2D,
  getSharedCoastalSkirtMaterial,
  getSharedHexMaterials,
  SCENE_GROUND_HEX,
  shadowMesh,
  updateFlowingWaterUniforms,
} from './materials';

export interface WorldConnectionsHandle {
  group: THREE.Group;
  update(elapsedSec: number): void;
  dispose(): void;
}

const sharedWorldTimeUniform = { value: 0 };
const sharedWorldNightUniform = { value: 0 };

export function setWorldConnectionsTheme(theme: LightingTheme): void {
  sharedWorldNightUniform.value = theme === 'obsidian-night' ? 1 : 0;
}

const noopRaycast = (): void => {};

function smoothstep01(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function distPointToSeg2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-10) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function ensureIndexed(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!geo.index) {
    const arr = count <= 65535 ? new Uint16Array(count) : new Uint32Array(count);
    for (let i = 0; i < count; i++) arr[i] = i;
    geo.setIndex(new THREE.BufferAttribute(arr, 1));
  }
  return geo;
}

function mergeIndexedBucket(
  geos: THREE.BufferGeometry[],
  hasColor: boolean
): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const cleaned: THREE.BufferGeometry[] = [];
  for (const g of geos) {
    ensureIndexed(g);
    if (hasColor && !g.attributes.color) {
      const n = g.attributes.position.count;
      const c = new Float32Array(n * 3).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(hasColor && k === 'color')) {
        g.deleteAttribute(k);
      }
    }
    cleaned.push(g);
  }
  const merged = mergeGeometries(cleaned, false);
  for (const g of cleaned) g.dispose();
  return merged;
}

// ============================================================================
// 1. Shared Cached Shaders & Textures (Zero Per-Board Bloat!)
// ============================================================================

let cachedCountryPathTex: THREE.CanvasTexture | null = null;
let cachedCountryPathMat: THREE.MeshStandardMaterial | null = null;
let cachedWorldStoneMat: THREE.MeshStandardMaterial | null = null;
let cachedWorldFoliageMat: THREE.MeshStandardMaterial | null = null;
let cachedShoalWaterMat: THREE.ShaderMaterial | null = null;
let cachedDeltaPlumeMat: THREE.ShaderMaterial | null = null;

function getCountryPathMaterial(): THREE.MeshStandardMaterial {
  if (cachedCountryPathMat) return cachedCountryPathMat;
  let tex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    if (!cachedCountryPathTex) {
      const w = 256;
      const h = 96;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        const rng = createSeededRng('world_country_path_tex');
        // Softly feathered warm golden-ochre braided country lane (melts invisibly into grass/wheat/snow!)
        for (let y = 0; y < h; y++) {
          const ny = Math.abs((y / (h - 1)) * 2 - 1); // 0 center, 1 edge
          const edgeAlpha = 1 - smoothstep01(0.32, 0.96, ny);
          if (edgeAlpha <= 0.005) continue;
          // Subtle double wagon-rut shading along the braided lane
          const rut = Math.exp(-Math.pow((ny - 0.34) / 0.14, 2)) * 0.16;
          const r = Math.round(218 - rut * 42);
          const g = Math.round(194 - rut * 44);
          const b = Math.round(146 - rut * 38);
          ctx.fillStyle = `rgba(${r},${g},${b},${(edgeAlpha * 0.88).toFixed(3)})`;
          ctx.fillRect(0, y, w, 1);
        }
        // Organic warm gravel & pebble dabs inside the lane center
        for (let i = 0; i < 240; i++) {
          const px = rng() * w;
          const py = h * (0.24 + rng() * 0.52);
          const rad = 1.2 + rng() * 2.8;
          ctx.fillStyle =
            i % 3 === 0
              ? 'rgba(238, 224, 188, 0.36)'
              : i % 3 === 1
              ? 'rgba(156, 130, 92, 0.30)'
              : 'rgba(182, 166, 136, 0.32)';
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        // Soft tapered alpha feathering at both U ends so country trails melt cleanly at junctions!
        ctx.globalCompositeOperation = 'destination-in';
        const endGrad = ctx.createLinearGradient(0, 0, w, 0);
        endGrad.addColorStop(0, 'rgba(255,255,255,0)');
        endGrad.addColorStop(0.08, 'rgba(255,255,255,1)');
        endGrad.addColorStop(0.92, 'rgba(255,255,255,1)');
        endGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = endGrad;
        ctx.fillRect(0, 0, w, h);

        cachedCountryPathTex = new THREE.CanvasTexture(canvas);
        cachedCountryPathTex.colorSpace = THREE.SRGBColorSpace;
        cachedCountryPathTex.wrapS = THREE.ClampToEdgeWrapping;
        cachedCountryPathTex.wrapT = THREE.ClampToEdgeWrapping;
        cachedCountryPathTex.anisotropy = 8;
        cachedCountryPathTex.needsUpdate = true;
      }
    }
    tex = cachedCountryPathTex;
  }

  cachedCountryPathMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: 0.94,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    envMapIntensity: 0.2,
  });
  return cachedCountryPathMat;
}

function getWorldCoastStoneMaterial(): THREE.MeshStandardMaterial {
  if (cachedWorldStoneMat) return cachedWorldStoneMat;
  const mats = getSharedHexMaterials();
  cachedWorldStoneMat = applyPainterlyStyle(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: mats.northernGranite.map,
      bumpMap: mats.northernGranite.bumpMap,
      bumpScale: 0.018,
      roughness: 0.87,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    'stone'
  );
  return cachedWorldStoneMat;
}

function getWorldFoliageMaterial(): THREE.MeshStandardMaterial {
  if (cachedWorldFoliageMat) return cachedWorldFoliageMat;
  const mats = getSharedHexMaterials();
  cachedWorldFoliageMat = applyPainterlyStyle(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: mats.cedarLush.map,
      bumpMap: mats.cedarLush.bumpMap,
      bumpScale: 0.015,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.3,
    }),
    'foliage'
  );
  return cachedWorldFoliageMat;
}

const ISLAND_SHOAL_VERT = /* glsl */ `
  attribute float aBeachMask;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vBeachMask;
  void main() {
    vUv = uv;
    vBeachMask = aBeachMask;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ISLAND_SHOAL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vBeachMask;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float n2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // vUv.y: 0 = shoreline edge, 1 = deep cerulean Narrow Sea outer fade
    float nA = n2(vWorldPos.xz * 1.15 + vec2(uTime * 0.07, -uTime * 0.05));
    float nB = n2(vWorldPos.xz * 3.1 - vec2(uTime * 0.14, uTime * 0.10));
    float organicDist = vUv.y + (nA - 0.5) * 0.18 + (nB - 0.5) * 0.07;

    // Luminous translucent pale-jade shallow cove water shelf (#68BEB8 fading organically into deep cerulean!)
    float shoalBody = smoothstep(0.96, 0.08, organicDist) * smoothstep(0.0, 0.07, vUv.y);
    float beachBoost = mix(0.46, 0.72, vBeachMask);

    // 3 delicate animated cream-white painted watercolor wave-curl arcs hugging coves & headlands
    float swell = sin(uTime * 1.35 - organicDist * 7.5 + nA * 4.2) * 0.032;
    float wDist = organicDist + swell;
    float wave1 = smoothstep(0.048, 0.0, abs(wDist - 0.13)) * 0.78;
    float wave2 = smoothstep(0.040, 0.0, abs(wDist - 0.34)) * 0.50;
    float wave3 = smoothstep(0.036, 0.0, abs(wDist - 0.58)) * 0.28;
    float waveLines = clamp((wave1 + wave2 + wave3) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(0.92, 0.65, vUv.y), 0.0, 0.86);

    float alpha = clamp(shoalBody * beachBoost * 0.58 + waveLines * 0.62, 0.0, 0.82);
    if (alpha < 0.012) discard;

    vec3 dayJade = mix(vec3(0.35, 0.67, 0.69), vec3(0.46, 0.78, 0.74), vBeachMask * 0.65 + (1.0 - organicDist) * 0.35);
    vec3 nightJade = vec3(0.14, 0.31, 0.44);
    vec3 waterCol = mix(dayJade, nightJade, uNight);

    // Subtle sunlit sandy shoal warmth right along shallow crescent beach edges
    vec3 sandGlow = mix(vec3(0.84, 0.82, 0.66), vec3(0.28, 0.42, 0.52), uNight);
    waterCol = mix(waterCol, sandGlow, smoothstep(0.22, 0.02, organicDist) * vBeachMask * 0.38);

    vec3 foamCol = mix(vec3(0.96, 0.95, 0.90), vec3(0.62, 0.78, 0.88), uNight);
    vec3 col = mix(waterCol, foamCol, clamp(waveLines * 1.15, 0.0, 1.0));

    // Gentle watercolor paper grain
    col *= 0.97 + (nB - 0.5) * 0.06;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function getIslandShoalWaterMaterial(): THREE.ShaderMaterial {
  if (cachedShoalWaterMat) return cachedShoalWaterMat;
  cachedShoalWaterMat = new THREE.ShaderMaterial({
    vertexShader: ISLAND_SHOAL_VERT,
    fragmentShader: ISLAND_SHOAL_FRAG,
    uniforms: {
      uTime: sharedWorldTimeUniform,
      uNight: sharedWorldNightUniform,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  cachedShoalWaterMat.customProgramCacheKey = () => 'island_shoal_water_v1';
  return cachedShoalWaterMat;
}

const DELTA_PLUME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vBeachMask;
  void main() {
    float r = length((vUv - vec2(0.5, 0.15)) * vec2(1.4, 1.15));
    float ripple = sin(r * 16.0 - uTime * 2.1) * 0.5 + 0.5;
    float plume = smoothstep(0.92, 0.05, r) * smoothstep(0.0, 0.16, vUv.y);
    float foam = smoothstep(0.62, 0.94, ripple) * smoothstep(0.75, 0.18, r) * 0.34;
    float alpha = clamp(plume * 0.62 + foam * 0.45, 0.0, 0.76);
    if (alpha < 0.015) discard;
    vec3 dayCol = mix(vec3(0.42, 0.76, 0.76), vec3(0.95, 0.94, 0.88), foam);
    vec3 nightCol = mix(vec3(0.18, 0.38, 0.52), vec3(0.58, 0.74, 0.86), foam);
    gl_FragColor = vec4(mix(dayCol, nightCol, uNight), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function getDeltaPlumeMaterial(): THREE.ShaderMaterial {
  if (cachedDeltaPlumeMat) return cachedDeltaPlumeMat;
  cachedDeltaPlumeMat = new THREE.ShaderMaterial({
    vertexShader: ISLAND_SHOAL_VERT,
    fragmentShader: DELTA_PLUME_FRAG,
    uniforms: {
      uTime: sharedWorldTimeUniform,
      uNight: sharedWorldNightUniform,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  cachedDeltaPlumeMat.customProgramCacheKey = () => 'estuarine_delta_plume_v1';
  return cachedDeltaPlumeMat;
}

// ============================================================================
// 2. Local Scene Anchor Registries (Rivers & Country Roads)
// ============================================================================

const RIVER_HEX_ANCHORS: Partial<Record<SceneId, ReadonlyArray<readonly [number, number]>>> = {
  vale_alyssas_tears: [[0.02, 0.04], [-0.12, 0.48]],
  riverrun_watermills: [[0.0, -1.36], [-0.94, 0.64], [0.94, 0.64]],
  kingswood_hunt: [[-1.42, -0.17], [1.4, 0.29]],
  rainwood_stormlands: [[0.28, -0.76], [0.74, 0.56]],
  whispering_wood: [[-0.36, -1.38], [1.08, 0.86]],
  tumbleton_market: [[-0.86, -0.76], [0.94, 0.64]],
  lhazar_lamb_valleys: [[-0.8, 0.54], [0.8, -0.52]],
};

const PATH_HEX_ANCHORS: Partial<Record<SceneId, ReadonlyArray<readonly [number, number]>>> = {
  // Hero Horse Gate Godsway: both north & south exits passing directly between the Twin Bronze Stallions!
  dothraki_sea: [[-0.36, -0.86], [0.18, 1.12]],
  reach_goldengrove: [[-0.68, 0.72], [0.64, -0.62]],
  arbor_terraces: [[0.38, 0.88], [-0.72, -0.44]],
  blackwater_granaries: [[0.64, 0.74], [-0.66, -0.56]],
  dorne_princes_pass: [[-0.18, 0.94], [0.26, -0.86]],
  whispering_wood: [[-0.68, -0.22], [0.76, 0.14]],
  tumbleton_market: [[-0.64, 0.62], [0.58, -0.66]],
  horn_hill_downs: [[0.66, 0.56], [-0.66, -0.54]],
  haunted_forest: [[-0.28, 0.92], [0.56, -0.68]],
  deepwood_motte: [[0.48, 0.86], [-0.72, -0.52]],
  highgarden_meadows: [[0.0, -0.94], [0.84, 0.44]],
  vale_alyssas_tears: [[0.48, 0.64], [0.86, 0.14]],
  castle_darry_plowlands: [[-0.62, 0.66], [0.64, -0.58]],
  kingswood_hunt: [[0.52, -0.72], [-0.56, 0.78]],
};

function getCoastalStyleForHex(
  terrain: TerrainType,
  sceneId: SceneId
): { isSandyBeach: boolean; topCol: number; cliffCol: number; beachCol: number; wetCol: number } {
  if (
    sceneId === 'lands_of_always_winter' ||
    sceneId === 'the_wall_castle_black' ||
    sceneId === 'haunted_forest' ||
    sceneId === 'eyrie_giants_lance'
  ) {
    return {
      isSandyBeach: false,
      topCol: 0xd0e6f2,
      cliffCol: 0x8eb8d0,
      beachCol: 0xc2dce8,
      wetCol: 0x567f9a,
    };
  }
  if (
    sceneId === 'dragonstone_obsidian' ||
    sceneId === 'old_valyria_volcanoes' ||
    sceneId === 'great_wyk_iron_crags'
  ) {
    return {
      isSandyBeach: false,
      topCol: 0x6c7482,
      cliffCol: 0x4f5664,
      beachCol: 0x747068,
      wetCol: 0x363c48,
    };
  }
  if (sceneId === 'tarth_sapphire_downs') {
    return {
      isSandyBeach: true,
      topCol: 0x9ab078,
      cliffCol: 0xd2dadf,
      beachCol: 0xead8ab,
      wetCol: 0xa09676,
    };
  }
  if (sceneId === 'casterly_rock_mines' || sceneId === 'golden_tooth_mines') {
    return {
      isSandyBeach: true,
      topCol: 0xc8b27c,
      cliffCol: 0xb2986a,
      beachCol: 0xe6d29e,
      wetCol: 0x8b7b5a,
    };
  }
  if (
    terrain === 'fields' ||
    sceneId === 'dorne_princes_pass' ||
    sceneId === 'red_waste_vaes_tolorro' ||
    sceneId === 'sunspear_water_gardens' ||
    sceneId === 'astapor_red_pyramids' ||
    sceneId === 'meereen_great_pyramid'
  ) {
    return {
      isSandyBeach: true,
      topCol: SCENE_GROUND_HEX[sceneId].upper,
      cliffCol: 0xc7a876,
      beachCol: 0xf1dfa6,
      wetCol: 0xa6926a,
    };
  }
  if (terrain === 'hills') {
    return {
      isSandyBeach: true,
      topCol: 0xc47e5a,
      cliffCol: 0xa46248,
      beachCol: 0xe8ce9a,
      wetCol: 0x7a5040,
    };
  }
  // Forest & Pasture: stratified mossy limestone cliffs cradling sunlit golden sandy crescent beaches!
  return {
    isSandyBeach: true,
    topCol: SCENE_GROUND_HEX[sceneId].upper,
    cliffCol: 0xb6ac96,
    beachCol: 0xf0dda4,
    wetCol: 0x7f7968,
  };
}

// ============================================================================
// 3. Helper Geometry Builders (Indexed & Ready to Batch-Merge!)
// ============================================================================

function buildFeatheredPathRibbonGeo(
  curve: THREE.CatmullRomCurve3,
  width: number,
  segments: number,
  samplePathY: (wx: number, wz: number) => number,
  detourPoint?: (wx: number, wz: number, extraPad: number) => [number, number]
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const centerPts: Array<[number, number]> = [];
  const pt = new THREE.Vector3();
  const extraPad = width * 0.62;
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, pt);
    if (detourPoint) {
      centerPts.push(detourPoint(pt.x, pt.z, extraPad));
    } else {
      centerPts.push([pt.x, pt.z]);
    }
  }
  // One gentle smoothing pass on detoured interior samples while re-enforcing strict plaque avoidance
  if (detourPoint && segments >= 4) {
    for (let i = 1; i < segments; i++) {
      const sx = centerPts[i - 1][0] * 0.25 + centerPts[i][0] * 0.5 + centerPts[i + 1][0] * 0.25;
      const sz = centerPts[i - 1][1] * 0.25 + centerPts[i][1] * 0.5 + centerPts[i + 1][1] * 0.25;
      centerPts[i] = detourPoint(sx, sz, extraPad);
    }
  }

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const [cx, cz] = centerPts[i];
    const [px, pz] = centerPts[Math.max(0, i - 1)];
    const [nx, nz] = centerPts[Math.min(segments, i + 1)];
    const tx = nx - px;
    const tz = nz - pz;
    const tLen = Math.hypot(tx, tz) || 1;
    const sx = -tz / tLen;
    const sz = tx / tLen;

    const taper = Math.min(1, Math.min(t / 0.14, (1 - t) / 0.14) * 0.45 + 0.55);
    const hw = width * 0.5 * taper;
    let lx = cx - sx * hw;
    let lz = cz - sz * hw;
    let rx = cx + sx * hw;
    let rz = cz + sz * hw;
    if (detourPoint) {
      [lx, lz] = detourPoint(lx, lz, 0.04);
      [rx, rz] = detourPoint(rx, rz, 0.04);
    }
    const yL = samplePathY(lx, lz);
    const yR = samplePathY(rx, rz);
    positions.push(lx, yL, lz);
    positions.push(rx, yR, rz);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(t, 0, t, 1);

    if (i < segments) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2);
      indices.push(b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSeaStackGeo(
  cx: number,
  cz: number,
  baseY: number,
  rx: number,
  height: number,
  rz: number,
  yaw: number,
  baseColHex: number,
  topColHex: number
): THREE.BufferGeometry {
  const geo = ensureIndexed(new THREE.CylinderGeometry(rx * 0.34, rx, height, 7, 3));
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cBot = new THREE.Color(baseColHex).multiplyScalar(0.76);
  const cMid = new THREE.Color(baseColHex);
  const cTop = new THREE.Color(topColHex);
  const tmp = new THREE.Color();
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  for (let i = 0; i < pos.count; i++) {
    let lx = pos.getX(i);
    const ly = pos.getY(i);
    let lz = pos.getZ(i) * (rz / Math.max(0.001, rx));
    const tY = (ly + height * 0.5) / Math.max(0.001, height);
    // Organic jagged coastal crag facets
    const ang = Math.atan2(lz, lx);
    const crag = 0.84 + 0.24 * Math.sin(ang * 3 + yaw) + 0.14 * Math.cos(ang * 5 - tY * 4.2);
    lx *= crag;
    lz *= crag;
    const wx = cx + lx * cosY - lz * sinY;
    const wz = cz + lx * sinY + lz * cosY;
    pos.setXYZ(i, wx, baseY + ly + height * 0.5, wz);

    tmp.copy(cBot).lerp(cMid, smoothstep01(0.0, 0.55, tY));
    if (tY > 0.72) tmp.lerp(cTop, smoothstep01(0.72, 1.0, tY));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildSandbarIsletGeo(
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  yaw: number,
  peakY: number
): THREE.BufferGeometry {
  const geo = ensureIndexed(new THREE.CylinderGeometry(rx * 0.42, rx, 0.15, 10, 2));
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cWet = new THREE.Color(0xb6a47c);
  const cDry = new THREE.Color(0xedd9a6);
  const tmp = new THREE.Color();
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  for (let i = 0; i < pos.count; i++) {
    let lx = pos.getX(i);
    const ly = pos.getY(i);
    let lz = pos.getZ(i) * (rz / Math.max(0.001, rx));
    const ang = Math.atan2(lz, lx);
    const wave = 0.88 + 0.16 * Math.sin(ang * 2 + yaw * 1.5);
    lx *= wave;
    lz *= wave;
    const tY = (ly + 0.075) / 0.15;
    const wx = cx + lx * cosY - lz * sinY;
    const wz = cz + lx * sinY + lz * cosY;
    const wy = -0.155 + tY * (peakY + 0.155);
    pos.setXYZ(i, wx, wy, wz);
    tmp.copy(cWet).lerp(cDry, smoothstep01(0.25, 0.9, tY));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildFoamCollarGeo(
  cx: number,
  cz: number,
  rxIn: number,
  rzIn: number,
  rxOut: number,
  rzOut: number,
  yaw: number,
  y: number
): THREE.BufferGeometry {
  const segs = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const beachMask: number[] = [];
  const indices: number[] = [];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  for (let s = 0; s <= segs; s++) {
    const a = (s / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ix = ca * rxIn;
    const iz = sa * rzIn;
    const ox = ca * rxOut;
    const oz = sa * rzOut;
    positions.push(cx + ix * cosY - iz * sinY, y, cz + ix * sinY + iz * cosY);
    uvs.push(s / segs, 0.05);
    beachMask.push(0.8);
    positions.push(cx + ox * cosY - oz * sinY, y, cz + ox * sinY + oz * cosY);
    uvs.push(s / segs, 0.92);
    beachMask.push(0.8);
    if (s < segs) {
      const b = s * 2;
      indices.push(b, b + 2, b + 1);
      indices.push(b + 2, b + 3, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aBeachMask', new THREE.Float32BufferAttribute(beachMask, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMiniBillowTreePart(
  x: number,
  y: number,
  z: number,
  scale: number,
  isPine: boolean,
  crownColHex: number
): { trunk: THREE.BufferGeometry; foliage: THREE.BufferGeometry } {
  const trunkH = (isPine ? 0.16 : 0.14) * scale;
  const trunk = ensureIndexed(
    new THREE.CylinderGeometry(0.018 * scale, 0.028 * scale, trunkH, 5)
  );
  trunk.translate(x, y + trunkH * 0.45, z);

  const cTop = new THREE.Color(crownColHex).lerp(new THREE.Color(0xeef4b8), 0.28);
  const cBot = new THREE.Color(crownColHex).multiplyScalar(0.72);
  const tmp = new THREE.Color();

  const canopy = ensureIndexed(
    isPine
      ? new THREE.ConeGeometry(0.115 * scale, 0.29 * scale, 7, 2)
      : new THREE.IcosahedronGeometry(0.115 * scale, 1)
  );
  if (!isPine) canopy.scale(1.12, 0.92, 1.08);
  const cy = y + (isPine ? 0.21 : 0.19) * scale;
  canopy.translate(x, cy, z);

  const pos = canopy.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - (cy - 0.12 * scale)) / (0.26 * scale)));
    tmp.copy(cBot).lerp(cTop, t);
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  canopy.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return { trunk, foliage: canopy };
}

// ============================================================================
// 4. Main Builder: `buildBoardWorldConnections(hexes, topology)`
// ============================================================================

export function buildBoardWorldConnections(
  hexes: HexTile[] | Record<string, HexTile>,
  topology: BoardTopology
): WorldConnectionsHandle {
  const tracker = new DisposableTracker();
  const group = new THREE.Group();
  group.name = `BoardWorldConnections_${topology.mapPreset}`;
  const mats = getSharedHexMaterials();
  const S = topology.hexRadius / 2.2;
  const R = topology.hexRadius;
  const hexList = Array.isArray(hexes) ? hexes : Object.values(hexes);

  const tileById = new Map<string, HexTile>();
  for (const t of hexList) tileById.set(t.id, t);

  const seedStr = hexList.map((h) => h.sceneId.slice(0, 3)).join('_');
  const rng = createSeededRng(`world_conn_${topology.mapPreset}_${seedStr}`);

  // Build fast Harbor exclusion lookups
  const harborEdgeIds = new Set<string>();
  const harborSlots: HarborSlotTopology[] = topology.harborSlots ?? [];
  for (const hs of harborSlots) {
    harborEdgeIds.add(hs.coastalEdgeId);
  }

  // Interior edges & coastal edges lookup
  const interiorEdges: EdgeTopologyNode[] = [];
  const coastalEdges: EdgeTopologyNode[] = [];
  for (const edge of topology.edges) {
    if (edge.isCoastal) coastalEdges.push(edge);
    else interiorEdges.push(edge);
  }

  // Track routed river line segments so foliage/walls/spurs never spawn in rivers
  const riverSegments: Array<[number, number, number, number]> = [];

  // Global collision guard ensuring 0 collisions with Vertices, Roads, Plaques, Hex Landmarks, Harbors, or Rivers!
  const isClearOfPlaques = (wx: number, wz: number, pad = 0.08): boolean => {
    for (const hNode of topology.hexes) {
      const tile = tileById.get(hNode.id);
      if (!tile || tile.terrain === 'desert') continue;
      const lx = wx - hNode.center.x;
      const lz = wz - hNode.center.z;
      if (
        Math.abs(lx) < (0.42 + pad) * S &&
        lz > (1.26 - pad) * S &&
        lz < (1.88 + pad) * S
      ) {
        return false;
      }
    }
    return true;
  };

  const isClearOfHarbors = (wx: number, wz: number, margin = 2.35): boolean => {
    for (const hs of harborSlots) {
      if (Math.hypot(wx - hs.oceanPos.x, wz - hs.oceanPos.z) < margin * S) {
        return false;
      }
      if (Math.hypot(wx - hs.edgeMidpoint.x, wz - hs.edgeMidpoint.z) < (margin - 0.15) * S) {
        return false;
      }
    }
    return true;
  };

  const isSafeForBoundaryProp = (
    wx: number,
    wz: number,
    minVertexClear = 0.48,
    minEdgeClear = 0.22
  ): boolean => {
    for (const vNode of topology.vertices) {
      if (Math.hypot(wx - vNode.pos.x, wz - vNode.pos.z) < minVertexClear * S) {
        return false;
      }
    }
    for (const eNode of topology.edges) {
      const v0 = topology.vertexById[eNode.vertexIds[0]];
      const v1 = topology.vertexById[eNode.vertexIds[1]];
      if (!v0 || !v1) continue;
      if (distPointToSeg2D(wx, wz, v0.pos.x, v0.pos.z, v1.pos.x, v1.pos.z) < minEdgeClear * S) {
        return false;
      }
    }
    for (const hNode of topology.hexes) {
      if (Math.hypot(wx - hNode.center.x, wz - hNode.center.z) < 1.24 * S) {
        return false;
      }
    }
    if (!isClearOfPlaques(wx, wz, 0.1)) return false;
    for (const [ax, az, bx, bz] of riverSegments) {
      if (distPointToSeg2D(wx, wz, ax, az, bx, bz) < 0.24 * S) return false;
    }
    return true;
  };

  // Safe nudge around ALL non-desert hexes' Front-Rim Bronze Plaques (guaranteed 0 plaque grazing!)
  const nonDesertCenters: Array<{ x: number; z: number }> = [];
  for (const hNode of topology.hexes) {
    const tile = tileById.get(hNode.id);
    if (tile && tile.terrain !== 'desert') nonDesertCenters.push(hNode.center);
  }

  const detourPointAroundAllPlaques = (
    px: number,
    pz: number,
    extraPad = 0.06 * S
  ): [number, number] => {
    let x = px;
    let z = pz;
    const halfW = 0.42 * S + extraPad;
    const zMin = 1.28 * S - extraPad;
    const zMax = 1.84 * S + extraPad;
    for (const c of nonDesertCenters) {
      const lx = x - c.x;
      const lz = z - c.z;
      if (Math.abs(lx) < halfW && lz > zMin && lz < zMax) {
        const dNorth = lz - zMin;
        const dSouth = zMax - lz;
        const dSide = halfW - Math.abs(lx);
        if (dNorth <= dSide && dNorth <= dSouth) {
          z = c.z + zMin - 0.02 * S;
        } else if (dSouth < dSide && dSouth < dNorth) {
          z = c.z + zMax + 0.02 * S;
        } else {
          const sign = lx >= 0 ? 1 : -1;
          x = c.x + sign * (halfW + 0.02 * S);
        }
      }
    }
    return [x, z];
  };

  const detourAroundPlaque = (
    px: number,
    pz: number,
    _hexCenter?: { x: number; z: number }
  ): [number, number] => detourPointAroundAllPlaques(px, pz, 0.14 * S);

  // Exact sculpted board terrain height sampler so cross-hex country paths & rivers ride smoothly
  // over rolling hex relief (e.g. dothraki_sea steppe!) and taper cleanly to edge height at seams!
  const terrainSamplers = topology.hexes.map((hNode) => {
    const tile = tileById.get(hNode.id);
    return {
      cx: hNode.center.x,
      cz: hNode.center.z,
      sampleY: tile
        ? createHexTerrainHeightSampler(tile.terrain, tile.sceneId, R)
        : () => 0.045,
    };
  });

  const sampleBoardTerrainY = (wx: number, wz: number): number => {
    let best = terrainSamplers[0];
    let bestD2 = Infinity;
    for (const entry of terrainSamplers) {
      const dx = wx - entry.cx;
      const dz = wz - entry.cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = entry;
      }
    }
    if (!best) return 0.045;
    return best.sampleY(wx - best.cx, wz - best.cz);
  };

  const distToNearestEdge = (wx: number, wz: number): number => {
    let best = Infinity;
    for (const e of topology.edges) {
      const v0 = topology.vertexById[e.vertexIds[0]].pos;
      const v1 = topology.vertexById[e.vertexIds[1]].pos;
      const d = distPointToSeg2D(wx, wz, v0.x, v0.z, v1.x, v1.z);
      if (d < best) best = d;
    }
    return best;
  };

  // Country roads lift +0.015 S over hex interior hills (matching dothraki_sea Godsway +0.014 S!)
  // and gently kiss y = 0.0472 right along shared hex seams so player Kingsroads (0.0495) sit cleanly on top!
  const sampleWorldPathY = (wx: number, wz: number): number => {
    const baseY = sampleBoardTerrainY(wx, wz);
    const edgeDist = distToNearestEdge(wx, wz);
    const interiorFactor = smoothstep01(0.08 * S, 0.36 * S, edgeDist);
    return baseY + (0.0022 + interiorFactor * 0.0135) * S;
  };

  const sampleWorldRiverY = (wx: number, wz: number): number => {
    const baseY = sampleBoardTerrainY(wx, wz);
    const edgeDist = distToNearestEdge(wx, wz);
    const interiorFactor = smoothstep01(0.06 * S, 0.30 * S, edgeDist);
    return baseY + (0.0035 + interiorFactor * 0.0125) * S;
  };

  // Shared merged static geometry buckets (ultra-lean draw calls & GPU RAM!)
  const coastStoneGeos: THREE.BufferGeometry[] = [];
  const sandbarGeos: THREE.BufferGeometry[] = [];
  const shoalFoamGeos: THREE.BufferGeometry[] = [];
  const deltaPlumeGeos: THREE.BufferGeometry[] = [];
  const pathRibbonGeos: THREE.BufferGeometry[] = [];
  const woodTrunkGeos: THREE.BufferGeometry[] = [];
  const foliageCanopyGeos: THREE.BufferGeometry[] = [];
  const spurRockGeos: THREE.BufferGeometry[] = [];
  const wallStoneGeos: THREE.BufferGeometry[] = [];
  const hayBaleGeos: THREE.BufferGeometry[] = [];

  // =========================================================================
  // SUBSYSTEM 1: CONTINUOUS CROSS-HEX FLOWING RIVERS + SANDY ESTUARINE DELTAS
  // =========================================================================
  const riverMat = createFlowingWaterMaterial('river');
  const riverGroup = new THREE.Group();
  riverGroup.name = 'WorldRivers';
  group.add(riverGroup);

  const riverHexIds = new Set<string>();
  for (const hNode of topology.hexes) {
    const tile = tileById.get(hNode.id);
    if (tile && RIVER_HEX_ANCHORS[tile.sceneId]) {
      riverHexIds.add(hNode.id);
    }
  }

  const getClosestAnchorWorld = (
    hexId: string,
    targetX: number,
    targetZ: number
  ): [number, number] => {
    const hNode = topology.hexById[hexId];
    const tile = tileById.get(hexId);
    const anchors = tile ? RIVER_HEX_ANCHORS[tile.sceneId] : undefined;
    if (!hNode || !anchors || anchors.length === 0) {
      return [hNode?.center.x ?? 0, hNode?.center.z ?? 0];
    }
    let best: [number, number] = [
      hNode.center.x + anchors[0][0] * S,
      hNode.center.z + anchors[0][1] * S,
    ];
    let bestD = Infinity;
    for (const [ax, az] of anchors) {
      const wx = hNode.center.x + ax * S;
      const wz = hNode.center.z + az * S;
      const d = Math.hypot(wx - targetX, wz - targetZ);
      if (d < bestD) {
        bestD = d;
        best = [wx, wz];
      }
    }
    return best;
  };

  const addRiverChannel = (
    pts: Array<[number, number, number]>,
    width: number,
    segments: number,
    followInlandTerrain = true
  ) => {
    const rawCurve = new THREE.CatmullRomCurve3(
      pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    // Resample & strictly detour EVERY centerline sample around ALL Front-Rim Bronze Plaques!
    const extraPad = width * 0.65;
    const sampledVecs: THREE.Vector3[] = [];
    const tmpP = new THREE.Vector3();
    const sampleCount = Math.max(6, Math.min(segments, 14));
    for (let i = 0; i <= sampleCount; i++) {
      rawCurve.getPointAt(i / sampleCount, tmpP);
      const [dx, dz] = detourPointAroundAllPlaques(tmpP.x, tmpP.z, extraPad);
      const wy =
        followInlandTerrain && tmpP.y >= 0.045 * S
          ? sampleWorldRiverY(dx, dz)
          : tmpP.y;
      sampledVecs.push(new THREE.Vector3(dx, wy, dz));
    }
    const curve = new THREE.CatmullRomCurve3(sampledVecs);
    const mesh = createFlowingRiverRibbon(curve, width, segments, 0, riverMat, tracker, true);
    // Apply exact terrain-following (or descending delta mouth) heights + final vertex-level plaque guard!
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i <= segments; i++) {
      curve.getPointAt(i / segments, tmpP);
      for (const sideIdx of [i * 2, i * 2 + 1]) {
        const vx = pos.getX(sideIdx);
        const vz = pos.getZ(sideIdx);
        const [sx, sz] = detourPointAroundAllPlaques(vx, vz, 0.03 * S);
        const vy =
          followInlandTerrain && tmpP.y >= 0.045 * S
            ? sampleWorldRiverY(sx, sz)
            : tmpP.y;
        pos.setXYZ(sideIdx, sx, vy, sz);
      }
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.renderOrder = 2;
    riverGroup.add(mesh);

    for (let i = 0; i < sampledVecs.length - 1; i++) {
      riverSegments.push([
        sampledVecs[i].x,
        sampledVecs[i].z,
        sampledVecs[i + 1].x,
        sampledVecs[i + 1].z,
      ]);
    }
  };

  const connectedRiverHexes = new Set<string>();
  let totalRiverCount = 0;

  // 1A. Link adjacent river hexes directly across shared edge midpoints
  for (const edge of interiorEdges) {
    if (edge.adjacentHexIds.length !== 2) continue;
    const [idA, idB] = edge.adjacentHexIds;
    if (!riverHexIds.has(idA) || !riverHexIds.has(idB)) continue;
    const nodeA = topology.hexById[idA];
    const nodeB = topology.hexById[idB];
    const mx = edge.midpoint.x;
    const mz = edge.midpoint.z;
    const [ax, az] = getClosestAnchorWorld(idA, mx, mz);
    const [bx, bz] = getClosestAnchorWorld(idB, mx, mz);
    const [midAx, midAz] = detourAroundPlaque((ax + mx) * 0.5, (az + mz) * 0.5, nodeA.center);
    const [midBx, midBz] = detourAroundPlaque((bx + mx) * 0.5, (bz + mz) * 0.5, nodeB.center);
    const yRiv = 0.0485 * S;
    addRiverChannel(
      [
        [ax, yRiv, az],
        [midAx, yRiv, midAz],
        [mx, yRiv, mz],
        [midBx, yRiv, midBz],
        [bx, yRiv, bz],
      ],
      0.24 * S,
      20
    );
    connectedRiverHexes.add(idA);
    connectedRiverHexes.add(idB);
    totalRiverCount++;
  }

  // 1B. Route coastal river hexes cleanly out through non-Harbor coastal edges into sandy estuarine deltas!
  const usedDeltaEdges = new Set<string>();

  // Strict Harbor-mouth & flanking breakwater basin guard for Estuarine River Deltas (0 harbor intrusions on all seeds!)
  const isCoastalEdgeSafeForDelta = (hexId: string, coastalEdge: EdgeTopologyNode): boolean => {
    if (!coastalEdge.isCoastal || harborEdgeIds.has(coastalEdge.id) || usedDeltaEdges.has(coastalEdge.id)) {
      return false;
    }
    const hNode = topology.hexById[hexId];
    if (!hNode) return false;
    const mx = coastalEdge.midpoint.x;
    const mz = coastalEdge.midpoint.z;
    const outDx = mx - hNode.center.x;
    const outDz = mz - hNode.center.z;
    const outLen = Math.hypot(outDx, outDz) || 1;
    const nx = outDx / outLen;
    const nz = outDz / outLen;
    const tx = -nz;
    const tz = nx;

    // Verify centerline, bifurcated forks, delta sandbar, and outer turquoise delta plume all clear EVERY Harbor basin!
    const checkPts: Array<[number, number, number]> = [
      [mx + nx * 0.28 * S, mz + nz * 0.28 * S, 2.30],
      [mx + nx * 0.56 * S, mz + nz * 0.56 * S, 2.50],
      [mx + nx * 0.82 * S + tx * 0.24 * S, mz + nz * 0.82 * S + tz * 0.24 * S, 2.55],
      [mx + nx * 0.82 * S - tx * 0.34 * S, mz + nz * 0.82 * S - tz * 0.34 * S, 2.55],
      [mx + nx * 1.28 * S + tx * 0.55 * S, mz + nz * 1.28 * S + tz * 0.55 * S, 2.40],
      [mx + nx * 1.28 * S - tx * 0.55 * S, mz + nz * 1.28 * S - tz * 0.55 * S, 2.40],
    ];
    for (const [px, pz, margin] of checkPts) {
      if (!isClearOfHarbors(px, pz, margin)) return false;
    }
    return true;
  };

  const addEstuarineDeltaAtEdge = (
    hexId: string,
    coastalEdge: EdgeTopologyNode,
    anchorX: number,
    anchorZ: number
  ) => {
    const hNode = topology.hexById[hexId];
    if (!hNode) return;
    const mx = coastalEdge.midpoint.x;
    const mz = coastalEdge.midpoint.z;
    // Outward normal pointing from hex center through coastal edge midpoint
    const outDx = mx - hNode.center.x;
    const outDz = mz - hNode.center.z;
    const outLen = Math.hypot(outDx, outDz) || 1;
    const nx = outDx / outLen;
    const nz = outDz / outLen;
    const tx = -nz;
    const tz = nx;

    const [midX, midZ] = detourAroundPlaque(
      (anchorX + mx) * 0.5 + tx * 0.1 * S,
      (anchorZ + mz) * 0.5 + tz * 0.1 * S,
      hNode.center
    );

    // Main river channel stepping gently down to the Narrow Sea waterline (-0.106)
    addRiverChannel(
      [
        [anchorX, 0.0485 * S, anchorZ],
        [midX, 0.048 * S, midZ],
        [mx, 0.044 * S, mz],
        [mx + nx * 0.32 * S + tx * 0.06 * S, -0.025 * S, mz + nz * 0.32 * S + tz * 0.06 * S],
        [mx + nx * 0.72 * S + tx * 0.18 * S, -0.106 * S, mz + nz * 0.72 * S + tz * 0.18 * S],
      ],
      0.26 * S,
      18,
      true
    );

    // Secondary bifurcated distributary fork fanning smoothly around a golden delta sandbar islet!
    addRiverChannel(
      [
        [mx + nx * 0.12 * S, 0.024 * S, mz + nz * 0.12 * S],
        [mx + nx * 0.42 * S - tx * 0.16 * S, -0.055 * S, mz + nz * 0.42 * S - tz * 0.16 * S],
        [mx + nx * 0.76 * S - tx * 0.28 * S, -0.108 * S, mz + nz * 0.76 * S - tz * 0.28 * S],
      ],
      0.16 * S,
      12,
      false
    );

    // Golden estuarine delta sandbar islet sitting cleanly between the two delta forks!
    const sbX = mx + nx * 0.54 * S - tx * 0.04 * S;
    const sbZ = mz + nz * 0.54 * S - tz * 0.04 * S;
    const angle = Math.atan2(nz, nx);
    sandbarGeos.push(
      buildSandbarIsletGeo(sbX, sbZ, 0.22 * S, 0.14 * S, angle + 0.3, -0.045 * S)
    );
    // Smooth river cobbles tucked cleanly seaward of the coastal edge (>= 0.20 clear of coastal road banners!)
    for (const sideS of [-1, 1] as const) {
      const cx = mx + nx * 0.34 * S + tx * sideS * 0.26 * S;
      const cz = mz + nz * 0.34 * S + tz * sideS * 0.26 * S;
      if (distToNearestEdge(cx, cz) < 0.26 * S) continue;
      spurRockGeos.push(
        buildSeaStackGeo(
          cx,
          cz,
          -0.05 * S,
          0.072 * S,
          0.095 * S,
          0.06 * S,
          angle + sideS,
          0x9c9684,
          0x839666
        )
      );
    }

    // Translucent pale-jade estuarine delta wash fanning into Narrow Sea at y = -0.112
    const plume = ensureIndexed(new THREE.PlaneGeometry(1.12 * S, 1.18 * S, 1, 1));
    plume.rotateX(-Math.PI / 2);
    plume.rotateY(-Math.atan2(nz, nx) + Math.PI / 2);
    plume.translate(mx + nx * 0.74 * S, -0.112, mz + nz * 0.74 * S);
    const bm = new Float32Array(plume.attributes.position.count).fill(1.0);
    plume.setAttribute('aBeachMask', new THREE.BufferAttribute(bm, 1));
    deltaPlumeGeos.push(plume);

    usedDeltaEdges.add(coastalEdge.id);
    totalRiverCount++;
  };

  for (const hexId of riverHexIds) {
    if (totalRiverCount >= 12) break;
    const hNode = topology.hexById[hexId];
    if (!hNode) continue;
    // Find best harbor-safe coastal edge directly on this river hex
    let bestCoastal: EdgeTopologyNode | null = null;
    let bestDist = Infinity;
    for (const eid of hNode.edgeIds) {
      const eNode = topology.edgeById[eid];
      if (!eNode || !isCoastalEdgeSafeForDelta(hexId, eNode)) continue;
      const [ax, az] = getClosestAnchorWorld(hexId, eNode.midpoint.x, eNode.midpoint.z);
      const d = Math.hypot(ax - eNode.midpoint.x, az - eNode.midpoint.z);
      if (d < bestDist) {
        bestDist = d;
        bestCoastal = eNode;
      }
    }
    if (bestCoastal) {
      const [ax, az] = getClosestAnchorWorld(hexId, bestCoastal.midpoint.x, bestCoastal.midpoint.z);
      addEstuarineDeltaAtEdge(hexId, bestCoastal, ax, az);
      connectedRiverHexes.add(hexId);
    }
  }

  // 1C. For inland river hexes still unconnected to the sea, route 1 clean tributary across 1 neighbor apron to a harbor-safe coast!
  for (const hexId of riverHexIds) {
    if (connectedRiverHexes.has(hexId) || totalRiverCount >= 11) continue;
    const hNode = topology.hexById[hexId];
    if (!hNode) continue;
    let routed = false;
    for (const nId of hNode.adjacentHexIds) {
      if (routed) break;
      const nNode = topology.hexById[nId];
      if (!nNode) continue;
      const sharedEdge = interiorEdges.find(
        (e) => e.adjacentHexIds.includes(hexId) && e.adjacentHexIds.includes(nId)
      );
      if (!sharedEdge) continue;
      const coastEdge = nNode.edgeIds
        .map((eid) => topology.edgeById[eid])
        .find((e) => e && isCoastalEdgeSafeForDelta(nId, e));
      if (!coastEdge) continue;

      const [ax, az] = getClosestAnchorWorld(hexId, sharedEdge.midpoint.x, sharedEdge.midpoint.z);
      const smx = sharedEdge.midpoint.x;
      const smz = sharedEdge.midpoint.z;
      const cmx = coastEdge.midpoint.x;
      const cmz = coastEdge.midpoint.z;
      // Route gently around the outer meadow apron of neighbor hex `nNode` (avoiding its center landmark & plaque!)
      const apronDirX = (smx + cmx) * 0.5 - nNode.center.x;
      const apronDirZ = (smz + cmz) * 0.5 - nNode.center.z;
      const apronLen = Math.hypot(apronDirX, apronDirZ) || 1;
      const [apX, apZ] = detourAroundPlaque(
        nNode.center.x + (apronDirX / apronLen) * 1.48 * S,
        nNode.center.z + (apronDirZ / apronLen) * 1.48 * S,
        nNode.center
      );
      const yRiv = 0.0485 * S;
      addRiverChannel(
        [
          [ax, yRiv, az],
          [smx, yRiv, smz],
          [apX, yRiv, apZ],
        ],
        0.22 * S,
        16
      );
      addEstuarineDeltaAtEdge(nId, coastEdge, apX, apZ);
      connectedRiverHexes.add(hexId);
      routed = true;
    }
  }

  // =========================================================================
  // SUBSYSTEM 2: CONTINUOUS CROSS-HEX COUNTRY ROADS (HORSE GATE GODSWAY + REGIONAL + HARBOR ACCESS!)
  // =========================================================================
  const yPath = 0.0472 * S;
  const connectedPathEdgeIds = new Set<string>();

  const addCountryRoadCurve = (
    pts: Array<[number, number]>,
    width = 0.21 * S,
    segs = 18
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, z]) => new THREE.Vector3(x, sampleWorldPathY(x, z), z))
    );
    pathRibbonGeos.push(
      buildFeatheredPathRibbonGeo(
        curve,
        width,
        segs,
        sampleWorldPathY,
        detourPointAroundAllPlaques
      )
    );
  };

  // 2A. Connect adjacent road-bearing hexes across shared edge midpoints
  for (const edge of interiorEdges) {
    if (edge.adjacentHexIds.length !== 2) continue;
    const [idA, idB] = edge.adjacentHexIds;
    const tileA = tileById.get(idA);
    const tileB = tileById.get(idB);
    if (!tileA || !tileB) continue;
    const ancA = PATH_HEX_ANCHORS[tileA.sceneId];
    const ancB = PATH_HEX_ANCHORS[tileB.sceneId];
    if (!ancA || !ancB) continue;

    const nodeA = topology.hexById[idA];
    const nodeB = topology.hexById[idB];
    const mx = edge.midpoint.x;
    const mz = edge.midpoint.z;
    // Skip if a river already crosses this exact midpoint
    let nearRiver = false;
    for (const [rx0, rz0, rx1, rz1] of riverSegments) {
      if (distPointToSeg2D(mx, mz, rx0, rz0, rx1, rz1) < 0.28 * S) {
        nearRiver = true;
        break;
      }
    }
    if (nearRiver) continue;

    const pickNearest = (
      center: { x: number; z: number },
      anchors: ReadonlyArray<readonly [number, number]>
    ): [number, number] => {
      let best: [number, number] = [center.x + anchors[0][0] * S, center.z + anchors[0][1] * S];
      let bestD = Infinity;
      for (const [lx, lz] of anchors) {
        const wx = center.x + lx * S;
        const wz = center.z + lz * S;
        const d = Math.hypot(wx - mx, wz - mz);
        if (d < bestD) {
          bestD = d;
          best = [wx, wz];
        }
      }
      return best;
    };

    const [ax, az] = pickNearest(nodeA.center, ancA);
    const [bx, bz] = pickNearest(nodeB.center, ancB);
    const [mAx, mAz] = detourAroundPlaque((ax + mx) * 0.5, (az + mz) * 0.5, nodeA.center);
    const [mBx, mBz] = detourAroundPlaque((bx + mx) * 0.5, (bz + mz) * 0.5, nodeB.center);
    addCountryRoadCurve(
      [
        [ax, az],
        [mAx, mAz],
        [mx, mz],
        [mBx, mBz],
        [bx, bz],
      ],
      0.21 * S,
      18
    );
    connectedPathEdgeIds.add(edge.id);
  }

  // 2B. HERO GUARANTEE: Always extend BOTH North & South exits of Vaes Dothrak's Bronze Horse Gate Godsway!
  for (const hNode of topology.hexes) {
    const tile = tileById.get(hNode.id);
    if (!tile || tile.sceneId !== 'dothraki_sea') continue;
    const godswayExits: ReadonlyArray<{
      start: readonly [number, number];
      via: readonly [number, number];
    }> = [
      // North Godsway curving cleanly northwest past the Mother of Mountains crags!
      { start: [-0.36, -0.86], via: [-0.74, -1.12] },
      // South Godsway sweeping southeast around the Front-Rim Bronze Plaque!
      { start: [0.18, 1.12], via: [0.64, 1.24] },
    ];
    for (const { start, via } of godswayExits) {
      const sx = hNode.center.x + start[0] * S;
      const sz = hNode.center.z + start[1] * S;
      const vx = hNode.center.x + via[0] * S;
      const vz = hNode.center.z + via[1] * S;
      // Find closest hex edge midpoint to the via exit trajectory
      let bestEdge: EdgeTopologyNode | null = null;
      let bestD = Infinity;
      for (const eid of hNode.edgeIds) {
        const eNode = topology.edgeById[eid];
        if (!eNode) continue;
        const d = Math.hypot(eNode.midpoint.x - vx, eNode.midpoint.z - vz);
        if (d < bestD) {
          bestD = d;
          bestEdge = eNode;
        }
      }
      if (!bestEdge || connectedPathEdgeIds.has(bestEdge.id)) continue;
      const mx = bestEdge.midpoint.x;
      const mz = bestEdge.midpoint.z;
      const [detX, detZ] = detourAroundPlaque(vx, vz, hNode.center);
      if (bestEdge.isCoastal) {
        addCountryRoadCurve([[sx, sz], [detX, detZ], [mx, mz]], 0.24 * S, 16);
      } else {
        const otherId = bestEdge.adjacentHexIds.find((id) => id !== hNode.id);
        const otherNode = otherId ? topology.hexById[otherId] : null;
        if (otherNode) {
          const dx = otherNode.center.x - mx;
          const dz = otherNode.center.z - mz;
          const len = Math.hypot(dx, dz) || 1;
          const [ex, ez] = detourAroundPlaque(
            mx + (dx / len) * 0.78 * S,
            mz + (dz / len) * 0.78 * S,
            otherNode.center
          );
          addCountryRoadCurve(
            [
              [sx, sz],
              [detX, detZ],
              [mx, mz],
              [ex, ez],
            ],
            0.24 * S,
            18
          );
        }
      }
      connectedPathEdgeIds.add(bestEdge.id);
    }
  }

  // 2C. Harbor Landward Access Roads: warm feathered trade lane leading inland from the back of EVERY Harbor!
  for (const hs of harborSlots) {
    const hNode = topology.hexById[hs.adjacentHexId];
    if (!hNode) continue;
    const mx = hs.edgeMidpoint.x;
    const mz = hs.edgeMidpoint.z;
    // Direction pointing cleanly inland from the Harbor quay back into the coastal hex
    const inX = -hs.outwardNormal.x;
    const inZ = -hs.outwardNormal.z;
    const tanX = -inZ;
    const tanZ = inX;
    const curveDir = (hs.index % 2 === 0 ? 1 : -1) * 0.14 * S;

    const p0: [number, number] = [mx - inX * 0.08 * S, mz - inZ * 0.08 * S];
    const p1 = detourAroundPlaque(
      mx + inX * 0.42 * S + tanX * curveDir * 0.5,
      mz + inZ * 0.42 * S + tanZ * curveDir * 0.5,
      hNode.center
    );
    const p2 = detourAroundPlaque(
      mx + inX * 0.86 * S + tanX * curveDir,
      mz + inZ * 0.86 * S + tanZ * curveDir,
      hNode.center
    );
    addCountryRoadCurve([p0, p1, p2], 0.22 * S, 12);
  }

  // =========================================================================
  // SUBSYSTEM 3: TRULY NON-HEXAGONAL ORGANIC ISLAND COASTLINES, GOLDEN CRESCENT
  //              COVE BEACHES, SHALLOW JADE WATER SHELF & OFFSHORE SEA-STACKS!
  // =========================================================================
  // Walk the closed coastal perimeter cycle in continuous order around the island!
  const coastalAdj = new Map<string, EdgeTopologyNode[]>();
  for (const ce of coastalEdges) {
    for (const vid of ce.vertexIds) {
      const list = coastalAdj.get(vid) ?? [];
      list.push(ce);
      coastalAdj.set(vid, list);
    }
  }

  interface OrderedCoastSeg {
    edge: EdgeTopologyNode;
    vStart: { x: number; z: number };
    vEnd: { x: number; z: number };
    nx: number;
    nz: number;
    hexId: string;
    isHarbor: boolean;
  }

  const orderedLoop: OrderedCoastSeg[] = [];
  if (coastalEdges.length > 0) {
    const visitedEdges = new Set<string>();
    let curEdge = coastalEdges[0];
    let curVId = curEdge.vertexIds[0];

    for (let step = 0; step < coastalEdges.length; step++) {
      visitedEdges.add(curEdge.id);
      const nextVId =
        curEdge.vertexIds[0] === curVId ? curEdge.vertexIds[1] : curEdge.vertexIds[0];
      const vStart = topology.vertexById[curVId].pos;
      const vEnd = topology.vertexById[nextVId].pos;
      const hexId = curEdge.adjacentHexIds[0];
      const hCenter = topology.hexById[hexId].center;
      const outX = curEdge.midpoint.x - hCenter.x;
      const outZ = curEdge.midpoint.z - hCenter.z;
      const outLen = Math.hypot(outX, outZ) || 1;
      orderedLoop.push({
        edge: curEdge,
        vStart,
        vEnd,
        nx: outX / outLen,
        nz: outZ / outLen,
        hexId,
        isHarbor: harborEdgeIds.has(curEdge.id),
      });

      const candidates = coastalAdj.get(nextVId) ?? [];
      const nextEdge = candidates.find((e) => !visitedEdges.has(e.id));
      if (!nextEdge) break;
      curEdge = nextEdge;
      curVId = nextVId;
    }
  }

  // Ensure consistent clockwise winding (looking from +Y) so triangle normals ALWAYS point outward & upward!
  let signedArea2 = 0;
  for (const seg of orderedLoop) {
    signedArea2 += seg.vStart.x * seg.vEnd.z - seg.vEnd.x * seg.vStart.z;
  }
  if (signedArea2 < 0) {
    orderedLoop.reverse();
    for (const seg of orderedLoop) {
      const tmp = seg.vStart;
      seg.vStart = seg.vEnd;
      seg.vEnd = tmp;
    }
  }

  // Subdivide the closed perimeter loop into smooth coastal contour samples
  const SUBDIV = 5;
  interface CoastSample {
    bx: number;
    bz: number;
    nx: number;
    nz: number;
    hexId: string;
    isHarbor: boolean;
    harborFree: number;
    promOut: number;
    isBeachCove: number; // 0 = rocky promontory cliff, 1 = sunlit golden sandy crescent cove beach
    cliffTopY: number;
  }

  const samples: CoastSample[] = [];
  const totalSegs = orderedLoop.length;
  for (let si = 0; si < totalSegs; si++) {
    const seg = orderedLoop[si];
    const prevSeg = orderedLoop[(si - 1 + totalSegs) % totalSegs];
    const nextSeg = orderedLoop[(si + 1) % totalSegs];
    for (let k = 0; k < SUBDIV; k++) {
      const t = k / SUBDIV;
      const bx = seg.vStart.x + (seg.vEnd.x - seg.vStart.x) * t;
      const bz = seg.vStart.z + (seg.vEnd.z - seg.vStart.z) * t;

      // Smooth outward normal across coastal corners so peninsulas & coves curve organically!
      let nx = seg.nx;
      let nz = seg.nz;
      if (t < 0.35) {
        const w = (1 - t / 0.35) * 0.5;
        nx = seg.nx * (1 - w) + prevSeg.nx * w;
        nz = seg.nz * (1 - w) + prevSeg.nz * w;
      } else if (t > 0.65) {
        const w = ((t - 0.65) / 0.35) * 0.5;
        nx = seg.nx * (1 - w) + nextSeg.nx * w;
        nz = seg.nz * (1 - w) + nextSeg.nz * w;
      }
      const nLen = Math.hypot(nx, nz) || 1;
      nx /= nLen;
      nz /= nLen;

      // Harbor shelter cutout: 0.0 across harbor edges, ramping smoothly up outside harbor bays!
      let harborFree = seg.isHarbor ? 0.0 : 1.0;
      if (!seg.isHarbor) {
        if (prevSeg.isHarbor) harborFree = Math.min(harborFree, smoothstep01(0.15, 0.72, t));
        if (nextSeg.isHarbor) harborFree = Math.min(harborFree, smoothstep01(0.15, 0.72, 1 - t));
      }
      // Also guarantee generous clearance from every Harbor slot's stone breakwater basin & moored ship!
      for (const hs of harborSlots) {
        const dH = Math.hypot(bx - hs.edgeMidpoint.x, bz - hs.edgeMidpoint.z);
        const dO = Math.hypot(bx - hs.oceanPos.x, bz - hs.oceanPos.z);
        harborFree = Math.min(
          harborFree,
          smoothstep01(1.45 * S, 2.25 * S, dH),
          smoothstep01(1.85 * S, 2.60 * S, dO)
        );
      }

      // Multi-octave natural headland promontory vs crescent sandy cove beach wave!
      const nMacro = fbm2D(bx * 0.24, bz * 0.24, 2027);
      const nMed = fbm2D(bx * 0.56, bz * 0.56, 5193);
      const waveVal = nMacro * 0.62 + nMed * 0.38; // ~0.18..0.82

      const tile = tileById.get(seg.hexId);
      const style = tile
        ? getCoastalStyleForHex(tile.terrain, tile.sceneId)
        : { isSandyBeach: true, topCol: 0x8ea464, cliffCol: 0xb4aa94, beachCol: 0xead39c, wetCol: 0x7f7968 };

      // Crescent sandy beaches nestle in gentler bays (`waveVal < 0.58`), dramatic stratified cliffs jut on headlands!
      const isDeltaEdge = usedDeltaEdges.has(seg.edge.id);
      const deltaMouthFactor = isDeltaEdge ? 1 - smoothstep01(0.15, 0.48, Math.abs(t - 0.5)) : 0;
      const isBeachCove = isDeltaEdge
        ? Math.max(deltaMouthFactor, style.isSandyBeach ? smoothstep01(0.62, 0.30, waveVal) : 0.48)
        : style.isSandyBeach
        ? smoothstep01(0.62, 0.30, waveVal)
        : 0.0;

      // Extra outward headland/beach shelf beyond the hex perimeter:
      // Headlands jut boldly +0.28R..+0.52R (+0.62..+1.14 units!), sandy coves sweep +0.18R..+0.34R!
      // At active estuarine river mouths, taper headland shelf gently so river channels open cleanly into the sea!
      const rawProm =
        isBeachCove > 0.5
          ? (0.18 + (0.52 - Math.min(0.52, waveVal)) * 0.45 + nMed * 0.1) * R
          : (0.24 + Math.max(0, waveVal - 0.35) * 0.72 + nMed * 0.14) * R;
      const promOut = rawProm * harborFree * (1 - deltaMouthFactor * 0.75);

      // Subtle terraced headland cliff rise strictly outside hex vertices (keeps vertices flat at y=0.045!)
      const nearCorner = Math.min(t, 1 - t) < 0.22 ? smoothstep01(0.0, 0.22, Math.min(t, 1 - t)) : 1.0;
      const cliffTopY =
        0.045 +
        harborFree *
          nearCorner *
          (deltaMouthFactor > 0.25
            ? -0.028 * deltaMouthFactor
            : isBeachCove > 0.5
            ? -0.008
            : Math.max(0, waveVal - 0.42) * 0.11 * S);

      samples.push({
        bx,
        bz,
        nx,
        nz,
        hexId: seg.hexId,
        isHarbor: seg.isHarbor,
        harborFree,
        promOut,
        isBeachCove,
        cliffTopY,
      });
    }
  }

  // Smooth promOut & cliffTopY with 2 gentle circular passes so the coastal contour flows like hand-drawn calligraphy!
  const M = samples.length;
  for (let pass = 0; pass < 2; pass++) {
    const nextProm = new Float32Array(M);
    const nextBeach = new Float32Array(M);
    for (let i = 0; i < M; i++) {
      const p = samples[(i - 1 + M) % M];
      const c = samples[i];
      const n = samples[(i + 1) % M];
      nextProm[i] = c.isHarbor ? 0 : p.promOut * 0.25 + c.promOut * 0.5 + n.promOut * 0.25;
      nextBeach[i] = p.isBeachCove * 0.25 + c.isBeachCove * 0.5 + n.isBeachCove * 0.25;
    }
    for (let i = 0; i < M; i++) {
      samples[i].promOut = nextProm[i];
      samples[i].isBeachCove = nextBeach[i];
    }
  }

  // Build ONE continuous non-hexagonal 5-ring organic coastal shelf mesh + ONE continuous shallow pale-jade water shelf!
  if (M >= 6) {
    const cPos: number[] = [];
    const cUv: number[] = [];
    const cCol: number[] = [];
    const cIdx: number[] = [];

    const sPos: number[] = [];
    const sUv: number[] = [];
    const sBeach: number[] = [];
    const sIdx: number[] = [];

    const tmpC = new THREE.Color();
    const tmpTop = new THREE.Color();
    const tmpCliff = new THREE.Color();
    const tmpBeach = new THREE.Color();
    const tmpWet = new THREE.Color();

    // 5 cross-section rings from tucked-inward hex lip out to submerged seabed toe:
    // Ring 0: tucked slightly inside coastal lip (-0.06 S, y=0.043) so zero gap between hex & promontory!
    // Ring 1: headland grassy top / upper sandy cove terrace (promOut * 0.52)
    // Ring 2: cliff rim crest / mid crescent golden sandy beach (promOut * 0.84)
    // Ring 3: terraced lower cliff rock / wet golden shoreline kissing sea level y=-0.118 (promOut * 1.04 + 0.10 S)
    // Ring 4: submerged seabed shelf beneath Narrow Sea y=-0.255 (promOut * 1.18 + 0.24 S)
    const RING_COUNT = 5;

    for (let i = 0; i <= M; i++) {
      const sp = samples[i % M];
      const tile = tileById.get(sp.hexId);
      const style = tile
        ? getCoastalStyleForHex(tile.terrain, tile.sceneId)
        : { isSandyBeach: true, topCol: 0x8ea464, cliffCol: 0xb4aa94, beachCol: 0xead39c, wetCol: 0x7f7968 };

      tmpTop.setHex(style.topCol);
      tmpCliff.setHex(style.cliffCol);
      tmpBeach.setHex(style.beachCol);
      tmpWet.setHex(style.wetCol);

      const uAlong = (i / M) * 16.0;
      const pOut = sp.promOut;
      const hf = sp.harborFree;

      // Cross-section distances & heights (pin smoothly inside harbor bays so harbor water stays deep & open!)
      const rDists = [
        -0.05 * S * hf,
        pOut * 0.54,
        pOut * 0.86 + 0.03 * S * hf,
        pOut * 1.04 + 0.14 * S * hf,
        pOut * 1.18 + 0.28 * S * hf,
      ];
      const isB = sp.isBeachCove;
      const rYs = [
        0.043,
        hf > 0.05 ? sp.cliffTopY * (1 - isB * 0.45) + 0.015 * isB : -0.14,
        hf > 0.05 ? (isB > 0.45 ? -0.025 : sp.cliffTopY - 0.032) : -0.18,
        hf > 0.05 ? -0.118 : -0.21,
        -0.255,
      ];

      for (let r = 0; r < RING_COUNT; r++) {
        const px = sp.bx + sp.nx * rDists[r];
        const pz = sp.bz + sp.nz * rDists[r];
        cPos.push(px, rYs[r], pz);
        cUv.push(uAlong, r / (RING_COUNT - 1));

        if (r === 0) tmpC.copy(tmpTop);
        else if (r === 1) tmpC.copy(tmpTop).lerp(tmpBeach, isB * 0.55);
        else if (r === 2) tmpC.copy(tmpCliff).lerp(tmpBeach, isB * 0.88);
        else if (r === 3) tmpC.copy(tmpCliff).lerp(tmpBeach, isB * 0.72).lerp(tmpWet, 0.38);
        else tmpC.copy(tmpWet).multiplyScalar(0.82);

        const shade = 0.94 + fbm2D(px * 1.2, pz * 1.2, 8821) * 0.12;
        cCol.push(Math.min(1, tmpC.r * shade), Math.min(1, tmpC.g * shade), Math.min(1, tmpC.b * shade));
      }

      // Continuous luminous shallow pale-jade coastal water shelf wrapping the irregular shoreline (y = -0.118)!
      const shoalIn = pOut * 0.82 + 0.04 * S * hf;
      const shoalWidth = (1.35 + isB * 0.65 + fbm2D(sp.bx * 0.4, sp.bz * 0.4, 3319) * 0.55) * S;
      const shoalOut = shoalIn + shoalWidth;
      sPos.push(sp.bx + sp.nx * shoalIn, -0.118, sp.bz + sp.nz * shoalIn);
      sUv.push(uAlong, 0.0);
      sBeach.push(isB);
      sPos.push(sp.bx + sp.nx * shoalOut, -0.118, sp.bz + sp.nz * shoalOut);
      sUv.push(uAlong, 1.0);
      sBeach.push(isB);
    }

    for (let i = 0; i < M; i++) {
      // Only emit solid headland triangles where at least one endpoint is outside a Harbor bay
      const hfMax = Math.max(samples[i].harborFree, samples[(i + 1) % M].harborFree);
      if (hfMax > 0.04) {
        for (let r = 0; r < RING_COUNT - 1; r++) {
          const a = i * RING_COUNT + r;
          const b = (i + 1) * RING_COUNT + r;
          const c = a + 1;
          const d = b + 1;
          // Outward + upward CCW winding verified for CW perimeter loop
          cIdx.push(a, b, c);
          cIdx.push(b, d, c);
        }
      }
      // Continuous translucent shallow jade water wraps 100% around the entire island seamlessly!
      const sa = i * 2;
      const sb = (i + 1) * 2;
      sIdx.push(sa, sb, sa + 1);
      sIdx.push(sb, sb + 1, sa + 1);
    }

    if (cIdx.length > 0) {
      const coastGeo = new THREE.BufferGeometry();
      coastGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
      coastGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
      coastGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
      coastGeo.setIndex(cIdx);
      coastGeo.computeVertexNormals();
      coastStoneGeos.push(coastGeo);
    }

    const shoalGeo = new THREE.BufferGeometry();
    shoalGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    shoalGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
    shoalGeo.setAttribute('aBeachMask', new THREE.Float32BufferAttribute(sBeach, 1));
    shoalGeo.setIndex(sIdx);
    shoalGeo.computeVertexNormals();
    shoalFoamGeos.push(shoalGeo);

    // Scatter 14–18 dramatic offshore sea-stacks, waterline boulders & 4–5 golden sandbar islets!
    // Collect ALL clear coastal candidates first so harbors never starve the sea-stack ring!
    const targetTotalOffshore =
      topology.mapPreset === 'grand_37' ? 18 : topology.mapPreset === 'extended_30' ? 16 : 14;
    const minStackSpacing = (topology.mapPreset === 'standard_19' ? 2.4 : 2.8) * S;
    const placedOffshorePts: Array<[number, number]> = [];
    let placedStacks = 0;
    let placedSandbars = 0;

    for (let i = 2; i < M && placedStacks + placedSandbars < targetTotalOffshore; i += 2) {
      const sp = samples[i];
      if (sp.harborFree < 0.72) continue;
      const tile = tileById.get(sp.hexId);
      const style = tile
        ? getCoastalStyleForHex(tile.terrain, tile.sceneId)
        : { isSandyBeach: true, topCol: 0x8ea464, cliffCol: 0xb4aa94, beachCol: 0xead39c, wetCol: 0x7f7968 };

      const outD = sp.promOut + (0.64 + rng() * 0.82) * S;
      const sx = sp.bx + sp.nx * outD;
      const sz = sp.bz + sp.nz * outD;
      if (!isClearOfHarbors(sx, sz, 2.45)) continue;
      let tooClose = false;
      for (const [px, pz] of placedOffshorePts) {
        if (Math.hypot(sx - px, sz - pz) < minStackSpacing) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      placedOffshorePts.push([sx, sz]);

      const yaw = rng() * Math.PI * 2;
      const wantSandbar =
        (sp.isBeachCove > 0.45 || (placedStacks + placedSandbars) % 4 === 2) &&
        placedSandbars < 5;
      if (wantSandbar) {
        // Charming golden sandy shoal islet emerging from translucent turquoise water (Concept Sheet 08!)
        const rx = (0.34 + rng() * 0.16) * S;
        const rz = (0.18 + rng() * 0.08) * S;
        sandbarGeos.push(buildSandbarIsletGeo(sx, sz, rx, rz, yaw, 0.018 * S));
        shoalFoamGeos.push(
          buildFoamCollarGeo(sx, sz, rx * 0.92, rz * 0.92, rx * 1.65, rz * 1.75, yaw, -0.115)
        );
        placedSandbars++;
      } else {
        // Rugged sculpted coastal sea-stack + companion smaller tidal rock + lapping wave-foam collar!
        const rx = (0.18 + rng() * 0.13) * S;
        const rz = (0.15 + rng() * 0.11) * S;
        const h = (0.28 + rng() * 0.26) * S;
        coastStoneGeos.push(
          buildSeaStackGeo(sx, sz, -0.22 * S, rx, h, rz, yaw, style.cliffCol, style.topCol)
        );
        // Companion lower boulder beside main stack
        const ang2 = yaw + 1.4;
        coastStoneGeos.push(
          buildSeaStackGeo(
            sx + Math.cos(ang2) * rx * 1.28,
            sz + Math.sin(ang2) * rz * 1.28,
            -0.2 * S,
            rx * 0.56,
            h * 0.52,
            rz * 0.56,
            ang2,
            style.wetCol,
            style.cliffCol
          )
        );
        shoalFoamGeos.push(
          buildFoamCollarGeo(sx, sz, rx * 0.9, rz * 0.9, rx * 1.85, rz * 1.85, yaw, -0.115)
        );
        placedStacks++;
      }

      // Bonus tiny windswept pine / bush perched atop wide grassy headland cliff promontories!
      if (sp.isBeachCove < 0.35 && sp.promOut > 0.58 * S && tile && (tile.terrain === 'forest' || tile.terrain === 'pasture')) {
        const hx = sp.bx + sp.nx * (sp.promOut * 0.45);
        const hz = sp.bz + sp.nz * (sp.promOut * 0.45);
        const tree = buildMiniBillowTreePart(
          hx,
          sp.cliffTopY - 0.01,
          hz,
          (0.68 + rng() * 0.24) * S,
          tile.terrain === 'forest',
          tile.sceneId === 'kingswood_hunt' ? 0xdfa23a : 0x5c8f54
        );
        woodTrunkGeos.push(tree.trunk);
        foliageCanopyGeos.push(tree.foliage);
      }
    }
  }

  // =========================================================================
  // SUBSYSTEMS 4, 5 & 6: CROSS-HEX WOODLAND CANOPY BRIDGES, MOUNTAIN RIDGE
  //                      SPURS & PASTORAL HEDGEROWS / DRY-STONE WALLS!
  // =========================================================================
  for (const edge of interiorEdges) {
    if (edge.adjacentHexIds.length !== 2) continue;
    const tileA = tileById.get(edge.adjacentHexIds[0]);
    const tileB = tileById.get(edge.adjacentHexIds[1]);
    if (!tileA || !tileB) continue;

    const v0 = topology.vertexById[edge.vertexIds[0]].pos;
    const v1 = topology.vertexById[edge.vertexIds[1]].pos;
    const mx = edge.midpoint.x;
    const mz = edge.midpoint.z;
    // Unit tangent along edge and unit perpendicular normal across the shared seam
    const tx = edge.direction.x;
    const tz = edge.direction.z;
    const nx = -tz;
    const nz = tx;

    // 4. Cross-Hex Woodland Canopy Bridges (`forest <-> forest`, PLUS delicate 2-tree woodland fringe on `forest <-> pasture/fields`!)
    // Strictly keep canopy outer radii >= 0.175 clear of road edges & Concept Sheet 09 road banners (|z| = 0.145)!
    const isForA = tileA.terrain === 'forest';
    const isForB = tileB.terrain === 'forest';
    const isMeadowLike = (t: TerrainType) => t === 'pasture' || t === 'fields';
    if ((isForA && isForB) || (isForA && isMeadowLike(tileB.terrain)) || (isForB && isMeadowLike(tileA.terrain))) {
      const bothForest = isForA && isForB;
      const slots: ReadonlyArray<readonly [number, number]> = bothForest
        ? [
            [-0.36, 0.37],
            [0.0, -0.38],
            [0.36, 0.37],
            [-0.22, -0.40],
          ]
        : [
            [-0.26, 0.36],
            [0.24, -0.36],
          ];
      for (const [alongOff, sideOff] of slots) {
        const px = mx + tx * alongOff * S + nx * sideOff * S;
        const pz = mz + tz * alongOff * S + nz * sideOff * S;
        if (!isSafeForBoundaryProp(px, pz, 0.50, 0.32)) continue;
        const srcTile = bothForest ? (sideOff >= 0 ? tileA : tileB) : isForA ? tileA : tileB;
        const isAutumn = srcTile.sceneId === 'kingswood_hunt';
        const isSnowy = srcTile.sceneId === 'haunted_forest';
        const colHex = isAutumn
          ? rng() > 0.5
            ? 0xe4a63c
            : 0xcf6338
          : isSnowy
          ? 0x5c7f6c
          : rng() > 0.5
          ? 0x4b7e50
          : 0x5e9454;
        const tree = buildMiniBillowTreePart(
          px,
          sampleBoardTerrainY(px, pz) - 0.002 * S,
          pz,
          ((bothForest ? 0.74 : 0.62) + rng() * 0.22) * S,
          !isAutumn,
          colHex
        );
        woodTrunkGeos.push(tree.trunk);
        foliageCanopyGeos.push(tree.foliage);
      }
      continue;
    }

    // 5. Cross-Hex Mountain Ridge Spurs (`mountains <-> mountains` or `mountains <-> hills`)
    const isMtnA = tileA.terrain === 'mountains';
    const isMtnB = tileB.terrain === 'mountains';
    const isHillOrMtnA = isMtnA || tileA.terrain === 'hills';
    const isHillOrMtnB = isMtnB || tileB.terrain === 'hills';
    if ((isMtnA || isMtnB) && isHillOrMtnA && isHillOrMtnB) {
      const rockSlots: ReadonlyArray<readonly [number, number]> = [
        [-0.32, 0.37],
        [0.32, -0.37],
        [0.06, 0.39],
      ];
      for (const [alongOff, sideOff] of rockSlots) {
        const px = mx + tx * alongOff * S + nx * sideOff * S;
        const pz = mz + tz * alongOff * S + nz * sideOff * S;
        if (!isSafeForBoundaryProp(px, pz, 0.52, 0.32)) continue;
        const srcTile = sideOff >= 0 ? tileA : tileB;
        const isVolc =
          srcTile.sceneId === 'dragonstone_obsidian' ||
          srcTile.sceneId === 'old_valyria_volcanoes';
        const isGold =
          srcTile.sceneId === 'casterly_rock_mines' ||
          srcTile.sceneId === 'golden_tooth_mines';
        const baseHex = isVolc
          ? 0x5a606e
          : isGold
          ? 0xc7ad7c
          : srcTile.terrain === 'hills'
          ? 0xb87652
          : 0x6c7a8c;
        const topHex =
          srcTile.sceneId === 'eyrie_giants_lance' ||
          srcTile.sceneId === 'the_wall_castle_black'
            ? 0xdce8f0
            : baseHex;
        spurRockGeos.push(
          buildSeaStackGeo(
            px,
            pz,
            sampleBoardTerrainY(px, pz) - 0.01 * S,
            (0.10 + rng() * 0.04) * S,
            (0.14 + rng() * 0.08) * S,
            (0.085 + rng() * 0.035) * S,
            rng() * Math.PI * 2,
            baseHex,
            topHex
          )
        );
      }
      continue;
    }

    // 6. Cross-Hex Pastoral Hedgerows & Mossy Dry-Stone Farm Walls (`pasture <-> fields/pasture`)
    const isPastA = tileA.terrain === 'pasture';
    const isPastB = tileB.terrain === 'pasture';
    const isAgriA = isPastA || tileA.terrain === 'fields';
    const isAgriB = isPastB || tileB.terrain === 'fields';
    if ((isPastA || isPastB) && isAgriA && isAgriB) {
      const segAngle = Math.atan2(v1.z - v0.z, v1.x - v0.x);
      for (const sideSign of [-1, 1] as const) {
        const offN = sideSign * 0.33 * S;
        const along = sideSign * 0.16 * S;
        const px = mx + tx * along + nx * offN;
        const pz = mz + tz * along + nz * offN;
        if (!isSafeForBoundaryProp(px, pz, 0.50, 0.28)) continue;
        const baseY = sampleBoardTerrainY(px, pz);

        if (sideSign > 0) {
          // Low weathered dry-stone farm wall segment
          const wall = ensureIndexed(new THREE.BoxGeometry(0.30 * S, 0.052 * S, 0.046 * S));
          wall.rotateY(-segAngle + (rng() - 0.5) * 0.14);
          wall.translate(px, baseY + 0.022 * S, pz);
          const pos = wall.attributes.position;
          const col = new Float32Array(pos.count * 3);
          const cStone = new THREE.Color(0xb4aa98);
          for (let k = 0; k < pos.count; k++) {
            col[k * 3] = cStone.r;
            col[k * 3 + 1] = cStone.g;
            col[k * 3 + 2] = cStone.b;
          }
          wall.setAttribute('color', new THREE.BufferAttribute(col, 3));
          wallStoneGeos.push(wall);
        } else {
          // Flowering pastoral hedgerow puff + tiny golden hay bale!
          const hedge = ensureIndexed(new THREE.IcosahedronGeometry(0.068 * S, 1));
          hedge.scale(1.55, 0.65, 0.82);
          hedge.rotateY(-segAngle);
          hedge.translate(px, baseY + 0.028 * S, pz);
          const pos = hedge.attributes.position;
          const col = new Float32Array(pos.count * 3);
          const cHedge = new THREE.Color(0x6c9c52);
          for (let k = 0; k < pos.count; k++) {
            col[k * 3] = cHedge.r;
            col[k * 3 + 1] = cHedge.g;
            col[k * 3 + 2] = cHedge.b;
          }
          hedge.setAttribute('color', new THREE.BufferAttribute(col, 3));
          foliageCanopyGeos.push(hedge);

          const baleX = px + tx * 0.17 * S;
          const baleZ = pz + tz * 0.17 * S;
          if (isSafeForBoundaryProp(baleX, baleZ, 0.50, 0.28)) {
            const bale = ensureIndexed(
              new THREE.CylinderGeometry(0.036 * S, 0.036 * S, 0.074 * S, 8)
            );
            bale.rotateZ(Math.PI / 2);
            bale.rotateY(-segAngle + 0.35);
            bale.translate(baleX, sampleBoardTerrainY(baleX, baleZ) + 0.032 * S, baleZ);
            hayBaleGeos.push(bale);
          }
        }
      }
    }
  }

  // =========================================================================
  // 5. Commit Ultra-Lean Batch-Merged Meshes & Disable Raycasting
  // =========================================================================
  // Natural organic stratified coastal cliff rock (ZERO brick masonry grid lines! #368)
  const coastalCliffMat = getSharedCoastalSkirtMaterial();
  // Weathered dry-stone masonry strictly for pastoral farm walls
  const dryStoneWallMat = getWorldCoastStoneMaterial();

  const mergedCoast = mergeIndexedBucket(coastStoneGeos, true);
  if (mergedCoast) {
    const m = shadowMesh(tracker.trackGeo(mergedCoast), coastalCliffMat, true, true);
    m.name = 'OrganicIslandCoast';
    group.add(m);
  }

  const mergedSandbars = mergeIndexedBucket(sandbarGeos, true);
  if (mergedSandbars) {
    const m = shadowMesh(tracker.trackGeo(mergedSandbars), coastalCliffMat, false, true);
    m.name = 'OffshoreSandbars';
    group.add(m);
  }

  const mergedSpurs = mergeIndexedBucket(spurRockGeos, true);
  if (mergedSpurs) {
    const m = shadowMesh(tracker.trackGeo(mergedSpurs), coastalCliffMat, true, true);
    m.name = 'MountainRidgeSpurs';
    group.add(m);
  }

  const mergedWalls = mergeIndexedBucket(wallStoneGeos, true);
  if (mergedWalls) {
    const m = shadowMesh(tracker.trackGeo(mergedWalls), dryStoneWallMat, true, true);
    m.name = 'PastoralDryStoneWalls';
    group.add(m);
  }

  const mergedPaths = mergeIndexedBucket(pathRibbonGeos, false);
  if (mergedPaths) {
    const m = new THREE.Mesh(tracker.trackGeo(mergedPaths), getCountryPathMaterial());
    m.name = 'WorldCountryPaths';
    m.receiveShadow = true;
    m.castShadow = false;
    m.renderOrder = 1;
    group.add(m);
  }

  const mergedTrunks = mergeIndexedBucket(woodTrunkGeos, false);
  if (mergedTrunks) {
    const m = shadowMesh(tracker.trackGeo(mergedTrunks), mats.darkTimber, true, true);
    m.name = 'WoodlandBridgeTrunks';
    group.add(m);
  }

  const mergedCanopies = mergeIndexedBucket(foliageCanopyGeos, true);
  if (mergedCanopies) {
    const m = shadowMesh(tracker.trackGeo(mergedCanopies), getWorldFoliageMaterial(), true, true);
    m.name = 'WoodlandBridgeCanopies';
    group.add(m);
  }

  const mergedHay = mergeIndexedBucket(hayBaleGeos, false);
  if (mergedHay) {
    const m = shadowMesh(tracker.trackGeo(mergedHay), mats.thatchStraw, false, true);
    m.name = 'PastoralHayBales';
    group.add(m);
  }

  // Merge shallow jade water shelf & estuarine delta plumes preserving `aBeachMask`!
  const mergeWithBeachMask = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    order: number
  ) => {
    if (geos.length === 0) return;
    for (const g of geos) {
      ensureIndexed(g);
      if (!g.attributes.aBeachMask) {
        const bm = new Float32Array(g.attributes.position.count).fill(0.5);
        g.setAttribute('aBeachMask', new THREE.BufferAttribute(bm, 1));
      }
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'aBeachMask') {
          g.deleteAttribute(k);
        }
      }
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) return;
    const m = new THREE.Mesh(tracker.trackGeo(merged), mat);
    m.name = name;
    m.renderOrder = order;
    m.userData.animated = true;
    group.add(m);
  };
  mergeWithBeachMask(shoalFoamGeos, getIslandShoalWaterMaterial(), 'IslandShallowShoals', 1);
  mergeWithBeachMask(deltaPlumeGeos, getDeltaPlumeMaterial(), 'EstuarineDeltaPlumes', 2);

  // Prevent decorative world-connection layers from ever intercepting hex/vertex/edge/harbor clicks
  group.traverse((obj) => {
    obj.raycast = noopRaycast;
  });

  return {
    group,
    update(elapsedSec: number): void {
      sharedWorldTimeUniform.value = elapsedSec;
      updateFlowingWaterUniforms(elapsedSec);
    },
    dispose(): void {
      tracker.dispose();
    },
  };
}
