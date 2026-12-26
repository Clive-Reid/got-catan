#!/usr/bin/env node
/**
 * Zero-Fidelity-Loss Headless Three.js -> Quantized Native Metal `.wcmesh.gz` Exporter
 *
 * Runs via `npx tsx scripts/export_native_assets.mjs` against our verified TypeScript
 * procedural 3D builders (`createHexDiorama`, `createHouseRoad/Settlement/City`,
 * `createNightKingStatue`, `createHarborsLayer`, `buildSurroundingContinents`) and
 * writes compact, 4-byte-aligned, raw-DEFLATE compressed `.wcmesh.gz` binary meshes
 * (decoded natively on macOS via Apple's `Compression` framework `COMPRESSION_ZLIB`!)
 * into `macos/NativeWesterosCatan/Resources/Assets/`.
 *
 * Binary Envelope (`WCMZ`):
 *   [0..3]  "WCMZ" ASCII magic
 *   [4..7]  uncompressedSize UInt32LE
 *   [8..]   raw RFC-1951 DEFLATE stream (`zlib.deflateRawSync`, level 9)
 *
 * Uncompressed Payload (`WCM1`):
 *   Header (16B): "WCM1" | version=1 (u32) | submeshCount (u32) | flags=0 (u32)
 *   Per Submesh:
 *     SubmeshHeader (96B):
 *       0:  vertexCount (u32)
 *       4:  indexCount  (u32)
 *       8:  flags       (u32) bit0=vColors, bit1=uvs, bit2=doubleSided, bit3=transparent,
 *                              bit4=indexU32, bit5=castShadow, bit6=flatShaded
 *       12: materialPreset (u8) 0=none,1=foliage,2=stone,3=wood,4=terrain,5=enamel,
 *                               6=metal,7=water,8=emissive,9=iceJade,10=contactShadow
 *       13: textureId      (u8) 0=none,1=foliage,2=stone,3=stucco,4=bark,5=shingle,
 *                               6=terracotta,7=meadow,8=wheat,9=rock,10=sand,11=ice,
 *                               12=coastline,13=contactShadow,14=wood
 *       14: animKind       (u8) 0=static,1=spinZ,2=spinX,3=bobShip,4=orbitFalcon,
 *                               5=flutterBanner,6=flickerFlame,7=riseSmoke,8=rotateY,9=elevatorY
 *       15: reserved       (u8)
 *       16..31: baseColorRGBA (f32 x 4)
 *       32..43: emissiveRGB   (f32 x 3)
 *       44: roughness         (f32)
 *       48: metalness         (f32)
 *       52..63: bboxMin       (f32 x 3)
 *       64..75: bboxMax       (f32 x 3)
 *       76..87: animPivot     (f32 x 3)
 *       88..95: animParam     (f32 x 2)
 *     Vertices (vertexCount * 20B):
 *       0..5:   posQ (u16 x 3) normalized onto [bboxMin, bboxMax]
 *       6..7:   pad  (u16)
 *       8..11:  normQ (i8 x 4) unit normal * 127
 *       12..15: uvQ   (i16 x 2) fixed-point * 1024
 *       16..19: colorRGBA (u8 x 4)
 *     Indices:
 *       u16[indexCount] padded to 4B (if vertexCount <= 65535) else u32[indexCount]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

// Lightweight headless Canvas shim for Node so procedural Three.js piece/harbor/coastline builders run cleanly
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => null,
    }),
  };
}

import * as sharedMod from '../src/shared/index.ts';
import * as hexFactoryMod from '../src/client/scene/hexes/hexFactory.ts';
import * as materialsMod from '../src/client/scene/hexes/materials.ts';
import * as housePiecesMod from '../src/client/scene/pieces/housePieces.ts';
import * as nightKingMod from '../src/client/scene/pieces/nightKingRobber.ts';
import * as harborsOceanMod from '../src/client/scene/pieces/harborsAndOcean.ts';
import * as coastlinesMod from '../src/client/scene/pieces/watercolorCoastlines.ts';

const resolveMod = (m) => (m && m.default && typeof m.default === 'object' ? { ...m.default, ...m } : m);

// Three.js r170 stores m.color & vertexBuffer `color` in LINEAR space, whereas
// SceneKit `NSColor(srgbRed:)` and `SCNGeometrySource(.color)` decode sRGB -> Linear!
// Converting Linear -> sRGB on export eliminates double-gamma neon clipping & crushed blacks 100%!
function linearToSrgb(c) {
  const v = Math.max(0, Math.min(1, Number.isFinite(c) ? c : 0));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1.0 / 2.4) - 0.055;
}
const {
  ALL_HOUSES,
  ALL_SCENE_IDS,
  BOARD_TOPOLOGIES,
  HEX_RADIUS,
  SCENE_LORE,
  TERRAIN_TO_RESOURCE,
} = resolveMod(sharedMod);
const { createHexDiorama } = resolveMod(hexFactoryMod);
const { getSharedHexMaterials } = resolveMod(materialsMod);
const { createHouseCity, createHouseRoad, createHouseSettlement } = resolveMod(housePiecesMod);
const { createNightKingStatue } = resolveMod(nightKingMod);
const { computeTopologyOuterRadius, createHarborsLayer } = resolveMod(harborsOceanMod);
const { buildSurroundingContinents } = resolveMod(coastlinesMod);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(
  PROJECT_ROOT,
  'macos/NativeWesterosCatan/Resources/Assets'
);

const PRESET_MAP = {
  none: 0,
  foliage: 1,
  stone: 2,
  wood: 3,
  terrain: 4,
  enamel: 5,
  metal: 6,
  water: 7,
  emissive: 8,
  iceJade: 9,
  contactShadow: 10,
  shoreRipple: 11,
};

const TEXTURE_MAP = {
  none: 0,
  foliage: 1,
  stone: 2,
  stucco: 3,
  bark: 4,
  shingle: 5,
  terracotta: 6,
  meadow: 7,
  wheat: 8,
  rock: 9,
  sand: 10,
  ice: 11,
  coastline: 12,
  contactShadow: 13,
  wood: 14,
  roadDecal: 15,
  courtyardDecal: 16,
  roadDirtTrack: 17,
  roadFlagstone: 18,
  roadSlatePave: 19,
  roadGardenLane: 20,
};

const ANIM_MAP = {
  static: 0,
  spinZ: 1,
  spinX: 2,
  bobShip: 3,
  orbitFalcon: 4,
  flutterBanner: 5,
  flickerFlame: 6,
  riseSmoke: 7,
  rotateY: 8,
  elevatorY: 9,
};

// Build reverse lookup from SharedHexMaterials -> { textureId, presetOverride }
function buildSharedMaterialLookup() {
  const lib = getSharedHexMaterials();
  const lookup = new Map();

  const assign = (mat, texKey, presetKey) => {
    if (mat) lookup.set(mat, { texKey, presetKey });
  };

  assign(lib.walnutWood, 'wood', 'wood');
  assign(lib.brushedBrass, 'none', 'metal');
  assign(lib.agedBronze, 'none', 'metal');
  assign(lib.weatheredIron, 'none', 'metal');
  assign(lib.goldLeaf, 'none', 'metal');
  assign(lib.silverSteel, 'none', 'metal');

  assign(lib.northernGranite, 'stone', 'stone');
  assign(lib.darkSlate, 'rock', 'stone');
  assign(lib.slateShingle, 'shingle', 'stone');
  assign(lib.terracottaTile, 'terracotta', 'stone');
  assign(lib.woodShingle, 'shingle', 'wood');
  assign(lib.carraraMarble, 'stucco', 'stone');
  assign(lib.creamLimestone, 'stucco', 'stone');
  assign(lib.roadCauseway, 'stone', 'stone');
  assign(lib.causewayFillet, 'none', 'metal');
  assign(lib.rimInkHairline, 'none', 'none');
  assign(lib.goldenLimestone, 'stone', 'stone');
  assign(lib.redSandstone, 'stone', 'stone');
  assign(lib.terracottaBrick, 'terracotta', 'stone');
  assign(lib.ochreClay, 'sand', 'terrain');
  assign(lib.dornishAdobe, 'stucco', 'stone');
  assign(lib.charredBasalt, 'rock', 'stone');
  assign(lib.volcanicObsidian, 'rock', 'metal');
  assign(lib.whiteChalk, 'rock', 'stone');

  assign(lib.darkTimber, 'bark', 'wood');
  assign(lib.oakTimber, 'wood', 'wood');
  assign(lib.birchWeirwood, 'bark', 'wood');
  assign(lib.thatchStraw, 'wheat', 'wood');
  assign(lib.burlapSack, 'wheat', 'wood');

  assign(lib.pineDark, 'foliage', 'foliage');
  assign(lib.pineEmerald, 'foliage', 'foliage');
  assign(lib.cedarLush, 'foliage', 'foliage');
  assign(lib.weirwoodCrimson, 'foliage', 'foliage');
  assign(lib.autumnGold, 'foliage', 'foliage');
  assign(lib.autumnRusset, 'foliage', 'foliage');
  assign(lib.meadowEmerald, 'foliage', 'foliage');
  assign(lib.hedgeBoxwood, 'foliage', 'foliage');
  assign(lib.cropCarpet, 'wheat', 'terrain');
  assign(lib.wheatGold, 'wheat', 'foliage');
  assign(lib.snowPure, 'ice', 'terrain');
  assign(lib.glacialIce, 'ice', 'iceJade');
  assign(lib.fleeceWhite, 'foliage', 'foliage');
  assign(lib.emberGlow, 'none', 'emissive');
  assign(lib.magmaGlow, 'none', 'emissive');
  assign(lib.lanternGlow, 'none', 'emissive');
  assign(lib.waterClear, 'none', 'water');
  assign(lib.waterDeep, 'none', 'water');
  assign(lib.waterTeal, 'none', 'water');
  assign(lib.waterFoam, 'none', 'none');

  return lookup;
}

function classifyMaterial(mat, mesh, sharedLookup, contextHint, terrainHint = null, houseHint = null) {
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (!m) {
    return {
      preset: PRESET_MAP.stone,
      textureId: TEXTURE_MAP.none,
      rgba: [0.8, 0.78, 0.74, 1.0],
      emissive: [0, 0, 0],
      roughness: 0.82,
      metalness: 0.0,
      doubleSided: false,
      transparent: false,
      flatShaded: false,
      skip: false,
    };
  }

  // Skip completely invisible overlay meshes (highlight rings, robbed frost placeholders, hit colliders)
  if (!mesh.visible) return { skip: true };
  const opacity = typeof m.opacity === 'number' ? m.opacity : 1.0;
  if (m.transparent && opacity <= 0.005) return { skip: true };
  if (m.colorWrite === false) return { skip: true };

  // Detect contact shadow decals (tiny flat planes with radial alpha or tagged name)
  const nameLower = `${mesh.name || ''} ${m.name || ''}`.toLowerCase();
  if (
    nameLower.includes('contactshadow') ||
    nameLower.includes('contact_ao') ||
    nameLower.includes('contactao') ||
    (m.transparent && m.depthWrite === false && opacity < 0.55 && m.color && m.color.r < 0.15 && m.color.g < 0.15 && m.color.b < 0.15)
  ) {
    return {
      preset: PRESET_MAP.contactShadow,
      textureId: TEXTURE_MAP.contactShadow,
      rgba: [0.06, 0.05, 0.04, Math.min(0.42, opacity)],
      emissive: [0, 0, 0],
      roughness: 1.0,
      metalness: 0.0,
      doubleSided: false,
      transparent: true,
      flatShaded: false,
      skip: false,
    };
  }

  // Flowing water & shoreline ripple ShaderMaterial detection
  if (m.isShaderMaterial) {
    if (nameLower.includes('shoreripple') || mesh.geometry?.attributes?.aDist) {
      return {
        preset: PRESET_MAP.shoreRipple,
        textureId: TEXTURE_MAP.none,
        rgba: [1.0, 1.0, 1.0, 1.0],
        emissive: [0, 0, 0],
        roughness: 0.9,
        metalness: 0.0,
        doubleSided: true,
        transparent: true,
        flatShaded: false,
        skip: false,
      };
    }
    const u = m.uniforms || {};
    if (u.uShallowColor || u.uDeepColor || u.uWaterTime || nameLower.includes('water') || nameLower.includes('shore')) {
      const c = u.uShallowColor?.value || u.uMidColor?.value || u.uColor?.value;
      const r = c ? c.r : 0.34;
      const g = c ? c.g : 0.62;
      const b = c ? c.b : 0.74;
      return {
        preset: PRESET_MAP.water,
        textureId: TEXTURE_MAP.none,
        rgba: [r, g, b, u.uOpacity?.value ?? 0.92],
        emissive: [0.02, 0.06, 0.08],
        roughness: 0.22,
        metalness: 0.05,
        doubleSided: m.side === THREE.DoubleSide,
        transparent: true,
        flatShaded: false,
        skip: false,
      };
    }
    return { skip: true };
  }

  const known = sharedLookup.get(m);
  let presetKey = known?.presetKey || m.userData?.painterlyPreset || 'stone';
  let texKey = known?.texKey || 'none';

  if (contextHint === 'coastline') {
    if (m.vertexColors) {
      texKey = 'coastline';
      presetKey = 'terrain';
    } else if (m.emissive && m.emissiveIntensity > 0.4) {
      presetKey = 'emissive';
    }
  } else if (contextHint === 'nightKing') {
    if (m.transparent || nameLower.includes('jade') || (m.color && m.color.b > m.color.r * 1.15 && m.color.g > 0.55)) {
      presetKey = 'iceJade';
      texKey = 'ice';
    } else if (m.emissive && m.emissiveIntensity > 0.5) {
      presetKey = 'emissive';
    }
  } else if (contextHint === 'harbor' && (mesh.userData?.isGroundTerrace || nameLower.includes('harborlandwardterrace'))) {
    // Land-fused Harbor coastal terrace apron (#391/#399): route through Global Domain-Warped Voronoi Terrain Shader!
    const col = m.color || new THREE.Color(0xffffff);
    return {
      preset: PRESET_MAP.terrain,
      textureId: TEXTURE_MAP.none,
      rgba: [linearToSrgb(col.r), linearToSrgb(col.g), linearToSrgb(col.b), 1.0],
      emissive: [0, 0, 0],
      roughness: 0.90,
      metalness: 0.0,
      doubleSided: m.side === THREE.DoubleSide,
      transparent: false,
      flatShaded: false,
      skip: false,
    };
  } else if (contextHint === 'harbor' && m.isMeshBasicMaterial && m.transparent && opacity <= 0.45 && m.depthWrite === false) {
    // Calm translucent pale-jade inner sheltered harbor basin water (#361 Embracing U-Shaped Harbors!)
    const col = m.color || new THREE.Color(0x76cac4);
    return {
      preset: PRESET_MAP.none,
      textureId: TEXTURE_MAP.none,
      rgba: [linearToSrgb(col.r), linearToSrgb(col.g), linearToSrgb(col.b), opacity],
      emissive: [0, 0, 0],
      roughness: 0.25,
      metalness: 0.0,
      doubleSided: true,
      transparent: true,
      flatShaded: false,
      skip: false,
    };
  } else if (contextHint === 'housePiece') {
    if (
      m.transparent &&
      (m.depthWrite === false || m.polygonOffset || nameLower.includes('decal') || nameLower.includes('lane') || nameLower.includes('courtyard') || nameLower.includes('clearing') || nameLower.includes('roadbed'))
    ) {
      // Ground-flush Outlanders-style road surface decal (4 distinct House materials, ZERO polka-dot pebbles!)
      // or soft warm packed-earth village clearing decal!
      const isRoadDecal =
        (typeof m.polygonOffsetFactor === 'number' && m.polygonOffsetFactor <= -2) ||
        nameLower.includes('roaddecal') ||
        nameLower.includes('road') ||
        nameLower.includes('lane') ||
        nameLower.includes('track');
      let decalTexId = TEXTURE_MAP.courtyardDecal;
      if (isRoadDecal) {
        if (nameLower.includes('roaddirttrack')) decalTexId = TEXTURE_MAP.roadDirtTrack;
        else if (nameLower.includes('roadflagstone')) decalTexId = TEXTURE_MAP.roadFlagstone;
        else if (nameLower.includes('roadslatepave')) decalTexId = TEXTURE_MAP.roadSlatePave;
        else if (nameLower.includes('roadgardenlane')) decalTexId = TEXTURE_MAP.roadGardenLane;
        else if (houseHint === 'stark' || houseHint === 'greyjoy') decalTexId = TEXTURE_MAP.roadDirtTrack;
        else if (houseHint === 'lannister' || houseHint === 'arryn') decalTexId = TEXTURE_MAP.roadFlagstone;
        else if (houseHint === 'targaryen' || houseHint === 'baratheon') decalTexId = TEXTURE_MAP.roadSlatePave;
        else if (houseHint === 'tyrell' || houseHint === 'martell') decalTexId = TEXTURE_MAP.roadGardenLane;
        else decalTexId = TEXTURE_MAP.roadDirtTrack;
      }
      return {
        preset: PRESET_MAP.terrain,
        textureId: decalTexId,
        rgba: [1.0, 1.0, 1.0, Math.min(1.0, Math.max(0.85, opacity))],
        emissive: [0, 0, 0],
        roughness: 0.94,
        metalness: 0.0,
        doubleSided: false,
        transparent: true,
        flatShaded: false,
        skip: false,
      };
    }
    if (m.emissive && m.emissiveIntensity > 0.5) {
      presetKey = 'emissive';
    } else if (m.metalness > 0.55) {
      presetKey = 'metal';
    } else if (presetKey === 'enamel' || presetKey === 'stone') {
      texKey = presetKey === 'stone' ? 'stone' : 'none';
    }
  } else if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) > 0.45) {
    presetKey = 'emissive';
    texKey = 'none';
  } else if (m.metalness > 0.55) {
    presetKey = 'metal';
  } else if (m.vertexColors && !known) {
    // 3-Mode Voronoi Protection (#432): ONLY true HexTerrain_* ground disks route through Global Voronoi `terrain` shader!
    // Local diorama props (Dothraki #B99669 Godsway road, Casterly mine yard, Tarth sandy beach, feathered hill skirts)
    // stay matte watercolor `stone` so they keep 100% of their authentic sculpted colors!
    const isTrueHexTerrain =
      contextHint !== 'hex' ||
      nameLower.includes('hexterrain') ||
      Boolean(m.userData?.terrainContour);
    presetKey = isTrueHexTerrain ? 'terrain' : 'stone';
    if (texKey === 'none' && isTrueHexTerrain) {
      if (terrainHint === 'fields') texKey = 'wheat';
      else if (terrainHint === 'hills') texKey = 'sand';
      else if (terrainHint === 'mountains') texKey = 'rock';
      else if (terrainHint === 'desert') texKey = nameLower.includes('winter') ? 'ice' : 'sand';
      else texKey = 'meadow';
    }
  } else if (presetKey === 'terrain') {
    const isTrueHexTerrain =
      contextHint !== 'hex' ||
      nameLower.includes('hexterrain') ||
      Boolean(m.userData?.terrainContour);
    if (!isTrueHexTerrain) {
      presetKey = 'stone';
      texKey = 'none';
    } else if (texKey === 'none') {
      if (terrainHint === 'fields') texKey = 'wheat';
      else if (terrainHint === 'hills') texKey = 'sand';
      else if (terrainHint === 'mountains') texKey = 'rock';
      else if (terrainHint === 'desert') texKey = 'ice';
      else texKey = 'meadow';
    }
  }

  const col = m.color || new THREE.Color(0xffffff);
  const em = m.emissive || new THREE.Color(0x000000);
  const emI = typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : 1.0;

  return {
    preset: PRESET_MAP[presetKey] ?? PRESET_MAP.stone,
    textureId: TEXTURE_MAP[texKey] ?? TEXTURE_MAP.none,
    rgba: [linearToSrgb(col.r), linearToSrgb(col.g), linearToSrgb(col.b), opacity],
    emissive: [linearToSrgb(em.r) * emI, linearToSrgb(em.g) * emI, linearToSrgb(em.b) * emI],
    roughness: typeof m.roughness === 'number' ? m.roughness : 0.82,
    metalness: typeof m.metalness === 'number' ? m.metalness : 0.0,
    doubleSided: m.side === THREE.DoubleSide,
    transparent: Boolean(m.transparent && opacity < 0.995),
    flatShaded: Boolean(m.flatShading),
    skip: false,
  };
}

function detectAnimationHint(mesh, rootInverseMatrix) {
  let curr = mesh;
  let animatedNode = null;
  let animName = '';
  while (curr) {
    const n = (curr.name || '').toLowerCase();
    if (
      curr.userData?.animated ||
      n.includes('sail') ||
      n.includes('wheel') ||
      n.includes('ship') ||
      n.includes('falcon') ||
      n.includes('banner') ||
      n.includes('pennant') ||
      n.includes('smoke') ||
      n.includes('flame') ||
      n.includes('brazier') ||
      n.includes('elevator') ||
      n.includes('winch') ||
      n.includes('halo')
    ) {
      animatedNode = curr;
      animName = n;
      break;
    }
    curr = curr.parent;
  }

  if (!animatedNode) {
    return { animKind: ANIM_MAP.static, pivot: [0, 0, 0], param: [0, 0] };
  }

  const pivotVec = new THREE.Vector3();
  animatedNode.getWorldPosition(pivotVec);
  if (rootInverseMatrix) pivotVec.applyMatrix4(rootInverseMatrix);

  if (animName.includes('windmill') || (animName.includes('sail') && !animName.includes('ship'))) {
    return { animKind: ANIM_MAP.spinZ, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [0.85, 0] };
  }
  if (animName.includes('wheel')) {
    return { animKind: ANIM_MAP.spinX, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [1.4, 0] };
  }
  if (animName.includes('ship') || animName.includes('boat') || animName.includes('galley')) {
    return { animKind: ANIM_MAP.bobShip, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [1.5, 0.024] };
  }
  if (animName.includes('falcon')) {
    return { animKind: ANIM_MAP.orbitFalcon, pivot: [0, pivotVec.y, 0], param: [0.65, Math.hypot(pivotVec.x, pivotVec.z)] };
  }
  if (animName.includes('banner') || animName.includes('pennant')) {
    return { animKind: ANIM_MAP.flutterBanner, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [3.2, 0.08] };
  }
  if (animName.includes('flame') || animName.includes('brazier')) {
    return { animKind: ANIM_MAP.flickerFlame, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [5.0, 0.14] };
  }
  if (animName.includes('smoke')) {
    return { animKind: ANIM_MAP.riseSmoke, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [0.8, 0.08] };
  }
  if (animName.includes('elevator') || animName.includes('winch')) {
    return { animKind: ANIM_MAP.elevatorY, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [0.45, 0.22] };
  }
  if (animName.includes('halo')) {
    return { animKind: ANIM_MAP.rotateY, pivot: [pivotVec.x, pivotVec.y, pivotVec.z], param: [0.45, 0] };
  }
  return { animKind: ANIM_MAP.static, pivot: [0, 0, 0], param: [0, 0] };
}

function extractSubmeshes(rootObject, sharedLookup, options = {}) {
  const {
    contextHint = 'hex',
    terrainHint = null,
    houseHint = null,
    rootInverseMatrix = null,
    skipFilter = null,
  } = options;

  rootObject.updateMatrixWorld(true);
  const submeshes = [];
  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  const combinedMat = new THREE.Matrix4();

  const processMesh = (mesh, instanceMat = null) => {
    const geo = mesh.geometry;
    if (!geo || !geo.attributes?.position) return;
    if (geo.isInstancedBufferGeometry) return; // GPU weather handled natively in Swift/Metal
    if (skipFilter && skipFilter(mesh)) return;

    const matInfo = classifyMaterial(mesh.material, mesh, sharedLookup, contextHint, terrainHint, houseHint);
    if (matInfo.skip) return;

    combinedMat.copy(mesh.matrixWorld);
    if (instanceMat) combinedMat.multiply(instanceMat);
    if (rootInverseMatrix) combinedMat.premultiply(rootInverseMatrix);

    const det = combinedMat.determinant();
    const flipWinding = det < 0;
    normalMat.getNormalMatrix(combinedMat);

    const posAttr = geo.attributes.position;
    let normAttr = geo.attributes.normal;
    if (!normAttr) {
      geo.computeVertexNormals();
      normAttr = geo.attributes.normal;
    }
    let uvAttr = geo.attributes.uv;
    if (matInfo.preset === PRESET_MAP.shoreRipple && geo.attributes.aDist) {
      const distAttr = geo.attributes.aDist;
      const packed = new Float32Array(distAttr.count * 2);
      for (let i = 0; i < distAttr.count; i++) {
        packed[i * 2] = distAttr.getX(i);
        packed[i * 2 + 1] = 0;
      }
      uvAttr = new THREE.BufferAttribute(packed, 2);
    }
    const colAttr = geo.attributes.color;
    const indexAttr = geo.index;

    const vCount = posAttr.count;
    if (vCount === 0) return;

    // Transform positions & normals into asset-local coordinates and compute tight AABB
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = 0; i < vCount; i++) {
      tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(combinedMat);
      positions[i * 3] = tmpPos.x;
      positions[i * 3 + 1] = tmpPos.y;
      positions[i * 3 + 2] = tmpPos.z;
      if (tmpPos.x < minX) minX = tmpPos.x;
      if (tmpPos.y < minY) minY = tmpPos.y;
      if (tmpPos.z < minZ) minZ = tmpPos.z;
      if (tmpPos.x > maxX) maxX = tmpPos.x;
      if (tmpPos.y > maxY) maxY = tmpPos.y;
      if (tmpPos.z > maxZ) maxZ = tmpPos.z;

      if (normAttr) {
        tmpNorm.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
      } else {
        tmpNorm.set(0, 1, 0);
      }
      if (!Number.isFinite(tmpNorm.x) || !Number.isFinite(tmpNorm.y) || !Number.isFinite(tmpNorm.z)) {
        tmpNorm.set(0, 1, 0);
      }
      normals[i * 3] = tmpNorm.x;
      normals[i * 3 + 1] = tmpNorm.y;
      normals[i * 3 + 2] = tmpNorm.z;
    }

    // Build index list
    let indices;
    if (indexAttr) {
      const iCount = indexAttr.count;
      indices = vCount <= 65535 ? new Uint16Array(iCount) : new Uint32Array(iCount);
      for (let i = 0; i < iCount; i += 3) {
        const a = indexAttr.getX(i);
        const b = indexAttr.getX(i + 1);
        const c = indexAttr.getX(i + 2);
        if (flipWinding) {
          indices[i] = a;
          indices[i + 1] = c;
          indices[i + 2] = b;
        } else {
          indices[i] = a;
          indices[i + 1] = b;
          indices[i + 2] = c;
        }
      }
    } else {
      const iCount = Math.floor(vCount / 3) * 3;
      indices = vCount <= 65535 ? new Uint16Array(iCount) : new Uint32Array(iCount);
      for (let i = 0; i < iCount; i += 3) {
        if (flipWinding) {
          indices[i] = i;
          indices[i + 1] = i + 2;
          indices[i + 2] = i + 1;
        } else {
          indices[i] = i;
          indices[i + 1] = i + 1;
          indices[i + 2] = i + 2;
        }
      }
    }

    if (indices.length === 0) return;

    const animInfo = detectAnimationHint(mesh, rootInverseMatrix);

    submeshes.push({
      vCount,
      positions,
      normals,
      uvAttr,
      colAttr,
      indices,
      bboxMin: [minX, minY, minZ],
      bboxMax: [maxX, maxY, maxZ],
      matInfo,
      animInfo,
      castShadow: Boolean(mesh.castShadow),
    });
  };

  rootObject.traverse((obj) => {
    if (!obj.visible) return;
    if (obj.isInstancedMesh) {
      const instMat = new THREE.Matrix4();
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat);
        processMesh(obj, instMat);
      }
    } else if (obj.isMesh) {
      processMesh(obj, null);
    }
  });

  return submeshes;
}

function encodeWCMeshBinary(submeshes) {
  // Compute exact total byte size (WCM2 full lossless Float32: 36B per vertex)
  let totalBytes = 16; // File header
  for (const sm of submeshes) {
    const useU32 = sm.vCount > 65535;
    const vertBytes = sm.vCount * 36;
    const rawIdxBytes = useU32 ? sm.indices.length * 4 : sm.indices.length * 2;
    const paddedIdxBytes = (rawIdxBytes + 3) & ~3;
    totalBytes += 96 + vertBytes + paddedIdxBytes;
  }

  const buf = Buffer.alloc(totalBytes);
  let off = 0;

  // File Header (16B): WCM2 lossless Float32 format (version=2)
  buf.write('WCM2', off, 4, 'ascii'); off += 4;
  buf.writeUInt32LE(2, off); off += 4;
  buf.writeUInt32LE(submeshes.length, off); off += 4;
  buf.writeUInt32LE(0, off); off += 4;

  for (const sm of submeshes) {
    const useU32 = sm.vCount > 65535;
    const hasVC = Boolean(sm.colAttr);
    const hasUV = Boolean(sm.uvAttr);
    let flags = 0;
    if (hasVC) flags |= 1 << 0;
    if (hasUV) flags |= 1 << 1;
    if (sm.matInfo.doubleSided) flags |= 1 << 2;
    if (sm.matInfo.transparent) flags |= 1 << 3;
    if (useU32) flags |= 1 << 4;
    if (sm.castShadow) flags |= 1 << 5;
    if (sm.matInfo.flatShaded) flags |= 1 << 6;

    // Submesh Header (96B)
    buf.writeUInt32LE(sm.vCount, off); off += 4;
    buf.writeUInt32LE(sm.indices.length, off); off += 4;
    buf.writeUInt32LE(flags, off); off += 4;
    buf.writeUInt8(sm.matInfo.preset, off); off += 1;
    buf.writeUInt8(sm.matInfo.textureId, off); off += 1;
    buf.writeUInt8(sm.animInfo.animKind, off); off += 1;
    buf.writeUInt8(0, off); off += 1;

    for (let k = 0; k < 4; k++) { buf.writeFloatLE(sm.matInfo.rgba[k], off); off += 4; }
    for (let k = 0; k < 3; k++) { buf.writeFloatLE(sm.matInfo.emissive[k], off); off += 4; }
    buf.writeFloatLE(sm.matInfo.roughness, off); off += 4;
    buf.writeFloatLE(sm.matInfo.metalness, off); off += 4;

    const [minX, minY, minZ] = sm.bboxMin;
    const [maxX, maxY, maxZ] = sm.bboxMax;
    buf.writeFloatLE(minX, off); off += 4;
    buf.writeFloatLE(minY, off); off += 4;
    buf.writeFloatLE(minZ, off); off += 4;
    buf.writeFloatLE(maxX, off); off += 4;
    buf.writeFloatLE(maxY, off); off += 4;
    buf.writeFloatLE(maxZ, off); off += 4;

    buf.writeFloatLE(sm.animInfo.pivot[0], off); off += 4;
    buf.writeFloatLE(sm.animInfo.pivot[1], off); off += 4;
    buf.writeFloatLE(sm.animInfo.pivot[2], off); off += 4;
    buf.writeFloatLE(sm.animInfo.param[0], off); off += 4;
    buf.writeFloatLE(sm.animInfo.param[1], off); off += 4;

    // Full Lossless Float32 Vertices (36B each: pos f32x3, norm f32x3, uv f32x2, color u8x4)
    for (let i = 0; i < sm.vCount; i++) {
      buf.writeFloatLE(sm.positions[i * 3], off); off += 4;
      buf.writeFloatLE(sm.positions[i * 3 + 1], off); off += 4;
      buf.writeFloatLE(sm.positions[i * 3 + 2], off); off += 4;

      buf.writeFloatLE(sm.normals[i * 3], off); off += 4;
      buf.writeFloatLE(sm.normals[i * 3 + 1], off); off += 4;
      buf.writeFloatLE(sm.normals[i * 3 + 2], off); off += 4;

      if (hasUV) {
        buf.writeFloatLE(sm.uvAttr.getX(i), off); off += 4;
        buf.writeFloatLE(sm.uvAttr.getY(i), off); off += 4;
      } else {
        buf.writeFloatLE(0, off); off += 4;
        buf.writeFloatLE(0, off); off += 4;
      }

      if (hasVC) {
        const cr = Math.max(0, Math.min(255, Math.round(linearToSrgb(sm.colAttr.getX(i)) * 255)));
        const cg = Math.max(0, Math.min(255, Math.round(linearToSrgb(sm.colAttr.getY(i)) * 255)));
        const cb = Math.max(0, Math.min(255, Math.round(linearToSrgb(sm.colAttr.getZ(i)) * 255)));
        buf.writeUInt8(cr, off); off += 1;
        buf.writeUInt8(cg, off); off += 1;
        buf.writeUInt8(cb, off); off += 1;
        buf.writeUInt8(255, off); off += 1;
      } else {
        buf.writeUInt32LE(0xffffffff, off); off += 4;
      }
    }

    // Indices
    if (useU32) {
      for (let i = 0; i < sm.indices.length; i++) {
        buf.writeUInt32LE(sm.indices[i], off); off += 4;
      }
    } else {
      for (let i = 0; i < sm.indices.length; i++) {
        buf.writeUInt16LE(sm.indices[i], off); off += 2;
      }
      if ((sm.indices.length & 1) === 1) {
        buf.writeUInt16LE(0, off); off += 2;
      }
    }
  }

  // Raw RFC-1951 DEFLATE envelope (`WCMZ` + uncompressedSize u32LE + raw deflate stream)
  // Decodes directly in 1 call via Apple `Compression` (`COMPRESSION_ZLIB`)!
  const deflated = zlib.deflateRawSync(buf, { level: 9 });
  const wrapped = Buffer.alloc(8 + deflated.length);
  wrapped.write('WCMZ', 0, 4, 'ascii');
  wrapped.writeUInt32LE(buf.length, 4);
  deflated.copy(wrapped, 8);
  return { rawBytes: buf.length, compressed: wrapped };
}

function writeAsset(relPath, submeshes, manifestEntries, extraMeta = null) {
  const fullPath = path.join(OUT_ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const { rawBytes, compressed } = encodeWCMeshBinary(submeshes);
  fs.writeFileSync(fullPath, compressed);

  let verts = 0;
  let tris = 0;
  for (const sm of submeshes) {
    verts += sm.vCount;
    tris += Math.floor(sm.indices.length / 3);
  }
  const entry = {
    path: relPath,
    submeshes: submeshes.length,
    vertices: verts,
    triangles: tris,
    rawBytes,
    compressedBytes: compressed.length,
  };
  if (extraMeta) Object.assign(entry, extraMeta);
  manifestEntries.push(entry);
  return { verts, tris, rawBytes, compressedBytes: compressed.length };
}

async function main() {
  const t0 = performance.now();
  fs.rmSync(OUT_ROOT, { recursive: true, force: true });
  fs.mkdirSync(OUT_ROOT, { recursive: true });

  const sharedLookup = buildSharedMaterialLookup();
  const manifest = [];
  let grandCompressed = 0;
  let grandRaw = 0;
  let grandTris = 0;
  let grandVerts = 0;

  const track = (s) => {
    grandCompressed += s.compressedBytes;
    grandRaw += s.rawBytes;
    grandTris += s.tris;
    grandVerts += s.verts;
  };

  // 1. Export all 37 unique Game of Thrones 3D Hex Dioramas (excluding dynamic number plaque & GPU weather)
  console.log(`Exporting ${ALL_SCENE_IDS.length} unique GoT 3D Hex Dioramas...`);
  for (const sceneId of ALL_SCENE_IDS) {
    const lore = SCENE_LORE[sceneId];
    const terrain = lore.terrain;
    const tile = {
      id: `hex_${sceneId}`,
      index: 0,
      q: 0,
      r: 0,
      terrain,
      resource: TERRAIN_TO_RESOURCE[terrain],
      sceneId,
      numberToken: null, // Native Metal renders dynamic Front-Rim Bronze Plaques live!
      tokenLetter: null,
      pips: 0,
      hasRobber: false,
    };
    // Pass all 6 edges as interior self-biome so exported hex dioramas stay 100% brick-free & cliff-free;
    // native Metal dynamically blends ANY 6 randomized neighbors in GPU shader & adds coastal cliffs only on sea edges!
    const allInteriorNeighbors = {
      edgeNeighborSceneIds: [
        sceneId, sceneId, sceneId, sceneId, sceneId, sceneId,
      ],
      worldPos: { x: 0, z: 0 },
    };
    const handle = createHexDiorama(tile, { x: 0, z: 0 }, HEX_RADIUS, allInteriorNeighbors);
    const submeshes = extractSubmeshes(handle.group, sharedLookup, {
      contextHint: 'hex',
      terrainHint: terrain,
    });
    track(writeAsset(`hexes/${sceneId}.wcmesh.gz`, submeshes, manifest));
    handle.dispose();
  }

  // 2. Export all 8 Great Houses x 3 Heirloom Piece Types = 24 Miniatures
  console.log(`Exporting ${ALL_HOUSES.length * 3} Great House heirloom miniatures...`);
  for (const house of ALL_HOUSES) {
    const road = createHouseRoad(house);
    track(
      writeAsset(
        `pieces/house_${house}_road.wcmesh.gz`,
        extractSubmeshes(road, sharedLookup, { contextHint: 'housePiece', houseHint: house }),
        manifest
      )
    );
    const settlement = createHouseSettlement(house);
    track(
      writeAsset(
        `pieces/house_${house}_settlement.wcmesh.gz`,
        extractSubmeshes(settlement, sharedLookup, { contextHint: 'housePiece', houseHint: house }),
        manifest
      )
    );
    const city = createHouseCity(house);
    track(
      writeAsset(
        `pieces/house_${house}_city.wcmesh.gz`,
        extractSubmeshes(city, sharedLookup, { contextHint: 'housePiece', houseHint: house }),
        manifest
      )
    );
  }

  // 3. Export Museum-Carved Ice-Jade Night King Robber Statue
  console.log('Exporting Ice-Jade Night King statue...');
  const nk = createNightKingStatue();
  track(
    writeAsset(
      'pieces/night_king.wcmesh.gz',
      extractSubmeshes(nk.group, sharedLookup, { contextHint: 'nightKing' }),
      manifest
    )
  );
  nk.dispose();

  // 4. Export all 9 Bespoke Concept Sheet 07 Harbor Piers & Ships (canonical local frame at edge.midpoint, +Z = sea)
  console.log('Exporting 9 bespoke Harbor Piers & Ships...');
  const topo19 = BOARD_TOPOLOGIES.standard_19;
  const harborSpecs = topo19.harborSlots.map((slot, i) => ({
    id: `harbor_${i}`,
    type: slot.defaultType,
    portId: slot.defaultPortId,
    coastalEdgeId: slot.coastalEdgeId,
    vertexIds: slot.vertexIds,
    oceanPos: slot.oceanPos,
    angleY: slot.angleY,
  }));
  const harborsLayer = createHarborsLayer();
  harborsLayer.syncHarbors(harborSpecs, topo19, 0.0);
  harborsLayer.group.updateMatrixWorld(true);

  for (let i = 0; i < harborSpecs.length; i++) {
    const spec = harborSpecs[i];
    const edge = topo19.edgeById[spec.coastalEdgeId];
    const harborChild = harborsLayer.group.children.find((c) =>
      c.name.startsWith(`Harbor_${spec.id}_`)
    );
    if (!edge || !harborChild) continue;
    const styleName = harborChild.name.replace(`Harbor_${spec.id}_`, '');

    const outDx = spec.oceanPos.x - edge.midpoint.x;
    const outDz = spec.oceanPos.z - edge.midpoint.z;
    const outLen = Math.hypot(outDx, outDz) || 1;
    const rotY = Math.atan2(outDx / outLen, outDz / outLen);

    const frameMat = new THREE.Matrix4()
      .makeTranslation(edge.midpoint.x, 0, edge.midpoint.z)
      .multiply(new THREE.Matrix4().makeRotationY(rotY));
    const invFrame = frameMat.clone().invert();

    // Locate @pieces's petite upright HarborSignpostBadge (#433) so we record its exact local quay position
    // and skip its Three.js meshes (native Metal renders a crisp 512x416 upright oak-and-bronze Harbor Signpost!)
    let badgeGroupRef = null;
    const badgeLocalPos = new THREE.Vector3(0.34, 0.036, 0.28);
    harborChild.traverse((obj) => {
      if (obj.name === 'HarborSignpostBadge') {
        badgeGroupRef = obj;
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        wp.applyMatrix4(invFrame);
        badgeLocalPos.copy(wp);
      } else if (!badgeGroupRef && obj.isMesh && obj.geometry?.type === 'CircleGeometry' && obj.geometry.parameters?.radius >= 0.18 && obj.geometry.parameters?.radius <= 0.55) {
        badgeGroupRef = obj.parent;
        const wp = new THREE.Vector3();
        obj.parent.getWorldPosition(wp);
        wp.applyMatrix4(invFrame);
        badgeLocalPos.copy(wp);
      }
    });

    const isDescendantOf = (node, ancestor) => {
      let cur = node;
      while (cur) {
        if (cur === ancestor) return true;
        cur = cur.parent;
      }
      return false;
    };

    const submeshes = extractSubmeshes(harborChild, sharedLookup, {
      contextHint: 'harbor',
      rootInverseMatrix: invFrame,
      skipFilter: (mesh) => {
        // Skip dynamic hit targets & signpost badge group (native Metal renders crisp upright oak-bronze Harbor Signpost!)
        if (mesh.userData?.harborHitTarget) return true;
        if (badgeGroupRef && isDescendantOf(mesh, badgeGroupRef)) return true;
        if (mesh.geometry?.type === 'CircleGeometry' && mesh.geometry.parameters?.radius >= 0.18) {
          return true;
        }
        return false;
      },
    });
    track(
      writeAsset(`harbors/harbor_${styleName}.wcmesh.gz`, submeshes, manifest, {
        badgePos: [
          Number(badgeLocalPos.x.toFixed(4)),
          Number(badgeLocalPos.y.toFixed(4)),
          Number(badgeLocalPos.z.toFixed(4)),
        ],
      })
    );
  }
  harborsLayer.dispose();

  // 5. Export Surrounding Watercolor Mainland Coastlines for all 3 Map Scales (19 / 30 / 37 hexes)
  console.log('Exporting 3 Watercolor Mainland Coastline presets...');
  for (const presetId of ['standard_19', 'extended_30', 'grand_37']) {
    const topo = BOARD_TOPOLOGIES[presetId];
    const boardOuterR = computeTopologyOuterRadius(topo);
    const scale = Math.max(1.0, boardOuterR / 10.6);
    const coastHandle = buildSurroundingContinents(scale);
    const submeshes = extractSubmeshes(coastHandle.group, sharedLookup, {
      contextHint: 'coastline',
    });
    track(writeAsset(`coastlines/coast_${presetId}.wcmesh.gz`, submeshes, manifest));
    coastHandle.dispose();
  }

  // Write manifest.json
  const manifestObj = {
    version: 1,
    generatedAt: new Date().toISOString(),
    totals: {
      assetCount: manifest.length,
      vertices: grandVerts,
      triangles: grandTris,
      rawBytes: grandRaw,
      compressedBytes: grandCompressed,
    },
    assets: manifest,
  };
  fs.writeFileSync(
    path.join(OUT_ROOT, 'manifest.json'),
    JSON.stringify(manifestObj, null, 2)
  );

  const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(
    `\nExported ${manifest.length} native Metal .wcmesh.gz assets in ${elapsedSec}s:` +
      `\n  Vertices   : ${grandVerts.toLocaleString()}` +
      `\n  Triangles  : ${grandTris.toLocaleString()}` +
      `\n  Raw binary : ${(grandRaw / (1024 * 1024)).toFixed(2)} MB` +
      `\n  Compressed : ${(grandCompressed / (1024 * 1024)).toFixed(2)} MB (WCMZ raw-DEFLATE)`
  );
}

main().catch((err) => {
  console.error('Native asset export failed:', err);
  process.exit(1);
});
