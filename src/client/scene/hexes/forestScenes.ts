/**
 * 4 Collector-Grade Sculpted Game of Thrones Forest Dioramas (`lumber`):
 * 1. `wolfswood_godswood` — Gnarled bone-white Weirwood heart tree with displaced roots, weeping carved Old Gods face & multi-tiered crimson leaf canopy, obsidian mirror pool with ripples, runestones & northern pines.
 * 2. `haunted_forest` — Sculpted snowy crag of the Fist of the First Men crowned by an ancient weathered dry-stone ringwall, flickering Night's Watch watchfire brazier with rising sparks, snow-laden sentinel pines & frost boulders.
 * 3. `kingswood_hunt` — Carved woodland brook & ashlar stone arch footbridge, crimson-and-gold striped royal hunting pavilion with fluttering gilded pennant, mossy fallen logs & warm russet/gold autumn oaks.
 * 4. `deepwood_motte` — Organically sculpted timber-and-earth motte hill with corduroy logging trail, sharpened cedar palisade wall, wood-shingled northern watchtower keep with glowing slits & emerald cedar forest.
 */

import * as THREE from 'three';
import { CoreForestSceneId } from '../../../shared';
import {
  addArchedWindow,
  addBoulderCluster,
  addBroadleafTree,
  addOrganicShrub,
  addPineTree,
  addSculptedArchGate,
  addTowerCrenellations,
  applyPainterlyVertexGradient,
  createContactShadow,
  createFlowingRiverRibbon,
  createFlowingWaterMaterial,
  createSculptedCrag,
  createSmoothMound,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

export interface SceneBuildResult {
  group: THREE.Group;
  animate?: (elapsedSec: number) => void;
}

export type TerrainHeightSampler = (x: number, z: number) => number;

// ============================================================================
// 1. Wolfswood & Winterfell Godswood (`wolfswood_godswood`)
// ============================================================================

function buildWolfswoodGodswood(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_wolfswood_godswood';

  // Sculpted ancient gnarled bone-white Weirwood rooted directly into the continuous mossy forest terrain
  const knollPos = { x: -0.26 * S, z: -0.36 * S };
  // Crisp mossy granite garden rocks lining the mossy path toward the obsidian pool (zero flat pancakes!)
  for (const [sx, sz] of [
    [-0.12, 0.18],
    [0.14, 0.24],
    [-0.58, 0.2],
  ] as const) {
    addBoulderCluster(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, mats.northernGranite, [
      0.068 * S,
      0.048 * S,
    ]);
  }

  // Live Animated Rippling Dark Obsidian Godswood Mirror Pool on the eastern flank
  const poolPos = { x: 0.56 * S, z: -0.06 * S };
  const poolY = yAt(poolPos.x, poolPos.z);
  const poolBasinRaw = new THREE.CylinderGeometry(0.56 * S, 0.62 * S, 0.048 * S, 20, 1);
  const poolBasinGeo = tracker.trackGeo(
    displaceGeometry(poolBasinRaw, 0.025 * S, 6, 'godswood_pool', { pinBottom: true })
  );
  const poolBasin = shadowMesh(poolBasinGeo, mats.northernGranite, false, true);
  poolBasin.scale.set(1.12, 1, 0.84);
  poolBasin.position.set(poolPos.x, poolY + 0.012 * S, poolPos.z);
  group.add(poolBasin);

  const godswoodWaterMat = tracker.trackMat(
    createFlowingWaterMaterial('pool', {
      deep: 0x091321,
      shallow: 0x162d47,
      foam: 0x7da4c4,
      opacity: 0.96,
    })
  );
  const poolWater = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.51 * S, 28)),
    godswoodWaterMat
  );
  poolWater.scale.set(1.12, 0.84, 1);
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(poolPos.x, poolY + 0.04 * S, poolPos.z);
  poolWater.userData.animated = true;
  group.add(poolWater);

  // Subtle concentric ripples on the obsidian pool
  const rippleMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const rippleRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.RingGeometry(0.14 * S, 0.175 * S, 28)),
    rippleMat
  );
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.set(poolPos.x - 0.06 * S, poolY + 0.045 * S, poolPos.z - 0.02 * S);
  group.add(rippleRing);

  // --- Ancient Bone-White Gnarled Weirwood Heart Tree ---
  const weirwood = new THREE.Group();
  weirwood.position.set(
    knollPos.x,
    yAt(knollPos.x, knollPos.z),
    knollPos.z
  );
  group.add(weirwood);

  const treeShadow = createContactShadow(0.62 * S, 0.56, tracker);
  treeShadow.position.y = 0.012 * S;
  weirwood.add(treeShadow);

  // 6 organic twisting bone-white root buttresses clutching the mossy knoll
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.11 * S, 0.16 * S, Math.sin(a) * 0.11 * S),
      new THREE.Vector3(Math.cos(a + 0.18) * 0.25 * S, 0.07 * S, Math.sin(a + 0.18) * 0.25 * S),
      new THREE.Vector3(Math.cos(a + 0.05) * 0.4 * S, -0.02 * S, Math.sin(a + 0.05) * 0.4 * S),
    ]);
    const root = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(rootCurve, 10, 0.044 * S, 7, false)),
      mats.birchWeirwood
    );
    weirwood.add(root);
  }

  // Organic Flared LatheGeometry Bone-White Weirwood Trunk (replaces straight cylinder!)
  const trunkProfile = [
    new THREE.Vector2(0.28 * S, 0.0),
    new THREE.Vector2(0.23 * S, 0.08 * S),
    new THREE.Vector2(0.185 * S, 0.24 * S),
    new THREE.Vector2(0.165 * S, 0.42 * S),
    new THREE.Vector2(0.19 * S, 0.56 * S),
    new THREE.Vector2(0.14 * S, 0.6 * S),
  ];
  const rawTrunk = new THREE.LatheGeometry(trunkProfile, 14);
  const trunkGeo = tracker.trackGeo(
    displaceGeometry(rawTrunk, 0.018 * S, 8, 'weirwood_trunk', { pinBottom: true })
  );
  const trunk = shadowMesh(trunkGeo, mats.birchWeirwood);
  weirwood.add(trunk);

  // Sculpted Almond-Carved Old Gods Face + Teardrop Crimson Sap Tears (zero BoxGeometry face bars!)
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0.095 * S, 0.3 * S, 0.148 * S);
  faceGroup.rotation.y = 0.48;
  weirwood.add(faceGroup);

  const sapMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xa6161d,
      emissive: 0x5c090d,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      clearcoat: 0.9,
    })
  );

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.022 * S, 8, 6)),
      sapMat
    );
    eye.scale.set(1.25, 0.5, 0.55);
    eye.position.set(side * 0.044 * S, 0.05 * S, 0);
    eye.rotation.z = side * -0.18;
    faceGroup.add(eye);

    const tearCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.044 * S, 0.036 * S, 0.004 * S),
      new THREE.Vector3(side * 0.048 * S, -0.006 * S, 0.008 * S),
      new THREE.Vector3(side * 0.042 * S, -0.052 * S, 0.005 * S),
    ]);
    const tear = new THREE.Mesh(
      tracker.trackGeo(new THREE.TubeGeometry(tearCurve, 6, 0.006 * S, 5, false)),
      sapMat
    );
    faceGroup.add(tear);
  }

  const mouth = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.026 * S, 8, 6)),
    sapMat
  );
  mouth.scale.set(1.3, 0.58, 0.52);
  mouth.position.set(0, -0.038 * S, 0);
  faceGroup.add(mouth);

  // 7 graceful spreading bone-white Weirwood limbs visible beneath airy, smooth-shaded Studio Ghibli crimson leaf clouds!
  const crimsonDeepMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7d191f,
      emissive: 0x240507,
      emissiveIntensity: 0.16,
      map: mats.weirwoodCrimson.map,
      bumpMap: mats.weirwoodCrimson.bumpMap,
      bumpScale: 0.014,
      roughness: 0.76,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    })
  );
  const crimsonMidMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa22127,
      emissive: 0x2f0608,
      emissiveIntensity: 0.17,
      map: mats.weirwoodCrimson.map,
      bumpMap: mats.weirwoodCrimson.bumpMap,
      bumpScale: 0.014,
      roughness: 0.74,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    })
  );
  const crimsonBrightMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc22b31,
      emissive: 0x3a0709,
      emissiveIntensity: 0.18,
      map: mats.weirwoodCrimson.map,
      bumpMap: mats.weirwoodCrimson.bumpMap,
      bumpScale: 0.014,
      roughness: 0.72,
      envMapIntensity: 0.3,
      vertexColors: true,
      flatShading: false,
    })
  );

  const limbConfigs = [
    { cx: -0.44, cy: 0.72, cz: 0.22, r: 0.165 },
    { cx: 0.44, cy: 0.76, cz: -0.16, r: 0.17 },
    { cx: -0.34, cy: 0.74, cz: -0.38, r: 0.165 },
    { cx: 0.34, cy: 0.7, cz: 0.28, r: 0.155 },
    { cx: -0.1, cy: 0.94, cz: -0.12, r: 0.185 },
    { cx: 0.18, cy: 0.9, cz: -0.32, r: 0.155 },
    { cx: -0.22, cy: 0.86, cz: 0.08, r: 0.15 },
  ];

  limbConfigs.forEach((b, idx) => {
    const midY = 0.52 + (idx % 2) * 0.06;
    const boughCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.44 * S, 0),
      new THREE.Vector3(b.cx * 0.48 * S, midY * S, b.cz * 0.48 * S),
      new THREE.Vector3(b.cx * 0.96 * S, (b.cy - 0.03) * S, b.cz * 0.96 * S),
    ]);
    const branch = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(boughCurve, 10, 0.034 * S, 8, false)),
      mats.birchWeirwood
    );
    weirwood.add(branch);

    // Pair of smooth billowing gouache crimson foliage clouds per limb leaving white forks visible underneath!
    for (let sub = 0; sub < 2; sub++) {
      const subR = b.r * (sub === 0 ? 1.02 : 0.78);
      const rawLeaf = new THREE.SphereGeometry(subR * S, 10, 7);
      const organicLeaf = tracker.trackGeo(
        displaceGeometry(rawLeaf, subR * 0.15 * S, 11, `weir_leaf_${idx}_${sub}`, {
          faceted: false,
          yScale: 0.55,
        })
      );
      const ly = (b.cy + (sub === 1 ? 0.075 : 0.02)) * S;
      applyPainterlyVertexGradient(organicLeaf, {
        topHex: 0xfff6de,
        midHex: 0xf7f2ee,
        botHex: 0x5c486b,
        yMin: 0.56 * S,
        yMax: 1.08 * S,
        yOffset: ly,
        seed: idx * 7 + sub * 13,
      });
      const leafMat =
        (idx + sub) % 3 === 0
          ? crimsonMidMat
          : (idx + sub) % 3 === 1
          ? crimsonDeepMat
          : crimsonBrightMat;
      const leafCluster = shadowMesh(organicLeaf, leafMat);
      leafCluster.scale.set(1.28, 0.6, 1.18);
      leafCluster.position.set(
        (b.cx + (sub === 1 ? (idx % 2 === 0 ? 0.11 : -0.11) : 0)) * S,
        ly,
        (b.cz + (sub === 1 ? -0.07 : 0)) * S
      );
      weirwood.add(leafCluster);
    }
  });

  // Fallen crimson 5-pointed leaf drift (floating gently atop the obsidian pool or resting on dry moss — ZERO submerged leaves!)
  const fallenLeafGeo = tracker.trackGeo(new THREE.CircleGeometry(0.036 * S, 5));
  const poolSurfaceY = poolY + 0.04 * S;
  for (const [lx, lz] of [
    [0.18, -0.08],
    [0.34, 0.14],
    [0.64, -0.22],
    [-0.04, 0.08],
    [-0.52, -0.06],
    [0.44, -0.18],
    [-0.22, 0.22],
    [0.24, -0.34],
  ] as const) {
    const dxPool = (lx - 0.56) / 0.6;
    const dzPool = (lz + 0.06) / 0.46;
    const overPool = dxPool * dxPool + dzPool * dzPool <= 1.05;
    const leafY = overPool
      ? Math.max(yAt(lx * S, lz * S) + 0.022 * S, poolSurfaceY + 0.004 * S)
      : yAt(lx * S, lz * S) + 0.022 * S;
    const leaf = new THREE.Mesh(fallenLeafGeo, crimsonBrightMat);
    leaf.rotation.x = -Math.PI / 2;
    leaf.rotation.z = lx * 4.1;
    leaf.position.set(lx * S, leafY, lz * S);
    group.add(leaf);
  }

  // Carved First Men Standing Runestone & Granite Boulders firmly grounded on dry mossy earth outside the pool!
  const runestone = createSculptedCrag(
    0.045 * S,
    0.095 * S,
    0.3 * S,
    6,
    3,
    0.018 * S,
    'wolf_runestone',
    mats.northernGranite,
    tracker
  );
  runestone.position.set(1.12 * S, yAt(1.12 * S, -0.38 * S) + 0.14 * S, -0.38 * S);
  runestone.rotation.z = 0.08;
  group.add(runestone);

  addBoulderCluster(group, tracker, 1.12 * S, yAt(1.12 * S, -0.06 * S), -0.06 * S, mats.northernGranite, [
    0.15 * S,
    0.1 * S,
    0.08 * S,
  ]);
  addBoulderCluster(group, tracker, 0.18 * S, yAt(0.18 * S, -0.92 * S), -0.92 * S, mats.northernGranite, [
    0.14 * S,
    0.09 * S,
  ]);
  addBoulderCluster(group, tracker, -0.88 * S, yAt(-0.88 * S, 0.36 * S), 0.36 * S, mats.northernGranite, [
    0.13 * S,
    0.085 * S,
  ]);

  // Dense northern Wolfswood sentinel pines framing the sacred glade
  const pinePositions = [
    [-1.08, -0.34, 1.18],
    [-0.86, -0.82, 1.3],
    [-0.36, -1.16, 1.16],
    [0.44, -1.06, 1.24],
    [0.98, -0.68, 1.12],
    [-1.06, 0.14, 1.04],
    [0.96, 0.34, 0.98],
  ] as const;

  pinePositions.forEach(([px, pz, sc], idx) => {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: idx % 2 === 0 ? mats.pineDark : mats.pineEmerald,
    });
  });

  // Gentle drifting red Weirwood leaf motes
  const driftingLeaves: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const dl = new THREE.Mesh(fallenLeafGeo, crimsonBrightMat);
    const bx = (-0.28 + (i - 1.5) * 0.24) * S;
    const bz = (-0.26 + (i % 2) * 0.2) * S;
    dl.position.set(bx, y0 + 0.55 * S, bz);
    group.add(dl);
    driftingLeaves.push({ mesh: dl, baseX: bx, baseZ: bz, phase: i * 1.7 });
  }

  return {
    group,
    animate(elapsedSec: number) {
      const t = (elapsedSec * 0.42) % 1;
      const scale = 0.6 + t * 1.55;
      rippleRing.scale.set(scale, scale, 1);
      rippleMat.opacity = (1 - t) * 0.34;

      for (const dl of driftingLeaves) {
        const cycle = ((elapsedSec * 0.24 + dl.phase) % 1);
        dl.mesh.position.set(
          dl.baseX + Math.sin(elapsedSec * 1.4 + dl.phase) * 0.14 * S,
          y0 + (0.72 - cycle * 0.62) * S,
          dl.baseZ + Math.cos(elapsedSec * 1.1 + dl.phase) * 0.1 * S
        );
        dl.mesh.rotation.set(elapsedSec * 1.6, elapsedSec * 1.1, cycle * 3.2);
      }
    },
  };
}

