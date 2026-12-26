/**
 * Unified Collector-Grade 3D Hex Diorama Factory (`hexFactory.ts`)
 * - Builds all 19 Core Game of Thrones 3D miniature hex dioramas + statically integrates
 *   all 18 Expansion scenes (for 30-hex 5–6p and 37-hex 7–8p Grand Westeros & Essos maps)
 *   with ZERO duplicate scenes inside any resource type!
 * - Mounts every scene atop a 7-ring subdivided sculpted 3D relief hex terrain with
 *   procedural 512×512 PBR textures, vertex-color slope/AO shading, contact shadows,
 *   beveled walnut & brushed-brass museum rims, and matte-satin anti-glare number medallions.
 * - Manages smooth per-frame animations (rotating windmill sails, turning waterwheels,
 *   breathing volcanic magma & rising embers, flickering watchfires & kiln sparks, waterfalls,
 *   drifting Weirwood leaves, circling Arryn falcons, coastal surf, fluttering banners),
 *   producing token celebrations, selection halos, and The Night King's robbed frost-mist ring.
 */

import * as THREE from 'three';
import {
  ExpansionSceneId,
  HEX_RADIUS,
  HexDioramaHandle,
  HexDioramaUpdateState,
  HexTile,
  LightingTheme,
} from '../../../shared';
import { buildDesertScene } from './desertScene';
import { buildExpansionScene } from './expansionScenes';
import { buildFieldsScene } from './fieldScenes';
import {
  buildForestScene,
  SceneBuildResult,
  TerrainHeightSampler,
} from './forestScenes';
import { buildHillsScene } from './hillScenes';
import {
  addFullCircleRimLandscaping,
  buildHexMuseumBase,
  DisposableTracker,
  getCoreLandmarkGroundColor,
  getHarmonizedContinentGroundColor,
  getSharedCoastalRockMaterial,
  getSharedCoastalSkirtMaterial,
  GlobalHexFieldTile,
  HEX_EDGE_AXIAL_OFFSETS,
  HEX_EDGE_OUTWARD_ANGLES,
  HexNeighborEdgeInfo,
  mergeStaticMeshesInHex,
  pruneUnusedTrackedGeometries,
  setHexDioramaTheme as setMaterialsHexTheme,
  setTerrainGlobalHexField,
  updateFlowingWaterUniforms,
} from './materials';
import {
  createHexWeather,
  setHexWeatherTheme,
  updateHexWeatherUniforms,
} from './hexWeather';
import { setWorldConnectionsTheme } from './worldConnections';
import { buildMountainsScene } from './mountainScenes';
import { buildPastureScene } from './pastureScenes';
import { createTokenMedallion } from './tokenMedallion';

export function setHexDioramaTheme(theme: LightingTheme): void {
  setMaterialsHexTheme(theme);
  setHexWeatherTheme(theme);
  setWorldConnectionsTheme(theme);
}
export {
  getCoreLandmarkGroundColor,
  getHarmonizedContinentGroundColor,
  getSharedCoastalRockMaterial,
  getSharedCoastalSkirtMaterial,
  HEX_EDGE_AXIAL_OFFSETS,
  HEX_EDGE_OUTWARD_ANGLES,
  setTerrainGlobalHexField,
};
export type {
  GlobalHexFieldTile,
  HexNeighborEdgeInfo,
  LightingTheme,
  TerrainHeightSampler,
};

export type ExpansionSceneBuilderFn = (
  sceneId: ExpansionSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
) => SceneBuildResult & { dispose?: () => void };

let registeredExpansionBuilder: ExpansionSceneBuilderFn | null = null;

/**
 * Allows dynamic override/registration of expansion scene builders if needed.
 */
export function registerExpansionSceneBuilder(
  builder: ExpansionSceneBuilderFn
): void {
  registeredExpansionBuilder = builder;
}

function propagateHexUserData(root: THREE.Object3D, hexId: string): void {
  root.traverse((obj) => {
    obj.userData.hexId = hexId;
  });
}

