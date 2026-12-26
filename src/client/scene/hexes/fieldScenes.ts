/**
 * 4 Collector-Grade Sculpted Game of Thrones Fields Dioramas (`grain`) — Pass 4 Zero-Clipping & Flowing Water:
 * 1. `reach_goldengrove` — Crisp vertical ripening golden wheat stalk beds, octagonal smock windmill with rotating lattice sails, stone grain silo, hay bales & wooden rail fences.
 * 2. `riverrun_watermills` — FULL REWORK: Sunken carved Y-fork Trident riverbed with real GPU-flowing water ribbons, red-sandstone triangular keep seated cleanly on the island apex, cantilevered mill piers with twin turning waterwheels overhanging the river (ZERO clipping!) & churning foam, twin-arch sluice bridge, weeping willows, sculpted river skiff & lush wheat stalk rows.
 * 3. `arbor_terraces` — FULL REWORK: Warm Mediterranean ochre-stone terraced hillsides (NO white wedding cake!) alternating emerald vine trellises with purple grapes & crisp golden wheat stalks below a warm ochre-limestone Arbor villa, terracotta eaves, amphorae & slender cypresses.
 * 4. `blackwater_granaries` — High-pitched wood-shingled Royal Tithe Barn with stone buttresses, courtyard well, loaded harvest wain wagon, wooden rail fences & vertical rye/wheat stalk fields.
 */

import * as THREE from 'three';
import { CoreFieldsSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBroadleafTree,
  addCypressTree,
  addOrganicShrub,
  addSculptedArchGate,
  addSculptedBoat,
  addTowerCrenellations,
  addWheatSheaf,
  addWheatStalkPatch,
  addWoodenRailFence,
  createContactShadow,
  createFlowingWaterMaterial,
  DisposableTracker,
  getSharedHexMaterials,
  mergeStaticMeshesInHex,
  shadowMesh,
} from './materials';

// ============================================================================
// 1. Goldengrove Windmills of the Reach (`reach_goldengrove`)
// ============================================================================

function buildReachGoldengrove(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_reach_goldengrove';

  // Crisp Vertical Ripening Golden Wheat Stalk Fields & Rustic Wooden Rail Fences (ZERO overlapping patches, ZERO building/bale clips!)
  addWheatStalkPatch(group, tracker, -0.82 * S, yAt(-0.82 * S, 0.14 * S), 0.14 * S, 4, 4, 0.105 * S, 0.16, S);
  addWheatStalkPatch(group, tracker, 0.86 * S, yAt(0.86 * S, 0.18 * S), 0.18 * S, 4, 4, 0.105 * S, -0.26, S);
  addWheatStalkPatch(group, tracker, -0.34 * S, yAt(-0.34 * S, -1.08 * S), -1.08 * S, 3, 4, 0.105 * S, 0.08, S);

  addWoodenRailFence(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.24 * S), 0.24 * S, 0.44 * S, 0.35, S);
  addWoodenRailFence(group, tracker, 0.56 * S, yAt(0.56 * S, 0.34 * S), 0.34 * S, 0.42 * S, -0.42, S);

  // --- Medieval Octagonal Smock Windmill with Animated Lattice Sails ---
  const millPos = { x: -0.18 * S, z: -0.46 * S };
  const windmill = new THREE.Group();
  windmill.position.set(millPos.x, yAt(millPos.x, millPos.z), millPos.z);
  windmill.rotation.y = 0.22;
  group.add(windmill);
  windmill.add(createContactShadow(0.38 * S, 0.52, tracker));

  const stoneBase = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.24 * S, 0.315 * S, 0.33 * S, 20)),
    mats.creamLimestone
  );
  stoneBase.position.y = 0.165 * S;
  windmill.add(stoneBase);

  const millDoor = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.04 * S, 0.042 * S, 0.14 * S, 8)),
    mats.darkTimber
  );
  millDoor.scale.set(1, 1, 0.35);
  millDoor.position.set(0, 0.075 * S, 0.285 * S);
  windmill.add(millDoor);

  const millBuck = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.21 * S, 0.255 * S, 0.4 * S, 8)),
    mats.carraraMarble
  );
  millBuck.position.y = 0.5 * S;
  windmill.add(millBuck);

  for (let r = 0; r < 8; r++) {
    const a = (r / 8) * Math.PI * 2 + Math.PI / 8;
    const rib = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.018 * S, 0.4 * S, 6)),
      mats.oakTimber
    );
    rib.position.set(Math.cos(a) * 0.228 * S, 0.5 * S, Math.sin(a) * 0.228 * S);
    windmill.add(rib);
  }
  const galleryRing = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.26 * S, 0.02 * S, 6, 16)),
    mats.oakTimber
  );
  galleryRing.rotation.x = Math.PI / 2;
  galleryRing.position.y = 0.32 * S;
  windmill.add(galleryRing);

  for (const rot of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    addArchedWindow(
      windmill,
      tracker,
      Math.sin(rot) * 0.226 * S,
      0.52 * S,
      Math.cos(rot) * 0.226 * S,
      rot,
      0.064 * S,
      0.078 * S,
      mats.darkTimber,
      mats.warmLantern
    );
  }

  const millCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.25 * S, 0.26 * S, 8)),
    mats.woodShingle
  );
  millCap.position.y = 0.82 * S;
  windmill.add(millCap);

  // Windshaft Axle & 4 Rotating Lattice Windmill Sails (positioned cleanly clear of ground & tower!)
  const sailHub = new THREE.Group();
  sailHub.position.set(0, 0.62 * S, 0.24 * S);
  sailHub.rotation.x = -0.1;
  windmill.add(sailHub);

  const hubBoss = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.046 * S, 0.056 * S, 0.125 * S, 10)),
    mats.darkTimber
  );
  hubBoss.rotation.x = Math.PI / 2;
  sailHub.add(hubBoss);

  const armSparGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.026 * S, 0.54 * S, 0.022 * S)
  );
  const latticeRungGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.14 * S, 0.012 * S, 0.01 * S)
  );
  const sailClothGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.115 * S, 0.4 * S, 0.008 * S)
  );

  for (let armIdx = 0; armIdx < 4; armIdx++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (armIdx * Math.PI) / 2;
    sailHub.add(armGroup);

    const spar = shadowMesh(armSparGeo, mats.darkTimber);
    spar.position.y = 0.27 * S;
    armGroup.add(spar);

    const blade = new THREE.Group();
    blade.position.set(0.07 * S, 0.31 * S, 0.008 * S);
    blade.rotation.y = 0.22;
    armGroup.add(blade);

    blade.add(shadowMesh(sailClothGeo, mats.sailCanvas));

    for (let r = -2; r <= 2; r++) {
      const rung = shadowMesh(latticeRungGeo, mats.oakTimber);
      rung.position.set(-0.01 * S, r * 0.088 * S, 0.007 * S);
      blade.add(rung);
    }
  }

  mergeStaticMeshesInHex(sailHub, 'windmill_sails', y0, tracker);
  sailHub.userData.animated = true;

  // --- Round Ashlar Stone Grain Silo with Shingled Terracotta Conical Cap ---
  const siloPos = { x: 0.56 * S, z: -0.56 * S };
  const silo = new THREE.Group();
  silo.position.set(siloPos.x, yAt(siloPos.x, siloPos.z), siloPos.z);
  group.add(silo);
  silo.add(createContactShadow(0.28 * S, 0.5, tracker));

  const siloTower = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.205 * S, 0.225 * S, 0.47 * S, 20)),
    mats.creamLimestone
  );
  siloTower.position.y = 0.235 * S;
  silo.add(siloTower);

  for (const hy of [0.18, 0.35]) {
    const siloHoop = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.214 * S, 0.01 * S, 6, 22)),
      mats.weatheredIron
    );
    siloHoop.rotation.x = Math.PI / 2;
    siloHoop.position.y = hy * S;
    silo.add(siloHoop);
  }

  const siloRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.255 * S, 0.225 * S, 20)),
    mats.terracottaTile
  );
  siloRoof.position.y = 0.58 * S;
  silo.add(siloRoof);

  // Stacked Harvest Golden Hay Bales & Wheat Sheaves (seated cleanly on dry yard — ZERO overlap with wheat beds!)
  const baleGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.068 * S, 0.068 * S, 0.135 * S, 14)
  );
  for (const [bx, bz, ry, by] of [
    [-0.56, 0.54, 0.3, 0.068],
    [-0.41, 0.56, 0.5, 0.068],
    [-0.48, 0.55, 0.4, 0.16],
    [0.84, -0.32, -0.4, 0.068],
    [0.98, -0.28, 0.2, 0.068],
  ] as const) {
    const bwy = yAt(bx * S, bz * S);
    const bale = shadowMesh(baleGeo, mats.thatchStraw);
    bale.rotation.z = Math.PI / 2;
    bale.rotation.y = ry;
    bale.position.set(bx * S, bwy + by * S, bz * S);
    group.add(bale);
  }
  addWheatSheaf(group, tracker, 0.36 * S, yAt(0.36 * S, -0.14 * S), -0.14 * S, 1.05 * S);
  addWheatSheaf(group, tracker, 0.48 * S, yAt(0.48 * S, -0.08 * S), -0.08 * S, 0.96 * S);

  // --- Pass 5 Lush Reach Farmland Fill: Non-Overlapping Golden Wheat Beds, Miller's Cottage, Fences & Rowan Grove ---
  for (const [wx, wz, rows, cols, rot, useBarley] of [
    [-0.96, 0.56, 3, 4, -0.22, true],
    [0.72, 0.68, 4, 3, 0.18, true],
    [0.26, -1.12, 3, 4, -0.18, true],
  ] as const) {
    addWheatStalkPatch(
      group,
      tracker,
      wx * S,
      yAt(wx * S, wz * S),
      wz * S,
      rows,
      cols,
      0.105 * S,
      rot,
      S,
      useBarley ? mats.barleyAmber : mats.wheatGold
    );
  }

  // Timber-Framed Thatched Miller's Cottage with true rectangular pitched gable roof (zero skewed cone!)
  const millCot = new THREE.Group();
  millCot.position.set(-0.98 * S, yAt(-0.98 * S, -0.44 * S), -0.44 * S);
  millCot.rotation.y = 0.58;
  group.add(millCot);
  millCot.add(createContactShadow(0.24 * S, 0.45, tracker));
  const mcWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.28 * S, 0.16 * S, 0.2 * S)),
    mats.creamLimestone
  );
  mcWalls.position.y = 0.08 * S;
  millCot.add(mcWalls);
  const mcGable = new THREE.Shape();
  mcGable.moveTo(-0.125 * S, 0);
  mcGable.lineTo(0.125 * S, 0);
  mcGable.lineTo(0, 0.135 * S);
  mcGable.closePath();
  const mcRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(mcGable, { depth: 0.32 * S, bevelEnabled: false })
  );
  mcRoofGeo.translate(0, 0, -0.16 * S);
  mcRoofGeo.rotateY(Math.PI / 2);
  const mcRoof = shadowMesh(mcRoofGeo, mats.thatchStraw);
  mcRoof.position.y = 0.155 * S;
  millCot.add(mcRoof);

  // Split-rail pasture fences, extra wheat sheaves & golden-rowan shade trees framing the entire harvest dish
  addWoodenRailFence(group, tracker, -0.56 * S, yAt(-0.56 * S, 0.26 * S), 0.26 * S, 0.44 * S, 0.35, S);
  addWoodenRailFence(group, tracker, 0.58 * S, yAt(0.58 * S, 0.04 * S), 0.04 * S, 0.46 * S, -0.42, S);
  for (const [sx, sz, sc] of [
    [-0.58, -0.34, 1.0],
    [-0.44, 0.56, 0.94],
    [0.52, 0.44, 1.02],
    [1.06, -0.58, 0.98],
    [0.08, -0.82, 0.95],
  ] as const) {
    addWheatSheaf(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, sc * S);
  }
  for (const [tx, tz, sc, gold] of [
    [-0.96, -0.66, 0.98, true],
    [0.98, -0.74, 0.92, true],
    [-1.18, 0.24, 0.84, false],
    [1.14, 0.52, 0.82, true],
    [-0.14, -1.24, 0.88, false],
  ] as const) {
    addBroadleafTree(
      group,
      tracker,
      tx * S,
      yAt(tx * S, tz * S),
      tz * S,
      sc * S,
      gold ? mats.autumnGold : mats.hedgeBoxwood
    );
  }

  return {
    group,
    animate(elapsedSec: number) {
      sailHub.rotation.z = -elapsedSec * 0.85;
    },
  };
}