// ============================================================================
// 2. The Haunted Forest & Fist of the First Men (`haunted_forest`)
// ============================================================================

function buildHauntedForest(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_haunted_forest';

  const fortCenter = { x: -0.04 * S, z: -0.28 * S };
  const baseY = yAt(fortCenter.x, fortCenter.z);

  // Organically Sculpted Craggy Frost-Slate Hilltop of the Fist of the First Men
  const lowerHill = createSculptedCrag(
    0.74 * S,
    0.98 * S,
    0.2 * S,
    14,
    3,
    0.06 * S,
    'fist_hill_rock',
    mats.darkSlate,
    tracker
  );
  lowerHill.position.set(fortCenter.x, baseY + 0.08 * S, fortCenter.z);
  group.add(lowerHill);

  const snowCrown = createSmoothMound(
    0.66 * S,
    0.78 * S,
    0.1 * S,
    18,
    2,
    0.02 * S,
    'fist_hill_snow',
    mats.snowPure,
    tracker
  );
  snowCrown.position.set(fortCenter.x, baseY + 0.21 * S, fortCenter.z);
  group.add(snowCrown);

  const fortTopY = baseY + 0.26 * S;

  // Ancient Prehistoric Weathered Megalithic Ringwall of the Fist of the First Men
  const ringRadius = 0.56 * S;
  const blockCount = 16;
  for (let i = 0; i < blockCount; i++) {
    if (i === 3 || i === 4) continue; // Breached south-east approach ramp
    const angle = (i / blockCount) * Math.PI * 2;
    const bx = fortCenter.x + Math.cos(angle) * ringRadius;
    const bz = fortCenter.z + Math.sin(angle) * ringRadius;
    const blockH = (0.14 + (i % 3) * 0.048) * S;

    // Sculpted irregular prehistoric megalith stone (replaces boxy wall rectangles!)
    const wallBlock = createSculptedCrag(
      0.085 * S,
      0.115 * S,
      blockH,
      7,
      2,
      0.022 * S,
      `fist_wall_${i}`,
      i % 4 === 0 ? mats.frostBoulder : mats.northernGranite,
      tracker
    );
    wallBlock.scale.set(1.2, 1, 0.72);
    wallBlock.position.set(bx, fortTopY + blockH * 0.44, bz);
    wallBlock.rotation.y = -angle + Math.PI / 2;
    group.add(wallBlock);

    if (i % 2 === 0) {
      const snowCap = createSmoothMound(
        0.072 * S,
        0.095 * S,
        0.036 * S,
        8,
        1,
        0.008 * S,
        `fist_w_snow_${i}`,
        mats.snowPure,
        tracker
      );
      snowCap.scale.set(1.18, 1, 0.72);
      snowCap.position.set(bx, fortTopY + blockH * 0.92, bz);
      snowCap.rotation.y = -angle + Math.PI / 2;
      group.add(snowCap);
    }
  }

  // Night's Watch Black Wool Ranger Tents (graceful smooth-draped 18-seg conical bell-tents — zero 6-sided pyramids!)
  const tentShadow = createContactShadow(0.22 * S, 0.5, tracker);
  tentShadow.position.set(fortCenter.x - 0.22 * S, fortTopY + 0.005 * S, fortCenter.z - 0.14 * S);
  group.add(tentShadow);

  const makeBellTentGeo = (r: number, h: number, segs: number) =>
    tracker.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(r, 0),
          new THREE.Vector2(r * 0.72, h * 0.32),
          new THREE.Vector2(r * 0.38, h * 0.68),
          new THREE.Vector2(r * 0.08, h * 0.94),
          new THREE.Vector2(0, h),
        ],
        segs
      )
    );

  const woolTentMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c303a,
      roughness: 0.88,
      envMapIntensity: 0.26,
    })
  );
  const rangerTent = shadowMesh(makeBellTentGeo(0.17 * S, 0.24 * S, 18), woolTentMat);
  rangerTent.position.set(fortCenter.x - 0.22 * S, fortTopY, fortCenter.z - 0.14 * S);
  rangerTent.rotation.y = 0.6;
  group.add(rangerTent);

  // Second Night's Watch pitched ranger tent + wooden campfire log benches inside ringfort
  const rangerTent2 = shadowMesh(makeBellTentGeo(0.135 * S, 0.19 * S, 16), mats.darkSlate);
  rangerTent2.position.set(fortCenter.x - 0.06 * S, fortTopY, fortCenter.z - 0.3 * S);
  rangerTent2.rotation.y = -0.4;
  group.add(rangerTent2);

  for (const [lx, lz, rot] of [
    [0.24, -0.08, 0.9],
    [0.02, 0.22, -0.25],
  ] as const) {
    const benchLog = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.024 * S, 0.026 * S, 0.18 * S, 10)),
      mats.darkTimber
    );
    benchLog.rotation.z = Math.PI / 2;
    benchLog.rotation.y = rot;
    benchLog.position.set(fortCenter.x + lx * S, fortTopY + 0.024 * S, fortCenter.z + lz * S);
    group.add(benchLog);
  }

  // Central Night's Watch Wrought-Iron Watchfire Brazier + Rising Fire Embers
  const brazierGroup = new THREE.Group();
  brazierGroup.position.set(fortCenter.x + 0.08 * S, fortTopY, fortCenter.z + 0.04 * S);
  group.add(brazierGroup);
  brazierGroup.add(createContactShadow(0.2 * S, 0.52, tracker));

  const bowl = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.155 * S, 0.085 * S, 0.115 * S, 12)),
    mats.weatheredIron
  );
  bowl.position.y = 0.13 * S;
  brazierGroup.add(bowl);

  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const leg = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.016 * S, 0.022 * S, 0.14 * S, 6)),
      mats.weatheredIron
    );
    leg.position.set(Math.cos(a) * 0.082 * S, 0.065 * S, Math.sin(a) * 0.082 * S);
    leg.rotation.z = -Math.cos(a) * 0.25;
    leg.rotation.x = Math.sin(a) * 0.25;
    brazierGroup.add(leg);
  }

  const flameMat = tracker.trackMat(mats.emberFire.clone());
  const flameMain = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.11 * S, 0.25 * S, 7)),
    flameMat
  );
  flameMain.position.y = 0.26 * S;
  brazierGroup.add(flameMain);

  const flameCore = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.068 * S, 0.175 * S, 6)),
    mats.warmLantern
  );
  flameCore.position.y = 0.24 * S;
  brazierGroup.add(flameCore);

  // Rising glowing sparks above the watchfire
  const sparkGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.016 * S, 0));
  const sparks: THREE.Mesh[] = [];
  for (let sp = 0; sp < 4; sp++) {
    const spark = new THREE.Mesh(sparkGeo, mats.warmLantern);
    brazierGroup.add(spark);
    sparks.push(spark);
  }

  // Icy Blue Frost Boulders & Snow-Laden Sentinel Pines encircling the Fist
  addBoulderCluster(group, tracker, 0.92 * S, yAt(0.92 * S, 0.18 * S), 0.18 * S, mats.frostBoulder, [
    0.16 * S,
    0.11 * S,
    0.08 * S,
  ]);
  addBoulderCluster(group, tracker, -0.96 * S, yAt(-0.96 * S, 0.28 * S), 0.28 * S, mats.frostBoulder, [
    0.15 * S,
    0.095 * S,
  ]);

  const sentinelPines = [
    [-1.12, -0.26, 1.18],
    [-0.92, -0.82, 1.26],
    [-0.32, -1.22, 1.15],
    [0.42, -1.16, 1.22],
    [0.98, -0.74, 1.18],
    [1.1, -0.18, 1.08],
    [-0.78, 0.54, 0.98],
    [0.78, 0.52, 0.95],
  ] as const;

  for (const [px, pz, sc] of sentinelPines) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      snowCapped: true,
      foliageMat: mats.pineDark,
    });
  }

  return {
    group,
    animate(elapsedSec: number) {
      const flicker =
        1 +
        0.14 * Math.sin(elapsedSec * 9.3) +
        0.08 * Math.cos(elapsedSec * 14.7);
      flameMain.scale.set(
        0.94 + 0.08 * Math.sin(elapsedSec * 7.1),
        flicker,
        0.94 + 0.08 * Math.cos(elapsedSec * 8.3)
      );
      flameMain.rotation.y = elapsedSec * 1.4;
      flameMat.emissiveIntensity = 1.45 + 0.48 * flicker;

      for (let i = 0; i < sparks.length; i++) {
        const cycle = (elapsedSec * 0.72 + i * 0.25) % 1;
        sparks[i].position.set(
          Math.sin(elapsedSec * 3.1 + i * 2.1) * 0.07 * S,
          (0.32 + cycle * 0.32) * S,
          Math.cos(elapsedSec * 2.6 + i * 1.7) * 0.07 * S
        );
        sparks[i].scale.setScalar(1 - cycle * 0.7);
      }
    },
  };
}

