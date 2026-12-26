/**
 * 18 Collector-Grade Unique Game of Thrones 3D Miniature Dioramas (`expansionScenes.ts`)
 * Powers 5–6 Player (30-Hex) & 7–8 Player (37-Hex) Grand Westeros & Essos Maps with
 * ZERO duplicate scenes within any resource type across all 37 hexes.
 *
 * Pass 4 Museum Craft Architecture (#73 + #74):
 * - ZERO flat pancake / biscuit blobs (`scale.y < 0.35` banned): every terrain slope, hill,
 *   dune, snowbank, and riverbed rides the continuous 8-ring sculpted hex terrain in `materials.ts`,
 *   topped ONLY by unmistakable upright miniature props (vertical wheat stalk clusters & cinched
 *   wheat sheaves, multi-tier trees, fluted gilded domes, faceted angular crags, arched stone
 *   bridges, vaulted halls, sheep, oxen, carts, boats, amphorae, and wooden fences).
 * - REAL GPU-ANIMATED FLOWING WATER (`createFlowingWaterMaterial` & `createFlowingRiverRibbon`
 *   ticked by `updateFlowingWaterUniforms` in `hexFactory.ts`) across every river, lake, cove,
 *   and fountain pool (`whispering_wood`, `tumbleton_market`, `isle_of_faces`, `rainwood_stormlands`,
 *   `lhazar_lamb_valleys`, `pentos_velvet_estates`, `sunspear_water_gardens`,
 *   `red_keep_crimson_cliffs`, `great_wyk_iron_crags`).
 * - ZERO mesh-to-mesh clipping: full architectural rework of `the_wall_castle_black` (faceted
 *   crystalline glacier cliff with tapered mountain flanks & freestanding exterior timber winch
 *   gantry + zigzag switchback stairs cleanly in front of the ice face) and `sunspear_water_gardens`
 *   (fluted gilded terracotta domes, scalloped flowing reflection pools, grounded parapet piers,
 *   lush palm/cypress/citrus groves & terracotta amphorae).
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  EXPANSION_SCENE_IDS,
  ExpansionSceneId,
  SceneId,
} from '../../../shared';
import type { SceneBuildResult } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addBroadleafTree,
  addCypressTree,
  addOrganicShrub,
  addPineTree,
  addSheepMiniature,
  addTowerCrenellations,
  addWheatSheaf,
  applyPainterlyStyle,
  createContactShadow,
  createFlowingRiverRibbon,
  createFlowingWaterMaterial,
  createSculptedCrag,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  markAnimated,
  shadowMesh,
} from './materials';

export { EXPANSION_SCENE_IDS };
export type { ExpansionSceneId };

export type TerrainHeightSampler = (x: number, z: number) => number;

const EXPANSION_SCENE_SET: ReadonlySet<string> = new Set<string>(
  EXPANSION_SCENE_IDS
);

export function isExpansionSceneId(
  sceneId: SceneId | string
): sceneId is ExpansionSceneId {
  return EXPANSION_SCENE_SET.has(sceneId);
}

/**
 * Cohesive HBO Westeros regional upper/lower terrain colors for all 18 expansion scenes.
 */
export const EXPANSION_SCENE_GROUND_HEX: Record<
  ExpansionSceneId,
  { upper: number; lower: number }
> = {
  rainwood_stormlands: { upper: 0x466d4a, lower: 0x2d4e38 },
  whispering_wood: { upper: 0x557d4f, lower: 0x36593c },
  isle_of_faces: { upper: 0x4d7954, lower: 0x2a6678 },
  bear_island_moors: { upper: 0x749556, lower: 0x4e6c46 },
  horn_hill_downs: { upper: 0x89aa5a, lower: 0x597d48 },
  lhazar_lamb_valleys: { upper: 0xb4a766, lower: 0x827c4a },
  tumbleton_market: { upper: 0xd4b56f, lower: 0xa28345 },
  castle_darry_plowlands: { upper: 0xc49f59, lower: 0x886738 },
  pentos_velvet_estates: { upper: 0xdabe7f, lower: 0xa98d52 },
  sunspear_water_gardens: { upper: 0xdca06a, lower: 0xaa6f42 },
  astapor_red_pyramids: { upper: 0xca754e, lower: 0x944b2f },
  meereen_great_pyramid: { upper: 0xd28c56, lower: 0x9b5c34 },
  red_keep_crimson_cliffs: { upper: 0xc06a4d, lower: 0x8a4431 },
  the_wall_castle_black: { upper: 0x8aaac4, lower: 0x56748e },
  golden_tooth_mines: { upper: 0x9e947f, lower: 0x6b685c },
  great_wyk_iron_crags: { upper: 0x5d6e80, lower: 0x3b4a5c },
  old_valyria_volcanoes: { upper: 0x4a414c, lower: 0x2c2633 },
  red_waste_vaes_tolorro: { upper: 0xd68c5a, lower: 0xa35e37 },
};

export interface ExpansionSceneHandle extends SceneBuildResult {
  group: THREE.Group;
  animate: (elapsedSec: number) => void;
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

// ============================================================================
// Cached Module-Level Expansion Accent Materials (Zero Duplicate Shader Compiles)
// ============================================================================

interface ExpansionAccentMaterials {
  mossStone: THREE.MeshStandardMaterial;
  mossFoliage: THREE.MeshStandardMaterial;
  ravineMoss: THREE.MeshStandardMaterial;
  birchLeaf: THREE.MeshStandardMaterial;
  starkWhiteCloth: THREE.MeshStandardMaterial;
  weirwoodSap: THREE.MeshStandardMaterial;
  isleMossCrown: THREE.MeshStandardMaterial;
  mormontGreenCloth: THREE.MeshStandardMaterial;
  heatherPlum: THREE.MeshStandardMaterial;
  tarlyGreenCloth: THREE.MeshStandardMaterial;
  azureCloth: THREE.MeshStandardMaterial;
  emeraldCloth: THREE.MeshStandardMaterial;
  darryCloth: THREE.MeshStandardMaterial;
  tilledLoam: THREE.MeshStandardMaterial;
  oxHide: THREE.MeshStandardMaterial;
  horseChestnut: THREE.MeshStandardMaterial;
  horseManeDark: THREE.MeshStandardMaterial;
  falconPlumage: THREE.MeshStandardMaterial;
  oliveLeaf: THREE.MeshStandardMaterial;
  dornishTerracottaDome: THREE.MeshPhysicalMaterial;
  astaporCrimsonBrick: THREE.MeshPhysicalMaterial;
  meereenTealBrick: THREE.MeshPhysicalMaterial;
  redKeepStone: THREE.MeshStandardMaterial;
  redKeepSlateCap: THREE.MeshStandardMaterial;
  leffordAzureCloth: THREE.MeshStandardMaterial;
  fossilBone: THREE.MeshPhysicalMaterial;
  fusedValyrianStone: THREE.MeshPhysicalMaterial;
  bleachedBoneStone: THREE.MeshPhysicalMaterial;
  aridScrub: THREE.MeshStandardMaterial;
  reedGreen: THREE.MeshStandardMaterial;
  citrusOrange: THREE.MeshStandardMaterial;
  wildflowerCream: THREE.MeshStandardMaterial;
  glacierIceMid: THREE.MeshPhysicalMaterial;
  glacierIceDeep: THREE.MeshPhysicalMaterial;
  smokySlateCliff: THREE.MeshStandardMaterial;
  smokyBasalt: THREE.MeshStandardMaterial;
  crackedRedClay: THREE.MeshStandardMaterial;
  cobblePathMat: THREE.MeshStandardMaterial;
  surfFoamMat: THREE.MeshStandardMaterial;
  smokePuffMat: THREE.MeshStandardMaterial;
  marketOchreCloth: THREE.MeshStandardMaterial;
  sunGoldDome: THREE.MeshPhysicalMaterial;
  wheatCarpet: THREE.MeshStandardMaterial;
  weirwoodCloud: THREE.MeshStandardMaterial;
  palmFrondBlade: THREE.MeshStandardMaterial;
}

let cachedAccentMats: ExpansionAccentMaterials | null = null;

function getExpansionAccentMaterials(): ExpansionAccentMaterials {
  if (cachedAccentMats) return cachedAccentMats;
  const mats = getSharedHexMaterials();

  cachedAccentMats = {
    mossStone: new THREE.MeshStandardMaterial({
      color: 0x67825f,
      map: mats.darkSlate.map,
      bumpMap: mats.darkSlate.bumpMap,
      bumpScale: 0.014,
      roughness: 0.84,
      envMapIntensity: 0.3,
      flatShading: false,
    }),
    mossFoliage: new THREE.MeshStandardMaterial({
      color: 0x588a52,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.012,
      roughness: 0.84,
      envMapIntensity: 0.28,
      vertexColors: true,
      flatShading: false,
    }),
    ravineMoss: new THREE.MeshStandardMaterial({
      color: 0x4e704b,
      map: mats.northernGranite.map,
      bumpMap: mats.northernGranite.bumpMap,
      bumpScale: 0.013,
      roughness: 0.86,
      envMapIntensity: 0.3,
      flatShading: false,
    }),
    birchLeaf: new THREE.MeshStandardMaterial({
      color: 0x76a256,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.012,
      roughness: 0.82,
      envMapIntensity: 0.28,
      vertexColors: true,
      flatShading: false,
    }),
    starkWhiteCloth: new THREE.MeshStandardMaterial({
      color: 0xe8e2d4,
      roughness: 0.82,
      envMapIntensity: 0.32,
      side: THREE.DoubleSide,
    }),
    weirwoodSap: new THREE.MeshStandardMaterial({
      color: 0xc22727,
      emissive: 0x6b1111,
      emissiveIntensity: 0.36,
      roughness: 0.42,
    }),
    isleMossCrown: new THREE.MeshStandardMaterial({
      color: 0x4f7f4f,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.013,
      roughness: 0.85,
      envMapIntensity: 0.3,
    }),
    mormontGreenCloth: new THREE.MeshStandardMaterial({
      color: 0x2d6945,
      roughness: 0.82,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    heatherPlum: new THREE.MeshStandardMaterial({
      color: 0xa66bb5,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.012,
      roughness: 0.82,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    }),
    tarlyGreenCloth: new THREE.MeshStandardMaterial({
      color: 0x35744a,
      roughness: 0.82,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    azureCloth: new THREE.MeshStandardMaterial({
      color: 0x3e6ba0,
      roughness: 0.82,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    emeraldCloth: new THREE.MeshStandardMaterial({
      color: 0x37784f,
      roughness: 0.82,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    darryCloth: new THREE.MeshStandardMaterial({
      color: 0x8f3f26,
      roughness: 0.82,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    tilledLoam: new THREE.MeshStandardMaterial({
      color: 0x725036,
      map: mats.ochreClay.map,
      bumpMap: mats.ochreClay.bumpMap,
      bumpScale: 0.016,
      roughness: 0.9,
      envMapIntensity: 0.26,
    }),
    oxHide: new THREE.MeshStandardMaterial({
      color: 0x6b4229,
      roughness: 0.82,
      envMapIntensity: 0.3,
    }),
    horseChestnut: new THREE.MeshStandardMaterial({
      color: 0x8a5130,
      roughness: 0.78,
      envMapIntensity: 0.32,
    }),
    horseManeDark: new THREE.MeshStandardMaterial({
      color: 0x2f2119,
      roughness: 0.86,
      envMapIntensity: 0.26,
    }),
    falconPlumage: new THREE.MeshStandardMaterial({
      color: 0x5c4637,
      roughness: 0.8,
      envMapIntensity: 0.3,
    }),
    oliveLeaf: new THREE.MeshStandardMaterial({
      color: 0x7b9865,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.012,
      roughness: 0.82,
      envMapIntensity: 0.28,
      vertexColors: true,
      flatShading: false,
    }),
    // Hand-painted velvety matte-satin kiln-fired Dornish terracotta
    dornishTerracottaDome: new THREE.MeshPhysicalMaterial({
      color: 0xc96d4b,
      map: mats.terracottaTile.map,
      bumpMap: mats.terracottaTile.bumpMap,
      bumpScale: 0.014,
      roughness: 0.56,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.36,
    }),
    astaporCrimsonBrick: new THREE.MeshPhysicalMaterial({
      color: 0xb65436,
      map: mats.terracottaBrick.map,
      bumpMap: mats.terracottaBrick.bumpMap,
      bumpScale: 0.014,
      roughness: 0.76,
      metalness: 0.03,
      clearcoat: 0.08,
      envMapIntensity: 0.34,
    }),
    meereenTealBrick: new THREE.MeshPhysicalMaterial({
      color: 0x3da8a2,
      map: mats.terracottaBrick.map,
      bumpMap: mats.terracottaBrick.bumpMap,
      bumpScale: 0.013,
      roughness: 0.42,
      metalness: 0.06,
      clearcoat: 0.42,
      envMapIntensity: 0.38,
    }),
    redKeepStone: new THREE.MeshStandardMaterial({
      color: 0xbf664d,
      map: mats.redSandstone.map,
      bumpMap: mats.redSandstone.bumpMap,
      bumpScale: 0.014,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.34,
    }),
    redKeepSlateCap: new THREE.MeshStandardMaterial({
      color: 0x8e3c32,
      map: mats.slateShingle.map,
      bumpMap: mats.slateShingle.bumpMap,
      bumpScale: 0.014,
      roughness: 0.74,
      envMapIntensity: 0.34,
    }),
    leffordAzureCloth: new THREE.MeshStandardMaterial({
      color: 0x3b6599,
      roughness: 0.8,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    fossilBone: new THREE.MeshPhysicalMaterial({
      color: 0xdfd0b4,
      map: mats.birchWeirwood.map,
      bumpMap: mats.birchWeirwood.bumpMap,
      bumpScale: 0.012,
      roughness: 0.74,
      metalness: 0.02,
      clearcoat: 0.08,
      envMapIntensity: 0.32,
    }),
    fusedValyrianStone: new THREE.MeshPhysicalMaterial({
      color: 0x33303d,
      map: mats.charredBasalt.map,
      bumpMap: mats.charredBasalt.bumpMap,
      bumpScale: 0.013,
      roughness: 0.48,
      metalness: 0.16,
      clearcoat: 0.36,
      envMapIntensity: 0.4,
    }),
    // Warm sun-baked desert travertine sandstone (NO stark chalk-white glare on Red Waste!)
    bleachedBoneStone: new THREE.MeshPhysicalMaterial({
      color: 0xdcc7a4,
      map: mats.creamLimestone.map,
      bumpMap: mats.creamLimestone.bumpMap,
      bumpScale: 0.014,
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.06,
      envMapIntensity: 0.3,
    }),
    aridScrub: new THREE.MeshStandardMaterial({
      color: 0x8c714a,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.011,
      roughness: 0.88,
      envMapIntensity: 0.26,
      vertexColors: true,
      flatShading: false,
    }),
    reedGreen: new THREE.MeshStandardMaterial({
      color: 0x62854b,
      roughness: 0.84,
      envMapIntensity: 0.28,
    }),
    citrusOrange: new THREE.MeshStandardMaterial({
      color: 0xf08c18,
      roughness: 0.52,
      envMapIntensity: 0.34,
    }),
    wildflowerCream: new THREE.MeshStandardMaterial({
      color: 0xf4ebd6,
      roughness: 0.8,
      envMapIntensity: 0.3,
    }),
    // Stratified luminous cerulean glacier-blue Wall ice materials (ZERO transmission > 0!)
    glacierIceMid: new THREE.MeshPhysicalMaterial({
      color: 0x8cd2ee,
      map: mats.glacialIce.map,
      bumpMap: mats.glacialIce.bumpMap,
      bumpScale: 0.02,
      emissive: 0x1e6087,
      emissiveIntensity: 0.16,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
      flatShading: true,
    }),
    glacierIceDeep: new THREE.MeshPhysicalMaterial({
      color: 0x529dca,
      map: mats.glacialIce.map,
      bumpMap: mats.glacialIce.bumpMap,
      bumpScale: 0.022,
      emissive: 0x134a70,
      emissiveIntensity: 0.2,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
      flatShading: true,
    }),
    smokySlateCliff: new THREE.MeshStandardMaterial({
      color: 0x627487,
      map: mats.northernGranite.map,
      bumpMap: mats.northernGranite.bumpMap,
      bumpScale: 0.02,
      roughness: 0.84,
      envMapIntensity: 0.3,
      flatShading: false,
    }),
    smokyBasalt: new THREE.MeshStandardMaterial({
      color: 0x4c4756,
      map: mats.darkSlate.map,
      bumpMap: mats.darkSlate.bumpMap,
      bumpScale: 0.02,
      roughness: 0.84,
      envMapIntensity: 0.3,
      flatShading: false,
    }),
    crackedRedClay: new THREE.MeshStandardMaterial({
      color: 0xbc6740,
      map: mats.ochreClay.map,
      bumpMap: mats.ochreClay.bumpMap,
      bumpScale: 0.022,
      roughness: 0.9,
      envMapIntensity: 0.26,
    }),
    cobblePathMat: new THREE.MeshStandardMaterial({
      color: 0xd6c39c,
      map: mats.creamLimestone.map,
      bumpMap: mats.creamLimestone.bumpMap,
      bumpScale: 0.016,
      roughness: 0.86,
      envMapIntensity: 0.28,
    }),
    surfFoamMat: new THREE.MeshStandardMaterial({
      color: 0xf5f0e2,
      roughness: 0.72,
      envMapIntensity: 0.28,
    }),
    smokePuffMat: new THREE.MeshStandardMaterial({
      color: 0xebe6db,
      roughness: 0.92,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    }),
    marketOchreCloth: new THREE.MeshStandardMaterial({
      color: 0xde9e40,
      roughness: 0.8,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
    }),
    sunGoldDome: new THREE.MeshPhysicalMaterial({
      color: 0xe6bb52,
      emissive: 0x3b2606,
      emissiveIntensity: 0.14,
      roughness: 0.28,
      metalness: 0.74,
      clearcoat: 0.52,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.58,
    }),
    // Lush wind-rippled vertex-colored golden wheat carpet volume (#92)
    wheatCarpet: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: mats.wheatGold.map,
      bumpMap: mats.wheatGold.bumpMap,
      bumpScale: 0.015,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.28,
    }),
    // Smooth sunlit-to-shaded painterly crimson Weirwood leaf clouds (#218)
    weirwoodCloud: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: mats.weirwoodCrimson.map,
      bumpMap: mats.weirwoodCrimson.bumpMap,
      bumpScale: 0.012,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.28,
      flatShading: false,
    }),
    // Double-sided painterly arched palm frond blade (#218)
    palmFrondBlade: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: mats.palmFrond.map,
      bumpMap: mats.palmFrond.bumpMap,
      bumpScale: 0.011,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.3,
      side: THREE.DoubleSide,
      flatShading: false,
    }),
  };

  // Share the exact 4 cached Tiny Glade / Studio Ghibli gouache shader programs (`wc_gouache_v1_*`)
  // across all expansion accent materials (excluding crystal glacier ice & emissive weirwood sap!).
  for (const m of [
    cachedAccentMats.mossFoliage,
    cachedAccentMats.birchLeaf,
    cachedAccentMats.isleMossCrown,
    cachedAccentMats.heatherPlum,
    cachedAccentMats.oliveLeaf,
    cachedAccentMats.aridScrub,
    cachedAccentMats.reedGreen,
    cachedAccentMats.citrusOrange,
    cachedAccentMats.wildflowerCream,
    cachedAccentMats.wheatCarpet,
    cachedAccentMats.weirwoodCloud,
    cachedAccentMats.palmFrondBlade,
  ]) {
    applyPainterlyStyle(m, 'foliage');
  }
  for (const m of [
    cachedAccentMats.mossStone,
    cachedAccentMats.ravineMoss,
    cachedAccentMats.dornishTerracottaDome,
    cachedAccentMats.astaporCrimsonBrick,
    cachedAccentMats.meereenTealBrick,
    cachedAccentMats.redKeepStone,
    cachedAccentMats.redKeepSlateCap,
    cachedAccentMats.fossilBone,
    cachedAccentMats.fusedValyrianStone,
    cachedAccentMats.bleachedBoneStone,
    cachedAccentMats.surfFoamMat,
    cachedAccentMats.smokySlateCliff,
    cachedAccentMats.smokyBasalt,
  ]) {
    applyPainterlyStyle(m, 'stone');
  }
  for (const m of [
    cachedAccentMats.starkWhiteCloth,
    cachedAccentMats.mormontGreenCloth,
    cachedAccentMats.tarlyGreenCloth,
    cachedAccentMats.azureCloth,
    cachedAccentMats.emeraldCloth,
    cachedAccentMats.darryCloth,
    cachedAccentMats.leffordAzureCloth,
    cachedAccentMats.marketOchreCloth,
    cachedAccentMats.oxHide,
    cachedAccentMats.horseChestnut,
    cachedAccentMats.horseManeDark,
    cachedAccentMats.falconPlumage,
  ]) {
    applyPainterlyStyle(m, 'wood');
  }
  for (const m of [
    cachedAccentMats.tilledLoam,
    cachedAccentMats.crackedRedClay,
    cachedAccentMats.cobblePathMat,
  ]) {
    applyPainterlyStyle(m, 'terrain');
  }

  return cachedAccentMats;
}

/**
 * Winding cobbled / stepping-stone footpath conforming cleanly along terrain (`+0.011*S`).
 */
function addCobblePath(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  pts: ReadonlyArray<readonly [number, number]>,
  yAt: TerrainHeightSampler,
  width: number,
  mat: THREE.Material,
  S: number
): void {
  if (pts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, z]) => new THREE.Vector3(x, 0, z))
  );
  const steps = Math.max(8, Math.round(curve.getLength() / (0.095 * S)));
  const stoneGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(width * 0.48, width * 0.54, 0.016 * S, 9)
  );
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const py = yAt(p.x, p.z);
    const stone = shadowMesh(stoneGeo, mat, false, true);
    const wobble = 0.86 + ((i * 7) % 4) * 0.09;
    stone.scale.set(wobble, 1, 0.78 + ((i * 3) % 3) * 0.12);
    stone.position.set(p.x, py + 0.008 * S, p.z);
    stone.rotation.y = (i * 1.1) % Math.PI;
    parent.add(stone);
  }
}

/**
 * Painted cream-white watercolor shoreline surf foam hugging coastal bays & riverbanks.
 */
function addPaintedSurfFoam(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  pts: ReadonlyArray<readonly [number, number]>,
  waterY: number,
  S: number,
  yAt?: TerrainHeightSampler
): THREE.Mesh {
  const acc = getExpansionAccentMaterials();
  const sy = 0.22;
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, z]) => {
      const localY = yAt ? Math.max(waterY, yAt(x, z) + 0.016 * S) : waterY;
      return new THREE.Vector3(x, (localY - waterY) / sy, z);
    })
  );
  const foam = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.TubeGeometry(curve, 18, 0.022 * S, 6, false)),
      acc.surfFoamMat
    )
  );
  foam.scale.y = sy;
  foam.position.y = waterY + 0.006 * S;
  parent.add(foam);
  return foam;
}

/**
 * Gentle rising translucent gouache smoke puffs above village stone chimneys & calderas.
 */
function addChimneySmokePuffs(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  S: number,
  scale = 1.0
): THREE.Group {
  const acc = getExpansionAccentMaterials();
  const smoke = markAnimated(new THREE.Group());
  smoke.position.set(x, y, z);
  const puffSizes = [0.024, 0.032, 0.04] as const;
  puffSizes.forEach((rad, i) => {
    const puff = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(rad * scale * S, 8, 6)),
      acc.smokePuffMat
    );
    puff.position.set(i * 0.024 * scale * S, (0.025 + i * 0.052) * scale * S, -i * 0.016 * scale * S);
    smoke.add(puff);
  });
  parent.add(smoke);
  return smoke;
}

/**
 * Colorful striped medieval timber market stall with alternating canvas stripes, counter & crates.
 */
function addStripedMarketStall(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  stripeA: THREE.Material,
  stripeB: THREE.Material,
  S: number
): THREE.Group {
  const mats = getSharedHexMaterials();
  addGroundedShadow(parent, tracker, x, y, z, 0.14 * S);
  const stall = new THREE.Group();
  stall.position.set(x, y, z);
  stall.rotation.y = rotY;
  parent.add(stall);

  const counter = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.2 * S, 0.062 * S, 0.095 * S)),
    mats.oakTimber
  );
  counter.position.set(0, 0.032 * S, 0.01 * S);
  stall.add(counter);

  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.007 * S, 0.008 * S, 0.155 * S, 6)
  );
  for (const px of [-0.092, 0.092]) {
    for (const pz of [-0.044, 0.044]) {
      const hScale = pz < 0 ? 1.04 : 0.88;
      const post = shadowMesh(postGeo, mats.darkTimber);
      post.scale.y = hScale;
      post.position.set(px * S, 0.077 * hScale * S, pz * S);
      stall.add(post);
    }
  }

  // 5 alternating hand-painted canvas stripes on the pitched awning
  const stripeW = (0.23 / 5) * S;
  const stripeGeo = tracker.trackGeo(
    new THREE.BoxGeometry(stripeW * 1.02, 0.014 * S, 0.135 * S)
  );
  for (let i = 0; i < 5; i++) {
    const st = shadowMesh(stripeGeo, i % 2 === 0 ? stripeA : stripeB);
    st.position.set((-0.115 + (i + 0.5) * (0.23 / 5)) * S, 0.154 * S, 0);
    st.rotation.x = 0.22;
    stall.add(st);
  }

  // Market wares (mini wooden crate & burlap sack sitting right on the counter!)
  const crate = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.042 * S, 0.032 * S, 0.042 * S)),
    mats.darkTimber,
    false,
    true
  );
  crate.position.set(-0.048 * S, 0.078 * S, 0.012 * S);
  stall.add(crate);

  const sack = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.022 * S, 8, 6)),
    mats.burlapSack,
    false,
    true
  );
  sack.scale.set(1.1, 0.8, 0.9);
  sack.position.set(0.042 * S, 0.078 * S, 0.012 * S);
  stall.add(sack);

  return stall;
}

/**
 * Arched rustic wooden plank footbridge with twin timber handrails (strictly dry-to-dry!).
 */
function addTimberFootbridge(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  span: number,
  width: number,
  S: number
): THREE.Group {
  const mats = getSharedHexMaterials();
  const bridge = new THREE.Group();
  bridge.position.set(x, y, z);
  bridge.rotation.y = rotY;
  parent.add(bridge);

  const plankCount = 7;
  const plankGeo = tracker.trackGeo(
    new THREE.BoxGeometry((span / plankCount) * 0.88, 0.014 * S, width)
  );
  for (let i = 0; i < plankCount; i++) {
    const t = (i + 0.5) / plankCount - 0.5;
    const archH = Math.cos(t * Math.PI) * 0.038 * S;
    const plank = shadowMesh(plankGeo, i % 2 === 0 ? mats.oakTimber : mats.darkTimber);
    plank.position.set(t * span, archH + 0.018 * S, 0);
    plank.rotation.z = -Math.sin(t * Math.PI) * 0.16;
    bridge.add(plank);
  }

  // Grounded bank-side timber posts & arched stringer rails
  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.009 * S, 0.011 * S, 0.095 * S, 6)
  );
  for (const side of [-1, 1] as const) {
    const rz = side * (width * 0.46);
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-span * 0.48, 0.068 * S, rz),
      new THREE.Vector3(0, 0.105 * S, rz),
      new THREE.Vector3(span * 0.48, 0.068 * S, rz),
    ]);
    bridge.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(railCurve, 10, 0.008 * S, 6, false)),
        mats.darkTimber
      )
    );
    for (const px of [-0.46, 0, 0.46]) {
      const post = shadowMesh(postGeo, mats.darkTimber);
      post.position.set(px * span, (px === 0 ? 0.056 : 0.025) * S, rz);
      bridge.add(post);
    }
  }

  return bridge;
}

let cachedContactShadowMat: THREE.MeshBasicMaterial | null = null;

function getSharedContactShadowMaterial(): THREE.MeshBasicMaterial {
  if (cachedContactShadowMat) return cachedContactShadowMat;
  const sample = createContactShadow(1, 0.44);
  const sampleMat = sample.material as THREE.MeshBasicMaterial;
  sample.geometry.dispose();
  cachedContactShadowMat = sampleMat;
  return cachedContactShadowMat;
}

function addGroundedShadow(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  radius: number
): THREE.Mesh {
  const geo = tracker.trackGeo(new THREE.CircleGeometry(radius, 14));
  const disc = new THREE.Mesh(geo, getSharedContactShadowMaterial());
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(x, y + 0.005, z);
  disc.renderOrder = 1;
  disc.castShadow = false;
  parent.add(disc);
  return disc;
}

function isInsideTokenClearance(
  x: number,
  z: number,
  hexRadius: number,
  isDesert: boolean,
  extraMargin = 0
): boolean {
  if (isDesert) return false;
  const S = hexRadius / 2.2;
  // Guard the Front-Rim Engraved Bronze Plaque (|x| < 0.36*S, z in [1.32*S, 1.84*S])
  if (Math.abs(x) < (0.36 + extraMargin) * S && z > (1.32 - extraMargin) * S) {
    return true;
  }
  const tz = hexRadius * 0.485;
  return Math.hypot(x, z - tz) < (0.54 + extraMargin) * S;
}

// ============================================================================
// Crisp Sculpted Collector Primitives (Zero Pancakes, Zero Bare Boxes!)
// ============================================================================

/**
 * Curved meandering ground ribbon (`ExtrudeGeometry` from CatmullRomCurve3) for lava streams & mountain roads.
 */
function createCurvedRibbonMesh(
  controlPoints: readonly (readonly [number, number])[],
  halfWidth: number,
  thickness: number,
  mat: THREE.Material,
  tracker: DisposableTracker,
  options?: { castShadow?: boolean; bevel?: boolean; segments?: number }
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map(([px, pz]) => new THREE.Vector3(px, 0, pz))
  );
  const steps = options?.segments ?? 20;
  const leftPts: THREE.Vector2[] = [];
  const rightPts: THREE.Vector2[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const tang = curve.getTangent(t);
    const nx = -tang.z;
    const nz = tang.x;
    const len = Math.hypot(nx, nz) || 1;
    const ux = (nx / len) * halfWidth;
    const uz = (nz / len) * halfWidth;
    leftPts.push(new THREE.Vector2(p.x + ux, -(p.z + uz)));
    rightPts.push(new THREE.Vector2(p.x - ux, -(p.z - uz)));
  }

  const shape = new THREE.Shape();
  shape.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < leftPts.length; i++) {
    shape.lineTo(leftPts[i].x, leftPts[i].y);
  }
  for (let i = rightPts.length - 1; i >= 0; i--) {
    shape.lineTo(rightPts[i].x, rightPts[i].y);
  }
  shape.closePath();

  const geo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: options?.bevel ?? false,
      bevelThickness: thickness * 0.3,
      bevelSize: halfWidth * 0.08,
      bevelSegments: 1,
      curveSegments: 6,
    })
  );
  geo.rotateX(-Math.PI / 2);
  return shadowMesh(geo, mat, options?.castShadow ?? false, true);
}

/**
 * Curved billowing swallowtail cloth pennant (`PlaneGeometry` deformed into an organic wave).
 */
function createBillowingBanner(
  width: number,
  height: number,
  mat: THREE.Material,
  tracker: DisposableTracker
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, height, 6, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + width * 0.5) / width;
    const taper = 1 - u * 0.32;
    const waveZ = Math.sin(u * Math.PI * 1.65) * width * 0.14;
    pos.setXYZ(i, x + width * 0.5, y * taper, waveZ);
  }
  geo.computeVertexNormals();
  tracker.trackGeo(geo);
  return markAnimated(shadowMesh(geo, mat, true, false));
}

/**
 * Sculpted vaulted stone masonry arched bridge (`ExtrudeGeometry` with semicircular arch cutout).
 */
function addArchedStoneBridge(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  span: number,
  width: number,
  archH: number,
  mat: THREE.Material,
  S: number
): THREE.Group {
  const bridge = new THREE.Group();
  bridge.position.set(x, y, z);
  bridge.rotation.y = rotY;

  const hs = span * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hs, 0);
  shape.lineTo(-hs * 0.62, 0);
  shape.absarc(0, 0, hs * 0.62, Math.PI, 0, true);
  shape.lineTo(hs, 0);
  shape.lineTo(hs, archH * 0.65);
  shape.quadraticCurveTo(0, archH * 1.48, -hs, archH * 0.65);
  shape.closePath();

  const deckGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.007 * S,
      bevelSize: 0.007 * S,
      bevelSegments: 1,
      curveSegments: 12,
    })
  );
  deckGeo.translate(0, 0, -width * 0.5);
  bridge.add(shadowMesh(deckGeo, mat, true, true));

  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-hs * 0.96, archH * 0.72, 0),
    new THREE.Vector3(0, archH * 1.12, 0),
    new THREE.Vector3(hs * 0.96, archH * 0.72, 0),
  ]);
  const railGeo = tracker.trackGeo(
    new THREE.TubeGeometry(railCurve, 10, 0.014 * S, 6, false)
  );
  for (const side of [-1, 1] as const) {
    const rail = shadowMesh(railGeo, mat, true, true);
    rail.position.z = side * (width * 0.45);
    bridge.add(rail);
  }

  parent.add(bridge);
  return bridge;
}

function addBridgeBetween(
  parent: THREE.Group,
  tracker: DisposableTracker,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  width: number,
  archH: number,
  mat: THREE.Material,
  S: number
): THREE.Group {
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;
  const span = Math.max(0.1 * S, Math.hypot(dx, dz));
  const rotY = Math.atan2(-dz, dx);
  return addArchedStoneBridge(
    parent,
    tracker,
    (p1.x + p2.x) * 0.5,
    Math.min(p1.y, p2.y),
    (p1.z + p2.z) * 0.5,
    rotY,
    span,
    width,
    archH,
    mat,
    S
  );
}

function addFacetedCrag(
  parent: THREE.Object3D,
  x: number,
  baseY: number,
  z: number,
  radius: number,
  height: number,
  mat: THREE.Material,
  tracker: DisposableTracker,
  seed: string,
  ampFactor = 0.22
): THREE.Mesh {
  const crag = createSculptedCrag(
    radius * 0.26,
    radius,
    height,
    7,
    3,
    radius * ampFactor,
    seed,
    mat,
    tracker
  );
  crag.position.set(x, baseY + height * 0.5, z);
  parent.add(crag);
  return crag;
}

/**
 * Ensures every vertex of a flowing river ribbon rides cleanly above the sculpted
 * 3D hex terrain relief (`y >= yAt(x, z) + clearance`) with zero buried water patches.
 */
function conformWaterRibbonToTerrain(
  mesh: THREE.Mesh,
  yAt: TerrainHeightSampler,
  clearance: number
): THREE.Mesh {
  const pos = mesh.geometry.attributes.position;
  if (!pos) return mesh;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const targetY = Math.max(vy, yAt(vx, vz) + clearance);
    pos.setY(i, targetY);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  return mesh;
}

/**
 * Grounded dry-stone / stepped rampart masonry wall following a polyline across sculpted terrain.
 */
function addDryStoneWall(
  parent: THREE.Group,
  tracker: DisposableTracker,
  points: readonly (readonly [number, number])[],
  yAt: TerrainHeightSampler,
  height: number,
  thickness: number,
  mat: THREE.Material,
  S: number
): void {
  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(thickness * 0.68, thickness * 0.78, height * 1.12, 6)
  );
  for (let i = 0; i < points.length; i++) {
    const [px, pz] = points[i];
    const py = yAt(px, pz);
    const pier = shadowMesh(postGeo, mat, true, true);
    pier.position.set(px, py + height * 0.52, pz);
    parent.add(pier);

    if (i < points.length - 1) {
      const [nx, nz] = points[i + 1];
      const ny = yAt(nx, nz);
      const segLen = Math.hypot(nx - px, nz - pz);
      if (segLen < 0.02 * S) continue;
      const wallSeg = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(segLen, height, thickness)),
        mat,
        true,
        true
      );
      wallSeg.position.set(
        (px + nx) * 0.5,
        (py + ny) * 0.5 + height * 0.46,
        (pz + nz) * 0.5
      );
      wallSeg.rotation.y = Math.atan2(-(nz - pz), nx - px);
      parent.add(wallSeg);
    }
  }
}

/**
 * Rustic split-rail oak wooden farm/pasture paddock fence following sculpted terrain.
 */
function addRailFence(
  parent: THREE.Group,
  tracker: DisposableTracker,
  points: readonly (readonly [number, number])[],
  yAt: TerrainHeightSampler,
  S: number
): void {
  const mats = getSharedHexMaterials();
  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011 * S, 0.014 * S, 0.11 * S, 5)
  );
  for (let i = 0; i < points.length; i++) {
    const [px, pz] = points[i];
    const py = yAt(px, pz);
    const post = shadowMesh(postGeo, mats.darkTimber);
    post.position.set(px, py + 0.05 * S, pz);
    parent.add(post);

    if (i < points.length - 1) {
      const [nx, nz] = points[i + 1];
      const ny = yAt(nx, nz);
      const segLen = Math.hypot(nx - px, nz - pz);
      if (segLen < 0.02 * S) continue;
      const railGeo = tracker.trackGeo(
        new THREE.CylinderGeometry(0.007 * S, 0.007 * S, segLen, 5)
      );
      for (const ry of [0.036, 0.072]) {
        const rail = shadowMesh(railGeo, mats.oakTimber, false, true);
        rail.position.set(
          (px + nx) * 0.5,
          (py + ny) * 0.5 + ry * S,
          (pz + nz) * 0.5
        );
        rail.rotation.z = Math.PI / 2;
        rail.rotation.y = -Math.atan2(nz - pz, nx - px);
        parent.add(rail);
      }
    }
  }
}

/**
 * Authentic flat-roofed Essos / Ghiscari mud-brick or crimson-brick terraced house with parapet.
 */
function addFlatRoofGhiscariHouse(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  rotY: number,
  wallMat: THREE.Material,
  trimMat: THREE.Material,
  S: number
): THREE.Group {
  const mats = getSharedHexMaterials();
  addGroundedShadow(parent, tracker, x, y, z, Math.max(w, d) * 0.72);
  const house = new THREE.Group();
  house.position.set(x, y - 0.01 * S, z);
  house.rotation.y = rotY;
  parent.add(house);

  const body = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(w, h, d)),
    wallMat
  );
  body.position.y = h * 0.5;
  house.add(body);

  const cornice = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(w * 1.08, 0.022 * S, d * 1.08)),
    trimMat
  );
  cornice.position.y = h + 0.011 * S;
  house.add(cornice);

  // Small stepped upper roof terrace pavilion
  const upper = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(w * 0.56, h * 0.36, d * 0.58)),
    trimMat
  );
  upper.position.set(-w * 0.14, h + h * 0.18 + 0.018 * S, -d * 0.1);
  house.add(upper);

  addArchedWindow(
    house,
    tracker,
    0,
    h * 0.38,
    d * 0.5 + 0.004 * S,
    0,
    Math.min(w * 0.34, 0.055 * S),
    Math.min(h * 0.58, 0.088 * S),
    trimMat,
    mats.darkTimber
  );
  return house;
}

/**
 * Sweeping curved colonnade of fluted stone columns + optional architrave (Astapor Plaza / Vaes Tolorro).
 */
function addColonnadeArc(
  parent: THREE.Group,
  tracker: DisposableTracker,
  cx: number,
  cz: number,
  radius: number,
  startAng: number,
  endAng: number,
  count: number,
  colH: number,
  yAt: TerrainHeightSampler,
  mat: THREE.Material,
  S: number,
  options?: { ruined?: boolean }
): void {
  const ruined = options?.ruined ?? false;
  const cols: { x: number; y: number; z: number; h: number; intact: boolean }[] = [];

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const a = startAng + (endAng - startAng) * t;
    const x = cx + Math.cos(a) * radius;
    const z = cz + Math.sin(a) * radius;
    const y = yAt(x, z);
    const intact = !ruined || (i % 3 !== 1);
    const h = intact ? colH : colH * (0.48 + ((i * 5) % 3) * 0.12);
    cols.push({ x, y, z, h, intact });

    const plinth = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.036 * S, 0.044 * S, 0.036 * S, 12)),
      mat
    );
    plinth.position.set(x, y + 0.012 * S, z);
    parent.add(plinth);

    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.026 * S, 0.031 * S, h, 12)),
      mat
    );
    shaft.position.set(x, y + 0.024 * S + h * 0.5, z);
    parent.add(shaft);

    if (intact) {
      const cap = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.04 * S, 0.028 * S, 0.022 * S, 12)),
        mat
      );
      cap.position.set(x, y + 0.024 * S + h + 0.01 * S, z);
      parent.add(cap);
    }
  }

  // Only span an overhead architrave lintel between two adjacent INTACT columns (never hovering over broken stumps!)
  for (let i = 0; i < cols.length - 1; i++) {
    const c0 = cols[i];
    const c1 = cols[i + 1];
    if (!c0.intact || !c1.intact) continue;
    const span = Math.hypot(c1.x - c0.x, c1.z - c0.z);
    const top0 = c0.y + 0.024 * S + c0.h + 0.02 * S;
    const top1 = c1.y + 0.024 * S + c1.h + 0.02 * S;
    const beam = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(span * 1.02, 0.03 * S, 0.046 * S)),
      mat
    );
    beam.position.set(
      (c0.x + c1.x) * 0.5,
      (top0 + top1) * 0.5 + 0.012 * S,
      (c0.z + c1.z) * 0.5
    );
    beam.rotation.y = Math.atan2(-(c1.z - c0.z), c1.x - c0.x);
    beam.rotation.z = Math.atan2(top1 - top0, span);
    parent.add(beam);
  }
}

/**
 * Timber-sleeper iron mine rail track + optional gold-ore mine cart (`golden_tooth_mines`).
 */
function addMineRailTrack(
  parent: THREE.Group,
  tracker: DisposableTracker,
  points: readonly (readonly [number, number])[],
  yAt: TerrainHeightSampler,
  S: number,
  withCartAtT?: number
): void {
  const mats = getSharedHexMaterials();
  const curve = new THREE.CatmullRomCurve3(
    points.map(([px, pz]) => new THREE.Vector3(px, yAt(px, pz) + 0.014 * S, pz))
  );
  const steps = 12;
  const tieGeo = tracker.trackGeo(new THREE.BoxGeometry(0.088 * S, 0.01 * S, 0.018 * S));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const tie = shadowMesh(tieGeo, mats.darkTimber, false, true);
    tie.position.copy(pt);
    tie.rotation.y = Math.atan2(tan.x, tan.z);
    parent.add(tie);
  }
  for (const side of [-1, 1] as const) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const perpX = -tan.z;
      const perpZ = tan.x;
      const len = Math.hypot(perpX, perpZ) || 1;
      railPts.push(
        new THREE.Vector3(
          pt.x + (perpX / len) * side * 0.028 * S,
          pt.y + 0.009 * S,
          pt.z + (perpZ / len) * side * 0.028 * S
        )
      );
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    parent.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(railCurve, 14, 0.005 * S, 4, false)),
        mats.weatheredIron,
        false,
        true
      )
    );
  }
  if (withCartAtT !== undefined) {
    const pt = curve.getPoint(withCartAtT);
    const tan = curve.getTangent(withCartAtT);
    const cart = new THREE.Group();
    cart.position.set(pt.x, pt.y + 0.012 * S, pt.z);
    cart.rotation.y = Math.atan2(tan.x, tan.z);
    parent.add(cart);

    const tub = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.075 * S, 0.056 * S, 0.115 * S)),
      mats.darkTimber
    );
    tub.position.y = 0.044 * S;
    cart.add(tub);

    const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.018 * S, 0.018 * S, 0.01 * S, 8));
    for (const wx of [-0.036, 0.036]) {
      for (const wz of [-0.036, 0.036]) {
        const wh = shadowMesh(wheelGeo, mats.weatheredIron, false, true);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(wx * S, 0.016 * S, wz * S);
        cart.add(wh);
      }
    }
    const nugGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.022 * S, 0));
    for (const [nx, nz] of [[-0.014, -0.018], [0.015, 0.004], [-0.004, 0.024]] as const) {
      const nug = shadowMesh(nugGeo, mats.goldLeaf, false, true);
      nug.position.set(nx * S, 0.076 * S, nz * S);
      cart.add(nug);
    }
  }
}

/**
 * Hand-sculpted gabled medieval timber/stone hall with chamfered stone foundation plinth,
 * overhanging pitched roof eaves (`ExtrudeGeometry`), ridge beam, arched windows & chimney.
 */
function createGabledHall(
  length: number,
  width: number,
  wallH: number,
  roofH: number,
  plinthMat: THREE.Material,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  tracker: DisposableTracker,
  S: number,
  options?: { chimney?: boolean; warmWindows?: number; archedDoor?: boolean }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const hall = new THREE.Group();

  const hw = width * 0.5;
  const hl = length * 0.5;
  const plinthShape = new THREE.Shape();
  const ch = Math.min(hw, hl) * 0.18;
  plinthShape.moveTo(-hl + ch, -hw);
  plinthShape.lineTo(hl - ch, -hw);
  plinthShape.lineTo(hl, -hw + ch);
  plinthShape.lineTo(hl, hw - ch);
  plinthShape.lineTo(hl - ch, hw);
  plinthShape.lineTo(-hl + ch, hw);
  plinthShape.lineTo(-hl, hw - ch);
  plinthShape.lineTo(-hl, -hw + ch);
  plinthShape.closePath();

  const plinthGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.045 * S,
      bevelEnabled: true,
      bevelThickness: 0.01 * S,
      bevelSize: 0.014 * S,
      bevelSegments: 1,
    })
  );
  plinthGeo.rotateX(-Math.PI / 2);
  hall.add(shadowMesh(plinthGeo, plinthMat, true, true));

  const wallGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(plinthShape, {
      depth: wallH,
      bevelEnabled: true,
      bevelThickness: 0.007 * S,
      bevelSize: 0.005 * S,
      bevelSegments: 1,
    })
  );
  wallGeo.rotateX(-Math.PI / 2);
  const wallMesh = shadowMesh(wallGeo, wallMat, true, true);
  wallMesh.position.y = 0.045 * S;
  hall.add(wallMesh);

  const eaveW = hw * 1.18;
  const solidGable = new THREE.Shape();
  solidGable.moveTo(-eaveW, -0.015 * S);
  solidGable.lineTo(0, roofH);
  solidGable.lineTo(eaveW, -0.015 * S);
  solidGable.closePath();

  const roofLen = length * 1.12;
  const roofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(solidGable, {
      depth: roofLen,
      bevelEnabled: true,
      bevelThickness: 0.009 * S,
      bevelSize: 0.007 * S,
      bevelSegments: 1,
    })
  );
  roofGeo.translate(0, 0, -roofLen * 0.5);
  roofGeo.rotateY(Math.PI / 2);
  const roofMesh = shadowMesh(roofGeo, roofMat, true, true);
  roofMesh.position.y = 0.045 * S + wallH;
  hall.add(roofMesh);

  const ridgeBeam = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.014 * S, 0.014 * S, roofLen * 1.06, 6)
    ),
    mats.darkTimber
  );
  ridgeBeam.rotation.z = Math.PI / 2;
  ridgeBeam.position.y = 0.045 * S + wallH + roofH;
  hall.add(ridgeBeam);

  if (options?.chimney) {
    const chim = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.036 * S, 0.046 * S, roofH * 1.15, 6)
      ),
      plinthMat
    );
    chim.position.set(-length * 0.22, 0.045 * S + wallH + roofH * 0.65, -width * 0.14);
    hall.add(chim);
  }

  if (options?.archedDoor) {
    addArchedWindow(
      hall,
      tracker,
      0,
      0.045 * S + wallH * 0.36,
      hw + 0.008 * S,
      0,
      0.072 * S,
      wallH * 0.64,
      mats.darkTimber,
      mats.darkTimber
    );
  }

  const winCount = options?.warmWindows ?? 2;
  for (let i = 0; i < winCount; i++) {
    const t = winCount === 1 ? 0 : (i / (winCount - 1)) * 2 - 1;
    const wx = t * length * 0.3;
    if (options?.archedDoor && Math.abs(wx) < 0.07 * S) continue;
    addArchedWindow(
      hall,
      tracker,
      wx,
      0.045 * S + wallH * 0.54,
      hw + 0.008 * S,
      0,
      0.036 * S,
      0.056 * S,
      mats.darkTimber,
      mats.warmLantern
    );
  }

  return hall;
}

/**
 * Lush Cohesive Golden Wheat-Carpet Volume (#92 — ZERO sparse spiky toothpicks & ZERO flat pancakes!):
 * - Continuous, plush terrain-conforming golden wheat volume (`height ~ 0.095*S`) with soft rounded
 *   corners, wind-rippled displaced top canopy, and warm ochre-to-sunlit-gold vertex gradient.
 * - Crisp wheat-ear fringe tufts ONLY along the perimeter edges and a few sunlit wave-crest sprigs on top,
 *   framed by cinched hourglass `addWheatSheaf` sheaves and optional rustic split-rail wooden farm fences!
 */
function addGoldenWheatField(
  parent: THREE.Group,
  tracker: DisposableTracker,
  cx: number,
  cz: number,
  yAt: TerrainHeightSampler,
  cols: number,
  rows: number,
  spacingX: number,
  spacingZ: number,
  rotY: number,
  S: number,
  options?: { fenceEdge?: boolean; sheaves?: number }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const plot = new THREE.Group();
  plot.position.set(cx, 0, cz);
  plot.rotation.y = rotY;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const plotW = Math.max(0.24 * S, cols * spacingX);
  const plotD = Math.max(0.24 * S, rows * spacingZ);
  const carpetH = 0.096 * S;
  const segX = Math.max(5, cols * 2);
  const segZ = Math.max(5, rows * 2);

  // 1. Plush terrain-hugging wind-rippled golden wheat carpet cushion volume
  const rawGeo = new THREE.BoxGeometry(plotW, carpetH, plotD, segX, 3, segZ);
  const pos = rawGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0x8f6622);
  const cMid = new THREE.Color(0xc99a39);
  const cTop = new THREE.Color(0xe7c15a);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let lx = pos.getX(i);
    const ly = pos.getY(i);
    let lz = pos.getZ(i);

    const hFrac = Math.max(0, Math.min(1, (ly + carpetH * 0.5) / carpetH));
    const nx = lx / (plotW * 0.5);
    const nz = lz / (plotD * 0.5);

    // Soft organic pillowed corners so farmland patches feel lush, never harsh rectangular blocks
    const cornerTuck = (nx * nx) * (nz * nz) * 0.14;
    lx *= 1 - cornerTuck;
    lz *= 1 - cornerTuck;

    // Gentle side taper near the very top shoulder + organic edge flutter
    const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
    const edgeFlutter =
      edgeDist > 0.85
        ? Math.sin(lx * 18 + lz * 22 + cx * 7) * 0.012 * S * hFrac
        : 0;
    lx += Math.sign(nx || 1) * edgeFlutter;
    lz += Math.sign(nz || 1) * edgeFlutter;

    const wx = cx + lx * cosR + lz * sinR;
    const wz = cz - lx * sinR + lz * cosR;
    const gy = yAt(wx, wz);

    // Softly crowned wind-rippled wheat canopy top
    const shoulder = 1 - Math.pow(Math.min(1, edgeDist), 4) * 0.24;
    const swell =
      (Math.sin(lx * 13.5 + lz * 9.0 + cx * 4.5) * 0.58 +
        Math.cos(lx * 21.0 - lz * 15.0 + cz * 3.8) * 0.42) *
      0.017 *
      S *
      hFrac;
    const finalY = gy - 0.008 * S + hFrac * carpetH * shoulder + swell;
    pos.setXYZ(i, lx, finalY, lz);

    // Rich sunlit harvest gradient: deep ochre base -> golden amber sides -> bright sunlit wind-crests
    if (hFrac < 0.5) {
      cTmp.copy(cBase).lerp(cMid, hFrac * 2);
    } else {
      const crestBoost = Math.max(0, Math.min(1, (hFrac - 0.5) * 2 + (swell / (0.018 * S)) * 0.24));
      cTmp.copy(cMid).lerp(cTop, crestBoost);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  rawGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  rawGeo.computeVertexNormals();
  tracker.trackGeo(rawGeo);
  plot.add(shadowMesh(rawGeo, acc.wheatCarpet, true, true));

  // 2. Soft feathered golden wheat-ear fringe tufts ONLY around the perimeter edges & 3 sunlit crown crests
  const fringeGeo = tracker.trackGeo(
    new THREE.ConeGeometry(0.016 * S, 0.068 * S, 5)
  );
  const hw = plotW * 0.47;
  const hd = plotD * 0.47;
  const edgeStep = 0.115 * S;
  const xCount = Math.max(2, Math.round(plotW / edgeStep));
  const zCount = Math.max(2, Math.round(plotD / edgeStep));

  const placeEdgeTuft = (lx: number, lz: number, leanX: number, leanZ: number, idx: number) => {
    const wx = cx + lx * cosR + lz * sinR;
    const wz = cz - lx * sinR + lz * cosR;
    const gy = yAt(wx, wz);
    const tuft = shadowMesh(
      fringeGeo,
      idx % 2 === 0 ? mats.wheatGold : mats.barleyAmber,
      false,
      true
    );
    tuft.position.set(lx, gy + carpetH * 0.62, lz);
    tuft.rotation.z = -leanX * 0.34;
    tuft.rotation.x = leanZ * 0.34;
    plot.add(tuft);
  };

  for (let i = 0; i < xCount; i++) {
    const t = xCount === 1 ? 0 : (i / (xCount - 1) - 0.5) * 2;
    placeEdgeTuft(t * hw, hd, t * 0.25, 0.85, i);
    placeEdgeTuft(t * hw, -hd, t * 0.25, -0.85, i + 1);
  }
  for (let i = 1; i < zCount - 1; i++) {
    const t = (i / (zCount - 1) - 0.5) * 2;
    placeEdgeTuft(hw, t * hd, 0.85, t * 0.25, i);
    placeEdgeTuft(-hw, t * hd, -0.85, t * 0.25, i + 1);
  }

  // Lightly scattered sunlit top wave-crest sprigs (subtle organic crown texture, zero toothpick look)
  for (let k = 0; k < 4; k++) {
    const lx = ((k % 2 === 0 ? -0.26 : 0.26) + (k - 1.5) * 0.05) * plotW;
    const lz = ((k < 2 ? -0.22 : 0.22) + (k % 2 - 0.5) * 0.08) * plotD;
    const wx = cx + lx * cosR + lz * sinR;
    const wz = cz - lx * sinR + lz * cosR;
    const sprig = shadowMesh(fringeGeo, mats.wheatGold, false, true);
    sprig.scale.set(0.9, 0.65, 0.9);
    sprig.position.set(lx, yAt(wx, wz) + carpetH * 0.96, lz);
    sprig.rotation.z = -0.32;
    plot.add(sprig);
  }

  // 3. Stand-out hourglass cinched wheat sheaves (`addWheatSheaf`) tucked neatly at the border
  const sheafCount = options?.sheaves ?? 2;
  const edgeX = plotW * 0.5 + 0.055 * S;
  for (let s = 0; s < sheafCount; s++) {
    const lz =
      sheafCount === 1
        ? 0
        : (s / (sheafCount - 1) - 0.5) * plotD * 0.64;
    const wx = cx + edgeX * cosR + lz * sinR;
    const wz = cz - edgeX * sinR + lz * cosR;
    addWheatSheaf(plot, tracker, edgeX, yAt(wx, wz) - 0.005 * S, lz, 0.92 * S);
  }

  // 4. Crisp rustic split-rail wooden farm fence hugging the western border
  if (options?.fenceEdge) {
    const fx = -plotW * 0.5 - 0.045 * S;
    const fLen = Math.max(0.24 * S, plotD + 0.04 * S);
    const postGeo = tracker.trackGeo(
      new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.095 * S, 5)
    );
    const postCount = 4;
    for (let p = 0; p < postCount; p++) {
      const lz = (p / (postCount - 1) - 0.5) * fLen;
      const wx = cx + fx * cosR + lz * sinR;
      const wz = cz - fx * sinR + lz * cosR;
      const post = shadowMesh(postGeo, mats.oakTimber, false, true);
      post.position.set(fx, yAt(wx, wz) + 0.044 * S, lz);
      plot.add(post);
    }
    const midY = yAt(cx + fx * cosR, cz - fx * sinR);
    const railGeo = tracker.trackGeo(
      new THREE.CylinderGeometry(0.007 * S, 0.007 * S, fLen, 5)
    );
    for (const ry of [0.036, 0.072]) {
      const rail = shadowMesh(railGeo, mats.oakTimber, false, true);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(fx, midY + ry * S, 0);
      plot.add(rail);
    }
  }

  parent.add(plot);
  return plot;
}

/**
 * Rounded cylindrical stacked hay bale (true upright proportions, zero flat biscuits).
 */
function addHayBale(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number
): void {
  const mats = getSharedHexMaterials();
  const bale = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.044 * S, 0.046 * S, 0.095 * S, 10)
    ),
    mats.thatchStraw,
    false,
    true
  );
  bale.rotation.z = Math.PI / 2;
  bale.rotation.y = rotY;
  bale.position.set(x, y + 0.042 * S, z);
  parent.add(bale);
}

/**
 * Tapered medieval harvest wagon with spoked wheels & arched canvas or grain/gold cargo.
 */
function addHarvestCart(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number,
  options?: { coveredMat?: THREE.Material; goldCargo?: boolean; withDraftHorse?: boolean }
): THREE.Group {
  const mats = getSharedHexMaterials();
  addGroundedShadow(parent, tracker, x, y, z, 0.16 * S);
  const cart = new THREE.Group();
  cart.position.set(x, y, z);
  cart.rotation.y = rotY;

  const tubShape = new THREE.Shape();
  tubShape.moveTo(-0.085 * S, 0);
  tubShape.lineTo(0.085 * S, 0);
  tubShape.lineTo(0.115 * S, 0.062 * S);
  tubShape.lineTo(-0.115 * S, 0.062 * S);
  tubShape.closePath();
  const tubGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(tubShape, {
      depth: 0.13 * S,
      bevelEnabled: true,
      bevelThickness: 0.006 * S,
      bevelSize: 0.005 * S,
      bevelSegments: 1,
    })
  );
  tubGeo.translate(0, 0.048 * S, -0.065 * S);
  cart.add(shadowMesh(tubGeo, mats.oakTimber, true, true));

  const rimGeo = tracker.trackGeo(
    new THREE.TorusGeometry(0.052 * S, 0.009 * S, 6, 14)
  );
  const spokeGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.005 * S, 0.005 * S, 0.098 * S, 5)
  );
  for (const side of [-1, 1] as const) {
    const wheel = new THREE.Group();
    wheel.position.set(0, 0.054 * S, side * 0.078 * S);
    cart.add(wheel);
    wheel.add(shadowMesh(rimGeo, mats.darkTimber, true, false));
    for (let s = 0; s < 3; s++) {
      const sp = shadowMesh(spokeGeo, mats.oakTimber, false, false);
      sp.rotation.z = (s / 3) * Math.PI;
      wheel.add(sp);
    }
  }

  const shaftGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.007 * S, 0.008 * S, 0.14 * S, 6)
  );
  const shaftZ = options?.withDraftHorse ? 0.048 * S : 0.042 * S;
  for (const side of [-1, 1] as const) {
    const shaft = shadowMesh(shaftGeo, mats.darkTimber, false, false);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.15 * S, 0.068 * S, side * shaftZ);
    cart.add(shaft);
  }

  if (options?.coveredMat) {
    const hood = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(
          0.072 * S,
          0.072 * S,
          0.2 * S,
          12,
          1,
          false,
          0,
          Math.PI
        )
      ),
      options.coveredMat
    );
    hood.rotation.z = Math.PI / 2;
    hood.position.set(0, 0.105 * S, 0);
    cart.add(hood);
  } else {
    const cargo = shadowMesh(
      tracker.trackGeo(
        displaceGeometry(
          new THREE.SphereGeometry(0.065 * S, 10, 7),
          0.012 * S,
          8.0,
          'cart_load',
          { faceted: Boolean(options?.goldCargo) }
        )
      ),
      options?.goldCargo ? mats.goldLeaf : mats.wheatGold
    );
    cargo.scale.set(1.35, 0.72, 0.92);
    cargo.position.y = 0.118 * S;
    cart.add(cargo);
  }

  if (options?.withDraftHorse) {
    const acc = getExpansionAccentMaterials();
    addSculptedDraftHorse(cart, tracker, 0.215 * S, 0, 0, 0, 0.92 * S, {
      coatMat: acc.horseChestnut,
      maneMat: acc.horseManeDark,
      pose: 'alert',
      harnessed: true,
    });
  }

  parent.add(cart);
  return cart;
}

interface LoftSection {
  p: THREE.Vector3;
  rx: number;
  ry: number;
}

/**
 * Builds a continuous, smooth-shaded anatomical loft geometry from elliptical cross-sections
 * along a 3D spine curve (with outward-guaranteed normals & end caps). Zero sausage capsules!
 */
function createSculptedLoft(
  sections: readonly LoftSection[],
  radialSegs = 10,
  sideAxis?: THREE.Vector3
): THREE.BufferGeometry {
  const n = sections.length;
  const ringVerts = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const U = new THREE.Vector3();
  const prevR = new THREE.Vector3();
  const fallbackZ = new THREE.Vector3(0, 0, 1);
  const fallbackX = new THREE.Vector3(1, 0, 0);
  const tmp = new THREE.Vector3();

  for (let i = 0; i < n; i++) {
    const sec = sections[i];
    if (i === 0) {
      T.subVectors(sections[1].p, sec.p);
    } else if (i === n - 1) {
      T.subVectors(sec.p, sections[i - 1].p);
    } else {
      T.subVectors(sections[i + 1].p, sections[i - 1].p);
    }
    if (T.lengthSq() < 1e-10) T.set(1, 0, 0);
    else T.normalize();

    if (sideAxis && Math.abs(T.dot(sideAxis)) < 0.94) {
      R.copy(sideAxis).addScaledVector(T, -sideAxis.dot(T)).normalize();
    } else if (i === 0) {
      const ref = Math.abs(T.dot(fallbackZ)) < 0.9 ? fallbackZ : fallbackX;
      R.copy(ref).addScaledVector(T, -ref.dot(T)).normalize();
    } else {
      R.copy(prevR).addScaledVector(T, -prevR.dot(T));
      if (R.lengthSq() < 1e-8) {
        const ref = Math.abs(T.dot(fallbackZ)) < 0.9 ? fallbackZ : fallbackX;
        R.copy(ref).addScaledVector(T, -ref.dot(T));
      }
      R.normalize();
    }
    prevR.copy(R);
    U.crossVectors(R, T).normalize();

    const vCoord = n > 1 ? i / (n - 1) : 0;
    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a) * sec.rx;
      const sa = Math.sin(a) * sec.ry;
      tmp
        .copy(sec.p)
        .addScaledVector(R, ca)
        .addScaledVector(U, sa);
      positions.push(tmp.x, tmp.y, tmp.z);
      uvs.push(j / radialSegs, vCoord);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    const r0 = i * ringVerts;
    const r1 = (i + 1) * ringVerts;
    for (let j = 0; j < radialSegs; j++) {
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + j + 1;
      const d = r0 + j + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  // Back cap (outward normal -T)
  if (sections[0].rx > 1e-4 && sections[0].ry > 1e-4) {
    const cIdx = positions.length / 3;
    positions.push(sections[0].p.x, sections[0].p.y, sections[0].p.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(cIdx, j, j + 1);
    }
  }

  // Front cap (outward normal +T)
  const last = n - 1;
  if (sections[last].rx > 1e-4 && sections[last].ry > 1e-4) {
    const cIdx = positions.length / 3;
    const rLast = last * ringVerts;
    positions.push(sections[last].p.x, sections[last].p.y, sections[last].p.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(cIdx, rLast + j + 1, rLast + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Anatomically sculpted miniature Horse (continuous lofted croup -> waist -> deep chest ->
 * gracefully arched neck -> tapered equine head/muzzle, flowing mane & sweeping tail,
 * pointed ears, and jointed striding anatomical legs with dark hooves — ZERO capsules/sticks!).
 */
function addSculptedDraftHorse(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale: number,
  options?: {
    coatMat?: THREE.Material;
    maneMat?: THREE.Material;
    pose?: 'alert' | 'grazing';
    harnessed?: boolean;
  }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const coatMat = options?.coatMat ?? acc.horseChestnut;
  const maneMat = options?.maneMat ?? acc.horseManeDark;
  const grazing = options?.pose === 'grazing';

  const horse = new THREE.Group();
  horse.position.set(x, y, z);
  horse.rotation.y = rotY;
  horse.scale.setScalar(scale);

  // Grounded soft contact shadow
  const shDisc = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.11, 14)),
    getSharedContactShadowMaterial()
  );
  shDisc.rotation.x = -Math.PI / 2;
  shDisc.position.set(0.01, 0.005, 0);
  shDisc.renderOrder = 1;
  horse.add(shDisc);

  const sideZ = new THREE.Vector3(0, 0, 1);

  // 1. Continuous lofted torso (rounded muscular rump -> subtly tucked waist -> deep broad chest)
  const torsoGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(-0.088, 0.118, 0), rx: 0.014, ry: 0.018 },
        { p: new THREE.Vector3(-0.072, 0.125, 0), rx: 0.036, ry: 0.039 },
        { p: new THREE.Vector3(-0.042, 0.128, 0), rx: 0.041, ry: 0.042 },
        { p: new THREE.Vector3(0.0, 0.121, 0), rx: 0.037, ry: 0.039 },
        { p: new THREE.Vector3(0.046, 0.126, 0), rx: 0.042, ry: 0.046 },
        { p: new THREE.Vector3(0.078, 0.124, 0), rx: 0.034, ry: 0.039 },
        { p: new THREE.Vector3(0.092, 0.12, 0), rx: 0.016, ry: 0.02 },
      ],
      12,
      sideZ
    )
  );
  horse.add(shadowMesh(torsoGeo, coatMat));

  // 2. Gracefully arched equine neck -> sculpted tapered equine head & muzzle (alert or grazing!)
  const neckHeadSections: LoftSection[] = grazing
    ? [
        { p: new THREE.Vector3(0.052, 0.132, 0), rx: 0.032, ry: 0.036 },
        { p: new THREE.Vector3(0.084, 0.118, 0), rx: 0.024, ry: 0.03 },
        { p: new THREE.Vector3(0.118, 0.092, 0), rx: 0.019, ry: 0.024 },
        { p: new THREE.Vector3(0.142, 0.068, 0), rx: 0.018, ry: 0.022 }, // poll/cheek
        { p: new THREE.Vector3(0.15, 0.046, 0), rx: 0.015, ry: 0.017 }, // bridge
        { p: new THREE.Vector3(0.155, 0.026, 0), rx: 0.011, ry: 0.012 }, // soft muzzle
      ]
    : [
        { p: new THREE.Vector3(0.052, 0.134, 0), rx: 0.032, ry: 0.037 },
        { p: new THREE.Vector3(0.072, 0.168, 0), rx: 0.024, ry: 0.031 },
        { p: new THREE.Vector3(0.09, 0.204, 0), rx: 0.019, ry: 0.025 },
        { p: new THREE.Vector3(0.106, 0.222, 0), rx: 0.019, ry: 0.023 }, // cranium/cheek
        { p: new THREE.Vector3(0.13, 0.204, 0), rx: 0.014, ry: 0.016 }, // tapered bridge
        { p: new THREE.Vector3(0.15, 0.186, 0), rx: 0.011, ry: 0.012 }, // soft muzzle
      ];
  const neckHeadGeo = tracker.trackGeo(
    createSculptedLoft(neckHeadSections, 10, sideZ)
  );
  horse.add(shadowMesh(neckHeadGeo, coatMat));

  // Pointed equine ears
  const earGeo = tracker.trackGeo(new THREE.ConeGeometry(0.0055, 0.022, 6));
  for (const side of [-1, 1] as const) {
    const ear = shadowMesh(earGeo, coatMat, false, true);
    if (grazing) {
      ear.position.set(0.146, 0.088, side * 0.012);
      ear.rotation.set(side * 0.28, 0, -0.35);
    } else {
      ear.position.set(0.103, 0.244, side * 0.012);
      ear.rotation.set(side * 0.24, 0, -0.18);
    }
    horse.add(ear);
  }

  // Flowing sculpted mane crest along the arched neck
  const maneCurve = grazing
    ? new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.044, 0.162, 0),
        new THREE.Vector3(0.082, 0.144, 0),
        new THREE.Vector3(0.118, 0.114, 0),
        new THREE.Vector3(0.142, 0.084, 0),
      ])
    : new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.04, 0.165, 0),
        new THREE.Vector3(0.06, 0.194, 0),
        new THREE.Vector3(0.08, 0.224, 0),
        new THREE.Vector3(0.098, 0.238, 0),
      ]);
  const mane = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(maneCurve, 10, 0.011, 7, false)),
    maneMat
  );
  mane.scale.set(1, 1, 0.72);
  horse.add(mane);

  // Sweeping S-curved tail flowing cleanly from the dock
  const tailGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(-0.082, 0.132, 0), rx: 0.009, ry: 0.009 },
        { p: new THREE.Vector3(-0.102, 0.116, 0), rx: 0.014, ry: 0.014 },
        { p: new THREE.Vector3(-0.112, 0.082, 0), rx: 0.016, ry: 0.015 },
        { p: new THREE.Vector3(-0.116, 0.046, 0), rx: 0.011, ry: 0.011 },
        { p: new THREE.Vector3(-0.114, 0.022, 0), rx: 0.004, ry: 0.004 },
      ],
      8,
      sideZ
    )
  );
  horse.add(shadowMesh(tailGeo, maneMat));

  // Optional leather draft collar when hitched to a harvest cart
  if (options?.harnessed) {
    const collar = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.036, 0.008, 7, 14)),
      mats.darkTimber
    );
    collar.position.set(0.066, 0.142, 0);
    collar.rotation.y = Math.PI / 2;
    collar.rotation.x = 0.48;
    horse.add(collar);
  }

  // 3. Four Jointed Anatomical Striding Legs + Dark Flared Hooves (ZERO vertical sticks!)
  const hoofGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.0075, 0.0105, 0.016, 8)
  );
  for (const side of [-1, 1] as const) {
    const zOff = side * 0.024;
    const stride = side * 0.012;

    // Hind leg: muscular thigh -> angled hock -> slender cannon -> fetlock -> hoof
    const hindGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(-0.056, 0.112, zOff), rx: 0.017, ry: 0.021 },
          { p: new THREE.Vector3(-0.066 + stride * 0.4, 0.072, zOff), rx: 0.011, ry: 0.013 },
          { p: new THREE.Vector3(-0.074 + stride * 0.7, 0.05, zOff), rx: 0.0085, ry: 0.0095 },
          { p: new THREE.Vector3(-0.062 + stride, 0.024, zOff), rx: 0.0068, ry: 0.0072 },
          { p: new THREE.Vector3(-0.058 + stride, 0.01, zOff), rx: 0.0072, ry: 0.0076 },
        ],
        8,
        sideZ
      )
    );
    horse.add(shadowMesh(hindGeo, coatMat));
    const hHoof = shadowMesh(hoofGeo, maneMat, false, true);
    hHoof.position.set(-0.058 + stride, 0.008, zOff);
    horse.add(hHoof);

    // Foreleg: muscular shoulder/arm -> subtle knee -> slender cannon -> fetlock -> hoof
    const foreGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(0.058, 0.108, zOff), rx: 0.015, ry: 0.018 },
          { p: new THREE.Vector3(0.062 - stride * 0.3, 0.068, zOff), rx: 0.01, ry: 0.011 },
          { p: new THREE.Vector3(0.064 - stride * 0.6, 0.048, zOff), rx: 0.008, ry: 0.0085 },
          { p: new THREE.Vector3(0.066 - stride, 0.022, zOff), rx: 0.0065, ry: 0.007 },
          { p: new THREE.Vector3(0.07 - stride, 0.01, zOff), rx: 0.007, ry: 0.0075 },
        ],
        8,
        sideZ
      )
    );
    horse.add(shadowMesh(foreGeo, coatMat));
    const fHoof = shadowMesh(hoofGeo, maneMat, false, true);
    fHoof.position.set(0.07 - stride, 0.008, zOff);
    horse.add(fHoof);
  }

  parent.add(horse);
  return horse;
}

/**
 * Anatomically sculpted horned Draught Ox (deep muscular shoulder hump & dewlap, tapered loin,
 * rounded rump, sculpted bovine head & muzzle, lyre-curved tapering ivory horns, jointed striding
 * legs with dark cloven hooves, and curved tufted tail — faces +Z for the Castle Darry plow team!).
 */
function createSculptedOx(
  tracker: DisposableTracker,
  hideMat: THREE.Material,
  hornMat: THREE.Material,
  hoofMat: THREE.Material,
  S: number,
  strideDir = 1
): THREE.Group {
  const ox = new THREE.Group();
  const sideX = new THREE.Vector3(1, 0, 0);

  // 1. Continuous muscular bovine body: rump -> loin -> deep broad barrel/shoulder hump -> bull neck
  const bodyGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(0, 0.095 * S, -0.088 * S), rx: 0.015 * S, ry: 0.018 * S },
        { p: new THREE.Vector3(0, 0.104 * S, -0.066 * S), rx: 0.042 * S, ry: 0.044 * S },
        { p: new THREE.Vector3(0, 0.102 * S, -0.018 * S), rx: 0.046 * S, ry: 0.048 * S },
        { p: new THREE.Vector3(0, 0.108 * S, 0.036 * S), rx: 0.05 * S, ry: 0.054 * S }, // broad shoulder hump
        { p: new THREE.Vector3(0, 0.104 * S, 0.072 * S), rx: 0.038 * S, ry: 0.044 * S }, // thick bull neck & dewlap
        { p: new THREE.Vector3(0, 0.106 * S, 0.098 * S), rx: 0.031 * S, ry: 0.033 * S }, // broad forehead/poll
        { p: new THREE.Vector3(0, 0.094 * S, 0.124 * S), rx: 0.022 * S, ry: 0.023 * S }, // bridge
        { p: new THREE.Vector3(0, 0.082 * S, 0.142 * S), rx: 0.017 * S, ry: 0.016 * S }, // squared-round bovine muzzle
      ],
      12,
      sideX
    )
  );
  ox.add(shadowMesh(bodyGeo, hideMat));

  // 2. Sweeping lyre-curved tapering ivory ox horns + drooping ears
  const earGeo = tracker.trackGeo(new THREE.SphereGeometry(0.011 * S, 7, 5));
  for (const hSide of [-1, 1] as const) {
    const hornGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(hSide * 0.02 * S, 0.122 * S, 0.098 * S), rx: 0.0085 * S, ry: 0.0085 * S },
          { p: new THREE.Vector3(hSide * 0.042 * S, 0.128 * S, 0.108 * S), rx: 0.0068 * S, ry: 0.0068 * S },
          { p: new THREE.Vector3(hSide * 0.054 * S, 0.145 * S, 0.118 * S), rx: 0.0044 * S, ry: 0.0044 * S },
          { p: new THREE.Vector3(hSide * 0.048 * S, 0.164 * S, 0.122 * S), rx: 0.0018 * S, ry: 0.0018 * S },
        ],
        8
      )
    );
    ox.add(shadowMesh(hornGeo, hornMat));

    const ear = shadowMesh(earGeo, hideMat, false, true);
    ear.scale.set(1.5, 0.65, 0.8);
    ear.position.set(hSide * 0.032 * S, 0.11 * S, 0.092 * S);
    ear.rotation.z = -hSide * 0.35;
    ox.add(ear);
  }

  // 3. Curved bovine tail with tuft
  const tailGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(0, 0.106 * S, -0.084 * S), rx: 0.006 * S, ry: 0.006 * S },
        { p: new THREE.Vector3(0, 0.082 * S, -0.098 * S), rx: 0.005 * S, ry: 0.005 * S },
        { p: new THREE.Vector3(0, 0.046 * S, -0.096 * S), rx: 0.0065 * S, ry: 0.0065 * S },
        { p: new THREE.Vector3(0, 0.026 * S, -0.094 * S), rx: 0.009 * S, ry: 0.009 * S },
      ],
      7,
      sideX
    )
  );
  ox.add(shadowMesh(tailGeo, hoofMat, false, true));

  // 4. Jointed Muscular Striding Legs + Dark Cloven Hooves (ZERO vertical sticks!)
  const hoofGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.009 * S, 0.0125 * S, 0.016 * S, 8)
  );
  for (const lSide of [-1, 1] as const) {
    const xOff = lSide * 0.027 * S;
    const st = lSide * strideDir * 0.012 * S;

    // Hind leg (thigh -> hock -> lower shank -> hoof)
    const hindGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(xOff, 0.088 * S, -0.052 * S), rx: 0.016 * S, ry: 0.019 * S },
          { p: new THREE.Vector3(xOff, 0.056 * S, -0.062 * S + st * 0.4), rx: 0.011 * S, ry: 0.012 * S },
          { p: new THREE.Vector3(xOff, 0.032 * S, -0.054 * S + st), rx: 0.0085 * S, ry: 0.009 * S },
          { p: new THREE.Vector3(xOff, 0.01 * S, -0.048 * S + st), rx: 0.009 * S, ry: 0.0095 * S },
        ],
        8,
        sideX
      )
    );
    ox.add(shadowMesh(hindGeo, hideMat));
    const hHoof = shadowMesh(hoofGeo, hoofMat, false, true);
    hHoof.position.set(xOff, 0.008 * S, -0.048 * S + st);
    ox.add(hHoof);

    // Foreleg (muscular shoulder -> knee -> sturdy cannon -> hoof)
    const foreGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(xOff, 0.086 * S, 0.046 * S), rx: 0.016 * S, ry: 0.018 * S },
          { p: new THREE.Vector3(xOff, 0.054 * S, 0.05 * S - st * 0.3), rx: 0.011 * S, ry: 0.0115 * S },
          { p: new THREE.Vector3(xOff, 0.03 * S, 0.048 * S - st), rx: 0.0085 * S, ry: 0.009 * S },
          { p: new THREE.Vector3(xOff, 0.01 * S, 0.052 * S - st), rx: 0.009 * S, ry: 0.0095 * S },
        ],
        8,
        sideX
      )
    );
    ox.add(shadowMesh(foreGeo, hideMat));
    const fHoof = shadowMesh(hoofGeo, hoofMat, false, true);
    fHoof.position.set(xOff, 0.008 * S, 0.052 * S - st);
    ox.add(fHoof);
  }

  return ox;
}

/**
 * Sculpted curved-hull medieval boat / grain barge / Ironborn longship (`ExtrudeGeometry` pointed hull).
 */
function createOrganicBoat(
  length: number,
  beam: number,
  tracker: DisposableTracker,
  S: number,
  options?: { sailMat?: THREE.Material; sacks?: boolean }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const boat = markAnimated(new THREE.Group());

  const hl = length * 0.5;
  const hb = beam * 0.5;
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -hl);
  hullShape.quadraticCurveTo(hb * 1.25, -hl * 0.35, hb, 0);
  hullShape.quadraticCurveTo(hb * 1.25, hl * 0.35, 0, hl);
  hullShape.quadraticCurveTo(-hb * 1.25, hl * 0.35, -hb, 0);
  hullShape.quadraticCurveTo(-hb * 1.25, -hl * 0.35, 0, -hl);
  hullShape.closePath();

  const hullGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.044 * S,
      bevelEnabled: true,
      bevelThickness: 0.014 * S,
      bevelSize: 0.009 * S,
      bevelSegments: 2,
      curveSegments: 10,
    })
  );
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.translate(0, -0.018 * S, 0);
  boat.add(shadowMesh(hullGeo, mats.darkTimber, true, true));

  const prowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.01 * S, hl * 0.82),
    new THREE.Vector3(0, 0.055 * S, hl * 1.04),
    new THREE.Vector3(0, 0.09 * S, hl * 0.96),
  ]);
  boat.add(
    shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(prowCurve, 8, 0.008 * S, 5, false)),
      mats.oakTimber,
      true,
      false
    )
  );

  if (options?.sailMat) {
    const mast = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.007 * S, 0.01 * S, 0.23 * S, 6)
      ),
      mats.oakTimber
    );
    mast.position.y = 0.12 * S;
    boat.add(mast);

    const sailGeo = new THREE.PlaneGeometry(0.15 * S, 0.12 * S, 6, 4);
    const sp = sailGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const sx = sp.getX(i);
      const sy = sp.getY(i);
      const nx = sx / (0.075 * S);
      const ny = sy / (0.06 * S);
      const belly = (1 - nx * nx * 0.5) * (1 - ny * ny * 0.4) * 0.028 * S;
      sp.setZ(i, belly);
    }
    sailGeo.computeVertexNormals();
    tracker.trackGeo(sailGeo);
    const sail = shadowMesh(sailGeo, options.sailMat, true, false);
    sail.position.set(0, 0.145 * S, 0.008 * S);
    boat.add(sail);
  }

  if (options?.sacks) {
    const sackGeo = tracker.trackGeo(new THREE.SphereGeometry(0.036 * S, 10, 7));
    for (const sz of [-0.065, 0.01, 0.075]) {
      const sack = shadowMesh(sackGeo, mats.burlapSack, false, true);
      sack.scale.set(1.1, 0.78, 0.92);
      sack.position.set(0, 0.044 * S, sz * S);
      boat.add(sack);
    }
  }

  return boat;
}

/**
 * Neat stacked kiln-fired clay brick courses (staggered masonry pile).
 */
function addBrickStack(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number,
  brickMat?: THREE.Material
): void {
  const mats = getSharedHexMaterials();
  addGroundedShadow(parent, tracker, x, y, z, 0.13 * S);
  const stack = new THREE.Group();
  stack.position.set(x, y, z);
  stack.rotation.y = rotY;

  const bMat = brickMat ?? mats.terracottaBrick;
  const bGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.048 * S, 0.024 * S, 0.032 * S)
  );
  for (let ly = 0; ly < 3; ly++) {
    for (let ix = -1; ix <= 1; ix++) {
      for (let iz = -1; iz <= 1; iz++) {
        if (ly === 2 && ix === 1 && iz === 1) continue;
        const brick = shadowMesh(bGeo, bMat, false, true);
        brick.position.set(
          ix * 0.052 * S + (ly % 2) * 0.006 * S,
          (0.015 + ly * 0.026) * S,
          iz * 0.036 * S
        );
        stack.add(brick);
      }
    }
  }
  parent.add(stack);
}

/**
 * Sloped 4-sided Ghiscari stepped pyramid (`CylinderGeometry(rTop, rBot, h, 4)`).
 */
function createSlopedSteppedPyramid(
  tierCount: number,
  baseHalfDiag: number,
  tierH: number,
  tierMats: readonly THREE.Material[],
  ledgeMat: THREE.Material,
  tracker: DisposableTracker,
  S: number
): THREE.Group {
  const pyr = new THREE.Group();
  for (let t = 0; t < tierCount; t++) {
    const rBot = baseHalfDiag * (1 - (t / (tierCount + 0.8)) * 0.85);
    const rTop = rBot * 0.91;
    const tier = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(rTop, rBot, tierH, 4)),
      tierMats[t % tierMats.length],
      true,
      true
    );
    tier.rotation.y = Math.PI / 4;
    tier.position.y = (t + 0.5) * tierH;
    pyr.add(tier);

    if (t % 2 === 1) {
      const cornice = shadowMesh(
        tracker.trackGeo(
          new THREE.CylinderGeometry(rTop * 1.03, rTop * 1.01, 0.016 * S, 4)
        ),
        ledgeMat,
        false,
        true
      );
      cornice.rotation.y = Math.PI / 4;
      cornice.position.y = (t + 1) * tierH - 0.008 * S;
      pyr.add(cornice);
    }
  }
  return pyr;
}

function addPalmTree(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  leanAngle = 0.14
): THREE.Group {
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  addGroundedShadow(parent, tracker, x, y, z, 0.14 * scale);
  const palm = new THREE.Group();
  palm.position.set(x, y, z);
  palm.scale.setScalar(scale);

  // Smooth curving ringed palm trunk
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanAngle * 0.16, 0.18, 0),
    new THREE.Vector3(leanAngle * 0.34, 0.36, 0),
    new THREE.Vector3(leanAngle * 0.42, 0.5, 0),
  ]);
  palm.add(
    shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(trunkCurve, 12, 0.022, 10, false)),
      mats.oakTimber
    )
  );

  const crownTopX = leanAngle * 0.42;
  const crownTopY = 0.495;

  // Gracefully arching, V-folded painterly palm frond blade (ZERO spiky 5-sided darts!)
  const frondGeo = new THREE.PlaneGeometry(0.24, 0.082, 7, 2);
  const fPos = frondGeo.attributes.position;
  const fCols = new Float32Array(fPos.count * 3);
  const cStem = new THREE.Color(0x3a6131);
  const cMid = new THREE.Color(0x52823e);
  const cTip = new THREE.Color(0x7ca654);
  const cTmp = new THREE.Color();

  for (let i = 0; i < fPos.count; i++) {
    const rawX = fPos.getX(i);
    const rawY = fPos.getY(i);
    const u = (rawX + 0.12) / 0.24;
    const v = rawY / 0.041;
    const widthTaper = Math.sin(Math.pow(u, 0.72) * Math.PI) * 1.05;
    const bx = u * 0.255;
    const archY = Math.sin(u * Math.PI * 0.85) * 0.055 - u * u * 0.072 - Math.abs(v) * 0.012;
    const bz = v * 0.046 * widthTaper;
    fPos.setXYZ(i, bx, archY, bz);

    if (u < 0.5) cTmp.copy(cStem).lerp(cMid, u * 2);
    else cTmp.copy(cMid).lerp(cTip, (u - 0.5) * 2);
    const shade = 1 - Math.abs(v) * 0.14;
    fCols[i * 3] = cTmp.r * shade;
    fCols[i * 3 + 1] = cTmp.g * shade;
    fCols[i * 3 + 2] = cTmp.b * shade;
  }
  frondGeo.setAttribute('color', new THREE.BufferAttribute(fCols, 3));
  frondGeo.computeVertexNormals();
  tracker.trackGeo(frondGeo);

  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * Math.PI * 2 + (x + z) * 0.3;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(crownTopX, crownTopY, 0);
    frondPivot.rotation.y = a;

    const frond = shadowMesh(frondGeo, acc.palmFrondBlade, true, true);
    frond.rotation.z = f % 2 === 0 ? 0.12 : -0.14;
    frondPivot.add(frond);
    palm.add(frondPivot);
  }

  // Cluster of 3 nestled coconuts under the palm crown
  const cocoGeo = tracker.trackGeo(new THREE.SphereGeometry(0.016, 8, 6));
  for (let c = 0; c < 3; c++) {
    const ca = (c / 3) * Math.PI * 2;
    const coco = shadowMesh(cocoGeo, mats.darkTimber, false, true);
    coco.position.set(crownTopX + Math.cos(ca) * 0.02, crownTopY - 0.022, Math.sin(ca) * 0.02);
    palm.add(coco);
  }

  parent.add(palm);
  return palm;
}

/**
 * Hand-painted painterly carved bone-white Weirwood tree with smooth flared limbs and
 * sunlit-vermilion to deep-wine organic gouache leaf clouds (ZERO polyhedral golf balls!).
 */
function addCarvedWeirwoodMiniature(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  faceRotY: number,
  sapMat: THREE.Material,
  seedKey: string
): THREE.Group {
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  addGroundedShadow(parent, tracker, x, y, z, 0.21 * scale);
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);

  // Smooth flared carved bone-white trunk via 14-segment LatheGeometry
  const trunkProfile = [
    new THREE.Vector2(0.14, 0),
    new THREE.Vector2(0.11, 0.08),
    new THREE.Vector2(0.088, 0.22),
    new THREE.Vector2(0.072, 0.36),
    new THREE.Vector2(0.055, 0.42),
  ];
  tree.add(
    shadowMesh(
      tracker.trackGeo(new THREE.LatheGeometry(trunkProfile, 14)),
      mats.birchWeirwood
    )
  );

  // 4 smooth sweeping bone-white root buttresses
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + 0.4;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.06, 0.12, Math.sin(a) * 0.06),
      new THREE.Vector3(Math.cos(a) * 0.14, 0.04, Math.sin(a) * 0.14),
      new THREE.Vector3(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2),
    ]);
    tree.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(rc, 8, 0.022, 8, false)),
        mats.birchWeirwood
      )
    );
  }

  // Carved Old Gods Face + Weeping Crimson Sap
  const face = new THREE.Group();
  face.position.set(
    Math.sin(faceRotY) * 0.09,
    0.2,
    Math.cos(faceRotY) * 0.09
  );
  face.rotation.y = faceRotY;
  tree.add(face);

  const eyeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.013, 8, 6));
  const tearGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.004, 0.006, 0.058, 6)
  );
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, sapMat);
    eye.scale.set(1.2, 0.55, 0.5);
    eye.position.set(side * 0.026, 0.028, 0);
    face.add(eye);

    const tear = new THREE.Mesh(tearGeo, sapMat);
    tear.position.set(side * 0.026, -0.006, 0.003);
    face.add(tear);
  }
  const mouth = new THREE.Mesh(eyeGeo, sapMat);
  mouth.scale.set(1.35, 0.68, 0.55);
  mouth.position.set(0, -0.022, 0);
  face.add(mouth);

  // 5 smooth curved bone-white boughs supporting airy, sunlit-to-shaded painterly crimson leaf clouds
  const boughs = [
    { dx: -0.17, dy: 0.53, dz: 0.08, r: 0.118 },
    { dx: 0.17, dy: 0.55, dz: -0.06, r: 0.122 },
    { dx: 0.06, dy: 0.52, dz: 0.16, r: 0.108 },
    { dx: -0.07, dy: 0.54, dz: -0.15, r: 0.112 },
    { dx: 0.0, dy: 0.63, dz: 0.0, r: 0.138 },
  ];
  const cShade = new THREE.Color(0x5c111a);
  const cMidRed = new THREE.Color(0x9e1f26);
  const cSunRed = new THREE.Color(0xcf3834);
  const cOut = new THREE.Color();

  boughs.forEach((b, idx) => {
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.34, 0),
      new THREE.Vector3(b.dx * 0.55, 0.44, b.dz * 0.55),
      new THREE.Vector3(b.dx, b.dy - 0.03, b.dz),
    ]);
    tree.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(bc, 8, 0.02, 8, false)),
        mats.birchWeirwood
      )
    );

    const crownGeo = displaceGeometry(
      new THREE.SphereGeometry(b.r, 12, 9),
      b.r * 0.16,
      5.8,
      `${seedKey}_c_${idx}`,
      { faceted: false }
    );
    const cPos = crownGeo.attributes.position;
    const cCol = new Float32Array(cPos.count * 3);
    for (let vi = 0; vi < cPos.count; vi++) {
      const vy = cPos.getY(vi);
      const t = Math.max(0, Math.min(1, (vy / (b.r * 1.15) + 1) * 0.5));
      if (t < 0.5) cOut.copy(cShade).lerp(cMidRed, t * 2);
      else cOut.copy(cMidRed).lerp(cSunRed, (t - 0.5) * 2);
      cCol[vi * 3] = cOut.r;
      cCol[vi * 3 + 1] = cOut.g;
      cCol[vi * 3 + 2] = cOut.b;
    }
    crownGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
    tracker.trackGeo(crownGeo);

    const crown = shadowMesh(crownGeo, acc.weirwoodCloud);
    crown.scale.set(1.18, 0.66, 1.12);
    crown.position.set(b.dx, b.dy, b.dz);
    tree.add(crown);
  });

  parent.add(tree);
  return tree;
}

/**
 * Unmistakable Upright Mid-Ring Landscaping (`r = 1.24..1.42 * S`):
 * ZERO flat pancake biscuits or squashed discs! Uses ONLY proper volumetric `addOrganicShrub`,
 * upright `addBoulderCluster` (height >= 0.5 * width), vertical reed stalks, `addWheatSheaf`,
 * barrels, and framing trees that bridge seamlessly into `hexFactory.ts`'s outer rim!
 */
function addMidRingProps(
  group: THREE.Group,
  sceneId: ExpansionSceneId,
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): void {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const isDesert = sceneId === 'red_waste_vaes_tolorro';

  const reedGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.005 * S, 0.009 * S, 0.12 * S, 5)
  );

  let hash = 0;
  for (let i = 0; i < sceneId.length; i++) {
    hash = (hash * 31 + sceneId.charCodeAt(i)) >>> 0;
  }

  let shrubMat: THREE.Material = mats.meadowEmerald;
  let blossomMat: THREE.Material | undefined;
  let stoneMat: THREE.Material = mats.northernGranite;
  let addReeds = false;
  let addSheaves = false;
  let addTreeKind: 'pine' | 'snowPine' | 'cypress' | 'oak' | 'palm' | 'none' = 'none';

  switch (sceneId) {
    case 'rainwood_stormlands':
      shrubMat = acc.mossFoliage;
      stoneMat = acc.mossStone;
      addReeds = true;
      addTreeKind = 'pine';
      break;
    case 'whispering_wood':
      shrubMat = acc.birchLeaf;
      stoneMat = mats.northernGranite;
      addReeds = true;
      addTreeKind = 'pine';
      break;
    case 'isle_of_faces':
      shrubMat = acc.mossFoliage;
      stoneMat = mats.northernGranite;
      addReeds = true;
      break;
    case 'bear_island_moors':
      shrubMat = acc.heatherPlum;
      blossomMat = acc.wildflowerCream;
      stoneMat = mats.northernGranite;
      addTreeKind = 'pine';
      break;
    case 'horn_hill_downs':
      shrubMat = mats.meadowEmerald;
      blossomMat = mats.blossomGold;
      stoneMat = mats.creamLimestone;
      addTreeKind = 'oak';
      break;
    case 'lhazar_lamb_valleys':
      shrubMat = acc.oliveLeaf;
      blossomMat = acc.wildflowerCream;
      stoneMat = mats.dornishAdobe;
      break;
    case 'tumbleton_market':
      shrubMat = mats.hedgeBoxwood;
      blossomMat = mats.blossomGold;
      stoneMat = mats.creamLimestone;
      addSheaves = true;
      break;
    case 'castle_darry_plowlands':
      shrubMat = mats.hedgeBoxwood;
      stoneMat = mats.northernGranite;
      addSheaves = true;
      break;
    case 'pentos_velvet_estates':
      shrubMat = acc.oliveLeaf;
      blossomMat = acc.wildflowerCream;
      stoneMat = mats.creamLimestone;
      addTreeKind = 'cypress';
      break;
    case 'sunspear_water_gardens':
      shrubMat = mats.vineyardGreen;
      blossomMat = acc.citrusOrange;
      stoneMat = mats.redSandstone;
      break;
    case 'astapor_red_pyramids':
      shrubMat = acc.aridScrub;
      stoneMat = mats.redSandstone;
      break;
    case 'meereen_great_pyramid':
      shrubMat = acc.oliveLeaf;
      stoneMat = mats.ochreClay;
      break;
    case 'red_keep_crimson_cliffs':
      shrubMat = mats.pineEmerald;
      stoneMat = mats.redSandstone;
      break;
    case 'the_wall_castle_black':
      shrubMat = mats.pineDark;
      stoneMat = mats.darkSlate;
      addTreeKind = 'snowPine';
      break;
    case 'golden_tooth_mines':
      shrubMat = acc.heatherPlum;
      stoneMat = mats.goldenLimestone;
      break;
    case 'great_wyk_iron_crags':
      shrubMat = mats.pineDark;
      stoneMat = mats.darkSlate;
      break;
    case 'old_valyria_volcanoes':
      shrubMat = mats.charredBasalt;
      stoneMat = mats.charredBasalt;
      break;
    case 'red_waste_vaes_tolorro':
      shrubMat = acc.aridScrub;
      stoneMat = mats.redSandstone;
      break;
  }

  const slots = 10;
  for (let i = 0; i < slots; i++) {
    const angle = (i / slots) * Math.PI * 2 + ((hash % 13) * 0.03);
    const radius = (i % 2 === 0 ? 1.38 : 1.28) * S;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    if (isInsideTokenClearance(x, z, hexRadius, isDesert, 0.14)) continue;

    // Strictly exclude ALL river, canal, pool, cove & lava zones so zero rim rocks/bushes land on fluid!
    if (
      (sceneId === 'red_keep_crimson_cliffs' ||
        sceneId === 'great_wyk_iron_crags') &&
      x > 0.36 * S &&
      z > -1.08 * S &&
      z < 0.9 * S
    ) {
      continue;
    }
    if (sceneId === 'tumbleton_market' && x > 0.5 * S) {
      continue;
    }
    if (
      sceneId === 'whispering_wood' &&
      ((x > -0.68 * S && x < 0.06 * S && z < -0.95 * S) ||
        (x > 0.58 * S && z > 0.16 * S))
    ) {
      continue;
    }
    if (
      sceneId === 'rainwood_stormlands' &&
      x > 0.12 * S &&
      x < 0.96 * S &&
      z > -0.94 * S &&
      z < 0.78 * S
    ) {
      continue;
    }
    if (
      sceneId === 'lhazar_lamb_valleys' &&
      x < -0.25 * S &&
      Math.abs(x + 0.72 * S) < 0.48 * S
    ) {
      continue;
    }
    if (
      sceneId === 'isle_of_faces' &&
      Math.hypot(x / 1.06, (z + 0.34 * S) / 0.72) < 1.42 * S
    ) {
      continue;
    }
    if (
      sceneId === 'old_valyria_volcanoes' &&
      (Math.abs(x) < 0.3 * S ||
        (z > 0.15 * S && Math.abs(Math.abs(x) - 0.75 * S) < 0.36 * S))
    ) {
      continue;
    }

    const gy = yAt(x, z);
    const kind = (i + hash) % 3;

    if (addTreeKind !== 'none' && i % 4 === 1) {
      if (addTreeKind === 'pine') {
        addPineTree(group, tracker, x, gy - 0.01 * S, z, 0.76 * S);
      } else if (addTreeKind === 'snowPine') {
        addPineTree(group, tracker, x, gy - 0.01 * S, z, 0.74 * S, { snowCapped: true });
      } else if (addTreeKind === 'cypress') {
        addCypressTree(group, tracker, x, gy - 0.01 * S, z, 0.82 * S);
      } else if (addTreeKind === 'oak') {
        addBroadleafTree(group, tracker, x, gy - 0.01 * S, z, 0.7 * S, mats.meadowEmerald);
      } else if (addTreeKind === 'palm') {
        addPalmTree(group, tracker, x, gy - 0.01 * S, z, 0.74 * S, angle > 0 ? 0.12 : -0.12);
      }
    } else if (kind === 0) {
      if (addSheaves) {
        addWheatSheaf(group, tracker, x, gy, z, 0.88 * S);
      } else if (addReeds) {
        for (let r = 0; r < 4; r++) {
          const reed = shadowMesh(reedGeo, acc.reedGreen, false, true);
          reed.position.set(
            x + (r - 1.5) * 0.022 * S,
            gy + 0.054 * S,
            z + ((r % 2) - 0.5) * 0.025 * S
          );
          reed.rotation.z = (r - 1.5) * 0.12;
          group.add(reed);
        }
      } else if (sceneId !== 'old_valyria_volcanoes') {
        addOrganicShrub(group, tracker, x, gy, z, 0.92 * S, shrubMat, blossomMat);
      }
    } else if (kind === 1) {
      addBoulderCluster(group, tracker, x, gy - 0.01 * S, z, stoneMat, [0.095 * S, 0.068 * S]);
    } else if (sceneId !== 'old_valyria_volcanoes' && sceneId !== 'the_wall_castle_black') {
      addOrganicShrub(group, tracker, x, gy, z, 0.82 * S, shrubMat, blossomMat);
    }
  }
}

/**
 * Local static-mesh batch merger for standalone calls and animated rigid sub-assemblies (`oxTeam`).
 */
function mergeStaticMeshesInGroup(
  root: THREE.Group,
  tracker: DisposableTracker
): void {
  root.updateMatrixWorld(true);

  const isAnimatedSubtree = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (cur.userData?.animated) return true;
      cur = cur.parent;
    }
    return false;
  };

  interface MergeBucket {
    mat: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    hasColor: boolean;
    renderOrder: number;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, MergeBucket>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isAnimatedSubtree(obj)) return;
    if (Array.isArray(obj.material)) return;
    if (!obj.geometry || !obj.geometry.attributes.position) return;

    const hasColor = Boolean(obj.geometry.attributes.color);
    const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${hasColor ? 1 : 0}|${obj.renderOrder}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        mat: obj.material,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        hasColor,
        renderOrder: obj.renderOrder,
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(obj);
  });

  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const mergedMeshes: THREE.Mesh[] = [];

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const prepared: THREE.BufferGeometry[] = [];
    for (const mesh of bucket.meshes) {
      const raw = mesh.geometry;
      const g = raw.index ? raw.toNonIndexed() : raw.clone();

      relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
      g.applyMatrix4(relMatrix);

      if (relMatrix.determinant() < 0) {
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          const x1 = pos.getX(i + 1);
          const y1 = pos.getY(i + 1);
          const z1 = pos.getZ(i + 1);
          pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
          pos.setXYZ(i + 2, x1, y1, z1);
        }
        g.computeVertexNormals();
      } else if (!g.attributes.normal) {
        g.computeVertexNormals();
      }

      if (!g.attributes.uv) {
        const uvArr = new Float32Array(g.attributes.position.count * 2);
        g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      }

      for (const attrName of Object.keys(g.attributes)) {
        if (
          attrName !== 'position' &&
          attrName !== 'normal' &&
          attrName !== 'uv' &&
          !(bucket.hasColor && attrName === 'color')
        ) {
          g.deleteAttribute(attrName);
        }
      }

      prepared.push(g);
    }

    const merged = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();

    if (!merged) continue;
    tracker.trackGeo(merged);

    for (const mesh of bucket.meshes) {
      mesh.parent?.remove(mesh);
    }

    const batchMesh = new THREE.Mesh(merged, bucket.mat);
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    batchMesh.renderOrder = bucket.renderOrder;
    mergedMeshes.push(batchMesh);
  }

  for (const m of mergedMeshes) {
    root.add(m);
  }
}

// ============================================================================
// 1. FOREST (+3): `rainwood_stormlands` — The Rainwood of the Stormlands
// ============================================================================

function buildRainwoodStormlands(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_rainwood_stormlands';

  // Sculpted rain-slicked dark slate crag bluff under the ruined Stormlands watchtower
  const towerX = -0.38 * S;
  const towerZ = -0.44 * S;
  const baseGroundY = yAt(towerX, towerZ) - 0.02 * S;
  addGroundedShadow(group, tracker, towerX, baseGroundY + 0.02 * S, towerZ, 0.56 * S);

  const slateKnoll = createSculptedCrag(
    0.4 * S,
    0.58 * S,
    0.22 * S,
    12,
    4,
    0.042 * S,
    'rainwood_knoll',
    acc.mossStone,
    tracker
  );
  slateKnoll.position.set(towerX, baseGroundY + 0.11 * S, towerZ);
  group.add(slateKnoll);

  // --- Fractured Circular Slate Ashlar Watchtower Ruin ---
  const tower = new THREE.Group();
  tower.position.set(towerX, baseGroundY + 0.2 * S, towerZ);
  group.add(tower);

  const baseDrum = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.235 * S, 0.285 * S, 0.45 * S, 20)
    ),
    acc.mossStone
  );
  baseDrum.position.y = 0.22 * S;
  tower.add(baseDrum);

  const cornice = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.258 * S, 0.242 * S, 0.04 * S, 20)
    ),
    mats.northernGranite
  );
  cornice.position.y = 0.43 * S;
  tower.add(cornice);

  // Tapered slate-shingle storm watchtower turret cap tucked inside the crenellated parapet
  const turretCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.175 * S, 0.2 * S, 18)),
    mats.slateShingle
  );
  turretCap.position.y = 0.54 * S;
  tower.add(turretCap);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const buttress = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.032 * S, 0.056 * S, 0.29 * S, 6)
      ),
      i % 2 === 0 ? acc.mossStone : mats.northernGranite
    );
    buttress.position.set(
      Math.cos(a) * 0.25 * S,
      0.145 * S,
      Math.sin(a) * 0.25 * S
    );
    tower.add(buttress);
  }

  addArchedWindow(tower, tracker, 0.15 * S, 0.28 * S, 0.195 * S, 0.65, 0.034 * S, 0.068 * S, mats.darkSlate, mats.warmLantern);
  addArchedWindow(tower, tracker, -0.02 * S, 0.24 * S, 0.246 * S, 0, 0.034 * S, 0.068 * S, mats.darkSlate, mats.warmLantern);

  for (let i = 0; i < 10; i++) {
    if (i === 2 || i === 3) continue;
    const a = (i / 10) * Math.PI * 2;
    const merlonH = (0.065 + (i % 3) * 0.048) * S;
    const merlon = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.034 * S, 0.042 * S, merlonH, 6)
      ),
      i % 3 === 0 ? acc.mossStone : mats.darkSlate
    );
    merlon.position.set(
      Math.cos(a) * 0.228 * S,
      0.45 * S + merlonH * 0.5,
      Math.sin(a) * 0.228 * S
    );
    tower.add(merlon);
  }

  const mast = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.009 * S, 0.012 * S, 0.32 * S, 6)
    ),
    mats.weatheredIron
  );
  mast.position.set(-0.12 * S, 0.58 * S, -0.08 * S);
  tower.add(mast);

  const stagPennant = createBillowingBanner(0.2 * S, 0.09 * S, mats.goldCloth, tracker);
  stagPennant.position.set(-0.12 * S, 0.69 * S, -0.08 * S);
  tower.add(stagPennant);

  // --- Two Hanging Amber Storm-Lanterns along the Winding Trail ---
  const lanternGlowMat = tracker.trackMat(mats.warmLantern.clone());
  const lanternPivots: THREE.Group[] = [];
  const lanternPosts = [
    { x: -0.02 * S, z: -0.18 * S, rotY: 0.4 },
    { x: 0.16 * S, z: 0.22 * S, rotY: -0.55 },
  ];
  for (const lp of lanternPosts) {
    const py = yAt(lp.x, lp.z);
    addGroundedShadow(group, tracker, lp.x, py, lp.z, 0.09 * S);
    const postGroup = new THREE.Group();
    postGroup.position.set(lp.x, py - 0.01 * S, lp.z);
    postGroup.rotation.y = lp.rotY;
    group.add(postGroup);

    const post = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.015 * S, 0.022 * S, 0.34 * S, 6)
      ),
      mats.darkTimber
    );
    post.position.y = 0.17 * S;
    postGroup.add(post);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.28 * S, 0),
      new THREE.Vector3(0.06 * S, 0.325 * S, 0),
      new THREE.Vector3(0.115 * S, 0.305 * S, 0),
    ]);
    postGroup.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(armCurve, 8, 0.008 * S, 5, false)),
        mats.weatheredIron
      )
    );

    const swingPivot = markAnimated(new THREE.Group());
    swingPivot.position.set(0.115 * S, 0.3 * S, 0);
    postGroup.add(swingPivot);
    lanternPivots.push(swingPivot);

    const cage = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.028 * S, 0.022 * S, 0.065 * S, 6)
      ),
      lanternGlowMat
    );
    cage.position.y = -0.04 * S;
    swingPivot.add(cage);

    const cap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.038 * S, 0.03 * S, 6)),
      mats.weatheredIron
    );
    cap.position.y = -0.005 * S;
    swingPivot.add(cap);
  }

  // --- Foaming Rocky Rain-Swollen Stream & Eddy Pool (Concept Plate 1 #5!) ---
  const rainStreamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28 * S, 0, -0.76 * S),
    new THREE.Vector3(0.46 * S, 0, -0.26 * S),
    new THREE.Vector3(0.5 * S, 0, 0.14 * S),
    new THREE.Vector3(0.74 * S, 0, 0.56 * S),
  ]);
  const px = 0.48 * S;
  const pz = 0.12 * S;
  const puddleY = yAt(px, pz) + 0.015 * S;
  const rainStreamMat = createFlowingWaterMaterial('river', {
    deep: 0x2b7592,
    shallow: 0x62b4ca,
    foam: 0xf4faf7,
    opacity: 0.95,
  });
  group.add(
    conformWaterRibbonToTerrain(
      createFlowingRiverRibbon(rainStreamCurve, 0.28 * S, 22, puddleY, rainStreamMat, tracker, true),
      yAt,
      0.015 * S
    )
  );
  addPaintedSurfFoam(
    group,
    tracker,
    [[0.36 * S, -0.52 * S], [0.42 * S, -0.06 * S], [0.58 * S, 0.34 * S]],
    puddleY,
    S,
    yAt
  );

  // Winding cobbled storm-forest trail leading down from the watchtower
  addCobblePath(
    group,
    tracker,
    [[-0.24 * S, -0.14 * S], [-0.04 * S, 0.04 * S], [0.06 * S, 0.28 * S], [-0.14 * S, 0.44 * S]],
    yAt,
    0.13 * S,
    acc.cobblePathMat,
    S
  );

  // Shoreline reed clumps & wet mossy stones lining the rain-swollen stream banks
  const rwReedGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.009 * S, 0.16 * S, 5));
  for (const [rx, rz] of [[0.24, -0.32], [0.68, -0.12], [0.34, 0.32], [0.84, 0.38]] as const) {
    const ry = yAt(rx * S, rz * S);
    for (let k = 0; k < 4; k++) {
      const stalk = shadowMesh(rwReedGeo, acc.reedGreen, false, true);
      stalk.position.set((rx + (k - 1.5) * 0.022) * S, ry + 0.072 * S, (rz + (k % 2) * 0.024) * S);
      stalk.rotation.z = (k - 1.5) * 0.1;
      group.add(stalk);
    }
  }

  const rippleMat1 = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6f6fc,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    })
  );
  const rippleMat2 = tracker.trackMat(rippleMat1.clone());
  const ripple1 = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.068 * S, 0.088 * S, 20)),
      rippleMat1
    )
  );
  ripple1.rotation.x = -Math.PI / 2;
  ripple1.position.set(0.42 * S, puddleY + 0.005 * S, 0.1 * S);
  group.add(ripple1);

  const ripple2 = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.06 * S, 0.08 * S, 20)),
      rippleMat2
    )
  );
  ripple2.rotation.x = -Math.PI / 2;
  ripple2.position.set(0.56 * S, puddleY + 0.005 * S, 0.16 * S);
  group.add(ripple2);

  // --- Storm-Bent Ancient Oaks, Mossy Nurse Log & Rainwood Cypresses ---
  for (const [ox, oz, sc] of [
    [-1.02, -0.18, 1.12],
    [-0.84, -0.86, 1.18],
    [0.24, -0.98, 1.14],
    [0.94, -0.58, 1.08],
    [-0.92, 0.42, 0.96],
  ] as const) {
    const oak = addBroadleafTree(
      group,
      tracker,
      ox * S,
      yAt(ox * S, oz * S) - 0.012 * S,
      oz * S,
      sc * S,
      mats.cedarLush,
      mats.darkTimber
    );
    oak.rotation.z = 0.15;
    oak.rotation.x = -0.06;
  }

  const fallenLog = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.036 * S, 0.044 * S, 0.34 * S, 8)
    ),
    mats.darkTimber
  );
  fallenLog.rotation.z = Math.PI / 2;
  fallenLog.rotation.y = 0.45;
  fallenLog.position.set(-0.56 * S, yAt(-0.56 * S, 0.24 * S) + 0.028 * S, 0.24 * S);
  group.add(fallenLog);

  for (const [cx, cz, sc] of [
    [-0.12, -1.16, 1.12],
    [0.66, -0.96, 1.08],
    [1.08, -0.06, 1.02],
    [0.88, 0.46, 0.94],
    [-1.22, 0.14, 1.04],
    [-1.12, 0.68, 0.94],
    [-0.62, 0.78, 0.92],
    [0.82, 0.78, 0.9],
    [1.18, 0.24, 0.98],
    [1.14, -0.44, 1.02],
    [-0.46, -1.2, 1.06],
    [0.42, -1.16, 1.0],
  ] as const) {
    const cyp = addCypressTree(
      group,
      tracker,
      cx * S,
      yAt(cx * S, cz * S) - 0.01 * S,
      cz * S,
      sc * S
    );
    cyp.rotation.z = 0.12;
  }

  // Dense lush storm-forest overlapping pine/moss-oak groves & mossy river boulders (Plate 1 #5!)
  for (const [px, pz, sc] of [
    [-0.58, -0.98, 1.08],
    [0.98, -0.84, 1.02],
    [-1.16, -0.52, 1.06],
    [0.4, 0.64, 0.96],
    [-0.78, -0.34, 1.04],
    [-0.12, -0.86, 1.04],
  ] as const) {
    const pine = addPineTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S);
    pine.rotation.z = 0.08;
  }
  for (const [fx, fz, sc] of [
    [-0.74, 0.02, 1.04],
    [-0.36, 0.44, 1.02],
    [0.02, -0.62, 1.0],
    [0.92, 0.18, 0.98],
  ] as const) {
    addOrganicShrub(group, tracker, fx * S, yAt(fx * S, fz * S), fz * S, sc * S, acc.mossFoliage, acc.wildflowerCream);
  }

  addBoulderCluster(group, tracker, 0.88 * S, yAt(0.88 * S, -0.32 * S) - 0.012 * S, -0.32 * S, acc.mossStone, [0.14 * S, 0.095 * S]);
  addBoulderCluster(group, tracker, -0.86 * S, yAt(-0.86 * S, 0.18 * S) - 0.012 * S, 0.18 * S, acc.mossStone, [0.12 * S, 0.08 * S, 0.06 * S]);
  addMidRingProps(group, 'rainwood_stormlands', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      const gust =
        Math.sin(elapsedSec * 2.4) * 0.18 + Math.sin(elapsedSec * 5.1) * 0.05;
      lanternPivots.forEach((p, idx) => {
        p.rotation.z = gust * (idx === 0 ? 1 : 0.85);
        p.rotation.x = Math.cos(elapsedSec * 1.9 + idx) * 0.08;
      });
      lanternGlowMat.emissiveIntensity =
        1.05 +
        Math.sin(elapsedSec * 7.5) * 0.2 +
        Math.cos(elapsedSec * 11.3) * 0.08;
      stagPennant.rotation.y = Math.sin(elapsedSec * 3.8) * 0.24;

      const t1 = (elapsedSec * 0.75) % 1;
      ripple1.scale.setScalar(0.5 + t1 * 2.0);
      rippleMat1.opacity = (1 - t1) * 0.36;

      const t2 = (elapsedSec * 0.75 + 0.5) % 1;
      ripple2.scale.setScalar(0.5 + t2 * 1.85);
      rippleMat2.opacity = (1 - t2) * 0.32;
    },
  };
}

// ============================================================================
// 2. FOREST (+3): `whispering_wood` — The Whispering Wood (Robb Stark's Ambush)
// ============================================================================

function buildWhisperingWood(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_whispering_wood';

  // --- Sculpted Wooded Ravine Crag Banks Cleanly Flanking the Flowing Gorge ---
  for (const [rx, rz, rw, rh, seed] of [
    [-0.82, -0.52, 0.42, 0.28, 'ww_r1'],
    [-0.88, 0.08, 0.38, 0.24, 'ww_r2'],
    [0.82, -0.56, 0.42, 0.27, 'ww_r3'],
    [0.92, -0.04, 0.36, 0.22, 'ww_r4'],
  ] as const) {
    const gy = yAt(rx * S, rz * S) - 0.02 * S;
    const bank = createSculptedCrag(
      rw * 0.65 * S,
      rw * S,
      rh * S,
      10,
      4,
      0.042 * S,
      seed,
      acc.ravineMoss,
      tracker
    );
    bank.position.set(rx * S, gy + rh * 0.5 * S, rz * S);
    group.add(bank);
  }

  // --- Real GPU-Animated Flowing Downstream Silver Ravine Stream! ---
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36 * S, 0, -1.46 * S),
    new THREE.Vector3(-0.2 * S, 0, -0.84 * S),
    new THREE.Vector3(-0.02 * S, 0, -0.34 * S),
    new THREE.Vector3(0.24 * S, 0, 0.08 * S),
    new THREE.Vector3(0.64 * S, 0, 0.42 * S),
    new THREE.Vector3(1.12 * S, 0, 0.9 * S),
  ]);
  const streamWaterY =
    Math.max(yAt(-0.02 * S, -0.34 * S), yAt(0.24 * S, 0.08 * S)) + 0.018 * S;
  const riverMat = createFlowingWaterMaterial('river', {
    deep: 0x2b7896,
    shallow: 0x63b5cc,
    foam: 0xf4faf7,
    opacity: 0.95,
  });
  group.add(
    conformWaterRibbonToTerrain(
      createFlowingRiverRibbon(streamCurve, 0.28 * S, 30, streamWaterY, riverMat, tracker, true),
      yAt,
      0.016 * S
    )
  );

  // Arched Stone Ravine Footbridge Spanning STRICTLY PERPENDICULAR (90 deg) Across the Stream!
  const crossT = 0.44;
  const crossPt = streamCurve.getPoint(crossT);
  const crossTan = streamCurve.getTangent(crossT).normalize();
  // Unit perpendicular vector pointing cleanly from West dry bank to East dry bank
  const perpX = crossTan.z;
  const perpZ = -crossTan.x;
  const bridgeRotY = Math.atan2(-perpZ, perpX);
  const bridgeSpan = 0.58 * S;
  const westBankX = crossPt.x - perpX * bridgeSpan * 0.48;
  const westBankZ = crossPt.z - perpZ * bridgeSpan * 0.48;
  const eastBankX = crossPt.x + perpX * bridgeSpan * 0.48;
  const eastBankZ = crossPt.z + perpZ * bridgeSpan * 0.48;
  const bridgeBaseY = Math.min(yAt(westBankX, westBankZ), yAt(eastBankX, eastBankZ), streamWaterY) - 0.022 * S;

  addArchedStoneBridge(
    group,
    tracker,
    crossPt.x,
    bridgeBaseY,
    crossPt.z,
    bridgeRotY,
    bridgeSpan,
    0.16 * S,
    0.135 * S,
    mats.northernGranite,
    S
  );

  // Solid dry-bank masonry abutment piers grounding both ends of the bridge into opposite banks
  for (const [ax, az] of [[westBankX, westBankZ], [eastBankX, eastBankZ]] as const) {
    const ay = yAt(ax, az);
    const abut = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.085 * S, 0.105 * S, 0.12 * S, 6)),
      mats.northernGranite
    );
    abut.position.set(ax, ay + 0.02 * S, az);
    group.add(abut);
  }

  // Ambushed Covered Lannister Supply Cart Positioned Cleanly on the Dry Western Gorge Bank
  addHarvestCart(
    group,
    tracker,
    -0.46 * S,
    yAt(-0.46 * S, -0.44 * S),
    -0.44 * S,
    0.35,
    S * 0.9,
    { coveredMat: mats.crimsonCloth }
  );

  // Winding cobbled forest ambush road approaching both dry abutments of the stone bridge
  addCobblePath(
    group,
    tracker,
    [[-0.78 * S, 0.28 * S], [-0.52 * S, -0.06 * S], [westBankX, westBankZ]],
    yAt,
    0.13 * S,
    acc.cobblePathMat,
    S
  );
  addCobblePath(
    group,
    tracker,
    [[eastBankX, eastBankZ], [0.56 * S, -0.44 * S], [0.76 * S, -0.78 * S]],
    yAt,
    0.13 * S,
    acc.cobblePathMat,
    S
  );

  // Mossy fallen nurse log & shoreline reed clumps along the ravine stream banks
  const wwLog = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.03 * S, 0.038 * S, 0.28 * S, 8)),
    mats.darkTimber
  );
  wwLog.rotation.z = Math.PI / 2;
  wwLog.rotation.y = -0.35;
  wwLog.position.set(-0.42 * S, yAt(-0.42 * S, 0.28 * S) + 0.025 * S, 0.28 * S);
  group.add(wwLog);

  const wwReedGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.008 * S, 0.15 * S, 5));
  for (const [rx, rz] of [[-0.36, -0.64], [0.16, -0.62], [-0.14, 0.08], [0.46, 0.06]] as const) {
    const ry = yAt(rx * S, rz * S);
    for (let k = 0; k < 4; k++) {
      const stalk = shadowMesh(wwReedGeo, acc.reedGreen, false, true);
      stalk.position.set((rx + (k - 1.5) * 0.02) * S, ry + 0.068 * S, (rz + (k % 2) * 0.022) * S);
      stalk.rotation.z = (k - 1.5) * 0.1;
      group.add(stalk);
    }
  }

  // --- Silver-Birch & Northern Pine Canopy Grounded Solidly on Ravine Crag Crowns & Dry Slopes ---
  // Note: Crag centers are (-0.82,-0.52 h=0.28), (-0.88,0.08 h=0.24), (0.82,-0.56 h=0.27), (0.92,-0.04 h=0.22)
  for (const [bx, bz, sc, cragBoost, leafMat] of [
    [-0.84, -0.54, 1.06, 0.22, acc.birchLeaf],
    [-0.86, 0.08, 0.98, 0.18, mats.autumnGold],
    [0.82, -0.56, 1.06, 0.21, acc.birchLeaf],
    [0.92, -0.04, 0.98, 0.16, mats.autumnGold],
    [-0.64, -1.04, 0.96, -0.015, acc.birchLeaf],
    [-0.56, 0.56, 0.88, -0.015, acc.birchLeaf],
    [0.54, -0.88, 0.9, -0.015, acc.birchLeaf],
  ] as const) {
    addBroadleafTree(
      group,
      tracker,
      bx * S,
      yAt(bx * S, bz * S) + cragBoost * S,
      bz * S,
      sc * S,
      leafMat,
      mats.birchWeirwood
    );
  }

  // All perimeter pines rooted cleanly into dry ground (`-0.015 * S` — zero floating trunks!)
  const ridgePines = [
    [-1.16, -0.18, 1.16],
    [-0.92, -0.96, 1.2],
    [0.44, -1.14, 1.14],
    [1.14, -0.46, 1.18],
    [1.14, 0.24, 1.02],
    [-1.02, 0.48, 1.02],
  ] as const;
  ridgePines.forEach(([px, pz, sc], idx) => {
    addPineTree(
      group,
      tracker,
      px * S,
      yAt(px * S, pz * S) - 0.015 * S,
      pz * S,
      sc * S,
      { foliageMat: idx % 2 === 0 ? mats.pineDark : mats.pineEmerald }
    );
  });

  // --- Concealed Billowing Stark Direwolf Ambush Banners Planted Solidly Into the Ravine Banks ---
  const ambushBanners: THREE.Mesh[] = [];
  const lanceGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.008 * S, 0.01 * S, 0.42 * S, 5)
  );

  for (const [lx, lz, rotY] of [
    [-0.62, -0.44, 0.55],
    [-0.66, 0.06, 0.35],
    [0.62, -0.46, 2.6],
    [0.68, -0.04, 2.8],
  ] as const) {
    const post = new THREE.Group();
    post.position.set(lx * S, yAt(lx * S, lz * S) - 0.015 * S, lz * S);
    post.rotation.y = rotY;
    group.add(post);

    const lance = shadowMesh(lanceGeo, mats.darkTimber);
    lance.position.y = 0.21 * S;
    post.add(lance);

    const banner = createBillowingBanner(0.17 * S, 0.075 * S, acc.starkWhiteCloth, tracker);
    banner.position.set(0, 0.36 * S, 0);
    post.add(banner);
    ambushBanners.push(banner);
  }

  // Dry-bank mossy granite boulders firmly embedded into terrain well clear of the river channel
  addBoulderCluster(group, tracker, -0.64 * S, yAt(-0.64 * S, -0.84 * S) - 0.02 * S, -0.84 * S, mats.northernGranite, [0.12 * S, 0.08 * S]);
  addBoulderCluster(group, tracker, 0.48 * S, yAt(0.48 * S, -0.78 * S) - 0.02 * S, -0.78 * S, mats.northernGranite, [0.11 * S, 0.075 * S]);
  addMidRingProps(group, 'whispering_wood', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      ambushBanners.forEach((b, i) => {
        b.rotation.y = Math.sin(elapsedSec * 3.4 + i * 1.1) * 0.22;
      });
    },
  };
}

// ============================================================================
// 3. FOREST (+3): `isle_of_faces` — Sacred Weirwood Grove of the Isle of Faces
// ============================================================================

function buildIsleOfFaces(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_isle_of_faces';

  const centerZ = -0.34 * S;
  let lakeBaseY = -Infinity;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const rad of [0.56, 0.94, 1.32]) {
      const sx = Math.cos(a) * rad * 1.06 * S;
      const sz = centerZ + Math.sin(a) * rad * 0.72 * S;
      lakeBaseY = Math.max(lakeBaseY, yAt(sx, sz));
    }
  }

  // --- Live GPU-Animated Flowing Gods Eye Lake Waters Encircling the Sacred Island ---
  const godsEyeMat = createFlowingWaterMaterial('pool', {
    deep: 0x2a7d98,
    shallow: 0x63b9ce,
    foam: 0xf4faf7,
    opacity: 0.95,
  });
  const lakeWater = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.56 * S, 1.32 * S, 36)),
      godsEyeMat
    )
  );
  lakeWater.rotation.x = -Math.PI / 2;
  lakeWater.scale.set(1.06, 0.72, 1);
  lakeWater.position.set(0, lakeBaseY + 0.02 * S, -0.34 * S);
  group.add(lakeWater);

  // Painted cream-white watercolor shoreline foam halo lapping cleanly around the sacred island
  const isleFoamRing = shadowMesh(
    tracker.trackGeo(new THREE.RingGeometry(0.75 * S, 0.83 * S, 32)),
    acc.surfFoamMat,
    false,
    true
  );
  isleFoamRing.rotation.x = -Math.PI / 2;
  isleFoamRing.position.set(0, lakeBaseY + 0.026 * S, centerZ);
  group.add(isleFoamRing);

  // Sculpted Sacred Mossy Rock Island Rising Organically from the Gods Eye (wide crown supporting all 5 Weirwoods!)
  const islandShore = createSculptedCrag(
    0.72 * S,
    0.84 * S,
    0.18 * S,
    20,
    3,
    0.024 * S,
    'isle_shore',
    acc.isleMossCrown,
    tracker
  );
  islandShore.position.set(0, lakeBaseY + 0.07 * S, centerZ);
  group.add(islandShore);

  const isleTopY = lakeBaseY + 0.155 * S;

  // --- Sacred Ring of 5 Distinct, Airy Carved Bone-White Weirwoods Seated 100% Inside Island Crown ---
  const weirwoodArc = [
    { angle: -2.52, r: 0.46, sc: 0.92 },
    { angle: -1.88, r: 0.48, sc: 1.02 },
    { angle: -1.24, r: 0.48, sc: 1.06 },
    { angle: -0.58, r: 0.46, sc: 0.96 },
    { angle: 2.75, r: 0.45, sc: 0.88 },
  ] as const;

  weirwoodArc.forEach((w, idx) => {
    const wx = Math.cos(w.angle) * w.r * S;
    const wz = centerZ + Math.sin(w.angle) * w.r * S;
    const faceTowardCenter = Math.atan2(-wx, centerZ - wz);
    addCarvedWeirwoodMiniature(
      group,
      tracker,
      wx,
      isleTopY - 0.01 * S,
      wz,
      w.sc * S,
      faceTowardCenter,
      acc.weirwoodSap,
      `isle_w_${idx}`
    );
  });

  // --- Ancient Children of the Forest Pact Standing Stones & Runic Altar ---
  addGroundedShadow(group, tracker, 0, isleTopY, centerZ - 0.02 * S, 0.24 * S);
  const pactRuneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x059669,
      emissiveIntensity: 0.72,
      roughness: 0.26,
    })
  );
  const altarTable = shadowMesh(
    tracker.trackGeo(
      displaceGeometry(
        new THREE.CylinderGeometry(0.13 * S, 0.16 * S, 0.075 * S, 10, 2),
        0.008 * S,
        9.0,
        'pact_altar',
        { pinBottom: true, faceted: true }
      )
    ),
    mats.northernGranite
  );
  altarTable.position.set(0, isleTopY + 0.036 * S, centerZ - 0.02 * S);
  group.add(altarTable);

  const pactRuneDisc = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.044 * S, 0.088 * S, 16)),
      pactRuneMat
    )
  );
  pactRuneDisc.rotation.x = -Math.PI / 2;
  pactRuneDisc.position.set(0, isleTopY + 0.076 * S, centerZ - 0.02 * S);
  group.add(pactRuneDisc);

  for (let m = 0; m < 4; m++) {
    const a = (m / 4) * Math.PI * 2 + 0.78;
    const stone = createSculptedCrag(
      0.018 * S,
      0.046 * S,
      0.21 * S,
      6,
      3,
      0.01 * S,
      `pact_m_${m}`,
      mats.northernGranite,
      tracker
    );
    stone.position.set(
      Math.cos(a) * 0.24 * S,
      isleTopY + 0.1 * S,
      centerZ - 0.02 * S + Math.sin(a) * 0.24 * S
    );
    stone.rotation.y = -a;
    stone.rotation.z = 0.06;
    group.add(stone);
  }

  // Moored Curved Green Men Wooden Skiff bobbing gently on the eastern lake
  const skiff = createOrganicBoat(0.26 * S, 0.095 * S, tracker, S);
  skiff.position.set(0.96 * S, lakeBaseY + 0.028 * S, -0.02 * S);
  skiff.rotation.y = 0.55;
  group.add(skiff);

  // Mossy Outer Shoreline Islets Emerging Cleanly Above Lake Surface, Grounded Reeds & Floating Lilies
  for (const [ix, iz, ir, ih, treeKind] of [
    [-1.24, -0.44, 0.24, 0.22, 'pine'],
    [1.22, -0.48, 0.23, 0.22, 'pine'],
    [-0.96, -1.02, 0.22, 0.21, 'pine'],
    [0.96, -1.02, 0.22, 0.21, 'pine'],
    [-1.08, 0.46, 0.22, 0.21, 'oak'],
    [1.04, 0.48, 0.21, 0.21, 'pine'],
    [-0.78, 0.78, 0.19, 0.17, 'shrub'],
    [0.78, 0.78, 0.19, 0.17, 'shrub'],
  ] as const) {
    const iy = yAt(ix * S, iz * S) - 0.02 * S;
    addFacetedCrag(group, ix * S, iy, iz * S, ir * S, ih * S, acc.isleMossCrown, tracker, `iof_is_${ix}_${iz}`, 0.14);
    const crownY = Math.max(iy + ih * 0.86 * S, lakeBaseY + 0.04 * S);
    if (treeKind === 'pine') {
      addPineTree(group, tracker, ix * S, crownY - 0.025 * S, iz * S, 0.84 * S);
    } else if (treeKind === 'oak') {
      addBroadleafTree(group, tracker, ix * S, crownY - 0.025 * S, iz * S, 0.82 * S, mats.cedarLush);
    } else {
      addOrganicShrub(group, tracker, ix * S, crownY - 0.02 * S, iz * S, 0.88 * S, acc.mossFoliage);
    }
  }

  // Upright Shoreline Reed Clumps Rooted Deep Into the Submerged Lakebed (zero floating reed bottoms!)
  const reedStalkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.009 * S, 0.25 * S, 5));
  for (const [rx, rz] of [
    [-0.92, -0.84], [0.92, -0.86], [-1.14, 0.06], [1.14, 0.14], [-0.82, 0.34], [0.76, 0.36],
  ] as const) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const stalk = shadowMesh(reedStalkGeo, acc.reedGreen, false, true);
      stalk.position.set(
        (rx + Math.cos(a) * 0.055) * S,
        lakeBaseY + 0.03 * S,
        (rz + Math.sin(a) * 0.055) * S
      );
      stalk.rotation.z = (k - 2) * 0.08;
      group.add(stalk);
    }
  }
  const padGeo = tracker.trackGeo(new THREE.CircleGeometry(0.036 * S, 12));
  const bloomGeo = tracker.trackGeo(new THREE.SphereGeometry(0.015 * S, 8, 6));
  for (const [lx, lz] of [[-0.88, -0.14], [-0.76, 0.18], [0.72, -0.78], [0.56, 0.24]] as const) {
    for (let p = 0; p < 3; p++) {
      const px = (lx + (p - 1) * 0.058) * S;
      const pz = (lz + ((p % 2) - 0.5) * 0.05) * S;
      const pad = new THREE.Mesh(padGeo, acc.isleMossCrown);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(px, lakeBaseY + 0.025 * S, pz);
      group.add(pad);
      if (p === 1) {
        const bloom = new THREE.Mesh(bloomGeo, acc.wildflowerCream);
        bloom.position.set(px, lakeBaseY + 0.036 * S, pz);
        group.add(bloom);
      }
    }
  }

  addMidRingProps(group, 'isle_of_faces', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      pactRuneMat.emissiveIntensity = 0.56 + 0.34 * Math.sin(elapsedSec * 2.1);
      skiff.rotation.z = Math.sin(elapsedSec * 1.9) * 0.05;
    },
  };
}

// ============================================================================
// 4. PASTURE (+3): `bear_island_moors` — Bear Island Moors & Mormont Longhall
// ============================================================================

function buildBearIslandMoors(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_bear_island_moors';

  // Seat Mormont Longhall directly onto the sculpted rolling northern moor terrain (ZERO pancake knoll!)
  const hallX = -0.14 * S;
  const hallZ = -0.56 * S;
  const hallY = yAt(hallX, hallZ) - 0.01 * S;
  addGroundedShadow(group, tracker, hallX, hallY + 0.01 * S, hallZ, 0.56 * S);

  const hall = createGabledHall(
    0.76 * S,
    0.44 * S,
    0.27 * S,
    0.26 * S,
    mats.northernGranite,
    mats.darkTimber,
    mats.woodShingle,
    tracker,
    S,
    { chimney: true, warmWindows: 3, archedDoor: true }
  );
  hall.position.set(hallX, hallY, hallZ);
  hall.rotation.y = 0.12;
  group.add(hall);
  const hallSmoke = addChimneySmokePuffs(
    group,
    tracker,
    hallX + 0.24 * S,
    hallY + 0.62 * S,
    hallZ - 0.06 * S,
    S,
    1.05
  );

  const logRibGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.022 * S, 0.022 * S, 0.79 * S, 7)
  );
  for (let row = 0; row < 4; row++) {
    for (const side of [-1, 1] as const) {
      const logRib = shadowMesh(logRibGeo, mats.oakTimber, false, true);
      logRib.rotation.z = Math.PI / 2;
      logRib.position.set(0, (0.078 + row * 0.056) * S, side * 0.226 * S);
      hall.add(logRib);
    }
  }

  // --- Rough Dry-Stone Courtyard Wall, Carved Stone Bear-Archway & Fenced Sheep Pen (Concept Plate 2 #5!) ---
  const gateX = -0.12 * S;
  const gateZ = -0.08 * S;
  const gateBaseY = yAt(gateX, gateZ);

  addDryStoneWall(
    group,
    tracker,
    [[-0.74 * S, -0.34 * S], [-0.46 * S, -0.18 * S], [-0.26 * S, -0.08 * S]],
    yAt,
    0.095 * S,
    0.055 * S,
    mats.northernGranite,
    S
  );
  addDryStoneWall(
    group,
    tracker,
    [[0.02 * S, -0.08 * S], [0.24 * S, -0.16 * S], [0.46 * S, -0.32 * S]],
    yAt,
    0.095 * S,
    0.055 * S,
    mats.northernGranite,
    S
  );

  // Wooden post-and-rail sheep pen cleanly enclosing the eastern pasture flock
  addRailFence(
    group,
    tracker,
    [[0.46 * S, -0.08 * S], [0.96 * S, -0.06 * S], [0.94 * S, 0.56 * S], [0.48 * S, 0.56 * S]],
    yAt,
    S
  );

  // Winding stone footpath from the Bear Archway toward the southern moor
  addCobblePath(
    group,
    tracker,
    [[gateX, gateZ - 0.14 * S], [gateX, gateZ + 0.16 * S], [-0.04 * S, 0.36 * S]],
    yAt,
    0.13 * S,
    acc.cobblePathMat,
    S
  );

  // Courtyard Watchfire Hearth & Stacked Firewood Pile
  const fireX = 0.3 * S;
  const fireZ = -0.12 * S;
  const fireY = yAt(fireX, fireZ);
  const fireRing = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.065 * S, 0.02 * S, 6, 10)),
    mats.northernGranite
  );
  fireRing.rotation.x = Math.PI / 2;
  fireRing.position.set(fireX, fireY + 0.018 * S, fireZ);
  group.add(fireRing);
  const watchFlame = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.034 * S, 0.092 * S, 6)),
      mats.magmaGlow
    )
  );
  watchFlame.position.set(fireX, fireY + 0.058 * S, fireZ);
  group.add(watchFlame);

  const woodGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.015 * S, 0.16 * S, 6));
  for (let wy = 0; wy < 3; wy++) {
    for (let wx = 0; wx < 3 - wy; wx++) {
      const log = shadowMesh(woodGeo, mats.oakTimber, false, true);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = 0.25;
      log.position.set(
        (-0.56 + (wx + wy * 0.5) * 0.028) * S,
        yAt(-0.56 * S, -0.02 * S) + (0.016 + wy * 0.024) * S,
        -0.02 * S
      );
      group.add(log);
    }
  }

  // Carved Granite Stone Bear-Archway Piers & Vaulted Stone Lintel Framing the Mormont Crest
  const gatePostGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.062 * S, 0.25 * S, 0.064 * S)
  );
  for (const side of [-1, 1] as const) {
    const gx = gateX + side * 0.12 * S;
    const gPost = shadowMesh(gatePostGeo, mats.northernGranite);
    gPost.position.set(gx, yAt(gx, gateZ) + 0.115 * S, gateZ);
    group.add(gPost);
  }

  const lintelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12 * S, 0, 0),
    new THREE.Vector3(0, 0.055 * S, 0),
    new THREE.Vector3(0.12 * S, 0, 0),
  ]);
  const gateArch = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(lintelCurve, 12, 0.032 * S, 8, false)),
    mats.northernGranite
  );
  gateArch.position.set(gateX, gateBaseY + 0.215 * S, gateZ);
  group.add(gateArch);

  const bearShield = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.062 * S, 0.062 * S, 0.022 * S, 20)
    ),
    acc.mormontGreenCloth
  );
  bearShield.rotation.x = Math.PI / 2;
  bearShield.position.set(gateX, gateBaseY + 0.24 * S, gateZ + 0.022 * S);
  group.add(bearShield);

  const shieldRim = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.062 * S, 0.007 * S, 7, 22)),
    mats.agedBronze,
    false,
    true
  );
  shieldRim.position.set(gateX, gateBaseY + 0.24 * S, gateZ + 0.032 * S);
  group.add(shieldRim);

  // Carved heraldic rearing Mormont Bear crest silhouette (ZERO amorphous rock blobs!)
  const bearShape = new THREE.Shape();
  bearShape.moveTo(-0.016 * S, -0.042 * S);
  bearShape.lineTo(-0.026 * S, -0.022 * S);
  bearShape.quadraticCurveTo(-0.028 * S, 0.002 * S, -0.018 * S, 0.016 * S);
  bearShape.lineTo(-0.034 * S, 0.024 * S);
  bearShape.lineTo(-0.016 * S, 0.032 * S);
  bearShape.lineTo(-0.012 * S, 0.044 * S);
  bearShape.quadraticCurveTo(0, 0.049 * S, 0.012 * S, 0.042 * S);
  bearShape.lineTo(0.024 * S, 0.036 * S);
  bearShape.lineTo(0.016 * S, 0.022 * S);
  bearShape.lineTo(0.03 * S, 0.014 * S);
  bearShape.lineTo(0.022 * S, -0.016 * S);
  bearShape.lineTo(0.026 * S, -0.042 * S);
  bearShape.lineTo(0.006 * S, -0.042 * S);
  bearShape.lineTo(0, -0.022 * S);
  bearShape.lineTo(-0.006 * S, -0.042 * S);
  bearShape.closePath();
  const bearSilhouette = shadowMesh(
    tracker.trackGeo(
      new THREE.ExtrudeGeometry(bearShape, {
        depth: 0.012 * S,
        bevelEnabled: true,
        bevelSize: 0.0025 * S,
        bevelThickness: 0.0025 * S,
        bevelSegments: 1,
      })
    ),
    acc.horseManeDark
  );
  bearSilhouette.position.set(gateX, gateBaseY + 0.238 * S, gateZ + 0.03 * S);
  group.add(bearSilhouette);

  const banners: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const pole = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.008 * S, 0.01 * S, 0.32 * S, 5)
      ),
      mats.darkTimber
    );
    pole.position.set(gateX + side * 0.115 * S, gateBaseY + 0.16 * S, gateZ);
    group.add(pole);

    const flag = createBillowingBanner(0.15 * S, 0.072 * S, acc.mormontGreenCloth, tracker);
    flag.position.set(gateX + side * 0.115 * S, gateBaseY + 0.275 * S, gateZ);
    group.add(flag);
    banners.push(flag);
  }

  // Volumetric Purple Northern Heather & Wildflower Carpets + Weathered Standing Runestones (Plate 2 #5!)
  for (const [rx, rz, rh] of [[-0.84, -0.58, 0.28], [0.58, -0.68, 0.26]] as const) {
    const rune = createSculptedCrag(
      0.022 * S,
      0.056 * S,
      rh * S,
      7,
      3,
      0.012 * S,
      `bi_rune_${rx}`,
      mats.northernGranite,
      tracker
    );
    rune.position.set(rx * S, yAt(rx * S, rz * S) + rh * 0.46 * S, rz * S);
    rune.rotation.z = rx < 0 ? 0.06 : -0.05;
    group.add(rune);
  }
  for (const [hx, hz, sc] of [
    [-0.84, -0.14, 1.18],
    [0.62, -0.66, 1.14],
    [0.92, -0.04, 1.12],
    [-0.86, 0.34, 1.18],
    [-0.38, 0.38, 1.16],
    [0.88, 0.58, 1.12],
    [-0.74, -0.82, 1.12],
    [0.24, 0.42, 1.16],
    [-0.18, 0.54, 1.12],
    [0.34, -0.46, 1.12],
  ] as const) {
    addOrganicShrub(group, tracker, hx * S, yAt(hx * S, hz * S), hz * S, sc * S, acc.heatherPlum, acc.wildflowerCream);
  }

  // 14 Lush Multi-Tier Northern Spruce & Pine Trees Framing the Entire Bear Island Circle
  for (const [px, pz, sc] of [
    [-1.08, -0.58, 1.14],
    [-1.22, -0.12, 1.06],
    [-1.12, 0.38, 1.02],
    [-0.88, 0.78, 0.94],
    [-0.64, 0.88, 0.88],
    [-0.74, -1.04, 1.12],
    [-0.14, -1.2, 1.08],
    [0.44, -1.12, 1.06],
    [0.86, -0.86, 1.12],
    [1.16, -0.44, 1.06],
    [1.24, 0.04, 1.0],
    [1.1, 0.5, 0.96],
    [0.78, 0.86, 0.92],
    [0.62, 0.88, 0.86],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S);
  }

  addBoulderCluster(group, tracker, -0.96 * S, yAt(-0.96 * S, 0.08 * S) - 0.012 * S, 0.08 * S, mats.northernGranite, [0.14 * S, 0.095 * S, 0.07 * S]);
  addBoulderCluster(group, tracker, 0.98 * S, yAt(0.98 * S, -0.28 * S) - 0.012 * S, -0.28 * S, mats.northernGranite, [0.13 * S, 0.088 * S, 0.062 * S]);
  addBoulderCluster(group, tracker, -0.46 * S, yAt(-0.46 * S, 0.58 * S) - 0.012 * S, 0.58 * S, mats.darkSlate, [0.11 * S, 0.075 * S]);

  const sheepList: THREE.Group[] = [];
  for (const [sx, sz, rot, sc] of [
    [0.58, -0.22, 0.6, 1.06],
    [0.86, 0.16, -1.1, 1.02],
    [0.7, 0.48, 2.1, 1.0],
    [-0.64, 0.18, 0.3, 1.04],
    [-0.78, 0.52, -0.4, 0.96],
    [0.24, 0.14, 1.5, 1.02],
    [-0.18, 0.24, -0.8, 0.98],
    [0.62, 0.24, 2.5, 0.96],
    [0.74, -0.48, -2.1, 1.0],
    [-0.86, -0.34, 1.2, 0.96],
  ] as const) {
    const sh = addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, sc * S);
    if (sheepList.length === 0) markAnimated(sh);
    sheepList.push(sh);
  }

  addMidRingProps(group, 'bear_island_moors', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      banners.forEach((b, i) => {
        b.rotation.y = Math.sin(elapsedSec * 3.1 + i) * 0.24;
      });
      if (sheepList[0]) {
        sheepList[0].rotation.z = Math.sin(elapsedSec * 1.8) * 0.05;
      }
      const fp = 0.85 + 0.24 * Math.sin(elapsedSec * 7.5);
      watchFlame.scale.set(1, fp, 1);
      hallSmoke.position.y = hallY + 0.62 * S + Math.sin(elapsedSec * 1.3) * 0.016 * S;
    },
  };
}

// ============================================================================
// 5. PASTURE (+3): `horn_hill_downs` — Horn Hill Downs & Tarly Huntsman Manor
// ============================================================================

function buildHornHillDowns(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_horn_hill_downs';

  // Seat sculpted stepped stone manor terrace solidly on the Reach hillside
  const baseY = yAt(-0.34 * S, -0.52 * S) - 0.015 * S;
  const upperTerrace = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.58 * S, 0.66 * S, 0.17 * S, 24)
    ),
    mats.creamLimestone
  );
  upperTerrace.position.set(-0.34 * S, baseY + 0.085 * S, -0.54 * S);
  group.add(upperTerrace);

  const manorY = baseY + 0.17 * S;
  addGroundedShadow(group, tracker, -0.34 * S, manorY, -0.58 * S, 0.46 * S);

  // --- Classical Horn Hill Gabled Limestone Manor + Cleanly Separated Falconry Tower (ZERO eave clip!) ---
  const manor = createGabledHall(
    0.42 * S,
    0.26 * S,
    0.24 * S,
    0.15 * S,
    mats.goldenLimestone,
    mats.creamLimestone,
    mats.terracottaTile,
    tracker,
    S,
    { chimney: true, warmWindows: 3, archedDoor: false }
  );
  manor.position.set(-0.19 * S, manorY, -0.58 * S);
  group.add(manor);
  const manorSmoke = addChimneySmokePuffs(
    group,
    tracker,
    -0.05 * S,
    manorY + 0.45 * S,
    -0.62 * S,
    S,
    0.95
  );

  // Carved stone entrance stairs descending south from the curved terrace onto a cobbled garden walk
  for (let st = 0; st < 3; st++) {
    const stH = (0.145 - st * 0.042) * S;
    const step = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry((0.18 + st * 0.03) * S, stH, 0.055 * S)),
      mats.creamLimestone,
      false,
      true
    );
    step.position.set(-0.22 * S, baseY + stH * 0.5, (0.04 + st * 0.05) * S);
    group.add(step);
  }
  addCobblePath(
    group,
    tracker,
    [[-0.2 * S, 0.22 * S], [-0.04 * S, 0.36 * S], [0.22 * S, 0.42 * S]],
    yAt,
    0.13 * S,
    acc.cobblePathMat,
    S
  );

  // Silky Round Reach Falconry Tower positioned cleanly clear of the west manor gable eaves
  const falconTowerGroup = new THREE.Group();
  falconTowerGroup.position.set(-0.62 * S, manorY, -0.58 * S);
  group.add(falconTowerGroup);

  const falconTower = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.115 * S, 0.135 * S, 0.52 * S, 18)
    ),
    mats.goldenLimestone
  );
  falconTower.position.y = 0.26 * S;
  falconTowerGroup.add(falconTower);
  addArchedWindow(falconTowerGroup, tracker, 0, 0.36 * S, 0.122 * S, 0, 0.032 * S, 0.068 * S, mats.creamLimestone, mats.warmLantern);

  const falcCrown = new THREE.Group();
  falcCrown.position.y = 0.5 * S;
  falconTowerGroup.add(falcCrown);
  addTowerCrenellations(falcCrown, tracker, 0.118 * S, 0, 10, mats.creamLimestone, S * 0.6);

  const spire = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.142 * S, 0.22 * S, 18)),
    mats.terracottaTile
  );
  spire.position.y = 0.63 * S;
  falconTowerGroup.add(spire);

  // Carved Carrara Marble Manor Balustrade seated solidly atop `upperTerrace`
  const balusterGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.014 * S, 0.016 * S, 0.065 * S, 6)
  );
  for (let b = -5; b <= 5; b++) {
    const a = b * 0.19 + Math.PI * 0.5;
    const bx = -0.34 * S + Math.cos(a) * 0.5 * S;
    const bz = -0.54 * S + Math.sin(a) * 0.5 * S;
    const post = shadowMesh(balusterGeo, mats.carraraMarble, false, true);
    post.position.set(bx, manorY + 0.032 * S, bz);
    group.add(post);
  }
  const railArc = shadowMesh(
    tracker.trackGeo(
      new THREE.TorusGeometry(0.5 * S, 0.016 * S, 6, 18, Math.PI * 0.68)
    ),
    mats.carraraMarble
  );
  railArc.rotation.x = Math.PI / 2;
  railArc.rotation.z = 0.5;
  railArc.position.set(-0.34 * S, manorY + 0.066 * S, -0.54 * S);
  group.add(railArc);

  // --- House Tarly Huntsman Pavilion ---
  const pavY = yAt(0.64 * S, -0.36 * S) - 0.01 * S;
  addGroundedShadow(group, tracker, 0.64 * S, pavY + 0.01 * S, -0.36 * S, 0.28 * S);
  const pavilion = new THREE.Group();
  pavilion.position.set(0.64 * S, pavY, -0.36 * S);
  group.add(pavilion);

  const tentWall = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.21 * S, 0.22 * S, 0.16 * S, 20)
    ),
    acc.tarlyGreenCloth
  );
  tentWall.position.y = 0.08 * S;
  pavilion.add(tentWall);

  const tentTrim = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.224 * S, 0.224 * S, 0.03 * S, 20)
    ),
    mats.crimsonCloth
  );
  tentTrim.position.y = 0.15 * S;
  pavilion.add(tentTrim);

  const tentCone = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.24 * S, 0.22 * S, 20)),
    acc.tarlyGreenCloth
  );
  tentCone.position.y = 0.27 * S;
  pavilion.add(tentCone);

  // Gilded radial tournament pavilion stripe ribs (Concept Plate 2 #6 green-and-gold striped tent!)
  const stripeRibGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.008 * S, 0.012 * S, 0.31 * S, 6)
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = shadowMesh(stripeRibGeo, mats.goldCloth, false, true);
    rib.position.set(Math.cos(a) * 0.118 * S, 0.27 * S, Math.sin(a) * 0.118 * S);
    rib.rotation.y = -a;
    rib.rotation.z = 0.82;
    pavilion.add(rib);
  }

  const hornFinial = shadowMesh(
    tracker.trackGeo(
      new THREE.TorusGeometry(0.036 * S, 0.01 * S, 6, 12, Math.PI * 1.25)
    ),
    mats.goldLeaf
  );
  hornFinial.position.y = 0.41 * S;
  pavilion.add(hornFinial);

  const tarlyPennant = createBillowingBanner(0.14 * S, 0.058 * S, acc.tarlyGreenCloth, tracker);
  tarlyPennant.position.set(0, 0.46 * S, 0);
  pavilion.add(tarlyPennant);

  // --- Sculpted Soaring Reach Hunting Falcon Circling Above Horn Hill ---
  const falconOrbit = markAnimated(new THREE.Group());
  falconOrbit.position.set(-0.22 * S, manorY + 0.78 * S, -0.44 * S);
  group.add(falconOrbit);

  const falconBody = new THREE.Group();
  falconBody.position.set(0.36 * S, 0, 0);
  // Bank smoothly inward along the counterclockwise orbital tangent (-Z forward)
  falconBody.rotation.z = 0.26;
  falconOrbit.add(falconBody);

  const falconProfile = [
    new THREE.Vector2(0.001 * S, -0.056 * S),
    new THREE.Vector2(0.011 * S, -0.036 * S),
    new THREE.Vector2(0.02 * S, -0.008 * S),
    new THREE.Vector2(0.019 * S, 0.02 * S),
    new THREE.Vector2(0.014 * S, 0.038 * S), // raptor head
    new THREE.Vector2(0.006 * S, 0.048 * S), // hooked beak base
    new THREE.Vector2(0.001 * S, 0.056 * S),
  ];
  const birdTorso = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(falconProfile, 12)),
    acc.falconPlumage
  );
  birdTorso.rotation.x = -Math.PI / 2; // beak points forward along -Z
  falconBody.add(birdTorso);

  // Swept-back aerodynamic Peregrine raptor wings with soaring dihedral (positive scale on both sides!)
  for (const side of [-1, 1] as const) {
    const wingShape = new THREE.Shape();
    if (side === 1) {
      wingShape.moveTo(0, -0.014 * S);
      wingShape.quadraticCurveTo(0.048 * S, -0.026 * S, 0.118 * S, 0.022 * S);
      wingShape.lineTo(0.106 * S, 0.036 * S);
      wingShape.quadraticCurveTo(0.054 * S, 0.022 * S, 0, 0.02 * S);
    } else {
      wingShape.moveTo(0, 0.02 * S);
      wingShape.quadraticCurveTo(-0.054 * S, 0.022 * S, -0.106 * S, 0.036 * S);
      wingShape.lineTo(-0.118 * S, 0.022 * S);
      wingShape.quadraticCurveTo(-0.048 * S, -0.026 * S, 0, -0.014 * S);
    }
    wingShape.closePath();
    const wGeo = tracker.trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.005 * S,
        bevelEnabled: true,
        bevelSize: 0.0018 * S,
        bevelThickness: 0.0018 * S,
        bevelSegments: 1,
      })
    );
    wGeo.rotateX(Math.PI / 2);
    const w = shadowMesh(wGeo, mats.oakTimber);
    w.rotation.z = side * 0.14;
    w.position.set(0, 0.005 * S, 0);
    falconBody.add(w);
  }

  // Fanned notched raptor tail trailing cleanly behind (+Z)
  const tailFanShape = new THREE.Shape();
  tailFanShape.moveTo(-0.008 * S, 0);
  tailFanShape.lineTo(0.008 * S, 0);
  tailFanShape.lineTo(0.024 * S, 0.042 * S);
  tailFanShape.lineTo(0, 0.036 * S);
  tailFanShape.lineTo(-0.024 * S, 0.042 * S);
  tailFanShape.closePath();
  const tailFanGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(tailFanShape, {
      depth: 0.004 * S,
      bevelEnabled: false,
    })
  );
  tailFanGeo.rotateX(Math.PI / 2);
  const tailFan = shadowMesh(tailFanGeo, acc.falconPlumage);
  tailFan.position.set(0, 0.003 * S, 0.046 * S);
  falconBody.add(tailFan);

  // Sculpted Noble Huntsman's Bay Steeds Grazing Beside House Tarly's Pavilion & Paddock (Plate 2 #6!)
  addSculptedDraftHorse(
    group,
    tracker,
    0.52 * S,
    yAt(0.52 * S, -0.74 * S),
    -0.74 * S,
    -2.35,
    1.04 * S,
    {
      coatMat: acc.horseChestnut,
      maneMat: acc.horseManeDark,
      pose: 'grazing',
    }
  );
  addSculptedDraftHorse(
    group,
    tracker,
    0.26 * S,
    yAt(0.26 * S, 0.58 * S),
    0.58 * S,
    0.65,
    0.98 * S,
    {
      coatMat: acc.oxHide,
      maneMat: acc.horseManeDark,
      pose: 'alert',
    }
  );

  // --- Lush Blooming Reach Apple/Fruit Orchard Groves, Stone Hunting Cottage & Dry-Stone Paddocks ---
  const orchardFruitGeo = tracker.trackGeo(new THREE.SphereGeometry(0.015 * S, 6, 5));
  for (const [ox, oz, sc, mat] of [
    [-1.12, -0.54, 1.0, mats.meadowEmerald],
    [-1.18, 0.22, 0.94, mats.autumnGold],
    [-0.94, 0.72, 0.9, mats.meadowEmerald],
    [1.14, -0.18, 0.96, mats.meadowEmerald],
    [1.06, 0.38, 0.92, mats.autumnGold],
    [0.82, 0.84, 0.88, mats.meadowEmerald],
  ] as const) {
    const tGroup = addBroadleafTree(group, tracker, ox * S, yAt(ox * S, oz * S) - 0.01 * S, oz * S, sc * S, mat);
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + ox;
      const fruit = new THREE.Mesh(orchardFruitGeo, f % 2 === 0 ? acc.citrusOrange : mats.crimsonCloth);
      fruit.position.set(Math.cos(a) * 0.11, 0.31 + (f % 2) * 0.06, Math.sin(a) * 0.11);
      tGroup.add(fruit);
    }
  }
  for (const [cx, cz, sc] of [
    [0.24, -0.98, 1.06],
    [1.02, -0.68, 1.02],
    [-0.68, -1.14, 0.98],
    [0.62, -1.08, 0.96],
    [-1.12, -0.92, 0.92],
  ] as const) {
    addCypressTree(group, tracker, cx * S, yAt(cx * S, cz * S) - 0.01 * S, cz * S, sc * S);
  }

  // Stone Hunting Cottage on the Southwest Downs
  const cotY = yAt(-0.9 * S, -0.06 * S) - 0.01 * S;
  addGroundedShadow(group, tracker, -0.9 * S, cotY + 0.01 * S, -0.06 * S, 0.26 * S);
  const cottage = createGabledHall(
    0.3 * S,
    0.2 * S,
    0.14 * S,
    0.12 * S,
    mats.creamLimestone,
    mats.goldenLimestone,
    mats.terracottaTile,
    tracker,
    S,
    { chimney: true, warmWindows: 1, archedDoor: true }
  );
  cottage.position.set(-0.9 * S, cotY, -0.06 * S);
  cottage.rotation.y = 0.55;
  group.add(cottage);

  // Dry-stone sheepfold paddock walls & split-rail pasture fences
  addDryStoneWall(
    group,
    tracker,
    [[-0.96 * S, 0.26 * S], [-0.62 * S, 0.2 * S], [-0.46 * S, 0.56 * S]],
    yAt,
    0.072 * S,
    0.044 * S,
    mats.creamLimestone,
    S
  );
  addRailFence(
    group,
    tracker,
    [[0.46 * S, 0.06 * S], [0.92 * S, 0.02 * S], [1.02 * S, 0.44 * S], [0.64 * S, 0.62 * S]],
    yAt,
    S
  );
  addHayBale(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.14 * S), 0.14 * S, 0.35, S);

  // Lush Wildflower Boxwood Hedges & Dense Sculpted Sheep Flock (12 Sheep!)
  for (const [hx, hz] of [
    [-0.24, 0.26],
    [0.24, -0.14],
    [0.98, -0.34],
    [-0.64, 0.84],
    [0.54, 0.84],
  ] as const) {
    addOrganicShrub(group, tracker, hx * S, yAt(hx * S, hz * S), hz * S, 0.88 * S, mats.hedgeBoxwood, mats.blossomGold);
  }

  for (const [sx, sz, rot] of [
    [-0.82, 0.36, 0.6],
    [-0.64, 0.54, -0.3],
    [-0.8, 0.6, 1.9],
    [0.54, 0.22, 2.2],
    [0.86, 0.2, -1.4],
    [0.74, 0.44, 1.1],
    [0.52, 0.46, -0.6],
    [0.14, 0.1, 0.2],
    [-0.14, 0.24, 2.4],
    [0.34, 0.28, -1.8],
    [0.94, -0.16, 0.8],
    [-0.46, 0.34, -2.2],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, 0.96 * S);
  }

  addMidRingProps(group, 'horn_hill_downs', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      falconOrbit.rotation.y = elapsedSec * 0.95;
      falconBody.position.y = Math.sin(elapsedSec * 2.2) * 0.035 * S;
      tarlyPennant.rotation.y = Math.sin(elapsedSec * 3.2) * 0.22;
      manorSmoke.position.y = manorY + 0.45 * S + Math.sin(elapsedSec * 1.4) * 0.016 * S;
    },
  };
}

// ============================================================================
// 6. PASTURE (+3): `lhazar_lamb_valleys` — Shepherd Valleys of Lhazar
// ============================================================================

function buildLhazarLambValleys(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_lhazar_lamb_valleys';

  // Sculpted Warm Ochre Foothill Crag Ridge along the northern horizon
  const rY = yAt(0.06 * S, -0.92 * S) - 0.02 * S;
  const ochreRidge = createSculptedCrag(
    0.36 * S,
    0.64 * S,
    0.26 * S,
    12,
    4,
    0.042 * S,
    'lhazar_ridge',
    mats.dornishAdobe,
    tracker
  );
  ochreRidge.scale.set(1.42, 1, 0.7);
  ochreRidge.position.set(0.06 * S, rY + 0.13 * S, -0.92 * S);
  group.add(ochreRidge);

  // --- Full Pastoral Lhazareen Village: 6 Mud-Brick & Whitewashed Shepherd Beehive Domes ---
  const domeConfigs = [
    {
      x: -0.52,
      z: -0.48,
      r: 0.24,
      h: 0.18,
      wallMat: mats.dornishAdobe,
      domeMat: mats.whiteChalk,
      copperFinial: true,
    },
    {
      x: -0.98,
      z: -0.14,
      r: 0.19,
      h: 0.15,
      wallMat: mats.whiteChalk,
      domeMat: mats.dornishAdobe,
      copperFinial: false,
    },
    {
      x: 0.62,
      z: -0.56,
      r: 0.21,
      h: 0.16,
      wallMat: mats.dornishAdobe,
      domeMat: mats.whiteChalk,
      copperFinial: false,
    },
    {
      x: 1.02,
      z: -0.22,
      r: 0.18,
      h: 0.14,
      wallMat: mats.whiteChalk,
      domeMat: mats.dornishAdobe,
      copperFinial: false,
    },
    {
      x: 0.88,
      z: 0.54,
      r: 0.17,
      h: 0.13,
      wallMat: mats.dornishAdobe,
      domeMat: mats.whiteChalk,
      copperFinial: false,
    },
    {
      x: -0.84,
      z: 0.64,
      r: 0.17,
      h: 0.13,
      wallMat: mats.whiteChalk,
      domeMat: mats.dornishAdobe,
      copperFinial: false,
    },
  ] as const;

  let shepherdFinial: THREE.Mesh | null = null;

  for (const dc of domeConfigs) {
    const hy = yAt(dc.x * S, dc.z * S) - 0.012 * S;
    addGroundedShadow(group, tracker, dc.x * S, hy + 0.012 * S, dc.z * S, dc.r * 1.42 * S);
    const house = new THREE.Group();
    house.position.set(dc.x * S, hy, dc.z * S);
    group.add(house);

    const base = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(dc.r * 0.92 * S, dc.r * 1.04 * S, dc.h * S, 20)
      ),
      dc.wallMat
    );
    base.position.y = dc.h * 0.5 * S;
    house.add(base);

    addArchedWindow(house, tracker, 0, dc.h * 0.36 * S, dc.r * 0.98 * S, 0, 0.068 * S, dc.h * 0.62 * S, mats.oakTimber, mats.darkTimber);

    const dome = shadowMesh(
      tracker.trackGeo(
        new THREE.SphereGeometry(
          dc.r * 0.92 * S,
          20,
          14,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.52
        )
      ),
      dc.domeMat
    );
    dome.scale.y = 1.05;
    dome.position.y = dc.h * S;
    house.add(dome);

    if (dc.copperFinial) {
      const spire = markAnimated(
        shadowMesh(
          tracker.trackGeo(new THREE.OctahedronGeometry(0.042 * S, 0)),
          mats.goldLeaf
        )
      );
      spire.position.y = (dc.h + dc.r * 1.0) * S;
      house.add(spire);
      shepherdFinial = spire;
    }
  }

  // --- Split-Rail Circular Wooden Corral & Flowing Stone Watering Basin ---
  const corralCenter = { x: 0.38 * S, z: 0.04 * S };
  const corralR = 0.46 * S;
  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.014 * S, 0.016 * S, 0.12 * S, 5)
  );

  const postCount = 10;
  for (let i = 0; i < postCount; i++) {
    const a0 = (i / postCount) * Math.PI * 2;
    const a1 = ((i + 1) / postCount) * Math.PI * 2;
    const px = corralCenter.x + Math.cos(a0) * corralR;
    const pz = corralCenter.z + Math.sin(a0) * corralR;
    const py = yAt(px, pz);

    const post = shadowMesh(postGeo, mats.oakTimber);
    post.position.set(px, py + 0.052 * S, pz);
    group.add(post);

    if (i === 5) continue;

    const nx = corralCenter.x + Math.cos(a1) * corralR;
    const nz = corralCenter.z + Math.sin(a1) * corralR;
    const ny = yAt(nx, nz);
    const segLen = Math.hypot(nx - px, nz - pz);
    const railGeo = tracker.trackGeo(
      new THREE.CylinderGeometry(0.008 * S, 0.008 * S, segLen, 5)
    );
    for (const ry of [0.04, 0.08]) {
      const rail = shadowMesh(railGeo, mats.oakTimber, false, true);
      rail.position.set(
        (px + nx) * 0.5,
        (py + ny) * 0.5 + ry * S,
        (pz + nz) * 0.5
      );
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = -Math.atan2(nz - pz, nx - px);
      group.add(rail);
    }
  }

  const trY = yAt(0.14 * S, -0.14 * S);
  addGroundedShadow(group, tracker, 0.14 * S, trY, -0.14 * S, 0.13 * S);
  const troughRing = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.095 * S, 0.024 * S, 7, 16)),
    mats.creamLimestone
  );
  troughRing.rotation.x = Math.PI / 2;
  troughRing.position.set(0.14 * S, trY + 0.032 * S, -0.14 * S);
  group.add(troughRing);

  const troughWater = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.CircleGeometry(0.085 * S, 16)),
      createFlowingWaterMaterial('pool')
    )
  );
  troughWater.rotation.x = -Math.PI / 2;
  troughWater.position.set(0.14 * S, trY + 0.038 * S, -0.14 * S);
  group.add(troughWater);

  // --- Dense Lhazareen Sheep & Lamb Flocks + Woven Awnings, Flowing Irrigation Canal & Olive/Fig Groves ---
  // All sheep strictly placed on dry grass clear of canal, domes, corral rails, trough, haybales & trees!
  const flockSpots = [
    [0.36, -0.06, 0.5, 1.0],
    [0.54, 0.1, -1.2, 0.96],
    [0.24, 0.16, 2.3, 0.94],
    [0.44, 0.24, 0.9, 0.76],
    [0.58, -0.04, -2.0, 0.92],
    [0.38, -0.22, 1.4, 0.9],
    [-0.18, -0.16, -0.4, 0.98],
    [-0.18, 0.06, 0.9, 0.94],
    [-0.92, 0.2, 1.1, 1.02],
    [-0.86, 0.38, 0.2, 0.92],
    [-0.36, 0.42, -1.8, 0.74],
    [0.56, 0.62, 2.7, 0.95],
    [0.4, 0.68, -0.7, 0.92],
    [0.16, -0.6, 1.6, 0.94],
  ] as const;

  const animatedLambs: { group: THREE.Group; baseY: number }[] = [];
  flockSpots.forEach(([sx, sz, rot, sc], idx) => {
    const sy = yAt(sx * S, sz * S);
    const sh = addSheepMiniature(group, tracker, sx * S, sy, sz * S, rot, sc * S);
    if (idx === 3 || idx === 10) {
      markAnimated(sh);
      animatedLambs.push({ group: sh, baseY: sy });
    }
  });

  // Flowing Cerulean-Aqua Irrigation Canal + Perpendicular Timber Footbridge & Reeds (Concept Plate 2 #7!)
  const canalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.14 * S, 0, -0.68 * S),
    new THREE.Vector3(-0.78 * S, 0, -0.28 * S),
    new THREE.Vector3(-0.48 * S, 0, 0.08 * S),
    new THREE.Vector3(-0.56 * S, 0, 0.52 * S),
    new THREE.Vector3(-0.68 * S, 0, 0.94 * S),
  ]);
  const canalY = yAt(-0.62 * S, 0.1 * S) + 0.014 * S;
  group.add(
    conformWaterRibbonToTerrain(
      createFlowingRiverRibbon(
        canalCurve,
        0.15 * S,
        22,
        canalY,
        createFlowingWaterMaterial('river', {
          deep: 0x2d809c,
          shallow: 0x66bace,
          foam: 0xf4faf7,
          opacity: 0.95,
        }),
        tracker,
        true
      ),
      yAt,
      0.015 * S
    )
  );

  // Perpendicular Wooden Plank Footbridge Spanning Cleanly Dry-to-Dry Over the Canal!
  const fbT = 0.52;
  const fbPt = canalCurve.getPoint(fbT);
  const fbTan = canalCurve.getTangent(fbT).normalize();
  const fbPerpX = fbTan.z;
  const fbPerpZ = -fbTan.x;
  const fbRotY = Math.atan2(-fbPerpZ, fbPerpX);
  const fbBaseY = Math.max(yAt(fbPt.x, fbPt.z), canalY) - 0.005 * S;
  addTimberFootbridge(group, tracker, fbPt.x, fbBaseY, fbPt.z, fbRotY, 0.34 * S, 0.12 * S, S);

  // Lush reed tufts hugging both canal banks & cobbled village footpath
  const acc = getExpansionAccentMaterials();
  const cReedGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.008 * S, 0.14 * S, 5));
  for (const [rx, rz] of [[-0.68, -0.36], [-0.36, -0.02], [-0.4, 0.36], [-0.72, 0.54]] as const) {
    const ry = yAt(rx * S, rz * S);
    for (let k = 0; k < 4; k++) {
      const st = shadowMesh(cReedGeo, acc.reedGreen, false, true);
      st.position.set((rx + (k - 1.5) * 0.02) * S, ry + 0.064 * S, (rz + (k % 2) * 0.02) * S);
      st.rotation.z = (k - 1.5) * 0.09;
      group.add(st);
    }
  }
  addCobblePath(
    group,
    tracker,
    [[-0.36 * S, -0.36 * S], [-0.28 * S, -0.04 * S], [fbPt.x + fbPerpX * 0.18 * S, fbPt.z + fbPerpZ * 0.18 * S]],
    yAt,
    0.11 * S,
    acc.cobblePathMat,
    S
  );

  // Woven Pastoral Sun Awnings Cleanly Beside Shepherd Huts (Zero Canopy-into-Dome Clipping!)
  for (const [ax, az, rotY, clothMat] of [
    [-0.14, -0.5, 0.25, mats.goldCloth],
    [0.98, -0.54, -0.4, mats.crimsonCloth],
  ] as const) {
    const ay = yAt(ax * S, az * S);
    const awning = new THREE.Group();
    awning.position.set(ax * S, ay, az * S);
    awning.rotation.y = rotY;
    group.add(awning);
    for (const px of [-0.09, 0.09]) {
      const p = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.01 * S, 0.14 * S, 5)),
        mats.oakTimber
      );
      p.position.set(px * S, 0.07 * S, 0);
      awning.add(p);
    }
    const canopy = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.22 * S, 0.014 * S, 0.14 * S)),
      clothMat
    );
    canopy.position.set(0, 0.145 * S, 0);
    canopy.rotation.x = 0.18;
    awning.add(canopy);
  }

  // Lush Olive/Fig Trees, Cypresses, Haystacks & Clay Water Jars
  for (const [tx, tz, sc] of [
    [-1.12, 0.28, 0.88],
    [-0.58, -0.96, 0.92],
    [1.06, -0.66, 0.88],
    [1.18, 0.24, 0.86],
    [0.64, 0.82, 0.82],
  ] as const) {
    addBroadleafTree(group, tracker, tx * S, yAt(tx * S, tz * S) - 0.01 * S, tz * S, sc * S, acc.oliveLeaf);
  }
  addCypressTree(group, tracker, -0.16 * S, yAt(-0.16 * S, -0.96 * S) + 0.02 * S, -0.96 * S, 0.98 * S);
  addCypressTree(group, tracker, 0.44 * S, yAt(0.44 * S, -1.04 * S) + 0.01 * S, -1.04 * S, 0.94 * S);
  addHayBale(group, tracker, -0.18 * S, yAt(-0.18 * S, 0.34 * S), 0.34 * S, 0.4, S);
  addHayBale(group, tracker, 0.96 * S, yAt(0.96 * S, 0.06 * S), 0.06 * S, -0.5, S);
  // Twin Golden Conical Lhazareen Haystacks on the Sunlit Foreground Meadow (Concept Plate 2 #7!)
  for (const [hx, hz, sc] of [[0.06, 0.62, 0.84], [-0.16, 0.68, 0.72]] as const) {
    const hy = yAt(hx * S, hz * S);
    const hBase = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.08 * sc * S, 0.095 * sc * S, 0.08 * sc * S, 14)),
      mats.thatchStraw
    );
    hBase.position.set(hx * S, hy + 0.038 * sc * S, hz * S);
    group.add(hBase);
    const hCap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.1 * sc * S, 0.115 * sc * S, 14)),
      mats.wheatGold
    );
    hCap.position.set(hx * S, hy + 0.132 * sc * S, hz * S);
    group.add(hCap);
  }
  addTerracottaAmphora(group, tracker, -0.44 * S, yAt(-0.44 * S, -0.24 * S), -0.24 * S, 0.78 * S, mats.terracottaBrick);
  addTerracottaAmphora(group, tracker, 0.72 * S, yAt(0.72 * S, -0.34 * S), -0.34 * S, 0.72 * S, mats.dornishAdobe);

  addMidRingProps(group, 'lhazar_lamb_valleys', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      if (shepherdFinial) {
        shepherdFinial.rotation.y = elapsedSec * 0.7;
      }
      animatedLambs.forEach((lamb, idx) => {
        lamb.group.position.y =
          lamb.baseY + Math.abs(Math.sin(elapsedSec * 3.4 + idx * 1.5)) * 0.022 * S;
      });
    },
  };
}

// ============================================================================
// 7. FIELDS (+3): `tumbleton_market` — Tumbleton Market Pavilions & Wheatfields
// ============================================================================

function buildTumbletonMarket(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_tumbleton_market';

  // --- Real GPU-Animated Flowing Mander River Bend! ---
  const riverY = yAt(0.96 * S, -0.06 * S) + 0.016 * S;
  const manderCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.84 * S, 0, -1.18 * S),
    new THREE.Vector3(1.04 * S, 0, -0.52 * S),
    new THREE.Vector3(1.1 * S, 0, 0.06 * S),
    new THREE.Vector3(0.98 * S, 0, 0.64 * S),
    new THREE.Vector3(0.74 * S, 0, 1.12 * S),
  ]);
  group.add(
    conformWaterRibbonToTerrain(
      createFlowingRiverRibbon(
        manderCurve,
        0.42 * S,
        26,
        riverY,
        createFlowingWaterMaterial('river', {
          deep: 0x2b7896,
          shallow: 0x62b4cc,
          foam: 0xf4faf7,
          opacity: 0.95,
        }),
        tracker,
        true
      ),
      yAt,
      0.016 * S
    )
  );
  addPaintedSurfFoam(
    group,
    tracker,
    [[0.72 * S, -0.72 * S], [0.88 * S, -0.18 * S], [0.8 * S, 0.42 * S]],
    riverY,
    S,
    yAt
  );

  // Grounded stone quay apron & timber river wharf with bollards + gently rocking grain barge
  const quayApron = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.095 * S, 0.4 * S)),
    mats.creamLimestone
  );
  quayApron.position.set(0.62 * S, riverY - 0.005 * S, -0.04 * S);
  quayApron.rotation.y = -0.1;
  group.add(quayApron);

  const dock = new THREE.Group();
  dock.position.set(0.78 * S, riverY + 0.026 * S, -0.04 * S);
  dock.rotation.y = -0.1;
  group.add(dock);

  const plankGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.017 * S, 0.017 * S, 0.24 * S, 6)
  );
  for (let p = -4; p <= 4; p++) {
    const plank = shadowMesh(plankGeo, mats.oakTimber, false, true);
    plank.rotation.z = Math.PI / 2;
    plank.position.set(0, 0, p * 0.044 * S);
    dock.add(plank);
  }
  const pilingGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.016 * S, 0.018 * S, 0.17 * S, 6)
  );
  for (const px of [-0.09, 0.09]) {
    for (const pz of [-0.16, 0, 0.16]) {
      const piling = shadowMesh(pilingGeo, mats.darkTimber);
      piling.position.set(px * S, -0.055 * S, pz * S);
      dock.add(piling);
    }
  }
  const bollardGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.014 * S, 0.017 * S, 0.052 * S, 8)
  );
  for (const bz of [-0.15, 0.15]) {
    const bollard = shadowMesh(bollardGeo, mats.darkTimber);
    bollard.position.set(0.095 * S, 0.026 * S, bz * S);
    dock.add(bollard);
  }

  const bargeBaseY = riverY + 0.024 * S;
  const barge = createOrganicBoat(0.32 * S, 0.12 * S, tracker, S, { sacks: true });
  barge.position.set(1.06 * S, bargeBaseY, -0.04 * S);
  barge.rotation.y = -0.1;
  group.add(barge);

  // --- Three Well-Spaced Muted Medieval Tourney & Market Pavilions (Zero Tent Overlap!) ---
  const pavilions = [
    { x: -0.54, z: -0.52, r: 0.2, wallMat: mats.sailCanvas, roofMat: mats.crimsonCloth },
    { x: 0.0, z: -0.76, r: 0.23, wallMat: mats.goldCloth, roofMat: acc.azureCloth },
    { x: 0.52, z: -0.52, r: 0.19, wallMat: mats.sailCanvas, roofMat: acc.emeraldCloth },
  ] as const;

  const pennants: THREE.Mesh[] = [];
  for (const pv of pavilions) {
    const py = yAt(pv.x * S, pv.z * S) - 0.01 * S;
    addGroundedShadow(group, tracker, pv.x * S, py + 0.01 * S, pv.z * S, pv.r * 1.42 * S);
    const tent = new THREE.Group();
    tent.position.set(pv.x * S, py, pv.z * S);
    group.add(tent);

    const wall = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(pv.r * S, pv.r * 1.04 * S, 0.16 * S, 20)
      ),
      pv.wallMat
    );
    wall.position.y = 0.08 * S;
    tent.add(wall);

    const valance = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(pv.r * 1.08 * S, pv.r * 1.1 * S, 0.025 * S, 20)
      ),
      pv.roofMat
    );
    valance.position.y = 0.162 * S;
    tent.add(valance);

    const cone = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(pv.r * 1.15 * S, 0.22 * S, 20)),
      pv.roofMat
    );
    cone.position.y = 0.275 * S;
    tent.add(cone);

    const pole = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.007 * S, 0.009 * S, 0.12 * S, 5)
      ),
      mats.goldLeaf
    );
    pole.position.y = 0.42 * S;
    tent.add(pole);

    const flag = createBillowingBanner(0.13 * S, 0.052 * S, pv.roofMat, tracker);
    flag.position.set(0, 0.46 * S, 0);
    tent.add(flag);
    pennants.push(flag);
  }

  addHarvestCart(group, tracker, 0.24 * S, yAt(0.24 * S, 0.22 * S), 0.22 * S, 0.95, S, {
    withDraftHorse: true,
  });

  const sackGeo = tracker.trackGeo(new THREE.SphereGeometry(0.036 * S, 10, 7));
  for (const [sx, sz] of [
    [-0.18, -0.34],
    [0.24, -0.28],
    [0.58, -0.06],
  ] as const) {
    const sack = shadowMesh(sackGeo, mats.burlapSack, false, true);
    sack.scale.set(1.1, 0.78, 0.92);
    sack.position.set(sx * S, yAt(sx * S, sz * S) + 0.028 * S, sz * S);
    group.add(sack);
  }

  const barrelGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.032 * S, 0.034 * S, 0.068 * S, 8)
  );
  for (const [bx, bz] of [
    [0.54, 0.16],
    [0.62, 0.2],
    [0.58, 0.27],
    [-0.24, -0.18],
  ] as const) {
    const barrel = shadowMesh(barrelGeo, mats.darkTimber, false, true);
    barrel.position.set(bx * S, yAt(bx * S, bz * S) + 0.034 * S, bz * S);
    group.add(barrel);
  }

  // --- Lush Golden Wheat Carpet Plots Cleanly Clear of Pavilions, Trees, Mid-Ring Props & Mander River ---
  addGoldenWheatField(group, tracker, -0.76 * S, 0.06 * S, yAt, 3, 4, 0.1 * S, 0.1 * S, 0.08, S, { fenceEdge: true, sheaves: 2 });
  addGoldenWheatField(group, tracker, -0.8 * S, 0.54 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, -0.16, S, { sheaves: 1 });
  addGoldenWheatField(group, tracker, -0.24 * S, 0.1 * S, yAt, 3, 3, 0.1 * S, 0.1 * S, 0.04, S, { sheaves: 2 });
  addGoldenWheatField(group, tracker, -0.82 * S, -0.94 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, 0.2, S, { sheaves: 1 });
  addHayBale(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.38 * S), 0.38 * S, 0.4, S);
  addHayBale(group, tracker, 0.08 * S, yAt(0.08 * S, -0.22 * S), -0.22 * S, -0.3, S);
  addWheatSheaf(group, tracker, 0.04 * S, yAt(0.04 * S, 0.34 * S), 0.34 * S, 0.96 * S);
  addWheatSheaf(group, tracker, 0.4 * S, yAt(0.4 * S, 0.36 * S), 0.36 * S, 0.92 * S);

  // Vibrant 4-Stall Colorful Striped Tumbleton Market Square on Cobbled Plaza (Concept Plate 3 #5!)
  addCobblePath(
    group,
    tracker,
    [[-0.36 * S, -0.34 * S], [0.06 * S, -0.26 * S], [0.46 * S, -0.18 * S], [0.76 * S, -0.06 * S]],
    yAt,
    0.16 * S,
    acc.cobblePathMat,
    S
  );
  addStripedMarketStall(group, tracker, -0.22 * S, yAt(-0.22 * S, -0.32 * S), -0.32 * S, 0.22, mats.crimsonCloth, mats.sailCanvas, S);
  addStripedMarketStall(group, tracker, 0.14 * S, yAt(0.14 * S, -0.44 * S), -0.44 * S, -0.08, acc.marketOchreCloth, mats.sailCanvas, S);
  addStripedMarketStall(group, tracker, 0.42 * S, yAt(0.42 * S, -0.24 * S), -0.24 * S, -0.45, acc.azureCloth, mats.sailCanvas, S);
  addStripedMarketStall(group, tracker, 0.08 * S, yAt(0.08 * S, -0.14 * S), -0.14 * S, 0.35, acc.emeraldCloth, mats.goldCloth, S);

  addBroadleafTree(group, tracker, -1.24 * S, yAt(-1.24 * S, -0.46 * S) - 0.01 * S, -0.46 * S, 0.92 * S, mats.meadowEmerald);
  addBroadleafTree(group, tracker, -1.24 * S, yAt(-1.24 * S, 0.34 * S) - 0.01 * S, 0.34 * S, 0.86 * S, mats.autumnGold);
  addBroadleafTree(group, tracker, 0.48 * S, yAt(0.48 * S, -1.04 * S) - 0.01 * S, -1.04 * S, 0.86 * S, mats.meadowEmerald);
  addBroadleafTree(group, tracker, -0.48 * S, yAt(-0.48 * S, -1.14 * S) - 0.01 * S, -1.14 * S, 0.9 * S, mats.autumnGold);
  addBroadleafTree(group, tracker, -0.58 * S, yAt(-0.58 * S, 0.96 * S) - 0.01 * S, 0.96 * S, 0.82 * S, mats.meadowEmerald);
  addBroadleafTree(group, tracker, 0.64 * S, yAt(0.64 * S, -0.78 * S) - 0.01 * S, -0.78 * S, 0.82 * S, mats.meadowEmerald);

  addMidRingProps(group, 'tumbleton_market', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      barge.rotation.z = Math.sin(elapsedSec * 2.1) * 0.06;
      barge.position.y = bargeBaseY + Math.sin(elapsedSec * 1.7) * 0.005 * S;
      pennants.forEach((p, idx) => {
        p.rotation.y = Math.sin(elapsedSec * 3.5 + idx * 0.9) * 0.25;
      });
    },
  };
}

// ============================================================================
// 8. FIELDS (+3): `castle_darry_plowlands` — Castle Darry Plowlands & Oxen
// ============================================================================

function buildCastleDarryPlowlands(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_castle_darry_plowlands';

  const keepY = yAt(-0.42 * S, -0.52 * S) - 0.015 * S;
  addGroundedShadow(group, tracker, -0.42 * S, keepY + 0.015 * S, -0.52 * S, 0.44 * S);

  // --- House Darry Octagonal Red-Brick Plowman Keep & Crenelated Turret ---
  const keep = new THREE.Group();
  keep.position.set(-0.42 * S, keepY, -0.52 * S);
  keep.rotation.y = 0.2;
  group.add(keep);

  const stonePlinth = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.25 * S, 0.29 * S, 0.1 * S, 8)
    ),
    mats.redSandstone
  );
  stonePlinth.position.y = 0.05 * S;
  keep.add(stonePlinth);

  const brickTower = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.21 * S, 0.23 * S, 0.5 * S, 8)
    ),
    mats.terracottaBrick
  );
  brickTower.position.y = 0.34 * S;
  keep.add(brickTower);

  addTowerCrenellations(keep, tracker, 0.215 * S, 0.59 * S, 8, mats.terracottaBrick, S * 0.8);

  const keepCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.22 * S, 0.14 * S, 8)),
    mats.slateShingle
  );
  keepCap.position.y = 0.66 * S;
  keep.add(keepCap);

  const turret = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.092 * S, 0.105 * S, 0.64 * S, 18)
    ),
    mats.redSandstone
  );
  turret.position.set(0.2 * S, 0.34 * S, 0.15 * S);
  keep.add(turret);

  const turretCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.118 * S, 0.16 * S, 18)),
    mats.slateShingle
  );
  turretCap.position.set(0.2 * S, 0.735 * S, 0.15 * S);
  keep.add(turretCap);

  addArchedWindow(keep, tracker, -0.04 * S, 0.16 * S, 0.215 * S, 0, 0.084 * S, 0.135 * S, mats.redSandstone, mats.darkTimber);
  addArchedWindow(keep, tracker, -0.04 * S, 0.42 * S, 0.205 * S, 0, 0.042 * S, 0.072 * S, mats.redSandstone, mats.warmLantern);

  const flagStaff = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.008 * S, 0.01 * S, 0.22 * S, 5)
    ),
    mats.darkTimber
  );
  flagStaff.position.set(0, 0.78 * S, 0);
  keep.add(flagStaff);

  const darryBanner = createBillowingBanner(0.16 * S, 0.072 * S, acc.darryCloth, tracker);
  darryBanner.position.set(0, 0.85 * S, 0);
  keep.add(darryBanner);

  // --- Dense Plush Golden Wheat Carpet Plots Cleanly Clear of Keep, Stone Wall, Hayricks & Trees ---
  addGoldenWheatField(group, tracker, -0.76 * S, 0.22 * S, yAt, 3, 3, 0.1 * S, 0.1 * S, 0.04, S, { fenceEdge: true, sheaves: 2 });
  addGoldenWheatField(group, tracker, 0.36 * S, -0.96 * S, yAt, 4, 3, 0.1 * S, 0.1 * S, 0.08, S, { sheaves: 2 });
  addGoldenWheatField(group, tracker, -0.86 * S, 0.66 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, -0.2, S, { sheaves: 1 });
  addGoldenWheatField(group, tracker, -0.24 * S, 0.18 * S, yAt, 3, 3, 0.1 * S, 0.1 * S, 0.04, S, { fenceEdge: true, sheaves: 2 });
  addGoldenWheatField(group, tracker, 0.86 * S, -0.02 * S, yAt, 2, 3, 0.1 * S, 0.1 * S, -0.08, S, { sheaves: 2 });
  addGoldenWheatField(group, tracker, 0.66 * S, 0.78 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, 0.18, S, { sheaves: 1 });
  addGoldenWheatField(group, tracker, -0.92 * S, -0.84 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, 0.14, S, { sheaves: 1 });

  // Dry-Stone Field Boundary Wall & Loaded Spoked Harvest Wagon (Cleanly Clear of Keep & South Wheat Plots!)
  addDryStoneWall(
    group,
    tracker,
    [[-0.78 * S, -0.14 * S], [-0.14 * S, -0.16 * S]],
    yAt,
    0.075 * S,
    0.042 * S,
    mats.northernGranite,
    S
  );
  addHarvestCart(group, tracker, 0.12 * S, yAt(0.12 * S, 0.36 * S), 0.36 * S, 0.42, S);

  // High-Contrast Furrowed Rich-Brown Plowed Soil Bed & Raised Furrow Ridges Beneath Yoked Oxen (Plate 3 #6!)
  const plowBedY = yAt(0.46 * S, -0.15 * S);
  const plowBed = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.56 * S, 0.018 * S, 0.78 * S)),
    acc.tilledLoam,
    false,
    true
  );
  plowBed.position.set(0.46 * S, plowBedY + 0.008 * S, -0.15 * S);
  group.add(plowBed);

  for (let r = 0; r < 6; r++) {
    const fx = (0.22 + r * 0.095) * S;
    const fBaseY = yAt(fx, -0.15 * S);
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx, 0, -0.52 * S),
      new THREE.Vector3(fx + 0.012 * S, 0, -0.15 * S),
      new THREE.Vector3(fx, 0, 0.22 * S),
    ]);
    const furrow = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(fCurve, 10, 0.026 * S, 6, false)),
      acc.tilledLoam,
      false,
      true
    );
    furrow.scale.y = 0.45;
    furrow.position.y = fBaseY + 0.015 * S;
    group.add(furrow);
  }

  // --- Anatomically Sculpted Yoked Pair of Horned Draught Oxen Pulling a Wooden Plow ---
  const oxY = yAt(0.46 * S, -0.12 * S) + 0.008 * S;
  const oxTeam = markAnimated(new THREE.Group());
  oxTeam.position.set(0.46 * S, oxY, -0.12 * S);
  group.add(oxTeam);

  const oxShadow = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.2 * S, 14)),
    getSharedContactShadowMaterial()
  );
  oxShadow.rotation.x = -Math.PI / 2;
  oxShadow.position.set(0, -0.004 * S, 0);
  oxTeam.add(oxShadow);

  for (const [idx, oxX] of ([-0.078, 0.078] as const).entries()) {
    const ox = createSculptedOx(
      tracker,
      acc.oxHide,
      mats.birchWeirwood,
      acc.horseManeDark,
      S,
      idx === 0 ? 1 : -1
    );
    ox.position.x = oxX * S;
    oxTeam.add(ox);
  }

  // Carved double-arch wooden ox-bow yoke resting cleanly across both oxen's withers
  const yokeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.118 * S, 0.132 * S, 0.056 * S),
    new THREE.Vector3(-0.078 * S, 0.162 * S, 0.056 * S),
    new THREE.Vector3(0, 0.148 * S, 0.056 * S),
    new THREE.Vector3(0.078 * S, 0.162 * S, 0.056 * S),
    new THREE.Vector3(0.118 * S, 0.132 * S, 0.056 * S),
  ]);
  const yoke = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(yokeCurve, 14, 0.011 * S, 8, false)),
    mats.oakTimber
  );
  oxTeam.add(yoke);

  const plowBeam = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, 0.25 * S, 8)),
    mats.oakTimber
  );
  plowBeam.rotation.x = Math.PI / 2 + 0.24;
  plowBeam.position.set(0, 0.082 * S, -0.095 * S);
  oxTeam.add(plowBeam);

  // Twin curved wooden plow handles behind the iron plowshare
  for (const side of [-1, 1] as const) {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.012 * S, 0.05 * S, -0.18 * S),
      new THREE.Vector3(side * 0.032 * S, 0.1 * S, -0.24 * S),
      new THREE.Vector3(side * 0.042 * S, 0.135 * S, -0.285 * S),
    ]);
    oxTeam.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(hCurve, 8, 0.0065 * S, 6, false)),
        mats.darkTimber
      )
    );
  }

  const plowShare = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.036 * S, 0.08 * S, 4)),
    mats.weatheredIron
  );
  plowShare.position.set(0, 0.034 * S, -0.2 * S);
  plowShare.rotation.x = -Math.PI * 0.75;
  oxTeam.add(plowShare);

  mergeStaticMeshesInGroup(oxTeam, tracker);
  oxTeam.userData.animated = true;

  // --- Tall Conical Golden Hayricks, Plowman's Ox-Barn & Courtyard Stone Well ---
  for (const [hx, hz, sc] of [
    [-0.86, -0.52, 1.0],
    [0.98, 0.32, 0.96],
    [0.94, 0.56, 0.86],
  ] as const) {
    const hy = yAt(hx * S, hz * S);
    addGroundedShadow(group, tracker, hx * S, hy, hz * S, 0.16 * sc * S);
    const hayBase = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.11 * sc * S, 0.13 * sc * S, 0.11 * sc * S, 16)
      ),
      mats.thatchStraw
    );
    hayBase.position.set(hx * S, hy + 0.052 * sc * S, hz * S);
    group.add(hayBase);

    const hayCap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.135 * sc * S, 0.15 * sc * S, 16)),
      mats.wheatGold
    );
    hayCap.position.set(hx * S, hy + 0.175 * sc * S, hz * S);
    group.add(hayCap);
  }

  // Plowman's Ox-Barn cleanly spaced from walls & trees
  const barnY = yAt(0.96 * S, -0.44 * S) - 0.01 * S;
  addGroundedShadow(group, tracker, 0.96 * S, barnY + 0.01 * S, -0.44 * S, 0.28 * S);
  const barn = createGabledHall(
    0.32 * S,
    0.22 * S,
    0.15 * S,
    0.13 * S,
    mats.northernGranite,
    mats.oakTimber,
    mats.woodShingle,
    tracker,
    S,
    { archedDoor: true, warmWindows: 0 }
  );
  barn.position.set(0.96 * S, barnY, -0.44 * S);
  barn.rotation.y = -0.35;
  group.add(barn);

  // Cozy Stone Farmstead Cottage with Smoking Chimney & Cobbled Courtyard Path (Concept Plate 3 #6!)
  const cotY = yAt(-0.74 * S, -0.84 * S) - 0.01 * S;
  addGroundedShadow(group, tracker, -0.74 * S, cotY + 0.01 * S, -0.84 * S, 0.22 * S);
  const darryCot = createGabledHall(
    0.26 * S,
    0.18 * S,
    0.14 * S,
    0.11 * S,
    mats.northernGranite,
    mats.creamLimestone,
    mats.slateShingle,
    tracker,
    S,
    { chimney: true, warmWindows: 1, archedDoor: true }
  );
  darryCot.position.set(-0.74 * S, cotY, -0.84 * S);
  darryCot.rotation.y = 0.42;
  group.add(darryCot);
  const darrySmoke = addChimneySmokePuffs(
    group,
    tracker,
    -0.66 * S,
    cotY + 0.3 * S,
    -0.86 * S,
    S,
    0.85
  );
  addCobblePath(
    group,
    tracker,
    [[-0.36 * S, -0.32 * S], [-0.04 * S, -0.42 * S], [0.44 * S, -0.46 * S], [0.8 * S, -0.44 * S]],
    yAt,
    0.12 * S,
    acc.cobblePathMat,
    S
  );

  const wellY = yAt(-0.04 * S, -0.58 * S);
  addGroundedShadow(group, tracker, -0.04 * S, wellY, -0.58 * S, 0.12 * S);
  const well = new THREE.Group();
  well.position.set(-0.04 * S, wellY, -0.58 * S);
  group.add(well);

  const wellRim = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.075 * S, 0.082 * S, 0.075 * S, 16)
    ),
    mats.northernGranite
  );
  wellRim.position.y = 0.038 * S;
  well.add(wellRim);

  const wellRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.095 * S, 0.075 * S, 4)),
    mats.woodShingle
  );
  wellRoof.rotation.y = Math.PI / 4;
  wellRoof.position.y = 0.145 * S;
  well.add(wellRoof);

  // Corner Riverlands Broadleaf Farmstead Trees & Organic Shrubs (Cleanly Outside Wheat Carpets!)
  addBroadleafTree(group, tracker, -1.24 * S, yAt(-1.24 * S, -0.54 * S) - 0.01 * S, -0.54 * S, 0.92 * S, mats.meadowEmerald);
  addBroadleafTree(group, tracker, 1.08 * S, yAt(1.08 * S, -0.88 * S) - 0.01 * S, -0.88 * S, 0.9 * S, mats.autumnGold);
  addBroadleafTree(group, tracker, -1.28 * S, yAt(-1.28 * S, 0.34 * S) - 0.01 * S, 0.34 * S, 0.82 * S, mats.autumnRusset);
  addBroadleafTree(group, tracker, 1.26 * S, yAt(1.26 * S, 0.16 * S) - 0.01 * S, 0.16 * S, 0.86 * S, mats.meadowEmerald);
  addBroadleafTree(group, tracker, -0.2 * S, yAt(-0.2 * S, -1.2 * S) - 0.01 * S, -1.2 * S, 0.88 * S, mats.autumnGold);
  addBroadleafTree(group, tracker, -0.58 * S, yAt(-0.58 * S, 1.0 * S) - 0.01 * S, 1.0 * S, 0.8 * S, mats.meadowEmerald);
  addHayBale(group, tracker, 0.44 * S, yAt(0.44 * S, 0.46 * S), 0.46 * S, 0.3, S);
  addHayBale(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.48 * S), 0.48 * S, -0.5, S);

  addMidRingProps(group, 'castle_darry_plowlands', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      oxTeam.rotation.z = Math.sin(elapsedSec * 2.6) * 0.035;
      oxTeam.position.z = (-0.12 + Math.sin(elapsedSec * 0.7) * 0.04) * S;
      darryBanner.rotation.y = Math.sin(elapsedSec * 3.0) * 0.22;
      darrySmoke.position.y = cotY + 0.3 * S + Math.sin(elapsedSec * 1.4) * 0.015 * S;
    },
  };
}

// ============================================================================
// 9. FIELDS (+3): `pentos_velvet_estates` — Sunlit Magister Estates of Pentos
// ============================================================================

function buildPentosVelvetEstates(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_pentos_velvet_estates';

  const baseY = yAt(0, -0.54 * S) - 0.015 * S;
  addGroundedShadow(group, tracker, 0, baseY + 0.015 * S, -0.54 * S, 0.72 * S);

  const podium = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.61 * S, 0.67 * S, 0.135 * S, 22)
    ),
    mats.creamLimestone
  );
  podium.scale.set(1.1, 1, 0.82);
  podium.position.set(0, baseY + 0.068 * S, -0.54 * S);
  group.add(podium);

  const villaY = baseY + 0.135 * S;

  // --- Graceful U-Shaped White-Marble & Cream-Limestone Pentoshi Palazzo (Concept Plate 3 #7!) ---
  const mainHall = createGabledHall(
    0.6 * S,
    0.26 * S,
    0.25 * S,
    0.14 * S,
    mats.creamLimestone,
    mats.carraraMarble,
    mats.terracottaTile,
    tracker,
    S,
    { warmWindows: 3, archedDoor: false }
  );
  mainHall.position.set(0, villaY, -0.72 * S);
  group.add(mainHall);

  // Twin Projecting U-Shaped Villa Courtyard Wings Framing the Central Reflecting Pool!
  for (const side of [-1, 1] as const) {
    const wing = createGabledHall(
      0.22 * S,
      0.34 * S,
      0.2 * S,
      0.11 * S,
      mats.creamLimestone,
      mats.carraraMarble,
      mats.terracottaTile,
      tracker,
      S,
      { warmWindows: 2, archedDoor: false }
    );
    wing.position.set(side * 0.42 * S, villaY, -0.46 * S);
    group.add(wing);
  }

  // --- Carrara Marble Arched Courtyard Colonnade & RECTANGULAR Turquoise Reflecting Pool! ---
  const colGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.015 * S, 0.018 * S, 0.17 * S, 12)
  );
  const archGeo = tracker.trackGeo(
    new THREE.TorusGeometry(0.052 * S, 0.011 * S, 6, 16, Math.PI)
  );
  for (let c = -2; c <= 2; c++) {
    const col = shadowMesh(colGeo, mats.carraraMarble);
    col.position.set(c * 0.11 * S, villaY + 0.085 * S, -0.18 * S);
    group.add(col);
    if (c < 2) {
      const arch = shadowMesh(archGeo, mats.carraraMarble);
      arch.position.set((c + 0.5) * 0.11 * S, villaY + 0.165 * S, -0.18 * S);
      group.add(arch);
    }
  }

  // Crisp Rectangular Marble-Rimmed Reflecting Pool Centered in the U-Shaped Courtyard
  const pw = 0.36 * S;
  const pd = 0.22 * S;
  const curbT = 0.028 * S;
  const curbH = 0.036 * S;
  const nsC = tracker.trackGeo(new THREE.BoxGeometry(pw + curbT * 2, curbH, curbT));
  const ewC = tracker.trackGeo(new THREE.BoxGeometry(curbT, curbH, pd));
  for (const sgn of [-1, 1] as const) {
    const ns = shadowMesh(nsC, mats.carraraMarble, false, true);
    ns.position.set(0, villaY + curbH * 0.5, -0.42 * S + sgn * (pd * 0.5 + curbT * 0.5));
    group.add(ns);
    const ew = shadowMesh(ewC, mats.carraraMarble, false, true);
    ew.position.set(sgn * (pw * 0.5 + curbT * 0.5), villaY + curbH * 0.5, -0.42 * S);
    group.add(ew);
  }

  const fountainWater = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.PlaneGeometry(pw, pd)),
      createFlowingWaterMaterial('pool', {
        deep: 0x288ca8,
        shallow: 0x64c8dc,
        foam: 0xf4faf7,
        opacity: 0.95,
      })
    )
  );
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(0, villaY + 0.026 * S, -0.42 * S);
  group.add(fountainWater);

  const fountainJet = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.026 * S, 0.105 * S, 10)),
      acc.surfFoamMat
    )
  );
  fountainJet.position.set(0, villaY + 0.088 * S, -0.42 * S);
  group.add(fountainJet);

  // Cobbled Tuscan Cypress-Lined Garden Promenade & Fragrant Lavender Beds Leading South (Plate 3 #7!)
  addCobblePath(
    group,
    tracker,
    [[0, -0.04 * S], [0, 0.22 * S], [0, 0.48 * S]],
    yAt,
    0.15 * S,
    acc.cobblePathMat,
    S
  );
  for (const side of [-1, 1] as const) {
    addOrganicShrub(group, tracker, side * 0.24 * S, yAt(side * 0.24 * S, 0.24 * S), 0.24 * S, 0.94 * S, acc.heatherPlum, acc.wildflowerCream);
  }

  // --- Plush Golden Wheat Carpet Plots, Walled Vineyard Courtyards & Olive/Cypress Avenues (ZERO Wall/Podium Clipping!) ---
  addGoldenWheatField(group, tracker, -0.98 * S, 0.16 * S, yAt, 3, 3, 0.1 * S, 0.1 * S, 0.06, S, { fenceEdge: true, sheaves: 2 });
  addGoldenWheatField(group, tracker, 0.98 * S, 0.16 * S, yAt, 3, 3, 0.1 * S, 0.1 * S, -0.06, S, { fenceEdge: true, sheaves: 2 });
  addGoldenWheatField(group, tracker, -0.7 * S, 0.66 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, -0.14, S, { sheaves: 1 });
  addGoldenWheatField(group, tracker, 0.7 * S, 0.66 * S, yAt, 2, 2, 0.1 * S, 0.1 * S, 0.14, S, { sheaves: 1 });

  for (const side of [-1, 1] as const) {
    // Low limestone villa garden walls cleanly framing the courtyard inside the wheat plots
    addDryStoneWall(
      group,
      tracker,
      [[side * 0.46 * S, -0.06 * S], [side * 0.56 * S, 0.28 * S], [side * 0.42 * S, 0.48 * S]],
      yAt,
      0.075 * S,
      0.04 * S,
      mats.creamLimestone,
      S
    );

    // Sculpted Pentoshi Vineyard Trellis Shrub Rows cleanly outside wheat borders
    for (const vz of [-0.66, -0.34, 0.44]) {
      addOrganicShrub(group, tracker, side * 1.24 * S, yAt(side * 1.24 * S, vz * S), vz * S, 0.82 * S, mats.vineyardGreen);
    }

    addCypressTree(group, tracker, side * 0.54 * S, yAt(side * 0.54 * S, -1.06 * S) - 0.01 * S, -1.06 * S, 1.04 * S);
    addCypressTree(group, tracker, side * 0.22 * S, yAt(side * 0.22 * S, -1.18 * S) - 0.01 * S, -1.18 * S, 0.96 * S);
    addBroadleafTree(group, tracker, side * 0.34 * S, yAt(side * 0.34 * S, 0.34 * S) - 0.01 * S, 0.34 * S, 0.74 * S, acc.oliveLeaf);
    addCypressTree(group, tracker, side * 1.16 * S, yAt(side * 1.16 * S, -0.5 * S) - 0.01 * S, -0.5 * S, 0.96 * S);
    addBroadleafTree(group, tracker, side * 0.98 * S, yAt(side * 0.98 * S, -0.88 * S) - 0.01 * S, -0.88 * S, 0.86 * S, acc.oliveLeaf);
    addCypressTree(group, tracker, side * 0.52 * S, yAt(side * 0.52 * S, 0.9 * S) - 0.01 * S, 0.9 * S, 0.88 * S);

    addTerracottaAmphora(group, tracker, side * 0.36 * S, villaY, -0.16 * S, 0.72 * S, mats.terracottaBrick);
    addTerracottaAmphora(group, tracker, side * 0.26 * S, yAt(side * 0.26 * S, 0.14 * S), 0.14 * S, 0.76 * S, mats.terracottaTile);
  }

  addMidRingProps(group, 'pentos_velvet_estates', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      const jetPulse = 0.88 + 0.18 * Math.sin(elapsedSec * 6.4);
      fountainJet.scale.set(1, jetPulse, 1);
    },
  };
}


// ============================================================================
// 10. HILLS / BRICK (+4): `sunspear_water_gardens` — Alhambra Rework (#73/#74)
// ============================================================================

/**
 * Adds a sculpted Moorish-Dornish fluted terracotta dome encircled by 8 gilded gold-leaf
 * meridian ribs over a carved sandstone collar drum (never a plain glossy sphere!).
 */
function addFlutedDornishDome(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  radius: number,
  yBase: number,
  S: number,
  options?: { withRotatingSunSpear?: boolean }
): THREE.Group | null {
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();

  const collar = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(radius * 1.03, radius * 1.07, 0.036 * S, 22)
    ),
    mats.creamLimestone
  );
  collar.position.y = yBase + 0.018 * S;
  parent.add(collar);

  const goldRing = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(radius * 1.045, 0.008 * S, 6, 24)),
    mats.goldLeaf,
    false,
    true
  );
  goldRing.rotation.x = Math.PI / 2;
  goldRing.position.y = yBase + 0.036 * S;
  parent.add(goldRing);

  const domeStartY = yBase + 0.036 * S;
  const dome = shadowMesh(
    tracker.trackGeo(
      new THREE.SphereGeometry(
        radius,
        22,
        14,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.54
      )
    ),
    acc.dornishTerracottaDome
  );
  dome.scale.y = 1.08;
  dome.position.y = domeStartY;
  parent.add(dome);

  // 8 delicate gilded meridian ribs hugging the terracotta dome profile
  const ribGeo = tracker.trackGeo(
    new THREE.TorusGeometry(radius * 1.008, 0.0055 * S, 5, 16, Math.PI * 0.52)
  );
  for (let i = 0; i < 8; i++) {
    const rib = shadowMesh(ribGeo, mats.goldLeaf, false, true);
    rib.position.y = domeStartY;
    rib.rotation.y = (i / 8) * Math.PI * 2;
    rib.scale.y = 1.08;
    parent.add(rib);
  }

  const topY = domeStartY + radius * 1.08;
  const capNeck = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(radius * 0.14, radius * 0.24, 0.028 * S, 16)
    ),
    mats.goldLeaf
  );
  capNeck.position.y = topY + 0.01 * S;
  parent.add(capNeck);

  if (options?.withRotatingSunSpear) {
    const finial = markAnimated(new THREE.Group());
    finial.position.y = topY + 0.042 * S;
    parent.add(finial);

    const sunDisc = shadowMesh(
      tracker.trackGeo(new THREE.OctahedronGeometry(0.034 * S, 1)),
      mats.goldLeaf
    );
    sunDisc.scale.set(1, 1, 0.35);
    sunDisc.position.y = 0.038 * S;
    finial.add(sunDisc);

    const spear = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.004 * S, 0.005 * S, 0.14 * S, 6)
      ),
      mats.goldLeaf
    );
    spear.rotation.z = 0.58;
    spear.position.y = 0.042 * S;
    finial.add(spear);

    return finial;
  }

  const spire = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(radius * 0.13, 0.068 * S, 14)),
    mats.goldLeaf
  );
  spire.position.y = topY + 0.052 * S;
  parent.add(spire);
  return null;
}

/**
 * Sculpted glazed terracotta amphora (`LatheGeometry`) for Dornish & Red Waste storytelling.
 */
function addTerracottaAmphora(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  mat: THREE.Material,
  tiltZ = 0
): void {
  const profile = [
    new THREE.Vector2(0.012, 0),
    new THREE.Vector2(0.028, 0.028),
    new THREE.Vector2(0.036, 0.056),
    new THREE.Vector2(0.022, 0.082),
    new THREE.Vector2(0.014, 0.098),
    new THREE.Vector2(0.022, 0.112),
  ];
  const jar = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(profile, 10)),
    mat,
    false,
    true
  );
  jar.scale.setScalar(scale);
  jar.position.set(x, y, z);
  jar.rotation.z = tiltZ;
  parent.add(jar);
}

function buildSunspearWaterGardens(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_sunspear_water_gardens';

  // --- Stepped Rectangular Golden-Sandstone Courtyard Terraces (Concept Plate 4 #4 — ZERO round googly eyes!) ---
  const baseY = yAt(0, -0.36 * S) - 0.015 * S;
  addGroundedShadow(group, tracker, 0, baseY + 0.015 * S, -0.36 * S, 0.92 * S);

  // Lower rectangular stepped sandstone plaza (`1.44*S wide x 0.92*S deep`, centered at z = -0.36*S -> south edge +0.10*S)
  const lowerPlaza = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.44 * S, 0.095 * S, 0.92 * S)),
    mats.goldenLimestone
  );
  lowerPlaza.position.set(0, baseY + 0.048 * S, -0.36 * S);
  group.add(lowerPlaza);

  // Crisp beveled cream-sandstone coping lip rimming the lower courtyard
  const lowerLip = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.48 * S, 0.02 * S, 0.96 * S)),
    mats.creamLimestone,
    false,
    true
  );
  lowerLip.position.set(0, baseY + 0.095 * S, -0.36 * S);
  group.add(lowerLip);

  const courtY = baseY + 0.105 * S;

  // Low carved sandstone corner piers & parapet curbs framing the courtyard
  const cornerPierGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.068 * S, 0.095 * S, 0.068 * S)
  );
  const finialGeo = tracker.trackGeo(new THREE.SphereGeometry(0.026 * S, 10, 7));
  for (const [cx, cz] of [
    [-0.69, 0.07],
    [0.69, 0.07],
    [-0.69, -0.79],
    [0.69, -0.79],
    [-0.14, 0.07],
    [0.14, 0.07],
  ] as const) {
    const p = shadowMesh(cornerPierGeo, mats.creamLimestone);
    p.position.set(cx * S, courtY + 0.047 * S, cz * S);
    group.add(p);
    const fin = shadowMesh(finialGeo, acc.sunGoldDome, false, true);
    fin.position.set(cx * S, courtY + 0.104 * S, cz * S);
    group.add(fin);
  }

  // Grand central carved marble entry stairs descending smoothly south onto a cobbled garden walk
  for (let st = 0; st < 3; st++) {
    const topY = courtY - st * 0.03 * S;
    const stepH = Math.max(0.025 * S, topY - (baseY - 0.02 * S));
    const step = shadowMesh(
      tracker.trackGeo(
        new THREE.BoxGeometry((0.28 + st * 0.05) * S, stepH, 0.065 * S)
      ),
      mats.carraraMarble,
      false,
      true
    );
    step.position.set(0, baseY - 0.02 * S + stepH * 0.5, (0.13 + st * 0.055) * S);
    group.add(step);
  }
  addCobblePath(
    group,
    tracker,
    [[0, 0.28 * S], [0.02 * S, 0.44 * S], [-0.04 * S, 0.58 * S]],
    yAt,
    0.16 * S,
    acc.cobblePathMat,
    S
  );

  // --- Upper Rectangular Palace Dais & Grand Arched Cream-Sandstone Dornish Palace ---
  const upperDais = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.24 * S, 0.088 * S, 0.46 * S)),
    mats.creamLimestone
  );
  upperDais.position.set(0, courtY + 0.044 * S, -0.68 * S);
  group.add(upperDais);

  // Short central staircase linking lower pool courtyard up to upper palace dais
  for (let st = 0; st < 2; st++) {
    const stH = (0.068 - st * 0.028) * S;
    const step = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry((0.22 + st * 0.04) * S, stH, 0.055 * S)),
      mats.carraraMarble,
      false,
      true
    );
    step.position.set(0, courtY + stH * 0.5, (-0.43 + st * 0.05) * S);
    group.add(step);
  }

  const upperY = courtY + 0.088 * S;

  // Central Arched Sandstone Palace Wing + Soaring Shimmering Gilded Gold Central Dome!
  const palace = new THREE.Group();
  palace.position.set(0, upperY, -0.7 * S);
  group.add(palace);

  const mainFacade = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.56 * S, 0.26 * S, 0.3 * S)),
    mats.creamLimestone
  );
  mainFacade.position.y = 0.13 * S;
  palace.add(mainFacade);

  const facadeCornice = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.6 * S, 0.032 * S, 0.34 * S)),
    mats.goldenLimestone
  );
  facadeCornice.position.y = 0.272 * S;
  palace.add(facadeCornice);

  // 3 rhythmic arched sandstone palace openings along the sunlit south facade
  for (const ax of [-0.16, 0, 0.16]) {
    addArchedWindow(
      palace,
      tracker,
      ax * S,
      0.115 * S,
      0.154 * S,
      0,
      ax === 0 ? 0.088 * S : 0.062 * S,
      ax === 0 ? 0.165 * S : 0.13 * S,
      mats.redSandstone,
      mats.warmLantern
    );
  }

  // Carved sandstone drum collar + soaring shimmering GILDED GOLDEN CENTRAL DOME!
  const mainDrum = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.205 * S, 0.22 * S, 0.095 * S, 24)),
    mats.creamLimestone
  );
  mainDrum.position.y = 0.328 * S;
  palace.add(mainDrum);

  const mainGoldDome = shadowMesh(
    tracker.trackGeo(
      new THREE.SphereGeometry(0.205 * S, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54)
    ),
    acc.sunGoldDome
  );
  mainGoldDome.scale.y = 1.14;
  mainGoldDome.position.y = 0.372 * S;
  palace.add(mainGoldDome);

  // Rotating Martell Sun-and-Spear finial crowning the central golden dome
  const sunSpearFinial = markAnimated(new THREE.Group());
  sunSpearFinial.position.y = 0.615 * S;
  palace.add(sunSpearFinial);
  const sunOrb = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.026 * S, 10, 8)),
    mats.goldLeaf
  );
  sunOrb.scale.set(1, 1, 0.42);
  sunOrb.position.y = 0.036 * S;
  sunSpearFinial.add(sunOrb);
  const sunSpear = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.004 * S, 0.005 * S, 0.13 * S, 6)),
    mats.goldLeaf
  );
  sunSpear.rotation.z = 0.52;
  sunSpear.position.y = 0.04 * S;
  sunSpearFinial.add(sunSpear);

  // Flanking Arched Side Pavilions & Slender Dornish Gold-Domed Minarets (East & West)
  const martellFlags: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    // Low arched gallery wing joining the central palace cleanly to each minaret
    const wing = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.24 * S, 0.18 * S, 0.22 * S)),
      mats.goldenLimestone
    );
    wing.position.set(side * 0.37 * S, 0.09 * S, 0.01 * S);
    palace.add(wing);

    const wingRoof = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.26 * S, 0.022 * S, 0.24 * S)),
      mats.creamLimestone
    );
    wingRoof.position.set(side * 0.37 * S, 0.19 * S, 0.01 * S);
    palace.add(wingRoof);

    addArchedWindow(
      palace,
      tracker,
      side * 0.37 * S,
      0.088 * S,
      0.124 * S,
      0,
      0.068 * S,
      0.125 * S,
      mats.redSandstone,
      mats.warmLantern
    );

    // Slender flanking Dornish minaret with balcony collar & gilded dome
    const min = new THREE.Group();
    min.position.set(side * 0.52 * S, 0, -0.02 * S);
    palace.add(min);

    const mShaft = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.072 * S, 0.088 * S, 0.38 * S, 18)),
      mats.creamLimestone
    );
    mShaft.position.y = 0.19 * S;
    min.add(mShaft);

    const mBalc = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.092 * S, 0.082 * S, 0.032 * S, 18)),
      mats.goldenLimestone
    );
    mBalc.position.y = 0.38 * S;
    min.add(mBalc);

    const mDome = shadowMesh(
      tracker.trackGeo(
        new THREE.SphereGeometry(0.076 * S, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)
      ),
      side === 1 ? acc.sunGoldDome : acc.dornishTerracottaDome
    );
    mDome.scale.y = 1.18;
    mDome.position.y = 0.396 * S;
    min.add(mDome);

    const pole = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.006 * S, 0.12 * S, 6)),
      mats.goldLeaf
    );
    pole.position.y = 0.53 * S;
    min.add(pole);

    const mFlag = createBillowingBanner(0.11 * S, 0.048 * S, acc.citrusOrange, tracker);
    mFlag.position.set(0, 0.57 * S, 0);
    min.add(mFlag);
    martellFlags.push(mFlag);
  }

  // --- Twin CRISP RECTANGULAR Mosaic-Rimmed Turquoise Reflecting Pools & Marble Fountains! ---
  const poolMat = createFlowingWaterMaterial('pool', {
    deep: 0x268ca8,
    shallow: 0x62c7da,
    foam: 0xf4faf7,
    opacity: 0.95,
  });
  const waterPlumes: THREE.Mesh[] = [];

  for (const side of [-1, 1] as const) {
    const px = side * 0.38 * S;
    const pz = -0.14 * S;
    const pw = 0.44 * S;
    const pd = 0.32 * S;
    const curbH = 0.032 * S;
    const curbT = 0.034 * S;

    // 4 crisp rectangular marble coping curbs + glazed teal Alhambra tile inlay trim
    const nsCurbGeo = tracker.trackGeo(new THREE.BoxGeometry(pw + curbT * 2, curbH, curbT));
    const ewCurbGeo = tracker.trackGeo(new THREE.BoxGeometry(curbT, curbH, pd));
    const nsTileGeo = tracker.trackGeo(new THREE.BoxGeometry(pw + curbT * 1.4, 0.008 * S, 0.014 * S));
    const ewTileGeo = tracker.trackGeo(new THREE.BoxGeometry(0.014 * S, 0.008 * S, pd));
    for (const sgn of [-1, 1] as const) {
      const ns = shadowMesh(nsCurbGeo, mats.carraraMarble, false, true);
      ns.position.set(px, courtY + curbH * 0.5, pz + sgn * (pd * 0.5 + curbT * 0.5));
      group.add(ns);

      const nsTile = shadowMesh(nsTileGeo, acc.meereenTealBrick, false, true);
      nsTile.position.set(px, courtY + curbH + 0.003 * S, pz + sgn * (pd * 0.5 + curbT * 0.5));
      group.add(nsTile);

      const ew = shadowMesh(ewCurbGeo, mats.carraraMarble, false, true);
      ew.position.set(px + sgn * (pw * 0.5 + curbT * 0.5), courtY + curbH * 0.5, pz);
      group.add(ew);

      const ewTile = shadowMesh(ewTileGeo, acc.meereenTealBrick, false, true);
      ewTile.position.set(px + sgn * (pw * 0.5 + curbT * 0.5), courtY + curbH + 0.003 * S, pz);
      group.add(ewTile);
    }

    // Rectangular shimmering cerulean-turquoise reflecting water surface
    const poolWater = markAnimated(
      new THREE.Mesh(
        tracker.trackGeo(new THREE.PlaneGeometry(pw, pd)),
        poolMat
      )
    );
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.set(px, courtY + 0.022 * S, pz);
    group.add(poolWater);

    // Carved marble tiered fountain pedestal + glistening animated water jet & graceful spray arcs
    const fProfile = [
      new THREE.Vector2(0.036 * S, 0),
      new THREE.Vector2(0.018 * S, 0.028 * S),
      new THREE.Vector2(0.052 * S, 0.062 * S),
      new THREE.Vector2(0.014 * S, 0.07 * S),
    ];
    const fountain = shadowMesh(
      tracker.trackGeo(new THREE.LatheGeometry(fProfile, 14)),
      mats.carraraMarble
    );
    fountain.position.set(px, courtY + 0.018 * S, pz);
    group.add(fountain);

    const plume = markAnimated(
      new THREE.Mesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.024 * S, 0.095 * S, 10)),
        acc.surfFoamMat
      )
    );
    plume.position.set(px, courtY + 0.122 * S, pz);
    group.add(plume);
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + Math.PI * 0.25;
      const arcCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.028 * S, 0),
        new THREE.Vector3(Math.cos(a) * 0.052 * S, 0.014 * S, Math.sin(a) * 0.052 * S),
        new THREE.Vector3(Math.cos(a) * 0.092 * S, -0.088 * S, Math.sin(a) * 0.092 * S),
      ]);
      const jetArc = new THREE.Mesh(
        tracker.trackGeo(new THREE.TubeGeometry(arcCurve, 8, 0.0055 * S, 5, false)),
        acc.surfFoamMat
      );
      plume.add(jetArc);
    }
    waterPlumes.push(plume);
  }

  // --- Lush Dark-Green Blood-Orange Citrus Groves & Swaying Date Palms Framing the Gardens ---
  const palmSpots = [
    [-1.08, -0.58, 1.06, -0.18],
    [1.1, -0.52, 1.02, 0.16],
    [-1.02, 0.28, 0.94, -0.14],
    [1.04, 0.24, 0.92, 0.15],
    [-0.56, -1.14, 0.96, -0.1],
    [0.56, -1.14, 0.94, 0.1],
  ] as const;
  for (const [px, pz, sc, lean] of palmSpots) {
    addPalmTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S, lean);
  }

  for (const [cx, cz, sc] of [
    [-0.92, -0.92, 0.92],
    [0.92, -0.88, 0.92],
  ] as const) {
    addCypressTree(group, tracker, cx * S, yAt(cx * S, cz * S) - 0.01 * S, cz * S, sc * S);
  }

  // 6 lush Dornish blood-orange citrus trees dotted with bright orange fruit specks (Plate 4 #4!)
  const orangeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.016 * S, 7, 5));
  for (const [ox, oz] of [
    [-0.94, -0.14],
    [0.94, -0.14],
    [-0.86, -0.58],
    [0.86, -0.58],
    [-0.78, 0.56],
    [0.78, 0.54],
  ] as const) {
    const oy = yAt(ox * S, oz * S) - 0.01 * S;
    const treeGroup = addBroadleafTree(group, tracker, ox * S, oy, oz * S, 0.72 * S, mats.vineyardGreen);
    for (let o = 0; o < 6; o++) {
      const a = (o / 6) * Math.PI * 2 + ox;
      const fruit = new THREE.Mesh(orangeGeo, acc.citrusOrange);
      fruit.position.set(
        Math.cos(a) * 0.105,
        0.3 + (o % 2) * 0.06,
        Math.sin(a) * 0.105
      );
      treeGroup.add(fruit);
    }
  }

  // Glazed Terracotta Amphorae Grounded Cleanly on the Dry Central Walkway (Clear of Twin Pools & Curbs!)
  addTerracottaAmphora(group, tracker, -0.088 * S, courtY, 0.04 * S, 0.82 * S, acc.dornishTerracottaDome);
  addTerracottaAmphora(group, tracker, 0.088 * S, courtY, 0.04 * S, 0.82 * S, acc.dornishTerracottaDome);
  addTerracottaAmphora(group, tracker, 0.088 * S, courtY, -0.055 * S, 0.68 * S, mats.terracottaBrick, 0.14);

  addBoulderCluster(group, tracker, -1.12 * S, yAt(-1.12 * S, 0.62 * S), 0.62 * S, mats.redSandstone, [0.1 * S, 0.068 * S, 0.052 * S]);
  addBoulderCluster(group, tracker, 0.04 * S, yAt(0.04 * S, -1.2 * S), -1.2 * S, mats.redSandstone, [0.095 * S, 0.064 * S, 0.05 * S]);

  addMidRingProps(group, 'sunspear_water_gardens', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      sunSpearFinial.rotation.y = elapsedSec * 0.55;
      martellFlags.forEach((f, idx) => {
        f.rotation.y = Math.sin(elapsedSec * 3.1 + idx * 1.4) * 0.22;
      });
      waterPlumes.forEach((p, idx) => {
        const pulse = 0.88 + 0.18 * Math.sin(elapsedSec * 6.2 + idx * 1.4);
        p.scale.set(1, pulse, 1);
      });
    },
  };
}

// ============================================================================
// 11. HILLS / BRICK (+4): `astapor_red_pyramids` — Red Brick Pyramids of Astapor
// ============================================================================

function buildAstaporRedPyramids(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_astapor_red_pyramids';

  const baseY = yAt(0, -0.44 * S) - 0.015 * S;
  addGroundedShadow(group, tracker, 0, baseY + 0.015 * S, -0.44 * S, 0.72 * S);

  // --- Stepped Octagonal Sunlit-Sandstone Plaza of Pride Plinth (Plate 4 #5 contrast!) ---
  const plazaApron = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.67 * S, 0.72 * S, 0.032 * S, 8)
    ),
    mats.creamLimestone,
    false,
    true
  );
  plazaApron.position.set(0, baseY + 0.016 * S, -0.44 * S);
  group.add(plazaApron);

  const plaza = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.62 * S, 0.66 * S, 0.08 * S, 8)
    ),
    mats.goldenLimestone
  );
  plaza.position.set(0, baseY + 0.04 * S, -0.44 * S);
  group.add(plaza);
  const plazaY = baseY + 0.08 * S;

  // --- Monumental 6-Tier Sloped Ghiscari Crimson-Brick Ziggurat ---
  const tierH = 0.115 * S;
  const pyramid = createSlopedSteppedPyramid(
    6,
    0.55 * S,
    tierH,
    [acc.astaporCrimsonBrick, mats.terracottaBrick, mats.ochreClay],
    mats.goldenLimestone,
    tracker,
    S
  );
  pyramid.position.set(0, plazaY, -0.44 * S);
  group.add(pyramid);

  // Solid full-height masonry axial southern sunlit-sandstone staircase with twin stepped balustrades (Plate 4 #5!)
  for (let s = 0; s < 10; s++) {
    const t = s / 9;
    const stepTop = 0.055 * S + t * (5.4 * tierH);
    const stepH = stepTop + 0.02 * S;
    const step = shadowMesh(
      tracker.trackGeo(
        new THREE.BoxGeometry(0.15 * S, stepH, 0.068 * S)
      ),
      s % 2 === 0 ? mats.goldenLimestone : mats.creamLimestone,
      false,
      true
    );
    step.position.set(
      0,
      plazaY - 0.02 * S + stepH * 0.5,
      -0.44 * S + (0.42 - t * 0.28) * S
    );
    group.add(step);
  }
  for (const side of [-1, 1] as const) {
    const bal = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.028 * S, 0.095 * S, 0.36 * S)),
      mats.creamLimestone
    );
    bal.position.set(side * 0.088 * S, plazaY + 0.28 * S, -0.18 * S);
    bal.rotation.x = 0.88;
    group.add(bal);
  }
  addCobblePath(
    group,
    tracker,
    [[0, 0.02 * S], [0, 0.26 * S], [0, 0.48 * S]],
    yAt,
    0.18 * S,
    acc.cobblePathMat,
    S
  );

  // --- Monumental Cast-Bronze Winged Harpy of Ghis Atop the Summit ---
  const summitY = plazaY + 6 * tierH;
  const harpyGroup = new THREE.Group();
  harpyGroup.position.set(0, summitY, -0.44 * S);
  harpyGroup.scale.setScalar(1.18);
  group.add(harpyGroup);

  // Stepped circular carved sandstone & bronze plinth
  const harpyBase = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.092 * S, 0.112 * S, 0.048 * S, 18)
    ),
    mats.redSandstone
  );
  harpyBase.position.y = 0.024 * S;
  harpyGroup.add(harpyBase);

  const harpyPlinthCap = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.074 * S, 0.086 * S, 0.024 * S, 18)
    ),
    mats.agedBronze
  );
  harpyPlinthCap.position.y = 0.058 * S;
  harpyGroup.add(harpyPlinthCap);

  // Perched eagle legs & bronze talons gripping the plinth
  for (const side of [-1, 1] as const) {
    const legGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(side * 0.024 * S, 0.068 * S, 0.012 * S), rx: 0.011 * S, ry: 0.008 * S },
          { p: new THREE.Vector3(side * 0.022 * S, 0.098 * S, -0.008 * S), rx: 0.008 * S, ry: 0.008 * S },
          { p: new THREE.Vector3(side * 0.018 * S, 0.132 * S, 0.006 * S), rx: 0.013 * S, ry: 0.013 * S },
        ],
        8
      )
    );
    harpyGroup.add(shadowMesh(legGeo, mats.agedBronze));
  }

  // Sculpted humanoid Harpy torso, arched shoulders, head & Ghiscari braided crown
  const harpyProfile = [
    new THREE.Vector2(0.006 * S, 0),
    new THREE.Vector2(0.024 * S, 0.016 * S), // hips
    new THREE.Vector2(0.016 * S, 0.048 * S), // slender waist
    new THREE.Vector2(0.028 * S, 0.086 * S), // sculpted bust & shoulders
    new THREE.Vector2(0.011 * S, 0.106 * S), // graceful neck
    new THREE.Vector2(0.02 * S, 0.128 * S), // classical head
    new THREE.Vector2(0.024 * S, 0.146 * S), // Ghiscari flaring headdress crown
    new THREE.Vector2(0.005 * S, 0.166 * S),
  ];
  const harpyBody = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(harpyProfile, 16)),
    mats.agedBronze
  );
  harpyBody.position.set(0, 0.118 * S, 0.004 * S);
  harpyGroup.add(harpyBody);

  // Sweeping sculpted multi-feathered bat/eagle wings in gilded cast bronze (positive-determinant left & right!)
  for (const side of [-1, 1] as const) {
    const hwShape = new THREE.Shape();
    if (side === 1) {
      hwShape.moveTo(0.014 * S, 0.185 * S);
      hwShape.quadraticCurveTo(0.072 * S, 0.278 * S, 0.165 * S, 0.248 * S);
      hwShape.lineTo(0.148 * S, 0.218 * S);
      hwShape.lineTo(0.158 * S, 0.204 * S);
      hwShape.lineTo(0.126 * S, 0.184 * S);
      hwShape.lineTo(0.132 * S, 0.17 * S);
      hwShape.quadraticCurveTo(0.078 * S, 0.152 * S, 0.018 * S, 0.144 * S);
    } else {
      hwShape.moveTo(-0.018 * S, 0.144 * S);
      hwShape.quadraticCurveTo(-0.078 * S, 0.152 * S, -0.132 * S, 0.17 * S);
      hwShape.lineTo(-0.126 * S, 0.184 * S);
      hwShape.lineTo(-0.158 * S, 0.204 * S);
      hwShape.lineTo(-0.148 * S, 0.218 * S);
      hwShape.lineTo(-0.165 * S, 0.248 * S);
      hwShape.quadraticCurveTo(-0.072 * S, 0.278 * S, -0.014 * S, 0.185 * S);
    }
    hwShape.closePath();
    const hwGeo = tracker.trackGeo(
      new THREE.ExtrudeGeometry(hwShape, {
        depth: 0.012 * S,
        bevelEnabled: true,
        bevelSize: 0.003 * S,
        bevelThickness: 0.003 * S,
        bevelSegments: 2,
      })
    );
    hwGeo.translate(0, 0, -0.006 * S);
    const wing = shadowMesh(hwGeo, mats.goldLeaf);
    wing.rotation.y = -side * 0.28;
    wing.position.set(0, 0, -0.012 * S);
    harpyGroup.add(wing);
  }

  // Iconic Ghiscari curved barbed scorpion tail arching behind the Harpy
  const scorpionTailGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(0, 0.135 * S, -0.014 * S), rx: 0.01 * S, ry: 0.01 * S },
        { p: new THREE.Vector3(0, 0.155 * S, -0.056 * S), rx: 0.0085 * S, ry: 0.0085 * S },
        { p: new THREE.Vector3(0, 0.215 * S, -0.072 * S), rx: 0.007 * S, ry: 0.007 * S },
        { p: new THREE.Vector3(0, 0.262 * S, -0.044 * S), rx: 0.006 * S, ry: 0.006 * S },
        { p: new THREE.Vector3(0, 0.268 * S, -0.016 * S), rx: 0.002 * S, ry: 0.002 * S },
      ],
      8,
      new THREE.Vector3(1, 0, 0)
    )
  );
  harpyGroup.add(shadowMesh(scorpionTailGeo, mats.agedBronze));

  // --- Cleanly Separated Eastern 4-Tier Secondary Pyramidion ---
  const secY = yAt(0.86 * S, -0.54 * S) - 0.012 * S;
  addGroundedShadow(group, tracker, 0.86 * S, secY + 0.012 * S, -0.54 * S, 0.3 * S);
  const eastPyr = createSlopedSteppedPyramid(
    4,
    0.26 * S,
    0.082 * S,
    [mats.terracottaBrick, acc.astaporCrimsonBrick],
    mats.ochreClay,
    tracker,
    S
  );
  eastPyr.position.set(0.86 * S, secY, -0.54 * S);
  group.add(eastPyr);

  // --- Twin Flickering Ghiscari Fire-Braziers & Flanking Carved Obelisks ---
  const flames: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const bx = side * 0.22 * S;
    const bz = 0.14 * S;
    const by = yAt(bx, bz);
    addGroundedShadow(group, tracker, bx, by, bz, 0.085 * S);

    const ped = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.038 * S, 0.052 * S, 0.11 * S, 6)
      ),
      mats.redSandstone
    );
    ped.position.set(bx, by + 0.055 * S, bz);
    group.add(ped);

    const bowl = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.052 * S, 0.032 * S, 0.032 * S, 8)
      ),
      mats.agedBronze
    );
    bowl.position.set(bx, by + 0.125 * S, bz);
    group.add(bowl);

    const flame = markAnimated(
      new THREE.Mesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.028 * S, 0.082 * S, 6)),
        mats.magmaGlow
      )
    );
    flame.position.set(bx, by + 0.172 * S, bz);
    group.add(flame);
    flames.push(flame);

    // Carved sandstone plaza obelisks cleanly outboard
    const ox = side * 0.56 * S;
    const oz = 0.12 * S;
    const oy = yAt(ox, oz);
    addGroundedShadow(group, tracker, ox, oy, oz, 0.09 * S);
    const obShaft = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.028 * S, 0.05 * S, 0.28 * S, 4)
      ),
      mats.redSandstone
    );
    obShaft.rotation.y = Math.PI / 4;
    obShaft.position.set(ox, oy + 0.14 * S, oz);
    group.add(obShaft);

    const obTip = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.028 * S, 0.055 * S, 4)),
      mats.goldLeaf
    );
    obTip.rotation.y = Math.PI / 4;
    obTip.position.set(ox, oy + 0.308 * S, oz);
    group.add(obTip);
  }

  // --- Plaza of Pride Sunlit Pale-Sandstone Colonnade Arcs, Tiered Ghiscari Houses/Barracks & Palm Avenues ---
  addColonnadeArc(group, tracker, 0, -0.44 * S, 0.86 * S, Math.PI * 0.72, Math.PI * 1.18, 5, 0.19 * S, yAt, acc.bleachedBoneStone, S);
  addColonnadeArc(group, tracker, 0, -0.44 * S, 0.88 * S, -Math.PI * 0.22, Math.PI * 0.24, 5, 0.19 * S, yAt, acc.bleachedBoneStone, S);

  // 6 Tiered Flat-Roofed Ghiscari Crimson-Brick Houses & Unsullied Barracks Filling the Apron
  for (const [hx, hz, hw, hd, hh, rotY, wMat, tMat] of [
    [-0.98, 0.04, 0.24, 0.2, 0.16, 0.28, acc.astaporCrimsonBrick, mats.redSandstone],
    [-0.92, 0.44, 0.22, 0.18, 0.14, 0.55, mats.terracottaBrick, mats.ochreClay],
    [-0.58, 0.78, 0.22, 0.17, 0.13, -0.3, acc.astaporCrimsonBrick, mats.redSandstone],
    [0.98, 0.04, 0.24, 0.19, 0.16, -0.32, mats.terracottaBrick, mats.redSandstone],
    [0.88, 0.48, 0.22, 0.18, 0.14, -0.58, acc.astaporCrimsonBrick, mats.ochreClay],
    [0.58, 0.8, 0.21, 0.16, 0.13, 0.25, mats.terracottaBrick, mats.redSandstone],
  ] as const) {
    addFlatRoofGhiscariHouse(group, tracker, hx * S, yAt(hx * S, hz * S), hz * S, hw * S, hd * S, hh * S, rotY, wMat, tMat, S);
  }

  // Flanking Stepped Sandstone Garden & Plaza Walls (Cleanly Clear of Barracks & Brick Stacks!)
  addDryStoneWall(group, tracker, [[-0.64 * S, 0.22 * S], [-0.4 * S, 0.34 * S]], yAt, 0.075 * S, 0.042 * S, mats.redSandstone, S);
  addDryStoneWall(group, tracker, [[0.62 * S, 0.24 * S], [0.4 * S, 0.34 * S]], yAt, 0.075 * S, 0.042 * S, mats.redSandstone, S);

  // Brickworks Yard, Neat Stacked Crimson Bricks, Ceremonial Palm Avenue & Faceted Sandstone Outcrops
  addBrickStack(group, tracker, -0.78 * S, yAt(-0.78 * S, -0.22 * S), -0.22 * S, 0.3, S, acc.astaporCrimsonBrick);
  addBrickStack(group, tracker, -0.68 * S, yAt(-0.68 * S, 0.44 * S), 0.44 * S, -0.25, S, mats.terracottaBrick);
  addBrickStack(group, tracker, 0.74 * S, yAt(0.74 * S, 0.12 * S), 0.12 * S, 0.55, S, acc.astaporCrimsonBrick);

  for (const [px, pz, sc, lean] of [
    [-0.98, -0.54, 0.96, -0.16],
    [1.08, -0.28, 0.92, 0.15],
    [-1.12, 0.26, 0.88, -0.14],
    [1.1, 0.26, 0.88, 0.14],
    [-0.36, -1.16, 0.94, -0.08],
    [0.36, -1.16, 0.94, 0.08],
    [-0.76, 0.72, 0.84, -0.12],
    [0.74, 0.74, 0.84, 0.12],
  ] as const) {
    addPalmTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S, lean);
  }

  addBoulderCluster(group, tracker, 0.72 * S, yAt(0.72 * S, -1.06 * S), -1.06 * S, mats.redSandstone, [0.11 * S, 0.075 * S, 0.056 * S]);
  addBoulderCluster(group, tracker, -0.78 * S, yAt(-0.78 * S, -1.0 * S), -1.0 * S, mats.ochreClay, [0.105 * S, 0.07 * S, 0.052 * S]);
  addBoulderCluster(group, tracker, 0.0 * S, yAt(0, -1.24 * S), -1.24 * S, mats.redSandstone, [0.11 * S, 0.072 * S]);

  addMidRingProps(group, 'astapor_red_pyramids', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      flames.forEach((f, idx) => {
        const s = 0.85 + 0.25 * Math.sin(elapsedSec * 7.8 + idx * 2.1);
        f.scale.set(1, s, 1);
      });
    },
  };
}

// ============================================================================
// 12. HILLS / BRICK (+4): `meereen_great_pyramid` — Great Pyramid of Meereen
// ============================================================================

function buildMeereenGreatPyramid(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_meereen_great_pyramid';

  // --- Sculpted Faceted Ochre-Clay Bluff Foundation (Angular Rock Crag, Zero Pancakes!) ---
  const bluffBaseY = yAt(0, -0.5 * S) - 0.02 * S;
  const bluff = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.64 * S, 0.78 * S, 0.18 * S, 18)
    ),
    mats.ochreClay
  );
  bluff.position.set(0, bluffBaseY + 0.09 * S, -0.5 * S);
  group.add(bluff);

  const bluffTopY = bluffBaseY + 0.18 * S;

  // Glazed turquoise-tile bluff cornice collar & twin terraced Hanging Garden planters (Plate 4 #6!)
  const bluffTrim = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.652 * S, 0.668 * S, 0.024 * S, 18)),
    acc.meereenTealBrick,
    false,
    true
  );
  bluffTrim.position.set(0, bluffTopY - 0.012 * S, -0.5 * S);
  group.add(bluffTrim);

  for (const side of [-1, 1] as const) {
    const gx = side * 0.49 * S;
    const gz = -0.22 * S;
    const planter = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.16 * S, 0.056 * S, 0.16 * S)),
      acc.meereenTealBrick
    );
    planter.position.set(gx, bluffTopY + 0.028 * S, gz);
    group.add(planter);
    addOrganicShrub(group, tracker, gx, bluffTopY + 0.052 * S, gz, 0.76 * S, acc.oliveLeaf, mats.blossomGold);
  }

  // Grounded stepped sandstone buttress piers anchoring the bluff face (ZERO floating tubes!)
  for (let b = -2; b <= 2; b++) {
    const a = b * 0.42 + Math.PI * 0.5;
    const bx = Math.cos(a) * 0.68 * S;
    const bz = -0.5 * S + Math.sin(a) * 0.68 * S;
    const pier = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.042 * S, 0.058 * S, 0.2 * S, 6)
      ),
      mats.goldenLimestone
    );
    pier.position.set(bx, bluffBaseY + 0.1 * S, bz);
    group.add(pier);
  }

  // --- Soaring 8-Tier Polychrome Great Pyramid of Meereen ---
  const tierH = 0.098 * S;
  const greatPyr = createSlopedSteppedPyramid(
    8,
    0.58 * S,
    tierH,
    [
      mats.ochreClay,
      mats.terracottaBrick,
      acc.meereenTealBrick,
      mats.goldenLimestone,
    ],
    mats.creamLimestone,
    tracker,
    S
  );
  greatPyr.position.set(0, bluffTopY, -0.5 * S);
  group.add(greatPyr);

  // Monumental Ceremonial Central Stairway Ascending All 8 Polychrome Tiers (Concept Plate 4 #6!)
  for (let s = 0; s < 12; s++) {
    const t = s / 11;
    const stepTop = 0.055 * S + t * (7.2 * tierH);
    const stepH = stepTop + 0.02 * S;
    const step = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.135 * S, stepH, 0.062 * S)),
      mats.goldenLimestone,
      false,
      true
    );
    step.position.set(
      0,
      bluffTopY - 0.02 * S + stepH * 0.5,
      -0.5 * S + (0.45 - t * 0.34) * S
    );
    group.add(step);
  }
  // Striped Meereenese Silk Market Awnings & Cobbled Terrace Approach
  addStripedMarketStall(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.34 * S), 0.34 * S, 0.35, acc.meereenTealBrick, mats.sailCanvas, S * 0.92);
  addStripedMarketStall(group, tracker, 0.36 * S, yAt(0.36 * S, 0.34 * S), 0.34 * S, -0.32, mats.crimsonCloth, mats.goldCloth, S * 0.92);
  addCobblePath(
    group,
    tracker,
    [[0, 0.06 * S], [0, 0.32 * S], [-0.04 * S, 0.52 * S]],
    yAt,
    0.16 * S,
    acc.cobblePathMat,
    S
  );

  // Octagonal Summit Royal Aerie & Projecting Crimson Banners (Cleanly Clear of Pyramid Tiers!)
  const summitY = bluffTopY + 8 * tierH;
  const aerie = new THREE.Group();
  aerie.position.set(0, summitY, -0.5 * S);
  group.add(aerie);

  const summitCollar = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.148 * S, 0.168 * S, 0.028 * S, 8)),
    mats.creamLimestone
  );
  summitCollar.position.y = 0.014 * S;
  aerie.add(summitCollar);

  const aerieBody = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.105 * S, 0.122 * S, 0.125 * S, 8)
    ),
    mats.creamLimestone
  );
  aerieBody.position.y = 0.062 * S;
  aerie.add(aerieBody);

  addArchedWindow(aerie, tracker, 0, 0.064 * S, 0.112 * S, 0, 0.04 * S, 0.066 * S, mats.goldenLimestone, mats.warmLantern);

  const aerieDome = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.128 * S, 0.1 * S, 8)),
    mats.agedBronze
  );
  aerieDome.position.y = 0.175 * S;
  aerie.add(aerieDome);

  const crownSpire = shadowMesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.028 * S, 0)),
    mats.goldLeaf
  );
  crownSpire.position.y = 0.24 * S;
  aerie.add(crownSpire);

  const banners: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const arm = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.006 * S, 0.006 * S, 0.11 * S, 5)
      ),
      mats.goldLeaf
    );
    arm.rotation.x = Math.PI / 2;
    arm.position.set(side * 0.095 * S, 0.095 * S, 0.08 * S);
    aerie.add(arm);

    const banner = createBillowingBanner(0.14 * S, 0.06 * S, mats.crimsonCloth, tracker);
    banner.position.set(side * 0.095 * S, 0.095 * S, 0.13 * S);
    banner.rotation.y = Math.PI * 0.5;
    aerie.add(banner);
    banners.push(banner);
  }

  // --- Cleanly Separated Western 4-Tier Pyramid ---
  const westY = yAt(-0.88 * S, -0.5 * S) - 0.012 * S;
  addGroundedShadow(group, tracker, -0.88 * S, westY + 0.012 * S, -0.5 * S, 0.28 * S);
  const westPyr = createSlopedSteppedPyramid(
    4,
    0.24 * S,
    0.078 * S,
    [mats.terracottaBrick, acc.meereenTealBrick],
    mats.goldenLimestone,
    tracker,
    S
  );
  westPyr.position.set(-0.88 * S, westY, -0.5 * S);
  group.add(westPyr);

  // --- Twin Architectural Beehive Brick Kilns with Flue Chimneys & Pulsing Ember Mouths ---
  const kilnGlows: THREE.Mesh[] = [];
  for (const [kx, kz, sc] of [
    [0.86, -0.06, 1.0],
    [0.98, 0.26, 0.88],
  ] as const) {
    const ky = yAt(kx * S, kz * S) - 0.01 * S;
    addGroundedShadow(group, tracker, kx * S, ky + 0.01 * S, kz * S, 0.16 * sc * S);
    const kiln = new THREE.Group();
    kiln.position.set(kx * S, ky, kz * S);
    group.add(kiln);

    const kilnBody = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.095 * sc * S, 0.135 * sc * S, 0.15 * sc * S, 18)
      ),
      mats.terracottaBrick
    );
    kilnBody.position.y = 0.075 * sc * S;
    kiln.add(kilnBody);

    const flue = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.042 * sc * S, 0.088 * sc * S, 0.11 * sc * S, 18)
      ),
      acc.astaporCrimsonBrick
    );
    flue.position.y = 0.2 * sc * S;
    kiln.add(flue);

    const ember = markAnimated(
      new THREE.Mesh(
        tracker.trackGeo(new THREE.CircleGeometry(0.042 * sc * S, 8)),
        mats.magmaGlow
      )
    );
    ember.position.set(-0.118 * sc * S, 0.056 * sc * S, 0.04 * sc * S);
    ember.rotation.y = -Math.PI * 0.42;
    kiln.add(ember);
    kilnGlows.push(ember);
  }

  // Tiered Ghiscari Brick Townhouses, Brick Stacks, Date Palms & Angular Ochre Clay Outcrops
  for (const [hx, hz, hw, hd, hh, rotY, wMat] of [
    [-0.98, 0.36, 0.21, 0.17, 0.14, 0.35, mats.terracottaBrick],
    [-0.62, 0.78, 0.2, 0.16, 0.13, -0.25, acc.meereenTealBrick],
    [0.64, 0.78, 0.21, 0.16, 0.14, 0.22, mats.ochreClay],
    [0.98, -0.42, 0.2, 0.17, 0.15, -0.45, mats.terracottaBrick],
  ] as const) {
    addFlatRoofGhiscariHouse(group, tracker, hx * S, yAt(hx * S, hz * S), hz * S, hw * S, hd * S, hh * S, rotY, wMat, mats.goldenLimestone, S);
  }
  addBrickStack(group, tracker, 0.62 * S, yAt(0.62 * S, 0.24 * S), 0.24 * S, 0.35, S, acc.meereenTealBrick);
  addBrickStack(group, tracker, -0.78 * S, yAt(-0.78 * S, 0.26 * S), 0.26 * S, -0.3, S, mats.terracottaBrick);

  addPalmTree(group, tracker, 0.94 * S, yAt(0.94 * S, -0.68 * S) - 0.01 * S, -0.68 * S, 0.96 * S, 0.16);
  addPalmTree(group, tracker, -1.08 * S, yAt(-1.08 * S, 0.06 * S) - 0.01 * S, 0.06 * S, 0.9 * S, -0.15);
  addPalmTree(group, tracker, -0.82 * S, yAt(-0.82 * S, 0.62 * S) - 0.01 * S, 0.62 * S, 0.84 * S, -0.12);
  addPalmTree(group, tracker, 0.88 * S, yAt(0.88 * S, 0.6 * S) - 0.01 * S, 0.6 * S, 0.86 * S, 0.12);
  addPalmTree(group, tracker, 0.06 * S, yAt(0.06 * S, -1.24 * S) - 0.01 * S, -1.24 * S, 0.92 * S, 0.06);

  addBoulderCluster(group, tracker, 0.72 * S, yAt(0.72 * S, -1.04 * S), -1.04 * S, mats.ochreClay, [0.102 * S, 0.07 * S, 0.054 * S]);
  addBoulderCluster(group, tracker, -0.62 * S, yAt(-0.62 * S, -1.08 * S), -1.08 * S, mats.redSandstone, [0.095 * S, 0.064 * S, 0.05 * S]);

  addMidRingProps(group, 'meereen_great_pyramid', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      banners.forEach((b, idx) => {
        b.rotation.y = Math.PI * 0.5 + Math.sin(elapsedSec * 3.1 + idx * 1.1) * 0.22;
      });
      kilnGlows.forEach((g, idx) => {
        const s = 0.88 + 0.18 * Math.sin(elapsedSec * 5.8 + idx * 1.9);
        g.scale.setScalar(s);
      });
    },
  };
}

// ============================================================================
// 13. HILLS / BRICK (+4): `red_keep_crimson_cliffs` — Maegor's Holdfast & Bay
// ============================================================================

function buildRedKeepCrimsonCliffs(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_red_keep_crimson_cliffs';

  // --- Real GPU-Animated Flowing Blackwater Bay Eastern Cove! ---
  // Sample terrain across the eastern cove footprint so the sapphire water sits cleanly above terrain
  let maxCoveTerrainY = -Infinity;
  for (let gx = 0.52; gx <= 1.38; gx += 0.22) {
    for (let gz = -0.82; gz <= 0.66; gz += 0.24) {
      if (Math.hypot(gx, gz) <= 1.54) {
        maxCoveTerrainY = Math.max(maxCoveTerrainY, yAt(gx * S, gz * S));
      }
    }
  }
  const waterY = maxCoveTerrainY + 0.022 * S;

  // Note: rotation.x = -Math.PI/2 points normal UP (+Y) and maps shape (x, y) -> world (x, -y)
  const coveShape = new THREE.Shape();
  coveShape.moveTo(0.54 * S, 0.92 * S);
  coveShape.quadraticCurveTo(0.92 * S, 1.08 * S, 1.24 * S, 0.78 * S);
  coveShape.quadraticCurveTo(1.5 * S, 0.12 * S, 1.32 * S, -0.48 * S);
  coveShape.quadraticCurveTo(0.92 * S, -0.94 * S, 0.58 * S, -0.58 * S);
  coveShape.quadraticCurveTo(0.46 * S, 0.18 * S, 0.54 * S, 0.92 * S);

  const coveWater = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.ShapeGeometry(coveShape, 20)),
      createFlowingWaterMaterial('cove', {
        deep: 0x267591,
        shallow: 0x5cb2c8,
        foam: 0xf4faf7,
        opacity: 0.96,
      })
    )
  );
  coveWater.rotation.x = -Math.PI / 2;
  coveWater.position.y = waterY;
  group.add(coveWater);

  // Crisp painted cream-white watercolor surf foam lapping along the visible Blackwater Bay shoreline
  const surfFoam = addPaintedSurfFoam(
    group,
    tracker,
    [[0.58 * S, -0.78 * S], [0.54 * S, -0.22 * S], [0.62 * S, 0.44 * S]],
    waterY,
    S
  );

  // Grounded Timber Wharf Pier with Wooden Cargo Crates below the Cliffside Supply Crane (Concept Plate 4 #7!)
  const rkPier = new THREE.Group();
  rkPier.position.set(0.62 * S, waterY + 0.03 * S, -0.34 * S);
  group.add(rkPier);
  const rkPlankGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28 * S, 0.016 * S, 0.036 * S));
  for (let p = -2; p <= 2; p++) {
    const pl = shadowMesh(rkPlankGeo, mats.oakTimber, false, true);
    pl.position.set(0, 0, p * 0.042 * S);
    rkPier.add(pl);
  }
  const rkPileGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.013 * S, 0.015 * S, 0.16 * S, 6));
  for (const px of [-0.11, 0.11]) {
    for (const pz of [-0.085, 0.085]) {
      const pile = shadowMesh(rkPileGeo, mats.darkTimber);
      pile.position.set(px * S, -0.065 * S, pz * S);
      rkPier.add(pile);
    }
  }
  const rkCrate = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.052 * S, 0.042 * S, 0.052 * S)),
    mats.darkTimber
  );
  rkCrate.position.set(-0.04 * S, 0.028 * S, -0.02 * S);
  rkPier.add(rkCrate);
  // Miniature wooden wharf swivel loading derrick beside the pier crate
  const pierPost = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.009 * S, 0.012 * S, 0.16 * S, 6)),
    mats.darkTimber
  );
  pierPost.position.set(0.06 * S, 0.08 * S, 0.03 * S);
  rkPier.add(pierPost);
  const pierBoom = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.007 * S, 0.009 * S, 0.13 * S, 6)),
    mats.oakTimber
  );
  pierBoom.rotation.z = -0.92;
  pierBoom.position.set(0.11 * S, 0.135 * S, 0.03 * S);
  rkPier.add(pierBoom);
  const rkSmoke = addChimneySmokePuffs(
    group,
    tracker,
    -0.96 * S,
    yAt(-0.96 * S, 0.26 * S) + 0.28 * S,
    0.26 * S,
    S,
    0.85
  );

  // Sculpted rust-red shoreline rocks deeply rooted along the western Blackwater Bay bank
  addBoulderCluster(group, tracker, 0.44 * S, yAt(0.44 * S, -0.72 * S) - 0.025 * S, -0.72 * S, mats.redSandstone, [0.11 * S, 0.075 * S, 0.055 * S]);
  addBoulderCluster(group, tracker, 0.44 * S, yAt(0.44 * S, 0.32 * S) - 0.025 * S, 0.32 * S, mats.redSandstone, [0.105 * S, 0.072 * S, 0.052 * S]);

  // --- Sculpted Rust-Red & Sunlit Ochre-Sandstone Stratified Coastal Cliff Bluffs ---
  const cliffBaseY = yAt(-0.34 * S, -0.44 * S) - 0.02 * S;
  const mainBluff = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.48 * S, 0.62 * S, 0.24 * S, 18)
    ),
    mats.redSandstone
  );
  mainBluff.position.set(-0.34 * S, cliffBaseY + 0.12 * S, -0.44 * S);
  group.add(mainBluff);

  for (const [syOff, rTop, rBot, mat] of [
    [0.075, 0.585, 0.612, mats.ochreClay],
    [0.165, 0.525, 0.555, mats.goldenLimestone],
  ] as const) {
    const strata = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(rTop * S, rBot * S, 0.036 * S, 18)),
      mat,
      false,
      true
    );
    strata.position.set(-0.34 * S, cliffBaseY + syOff * S, -0.44 * S);
    group.add(strata);
  }

  // Angular faceted crimson cliff buttresses & well-spaced offshore sea-stacks clear of the sailboat
  for (const [rx, rz, rr, rh] of [
    [0.24, -0.58, 0.18, 0.28],
    [0.2, -0.14, 0.17, 0.24],
    [-0.86, -0.66, 0.2, 0.3],
    [1.14, -0.46, 0.12, 0.22],
    [1.06, 0.44, 0.11, 0.18],
  ] as const) {
    addFacetedCrag(
      group,
      rx * S,
      yAt(rx * S, rz * S) - 0.02 * S,
      rz * S,
      rr * S,
      rh * S,
      mats.redSandstone,
      tracker,
      `rk_${rx}_${rz}`,
      0.24
    );
  }

  // --- Maegor's Holdfast & Red Keep Pale-Red Curtain Walls + 4 Drum Towers ---
  const keepBaseY = cliffBaseY + 0.24 * S;
  const keep = new THREE.Group();
  keep.position.set(-0.34 * S, keepBaseY, -0.44 * S);
  group.add(keep);

  const curtain = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.35 * S, 0.39 * S, 0.22 * S, 8)
    ),
    acc.redKeepStone
  );
  curtain.position.y = 0.11 * S;
  keep.add(curtain);
  addTowerCrenellations(keep, tracker, 0.355 * S, 0.22 * S, 12, acc.redKeepStone, S * 0.72);

  // Central Tall Octagonal Maegor's Keep Citadel
  const holdfast = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.18 * S, 0.205 * S, 0.52 * S, 8)
    ),
    acc.redKeepStone
  );
  holdfast.position.y = 0.26 * S;
  keep.add(holdfast);
  addTowerCrenellations(keep, tracker, 0.185 * S, 0.52 * S, 8, acc.redKeepStone, S * 0.72);

  const keepRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.2 * S, 0.18 * S, 8)),
    acc.redKeepSlateCap
  );
  keepRoof.position.y = 0.61 * S;
  keep.add(keepRoof);

  addArchedWindow(keep, tracker, 0, 0.36 * S, 0.195 * S, 0, 0.042 * S, 0.075 * S, mats.redSandstone, mats.warmLantern);
  addArchedWindow(keep, tracker, 0, 0.12 * S, 0.368 * S, 0, 0.074 * S, 0.115 * S, mats.redSandstone, mats.darkTimber);

  // 4 Cleanly Projecting Crenellated Corner Drum Towers
  const drumOffsets = [
    [-0.29, -0.22, 0.38],
    [0.29, -0.22, 0.4],
    [-0.29, 0.22, 0.36],
    [0.29, 0.22, 0.38],
  ] as const;
  const drumPennants: THREE.Mesh[] = [];
  for (const [dx, dz, dh] of drumOffsets) {
    const drum = new THREE.Group();
    drum.position.set(dx * S, 0, dz * S);
    keep.add(drum);

    const shaft = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.08 * S, 0.092 * S, dh * S, 18)
      ),
      acc.redKeepStone
    );
    shaft.position.y = dh * 0.5 * S;
    drum.add(shaft);

    const cap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.1 * S, 0.14 * S, 18)),
      acc.redKeepSlateCap
    );
    cap.position.y = (dh + 0.07) * S;
    drum.add(cap);

    addArchedWindow(drum, tracker, 0, dh * 0.68 * S, 0.086 * S, 0, 0.026 * S, 0.052 * S, mats.redSandstone, mats.warmLantern);

    if (dz > 0) {
      const pStaff = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.004 * S, 0.005 * S, 0.12 * S, 5)),
        mats.goldLeaf
      );
      pStaff.position.y = (dh + 0.19) * S;
      drum.add(pStaff);
      const dFlag = createBillowingBanner(0.1 * S, 0.042 * S, mats.goldCloth, tracker);
      dFlag.position.set(0, (dh + 0.23) * S, 0);
      drum.add(dFlag);
      drumPennants.push(dFlag);
    }
  }

  const flagPole = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.008 * S, 0.01 * S, 0.22 * S, 5)
    ),
    mats.goldLeaf
  );
  flagPole.position.y = 0.78 * S;
  keep.add(flagPole);

  const royalBanner = createBillowingBanner(0.17 * S, 0.075 * S, mats.crimsonCloth, tracker);
  royalBanner.position.set(0, 0.85 * S, 0);
  keep.add(royalBanner);

  // --- Vaulted Stone Dry-Moat Bridge Approaching the Southwest Keep Gate ---
  addBridgeBetween(
    group,
    tracker,
    new THREE.Vector3(-0.68 * S, yAt(-0.68 * S, 0.2 * S), 0.2 * S),
    new THREE.Vector3(-0.42 * S, cliffBaseY + 0.16 * S, -0.1 * S),
    0.13 * S,
    0.09 * S,
    acc.redKeepStone,
    S
  );

  // Unified Grounded Cliffside Timber Supply Crane Overlooking Blackwater Bay
  const craneY = yAt(0.28 * S, -0.38 * S) - 0.015 * S;
  const crane = new THREE.Group();
  crane.position.set(0.28 * S, craneY, -0.38 * S);
  group.add(crane);

  const cranePost = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.016 * S, 0.022 * S, 0.28 * S, 6)
    ),
    mats.darkTimber
  );
  cranePost.position.y = 0.14 * S;
  crane.add(cranePost);

  const craneArm = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.011 * S, 0.014 * S, 0.24 * S, 6)
    ),
    mats.oakTimber
  );
  craneArm.rotation.z = -1.05;
  craneArm.position.set(0.095 * S, 0.24 * S, 0);
  crane.add(craneArm);

  const craneBrace = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.009 * S, 0.01 * S, 0.13 * S, 5)
    ),
    mats.oakTimber
  );
  craneBrace.rotation.z = -0.65;
  craneBrace.position.set(0.048 * S, 0.185 * S, 0);
  crane.add(craneBrace);

  // --- Tiered King's Landing Red-Roofed Townhouses Cleanly Spaced Around Aegon's High Hill ---
  const klHouses = [
    [-1.08, -0.22, 0.25, 0.17, 0.14, 0.24],
    [-1.04, 0.26, 0.24, 0.17, 0.13, 0.52],
    [-0.78, 0.72, 0.24, 0.17, 0.13, -0.24],
    [-0.42, 0.36, 0.22, 0.16, 0.12, 0.18],
    [0.2, 0.22, 0.22, 0.16, 0.14, -0.42],
    [0.32, -0.1, 0.22, 0.16, 0.13, -0.18],
    [-0.96, -0.92, 0.23, 0.17, 0.14, 0.35],
    [-0.22, -1.14, 0.24, 0.17, 0.14, -0.1],
  ] as const;
  for (const [hx, hz, hw, hd, hh, rotY] of klHouses) {
    const hy = yAt(hx * S, hz * S) - 0.01 * S;
    addGroundedShadow(group, tracker, hx * S, hy + 0.01 * S, hz * S, hw * 0.82 * S);
    const townHouse = createGabledHall(
      hw * S,
      hd * S,
      hh * S,
      0.1 * S,
      mats.redSandstone,
      mats.creamLimestone,
      acc.redKeepSlateCap,
      tracker,
      S,
      { warmWindows: 1, archedDoor: false }
    );
    townHouse.position.set(hx * S, hy, hz * S);
    townHouse.rotation.y = rotY;
    group.add(townHouse);
  }

  // Stepped Crimson Rampart Curtain Walls Cleanly Terracing Between Townhouses (ZERO House Clipping!)
  addDryStoneWall(
    group,
    tracker,
    [[-1.12 * S, 0.02 * S], [-0.88 * S, 0.04 * S]],
    yAt,
    0.092 * S,
    0.048 * S,
    acc.redKeepStone,
    S
  );
  addDryStoneWall(
    group,
    tracker,
    [[-0.86 * S, 0.42 * S], [-0.62 * S, 0.5 * S]],
    yAt,
    0.092 * S,
    0.048 * S,
    acc.redKeepStone,
    S
  );
  addDryStoneWall(
    group,
    tracker,
    [[0.12 * S, 0.52 * S], [0.42 * S, 0.44 * S]],
    yAt,
    0.088 * S,
    0.046 * S,
    acc.redKeepStone,
    S
  );

  // Gently Rocking Blackwater Bay Merchant Sailboat Floating on the Visible Sapphire Cove!
  const bayBoatBaseY = waterY + 0.024 * S;
  const baySailboat = createOrganicBoat(0.32 * S, 0.115 * S, tracker, S, {
    sailMat: mats.sailCanvas,
  });
  baySailboat.position.set(0.96 * S, bayBoatBaseY, 0.04 * S);
  baySailboat.rotation.y = -0.35;
  group.add(baySailboat);

  addBrickStack(group, tracker, -0.84 * S, yAt(-0.84 * S, -0.34 * S), -0.34 * S, 0.4, S, acc.redKeepStone);
  addBrickStack(group, tracker, 0.04 * S, yAt(0.04 * S, -0.02 * S), -0.02 * S, -0.2, S, mats.terracottaBrick);
  addCypressTree(group, tracker, -1.16 * S, yAt(-1.16 * S, -0.52 * S) - 0.01 * S, -0.52 * S, 0.94 * S);
  addCypressTree(group, tracker, -1.14 * S, yAt(-1.14 * S, 0.44 * S) - 0.01 * S, 0.44 * S, 0.88 * S);
  addCypressTree(group, tracker, 0.24 * S, yAt(0.24 * S, -0.96 * S) - 0.01 * S, -0.96 * S, 0.92 * S);
  addPineTree(group, tracker, -0.96 * S, yAt(-0.96 * S, 0.62 * S) - 0.01 * S, 0.62 * S, 0.86 * S);
  addPineTree(group, tracker, 0.62 * S, yAt(0.62 * S, 0.84 * S) - 0.01 * S, 0.84 * S, 0.82 * S);

  addMidRingProps(group, 'red_keep_crimson_cliffs', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      royalBanner.rotation.y = Math.sin(elapsedSec * 3.0) * 0.24;
      drumPennants.forEach((f, idx) => {
        f.rotation.y = Math.sin(elapsedSec * 3.4 + idx * 1.3) * 0.24;
      });
      surfFoam.position.x = Math.sin(elapsedSec * 1.9) * 0.014 * S;
      baySailboat.rotation.z = Math.sin(elapsedSec * 2.15) * 0.065;
      baySailboat.position.y = bayBoatBaseY + Math.sin(elapsedSec * 1.8) * 0.006 * S;
      rkSmoke.position.y = yAt(-0.96 * S, 0.26 * S) + 0.28 * S + Math.sin(elapsedSec * 1.4) * 0.015 * S;
    },
  };
}

// ============================================================================
// 14. MOUNTAINS / ORE (+4): `the_wall_castle_black` — Weta-Workshop Rework (#73/#74)
// ============================================================================

function buildTheWallCastleBlack(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_the_wall_castle_black';

  const wallBaseY = yAt(0, -0.78 * S) - 0.02 * S;
  const wallHeight = 1.06 * S;
  const wallTopY = wallBaseY + wallHeight;

  // --- 1. SCULPTED, JAGGED, STRATIFIED CERULEAN GLACIER-ICE WALL (Concept Plate 5 #4 — ZERO Rectangular Cake Block!) ---
  // Interior irregular glacier spine core (narrower than outer buttresses so ZERO flat box edges show!)
  const wallCoreGeo = tracker.trackGeo(
    displaceGeometry(
      new THREE.BoxGeometry(1.74 * S, wallHeight * 0.9, 0.36 * S, 14, 6, 4),
      0.042 * S,
      4.2,
      'wall_massif_core',
      { pinBottom: true, faceted: true }
    )
  );
  const wallCore = shadowMesh(wallCoreGeo, acc.glacierIceMid, true, true);
  wallCore.position.set(0, wallBaseY + wallHeight * 0.45, -0.82 * S);
  group.add(wallCore);

  // 11 staggered-height faceted crystalline glacier cliff buttresses (south & north serrated ice faces!)
  const iceButtresses = [
    { x: -0.96, z: -0.78, r: 0.17, h: 0.88, tone: 2 },
    { x: -0.74, z: -0.68, r: 0.2, h: 1.0, tone: 0 },
    { x: -0.5, z: -0.65, r: 0.21, h: 1.05, tone: 1 },
    { x: -0.26, z: -0.64, r: 0.2, h: 1.08, tone: 2 },
    { x: 0.0, z: -0.63, r: 0.22, h: 1.09, tone: 0 },
    { x: 0.26, z: -0.64, r: 0.2, h: 1.06, tone: 1 },
    { x: 0.5, z: -0.65, r: 0.21, h: 1.04, tone: 2 },
    { x: 0.74, z: -0.68, r: 0.2, h: 0.99, tone: 0 },
    { x: 0.96, z: -0.78, r: 0.17, h: 0.86, tone: 1 },
    // North glacier back-buttresses breaking up the overhead rectangular silhouette!
    { x: -0.44, z: -0.96, r: 0.22, h: 1.04, tone: 2 },
    { x: 0.44, z: -0.96, r: 0.22, h: 1.03, tone: 1 },
  ] as const;

  for (const ib of iceButtresses) {
    const mat =
      ib.tone === 0
        ? mats.glacialIce
        : ib.tone === 1
        ? acc.glacierIceMid
        : acc.glacierIceDeep;
    const blockGeo = tracker.trackGeo(
      displaceGeometry(
        new THREE.CylinderGeometry(ib.r * 0.88 * S, ib.r * 1.1 * S, ib.h * S, 8, 6),
        0.032 * S,
        4.6,
        `wall_ice_${ib.x}_${ib.z}`,
        { pinBottom: true, faceted: true }
      )
    );
    const block = shadowMesh(blockGeo, mat, true, true);
    block.scale.set(1.06, 1, 0.7); // south-most surface cleanly <= -0.49*S
    block.position.set(ib.x * S, wallBaseY + ib.h * 0.5 * S, ib.z * S);
    group.add(block);
  }

  // Carved diagonal deep-cerulean glacial ice fissures veining the sheer south Wall face (z = -0.52*S, clear of hoist!)
  for (const [fx, tilt, fh] of [
    [-0.64, 0.16, 0.84],
    [-0.36, -0.14, 0.9],
    [0.08, 0.18, 0.92],
    [0.54, -0.15, 0.86],
    [0.78, 0.14, 0.78],
  ] as const) {
    const fissure = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.016 * S, 0.034 * S, fh * S, 5)),
      acc.glacierIceDeep
    );
    fissure.scale.set(0.85, 1, 0.45);
    fissure.rotation.z = tilt;
    fissure.position.set(fx * S, wallBaseY + fh * 0.48 * S, -0.53 * S);
    group.add(fissure);
  }

  // Sculpted organic multi-drift snow ridge crowning The Wall (tapered organic crest, ZERO flat rectangle!)
  const snowCrestRaw = displaceGeometry(
    new THREE.BoxGeometry(1.94 * S, 0.1 * S, 0.5 * S, 12, 1, 4),
    0.032 * S,
    5.2,
    'wall_crest_organic',
    { faceted: false }
  );
  const scPos = snowCrestRaw.attributes.position;
  for (let i = 0; i < scPos.count; i++) {
    const lx = scPos.getX(i);
    const ly = scPos.getY(i);
    const lz = scPos.getZ(i);
    const xNorm = Math.min(1, Math.abs(lx) / (0.98 * S));
    const endTaper = 1 - xNorm * xNorm * 0.42;
    const ridgeWave = Math.sin(lx * 7.5 + 0.6) * 0.036 * S + Math.cos(lx * 13.0) * 0.018 * S;
    const northDrift = lz < 0 && ly > 0 ? Math.max(0, -lz / (0.25 * S)) * 0.055 * S : 0;
    scPos.setXYZ(i, lx, ly + (ly > 0 ? (ridgeWave + northDrift) * endTaper : 0) - xNorm * xNorm * 0.075 * S, lz * endTaper);
  }
  snowCrestRaw.computeVertexNormals();
  const snowCrest = shadowMesh(tracker.trackGeo(snowCrestRaw), mats.snowPure);
  snowCrest.position.set(0, wallTopY + 0.008 * S, -0.82 * S);
  group.add(snowCrest);

  // Dark-timber Night's Watch rampart walkway parapet along the sheer south ice rim
  const parapetRail = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.78 * S, 0.032 * S, 0.028 * S)),
    mats.darkTimber
  );
  parapetRail.position.set(0, wallTopY + 0.056 * S, -0.56 * S);
  group.add(parapetRail);

  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.08 * S, 6)
  );
  for (let px = -0.84; px <= 0.841; px += 0.168) {
    const post = shadowMesh(postGeo, mats.darkTimber);
    post.position.set(px * S, wallTopY + 0.062 * S, -0.56 * S);
    group.add(post);
  }

  // --- 2. Tapered Snow-Capped Glacial Flank Buttresses Wrapping Both Ends (ZERO Blunt Cuts!) ---
  const mountainShoulders = [
    { x: -1.16, z: -0.62, r: 0.28, h: 0.64, snow: true },
    { x: -1.24, z: -0.28, r: 0.22, h: 0.36, snow: true },
    { x: 1.16, z: -0.62, r: 0.28, h: 0.62, snow: true },
    { x: 1.24, z: -0.28, r: 0.22, h: 0.34, snow: true },
  ] as const;

  for (const ms of mountainShoulders) {
    const my = yAt(ms.x * S, ms.z * S) - 0.02 * S;
    addFacetedCrag(
      group,
      ms.x * S,
      my,
      ms.z * S,
      ms.r * S,
      ms.h * S,
      mats.darkSlate,
      tracker,
      `wall_mtn_${ms.x}_${ms.z}`,
      0.22
    );
    if (ms.snow) {
      addFacetedCrag(
        group,
        ms.x * S,
        my + ms.h * 0.62 * S,
        ms.z * S,
        ms.r * 0.45 * S,
        ms.h * 0.36 * S,
        mats.snowPure,
        tracker,
        `wall_msnow_${ms.x}`,
        0.12
      );
    }
  }

  // --- 3. Summit Timber Winch Hoist House, Cantilevered Crane Boom & Glowing Watch-Braziers ---
  const hoistX = -0.22 * S;
  const gantryZ = -0.34 * S; // +0.15 * S cleanly IN FRONT of the sheer ice cliff (z <= -0.49 * S)!
  const hoistHouse = createGabledHall(
    0.24 * S,
    0.18 * S,
    0.12 * S,
    0.1 * S,
    mats.darkSlate,
    mats.darkTimber,
    mats.slateShingle,
    tracker,
    S,
    { warmWindows: 1, archedDoor: false }
  );
  hoistHouse.position.set(hoistX, wallTopY + 0.03 * S, -0.66 * S);
  group.add(hoistHouse);

  const craneBoom = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.015 * S, 0.018 * S, 0.36 * S, 6)),
    mats.oakTimber
  );
  craneBoom.rotation.x = Math.PI / 2;
  craneBoom.position.set(hoistX, wallTopY + 0.135 * S, -0.48 * S);
  group.add(craneBoom);

  const craneStrut = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.014 * S, 0.22 * S, 6)),
    mats.oakTimber
  );
  craneStrut.rotation.x = Math.PI * 0.25;
  craneStrut.position.set(hoistX, wallTopY + 0.065 * S, -0.47 * S);
  group.add(craneStrut);

  const pulley = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.026 * S, 0.008 * S, 6, 12)),
    mats.weatheredIron
  );
  pulley.rotation.y = Math.PI / 2;
  pulley.position.set(hoistX, wallTopY + 0.115 * S, gantryZ);
  group.add(pulley);

  const brazierFlames: THREE.Mesh[] = [];
  for (const bx of [-0.62, 0.42]) {
    const bowl = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.032 * S, 0.02 * S, 0.032 * S, 8)),
      mats.weatheredIron
    );
    bowl.position.set(bx * S, wallTopY + 0.082 * S, -0.56 * S);
    group.add(bowl);

    const flame = markAnimated(
      new THREE.Mesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.022 * S, 0.064 * S, 6)),
        mats.magmaGlow
      )
    );
    flame.position.set(bx * S, wallTopY + 0.124 * S, -0.56 * S);
    group.add(flame);
    brazierFlames.push(flame);
  }

  // --- 4. Intricate 4-Post Exterior Timber Scaffolding Elevator Tower & Winch-Cage (`z = -0.34*S`) ---
  const courtY = yAt(hoistX, gantryZ);
  const gantryH = wallTopY + 0.115 * S - courtY;

  for (const sx of [-0.078, 0.078]) {
    for (const sz of [-0.055, 0.055]) {
      const rail = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, gantryH, 6)),
        mats.darkTimber
      );
      rail.position.set(hoistX + sx * S, courtY + gantryH * 0.5, gantryZ + sz * S);
      group.add(rail);
    }
  }

  // Horizontal & diagonal timber X-bracing along all 5 stories of the scaffolding tower
  for (let b = 0; b < 5; b++) {
    const by = courtY + (0.16 + b * 0.2) * S;
    for (const side of [-1, 1] as const) {
      const tie = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.24 * S, 5)),
        mats.darkTimber
      );
      tie.rotation.x = Math.PI / 2;
      tie.position.set(hoistX + side * 0.078 * S, by, -0.44 * S);
      group.add(tie);
    }
    const cross = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.16 * S, 5)),
      mats.oakTimber
    );
    cross.rotation.z = Math.PI / 2;
    cross.position.set(hoistX, by, gantryZ + 0.055 * S);
    group.add(cross);

    const diag = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.0065 * S, 0.0065 * S, 0.24 * S, 5)),
      mats.oakTimber
    );
    diag.rotation.z = b % 2 === 0 ? 0.68 : -0.68;
    diag.position.set(hoistX, by + 0.095 * S, gantryZ + 0.055 * S);
    group.add(diag);
  }

  const cable = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.007 * S, 0.007 * S, gantryH, 5)),
    mats.weatheredIron,
    false,
    false
  );
  cable.position.set(hoistX, courtY + gantryH * 0.5, gantryZ);
  group.add(cable);

  // Animated Wooden & Iron Winch-Cage with Warm Ranger Lantern
  const cageMinY = courtY + 0.12 * S;
  const cageMaxY = wallTopY - 0.12 * S;
  const winchCage = markAnimated(new THREE.Group());
  winchCage.position.set(hoistX, (cageMinY + cageMaxY) * 0.5, gantryZ);
  group.add(winchCage);

  const cageFloor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.018 * S, 0.095 * S)),
    mats.oakTimber
  );
  cageFloor.position.y = -0.052 * S;
  winchCage.add(cageFloor);

  const cageRoof = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.115 * S, 0.018 * S, 0.1 * S)),
    mats.darkTimber
  );
  cageRoof.position.y = 0.054 * S;
  winchCage.add(cageRoof);

  const cageBarGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.006 * S, 0.006 * S, 0.11 * S, 5)
  );
  for (const cx of [-0.046, 0.046]) {
    for (const cz of [-0.04, 0.04]) {
      const bar = shadowMesh(cageBarGeo, mats.weatheredIron);
      bar.position.set(cx * S, 0, cz * S);
      winchCage.add(bar);
    }
  }
  const cageLantern = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.022 * S, 0)),
    mats.warmLantern
  );
  cageLantern.position.set(0, 0.008 * S, 0);
  winchCage.add(cageLantern);

  // --- 5. Exterior Timber Switchback Stairs Climbing the East Ice Face (`z = -0.38*S`) ---
  const stairZ = -0.38 * S;
  const stairBaseY = yAt(0.46 * S, stairZ);
  const stairH = wallTopY - stairBaseY;

  for (const sx of [0.28, 0.45, 0.62]) {
    const trestle = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, stairH, 5)),
      mats.darkTimber
    );
    trestle.position.set(sx * S, stairBaseY + stairH * 0.5, stairZ);
    group.add(trestle);

    for (const hFrac of [0.3, 0.65, 0.94]) {
      const brace = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.0075 * S, 0.0075 * S, 0.18 * S, 5)),
        mats.darkTimber
      );
      brace.rotation.x = Math.PI / 2;
      brace.position.set(sx * S, stairBaseY + stairH * hFrac, -0.46 * S);
      group.add(brace);
    }
  }

  const flights = 5;
  const flightRise = stairH / flights;
  const flightRun = 0.34 * S;
  const flightLen = Math.hypot(flightRun, flightRise);
  const flightAngle = Math.atan2(flightRise, flightRun);
  const flightGeo = tracker.trackGeo(
    new THREE.BoxGeometry(flightLen, 0.022 * S, 0.044 * S)
  );
  const landingGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.075 * S, 0.024 * S, 0.062 * S)
  );

  for (let f = 0; f < flights; f++) {
    const dir = f % 2 === 0 ? 1 : -1;
    const fy = stairBaseY + (f + 0.5) * flightRise;
    const flight = shadowMesh(flightGeo, mats.oakTimber);
    flight.position.set(0.45 * S, fy, stairZ);
    flight.rotation.z = dir * flightAngle;
    group.add(flight);

    const landX = dir > 0 ? 0.62 * S : 0.28 * S;
    const landing = shadowMesh(landingGeo, mats.darkTimber);
    landing.position.set(landX, stairBaseY + (f + 1) * flightRise, stairZ);
    group.add(landing);
  }

  // --- 6. Palisaded Castle Black Courtyard Nestled Below the Sheer Ice Cliff (`z = -0.22..+0.34*S`) ---
  // Continuous sharpened log palisade stockade enclosing the courtyard with south entrance gateway!
  const stakeGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011 * S, 0.016 * S, 0.15 * S, 6)
  );
  const palisadeSegs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.86, -0.26, -0.84, 0.28], // west stockade
    [-0.84, 0.28, -0.14, 0.34], // SW stockade (stops at gate)
    [0.14, 0.34, 0.84, 0.28], // SE stockade
    [0.84, 0.28, 0.86, -0.26], // east stockade
  ];
  for (const [x0, z0, x1, z1] of palisadeSegs) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.max(4, Math.round(len / 0.055));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const sx = (x0 + (x1 - x0) * t) * S;
      const sz = (z0 + (z1 - z0) * t) * S;
      const st = shadowMesh(stakeGeo, mats.darkTimber);
      st.position.set(sx, yAt(sx, sz) + 0.068 * S, sz);
      group.add(st);
    }
  }

  // Arched timber Castle Black courtyard gate framing the south stockade entrance
  const gateY = yAt(0, 0.34 * S);
  const gateLintel = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.32 * S, 0.036 * S, 0.05 * S)),
    mats.oakTimber
  );
  gateLintel.position.set(0, gateY + 0.165 * S, 0.34 * S);
  group.add(gateLintel);

  // King's Tower (West)
  const ktY = yAt(-0.62 * S, -0.02 * S) - 0.012 * S;
  addGroundedShadow(group, tracker, -0.62 * S, ktY + 0.012 * S, -0.02 * S, 0.18 * S);
  const kingsTower = new THREE.Group();
  kingsTower.position.set(-0.62 * S, ktY, -0.02 * S);
  group.add(kingsTower);

  const ktShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.115 * S, 0.132 * S, 0.36 * S, 18)),
    mats.darkSlate
  );
  ktShaft.position.y = 0.18 * S;
  kingsTower.add(ktShaft);
  addArchedWindow(kingsTower, tracker, 0, 0.22 * S, 0.122 * S, 0, 0.032 * S, 0.062 * S, mats.northernGranite, mats.warmLantern);

  const ktRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.145 * S, 0.16 * S, 18)),
    mats.slateShingle
  );
  ktRoof.position.y = 0.44 * S;
  kingsTower.add(ktRoof);

  // Lance Tower (East)
  const ltY = yAt(0.64 * S, 0.02 * S) - 0.012 * S;
  addGroundedShadow(group, tracker, 0.64 * S, ltY + 0.012 * S, 0.02 * S, 0.15 * S);
  const lanceTower = new THREE.Group();
  lanceTower.position.set(0.64 * S, ltY, 0.02 * S);
  group.add(lanceTower);

  const ltShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.092 * S, 0.108 * S, 0.42 * S, 18)),
    mats.darkSlate
  );
  ltShaft.position.y = 0.21 * S;
  lanceTower.add(ltShaft);
  addArchedWindow(lanceTower, tracker, 0, 0.27 * S, 0.098 * S, 0, 0.028 * S, 0.058 * S, mats.northernGranite, mats.warmLantern);

  const ltRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.118 * S, 0.17 * S, 18)),
    mats.slateShingle
  );
  ltRoof.position.y = 0.505 * S;
  lanceTower.add(ltRoof);

  // Castle Black Timber & Slate Mess Hall with Warm Glowing Windows & Rising Chimney Smoke!
  const hallY = yAt(-0.14 * S, 0.08 * S) - 0.012 * S;
  addGroundedShadow(group, tracker, -0.14 * S, hallY + 0.012 * S, 0.08 * S, 0.28 * S);
  const messHall = createGabledHall(
    0.38 * S,
    0.2 * S,
    0.15 * S,
    0.13 * S,
    mats.darkSlate,
    mats.darkTimber,
    mats.slateShingle,
    tracker,
    S,
    { chimney: true, warmWindows: 2, archedDoor: true }
  );
  messHall.position.set(-0.14 * S, hallY, 0.08 * S);
  group.add(messHall);
  const hallSmoke = addChimneySmokePuffs(
    group,
    tracker,
    -0.02 * S,
    hallY + 0.34 * S,
    0.04 * S,
    S,
    0.9
  );

  // Courtyard Watchfire Hearth Brazier & Cobbled Entry Path
  const fpY = yAt(0.28 * S, 0.08 * S);
  const hearthRing = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.064 * S, 0.02 * S, 6, 12)),
    mats.darkSlate
  );
  hearthRing.rotation.x = Math.PI / 2;
  hearthRing.position.set(0.28 * S, fpY + 0.018 * S, 0.08 * S);
  group.add(hearthRing);

  const hearthFlame = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.034 * S, 0.088 * S, 6)),
      mats.magmaGlow
    )
  );
  hearthFlame.position.set(0.28 * S, fpY + 0.056 * S, 0.08 * S);
  group.add(hearthFlame);
  brazierFlames.push(hearthFlame);

  addCobblePath(
    group,
    tracker,
    [[0, 0.2 * S], [0, 0.42 * S], [-0.08 * S, 0.56 * S]],
    yAt,
    0.13 * S,
    mats.northernGranite,
    S
  );

  // Snow-Dusted Sentinel Pines & Dark Iron-Slate Outcrops Framing Both Flanks
  addBoulderCluster(group, tracker, -1.04 * S, yAt(-1.04 * S, 0.38 * S), 0.38 * S, mats.weatheredIron, [0.105 * S, 0.072 * S, 0.056 * S]);
  addBoulderCluster(group, tracker, 1.04 * S, yAt(1.04 * S, 0.4 * S), 0.4 * S, mats.darkSlate, [0.1 * S, 0.068 * S, 0.052 * S]);

  // Dense overlapping snow-draped Ghibli fir groves hugging both Castle Black palisade flanks (Plate 5 #4!)
  for (const [px, pz, sc] of [
    [-1.08, 0.06, 1.04],
    [1.08, -0.02, 1.02],
    [-1.22, 0.28, 0.96],
    [1.22, 0.26, 0.96],
    [-0.98, 0.56, 0.94],
    [0.98, 0.54, 0.94],
    [-0.78, 0.76, 0.9],
    [0.78, 0.76, 0.9],
    [-0.52, 0.72, 0.88],
    [0.52, 0.72, 0.88],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S, { snowCapped: true });
  }

  addMidRingProps(group, 'the_wall_castle_black', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      const liftT = 0.5 - 0.5 * Math.cos(elapsedSec * 0.72);
      winchCage.position.y = cageMinY + liftT * (cageMaxY - cageMinY);
      brazierFlames.forEach((f, idx) => {
        const s = 0.84 + 0.24 * Math.sin(elapsedSec * 7.6 + idx * 1.8);
        f.scale.set(1, s, 1);
      });
      hallSmoke.position.y = hallY + 0.34 * S + Math.sin(elapsedSec * 1.4) * 0.016 * S;
    },
  };
}

// ============================================================================
// 15. MOUNTAINS / ORE (+4): `golden_tooth_mines` — The Golden Tooth Fortress
// ============================================================================

function buildGoldenToothMines(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_golden_tooth_mines';

  // --- Twin Dramatic V-Cleft Westerlands Granite Peaks ---
  const peaks = [
    { x: -0.82, z: -0.58, r: 0.4, h: 0.94, mat: mats.northernGranite },
    { x: -1.04, z: -0.14, r: 0.28, h: 0.56, mat: mats.northernGranite },
    { x: 0.84, z: -0.5, r: 0.42, h: 0.92, mat: mats.northernGranite },
    { x: 1.06, z: -0.08, r: 0.26, h: 0.52, mat: mats.darkSlate },
  ] as const;

  for (const pk of peaks) {
    const py = yAt(pk.x * S, pk.z * S) - 0.02 * S;
    addFacetedCrag(
      group,
      pk.x * S,
      py,
      pk.z * S,
      pk.r * S,
      pk.h * S,
      pk.mat,
      tracker,
      `gt_pk_${pk.x}_${pk.z}`,
      0.24
    );
  }

  // --- Winding Curved Riveroad Mountain Pass Passing Cleanly Under the Barbican Arch ---
  const passY = yAt(0.02 * S, -0.34 * S) + 0.008 * S;
  const riveroad = createCurvedRibbonMesh(
    [
      [0.06 * S, -1.2 * S],
      [0.04 * S, -0.74 * S],
      [0.0 * S, -0.34 * S],
      [-0.08 * S, 0.06 * S],
      [-0.14 * S, 0.42 * S],
    ],
    0.12 * S,
    0.018 * S,
    mats.creamLimestone,
    tracker,
    { castShadow: false, bevel: false }
  );
  riveroad.position.y = passY;
  group.add(riveroad);

  // Fortified Twin-Turret Crenellated Stone Barbican Archway Bridging the Gold-Veined Canyon (Concept Plate 5 #5!)
  addBridgeBetween(
    group,
    tracker,
    new THREE.Vector3(-0.22 * S, passY, -0.34 * S),
    new THREE.Vector3(0.28 * S, passY, -0.34 * S),
    0.16 * S,
    0.2 * S,
    mats.goldenLimestone,
    S
  );
  // Crenellated golden-limestone parapet merlons crowning the canyon bridge span
  const brMerlonGeo = tracker.trackGeo(new THREE.BoxGeometry(0.044 * S, 0.046 * S, 0.026 * S));
  for (const mx of [-0.1, 0.03, 0.16]) {
    for (const mz of [-0.405, -0.275]) {
      const m = shadowMesh(brMerlonGeo, mats.creamLimestone);
      m.position.set(mx * S, passY + 0.24 * S, mz * S);
      group.add(m);
    }
  }
  const barbicanFlags: THREE.Mesh[] = [];
  for (const [tx, tz] of [[-0.24, -0.34], [0.28, -0.34]] as const) {
    const ty = yAt(tx * S, tz * S) - 0.015 * S;
    const tur = new THREE.Group();
    tur.position.set(tx * S, ty, tz * S);
    group.add(tur);
    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.42 * S, 0.14 * S)),
      mats.goldenLimestone
    );
    shaft.position.y = 0.21 * S;
    tur.add(shaft);
    addTowerCrenellations(tur, tracker, 0.082 * S, 0.42 * S, 6, mats.creamLimestone, S * 0.56);
    addArchedWindow(tur, tracker, 0, 0.28 * S, 0.072 * S, 0, 0.026 * S, 0.052 * S, mats.creamLimestone, mats.warmLantern);
    const pole = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.006 * S, 0.14 * S, 5)),
      mats.goldLeaf
    );
    pole.position.y = 0.5 * S;
    tur.add(pole);
    const flag = createBillowingBanner(0.12 * S, 0.05 * S, mats.crimsonCloth, tracker);
    flag.position.set(0, 0.54 * S, 0);
    tur.add(flag);
    barbicanFlags.push(flag);
  }

  // --- Widened Golden-Limestone Cliff Spur Supporting the Golden Tooth Keep (Zero Tower Overhang!) ---
  const spurBaseY = yAt(-0.46 * S, -0.6 * S) - 0.02 * S;
  const spur = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.36 * S, 0.44 * S, 0.22 * S, 18)
    ),
    mats.goldenLimestone
  );
  spur.position.set(-0.46 * S, spurBaseY + 0.11 * S, -0.6 * S);
  group.add(spur);

  const keepY = spurBaseY + 0.22 * S;
  const fortress = new THREE.Group();
  fortress.position.set(-0.46 * S, keepY, -0.6 * S);
  group.add(fortress);

  const mainKeep = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.165 * S, 0.188 * S, 0.44 * S, 8)
    ),
    mats.goldenLimestone
  );
  mainKeep.position.y = 0.22 * S;
  fortress.add(mainKeep);
  addTowerCrenellations(fortress, tracker, 0.17 * S, 0.44 * S, 8, mats.creamLimestone, S * 0.68);

  const gildedRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.19 * S, 0.22 * S, 8)),
    mats.goldLeaf
  );
  gildedRoof.position.y = 0.55 * S;
  fortress.add(gildedRoof);
  addArchedWindow(fortress, tracker, 0, 0.28 * S, 0.176 * S, 0, 0.036 * S, 0.068 * S, mats.creamLimestone, mats.warmLantern);

  // Twin Crenellated Gilded-Roof Flanking Towers Seated Solidly on the Widened Spur
  for (const side of [-1, 1] as const) {
    const flank = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.088 * S, 0.102 * S, 0.32 * S, 16)
      ),
      mats.goldenLimestone
    );
    flank.position.set(side * 0.2 * S, 0.16 * S, 0.06 * S);
    fortress.add(flank);

    const flankCap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.105 * S, 0.14 * S, 16)),
      mats.goldLeaf
    );
    flankCap.position.set(side * 0.2 * S, 0.39 * S, 0.06 * S);
    fortress.add(flankCap);
  }

  const leffordPole = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.007 * S, 0.009 * S, 0.2 * S, 5)
    ),
    mats.goldLeaf
  );
  leffordPole.position.y = 0.72 * S;
  fortress.add(leffordPole);

  const leffordBanner = createBillowingBanner(0.16 * S, 0.068 * S, acc.leffordAzureCloth, tracker);
  leffordBanner.position.set(0, 0.78 * S, 0);
  fortress.add(leffordBanner);

  // --- Gleaming Exposed Gold-Ore Veins Embedded Solidly Into Peak Rock Slopes & Timber Mine Adit ---
  const goldShards: THREE.Mesh[] = [];
  const veinSpots = [
    [0.64, -0.46, 0.14, 0.96],
    [0.72, -0.34, 0.09, 0.85],
    [0.68, -0.56, 0.22, 0.88],
    [-0.7, -0.44, 0.15, 0.9],
    [0.92, -0.14, 0.1, 0.82],
  ] as const;
  for (const [gx, gz, gyOff, sc] of veinSpots) {
    const shard = shadowMesh(
      tracker.trackGeo(new THREE.OctahedronGeometry(0.052 * sc * S, 0)),
      mats.goldLeaf
    );
    shard.scale.set(0.85, 1.45, 0.72);
    shard.position.set(gx * S, yAt(gx * S, gz * S) + gyOff * S, gz * S);
    shard.rotation.set(0.3, gx * 2, -0.25);
    group.add(shard);
    goldShards.push(shard);
  }

  // Gleaming diagonal gold-ore vein ribbons exposed along both canyon cliff slopes (Plate 5 #5!)
  for (const [pts] of [
    [[
      new THREE.Vector3(0.68 * S, yAt(0.68 * S, -0.54 * S) + 0.42 * S, -0.54 * S),
      new THREE.Vector3(0.62 * S, yAt(0.62 * S, -0.42 * S) + 0.24 * S, -0.42 * S),
      new THREE.Vector3(0.58 * S, yAt(0.58 * S, -0.3 * S) + 0.08 * S, -0.3 * S),
    ]],
    [[
      new THREE.Vector3(-0.72 * S, yAt(-0.72 * S, -0.5 * S) + 0.36 * S, -0.5 * S),
      new THREE.Vector3(-0.66 * S, yAt(-0.66 * S, -0.36 * S) + 0.18 * S, -0.36 * S),
      new THREE.Vector3(-0.62 * S, yAt(-0.62 * S, -0.24 * S) + 0.06 * S, -0.24 * S),
    ]],
  ] as const) {
    const vCurve = new THREE.CatmullRomCurve3([...pts]);
    const veinRibbon = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(vCurve, 8, 0.02 * S, 6, false)),
      mats.goldLeaf
    );
    group.add(veinRibbon);
  }

  // Timber-Framed Mine Adit Entrance with Warm Lantern Glow
  const aditY = yAt(0.52 * S, -0.14 * S);
  const adit = new THREE.Group();
  adit.position.set(0.52 * S, aditY, -0.14 * S);
  adit.rotation.y = -0.52;
  group.add(adit);

  const aditFrame = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.095 * S, 0.022 * S, 6, 12, Math.PI)),
    mats.darkTimber
  );
  aditFrame.position.y = 0.072 * S;
  adit.add(aditFrame);

  for (const sx of [-0.095, 0.095]) {
    const jamb = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.02 * S, 0.022 * S, 0.09 * S, 6)
      ),
      mats.darkTimber
    );
    jamb.position.set(sx * S, 0.045 * S, 0);
    adit.add(jamb);
  }

  const aditCave = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.085 * S, 10)),
    mats.charredBasalt
  );
  aditCave.position.set(0, 0.072 * S, -0.01 * S);
  adit.add(aditCave);

  const mineLantern = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.OctahedronGeometry(0.022 * S, 0)),
      mats.warmLantern
    )
  );
  mineLantern.position.set(0.055 * S, 0.14 * S, 0.03 * S);
  adit.add(mineLantern);

  // --- Cascading Outer Mountain Spurs, Iron Mine Rail Line with Gold-Ore Cart & Toll Guardhouse ---
  for (const [rx, rz, rr, rh, mat] of [
    [-1.18, 0.26, 0.25, 0.48, mats.northernGranite],
    [-0.94, 0.72, 0.22, 0.36, mats.darkSlate],
    [1.16, 0.34, 0.24, 0.44, mats.northernGranite],
    [0.86, 0.8, 0.21, 0.34, mats.darkSlate],
    [-0.44, -1.14, 0.24, 0.48, mats.northernGranite],
    [0.52, -1.1, 0.25, 0.52, mats.northernGranite],
  ] as const) {
    addFacetedCrag(group, rx * S, yAt(rx * S, rz * S) - 0.02 * S, rz * S, rr * S, rh * S, mat, tracker, `gt_sp_${rx}_${rz}`, 0.24);
  }

  // Iron Mine Rail Track Emerging from the Mine Adit with Loaded Gold-Ore Cart
  addMineRailTrack(
    group,
    tracker,
    [
      [0.48 * S, -0.1 * S],
      [0.36 * S, 0.14 * S],
      [0.24 * S, 0.38 * S],
      [0.44 * S, 0.58 * S],
    ],
    yAt,
    S,
    0.55
  );

  // Stone Toll Guardhouse Guarding the Southern Riveroad Approach
  const ghY = yAt(-0.56 * S, 0.28 * S) - 0.01 * S;
  addGroundedShadow(group, tracker, -0.56 * S, ghY + 0.01 * S, 0.28 * S, 0.23 * S);
  const guardHouse = createGabledHall(
    0.26 * S,
    0.19 * S,
    0.15 * S,
    0.11 * S,
    mats.goldenLimestone,
    mats.creamLimestone,
    mats.slateShingle,
    tracker,
    S,
    { warmWindows: 1, archedDoor: true }
  );
  guardHouse.position.set(-0.56 * S, ghY, 0.28 * S);
  guardHouse.rotation.y = 0.55;
  group.add(guardHouse);

  // Ore-Sorting Shed, Spoked Gold-Ore Cart, Glittering Gold-Vein Boulders & Alpine Pines
  const shedY = yAt(0.84 * S, 0.24 * S) - 0.01 * S;
  addGroundedShadow(group, tracker, 0.84 * S, shedY + 0.01 * S, 0.24 * S, 0.24 * S);
  const shed = createGabledHall(
    0.28 * S,
    0.19 * S,
    0.13 * S,
    0.11 * S,
    mats.northernGranite,
    mats.oakTimber,
    mats.slateShingle,
    tracker,
    S,
    { warmWindows: 1, archedDoor: true }
  );
  shed.position.set(0.84 * S, shedY, 0.24 * S);
  shed.rotation.y = -0.65;
  group.add(shed);

  addHarvestCart(group, tracker, -0.14 * S, yAt(-0.14 * S, 0.14 * S), 0.14 * S, -0.25, S);

  for (const [px, pz, sc] of [
    [-0.86, 0.36, 0.94],
    [-0.64, 0.66, 0.86],
    [0.64, 0.64, 0.88],
    [-1.16, -0.56, 0.92],
    [1.16, -0.52, 0.92],
    [-0.56, 0.92, 0.82],
    [0.56, 0.92, 0.82],
    [-0.18, -1.16, 0.86],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S);
  }

  // Glittering Gold-Ore Vein Boulders Around the Pass (gold crystals seated deeply INSIDE rock!)
  for (const [bx, bz] of [[-0.34, 0.4], [0.58, 0.44], [-0.94, 0.06], [0.96, 0.56]] as const) {
    const by = yAt(bx * S, bz * S);
    const bCluster = addBoulderCluster(group, tracker, bx * S, by - 0.015 * S, bz * S, mats.northernGranite, [0.105 * S, 0.072 * S, 0.054 * S]);
    const vein = shadowMesh(
      tracker.trackGeo(new THREE.OctahedronGeometry(0.038 * S, 0)),
      mats.goldLeaf
    );
    vein.position.set(0.012 * S, 0.068 * S, 0.01 * S);
    bCluster.add(vein);
  }
  addMidRingProps(group, 'golden_tooth_mines', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      leffordBanner.rotation.y = Math.sin(elapsedSec * 3.1) * 0.24;
      barbicanFlags.forEach((f, idx) => {
        f.rotation.y = Math.sin(elapsedSec * 3.3 + idx * 1.2) * 0.22;
      });
      const glowPulse = 0.88 + 0.18 * Math.sin(elapsedSec * 4.8);
      mineLantern.scale.setScalar(glowPulse);
    },
  };
}

// ============================================================================
// 16. MOUNTAINS / ORE (+4): `great_wyk_iron_crags` — Nagga's Hill & Iron Sea Cove
// ============================================================================

function buildGreatWykIronCrags(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_great_wyk_iron_crags';

  // --- Real GPU-Animated Flowing Ironborn Sea Cove! ---
  // Sample terrain across the eastern cove footprint so dark-sapphire waves sit cleanly above slate rock
  let maxSeaTerrainY = -Infinity;
  for (let gx = 0.5; gx <= 1.38; gx += 0.22) {
    for (let gz = -0.84; gz <= 0.68; gz += 0.24) {
      if (Math.hypot(gx, gz) <= 1.54) {
        maxSeaTerrainY = Math.max(maxSeaTerrainY, yAt(gx * S, gz * S));
      }
    }
  }
  const seaY = maxSeaTerrainY + 0.022 * S;

  // Note: rotation.x = -Math.PI/2 points normal UP (+Y) and maps shape (x, y) -> world (x, -y)
  const coveShape = new THREE.Shape();
  coveShape.moveTo(0.52 * S, 0.94 * S);
  coveShape.quadraticCurveTo(0.92 * S, 1.08 * S, 1.24 * S, 0.8 * S);
  coveShape.quadraticCurveTo(1.5 * S, 0.14 * S, 1.32 * S, -0.46 * S);
  coveShape.quadraticCurveTo(0.92 * S, -0.94 * S, 0.56 * S, -0.62 * S);
  coveShape.quadraticCurveTo(0.46 * S, 0.14 * S, 0.52 * S, 0.94 * S);

  const coveWater = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.ShapeGeometry(coveShape, 20)),
      createFlowingWaterMaterial('cove', {
        deep: 0x246782,
        shallow: 0x549eb6,
        foam: 0xf4faf7,
        opacity: 0.96,
      })
    )
  );
  coveWater.rotation.x = -Math.PI / 2;
  coveWater.position.y = seaY;
  group.add(coveWater);

  // Crisp painted cream-white watercolor sea-foam surf crashing against the dark iron cliffs (Concept Plate 5 #6!)
  const gwSurfFoam = addPaintedSurfFoam(
    group,
    tracker,
    [[0.55 * S, -0.74 * S], [0.51 * S, -0.16 * S], [0.58 * S, 0.48 * S]],
    seaY,
    S
  );

  // Jagged dark-slate coastal shoreline rocks deeply rooted along the Ironborn cove bank
  addBoulderCluster(group, tracker, 0.44 * S, yAt(0.44 * S, -0.68 * S) - 0.025 * S, -0.68 * S, mats.darkSlate, [0.115 * S, 0.078 * S, 0.056 * S]);
  addBoulderCluster(group, tracker, 0.44 * S, yAt(0.44 * S, 0.42 * S) - 0.025 * S, 0.42 * S, mats.weatheredIron, [0.105 * S, 0.072 * S, 0.054 * S]);

  // --- Log-Built Ironborn Mooring Jetty Anchored Solidly Into the Western Shore Bank ---
  const jetty = new THREE.Group();
  jetty.position.set(0.61 * S, seaY + 0.03 * S, -0.12 * S);
  group.add(jetty);

  const plankGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.017 * S, 0.017 * S, 0.38 * S, 6)
  );
  for (let p = -3; p <= 3; p++) {
    const plank = shadowMesh(plankGeo, mats.darkTimber, false, true);
    plank.rotation.z = Math.PI / 2;
    plank.position.set(0, 0, p * 0.044 * S);
    jetty.add(plank);
  }
  const pilingGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.016 * S, 0.018 * S, 0.17 * S, 6)
  );
  for (const px of [-0.15, 0, 0.15]) {
    for (const pz of [-0.13, 0.13]) {
      const piling = shadowMesh(pilingGeo, mats.darkTimber);
      piling.position.set(px * S, -0.058 * S, pz * S);
      jetty.add(piling);
    }
  }
  // Ironbound cargo crates & barrel stacked cleanly on the grounded Ironborn mooring pier
  const pierCrate = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.056 * S, 0.044 * S, 0.052 * S)),
    mats.oakTimber
  );
  pierCrate.position.set(-0.08 * S, 0.032 * S, -0.05 * S);
  jetty.add(pierCrate);
  const pierBarrel = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.024 * S, 0.052 * S, 10)),
    mats.darkTimber
  );
  pierBarrel.position.set(-0.02 * S, 0.036 * S, 0.06 * S);
  jetty.add(pierBarrel);

  // Rocking Kraken Longship cleanly at x = +1.08 * S (+0.18 * S clear of jetty edge at x = +0.80 * S!)
  const shipBaseY = seaY + 0.025 * S;
  const longship = createOrganicBoat(0.36 * S, 0.125 * S, tracker, S, {
    sailMat: mats.goldCloth,
  });
  longship.position.set(1.08 * S, shipBaseY, -0.1 * S);
  longship.rotation.y = 0.18;
  group.add(longship);

  // --- Sculpted Watercolor Slate Nagga's Hill with Emerald-Moss Turf Crown & Jagged Iron Sea-Cliffs (Plate 5 #6!) ---
  const hillBaseY = yAt(-0.32 * S, -0.44 * S) - 0.02 * S;
  const naggaMound = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.54 * S, 0.68 * S, 0.22 * S, 16)
    ),
    acc.smokySlateCliff
  );
  naggaMound.scale.set(0.95, 1, 1.12);
  naggaMound.position.set(-0.32 * S, hillBaseY + 0.11 * S, -0.44 * S);
  group.add(naggaMound);

  const hillTopY = hillBaseY + 0.22 * S;

  // Emerald-moss sea-cliff turf cap crowning Nagga's Hill right beneath the gleaming ivory sea-dragon ribs!
  const mossCap = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.49 * S, 0.54 * S, 0.032 * S, 16)
    ),
    acc.isleMossCrown,
    false,
    true
  );
  mossCap.scale.set(0.95, 1, 1.12);
  mossCap.position.set(-0.32 * S, hillTopY - 0.008 * S, -0.44 * S);
  group.add(mossCap);

  // Dark timber-framed iron-ore mine adit carved into the southern flank of Nagga's Hill
  const gwAdit = new THREE.Group();
  gwAdit.position.set(-0.32 * S, hillBaseY + 0.015 * S, 0.28 * S);
  group.add(gwAdit);
  const gwArch = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.072 * S, 0.018 * S, 6, 12, Math.PI)),
    mats.darkTimber
  );
  gwArch.position.y = 0.058 * S;
  gwAdit.add(gwArch);
  for (const sx of [-0.072, 0.072]) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.016 * S, 0.018 * S, 0.07 * S, 6)),
      mats.darkTimber
    );
    post.position.set(sx * S, 0.035 * S, 0);
    gwAdit.add(post);
  }
  const gwCave = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.064 * S, 10)),
    mats.charredBasalt
  );
  gwCave.position.set(0, 0.058 * S, -0.008 * S);
  gwAdit.add(gwCave);

  // Jagged iron-ore crags framing the cliff edge (lifted watercolor smoky slate + iron ore veins!)
  for (const [rx, rz, rr, rh, mat] of [
    [-0.98, -0.62, 0.28, 0.62, acc.smokySlateCliff],
    [-1.08, -0.06, 0.24, 0.46, mats.weatheredIron],
    [0.26, -0.78, 0.24, 0.5, mats.weatheredIron],
    [0.24, -0.04, 0.18, 0.32, acc.smokySlateCliff],
    [1.04, -0.68, 0.13, 0.24, acc.smokySlateCliff],
  ] as const) {
    addFacetedCrag(
      group,
      rx * S,
      yAt(rx * S, rz * S) - 0.02 * S,
      rz * S,
      rr * S,
      rh * S,
      mat,
      tracker,
      `gw_crag_${rx}_${rz}`,
      0.25
    );
  }

  // --- Giant Sculpted Fossilized Ivory Sea-Dragon Rib Arches of Nagga's Hill (Grey King's Hall) ---
  const hallCenterX = -0.32 * S;
  const ribZOffsets = [-0.78, -0.62, -0.46, -0.3, -0.14];
  const zAxis = new THREE.Vector3(0, 0, 1);
  ribZOffsets.forEach((rz, idx) => {
    const spanScale = 1 - Math.abs(idx - 2) * 0.12;
    const ribH = (0.48 * spanScale + 0.08) * S;
    const ribSpan = 0.34 * spanScale * S;

    for (const side of [-1, 1] as const) {
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(hallCenterX + side * ribSpan, hillTopY - 0.035 * S, rz * S),
        new THREE.Vector3(hallCenterX + side * (ribSpan * 1.12), hillTopY + ribH * 0.54, rz * S),
        new THREE.Vector3(hallCenterX + side * (ribSpan * 0.38), hillTopY + ribH * 0.98, rz * S),
        new THREE.Vector3(hallCenterX + side * 0.012 * S, hillTopY + ribH * 1.05, rz * S),
      ]);
      const ribSections: LoftSection[] = [];
      const steps = 12;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const rThick = (0.03 * (1 - t * 0.42)) * spanScale * S;
        ribSections.push({
          p: ribCurve.getPoint(t),
          rx: rThick * 0.82,
          ry: rThick * 1.12,
        });
      }
      const rib = shadowMesh(
        tracker.trackGeo(createSculptedLoft(ribSections, 10, zAxis)),
        acc.fossilBone
      );
      group.add(rib);
    }

    // Carved fossilized dorsal vertebra (smooth cylindrical centrum + swept neural spine crest)
    const vertDrum = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(0.022 * spanScale * S, 0.024 * spanScale * S, 0.056 * S, 12)
      ),
      acc.fossilBone
    );
    vertDrum.rotation.x = Math.PI / 2;
    vertDrum.position.set(hallCenterX, hillTopY + ribH * 1.045, rz * S);
    group.add(vertDrum);

    const neuralSpine = shadowMesh(
      tracker.trackGeo(
        new THREE.ConeGeometry(0.016 * spanScale * S, 0.058 * spanScale * S, 10)
      ),
      acc.fossilBone
    );
    neuralSpine.scale.set(0.62, 1, 1.25);
    neuralSpine.rotation.x = -0.22;
    neuralSpine.position.set(hallCenterX, hillTopY + ribH * 1.07 + 0.022 * spanScale * S, rz * S);
    group.add(neuralSpine);
  });

  // Sculpted Fossilized Horned Sea-Dragon Skull crowning the southern prow of Nagga's Rib-Cage!
  const naggaSkull = new THREE.Group();
  naggaSkull.position.set(hallCenterX, hillTopY + 0.012 * S, 0.02 * S);
  group.add(naggaSkull);
  const nsGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(0, 0.048 * S, -0.05 * S), rx: 0.03 * S, ry: 0.03 * S },
        { p: new THREE.Vector3(0, 0.062 * S, 0.0), rx: 0.056 * S, ry: 0.05 * S },
        { p: new THREE.Vector3(0, 0.052 * S, 0.055 * S), rx: 0.042 * S, ry: 0.038 * S },
        { p: new THREE.Vector3(0, 0.034 * S, 0.115 * S), rx: 0.022 * S, ry: 0.02 * S },
      ],
      12,
      new THREE.Vector3(1, 0, 0)
    )
  );
  naggaSkull.add(shadowMesh(nsGeo, acc.fossilBone));
  for (const hSide of [-1, 1] as const) {
    const hGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(hSide * 0.038 * S, 0.08 * S, -0.01 * S), rx: 0.013 * S, ry: 0.013 * S },
          { p: new THREE.Vector3(hSide * 0.078 * S, 0.105 * S, -0.045 * S), rx: 0.008 * S, ry: 0.008 * S },
          { p: new THREE.Vector3(hSide * 0.095 * S, 0.138 * S, -0.072 * S), rx: 0.0025 * S, ry: 0.0025 * S },
        ],
        8
      )
    );
    naggaSkull.add(shadowMesh(hGeo, acc.fossilBone));
  }

  // Seastone Kingsmoot Podium & Flickering Driftwood Brazier inside Nagga's Ribs
  const podium = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.11 * S, 0.14 * S, 0.065 * S, 8)
    ),
    mats.charredBasalt
  );
  podium.position.set(hallCenterX, hillTopY + 0.032 * S, -0.46 * S);
  group.add(podium);

  const brazierBowl = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.048 * S, 0.03 * S, 0.034 * S, 8)
    ),
    mats.weatheredIron
  );
  brazierBowl.position.set(hallCenterX, hillTopY + 0.08 * S, -0.46 * S);
  group.add(brazierBowl);

  const kingsmootFlame = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.03 * S, 0.095 * S, 6)),
      mats.magmaGlow
    )
  );
  kingsmootFlame.position.set(hallCenterX, hillTopY + 0.135 * S, -0.46 * S);
  group.add(kingsmootFlame);

  // --- Rugged Outer Iron-Ore Crags, Ironborn Stone-and-Driftwood Longhouses & Dry-Stone Seawall ---
  for (const [rx, rz, rr, rh, mat] of [
    [-1.18, 0.38, 0.24, 0.44, acc.smokySlateCliff],
    [-0.84, 0.78, 0.21, 0.34, mats.weatheredIron],
    [-0.72, 0.72, 0.18, 0.28, acc.smokySlateCliff],
    [-0.12, -1.16, 0.24, 0.46, acc.smokySlateCliff],
    [0.44, -1.12, 0.22, 0.4, mats.weatheredIron],
  ] as const) {
    addFacetedCrag(group, rx * S, yAt(rx * S, rz * S) - 0.02 * S, rz * S, rr * S, rh * S, mat, tracker, `gw_out_${rx}_${rz}`, 0.24);
  }

  // 3 Ironborn Stone-and-Driftwood Longhouses Clustered Below Nagga's Hill
  for (const [hx, hz, hw, hd, rotY] of [
    [-0.9, 0.2, 0.3, 0.19, 0.42],
    [-0.56, 0.54, 0.28, 0.18, -0.28],
    [0.18, 0.28, 0.29, 0.18, -0.58],
  ] as const) {
    const hy = yAt(hx * S, hz * S) - 0.01 * S;
    addGroundedShadow(group, tracker, hx * S, hy + 0.01 * S, hz * S, hw * 0.85 * S);
    const lh = createGabledHall(
      hw * S,
      hd * S,
      0.13 * S,
      0.11 * S,
      mats.darkSlate,
      mats.darkTimber,
      mats.slateShingle,
      tracker,
      S,
      { chimney: true, warmWindows: 1, archedDoor: true }
    );
    lh.position.set(hx * S, hy, hz * S);
    lh.rotation.y = rotY;
    group.add(lh);
  }

  // Dry-Stone Ironborn Harbor Seawall Guarding the Ridge Above the Jetty
  addDryStoneWall(
    group,
    tracker,
    [[0.44 * S, -0.46 * S], [0.42 * S, 0.12 * S], [0.46 * S, 0.54 * S]],
    yAt,
    0.082 * S,
    0.048 * S,
    mats.darkSlate,
    S
  );

  // Iron-Ore Ingot & Barrel Cargo Piles Grounded Solidly on the Dry Shore Inside the Seawall
  const cargoGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.03 * S, 0.032 * S, 0.064 * S, 8));
  for (const [bx, bz] of [[0.34, -0.22], [0.36, -0.12], [0.32, 0.04]] as const) {
    const bar = shadowMesh(cargoGeo, mats.darkTimber, false, true);
    bar.position.set(bx * S, yAt(bx * S, bz * S) + 0.028 * S, bz * S);
    group.add(bar);
  }

  addBoulderCluster(group, tracker, -0.78 * S, yAt(-0.78 * S, 0.36 * S), 0.36 * S, mats.weatheredIron, [0.115 * S, 0.078 * S, 0.058 * S]);
  addBoulderCluster(group, tracker, -0.18 * S, yAt(-0.18 * S, 0.44 * S), 0.44 * S, mats.darkSlate, [0.11 * S, 0.072 * S, 0.052 * S]);
  for (const [px, pz, sc] of [
    [-1.02, 0.46, 0.9],
    [-0.58, -1.04, 0.86],
    [-1.12, -0.34, 0.88],
    [-0.68, 0.86, 0.82],
    [0.6, 0.86, 0.8],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S) - 0.01 * S, pz * S, sc * S);
  }

  addMidRingProps(group, 'great_wyk_iron_crags', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      longship.rotation.z = Math.sin(elapsedSec * 2.3) * 0.075;
      longship.position.y = shipBaseY + Math.sin(elapsedSec * 1.9) * 0.008 * S;
      gwSurfFoam.position.x = Math.sin(elapsedSec * 2.0) * 0.014 * S;
      const flamePulse = 0.85 + 0.25 * Math.sin(elapsedSec * 7.4);
      kingsmootFlame.scale.set(1, flamePulse, 1);
    },
  };
}

// ============================================================================
// 17. MOUNTAINS / ORE (+4): `old_valyria_volcanoes` — The Fourteen Flames
// ============================================================================

function buildOldValyriaVolcanoes(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_old_valyria_volcanoes';

  // --- Twin Sculpted Smoking Fourteen Flames Volcanic Calderas ---
  const calderas = [
    { x: -0.76, z: -0.56, r: 0.42, h: 0.86 },
    { x: 0.78, z: -0.46, r: 0.4, h: 0.8 },
  ] as const;

  const magmaPulses: THREE.Mesh[] = [];

  for (const cal of calderas) {
    const cy = yAt(cal.x * S, cal.z * S) - 0.02 * S;
    const coneGeo = tracker.trackGeo(
      displaceGeometry(
        new THREE.CylinderGeometry(cal.r * 0.34 * S, cal.r * 1.05 * S, cal.h * S, 10, 5),
        0.04 * S,
        4.4,
        `valyria_cal_${cal.x}`,
        { pinBottom: true, faceted: true }
      )
    );
    const volcano = shadowMesh(coneGeo, acc.smokyBasalt);
    volcano.position.set(cal.x * S, cy + cal.h * 0.5 * S, cal.z * S);
    group.add(volcano);

    // Glowing molten magma veins cascading down the caldera slopes toward the central chasm (Plate 5 #7!)
    const dirX = cal.x < 0 ? 1 : -1;
    for (const [zOff, radScale] of [[0.06, 1.0], [0.22, 0.85]] as const) {
      const mCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3((cal.x + dirX * cal.r * 0.32) * S, cy + cal.h * 0.92 * S, (cal.z + zOff * 0.4) * S),
        new THREE.Vector3((cal.x + dirX * cal.r * 0.64) * S, cy + cal.h * 0.52 * S, (cal.z + zOff) * S),
        new THREE.Vector3((cal.x + dirX * cal.r * 0.94) * S, cy + cal.h * 0.14 * S, (cal.z + zOff * 1.4) * S),
      ]);
      const magmaVein = shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(mCurve, 8, 0.02 * radScale * S, 5, false)),
        mats.magmaGlow,
        false,
        false
      );
      group.add(magmaVein);
    }

    const craterPool = markAnimated(
      new THREE.Mesh(
        tracker.trackGeo(new THREE.CircleGeometry(cal.r * 0.31 * S, 10)),
        mats.magmaGlow
      )
    );
    craterPool.rotation.x = -Math.PI / 2;
    craterPool.position.set(cal.x * S, cy + cal.h * 0.99 * S, cal.z * S);
    group.add(craterPool);
    magmaPulses.push(craterPool);
  }

  // Soft Rising Translucent Volcanic Smoke Plumes Drifting Above Both Fourteen Flames Calderas (Concept Plate 5 #7!)
  const smokePlumeW = addChimneySmokePuffs(
    group,
    tracker,
    -0.76 * S,
    yAt(-0.76 * S, -0.56 * S) + 0.9 * S,
    -0.56 * S,
    S,
    1.85
  );
  const smokePlumeE = addChimneySmokePuffs(
    group,
    tracker,
    0.78 * S,
    yAt(0.78 * S, -0.46 * S) + 0.84 * S,
    -0.46 * S,
    S,
    1.65
  );

  // --- 3 Curved Meandering Molten Lava Ribbons Flowing Through the Central Obsidian Chasm ---
  const lavaY = yAt(0, -0.32 * S) + 0.012 * S;
  const mainLava = markAnimated(
    createCurvedRibbonMesh(
      [
        [-0.46 * S, -0.62 * S],
        [-0.14 * S, -0.5 * S],
        [0.02 * S, -0.22 * S],
        [-0.08 * S, 0.14 * S],
        [0.08 * S, 0.42 * S],
      ],
      0.082 * S,
      0.016 * S,
      mats.magmaGlow,
      tracker,
      { castShadow: false, bevel: false }
    )
  );
  mainLava.position.y = lavaY;
  group.add(mainLava);

  const eastLava = markAnimated(
    createCurvedRibbonMesh(
      [
        [0.48 * S, -0.44 * S],
        [0.24 * S, -0.34 * S],
        [0.02 * S, -0.22 * S],
      ],
      0.062 * S,
      0.014 * S,
      mats.magmaGlow,
      tracker,
      { castShadow: false, bevel: false }
    )
  );
  eastLava.position.y = lavaY;
  group.add(eastLava);

  const northLava = markAnimated(
    createCurvedRibbonMesh(
      [
        [-0.36 * S, -0.96 * S],
        [-0.02 * S, -0.82 * S],
        [0.34 * S, -0.88 * S],
      ],
      0.052 * S,
      0.014 * S,
      mats.magmaGlow,
      tracker,
      { castShadow: false, bevel: false }
    )
  );
  northLava.position.y = yAt(0, -0.86 * S) + 0.012 * S;
  group.add(northLava);

  // --- Twin Doom-Shattered Pale-Marble Valyrian Viaduct Spans with Grounded Chasm Piers (Plate 5 #7!) ---
  // Left intact-to-shattered span over the glowing molten chasm
  addBridgeBetween(
    group,
    tracker,
    new THREE.Vector3(-0.56 * S, yAt(-0.56 * S, -0.46 * S) + 0.14 * S, -0.46 * S),
    new THREE.Vector3(-0.08 * S, lavaY + 0.16 * S, -0.44 * S),
    0.12 * S,
    0.16 * S,
    acc.bleachedBoneStone,
    S
  );
  // Right fractured span leaving a dramatic Doom chasm right over the center!
  addBridgeBetween(
    group,
    tracker,
    new THREE.Vector3(0.12 * S, lavaY + 0.15 * S, -0.42 * S),
    new THREE.Vector3(0.58 * S, yAt(0.58 * S, -0.42 * S) + 0.12 * S, -0.42 * S),
    0.12 * S,
    0.15 * S,
    acc.bleachedBoneStone,
    S
  );
  // Solid weathered pale-marble masonry support piers grounding all 4 viaduct span ends down into bedrock!
  for (const [px, pz, topY] of [
    [-0.56, -0.46, yAt(-0.56 * S, -0.46 * S) + 0.16 * S],
    [-0.1, -0.44, lavaY + 0.18 * S],
    [0.14, -0.42, lavaY + 0.17 * S],
    [0.58, -0.42, yAt(0.58 * S, -0.42 * S) + 0.14 * S],
  ] as const) {
    const baseY = yAt(px * S, pz * S) - 0.03 * S;
    const pierH = Math.max(0.12 * S, topY - baseY);
    const pier = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.068 * S, 0.092 * S, pierH, 6)),
      acc.bleachedBoneStone
    );
    pier.position.set(px * S, baseY + pierH * 0.5, pz * S);
    group.add(pier);
  }

  // --- Tilted Ruined Valyrian Dragon Tower & Half-Melted Bronze Dome ---
  const towerY = yAt(-0.52 * S, 0.16 * S) - 0.015 * S;
  addGroundedShadow(group, tracker, -0.52 * S, towerY + 0.015 * S, 0.16 * S, 0.2 * S);
  const dragonTower = new THREE.Group();
  dragonTower.position.set(-0.52 * S, towerY, 0.16 * S);
  dragonTower.rotation.set(0.08, 0.3, -0.17);
  group.add(dragonTower);

  const dtShaft = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.115 * S, 0.145 * S, 0.42 * S, 16)
    ),
    acc.bleachedBoneStone
  );
  dtShaft.position.y = 0.21 * S;
  dragonTower.add(dtShaft);
  addArchedWindow(dragonTower, tracker, 0, 0.24 * S, 0.132 * S, 0, 0.036 * S, 0.078 * S, acc.smokyBasalt, mats.magmaGlow);

  // Shattered weathered-marble Valyrian ruin spire & glowing volcanic vent east of the chasm
  const ruinY = yAt(0.52 * S, 0.18 * S) - 0.012 * S;
  addGroundedShadow(group, tracker, 0.52 * S, ruinY + 0.012 * S, 0.18 * S, 0.17 * S);
  const obsidianRuin = new THREE.Group();
  obsidianRuin.position.set(0.52 * S, ruinY, 0.18 * S);
  obsidianRuin.rotation.set(-0.06, -0.45, 0.14);
  group.add(obsidianRuin);

  const ruinCol = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.068 * S, 0.095 * S, 0.28 * S, 6)
    ),
    acc.bleachedBoneStone
  );
  ruinCol.position.y = 0.14 * S;
  obsidianRuin.add(ruinCol);

  const ruinCrown = shadowMesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.068 * S, 0)),
    mats.volcanicObsidian
  );
  ruinCrown.scale.set(0.85, 1.45, 0.85);
  ruinCrown.position.y = 0.29 * S;
  obsidianRuin.add(ruinCrown);

  const ventX = 0.66 * S;
  const ventZ = 0.08 * S;
  const ventBaseY = yAt(ventX, ventZ);
  const ventRim = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.065 * S, 0.02 * S, 6, 14)),
    mats.charredBasalt
  );
  ventRim.rotation.x = Math.PI / 2;
  ventRim.position.set(ventX, ventBaseY + 0.022 * S, ventZ);
  group.add(ventRim);

  const ventMagma = markAnimated(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.CircleGeometry(0.056 * S, 8)),
      mats.magmaGlow
    )
  );
  ventMagma.rotation.x = -Math.PI / 2;
  ventMagma.position.set(ventX, ventBaseY + 0.03 * S, ventZ);
  group.add(ventMagma);
  magmaPulses.push(ventMagma);

  // --- Dramatic Flanking Basalt Lava Ridges, Branching Molten Cracks, Ruined Aqueduct & Obsidian Spires ---
  // Two Additional Branching Molten Lava Crack Ribbons Reaching the SW & SE Basalt Plains
  const swLava = markAnimated(
    createCurvedRibbonMesh(
      [
        [-0.08 * S, 0.14 * S],
        [-0.46 * S, 0.42 * S],
        [-0.92 * S, 0.56 * S],
      ],
      0.046 * S,
      0.014 * S,
      mats.magmaGlow,
      tracker,
      { castShadow: false, bevel: false }
    )
  );
  swLava.position.y = lavaY;
  group.add(swLava);

  const seLava = markAnimated(
    createCurvedRibbonMesh(
      [
        [0.02 * S, -0.18 * S],
        [0.48 * S, 0.36 * S],
        [0.92 * S, 0.54 * S],
      ],
      0.044 * S,
      0.014 * S,
      mats.magmaGlow,
      tracker,
      { castShadow: false, bevel: false }
    )
  );
  seLava.position.y = lavaY;
  group.add(seLava);

  // 7 Flanking Jagged Smoky-Basalt Volcanic Ridge Crags Filling the Perimeter (Plate 5 #7 readable silhouette!)
  for (const [rx, rz, rr, rh] of [
    [-1.18, -0.16, 0.28, 0.52],
    [-1.12, 0.48, 0.26, 0.44],
    [-0.74, 0.84, 0.22, 0.34],
    [1.18, -0.08, 0.28, 0.5],
    [1.08, 0.5, 0.25, 0.42],
    [0.74, 0.82, 0.22, 0.34],
    [0.0, -1.16, 0.26, 0.48],
  ] as const) {
    addFacetedCrag(group, rx * S, yAt(rx * S, rz * S) - 0.02 * S, rz * S, rr * S, rh * S, acc.smokyBasalt, tracker, `val_rg_${rx}_${rz}`, 0.26);
  }

  // Ruined Pale-Marble Valyrian Aqueduct Arch Fragment Cleanly North-West of Dragon Tower
  addBridgeBetween(
    group,
    tracker,
    new THREE.Vector3(-1.04 * S, yAt(-1.04 * S, -0.02 * S), -0.02 * S),
    new THREE.Vector3(-0.7 * S, yAt(-0.7 * S, -0.14 * S), -0.14 * S),
    0.1 * S,
    0.18 * S,
    mats.creamLimestone,
    S
  );

  // Standing & Tumbled Fluted Marble Valyrian Columns Across the Scorched Plaza
  for (const [cx, cz, ch, fallen] of [
    [-0.86, 0.32, 0.28, false],
    [-0.36, 0.46, 0.22, true],
    [0.86, 0.34, 0.26, false],
    [0.34, 0.48, 0.2, true],
    [-0.56, -0.96, 0.28, false],
    [0.52, -0.92, 0.25, false],
  ] as const) {
    const cy = yAt(cx * S, cz * S);
    const col = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.036 * S, 0.044 * S, ch * S, 8)),
      mats.creamLimestone
    );
    if (fallen) {
      col.rotation.z = Math.PI / 2;
      col.rotation.y = cx * 2.1;
      col.position.set(cx * S, cy + 0.04 * S, cz * S);
    } else {
      col.position.set(cx * S, cy + ch * 0.5 * S, cz * S);
    }
    group.add(col);
  }

  // Two Extra Glowing Volcanic Fissure Vents Raised Cleanly Above Outer Lava Tips
  for (const [vx, vz] of [[-0.82, 0.56], [0.82, 0.48]] as const) {
    const vy = Math.max(yAt(vx * S, vz * S), lavaY + 0.012 * S);
    const vRim = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.072 * S, 0.024 * S, 6, 8)),
      mats.charredBasalt
    );
    vRim.rotation.x = Math.PI / 2;
    vRim.position.set(vx * S, vy + 0.014 * S, vz * S);
    group.add(vRim);
    const vPool = markAnimated(
      new THREE.Mesh(tracker.trackGeo(new THREE.CircleGeometry(0.062 * S, 8)), mats.magmaGlow)
    );
    vPool.rotation.x = -Math.PI / 2;
    vPool.position.set(vx * S, vy + 0.024 * S, vz * S);
    group.add(vPool);
    magmaPulses.push(vPool);
  }

  // Clustered Hexagonal Basalt Columns & Shimmering Faceted Dragonglass Spires
  const basaltGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.044 * S, 0.048 * S, 1, 6)
  );
  for (const [bx, bz, bh] of [
    [-0.98, 0.24, 0.24],
    [-0.88, 0.32, 0.34],
    [-1.06, 0.36, 0.18],
    [0.92, 0.28, 0.28],
    [1.02, 0.18, 0.22],
    [0.82, 0.42, 0.19],
    [-0.56, 0.66, 0.24],
    [0.54, 0.68, 0.22],
  ] as const) {
    const col = shadowMesh(basaltGeo, acc.smokyBasalt);
    col.scale.y = bh * S;
    col.position.set(bx * S, yAt(bx * S, bz * S) + bh * 0.5 * S, bz * S);
    group.add(col);
  }

  for (const [ox, oz, sc] of [
    [-0.24, -0.06, 1.0],
    [0.28, -0.04, 0.92],
    [0.02, -0.74, 0.96],
    [-0.78, -0.08, 1.08],
    [0.8, -0.04, 1.04],
    [-0.46, 0.72, 0.94],
    [0.48, 0.74, 0.92],
  ] as const) {
    const shard = shadowMesh(
      tracker.trackGeo(new THREE.OctahedronGeometry(0.066 * sc * S, 0)),
      mats.volcanicObsidian
    );
    shard.scale.set(0.68, 1.95, 0.68);
    shard.position.set(ox * S, yAt(ox * S, oz * S) + 0.085 * sc * S, oz * S);
    shard.rotation.set(0.24, ox * 2.5, -0.2);
    group.add(shard);
  }

  // Rising Animated Volcanic Ember Motes Floating Over the Twin Calderas
  const emberGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.02 * S, 0));
  const embers: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
  const emberSeeds = [
    [-0.76, -0.56, 0.88, 0.0],
    [-0.72, -0.52, 0.92, 2.1],
    [0.78, -0.46, 0.82, 1.2],
    [0.74, -0.42, 0.86, 3.6],
    [0.0, -0.26, 0.18, 4.4],
    [-0.08, 0.08, 0.14, 5.2],
  ] as const;
  for (const [ex, ez, eyOff, phase] of emberSeeds) {
    const m = markAnimated(new THREE.Mesh(emberGeo, mats.magmaGlow));
    const baseY = yAt(ex * S, ez * S) + eyOff * S;
    m.position.set(ex * S, baseY, ez * S);
    group.add(m);
    embers.push({ mesh: m, baseX: ex * S, baseY, baseZ: ez * S, phase });
  }

  addMidRingProps(group, 'old_valyria_volcanoes', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      magmaPulses.forEach((p, idx) => {
        const s = 0.92 + 0.1 * Math.sin(elapsedSec * 4.4 + idx * 1.7);
        p.scale.set(s, s, 1);
      });
      smokePlumeW.position.y =
        yAt(-0.76 * S, -0.56 * S) + 0.9 * S + Math.sin(elapsedSec * 1.1) * 0.025 * S;
      smokePlumeE.position.y =
        yAt(0.78 * S, -0.46 * S) + 0.84 * S + Math.cos(elapsedSec * 1.25) * 0.022 * S;
      embers.forEach((e) => {
        const cycle = ((elapsedSec * 0.42 + e.phase) % 1 + 1) % 1;
        e.mesh.position.set(
          e.baseX + Math.sin(elapsedSec * 2.2 + e.phase) * 0.045 * S,
          e.baseY + cycle * 0.36 * S,
          e.baseZ + Math.cos(elapsedSec * 1.8 + e.phase) * 0.045 * S
        );
        const fade = Math.sin(cycle * Math.PI);
        e.mesh.scale.setScalar(0.45 + fade * 0.85);
      });
    },
  };
}

// ============================================================================
// 18. DESERT / BARREN (+1): `red_waste_vaes_tolorro` — City of Bones (ZERO Pancakes!)
// ============================================================================

function buildRedWasteVaesTolorro(
  hexRadius: number,
  yAt: TerrainHeightSampler,
  tracker: DisposableTracker
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const mats = getSharedHexMaterials();
  const acc = getExpansionAccentMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_red_waste_vaes_tolorro';

  // --- 1. Recessed Cracked Sun-Baked Terracotta Clay Basin (Concept Plate 6 #2 — ZERO White Confetti!) ---
  const basinY = yAt(-0.18 * S, 0.22 * S) + 0.008 * S;
  const clayBasin = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.46 * S, 0.52 * S, 0.016 * S, 20)),
    acc.crackedRedClay,
    false,
    true
  );
  clayBasin.scale.set(1.18, 1, 0.88);
  clayBasin.position.set(-0.18 * S, basinY, 0.22 * S);
  group.add(clayBasin);

  // --- 2. Monumental Weathered Warm-Sandstone Triple-Archway City Gate of Vaes Tolorro (NW Quadrant, 1.12x Plate 6 #2!) ---
  const gateX = -0.48 * S;
  const gateZ = -0.48 * S;
  const gateY = yAt(gateX, gateZ) - 0.015 * S;
  addGroundedShadow(group, tracker, gateX, gateY + 0.015 * S, gateZ, 0.62 * S);

  const tripleGate = new THREE.Group();
  tripleGate.position.set(gateX, gateY, gateZ);
  tripleGate.rotation.y = 0.56;
  tripleGate.scale.setScalar(1.12);
  group.add(tripleGate);

  // 4 weathered warm-travertine sandstone piers forming a tall central arch + 2 flanking side arches
  const pierXs = [-0.46, -0.17, 0.17, 0.46] as const;
  const pierHeights = [0.34, 0.46, 0.46, 0.34] as const;
  pierXs.forEach((px, idx) => {
    const ph = pierHeights[idx] * S;
    const plinth = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.115 * S, 0.068 * S, 0.115 * S)),
      acc.bleachedBoneStone
    );
    plinth.position.set(px * S, 0.034 * S, 0);
    tripleGate.add(plinth);

    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.044 * S, 0.052 * S, ph, 14)),
      acc.bleachedBoneStone
    );
    shaft.position.set(px * S, 0.068 * S + ph * 0.5, 0);
    tripleGate.add(shaft);

    const cap = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.042 * S, 0.11 * S)),
      acc.bleachedBoneStone
    );
    cap.position.set(px * S, 0.068 * S + ph + 0.018 * S, 0);
    tripleGate.add(cap);
  });

  // Grand central semicircular arch vault
  const centerArch = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.17 * S, 0.042 * S, 8, 20, Math.PI)),
    acc.bleachedBoneStone
  );
  centerArch.position.set(0, 0.53 * S, 0);
  tripleGate.add(centerArch);

  // Flanking west & east side arch vaults (east one slightly weathered/broken for authentic desert ruin!)
  const westSideArch = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.145 * S, 0.036 * S, 8, 18, Math.PI)),
    acc.bleachedBoneStone
  );
  westSideArch.position.set(-0.315 * S, 0.41 * S, 0);
  tripleGate.add(westSideArch);

  const eastSideArch = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.145 * S, 0.036 * S, 8, 16, Math.PI * 0.72)),
    acc.bleachedBoneStone
  );
  eastSideArch.position.set(0.315 * S, 0.41 * S, 0);
  eastSideArch.rotation.z = Math.PI * 0.28;
  tripleGate.add(eastSideArch);

  // Stepped weathered warm-sandstone entablature cornice crowning the central & west spans
  const corniceMain = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.76 * S, 0.065 * S, 0.13 * S)),
    acc.bleachedBoneStone
  );
  corniceMain.position.set(-0.14 * S, 0.715 * S, 0);
  corniceMain.rotation.z = 0.02;
  tripleGate.add(corniceMain);

  const corniceCap = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.46 * S, 0.045 * S, 0.145 * S)),
    mats.goldenLimestone
  );
  corniceCap.position.set(-0.02 * S, 0.765 * S, 0);
  tripleGate.add(corniceCap);

  // Broken masonry wing steps descending cleanly into the western dune sand
  const wingRubble = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.18 * S, 0.18 * S, 0.11 * S)),
    acc.bleachedBoneStone
  );
  wingRubble.position.set(-0.56 * S, 0.09 * S, 0);
  tripleGate.add(wingRubble);

  // 2 Toppled Warm-Sandstone Column Drums Half-Buried Beside the Gate Arch
  for (const [fx, fz, rotY] of [
    [-0.14, -0.14, 0.85],
    [-0.78, -0.08, -0.45],
  ] as const) {
    const fy = yAt(fx * S, fz * S);
    const drum = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.044 * S, 0.046 * S, 0.22 * S, 14)),
      acc.bleachedBoneStone
    );
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = rotY;
    drum.position.set(fx * S, fy + 0.036 * S, fz * S);
    group.add(drum);
  }

  // --- 3. MONUMENTAL SWEEPING CURVED DESERT LEVIATHAN SKELETON & HORNED SKULL (SE Quadrant!) ---
  // Sweeping S-curved vertebral spine from north dunes (tail) down through massive arched ribs to skull!
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08 * S, 0, -0.82 * S),
    new THREE.Vector3(0.38 * S, 0, -0.48 * S),
    new THREE.Vector3(0.46 * S, 0, -0.06 * S),
    new THREE.Vector3(0.32 * S, 0, 0.34 * S),
  ]);

  const ribCount = 11;
  for (let i = 0; i < ribCount; i++) {
    const t = i / (ribCount - 1);
    const pt = spineCurve.getPoint(t);
    const tan = spineCurve.getTangent(t).normalize();
    const perp = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const gy = yAt(pt.x, pt.z);
    // Natural thoracic bell profile: slender tail ribs -> towering curved mid-thorax -> neck taper!
    const bell = Math.sin(Math.pow(t, 0.82) * Math.PI * 0.88 + 0.16);
    const ribSpan = (0.14 + 0.22 * bell) * S;
    const ribHeight = (0.1 + 0.22 * bell) * S;
    const ribRad = (0.011 + 0.013 * bell) * S;

    // Carved dorsal vertebra seated along the curving spine crest
    const vert = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(ribRad * 1.15, ribRad * 1.35, 0.052 * S, 10)
      ),
      acc.fossilBone
    );
    vert.position.set(pt.x, gy + ribHeight * 0.84, pt.z);
    vert.rotation.x = Math.PI / 2;
    vert.rotation.z = -Math.atan2(tan.x, tan.z);
    group.add(vert);

    for (const side of [-1, 1] as const) {
      const p0 = new THREE.Vector3(
        pt.x + perp.x * side * ribSpan * 0.92,
        yAt(pt.x + perp.x * side * ribSpan * 0.92, pt.z + perp.z * side * ribSpan * 0.92) - 0.025 * S,
        pt.z + perp.z * side * ribSpan * 0.92
      );
      const p1 = new THREE.Vector3(
        pt.x + perp.x * side * ribSpan * 1.04,
        gy + ribHeight * 0.58,
        pt.z + perp.z * side * ribSpan * 1.04
      );
      const p2 = new THREE.Vector3(
        pt.x + perp.x * side * ribSpan * 0.36,
        gy + ribHeight * 0.92,
        pt.z + perp.z * side * ribSpan * 0.36
      );
      const p3 = new THREE.Vector3(pt.x, gy + ribHeight * 0.85, pt.z);
      const rc = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const secs: LoftSection[] = [];
      for (let k = 0; k <= 7; k++) {
        const kt = k / 7;
        const rTaper = ribRad * (0.65 + 0.45 * Math.sin(kt * Math.PI));
        secs.push({ p: rc.getPoint(kt), rx: rTaper * 0.82, ry: rTaper * 1.15 });
      }
      group.add(shadowMesh(tracker.trackGeo(createSculptedLoft(secs, 8)), acc.fossilBone));
    }
  }

  // Heroic Sculpted Sun-Bleached Horned Desert Leviathan Skull emerging from the SE sand!
  const skullX = 0.22 * S;
  const skullZ = 0.56 * S;
  const skullY = yAt(skullX, skullZ);
  addGroundedShadow(group, tracker, skullX, skullY, skullZ, 0.28 * S);
  const skullGroup = new THREE.Group();
  skullGroup.position.set(skullX, skullY + 0.008 * S, skullZ);
  skullGroup.rotation.y = -0.52;
  skullGroup.rotation.x = 0.08;
  group.add(skullGroup);

  const skullGeo = tracker.trackGeo(
    createSculptedLoft(
      [
        { p: new THREE.Vector3(0, 0.068 * S, -0.095 * S), rx: 0.042 * S, ry: 0.044 * S },
        { p: new THREE.Vector3(0, 0.086 * S, -0.028 * S), rx: 0.082 * S, ry: 0.074 * S }, // broad cranium
        { p: new THREE.Vector3(0, 0.078 * S, 0.045 * S), rx: 0.064 * S, ry: 0.056 * S }, // sculpted brow ridges
        { p: new THREE.Vector3(0, 0.056 * S, 0.125 * S), rx: 0.042 * S, ry: 0.036 * S }, // elongated upper jaw
        { p: new THREE.Vector3(0, 0.036 * S, 0.195 * S), rx: 0.024 * S, ry: 0.022 * S }, // tapered snout tip
      ],
      14,
      new THREE.Vector3(1, 0, 0)
    )
  );
  skullGroup.add(shadowMesh(skullGeo, acc.fossilBone));

  const socketGeo = tracker.trackGeo(new THREE.SphereGeometry(0.021 * S, 9, 7));
  for (const hSide of [-1, 1] as const) {
    const fossilHornGeo = tracker.trackGeo(
      createSculptedLoft(
        [
          { p: new THREE.Vector3(hSide * 0.052 * S, 0.115 * S, -0.032 * S), rx: 0.019 * S, ry: 0.019 * S },
          { p: new THREE.Vector3(hSide * 0.112 * S, 0.145 * S, -0.072 * S), rx: 0.014 * S, ry: 0.014 * S },
          { p: new THREE.Vector3(hSide * 0.148 * S, 0.192 * S, -0.038 * S), rx: 0.009 * S, ry: 0.009 * S },
          { p: new THREE.Vector3(hSide * 0.132 * S, 0.232 * S, 0.016 * S), rx: 0.003 * S, ry: 0.003 * S },
        ],
        9
      )
    );
    skullGroup.add(shadowMesh(fossilHornGeo, acc.fossilBone));

    const socket = shadowMesh(socketGeo, acc.horseManeDark, false, true);
    socket.position.set(hSide * 0.058 * S, 0.084 * S, 0.04 * S);
    skullGroup.add(socket);
  }

  // --- 4. Stratified Burnt-Sienna Sandstone Mesa Outcrops & Sparse Gnarled Desert Scrub ---
  const desertMesas = [
    [-0.98, 0.28, 0.34, 0.36],
    [-0.84, 0.64, 0.26, 0.24],
    [0.98, -0.34, 0.36, 0.44],
    [0.82, -0.78, 0.28, 0.34],
    [1.08, 0.14, 0.24, 0.26],
    [-0.98, -0.86, 0.24, 0.28],
  ] as const;

  for (const [sx, sz, sr, sh] of desertMesas) {
    const sy = yAt(sx * S, sz * S) - 0.02 * S;
    addFacetedCrag(
      group,
      sx * S,
      sy,
      sz * S,
      sr * S,
      sh * S,
      mats.redSandstone,
      tracker,
      `rw_mesa_${sx}_${sz}`,
      0.22
    );
  }

  // Subtle half-buried terracotta amphorae & sparse desert scrub tufts
  addTerracottaAmphora(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.24 * S) - 0.01 * S, 0.24 * S, 0.84 * S, mats.terracottaBrick, 0.46);
  addTerracottaAmphora(group, tracker, -0.26 * S, yAt(-0.26 * S, 0.72 * S) - 0.01 * S, 0.72 * S, 0.76 * S, acc.dornishTerracottaDome, -0.34);

  for (const [bx, bz, sc] of [
    [-0.78, 0.14, 0.82],
    [0.74, -0.96, 0.78],
    [-0.08, 0.84, 0.8],
    [0.88, 0.48, 0.78],
    [-0.64, -0.96, 0.76],
  ] as const) {
    addOrganicShrub(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, sc * S, acc.aridScrub);
  }
  addBoulderCluster(group, tracker, -0.58 * S, yAt(-0.58 * S, 0.56 * S), 0.56 * S, mats.redSandstone, [0.11 * S, 0.072 * S, 0.052 * S]);
  addBoulderCluster(group, tracker, 0.76 * S, yAt(0.76 * S, 0.78 * S), 0.78 * S, mats.ochreClay, [0.1 * S, 0.068 * S]);

  // Twin sculpted wind-swept ochre sandstone desert dune crests framing the outer Red Waste (Plate 6 #2!)
  for (const [dPts, dMat] of [
    [[[-0.26, -1.08], [0.12, -1.16], [0.48, -1.04]], mats.ochreClay],
    [[[-0.64, 0.86], [-0.42, 0.94], [-0.22, 0.88]], mats.redSandstone],
  ] as const) {
    const duneSecs: LoftSection[] = dPts.map(([dx, dz], idx) => {
      const mid = idx === 1 ? 1 : 0.42;
      return {
        p: new THREE.Vector3(dx * S, yAt(dx * S, dz * S) + 0.012 * mid * S, dz * S),
        rx: 0.095 * mid * S,
        ry: 0.068 * mid * S,
      };
    });
    group.add(shadowMesh(tracker.trackGeo(createSculptedLoft(duneSecs, 8)), dMat, true, true));
  }

  // Subtle Drifting Windblown Red-Sand Mote Halo
  const dustHalo = markAnimated(new THREE.Group());
  dustHalo.position.set(0, yAt(0, 0) + 0.18 * S, 0);
  group.add(dustHalo);

  const moteGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.012 * S, 0));
  for (let m = 0; m < 8; m++) {
    const a = (m / 8) * Math.PI * 2;
    const mr = (0.42 + (m % 3) * 0.22) * S;
    const mote = new THREE.Mesh(moteGeo, mats.ochreClay);
    mote.position.set(Math.cos(a) * mr, (m % 3) * 0.07 * S, Math.sin(a) * mr);
    dustHalo.add(mote);
  }

  addMidRingProps(group, 'red_waste_vaes_tolorro', hexRadius, yAt, tracker);

  return {
    group,
    animate(elapsedSec: number) {
      dustHalo.rotation.y = elapsedSec * 0.34;
      dustHalo.position.y =
        yAt(0, 0) + 0.18 * S + Math.sin(elapsedSec * 1.4) * 0.025 * S;
    },
  };
}

// ============================================================================
// Master Dispatcher — `buildExpansionScene` + `createExpansionSceneContent`
// ============================================================================

export function buildExpansionScene(
  sceneId: ExpansionSceneId,
  hexRadius = 2.2,
  terrainTopYOrTracker?: number | DisposableTracker,
  maybeTracker?: DisposableTracker,
  sampleY?: TerrainHeightSampler
): ExpansionSceneHandle {
  const externalTracker =
    terrainTopYOrTracker instanceof DisposableTracker
      ? terrainTopYOrTracker
      : maybeTracker;
  const fallbackTopY =
    typeof terrainTopYOrTracker === 'number' ? terrainTopYOrTracker : 0;

  const tracker = externalTracker ?? new DisposableTracker();
  const yAt: TerrainHeightSampler = sampleY ?? (() => fallbackTopY);

  let built: SceneBuildResult;
  switch (sceneId) {
    case 'rainwood_stormlands':
      built = buildRainwoodStormlands(hexRadius, yAt, tracker);
      break;
    case 'whispering_wood':
      built = buildWhisperingWood(hexRadius, yAt, tracker);
      break;
    case 'isle_of_faces':
      built = buildIsleOfFaces(hexRadius, yAt, tracker);
      break;
    case 'bear_island_moors':
      built = buildBearIslandMoors(hexRadius, yAt, tracker);
      break;
    case 'horn_hill_downs':
      built = buildHornHillDowns(hexRadius, yAt, tracker);
      break;
    case 'lhazar_lamb_valleys':
      built = buildLhazarLambValleys(hexRadius, yAt, tracker);
      break;
    case 'tumbleton_market':
      built = buildTumbletonMarket(hexRadius, yAt, tracker);
      break;
    case 'castle_darry_plowlands':
      built = buildCastleDarryPlowlands(hexRadius, yAt, tracker);
      break;
    case 'pentos_velvet_estates':
      built = buildPentosVelvetEstates(hexRadius, yAt, tracker);
      break;
    case 'sunspear_water_gardens':
      built = buildSunspearWaterGardens(hexRadius, yAt, tracker);
      break;
    case 'astapor_red_pyramids':
      built = buildAstaporRedPyramids(hexRadius, yAt, tracker);
      break;
    case 'meereen_great_pyramid':
      built = buildMeereenGreatPyramid(hexRadius, yAt, tracker);
      break;
    case 'red_keep_crimson_cliffs':
      built = buildRedKeepCrimsonCliffs(hexRadius, yAt, tracker);
      break;
    case 'the_wall_castle_black':
      built = buildTheWallCastleBlack(hexRadius, yAt, tracker);
      break;
    case 'golden_tooth_mines':
      built = buildGoldenToothMines(hexRadius, yAt, tracker);
      break;
    case 'great_wyk_iron_crags':
      built = buildGreatWykIronCrags(hexRadius, yAt, tracker);
      break;
    case 'old_valyria_volcanoes':
      built = buildOldValyriaVolcanoes(hexRadius, yAt, tracker);
      break;
    case 'red_waste_vaes_tolorro':
      built = buildRedWasteVaesTolorro(hexRadius, yAt, tracker);
      break;
    default: {
      const exhaustive: never = sceneId;
      throw new Error(`Unknown expansion sceneId: ${String(exhaustive)}`);
    }
  }

  // Only merge locally when invoked standalone; hexFactory runs `mergeStaticMeshesInHex`
  // after adding outer rim landscaping so animated props & flowing water stay intact!
  if (!externalTracker) {
    mergeStaticMeshesInGroup(built.group, tracker);
  }

  const animate = (elapsedSec: number) => {
    built.animate?.(elapsedSec);
  };

  return {
    group: built.group,
    animate,
    update: animate,
    dispose() {
      if (!externalTracker) {
        tracker.dispose();
      }
    },
  };
}

export const createExpansionSceneContent = buildExpansionScene;