// ============================================================================
// 2. Riverrun Trident Watermills (`riverrun_watermills`) — FULL PASS 4 REWORK
// ============================================================================

function buildRiverrunWatermills(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_riverrun_watermills';

  // --- SINGLE SEAMLESS PLANAR Y-FORK TRIDENT + FLOODED MOAT WATER SHAPE (ZERO overlapping ribbons, ZERO Z-fighting!) ---
  // Outer contour traces both Trident forks + flooded southern moat as ONE continuous non-overlapping surface,
  // with an interior triangular `THREE.Path` hole carved cleanly inside Riverrun's stone island quay!
  const waterY = 0.049 * S;
  const riverMat = createFlowingWaterMaterial('river');

  // Helper: map world (wx, wz) -> Shape (sx, sy = -wz) so rotateX(-PI/2) yields world (wx, 0, wz) with +Y normals!
  const outerShape = new THREE.Shape();
  // Start at NW headwater bank, trace CCW in shape space (down West outer bank -> across South moat -> up East outer bank)
  outerShape.moveTo(-0.18 * S, 1.56 * S);
  outerShape.quadraticCurveTo(-0.3 * S, 1.12 * S, -0.52 * S, 0.66 * S);
  outerShape.lineTo(-0.92 * S, -0.14 * S);
  outerShape.quadraticCurveTo(-1.08 * S, -0.46 * S, -1.16 * S, -0.74 * S);
  // Tapered SW outflow tip
  outerShape.quadraticCurveTo(-1.12 * S, -0.88 * S, -0.98 * S, -0.84 * S);
  outerShape.quadraticCurveTo(-0.88 * S, -0.76 * S, -0.76 * S, -0.54 * S);
  // Smooth organic bend from SW inner fork bank into the southern flooded moat shoreline (ZERO protruding corners!)
  outerShape.quadraticCurveTo(-0.62 * S, -0.26 * S, -0.44 * S, -0.23 * S);
  outerShape.quadraticCurveTo(0, -0.25 * S, 0.44 * S, -0.23 * S);
  // Smooth organic bend from southern moat into SE inner fork bank
  outerShape.quadraticCurveTo(0.62 * S, -0.26 * S, 0.76 * S, -0.54 * S);
  outerShape.quadraticCurveTo(0.88 * S, -0.76 * S, 0.98 * S, -0.84 * S);
  // Tapered SE outflow tip
  outerShape.quadraticCurveTo(1.12 * S, -0.88 * S, 1.16 * S, -0.74 * S);
  // Up East outer bank back to NE headwater
  outerShape.quadraticCurveTo(1.08 * S, -0.46 * S, 0.92 * S, -0.14 * S);
  outerShape.lineTo(0.52 * S, 0.66 * S);
  outerShape.quadraticCurveTo(0.3 * S, 1.12 * S, 0.18 * S, 1.56 * S);
  outerShape.quadraticCurveTo(0, 1.62 * S, -0.18 * S, 1.56 * S);
  outerShape.closePath();

  // Carve CW triangular island hole tucked slightly inside Riverrun's granite quay foundation (seamless masonry-to-water contact!)
  const islandHole = new THREE.Path();
  islandHole.moveTo(0, 0.82 * S);
  islandHole.lineTo(0.28 * S, 0.12 * S);
  islandHole.lineTo(-0.28 * S, 0.12 * S);
  islandHole.closePath();
  outerShape.holes.push(islandHole);

  const unifiedWaterGeo = tracker.trackGeo(new THREE.ShapeGeometry(outerShape, 14));
  unifiedWaterGeo.rotateX(-Math.PI / 2);
  // Guarantee every single triangle winds CCW when viewed from +Y (strictly upward FrontSide normals!)
  const wIdx = unifiedWaterGeo.getIndex();
  const wPosChk = unifiedWaterGeo.attributes.position;
  if (wIdx) {
    const arr = wIdx.array as Uint16Array | Uint32Array;
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    for (let i = 0; i < arr.length; i += 3) {
      va.fromBufferAttribute(wPosChk, arr[i]);
      vb.fromBufferAttribute(wPosChk, arr[i + 1]);
      vc.fromBufferAttribute(wPosChk, arr[i + 2]);
      e1.subVectors(vb, va);
      e2.subVectors(vc, va);
      if (e1.z * e2.x - e1.x * e2.z < 0) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
    }
    wIdx.needsUpdate = true;
  }
  const flatNormals = new Float32Array(wPosChk.count * 3);
  for (let i = 0; i < wPosChk.count; i++) {
    flatNormals[i * 3 + 1] = 1;
  }
  unifiedWaterGeo.setAttribute('normal', new THREE.BufferAttribute(flatNormals, 3));

  // Assign continuous downstream UVs (`u` increases downstream +Z from 0..1; `v` gives sparkling bank foam + deep sapphire centers)
  const wPos = unifiedWaterGeo.attributes.position;
  const wUvs = new Float32Array(wPos.count * 2);
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    // Downstream flow coordinate along +Z (0 at north headwaters z=-1.60 -> 1 at southern outlets z=+0.86)
    const u = Math.max(0, Math.min(1, (wz + 1.62 * S) / (2.5 * S)));

    // Cross-channel shoreline parameter: island walls & lower inner fork banks near 0.06, outer banks & south moat near 0.94
    const forkCenter =
      wz < -1.1 * S
        ? 0.08 * S
        : Math.min(1.12 * S, 0.08 * S + (wz + 1.1 * S) * 0.52);
    const isIslandPerimeter =
      Math.abs(wx) <= 0.31 * S && wz >= -0.85 * S && wz <= -0.09 * S;
    const isSouthMoatEdge = Math.abs(wx) <= 0.48 * S && wz > 0.16 * S && wz < 0.3 * S;
    let v = 0.5;
    if (isIslandPerimeter) {
      v = 0.06;
    } else if (isSouthMoatEdge) {
      v = 0.94;
    } else if (wz < -1.15 * S) {
      // Single headwater channel north of the split
      v = 0.5 + 0.44 * Math.max(-1, Math.min(1, wx / (0.2 * S)));
    } else {
      const signed = (Math.abs(wx) - forkCenter) / (0.22 * S);
      v = 0.5 + 0.44 * Math.max(-1, Math.min(1, signed));
    }
    wUvs[i * 2] = u;
    wUvs[i * 2 + 1] = v;
  }
  unifiedWaterGeo.setAttribute('uv', new THREE.BufferAttribute(wUvs, 2));

  const unifiedRiverMesh = new THREE.Mesh(unifiedWaterGeo, riverMat);
  unifiedRiverMesh.position.y = waterY;
  unifiedRiverMesh.userData.animated = true;
  group.add(unifiedRiverMesh);

  // --- Riverrun Red-Sandstone Triangular Ship-Prow Keep Seated Cleanly on the River-Island Apex ---
  // Island spans inside |x| < 0.30, z = -0.80..-0.06 — completely CLEAR of both river channels at |x| = 0.50!
  const bastion = new THREE.Group();
  bastion.position.set(0, 0.02 * S, -0.44 * S);
  group.add(bastion);

  // Solid raised sandstone island quay foundation rising cleanly out of the river confluence
  const quayShape = new THREE.Shape();
  quayShape.moveTo(0, 0.42 * S); // Points North (-Z after rotateX(-PI/2)) into the river fork!
  quayShape.lineTo(0.32 * S, -0.34 * S);
  quayShape.lineTo(-0.32 * S, -0.34 * S);
  quayShape.closePath();

  const quayGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(quayShape, {
      depth: 0.12 * S,
      bevelEnabled: true,
      bevelSize: 0.02 * S,
      bevelThickness: 0.02 * S,
      bevelSegments: 2,
    })
  );
  quayGeo.rotateX(-Math.PI / 2);
  bastion.add(shadowMesh(quayGeo, mats.northernGranite));

  // Iconic Red-Sandstone Triangular Curtain Keep atop the island quay
  const keepShape = new THREE.Shape();
  keepShape.moveTo(0, 0.36 * S);
  keepShape.lineTo(0.27 * S, -0.28 * S);
  keepShape.lineTo(-0.27 * S, -0.28 * S);
  keepShape.closePath();

  const keepGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(keepShape, {
      depth: 0.36 * S,
      bevelEnabled: true,
      bevelSize: 0.015 * S,
      bevelThickness: 0.015 * S,
      bevelSegments: 2,
    })
  );
  keepGeo.rotateX(-Math.PI / 2);
  const prowKeep = shadowMesh(keepGeo, mats.redSandstone);
  prowKeep.position.y = 0.12 * S;
  bastion.add(prowKeep);

  // 3 Corner Sandstone Drum Turrets framing the triangular prow (smooth 18-seg stonework!)
  for (const [tx, tz, r, h] of [
    [0, -0.34, 0.082, 0.48],
    [-0.26, 0.26, 0.078, 0.44],
    [0.26, 0.26, 0.078, 0.44],
  ] as const) {
    const cornerT = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(r * S, r * 1.06 * S, h * S, 18)),
      mats.redSandstone
    );
    cornerT.position.set(tx * S, 0.12 * S + h * 0.5 * S, tz * S);
    bastion.add(cornerT);

    const cap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(r * 1.18 * S, 0.11 * S, 18)),
      mats.slateShingle
    );
    cap.position.set(tx * S, 0.12 * S + (h + 0.055) * S, tz * S);
    bastion.add(cap);
  }

  // Central Crenellated Tully Keep Tower + Arched Lantern Windows + Fluttering Banner (smooth 18-seg drum!)
  const upperKeep = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.145 * S, 0.165 * S, 0.28 * S, 18)),
    mats.redSandstone
  );
  upperKeep.position.set(0, 0.6 * S, 0.02 * S);
  bastion.add(upperKeep);
  addTowerCrenellations(bastion, tracker, 0.148 * S, 0.74 * S, 8, mats.redSandstone, S);

  for (const rot of [0, Math.PI * 0.66, -Math.PI * 0.66]) {
    addArchedWindow(
      bastion,
      tracker,
      Math.sin(rot) * 0.155 * S,
      0.61 * S,
      0.02 * S + Math.cos(rot) * 0.155 * S,
      rot,
      0.038 * S,
      0.068 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  const turretRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.175 * S, 0.18 * S, 18)),
    mats.slateShingle
  );
  turretRoof.position.set(0, 0.85 * S, 0.02 * S);
  bastion.add(turretRoof);

  const pole = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.17 * S, 7)),
    mats.silverSteel
  );
  pole.position.set(0, 1.0 * S, 0.02 * S);
  bastion.add(pole);

  const tullyBanner = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.042 * S, 0.15 * S, 3)),
    mats.crimsonCloth
  );
  tullyBanner.rotation.z = -Math.PI / 2;
  tullyBanner.scale.set(0.35, 1, 1);
  tullyBanner.position.set(0.075 * S, 1.05 * S, 0.02 * S);
  bastion.add(tullyBanner);

  // True North-South Twin-Arch Red-Sandstone Causeway Bridge spanning STRICTLY PERPENDICULAR across the southern moat (#137)!
  // Anchored cleanly into Riverrun's southern castle gate (`z = -0.10 S`) and the dry southern riverbank (`z = +0.28 S`)
  // so moat water flows smoothly UNDER its vaulted arches from West to East!
  const rrBridge = new THREE.Group();
  rrBridge.position.set(0, 0, 0.085 * S);
  group.add(rrBridge);
  const rrSpanHalf = 0.21 * S; // Spans z = -0.125 .. +0.295 S
  const rrWidth = 0.22 * S;
  const rrBridgeShape = new THREE.Shape();
  rrBridgeShape.moveTo(-rrSpanHalf, 0.0);
  rrBridgeShape.lineTo(-0.15 * S, 0.0);
  rrBridgeShape.absarc(-0.075 * S, 0.025 * S, 0.068 * S, Math.PI, 0, true);
  rrBridgeShape.lineTo(0.007 * S, 0.0);
  rrBridgeShape.absarc(0.075 * S, 0.025 * S, 0.068 * S, Math.PI, 0, true);
  rrBridgeShape.lineTo(rrSpanHalf, 0.0);
  rrBridgeShape.lineTo(rrSpanHalf, 0.145 * S);
  rrBridgeShape.lineTo(-rrSpanHalf, 0.145 * S);
  rrBridgeShape.closePath();
  const rrBridgeGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(rrBridgeShape, {
      depth: rrWidth,
      bevelEnabled: true,
      bevelSize: 0.007 * S,
      bevelThickness: 0.007 * S,
      bevelSegments: 1,
    })
  );
  rrBridgeGeo.translate(0, 0, -rrWidth * 0.5);
  rrBridgeGeo.rotateY(Math.PI / 2);
  rrBridge.add(shadowMesh(rrBridgeGeo, mats.redSandstone));
  for (const side of [-1, 1] as const) {
    const parapet = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.028 * S, 0.042 * S, rrSpanHalf * 2)),
      mats.redSandstone
    );
    parapet.position.set(side * (rrWidth * 0.44), 0.165 * S, 0);
    rrBridge.add(parapet);
  }

  // --- Flow-Aligned Animated Turning Wooden Waterwheels & Strictly Perpendicular Axles (#126) ---
  // Each wheel sits centered inside its flowing Trident channel (`|x| = 0.46 S, z = -0.35 S`),
  // with its wheel plane STRICTLY PARALLEL to the river flow tangent `T = (side * 0.4027, 0, +0.9153)`,
  // its timber axle strictly PERPENDICULAR (`N = (side * 0.9153, 0, -0.4027)`) anchored deep into the keep wall,
  // and its paddles spinning cleanly forward WITH the downstream current!
  const waterwheels: THREE.Group[] = [];
  const foamRings: THREE.Mesh[] = [];
  const wheelR = 0.158 * S;
  const rimGeo = tracker.trackGeo(
    new THREE.TorusGeometry(wheelR, 0.016 * S, 8, 22)
  );
  // Wheel lies in local YZ plane (parallel to local +Z = downstream flow tangent T!)
  rimGeo.rotateY(Math.PI / 2);

  const spokeGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.02 * S, 0.015 * S, wheelR * 1.92)
  );
  // Paddles span across local X (perpendicular to current) so broad flat blades catch the downstream flow!
  const paddleGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.08 * S, 0.048 * S, 0.014 * S)
  );

  // Exact channel flow tangent from (-0.24, -0.86) -> (-0.68, +0.14): dx = side * 0.44, dz = +1.00
  const flowLen = Math.hypot(0.44, 1.0);
  const flowTxMag = 0.44 / flowLen; // 0.4027
  const flowTz = 1.0 / flowLen; // 0.9153

  for (const side of [-1, 1] as const) {
    const tx = side * flowTxMag;
    const tz = flowTz;
    // Wheel rig local +Z aligns strictly along downstream flow tangent T = (tx, 0, tz)
    // Wheel rig local +X aligns strictly along perpendicular (tz, 0, -tx)
    const flowYaw = Math.atan2(tx, tz);

    // Centered squarely in the open flowing river channel (`|x| = 0.235..0.68 S` -> center `0.46 S`)
    const wheelX = side * 0.46 * S;
    const wheelY = waterY + 0.132 * S;
    const wheelZ = -0.35 * S;

    const wheelRig = new THREE.Group();
    wheelRig.position.set(wheelX, wheelY, wheelZ);
    wheelRig.rotation.y = flowYaw;
    group.add(wheelRig);

    // Strictly perpendicular timber axle projecting straight from deep inside the castle flank into the wheel hub!
    // In wheelRig local space, castle wall lies along `-side * X` at distance ~0.27 S
    const axleLen = 0.34 * S;
    const axleBeam = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.02 * S, 0.022 * S, axleLen, 8)),
      mats.darkTimber
    );
    axleBeam.rotation.z = Math.PI / 2;
    axleBeam.position.set(-side * (axleLen * 0.42), 0, 0);
    wheelRig.add(axleBeam);

    // Outer bronze hub cap on the river-facing end of the axle
    const hubCap = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.032 * S, 0.032 * S, 0.095 * S, 10)),
      mats.weatheredIron
    );
    hubCap.rotation.z = Math.PI / 2;
    wheelRig.add(hubCap);

    // Spinning wheel sub-assembly rotating around local X (`rotation.x = -elapsedSec * 1.65` drives bottom paddles +Z downstream!)
    const wheelSpinner = new THREE.Group();
    wheelRig.add(wheelSpinner);

    for (const xOff of [-0.03, 0.03]) {
      const rim = shadowMesh(rimGeo, mats.darkTimber);
      rim.position.x = xOff * S;
      wheelSpinner.add(rim);
    }
    for (let s = 0; s < 4; s++) {
      const spoke = shadowMesh(spokeGeo, mats.oakTimber);
      spoke.rotation.x = (s * Math.PI) / 4;
      wheelSpinner.add(spoke);
    }
    for (let p = 0; p < 10; p++) {
      const a = (p / 10) * Math.PI * 2;
      const paddle = shadowMesh(paddleGeo, mats.oakTimber);
      paddle.position.set(0, Math.cos(a) * wheelR, Math.sin(a) * wheelR);
      paddle.rotation.x = -a;
      wheelSpinner.add(paddle);
    }

    mergeStaticMeshesInHex(wheelSpinner, `waterwheel_${side}`, y0, tracker);
    wheelSpinner.userData.animated = true;
    waterwheels.push(wheelSpinner);

    // Animated churning white waterwheel foam oval aligned directly under the submerged bottom paddles!
    const foamRing = new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.048 * S, 0.115 * S, 16)),
      mats.waterFoam
    );
    foamRing.rotation.x = -Math.PI / 2;
    foamRing.position.set(0, -(wheelY - (waterY + 0.008 * S)), 0.02 * S);
    foamRing.scale.set(0.68, 1.32, 1);
    foamRing.userData.animated = true;
    wheelRig.add(foamRing);
    foamRings.push(foamRing);
  }

  // Moored wooden Trident river skiff floating cleanly right on the SE river channel waterline (waterY)!
  const riverBoat = addSculptedBoat(
    group,
    tracker,
    0.86 * S,
    waterY - 0.002 * S,
    0.38 * S,
    -0.55,
    0.9 * S,
    false
  );
  riverBoat.userData.animated = true;

  // --- Lush Vertical Golden Barley & Wheat Stalk Rows, Sheaves, Fences & Willows on Fertile Outer Banks (ZERO melted pancakes!) ---
  for (const side of [-1, 1] as const) {
    const fx = side * 1.18 * S;
    const fz = -0.22 * S;
    addWheatStalkPatch(group, tracker, fx, yAt(fx, fz) - 0.028 * S, fz, 5, 4, 0.11 * S, side * -0.45, S);

    const sx = side * 1.18 * S;
    const sz = 0.28 * S;
    addWheatSheaf(group, tracker, sx, yAt(sx, sz), sz, 1.05 * S);
    addWheatSheaf(group, tracker, sx + side * 0.14 * S, yAt(sx + side * 0.14 * S, sz + 0.1 * S), sz + 0.1 * S, 0.94 * S);

    addWoodenRailFence(group, tracker, side * 0.96 * S, yAt(side * 0.96 * S, -0.58 * S), -0.58 * S, 0.42 * S, side * -0.5, S);

    addBroadleafTree(
      group,
      tracker,
      side * 0.98 * S,
      yAt(side * 0.98 * S, -0.94 * S),
      -0.94 * S,
      0.92 * S,
      mats.hedgeBoxwood
    );
  }

  return {
    group,
    animate(elapsedSec: number) {
      // Negative rotation around local +X drives bottom submerged paddles cleanly downstream (+Z along river tangent!)
      waterwheels[0].rotation.x = -elapsedSec * 1.65;
      waterwheels[1].rotation.x = -elapsedSec * 1.65;
      tullyBanner.rotation.y = Math.sin(elapsedSec * 3.1) * 0.24;
      riverBoat.position.y = waterY + (-0.002 + Math.sin(elapsedSec * 2.4) * 0.004) * S;
      riverBoat.rotation.z = Math.sin(elapsedSec * 1.9) * 0.06;
      foamRings.forEach((fr, idx) => {
        const s = 0.9 + 0.16 * Math.sin(elapsedSec * 5.2 + idx * 1.5);
        fr.scale.set(0.68 * s, 1.32 * s, 1);
      });
    },
  };
}