// ============================================================================
// 3. The Kingswood Royal Hunt (`kingswood_hunt`)
// ============================================================================

function buildKingswoodHunt(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_kingswood_hunt';

  // Live Animated Flowing Woodland Brook sitting cleanly inside the carved Kingswood valley!
  const brookY = 0.046 * S;
  const brookPoints = [
    new THREE.Vector3(-1.54 * S, brookY, -0.194 * S),
    new THREE.Vector3(-0.76 * S, brookY, -0.065 * S),
    new THREE.Vector3(-0.08 * S, brookY, 0.047 * S),
    new THREE.Vector3(0.68 * S, brookY, 0.172 * S),
    new THREE.Vector3(1.48 * S, brookY, 0.304 * S),
  ];
  const brookCurve = new THREE.CatmullRomCurve3(brookPoints);
  const brookWaterMat = createFlowingWaterMaterial('river');
  const brookMesh = createFlowingRiverRibbon(
    brookCurve,
    0.26 * S,
    30,
    brookY,
    brookWaterMat,
    tracker,
    true
  );
  group.add(brookMesh);

  // True Hollow Vaulted Ashlar Stone Arch Footbridge spanning STRICTLY PERPENDICULAR across the brook (#137)!
  // Brook tangent T = (0.9866, 0, +0.1628) -> rotation.y = -Math.atan2(0.165, 1) puts local X along brook & local Z across both banks!
  const bridgePos = { x: -0.22 * S, z: 0.024 * S };
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(bridgePos.x, 0, bridgePos.z);
  bridgeGroup.rotation.y = -Math.atan2(0.165, 1.0);
  group.add(bridgeGroup);

  const bHalfSpan = 0.27 * S; // Spans 0.54 S cleanly across 0.26 S brook into BOTH dry mossy banks!
  const bWidth = 0.21 * S;
  const archProfile = new THREE.Shape();
  // Bridge elevation profile in local (Z, Y) -> extruded along local X (width), centered at x=0
  archProfile.moveTo(-bHalfSpan, 0.0);
  archProfile.lineTo(-0.14 * S, 0.0);
  archProfile.absarc(0, 0.03 * S, 0.14 * S, Math.PI, 0, true);
  archProfile.lineTo(bHalfSpan, 0.0);
  archProfile.lineTo(bHalfSpan, 0.14 * S);
  archProfile.quadraticCurveTo(0, 0.25 * S, -bHalfSpan, 0.14 * S);
  archProfile.closePath();

  const bridgeArchGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(archProfile, {
      depth: bWidth,
      bevelEnabled: true,
      bevelSize: 0.008 * S,
      bevelThickness: 0.008 * S,
      bevelSegments: 1,
    })
  );
  // Rotate so shape X -> local Z (span across river), shape Y -> local Y (height), extrude Z -> local X (width)
  bridgeArchGeo.translate(0, 0, -bWidth * 0.5);
  bridgeArchGeo.rotateY(Math.PI / 2);
  bridgeGroup.add(shadowMesh(bridgeArchGeo, mats.creamLimestone));

  // Twin low stone parapet curbs flanking the curved footbridge deck
  const parapetShape = new THREE.Shape();
  parapetShape.moveTo(-bHalfSpan, 0.135 * S);
  parapetShape.quadraticCurveTo(0, 0.245 * S, bHalfSpan, 0.135 * S);
  parapetShape.lineTo(bHalfSpan, 0.18 * S);
  parapetShape.quadraticCurveTo(0, 0.29 * S, -bHalfSpan, 0.18 * S);
  parapetShape.closePath();
  const parapetGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(parapetShape, { depth: 0.028 * S, bevelEnabled: false })
  );
  parapetGeo.translate(0, 0, -0.014 * S);
  parapetGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const wall = shadowMesh(parapetGeo, mats.northernGranite);
    wall.position.x = side * (bWidth * 0.44);
    bridgeGroup.add(wall);
  }

  // --- Dignified Medieval Royal Hunting Pavilion (deep burgundy velvet & antique parchment-linen, NOT circus stripes!) ---
  const pavPos = { x: 0.34 * S, z: -0.46 * S };
  const pavilion = new THREE.Group();
  pavilion.position.set(pavPos.x, yAt(pavPos.x, pavPos.z), pavPos.z);
  group.add(pavilion);
  pavilion.add(createContactShadow(0.5 * S, 0.5, tracker));

  const royalBurgundyMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e1b23,
      roughness: 0.68,
      side: THREE.DoubleSide,
    })
  );
  const royalLinenMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0d5bf,
      map: mats.yurtFelt.map,
      bumpMap: mats.yurtFelt.bumpMap,
      bumpScale: 0.01,
      roughness: 0.86,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    })
  );

  const tentRadius = 0.39 * S;
  const wallH = 0.25 * S;
  const roofH = 0.31 * S;
  const sides = 12;

  // Smooth circular timber camp deck beneath the royal pavilion (24 silky segments!)
  const tentFloor = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(tentRadius * 1.06, tentRadius * 1.1, 0.03 * S, 24)),
    mats.darkTimber
  );
  tentFloor.position.y = 0.015 * S;
  pavilion.add(tentFloor);

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const clothMat = i % 2 === 0 ? royalBurgundyMat : royalLinenMat;

    if (i !== 3) {
      // 3 smooth radial sub-segments per cloth stripe -> 36-segment silky circular draped pavilion!
      const wallSeg = shadowMesh(
        tracker.trackGeo(
          new THREE.CylinderGeometry(
            tentRadius,
            tentRadius * 1.045,
            wallH,
            3,
            1,
            true,
            a0,
            a1 - a0
          )
        ),
        clothMat
      );
      wallSeg.position.y = wallH * 0.5 + 0.02 * S;
      pavilion.add(wallSeg);
    } else {
      // Draped open royal entrance revealing warm glowing hearth glow
      const lanternCore = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.12 * S, 0.15 * S, wallH * 0.78, 16)),
        mats.warmLantern
      );
      lanternCore.position.y = wallH * 0.44 + 0.02 * S;
      pavilion.add(lanternCore);
    }

    // Slender exterior oak perimeter tent poles
    if (i % 2 === 0) {
      const pole = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, wallH * 1.08, 8)),
        mats.darkTimber
      );
      pole.position.set(
        Math.cos(a0) * tentRadius * 1.02,
        wallH * 0.52 + 0.02 * S,
        Math.sin(a0) * tentRadius * 1.02
      );
      pavilion.add(pole);
    }
  }

  // Graceful concave swept medieval pavilion roof via silky 24-segment LatheGeometry (zero jagged 8-sided prism!)
  const roofProfile = [
    new THREE.Vector2(tentRadius * 1.14, 0),
    new THREE.Vector2(tentRadius * 0.86, roofH * 0.28),
    new THREE.Vector2(tentRadius * 0.49, roofH * 0.62),
    new THREE.Vector2(tentRadius * 0.15, roofH * 0.9),
    new THREE.Vector2(0, roofH),
  ];
  const pavilionRoof = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(roofProfile, 24)),
    royalBurgundyMat
  );
  pavilionRoof.position.y = wallH + 0.02 * S;
  pavilion.add(pavilionRoof);

  // Scalloped golden drapery valance skirt beneath the antique-brass eaves collar!
  const valanceGeo = new THREE.CylinderGeometry(
    tentRadius * 1.11,
    tentRadius * 1.135,
    0.044 * S,
    24,
    1,
    true
  );
  const vPos = valanceGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const vy = vPos.getY(i);
    if (vy < 0) {
      const ang = Math.atan2(vPos.getZ(i), vPos.getX(i));
      const wave = Math.sin(ang * 12) * 0.012 * S;
      vPos.setY(i, vy + wave);
    }
  }
  valanceGeo.computeVertexNormals();
  tracker.trackGeo(valanceGeo);
  const valance = shadowMesh(valanceGeo, mats.goldCloth);
  valance.position.y = wallH - 0.002 * S;
  pavilion.add(valance);

  // Antique-brass eaves collar & center finial mast
  const goldCollar = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(tentRadius * 1.11, 0.018 * S, 8, 28)),
    mats.brushedBrass
  );
  goldCollar.rotation.x = Math.PI / 2;
  goldCollar.position.y = wallH + 0.02 * S;
  pavilion.add(goldCollar);

  const mast = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.013 * S, 0.018 * S, 0.25 * S, 12)),
    mats.goldLeaf
  );
  mast.position.y = wallH + roofH + 0.12 * S;
  pavilion.add(mast);

  // Animated Fluttering Antique-Gold Royal Pennant
  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, wallH + roofH + 0.22 * S, 0);
  pavilion.add(pennantPivot);

  const pennantFlag = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.052 * S, 0.24 * S, 3)),
    mats.goldCloth
  );
  pennantFlag.rotation.z = -Math.PI / 2;
  pennantFlag.scale.set(0.32, 1, 1);
  pennantFlag.position.set(0.12 * S, -0.02 * S, 0);
  pennantPivot.add(pennantFlag);

  // Moss-covered Fallen Oak Logs & Woodland Boulders (smooth 12-seg timber!)
  const mossMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a6432,
      map: mats.pineDark.map,
      bumpMap: mats.pineDark.bumpMap,
      bumpScale: 0.018,
      roughness: 0.86,
      envMapIntensity: 0.28,
    })
  );
  for (const lc of [
    { x: -0.68, z: 0.34, ry: 0.45, len: 0.46 },
    { x: 0.84, z: -0.08, ry: -0.65, len: 0.38 },
  ]) {
    const fallenLog = new THREE.Group();
    fallenLog.position.set(lc.x * S, yAt(lc.x * S, lc.z * S) + 0.042 * S, lc.z * S);
    fallenLog.rotation.y = lc.ry;
    group.add(fallenLog);

    const logBody = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.052 * S, 0.062 * S, lc.len * S, 12)),
      mats.darkTimber
    );
    logBody.rotation.z = Math.PI / 2;
    fallenLog.add(logBody);

    const mossStrip = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(lc.len * 0.72 * S, 0.024 * S, 0.068 * S)),
      mossMat
    );
    mossStrip.position.y = 0.048 * S;
    fallenLog.add(mossStrip);
  }

  addBoulderCluster(group, tracker, -0.66 * S, yAt(-0.66 * S, -0.34 * S), -0.34 * S, mats.northernGranite, [
    0.11 * S,
    0.07 * S,
  ]);

  // --- Pass 5 True Dense Royal Autumn FOREST encircling the Kingswood Pavilion Glade (16 Layered Trees + Knight Tent + Ferns!) ---
  const autumnOaks = [
    { x: -0.94, z: -0.58, sc: 1.24, gold: true },
    { x: -0.42, z: -0.98, sc: 1.32, gold: false },
    { x: 0.24, z: -1.16, sc: 1.18, gold: true },
    { x: 1.02, z: -0.62, sc: 1.24, gold: false },
    { x: -1.14, z: 0.24, sc: 1.14, gold: false },
    { x: 0.92, z: 0.56, sc: 1.08, gold: true },
    // Dense second canopy ring filling all formerly bare green lawn aprons (strictly clear of brook & token pocket!)
    { x: -0.78, z: -0.96, sc: 1.06, gold: false },
    { x: 0.72, z: -0.98, sc: 1.12, gold: true },
    { x: -1.24, z: -0.42, sc: 1.02, gold: true },
    { x: 1.24, z: -0.22, sc: 1.04, gold: true },
    { x: -0.94, z: 0.58, sc: 1.04, gold: true },
    { x: -0.64, z: 0.64, sc: 0.96, gold: false },
    { x: 0.58, z: 0.68, sc: 0.98, gold: false },
    { x: 1.06, z: 0.52, sc: 0.94, gold: false },
  ];
  for (const oak of autumnOaks) {
    addBroadleafTree(
      group,
      tracker,
      oak.x * S,
      yAt(oak.x * S, oak.z * S),
      oak.z * S,
      oak.sc * S,
      oak.gold ? mats.autumnGold : mats.autumnRusset
    );
  }
  // Accent deep-emerald Kingswood pines interwoven among the golden oaks (strictly on dry banks!)
  for (const [px, pz, sc] of [
    [-0.12, -1.14, 0.98],
    [-1.12, -0.38, 0.9],
    [1.14, -0.46, 0.92],
    [0.82, 0.72, 0.84],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: mats.pineEmerald,
    });
  }

  // Second smaller knight's linen camp pavilion seated on a grounded smooth timber camp deck upslope (#141, #218)
  const sideTent = new THREE.Group();
  sideTent.position.set(-0.66 * S, yAt(-0.66 * S, -0.58 * S), -0.58 * S);
  sideTent.rotation.y = 0.5;
  group.add(sideTent);
  sideTent.add(createContactShadow(0.24 * S, 0.45, tracker));
  const stDeck = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.19 * S, 0.21 * S, 0.08 * S, 18)),
    mats.darkTimber
  );
  stDeck.position.y = -0.025 * S;
  sideTent.add(stDeck);
  const stProfile = [
    new THREE.Vector2(0.18 * S, 0.015 * S),
    new THREE.Vector2(0.135 * S, 0.1 * S),
    new THREE.Vector2(0.072 * S, 0.2 * S),
    new THREE.Vector2(0.016 * S, 0.275 * S),
    new THREE.Vector2(0, 0.295 * S),
  ];
  const stBody = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(stProfile, 18)),
    royalLinenMat
  );
  sideTent.add(stBody);
  const stTrim = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.175 * S, 0.012 * S, 6, 20)),
    royalBurgundyMat
  );
  stTrim.rotation.x = Math.PI / 2;
  stTrim.position.y = 0.03 * S;
  sideTent.add(stTrim);

  // Lush russet & golden woodland fern shrubs lining the brook banks
  for (const [fx, fz, gold] of [
    [-0.46, 0.28, true],
    [0.34, 0.36, false],
    [0.72, -0.18, true],
    [-0.86, 0.38, false],
  ] as const) {
    addOrganicShrub(
      group,
      tracker,
      fx * S,
      yAt(fx * S, fz * S),
      fz * S,
      1.02 * S,
      gold ? mats.autumnGold : mats.autumnRusset
    );
  }

  return {
    group,
    animate(elapsedSec: number) {
      pennantPivot.rotation.y = 0.25 + Math.sin(elapsedSec * 3.4) * 0.32;
      pennantFlag.rotation.x = Math.sin(elapsedSec * 6.2) * 0.18;
    },
  };
}