function buildSceneContent(
  tile: HexTile,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY: TerrainHeightSampler
): SceneBuildResult & { dispose?: () => void } {
  const { sceneId } = tile;

  switch (sceneId) {
    // --- Core Forest (4) ---
    case 'wolfswood_godswood':
    case 'haunted_forest':
    case 'kingswood_hunt':
    case 'deepwood_motte':
      return buildForestScene(sceneId, hexRadius, terrainTopY, tracker, sampleY);

    // --- Core Pasture (4) ---
    case 'dothraki_sea':
    case 'highgarden_meadows':
    case 'vale_alyssas_tears':
    case 'tarth_sapphire_downs':
      return buildPastureScene(sceneId, hexRadius, terrainTopY, tracker, sampleY);

    // --- Core Fields (4) ---
    case 'reach_goldengrove':
    case 'riverrun_watermills':
    case 'arbor_terraces':
    case 'blackwater_granaries':
      return buildFieldsScene(sceneId, hexRadius, terrainTopY, tracker, sampleY);

    // --- Core Hills (3) ---
    case 'dorne_princes_pass':
    case 'lannisport_kilns':
    case 'harrenhal_godseye':
      return buildHillsScene(sceneId, hexRadius, terrainTopY, tracker, sampleY);

    // --- Core Mountains (3) ---
    case 'casterly_rock_mines':
    case 'dragonstone_obsidian':
    case 'eyrie_giants_lance':
      return buildMountainsScene(sceneId, hexRadius, terrainTopY, tracker, sampleY);

    // --- Core Desert (1) ---
    case 'lands_of_always_winter':
      return buildDesertScene(sceneId, hexRadius, terrainTopY, tracker, sampleY);

    // --- Expansion 18 Scenes (30-Hex & 37-Hex Maps) ---
    case 'rainwood_stormlands':
    case 'whispering_wood':
    case 'isle_of_faces':
    case 'bear_island_moors':
    case 'horn_hill_downs':
    case 'lhazar_lamb_valleys':
    case 'tumbleton_market':
    case 'castle_darry_plowlands':
    case 'pentos_velvet_estates':
    case 'sunspear_water_gardens':
    case 'astapor_red_pyramids':
    case 'meereen_great_pyramid':
    case 'red_keep_crimson_cliffs':
    case 'the_wall_castle_black':
    case 'golden_tooth_mines':
    case 'great_wyk_iron_crags':
    case 'old_valyria_volcanoes':
    case 'red_waste_vaes_tolorro': {
      if (registeredExpansionBuilder) {
        return registeredExpansionBuilder(
          sceneId,
          hexRadius,
          terrainTopY,
          tracker,
          sampleY
        );
      }
      return buildExpansionScene(
        sceneId,
        hexRadius,
        terrainTopY,
        tracker,
        sampleY
      );
    }

    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}

export function createHexDiorama(
  tile: HexTile,
  worldPos: { x: number; z: number },
  hexRadius: number = HEX_RADIUS,
  neighbors?: HexNeighborEdgeInfo
): HexDioramaHandle<THREE.Group> {
  const tracker = new DisposableTracker();
  const rootGroup = new THREE.Group();
  rootGroup.name = `HexDiorama_${tile.id}_${tile.sceneId}`;
  rootGroup.position.set(worldPos.x, 0, worldPos.z);
  rootGroup.userData = {
    hexId: tile.id,
    sceneId: tile.sceneId,
    terrain: tile.terrain,
    resource: tile.resource,
    numberToken: tile.numberToken,
  };

  const resolvedNeighbors: HexNeighborEdgeInfo | undefined = neighbors
    ? {
        edgeNeighborSceneIds: neighbors.edgeNeighborSceneIds,
        worldPos: neighbors.worldPos ?? worldPos,
      }
    : undefined;

  // 1. Seamless Neighbor-Blended Continent Terrain + Natural Coastal Headland Skirts + Overlays
  const baseRig = buildHexMuseumBase(
    tile.id,
    tile.terrain,
    tile.sceneId,
    hexRadius,
    tracker,
    resolvedNeighbors
  );
  rootGroup.add(baseRig.baseGroup);

  // 2. Bespoke Sculpted Game of Thrones Miniature Diorama Scene seated on 3D terrain relief
  const sceneResult = buildSceneContent(
    tile,
    hexRadius,
    baseRig.terrainTopY,
    tracker,
    baseRig.sampleTerrainY
  );
  // Fill the circular apron + organic edge-knitting micro-foliage along matching Forest/Pasture seams (#60/#332)
  addFullCircleRimLandscaping(
    sceneResult.group,
    tracker,
    tile.terrain,
    tile.sceneId,
    hexRadius,
    baseRig.sampleTerrainY,
    resolvedNeighbors
  );
  rootGroup.add(sceneResult.group);

  // 3. Batch-merge static meshes per material (indexed merging + immediate dead-geometry disposal! #59/#148)
  mergeStaticMeshesInHex(
    sceneResult.group,
    tile.id,
    baseRig.terrainTopY,
    tracker,
    sceneResult.animate,
    true
  );
  mergeStaticMeshesInHex(
    baseRig.baseGroup,
    tile.id,
    baseRig.terrainTopY,
    tracker,
    undefined,
    true
  );

  // 4. Engraved Antique-Bronze Front-Rim Number Plaque seated along south inner limestone rim ledge
  const medallion = createTokenMedallion(
    tile.id,
    tile.numberToken,
    tile.pips,
    tile.resource,
    tile.tokenLetter,
    hexRadius,
    baseRig.terrainTopY,
    tracker,
    baseRig.sampleTerrainY
  );
  if (medallion) {
    rootGroup.add(medallion.group);
  }

  // 5. Localized GPU-Driven Per-Hex Micro-Weather (fog/rain/snow/leaves/embers/spray/pollen/sand)
  const weatherGroup = createHexWeather(
    tile.id,
    tile.sceneId,
    hexRadius,
    baseRig.terrainTopY,
    tracker
  );
  rootGroup.add(weatherGroup);

  // Sweep any remaining replaced sub-assembly geometries (e.g. windmill sails / waterwheels) so 0 dead geos linger (#148)
  pruneUnusedTrackedGeometries(rootGroup, tracker);

  // Ensure every mesh under rootGroup resolves tile.id cleanly on WebGL raycasts
  propagateHexUserData(rootGroup, tile.id);

  // Smoothly damped transition progress values (0..1)
  let robbedProgress = tile.hasRobber ? 1 : 0;
  let selectedProgress = 0;
  let producingProgress = 0;
  let tokenOpacityProgress = 1;
  let lastElapsedSec: number | null = null;

  return {
    group: rootGroup,

    update(elapsedSec: number, state: HexDioramaUpdateState): void {
      const dt =
        lastElapsedSec === null
          ? 1 / 60
          : Math.min(0.1, Math.max(0.001, elapsedSec - lastElapsedSec));
      lastElapsedSec = elapsedSec;

      const lerpRate = 1 - Math.exp(-dt * 8.5);
      robbedProgress += ((state.isRobbed ? 1 : 0) - robbedProgress) * lerpRate;
      selectedProgress +=
        ((state.isSelected ? 1 : 0) - selectedProgress) * lerpRate;
      producingProgress +=
        ((state.isProducing ? 1 : 0) - producingProgress) * lerpRate;

      const targetTokenOpacity =
        state.tokenOpacity === undefined
          ? 1
          : THREE.MathUtils.clamp(state.tokenOpacity, 0, 1);
      tokenOpacityProgress +=
        (targetTokenOpacity - tokenOpacityProgress) * lerpRate;
      if (targetTokenOpacity <= 0.001 && tokenOpacityProgress < 0.015) {
        tokenOpacityProgress = 0;
      } else if (targetTokenOpacity >= 0.999 && tokenOpacityProgress > 0.985) {
        tokenOpacityProgress = 1;
      }

      // Advance shared GPU flowing water & per-hex micro-weather shader uniforms
      updateFlowingWaterUniforms(elapsedSec);
      updateHexWeatherUniforms(elapsedSec);

      // Update scene-specific landmark animations (windmills, waterwheels, magma, embers, leaves, falcons)
      sceneResult.animate?.(elapsedSec);

      // Update plinth rim highlights & Night King robbed winter frost-mist ring
      baseRig.updateOverlays(
        elapsedSec,
        robbedProgress,
        selectedProgress,
        producingProgress
      );

      // Update front-rim antique-bronze number plaque bounce/glow, robbed frost & auto-fade
      medallion?.update(
        elapsedSec,
        robbedProgress,
        producingProgress,
        tokenOpacityProgress
      );
    },

    dispose(): void {
      sceneResult.dispose?.();
      tracker.dispose();
    },
  };
}