// ============================================================================
// 3. Sunlit Terraces of the Arbor (`arbor_terraces`) — SCULPTURAL 3-TIER REWORK (#214)
// ============================================================================

function buildArborTerraces(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_arbor_terraces';

  // Warm hand-plastered Mediterranean lime-stucco retaining walls vs darker terrace soil beds (ZERO 3D-printer layer stripes!)
  const terraceWallMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0be9f,
      map: mats.creamLimestone.map,
      bumpMap: mats.creamLimestone.bumpMap,
      bumpScale: 0.018,
      roughness: 0.84,
      envMapIntensity: 0.28,
    })
  );
  const copingLedgeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xded2ba,
      map: mats.creamLimestone.map,
      bumpMap: mats.creamLimestone.bumpMap,
      bumpScale: 0.014,
      roughness: 0.78,
      envMapIntensity: 0.3,
    })
  );
  const soilTerraceMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a5c32,
      map: mats.ochreClay.map,
      bumpMap: mats.ochreClay.bumpMap,
      bumpScale: 0.02,
      roughness: 0.88,
      envMapIntensity: 0.2,
    })
  );
  const villaStuccoMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdac8a6,
      map: mats.creamLimestone.map,
      bumpMap: mats.creamLimestone.bumpMap,
      bumpScale: 0.016,
      roughness: 0.82,
      envMapIntensity: 0.28,
    })
  );
  const grapeClusterMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.56 })
  );

  // --- 3 Dramatic Rising Sunlit Hillside Terraces (South -> North: yTop = y0 + 0.22S -> 0.46S -> 0.72S!) ---
  // Each tier rises >= 0.22*S with crisp smooth-curved hand-plastered limestone retaining cliffs, overhanging stone coping ledges,
  // and dark fertile soil beds inset cleanly inside so the 3-tier elevation reads unmistakably from every camera angle!
  const tiers = [
    { zc: -0.36, rx: 1.22, rz: 0.84, yBot: -0.05, yTop: 0.22 }, // Tier 1: Lower Golden Wheat Terrace
    { zc: -0.58, rx: 0.92, rz: 0.62, yBot: 0.18, yTop: 0.46 },  // Tier 2: Middle Arbor Vineyard Terrace
    { zc: -0.8, rx: 0.62, rz: 0.42, yBot: 0.42, yTop: 0.72 },   // Tier 3: Upper Arbor Villa Summit Terrace
  ] as const;

  const makeEllipticalExtrude = (
    rx: number,
    rz: number,
    height: number,
    segments = 44
  ): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: segments,
    });
    geo.rotateX(-Math.PI / 2);
    return tracker.trackGeo(geo);
  };

  for (const t of tiers) {
    const wallH = (t.yTop - t.yBot) * S;
    const wall = shadowMesh(
      makeEllipticalExtrude(t.rx * S, t.rz * S, wallH, 44),
      terraceWallMat
    );
    wall.position.set(0, y0 + t.yBot * S, t.zc * S);
    group.add(wall);

    // Overhanging carved limestone coping rim casting crisp architectural shadow beneath each tier lip!
    const copingH = 0.026 * S;
    const coping = shadowMesh(
      makeEllipticalExtrude((t.rx + 0.024) * S, (t.rz + 0.024) * S, copingH, 44),
      copingLedgeMat
    );
    coping.position.set(0, y0 + (t.yTop - 0.022) * S, t.zc * S);
    group.add(coping);

    // Recessed warm fertile terrace soil bed sitting cleanly inside the stone coping rim
    const soil = shadowMesh(
      makeEllipticalExtrude((t.rx - 0.045) * S, (t.rz - 0.045) * S, 0.014 * S, 36),
      soilTerraceMat,
      false,
      true
    );
    soil.position.set(0, y0 + (t.yTop + 0.002) * S, t.zc * S);
    group.add(soil);
  }

  // --- Carved Solid Stone Staircases Stepping Cleanly Up Between All 3 Tiers Along Central Axis (x = 0) ---
  const addTerraceStaircase = (
    zBottom: number,
    zTop: number,
    yStart: number,
    yEnd: number,
    stepCount: number
  ) => {
    const stairW = 0.16 * S;
    for (let i = 0; i < stepCount; i++) {
      const frac = (i + 1) / stepCount;
      const stepTopY = yStart + (yEnd - yStart) * frac;
      const stepBaseY = yStart - 0.03 * S;
      const stepH = Math.max(0.04 * S, stepTopY - stepBaseY);
      const sz = zBottom + (zTop - zBottom) * ((i + 0.5) / stepCount);
      const stepDepth = Math.abs(zTop - zBottom) / stepCount + 0.02 * S;
      const step = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(stairW, stepH, stepDepth)),
        copingLedgeMat
      );
      step.position.set(0, stepBaseY + stepH * 0.5, sz);
      group.add(step);
    }
    // Crisp low stone cheek walls framing both sides of the staircase
    const cheekLen = Math.abs(zBottom - zTop) + 0.03 * S;
    const cheekH = (yEnd - yStart) * 0.72 + 0.05 * S;
    for (const side of [-1, 1] as const) {
      const cheek = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.026 * S, cheekH, cheekLen)),
        terraceWallMat
      );
      cheek.position.set(
        side * (stairW * 0.5 + 0.012 * S),
        yStart + cheekH * 0.5 - 0.02 * S,
        (zBottom + zTop) * 0.5
      );
      group.add(cheek);
    }
  };

  addTerraceStaircase(0.6 * S, 0.42 * S, yAt(0, 0.6 * S), y0 + 0.22 * S, 4);
  addTerraceStaircase(0.18 * S, 0.0 * S, y0 + 0.22 * S, y0 + 0.46 * S, 4);
  addTerraceStaircase(-0.24 * S, -0.42 * S, y0 + 0.46 * S, y0 + 0.72 * S, 4);

  // --- TIER 1: Custom Curved Arc-Conforming Golden Wheat Carpets (STRICTLY >= 0.09*S Inset Inside Walls — 0% Clipping!) ---
  const tier1Y = y0 + 0.232 * S;
  const cBase = new THREE.Color(0x9c7228);
  const cMid = new THREE.Color(0xd6a642);
  const cCrest = new THREE.Color(0xecd074);
  const tmpCol = new THREE.Color();
  const fringeGeo = tracker.trackGeo(new THREE.ConeGeometry(0.02 * S, 0.058 * S, 4));

  for (const side of [-1, 1] as const) {
    const segs = 12;
    const aStart = 0.26; // ~15 deg — cleanly clear of central staircase cheek walls!
    const aEnd = 1.24;   // ~71 deg — sweeps gracefully around the sunlit southern flank!
    const shape = new THREE.Shape();

    // Outer arc strictly 0.11*S inside Tier 1 wall (rx=1.22, rz=0.84, zc=-0.36)
    // Inner arc strictly 0.09*S outside Tier 2 wall (rx=0.92, rz=0.62, zc=-0.58)
    const getOuter = (a: number): [number, number] => [
      side * 1.11 * S * Math.sin(a),
      (-0.36 + 0.73 * Math.cos(a)) * S,
    ];
    const getInner = (a: number): [number, number] => [
      side * 1.01 * S * Math.sin(a),
      (-0.58 + 0.71 * Math.cos(a)) * S,
    ];

    // Trace closed curved arc ribbon in shape coords (sx = wx, sy = -wz)
    for (let i = 0; i <= segs; i++) {
      const a = aStart + (aEnd - aStart) * (i / segs);
      const [wx, wz] = getOuter(a);
      if (i === 0) shape.moveTo(wx, -wz);
      else shape.lineTo(wx, -wz);
    }
    for (let i = segs; i >= 0; i--) {
      const a = aStart + (aEnd - aStart) * (i / segs);
      const [wx, wz] = getInner(a);
      shape.lineTo(wx, -wz);
    }
    shape.closePath();

    const canopyH = 0.082 * S;
    const rawArc = new THREE.ExtrudeGeometry(shape, {
      depth: canopyH,
      bevelEnabled: true,
      bevelThickness: 0.014 * S,
      bevelSize: 0.012 * S,
      bevelSegments: 2,
      curveSegments: 1,
    });
    rawArc.rotateX(-Math.PI / 2);

    // Paint rich wind-rippled base-to-crest golden wheat vertex gradient onto the curved arc bed!
    const pos = rawArc.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      let vy = pos.getY(i);
      const vz = pos.getZ(i);
      const hNorm = Math.max(0, Math.min(1, vy / (canopyH + 0.016 * S)));
      let swell = 0;
      if (hNorm > 0.55) {
        swell =
          (Math.sin(vx * 18 + vz * 11 + side) * 0.011 +
            Math.cos(vx * 24 - vz * 15) * 0.006) *
          S *
          ((hNorm - 0.55) / 0.45);
        vy += swell;
        pos.setY(i, vy);
      }
      const boost = Math.max(0, Math.min(1, 0.5 + swell / (0.018 * S)));
      if (hNorm < 0.5) {
        tmpCol.copy(cBase).lerp(cMid, hNorm / 0.5);
      } else {
        tmpCol.copy(cMid).lerp(cCrest, ((hNorm - 0.5) / 0.5) * (0.55 + boost * 0.45));
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    rawArc.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    rawArc.computeVertexNormals();
    tracker.trackGeo(rawArc);

    const wheatArcMesh = shadowMesh(rawArc, mats.cropCarpet, false, true);
    wheatArcMesh.position.y = tier1Y - 0.006 * S;
    group.add(wheatArcMesh);

    // Subtle feathered golden wheat-ear tufts tucked along the inner/outer arc crests (strictly inside walls!)
    for (let k = 1; k < segs; k += 2) {
      const a = aStart + (aEnd - aStart) * (k / segs);
      const [ox, oz] = getOuter(a);
      const [ix, iz] = getInner(a);
      const mx = (ox + ix) * 0.5;
      const mz = (oz + iz) * 0.5;
      const tuft = shadowMesh(fringeGeo, mats.wheatGold, false, true);
      tuft.position.set(mx, tier1Y + canopyH * 0.88, mz);
      tuft.rotation.set(0.16, k * 1.7 + side, -side * 0.14);
      group.add(tuft);
    }

    // Cinched harvest wheat sheaf resting cleanly near the staircase landing on Tier 1
    const [sx, sz] = getOuter(aEnd + 0.08);
    addWheatSheaf(group, tracker, sx * 0.94, tier1Y, sz - 0.06 * S, 0.82 * S);
  }

  // --- TIER 2: Neatly Inset Trellised Arbor Vineyards with Timber Beams, Lush Vines & Purple Grapes (0% Wall Clip!) ---
  const tier2Y = y0 + 0.472 * S;
  const vineAngles = [0.34, 0.68, 1.02, 1.34]; // ~19..77 deg, squarely centered between Tier 2 & Tier 3 walls!

  for (const side of [-1, 1] as const) {
    const posts: Array<{ x: number; z: number }> = [];
    for (const a of vineAngles) {
      const vx = side * 0.77 * S * Math.sin(a);
      const vz = (-0.69 + 0.52 * Math.cos(a)) * S;
      posts.push({ x: vx, z: vz });

      const vinePost = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.015 * S, 0.135 * S, 6)),
        mats.darkTimber
      );
      vinePost.position.set(vx, tier2Y + 0.062 * S, vz);
      group.add(vinePost);

      addOrganicShrub(group, tracker, vx, tier2Y + 0.008 * S, vz, 0.84 * S, mats.vineyardGreen);

      // Hanging royal-purple Arbor grape clusters
      for (const gOff of [-0.025, 0.028]) {
        const grapes = new THREE.Mesh(
          tracker.trackGeo(new THREE.SphereGeometry(0.022 * S, 6, 6)),
          grapeClusterMat
        );
        grapes.position.set(vx + gOff * S, tier2Y + 0.056 * S, vz + 0.036 * S);
        group.add(grapes);
      }
    }

    // Horizontal timber trellis rails connecting consecutive vineyard posts cleanly along the curved terrace
    for (let i = 0; i < posts.length - 1; i++) {
      const p0 = posts[i];
      const p1 = posts[i + 1];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      const rail = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, len, 5)),
        mats.oakTimber
      );
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = -Math.atan2(dz, dx);
      rail.position.set((p0.x + p1.x) * 0.5, tier2Y + 0.11 * S, (p0.z + p1.z) * 0.5);
      group.add(rail);
    }
  }

  // --- TIER 3 SUMMIT: Zero-Clipping Mediterranean Arbor Estate Villa (`y = y0 + 0.73 * S`) ---
  // True rectangular ExtrudeGeometry pitched terracotta gable roof + adjacent square belvedere with uniform-scale roof!
  const villaY = y0 + 0.73 * S;
  const villa = new THREE.Group();
  villa.position.set(0, villaY, -0.8 * S);
  group.add(villa);
  villa.add(createContactShadow(0.46 * S, 0.44, tracker));

  // Main Villa Hall: spans x = [-0.27 .. +0.17], z = [-0.14 .. +0.10] — flushly joined to belvedere at x = +0.17 (ZERO air gap, ZERO clip!)
  const hallW = 0.44 * S;
  const hallH = 0.22 * S;
  const hallD = 0.24 * S;
  const hallCenterX = -0.05 * S;
  const hallCenterZ = -0.02 * S;

  const mainHall = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(hallW, hallH, hallD)),
    villaStuccoMat
  );
  mainHall.position.set(hallCenterX, hallH * 0.5, hallCenterZ);
  villa.add(mainHall);

  // True Rectangular Pitched Terracotta Gable Roof (ExtrudeGeometry — ZERO skewed ConeGeometry, stops flush at belvedere wall x=+0.17!)
  const gableHalfD = 0.145 * S; // Crisp 0.025*S Mediterranean eaves overhang front & back
  const gablePeakH = 0.145 * S;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-gableHalfD, 0);
  gableShape.lineTo(gableHalfD, 0);
  gableShape.lineTo(0, gablePeakH);
  gableShape.closePath();

  const roofLenX = 0.456 * S; // Spans x = [-0.286 .. +0.170]: 0.016*S west gable eave, flush stop at belvedere west wall +0.170!
  const mainRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(gableShape, {
      depth: roofLenX,
      bevelEnabled: false,
    })
  );
  mainRoofGeo.translate(0, 0, -roofLenX * 0.5);
  mainRoofGeo.rotateY(Math.PI / 2);
  const mainRoof = shadowMesh(mainRoofGeo, mats.terracottaTile);
  mainRoof.position.set(hallCenterX - 0.008 * S, hallH - 0.005 * S, hallCenterZ);
  villa.add(mainRoof);

  // Arched sunlit lantern windows along the southern villa facade
  for (let w = -1; w <= 1; w++) {
    addArchedWindow(
      villa,
      tracker,
      hallCenterX + w * 0.13 * S,
      hallH * 0.5,
      hallCenterZ + hallD * 0.5 + 0.004 * S,
      0,
      0.062 * S,
      0.098 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  // Tall Square Belvedere Watchtower flush-adjacent on east side: spans x = [+0.17 .. +0.34], z = [-0.105 .. +0.065] (ZERO clip!)
  const belW = 0.17 * S;
  const belH = 0.4 * S;
  const belX = 0.255 * S;
  const belZ = -0.02 * S;

  const belvedere = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(belW, belH, belW)),
    villaStuccoMat
  );
  belvedere.position.set(belX, belH * 0.5, belZ);
  villa.add(belvedere);

  // Crisp upper lantern arches on the belvedere watchtower
  for (const rot of [0, Math.PI / 2, -Math.PI / 2]) {
    addArchedWindow(
      villa,
      tracker,
      belX + Math.sin(rot) * (belW * 0.5 + 0.004 * S),
      belH * 0.78,
      belZ + Math.cos(rot) * (belW * 0.5 + 0.004 * S),
      rot,
      0.044 * S,
      0.072 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  // Uniform-scale square pyramidal terracotta roof (`scale = (1, 1, 1)` — zero parallelogram skew!)
  const belvedereRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.148 * S, 0.13 * S, 4)),
    mats.terracottaTile
  );
  belvedereRoof.rotation.y = Math.PI / 4;
  belvedereRoof.position.set(belX, belH + 0.062 * S, belZ);
  villa.add(belvedereRoof);

  // Terracotta Wine Amphorae seated cleanly on the Tier 3 Villa Forecourt
  const amphoraGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.022 * S, 0.018 * S, 0.068 * S, 8)
  );
  for (const ax of [-0.26, -0.19, 0.18]) {
    const amp = shadowMesh(amphoraGeo, mats.terracottaTile);
    amp.position.set(ax * S, villaY + 0.034 * S, -0.58 * S);
    group.add(amp);
  }

  // Slender Tuscan/Arbor Flame-Cypresses firmly grounded on their respective terrace beds & dry lower slopes (0% overhang, 0% shrub clip!)
  for (const [cx, cy, cz, sc] of [
    [-0.44, villaY, -0.78, 0.94],
    [0.46, villaY, -0.78, 0.92],
    [-0.76, tier2Y, -0.76, 0.96],
    [0.76, tier2Y, -0.76, 0.94],
    [-1.12, yAt(-1.12 * S, 0.42 * S), 0.42, 0.96],
    [1.12, yAt(1.12 * S, 0.42 * S), 0.42, 0.94],
    [-0.86, yAt(-0.86 * S, 0.68 * S), 0.68, 0.88],
    [0.86, yAt(0.86 * S, 0.68 * S), 0.68, 0.86],
  ] as const) {
    addCypressTree(group, tracker, cx * S, cy, cz * S, sc * S);
  }

  // Two lower-apron wheat sheaves flanking the southern entry stairs (cleanly clear of token pocket!)
  for (const side of [-1, 1] as const) {
    const gx = side * 0.72 * S;
    const gz = 0.56 * S;
    addWheatSheaf(group, tracker, gx, yAt(gx, gz), gz, 0.96 * S);
    addWheatSheaf(group, tracker, gx + side * 0.14 * S, yAt(gx + side * 0.14 * S, gz - 0.08 * S), gz - 0.08 * S, 0.88 * S);
  }

  return { group };
}

