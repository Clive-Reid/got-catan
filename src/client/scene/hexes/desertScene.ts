/**
 * 1 Collector-Grade Sculpted Game of Thrones Desert / Frozen Waste Diorama (`lands_of_always_winter`):
 * - Seamless sculpted glacial blue-slate permafrost basin (ZERO flat white pancake snow discs, ZERO radial spoke rods!)
 * - Animated softly shimmering frozen altar-ice pool glaze at center surrounding the gnarled frozen dead Weirwood stump
 * - 7 crisp faceted translucent glacier-jade (`ior: 1.62`) monoliths + trailing spiral frost crystal shards
 *   in the iconic White Walker / Children of the Forest 7-arm spiral + northern-lights frost shimmer motes!
 */

import * as THREE from 'three';
import { CoreDesertSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addBoulderCluster,
  createContactShadow,
  createFlowingWaterMaterial,
  createSculptedCrag,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

function buildLandsOfAlwaysWinter(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_lands_of_always_winter';

  const altarCenter = { x: 0, z: -0.05 * S };
  const altarY = yAt(altarCenter.x, altarCenter.z);

  // Subtle translucent frozen ice-mirror glaze nestled cleanly in the recessed flat central altar basin
  const frozenGlazeMat = tracker.trackMat(
    createFlowingWaterMaterial('pool', {
      deep: 0x264c6b,
      shallow: 0x7cb8d8,
      foam: 0xdff2ff,
      opacity: 0.72,
    })
  );
  const frozenGlaze = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.84 * S, 32)),
    frozenGlazeMat
  );
  frozenGlaze.rotation.x = -Math.PI / 2;
  frozenGlaze.position.set(altarCenter.x, 0.044 * S, altarCenter.z);
  frozenGlaze.userData.animated = true;
  group.add(frozenGlaze);

  // --- Central Frozen Dead Weirwood Stump & Gnarled Petrified Roots ---
  const stumpGroup = new THREE.Group();
  stumpGroup.position.set(altarCenter.x, 0.044 * S, altarCenter.z);
  group.add(stumpGroup);
  stumpGroup.add(createContactShadow(0.42 * S, 0.44, tracker));

  const frostedBarkMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcfe2f2,
      map: mats.birchWeirwood.map,
      bumpMap: mats.birchWeirwood.bumpMap,
      bumpScale: 0.016,
      roughness: 0.36,
      metalness: 0.06,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    })
  );

  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2 + 0.2;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.1 * S, 0.085 * S, Math.sin(a) * 0.1 * S),
      new THREE.Vector3(Math.cos(a + 0.16) * 0.22 * S, 0.032 * S, Math.sin(a + 0.16) * 0.22 * S),
      new THREE.Vector3(Math.cos(a + 0.04) * 0.36 * S, -0.008 * S, Math.sin(a + 0.04) * 0.36 * S),
    ]);
    const root = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(rootCurve, 8, 0.028 * S, 6, false)),
      frostedBarkMat
    );
    stumpGroup.add(root);
  }

  const deadStump = createSculptedCrag(
    0.145 * S,
    0.22 * S,
    0.15 * S,
    9,
    3,
    0.02 * S,
    'winter_stump',
    frostedBarkMat,
    tracker
  );
  deadStump.position.y = 0.075 * S;
  stumpGroup.add(deadStump);

  const ritualHeartMat = tracker.trackMat(mats.iceRuneGlow.clone());
  const ritualHeart = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.064 * S, 0)),
    ritualHeartMat
  );
  ritualHeart.position.y = 0.165 * S;
  stumpGroup.add(ritualHeart);

  // --- 7 Organically Sculpted Translucent Glacier-Jade Monoliths + Spiral Frost Crystal Shards ---
  const monolithCount = 7;
  const monolithMeshes: THREE.Mesh[] = [];
  const rawTrailStone = new THREE.ConeGeometry(0.048 * S, 0.15 * S, 6, 2);
  const spiralStoneGeo = tracker.trackGeo(
    displaceGeometry(rawTrailStone, 0.012 * S, 16, 'spiral_trail', {
      pinBottom: true,
      faceted: true,
    })
  );

  for (let arm = 0; arm < monolithCount; arm++) {
    const baseAngle = (arm / monolithCount) * Math.PI * 2;

    for (let step = 0; step < 4; step++) {
      const t = step / 4;
      const rad = (0.38 + t * 0.52) * S;
      const theta = baseAngle + t * 1.35;
      const sx = altarCenter.x + Math.cos(theta) * rad;
      const sz = altarCenter.z + Math.sin(theta) * rad;
      const sy = yAt(sx, sz);

      const trailStone = shadowMesh(
        spiralStoneGeo,
        step % 2 === 0 ? mats.frostBoulder : mats.glacialIce
      );
      const stScale = 0.72 + t * 0.44;
      trailStone.scale.set(stScale, stScale, stScale * 0.76);
      trailStone.position.set(sx, sy + 0.055 * stScale * S, sz);
      trailStone.rotation.y = -theta + 0.4;
      trailStone.rotation.z = Math.cos(theta) * 0.15;
      group.add(trailStone);
    }

    const monoTheta = baseAngle + 1.48;
    const monoRad = (0.98 + (arm % 2) * 0.1) * S;
    const monoH = (0.58 + (arm % 3) * 0.13) * S;
    const monoW = (0.118 + (arm % 2) * 0.02) * S;

    const mx = altarCenter.x + Math.cos(monoTheta) * monoRad;
    const mz = altarCenter.z + Math.sin(monoTheta) * monoRad;
    const my = yAt(mx, mz);

    const monoShadow = createContactShadow(monoW * 1.7, 0.44, tracker);
    monoShadow.position.set(mx, my + 0.005 * S, mz);
    group.add(monoShadow);

    const monolith = createSculptedCrag(
      monoW * 0.22,
      monoW,
      monoH,
      6,
      4,
      monoW * 0.22,
      `ice_monolith_${arm}`,
      mats.glacialIce,
      tracker
    );
    monolith.position.set(mx, my + monoH * 0.46, mz);
    monolith.rotation.y = -monoTheta;
    monolith.rotation.z = -Math.cos(monoTheta) * 0.15;
    monolith.rotation.x = -Math.sin(monoTheta) * 0.15;
    group.add(monolith);
    monolithMeshes.push(monolith);

    // Sculpted frosty slate & ice talus rocks cradling the outer rim of the monolith ring
    const cragX = altarCenter.x + Math.cos(monoTheta + 0.38) * 1.38 * S;
    const cragZ = altarCenter.z + Math.sin(monoTheta + 0.38) * 1.38 * S;
    addBoulderCluster(group, tracker, cragX, yAt(cragX, cragZ), cragZ, mats.frostBoulder, [
      0.13 * S,
      0.085 * S,
      0.06 * S,
    ]);
  }

  // Ethereal rising northern-lights frost shimmer motes
  const moteGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.018 * S, 0));
  const frostMotes: THREE.Mesh[] = [];
  for (let m = 0; m < 6; m++) {
    const mote = new THREE.Mesh(moteGeo, ritualHeartMat);
    group.add(mote);
    frostMotes.push(mote);
  }

  return {
    group,
    animate(elapsedSec: number) {
      ritualHeart.rotation.y = elapsedSec * 0.9;
      ritualHeartMat.emissiveIntensity =
        0.95 + 0.42 * Math.sin(elapsedSec * 2.4);

      for (let i = 0; i < monolithMeshes.length; i++) {
        const wave = 1 + 0.03 * Math.sin(elapsedSec * 2.1 - i * 0.9);
        monolithMeshes[i].scale.y = wave;
      }

      for (let i = 0; i < frostMotes.length; i++) {
        const cyc = (elapsedSec * 0.34 + i / frostMotes.length) % 1;
        const a = elapsedSec * 0.45 + i * 1.05;
        const r = (0.45 + 0.45 * cyc) * S;
        frostMotes[i].position.set(
          Math.cos(a) * r,
          altarY + (0.14 + cyc * 0.65) * S,
          Math.sin(a) * r
        );
        frostMotes[i].scale.setScalar(Math.sin(cyc * Math.PI));
      }
    },
  };
}

export function buildDesertScene(
  sceneId: CoreDesertSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  switch (sceneId) {
    case 'lands_of_always_winter':
      return buildLandsOfAlwaysWinter(hexRadius, terrainTopY, tracker, sampleY);
    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}