// ============================================================================
// 4. Deepwood Motte Timber Stronghold (`deepwood_motte`)
// ============================================================================

function buildDeepwoodMotte(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_deepwood_motte';

  const motteCenter = { x: -0.06 * S, z: -0.32 * S };
  const baseY = yAt(motteCenter.x, motteCenter.z);

  // Organically Sculpted Wooded Earthen & Turf Motte Mound
  const motteTurfMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x375232,
      map: mats.meadowEmerald.map,
      bumpMap: mats.meadowEmerald.bumpMap,
      bumpScale: 0.018,
      roughness: 0.86,
    })
  );
  const motteEarthMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c432b,
      map: mats.ochreClay.map,
      bumpMap: mats.ochreClay.bumpMap,
      bumpScale: 0.018,
      roughness: 0.88,
    })
  );

  const motteBase = createSmoothMound(
    0.6 * S,
    0.92 * S,
    0.26 * S,
    20,
    3,
    0.028 * S,
    'deepwood_motte_hill',
    motteTurfMat,
    tracker
  );
  motteBase.position.set(motteCenter.x, baseY + 0.11 * S, motteCenter.z);
  group.add(motteBase);

  const motteCrest = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.54 * S, 0.61 * S, 0.075 * S, 16)),
    motteEarthMat
  );
  motteCrest.position.set(motteCenter.x, baseY + 0.26 * S, motteCenter.z);
  group.add(motteCrest);

  const summitY = baseY + 0.295 * S;

  // Winding Corduroy Rounded-Log Logging Trail climbing the Motte
  for (let step = 0; step < 8; step++) {
    const t = step / 7;
    const tx = motteCenter.x + (0.14 + t * 0.42) * S;
    const tz = motteCenter.z + (0.48 + t * 0.46) * S;
    const ty = summitY * (1 - t * 0.9) + yAt(tx, tz) * t * 0.9;
    const sleeper = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.024 * S, 0.21 * S, 7)),
      mats.oakTimber
    );
    sleeper.rotation.z = Math.PI / 2;
    sleeper.position.set(tx, ty + 0.016 * S, tz);
    sleeper.rotation.y = -0.52;
    group.add(sleeper);
  }

  // Timber gatehouse archway framing the palisade breach
  addSculptedArchGate(
    group,
    tracker,
    motteCenter.x + 0.28 * S,
    summitY,
    motteCenter.z + 0.4 * S,
    0.58,
    0.26 * S,
    0.26 * S,
    0.09 * S,
    mats.darkTimber,
    false
  );

  // Circular Sharpened-Log Timber Palisade Wall crowning the Motte
  const palisadeR = 0.49 * S;
  const stakeCount = 26;
  const stakeGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011 * S, 0.03 * S, 0.24 * S, 6)
  );
  for (let i = 0; i < stakeCount; i++) {
    if (i === 3 || i === 4) continue;
    const a = (i / stakeCount) * Math.PI * 2;
    const stake = shadowMesh(
      stakeGeo,
      i % 2 === 0 ? mats.darkTimber : mats.oakTimber
    );
    stake.position.set(
      motteCenter.x + Math.cos(a) * palisadeR,
      summitY + 0.115 * S,
      motteCenter.z + Math.sin(a) * palisadeR
    );
    group.add(stake);
  }

  // Horizontal palisade binding rail
  const bindRail = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(palisadeR * 0.99, 0.014 * S, 6, 26)),
    mats.darkTimber
  );
  bindRail.rotation.x = Math.PI / 2;
  bindRail.position.set(motteCenter.x, summitY + 0.14 * S, motteCenter.z);
  group.add(bindRail);

  // Square Northern Timber-and-Stone Watchtower Keep inside the Palisade
  const towerGroup = new THREE.Group();
  towerGroup.position.set(motteCenter.x - 0.02 * S, summitY, motteCenter.z - 0.02 * S);
  towerGroup.rotation.y = 0.28;
  group.add(towerGroup);
  towerGroup.add(createContactShadow(0.32 * S, 0.52, tracker));

  // Flared octagonal stone cellar plinth + tapered timber watchtower + arched lookouts
  const stonePlinth = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.24 * S, 0.28 * S, 0.12 * S, 8)),
    mats.northernGranite
  );
  stonePlinth.position.y = 0.06 * S;
  towerGroup.add(stonePlinth);

  const towerShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.215 * S, 0.235 * S, 0.38 * S, 4)),
    mats.darkTimber
  );
  towerShaft.rotation.y = Math.PI / 4;
  towerShaft.position.y = 0.28 * S;
  towerGroup.add(towerShaft);

  const postGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.028 * S, 0.034 * S, 0.5 * S, 6)
  );
  for (const cx of [-0.155, 0.155]) {
    for (const cz of [-0.155, 0.155]) {
      const post = shadowMesh(postGeo, mats.oakTimber);
      post.position.set(cx * S, 0.25 * S, cz * S);
      towerGroup.add(post);
    }
  }

  // Overhanging Flared Timber Hoarding Gallery + Battlements + Arched Lookouts
  const hoarding = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.29 * S, 0.255 * S, 0.12 * S, 4)),
    mats.oakTimber
  );
  hoarding.rotation.y = Math.PI / 4;
  hoarding.position.y = 0.5 * S;
  towerGroup.add(hoarding);
  addTowerCrenellations(towerGroup, tracker, 0.21 * S, 0.555 * S, 8, mats.darkTimber, S);

  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    addArchedWindow(
      towerGroup,
      tracker,
      Math.sin(rot) * 0.206 * S,
      0.5 * S,
      Math.cos(rot) * 0.206 * S,
      rot,
      0.068 * S,
      0.054 * S,
      mats.darkTimber,
      mats.warmLantern
    );
  }

  // Steep Textured Wood-Shingled Pyramidal Roof + House Glover Crimson Banner
  const towerRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.33 * S, 0.27 * S, 4)),
    mats.woodShingle
  );
  towerRoof.position.y = 0.69 * S;
  towerRoof.rotation.y = Math.PI / 4;
  towerGroup.add(towerRoof);

  const bannerPole = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.014 * S, 0.2 * S, 7)),
    mats.silverSteel
  );
  bannerPole.position.set(0, 0.89 * S, 0);
  towerGroup.add(bannerPole);

  const gloverBanner = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.115 * S, 0.075 * S, 0.01 * S)),
    mats.crimsonCloth
  );
  gloverBanner.position.set(0.062 * S, 0.94 * S, 0);
  towerGroup.add(gloverBanner);

  // Stacked Cut Lumber Log Pile in lower woodcutter yard
  const logPilePos = { x: -0.76 * S, z: 0.48 * S };
  const logPile = new THREE.Group();
  logPile.position.set(logPilePos.x, yAt(logPilePos.x, logPilePos.z), logPilePos.z);
  logPile.rotation.y = 0.4;
  group.add(logPile);
  logPile.add(createContactShadow(0.22 * S, 0.42, tracker));

  const cutLogGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.032 * S, 0.032 * S, 0.26 * S, 7)
  );
  for (const [lx, ly] of [
    [-0.068, 0.032],
    [0, 0.032],
    [0.068, 0.032],
    [-0.034, 0.088],
    [0.034, 0.088],
    [0, 0.144],
  ] as const) {
    const cutLog = shadowMesh(cutLogGeo, mats.oakTimber);
    cutLog.rotation.x = Math.PI / 2;
    cutLog.position.set(lx * S, ly * S, 0);
    logPile.add(cutLog);
  }

  // Dense Emerald Cedar & Fir Forest Cluster blanketing flanks & north
  const emeraldCedars = [
    [-1.14, -0.22, 1.24],
    [-0.98, -0.78, 1.32],
    [-0.46, -1.2, 1.18],
    [0.36, -1.18, 1.25],
    [0.92, -0.82, 1.28],
    [1.12, -0.26, 1.18],
    [0.96, 0.28, 1.1],
    [-1.02, 0.22, 1.08],
    [0.72, 0.62, 0.96],
  ] as const;

  emeraldCedars.forEach(([px, pz, sc], idx) => {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: idx % 2 === 0 ? mats.cedarLush : mats.pineEmerald,
    });
  });

  return {
    group,
    animate(elapsedSec: number) {
      gloverBanner.rotation.y = Math.sin(elapsedSec * 2.8) * 0.22;
    },
  };
}

export function buildForestScene(
  sceneId: CoreForestSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  switch (sceneId) {
    case 'wolfswood_godswood':
      return buildWolfswoodGodswood(hexRadius, terrainTopY, tracker, sampleY);
    case 'haunted_forest':
      return buildHauntedForest(hexRadius, terrainTopY, tracker, sampleY);
    case 'kingswood_hunt':
      return buildKingswoodHunt(hexRadius, terrainTopY, tracker, sampleY);
    case 'deepwood_motte':
      return buildDeepwoodMotte(hexRadius, terrainTopY, tracker, sampleY);
    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}