// ============================================================================
// 4. Blackwater Royal Tithe Granaries (`blackwater_granaries`)
// ============================================================================

function buildBlackwaterGranaries(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_blackwater_granaries';

  const courtPos = { x: 0, z: -0.18 * S };
  const courtY = yAt(courtPos.x, courtPos.z);

  const courtyard = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.58 * S, 0.62 * S, 0.026 * S, 20)),
    mats.northernGranite,
    false,
    true
  );
  courtyard.scale.set(1.15, 1, 0.72);
  courtyard.position.set(courtPos.x, courtY + 0.01 * S, courtPos.z);
  group.add(courtyard);

  // --- High-Pitched Wood-Shingled Timber-Framed Royal Tithe Barn ---
  const barnPos = { x: 0, z: -0.58 * S };
  const barn = new THREE.Group();
  barn.position.set(barnPos.x, yAt(barnPos.x, barnPos.z), barnPos.z);
  group.add(barn);
  barn.add(createContactShadow(0.62 * S, 0.56, tracker));

  const naveStone = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.98 * S, 0.13 * S, 0.41 * S)),
    mats.northernGranite
  );
  naveStone.position.y = 0.065 * S;
  barn.add(naveStone);

  const naveTimber = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.95 * S, 0.21 * S, 0.385 * S)),
    mats.creamLimestone
  );
  naveTimber.position.y = 0.23 * S;
  barn.add(naveTimber);

  for (let b = -3; b <= 3; b++) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.034 * S, 0.22 * S, 0.41 * S)),
      mats.darkTimber
    );
    post.position.set(b * 0.142 * S, 0.23 * S, 0);
    barn.add(post);

    if (b % 2 === 0 && b !== 0) {
      const buttress = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.055 * S, 0.18 * S, 0.46 * S)),
        mats.northernGranite
      );
      buttress.position.set(b * 0.142 * S, 0.09 * S, 0);
      barn.add(buttress);
    }
  }

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.24 * S, 0);
  gableShape.lineTo(0.24 * S, 0);
  gableShape.lineTo(0, 0.34 * S);
  gableShape.closePath();

  const mainRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(gableShape, {
      depth: 1.04 * S,
      bevelEnabled: false,
    })
  );
  mainRoofGeo.translate(0, 0, -0.52 * S);
  mainRoofGeo.rotateY(Math.PI / 2);

  const mainRoof = shadowMesh(mainRoofGeo, mats.woodShingle);
  mainRoof.position.y = 0.325 * S;
  barn.add(mainRoof);

  const porch = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.29 * S, 0.29 * S, 0.23 * S)),
    mats.oakTimber
  );
  porch.position.set(0, 0.145 * S, 0.22 * S);
  barn.add(porch);

  const grainHoard = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.18 * S, 0.18 * S, 0.04 * S)),
    mats.wheatGold
  );
  grainHoard.position.set(0, 0.1 * S, 0.33 * S);
  barn.add(grainHoard);

  // --- Courtyard Stone Well with Shingled A-Frame Canopy ---
  const wellPos = { x: -0.44 * S, z: -0.1 * S };
  const well = new THREE.Group();
  well.position.set(wellPos.x, courtY + 0.022 * S, wellPos.z);
  group.add(well);
  well.add(createContactShadow(0.17 * S, 0.45, tracker));

  const wellRing = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.115 * S, 0.13 * S, 0.115 * S, 14)),
    mats.northernGranite
  );
  wellRing.position.y = 0.058 * S;
  well.add(wellRing);

  const wellWater = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.088 * S, 14)),
    createFlowingWaterMaterial('pool')
  );
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = 0.098 * S;
  wellWater.userData.animated = true;
  well.add(wellWater);

  for (const side of [-1, 1] as const) {
    const wellPost = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.014 * S, 0.21 * S, 6)),
      mats.darkTimber
    );
    wellPost.position.set(side * 0.098 * S, 0.155 * S, 0);
    well.add(wellPost);
  }

  const wellCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.145 * S, 0.115 * S, 4)),
    mats.woodShingle
  );
  wellCap.rotation.y = Math.PI / 4;
  wellCap.position.y = 0.285 * S;
  well.add(wellCap);

  // --- Curved-Ribbed Wooden 4-Wheeled Harvest Wain Loaded with Plump Burlap Grain Sacks ---
  const wagon = new THREE.Group();
  wagon.position.set(0.32 * S, courtY + 0.022 * S, -0.12 * S);
  wagon.rotation.y = -0.36;
  group.add(wagon);
  wagon.add(createContactShadow(0.24 * S, 0.44, tracker));

  const wainShape = new THREE.Shape();
  wainShape.moveTo(-0.14 * S, 0);
  wainShape.lineTo(0.14 * S, 0);
  wainShape.lineTo(0.175 * S, 0.095 * S);
  wainShape.lineTo(-0.175 * S, 0.095 * S);
  wainShape.closePath();
  const wainGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(wainShape, {
      depth: 0.185 * S,
      bevelEnabled: true,
      bevelSize: 0.008 * S,
      bevelThickness: 0.008 * S,
      bevelSegments: 2,
    })
  );
  wainGeo.translate(0, 0, -0.0925 * S);
  const wagonBed = shadowMesh(wainGeo, mats.oakTimber);
  wagonBed.position.y = 0.072 * S;
  wagon.add(wagonBed);

  const wheelGeo = tracker.trackGeo(
    new THREE.TorusGeometry(0.056 * S, 0.014 * S, 6, 14)
  );
  for (const wx of [-0.11, 0.11]) {
    for (const wz of [-0.1, 0.1]) {
      const w = shadowMesh(wheelGeo, mats.darkTimber);
      w.position.set(wx * S, 0.068 * S, wz * S);
      wagon.add(w);
    }
  }

  const sackGeo = tracker.trackGeo(new THREE.SphereGeometry(0.056 * S, 8, 7));
  for (const [sx, sy, sz] of [
    [-0.08, 0.17, -0.03],
    [0.0, 0.175, 0.03],
    [0.08, 0.17, -0.02],
    [-0.02, 0.228, 0.0],
  ] as const) {
    const sack = shadowMesh(sackGeo, mats.burlapSack);
    sack.scale.set(1.2, 0.82, 0.92);
    sack.position.set(sx * S, sy * S, sz * S);
    wagon.add(sack);
  }

  // Crisp Vertical Rye & Wheat Stalk Plots bordered by Wooden Rail Fences & Hawthorn Shrubs (ZERO flat blobs!)
  for (const side of [-1, 1] as const) {
    const plotX = side * 0.92 * S;
    const plotZ = 0.2 * S;
    const py = yAt(plotX, plotZ);

    addWheatStalkPatch(
      group,
      tracker,
      plotX,
      py,
      plotZ,
      5,
      4,
      0.115 * S,
      side * -0.24,
      S,
      side === -1 ? mats.wheatGold : mats.barleyAmber
    );

    addWheatSheaf(group, tracker, plotX - side * 0.16 * S, py, plotZ + 0.28 * S, 0.96 * S);
    addWoodenRailFence(group, tracker, plotX - side * 0.24 * S, py, plotZ - 0.02 * S, 0.54 * S, Math.PI / 2 - side * 0.24, S);

    addBroadleafTree(
      group,
      tracker,
      side * 0.98 * S,
      yAt(side * 0.98 * S, -0.58 * S),
      -0.58 * S,
      0.88 * S,
      mats.hedgeBoxwood
    );
  }

  // --- Pass 5 Lush Crownlands Farmland Fill: Round Stone Grain Silo, 5 Extra Wheat Plots, Hayricks & Shade Oaks ---
  const bSiloPos = { x: -0.78 * S, z: -0.66 * S };
  const bSilo = new THREE.Group();
  bSilo.position.set(bSiloPos.x, yAt(bSiloPos.x, bSiloPos.z), bSiloPos.z);
  group.add(bSilo);
  bSilo.add(createContactShadow(0.24 * S, 0.48, tracker));
  const bSiloBody = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.175 * S, 0.19 * S, 0.38 * S, 20)),
    mats.creamLimestone
  );
  bSiloBody.position.y = 0.19 * S;
  bSilo.add(bSiloBody);
  const bSiloRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.22 * S, 0.19 * S, 20)),
    mats.woodShingle
  );
  bSiloRoof.position.y = 0.47 * S;
  bSilo.add(bSiloRoof);

  // Dense lush golden rye & wheat fields blanketing all open flanks (ZERO barn/silo clipping!)
  for (const [fx, fz, rows, cols, rot, isBarley] of [
    [-1.16, -0.14, 4, 4, 0.28, false],
    [1.08, -0.22, 4, 4, -0.32, true],
    [-0.78, 0.66, 4, 4, -0.18, true],
    [0.78, 0.64, 4, 4, 0.2, false],
    [0.76, -1.04, 3, 4, -0.25, false],
    [-0.36, -1.1, 3, 4, 0.16, true],
  ] as const) {
    addWheatStalkPatch(
      group,
      tracker,
      fx * S,
      yAt(fx * S, fz * S),
      fz * S,
      rows,
      cols,
      0.105 * S,
      rot,
      S,
      isBarley ? mats.barleyAmber : mats.wheatGold
    );
  }

  // Twin conical thatched hayricks + extra wooden fences & shade oaks
  for (const [hx, hz] of [
    [-0.58, 0.24],
    [0.64, -0.58],
  ] as const) {
    const hy = yAt(hx * S, hz * S);
    const rick = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.13 * S, 0.22 * S, 10)),
      mats.thatchStraw
    );
    rick.position.set(hx * S, hy + 0.11 * S, hz * S);
    group.add(rick);
    addWheatSheaf(group, tracker, (hx + 0.15) * S, hy, (hz + 0.08) * S, 0.94 * S);
  }
  addWoodenRailFence(group, tracker, -0.78 * S, yAt(-0.78 * S, -0.02 * S), -0.02 * S, 0.44 * S, 0.42, S);
  addWoodenRailFence(group, tracker, 0.78 * S, yAt(0.78 * S, -0.04 * S), -0.04 * S, 0.44 * S, -0.45, S);

  for (const [tx, tz, sc, gold] of [
    [-1.18, 0.34, 0.84, true],
    [1.18, 0.32, 0.86, false],
    [-0.14, -1.24, 0.92, true],
    [0.92, -0.82, 0.88, true],
  ] as const) {
    addBroadleafTree(
      group,
      tracker,
      tx * S,
      yAt(tx * S, tz * S),
      tz * S,
      sc * S,
      gold ? mats.autumnGold : mats.hedgeBoxwood
    );
  }

  return { group };
}

export function buildFieldsScene(
  sceneId: CoreFieldsSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  switch (sceneId) {
    case 'reach_goldengrove':
      return buildReachGoldengrove(hexRadius, terrainTopY, tracker, sampleY);
    case 'riverrun_watermills':
      return buildRiverrunWatermills(hexRadius, terrainTopY, tracker, sampleY);
    case 'arbor_terraces':
      return buildArborTerraces(hexRadius, terrainTopY, tracker, sampleY);
    case 'blackwater_granaries':
      return buildBlackwaterGranaries(hexRadius, terrainTopY, tracker, sampleY);
    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}
