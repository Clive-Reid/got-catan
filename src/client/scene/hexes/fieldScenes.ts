/**
 * 4 Collector-Grade Sculpted Game of Thrones Fields Dioramas (`grain`) — Concept Sheet 03 Fidelity Pass:
 * 1. `reach_goldengrove` — Storybook tapering stone & plaster smock windmill with gallery, timber cap & rotating canvas sails (clearance > 0.10*S), cozy half-timbered red-roofed miller's cottage with glowing windows, dormer & curling chimney smoke, loaded wooden handcart, fenced golden furrowed wheat beds & winding cobbled lane.
 * 2. `riverrun_watermills` — Serene watercolor slate-cerulean Y-moat confluence (`#5B9BB2` / `#3B748F`) wrapped by lush emerald-moss grassy riverbanks & shoreline reeds, richly carved crenellated terracotta-sandstone triangular keep with 3 rounded corner turrets & slate caps, twin flow-aligned turning waterwheels, graceful humped arched cream-stone bridge, grounded timber dock + moored rowboat, dense furrowed golden wheat plots & riverside oak/autumn trees.
 * 3. `arbor_terraces` — Tall 3-tier curved ashlar-limestone retaining walls with staggered stepped stone staircases & sunlit olive-meadow turf tops, lush climbing vineyard trellises along terrace rims, terracotta-roofed Italianate villa with belltower & front vine pergola, dark slender Tuscan cypresses & Mediterranean olive trees, and sweeping curved furrowed golden barley beds.
 * 4. `blackwater_granaries` — Grand half-timbered Royal Tithe Barn with timber gable trusses, dormer window, covered barrel porch & smoking stone chimney, stone courtyard well with windlass bucket & pitched shingled A-frame roof, stacked golden hay bales & loaded harvest wain wagon, warm cobbled farmyard & fenced furrowed golden grain beds.
 */

import * as THREE from 'three';
import { CoreFieldsSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addBroadleafTree,
  addChimneyWithSmoke,
  addCobbledFootpath,
  addCratesAndBarrels,
  addCypressTree,
  addDryStoneWall,
  addOrganicShrub,
  addSculptedArchGate,
  addSculptedBoat,
  addTowerCrenellations,
  addWheatSheaf,
  addWildflowerCluster,
  addWoodenRailFence,
  applyPainterlyStyle,
  applyPainterlyVertexGradient,
  createContactShadow,
  createFlowingWaterMaterial,
  createSeededRng,
  DisposableTracker,
  getSharedHexMaterials,
  mergeStaticMeshesInHex,
  shadowMesh,
} from './materials';

// ============================================================================
// Shared Ultra-Lean Indexed Helpers for Concept Sheet 03 Field Architecture
// ============================================================================

/**
 * Builds a clean, 100%-indexed triangular pitched gable prism geometry (axis along Z,
 * ridge along +Y at x = 0, base at y = 0 spanning x in [-halfW, +halfW], z in [-len/2, +len/2]).
 * Keeps shared roof/plaster merge buckets strictly indexed (~3x smaller GPU RAM than ExtrudeGeometry!).
 */
function createIndexedGablePrismGeo(
  width: number,
  peakHeight: number,
  length: number,
  tracker: DisposableTracker
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const slopeLen = Math.hypot(hw, peakHeight);
  const slopeNx = peakHeight / slopeLen;
  const slopeNy = hw / slopeLen;

  // Separate crisp face vertices per plane so normals stay razor-sharp without smooth-bleed
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    uScale: number,
    vScale: number
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    normals.push(...n, ...n, ...n, ...n);
    uvs.push(0, 0, uScale, 0, uScale, vScale, 0, vScale);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    n: [number, number, number]
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2);
    normals.push(...n, ...n, ...n);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    indices.push(base, base + 1, base + 2);
  };

  // +X roof slope (facing +X, +Y)
  pushQuad(
    [hw, 0, hl],
    [hw, 0, -hl],
    [0, peakHeight, -hl],
    [0, peakHeight, hl],
    [slopeNx, slopeNy, 0],
    length * 2.4,
    slopeLen * 2.4
  );
  // -X roof slope (facing -X, +Y)
  pushQuad(
    [-hw, 0, -hl],
    [-hw, 0, hl],
    [0, peakHeight, hl],
    [0, peakHeight, -hl],
    [-slopeNx, slopeNy, 0],
    length * 2.4,
    slopeLen * 2.4
  );
  // +Z gable triangle
  pushTri([-hw, 0, hl], [hw, 0, hl], [0, peakHeight, hl], [0, 0, 1]);
  // -Z gable triangle
  pushTri([hw, 0, -hl], [-hw, 0, -hl], [0, peakHeight, -hl], [0, 0, -1]);
  // Underside soffit base
  pushQuad(
    [-hw, 0, -hl],
    [hw, 0, -hl],
    [hw, 0, hl],
    [-hw, 0, hl],
    [0, -1, 0],
    1,
    1
  );

  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a lush, sweeping, contoured golden wheat or amber barley bed with soft directional
 * harvest furrow ridges conforming seamlessly to `sampleY(x, z)`.
 * 100% indexed BufferGeometry merging cleanly into `mats.cropCarpet` (~160–240 tris per bed)
 * plus subtle feathered golden ear crests along the shoulders for storybook richness.
 */
function addFurrowedWheatBed(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  contourFn: (u: number, v: number) => [number, number],
  sampleY: (x: number, z: number) => number,
  options: {
    segU?: number;
    segV?: number;
    furrows?: number;
    canopyH?: number;
    skirtEmbed?: number;
    variant?: 'wheat' | 'barley';
    seed?: string;
    tuftCount?: number;
    S?: number;
  }
): THREE.Group {
  const mats = getSharedHexMaterials();
  const S = options.S ?? 1.0;
  const segU = options.segU ?? 8;
  const segV = options.segV ?? 10;
  const furrows = options.furrows ?? 5;
  const canopyH = (options.canopyH ?? 0.088) * S;
  const skirtEmbed = (options.skirtEmbed ?? 0.026) * S;
  const isBarley = options.variant === 'barley';
  const rng = createSeededRng(options.seed ?? 'furrowed_wheat');
  const phase = rng() * Math.PI * 2;

  const cBase = new THREE.Color(isBarley ? 0x9b6820 : 0xb0802a);
  const cTrough = new THREE.Color(isBarley ? 0xc28a2e : 0xd3a43e);
  const cMid = new THREE.Color(isBarley ? 0xdea642 : 0xebc258);
  const cCrest = new THREE.Color(isBarley ? 0xf6cf6e : 0xfde690);
  const tmp = new THREE.Color();

  const colsU = segU + 1;
  const colsV = segV + 1;
  const topCount = colsU * colsV;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Cache contour world XZ and ground elevation on the grid
  const gridX = new Float32Array(topCount);
  const gridZ = new Float32Array(topCount);
  const gridY0 = new Float32Array(topCount);

  for (let iv = 0; iv <= segV; iv++) {
    const v = (iv / segV) * 2 - 1; // -1..1 across furrows
    for (let iu = 0; iu <= segU; iu++) {
      const u = (iu / segU) * 2 - 1; // -1..1 along furrow length
      const idx = iv * colsU + iu;
      // Softly round rectangular corners into a natural hand-plowed medieval plot
      const cr = Math.hypot(u, v);
      let su = u;
      let sv = v;
      if (cr > 1.04) {
        const pull = (1.04 + (cr - 1.04) * 0.45) / cr;
        su *= pull;
        sv *= pull;
      }
      const [wx, wz] = contourFn(su, sv);
      const wy = sampleY(wx, wz);
      gridX[idx] = wx;
      gridZ[idx] = wz;
      gridY0[idx] = wy;

      // Soft pillowy shoulder taper near outer edges + rhythmic directional harvest furrow ridges!
      const edgeU = Math.min(1, (1 - Math.abs(u)) / 0.22);
      const edgeV = Math.min(1, (1 - Math.abs(v)) / 0.18);
      const shoulder = 0.56 + 0.44 * Math.min(edgeU, edgeV);

      const furrowWave = Math.sin((iv / segV) * furrows * Math.PI * 2 - Math.PI * 0.5);
      const windSwell =
        Math.sin(wx * 14 + wz * 10 + phase) * 0.008 * S +
        Math.cos(wx * 21 - wz * 15) * 0.005 * S;
      const ridgeH = furrowWave * 0.015 * S * Math.min(edgeU, edgeV);
      const topY = wy + canopyH * shoulder + ridgeH + windSwell * Math.min(edgeU, edgeV);

      positions.push(wx, topY, wz);
      uvs.push(iu / segU * 2.2, iv / segV * 2.2);

      // Sunlit golden ridge crests vs warm honey-ochre furrow troughs
      const ridgeT = 0.5 + 0.5 * furrowWave;
      if (Math.min(edgeU, edgeV) < 0.75) {
        tmp.copy(cTrough).lerp(cMid, Math.min(edgeU, edgeV) / 0.75);
      } else {
        tmp.copy(cTrough).lerp(cCrest, 0.28 + ridgeT * 0.72);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  // Top surface triangles (check cross product to guarantee strictly upward +Y winding!)
  const midIdx = Math.floor(segV / 2) * colsU + Math.floor(segU / 2);
  const dxU = gridX[midIdx + 1] - gridX[midIdx];
  const dzU = gridZ[midIdx + 1] - gridZ[midIdx];
  const dxV = gridX[midIdx + colsU] - gridX[midIdx];
  const dzV = gridZ[midIdx + colsU] - gridZ[midIdx];
  // Cross(dU, dV).y = dzU * dxV - dxU * dzV
  const flipWinding = dzU * dxV - dxU * dzV < 0;

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * colsU + iu;
      const b = a + 1;
      const c = a + colsU;
      const d = c + 1;
      if (!flipWinding) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  // Grounded perimeter skirt around all 4 edges so wheat beds sit solidly on slopes with 0 floating!
  const perimTop: number[] = [];
  for (let iu = 0; iu <= segU; iu++) perimTop.push(iu);
  for (let iv = 1; iv <= segV; iv++) perimTop.push(iv * colsU + segU);
  for (let iu = segU - 1; iu >= 0; iu--) perimTop.push(segV * colsU + iu);
  for (let iv = segV - 1; iv >= 1; iv--) perimTop.push(iv * colsU);

  const skirtStart = positions.length / 3;
  for (let k = 0; k < perimTop.length; k++) {
    const ti = perimTop[k];
    positions.push(gridX[ti], gridY0[ti] - skirtEmbed, gridZ[ti]);
    uvs.push(k / perimTop.length * 4, 0);
    colors.push(cBase.r, cBase.g, cBase.b);
  }
  const pLen = perimTop.length;
  for (let k = 0; k < pLen; k++) {
    const kNext = (k + 1) % pLen;
    const t0 = perimTop[k];
    const t1 = perimTop[kNext];
    const b0 = skirtStart + k;
    const b1 = skirtStart + kNext;
    if (!flipWinding) {
      indices.push(t0, b0, t1, t1, b0, b1);
    } else {
      indices.push(t0, t1, b0, t1, b1, b0);
    }
  }

  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const patchGroup = new THREE.Group();
  const carpet = shadowMesh(geo, mats.cropCarpet, false, true);
  patchGroup.add(carpet);

  // Subtle feathered golden wheat-ear crest tufts tucked naturally along shoulder edges
  const tuftCount = options.tuftCount ?? 8;
  if (tuftCount > 0) {
    const tuftGeo = tracker.trackGeo(new THREE.ConeGeometry(0.02 * S, 0.056 * S, 4));
    const tuftMat = isBarley ? mats.barleyAmber : mats.wheatGold;
    for (let k = 0; k < tuftCount; k++) {
      const pick = Math.floor(((k + 0.5) / tuftCount) * pLen) % pLen;
      const ti = perimTop[pick];
      // Nudge slightly inward from the perimeter edge so tufts never protrude outside bounds
      const inwardU = ti % colsU;
      const inwardV = Math.floor(ti / colsU);
      const u = ((inwardU / segU) * 2 - 1) * 0.84;
      const v = ((inwardV / segV) * 2 - 1) * 0.84;
      const [tx, tz] = contourFn(u, v);
      const ty = sampleY(tx, tz);
      const tuft = shadowMesh(tuftGeo, tuftMat, false, true);
      tuft.scale.set(1, 0.84 + rng() * 0.3, 1);
      tuft.position.set(tx, ty + canopyH * 0.82, tz);
      tuft.rotation.set((rng() - 0.5) * 0.28, rng() * Math.PI, (rng() - 0.5) * 0.28);
      patchGroup.add(tuft);
    }
  }

  parent.add(patchGroup);
  return patchGroup;
}

/**
 * Adds a low organic sunlit emerald-moss grassy meadow pad / riverbank embankment
 * seated flush on `sampleY(x, z)` so green turf frames yards and riverbanks cleanly (0% Z-fighting).
 */
function addGrassyTurfPatch(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  z: number,
  radiusX: number,
  radiusZ: number,
  rotY: number,
  sampleY: (x: number, z: number) => number,
  S: number,
  foliageMat?: THREE.Material,
  height = 0.032
): THREE.Mesh {
  const mats = getSharedHexMaterials();
  const h = height * S;
  const skirt = 0.028 * S;
  const raw = new THREE.CylinderGeometry(0.84, 1.0, h + skirt, 14, 1);
  const pos = raw.attributes.position;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const seed = x * 17.3 + z * 23.1;

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const lz = pos.getZ(i);
    const ang = Math.atan2(lz, lx);
    const wobble = 1 + 0.09 * Math.sin(ang * 3 + seed) + 0.05 * Math.cos(ang * 2 - seed);
    const sx = lx * radiusX * wobble;
    const sz = lz * radiusZ * wobble;
    const wx = x + sx * cosR + sz * sinR;
    const wz = z - sx * sinR + sz * cosR;
    const gy = sampleY(wx, wz);
    const isTop = ly > 0;
    const rFrac = Math.min(1, Math.hypot(lx, lz));
    const dome = isTop ? Math.max(0.35, 1 - rFrac * rFrac * 0.52) * h : -skirt;
    pos.setXYZ(i, wx, gy + dome, wz);
  }
  raw.computeVertexNormals();
  applyPainterlyVertexGradient(raw, {
    topHex: 0xfff8df,
    midHex: 0xf4f6ec,
    botHex: 0x6f8468,
    seed,
  });
  tracker.trackGeo(raw);
  const turf = shadowMesh(raw, foliageMat ?? mats.meadowEmerald, false, true);
  parent.add(turf);
  return turf;
}

/**
 * Adds a rustic 2-wheeled wooden farm handcart loaded with burlap grain sacks (Concept Sheet 03 #1!).
 */
function addWoodenHandcart(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number
): THREE.Group {
  const mats = getSharedHexMaterials();
  const cart = new THREE.Group();
  cart.position.set(x, y, z);
  cart.rotation.y = rotY;
  parent.add(cart);
  cart.add(createContactShadow(0.16 * S, 0.4, tracker));

  // Twin spoked wheels resting cleanly on ground
  const wheelR = 0.054 * S;
  const wheelGeo = tracker.trackGeo(new THREE.TorusGeometry(wheelR, 0.011 * S, 6, 12));
  const spokeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.008 * S, wheelR * 1.9, 0.008 * S));
  for (const side of [-1, 1] as const) {
    const wg = new THREE.Group();
    wg.position.set(0, wheelR, side * 0.088 * S);
    wg.add(shadowMesh(wheelGeo, mats.darkTimber, false, true));
    for (let s = 0; s < 2; s++) {
      const sp = shadowMesh(spokeGeo, mats.oakTimber, false, true);
      sp.rotation.z = (s * Math.PI) / 2;
      wg.add(sp);
    }
    cart.add(wg);
  }

  // Axle & gently tilted timber bed
  const axle = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.009 * S, 0.009 * S, 0.19 * S, 6)),
    mats.darkTimber,
    false,
    true
  );
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, wheelR, 0);
  cart.add(axle);

  const bedGroup = new THREE.Group();
  bedGroup.position.set(0, wheelR + 0.015 * S, 0);
  bedGroup.rotation.z = -0.14;
  cart.add(bedGroup);

  const floor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.2 * S, 0.018 * S, 0.145 * S)),
    mats.oakTimber
  );
  bedGroup.add(floor);

  for (const side of [-1, 1] as const) {
    const sideBoard = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.21 * S, 0.058 * S, 0.014 * S)),
      mats.oakTimber
    );
    sideBoard.position.set(0, 0.036 * S, side * 0.068 * S);
    bedGroup.add(sideBoard);

    // Forward wooden pull shafts angling down neatly
    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.012 * S, 0.014 * S)),
      mats.darkTimber,
      false,
      true
    );
    shaft.position.set(0.155 * S, -0.004 * S, side * 0.056 * S);
    bedGroup.add(shaft);
  }
  const backBoard = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.014 * S, 0.058 * S, 0.145 * S)),
    mats.darkTimber
  );
  backBoard.position.set(-0.098 * S, 0.036 * S, 0);
  bedGroup.add(backBoard);

  // Two plump burlap flour sacks nestled inside cart bed
  const sackGeo = tracker.trackGeo(new THREE.SphereGeometry(0.044 * S, 8, 6));
  for (const [sx, sy, sz] of [
    [-0.03, 0.052, -0.02],
    [0.035, 0.052, 0.018],
  ] as const) {
    const sack = shadowMesh(sackGeo, mats.burlapSack, false, true);
    sack.scale.set(1.2, 0.78, 0.92);
    sack.position.set(sx * S, sy * S, sz * S);
    bedGroup.add(sack);
  }

  return cart;
}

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

  // --- Lush Green Meadow Turf Framing Windmill & Cottage Yard (rich green-vs-gold contrast like Concept Sheet 03 #1!) ---
  addGrassyTurfPatch(group, tracker, -0.52 * S, -0.44 * S, 0.62 * S, 0.56 * S, 0.25, yAt, S, mats.meadowEmerald, 0.026);
  addGrassyTurfPatch(group, tracker, 0.48 * S, -0.3 * S, 0.56 * S, 0.48 * S, -0.35, yAt, S, mats.meadowEmerald, 0.026);

  // --- Storybook Tapering Stone & Plaster Smock Windmill with Gallery, Timber Cap & Rotating Sails ---
  const millPos = { x: -0.46 * S, z: -0.44 * S };
  const millY = yAt(millPos.x, millPos.z);
  const windmill = new THREE.Group();
  windmill.position.set(millPos.x, millY, millPos.z);
  windmill.rotation.y = 0.44; // Faces SE toward the farmyard lane & viewer!
  group.add(windmill);
  windmill.add(createContactShadow(0.36 * S, 0.52, tracker));

  // Darker dressed ashlar stone ground base (grounded -0.025*S into slope)
  const stoneBase = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.232 * S, 0.275 * S, 0.315 * S, 16)),
    mats.northernGranite
  );
  stoneBase.position.y = 0.132 * S;
  windmill.add(stoneBase);

  // Sculpted timber arched entrance doorway facing SE
  const millDoorFrame = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.115 * S, 0.145 * S, 0.045 * S)),
    mats.creamLimestone
  );
  millDoorFrame.position.set(0, 0.072 * S, 0.252 * S);
  windmill.add(millDoorFrame);

  const millDoor = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.042 * S, 0.044 * S, 0.13 * S, 8)),
    mats.darkTimber
  );
  millDoor.scale.set(1, 1, 0.45);
  millDoor.position.set(0, 0.068 * S, 0.268 * S);
  windmill.add(millDoor);

  // Timber gallery walkway deck + balustrade rail + vertical balusters at y = 0.285*S
  const galleryDeck = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.256 * S, 0.248 * S, 0.024 * S, 16)),
    mats.darkTimber
  );
  galleryDeck.position.y = 0.286 * S;
  windmill.add(galleryDeck);

  const galleryRail = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.252 * S, 0.011 * S, 6, 16)),
    mats.oakTimber
  );
  galleryRail.rotation.x = Math.PI / 2;
  galleryRail.position.y = 0.348 * S;
  windmill.add(galleryRail);

  const balusterGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.009 * S, 0.062 * S, 5));
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2;
    const bal = shadowMesh(balusterGeo, mats.darkTimber, false, true);
    bal.position.set(Math.cos(a) * 0.246 * S, 0.318 * S, Math.sin(a) * 0.246 * S);
    windmill.add(bal);
  }

  // Tapering warm ivory-plaster octagonal-feel smock body
  const millBody = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.156 * S, 0.222 * S, 0.47 * S, 12)),
    mats.creamLimestone
  );
  millBody.position.y = 0.525 * S;
  windmill.add(millBody);

  // Tapered timber ribs & waist collar band framing the plaster tower
  const ribGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.013 * S, 0.465 * S, 5));
  for (let r = 0; r < 8; r++) {
    const a = (r / 8) * Math.PI * 2 + Math.PI / 8;
    const rib = shadowMesh(ribGeo, mats.oakTimber, false, true);
    const midR = 0.19 * S;
    rib.position.set(Math.cos(a) * midR, 0.525 * S, Math.sin(a) * midR);
    // Tilt slightly inward along tower taper
    rib.rotation.z = Math.cos(a) * 0.135;
    rib.rotation.x = -Math.sin(a) * 0.135;
    windmill.add(rib);
  }
  const midBelt = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.188 * S, 0.01 * S, 6, 14)),
    mats.oakTimber
  );
  midBelt.rotation.x = Math.PI / 2;
  midBelt.position.y = 0.53 * S;
  windmill.add(midBelt);

  // Glowing arched miller windows
  for (const [rot, wy] of [
    [0, 0.47],
    [Math.PI * 0.55, 0.58],
    [-Math.PI * 0.55, 0.58],
  ] as const) {
    const wr = (0.222 - ((wy - 0.29) / 0.47) * 0.066 + 0.004) * S;
    addArchedWindow(
      windmill,
      tracker,
      Math.sin(rot) * wr,
      wy * S,
      Math.cos(rot) * wr,
      rot,
      0.052 * S,
      0.074 * S,
      mats.darkTimber,
      mats.warmLantern
    );
  }

  // Timber-shingled boat/conical windmill cap + horizontal windshaft housing
  const capCollar = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.172 * S, 0.188 * S, 0.072 * S, 12)),
    mats.woodShingle
  );
  capCollar.position.y = 0.785 * S;
  windmill.add(capCollar);

  const millCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.19 * S, 0.22 * S, 12)),
    mats.woodShingle
  );
  millCap.position.y = 0.925 * S;
  windmill.add(millCap);

  const capFinial = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.02 * S, 6, 5)),
    mats.darkTimber
  );
  capFinial.position.y = 1.04 * S;
  windmill.add(capFinial);

  // Horizontal windshaft beam anchored deep inside the timber cap out to the rotating sail hub
  const windshaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.024 * S, 0.03 * S, 0.24 * S, 8)),
    mats.darkTimber
  );
  windshaft.rotation.x = Math.PI / 2 - 0.14;
  windshaft.position.set(0, 0.79 * S, 0.18 * S);
  windmill.add(windshaft);

  // Rotating Lattice Windmill Sails (strictly >= 0.105*S clear of cap, gallery & ground!)
  const sailHub = new THREE.Group();
  sailHub.position.set(0, 0.805 * S, 0.305 * S);
  sailHub.rotation.x = -0.14;
  windmill.add(sailHub);

  const hubBoss = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.038 * S, 0.044 * S, 0.075 * S, 10)),
    mats.darkTimber
  );
  hubBoss.rotation.x = Math.PI / 2;
  sailHub.add(hubBoss);

  const armSparGeo = tracker.trackGeo(new THREE.BoxGeometry(0.022 * S, 0.53 * S, 0.018 * S));
  const leadRailGeo = tracker.trackGeo(new THREE.BoxGeometry(0.011 * S, 0.41 * S, 0.01 * S));
  const latticeRungGeo = tracker.trackGeo(new THREE.BoxGeometry(0.125 * S, 0.011 * S, 0.009 * S));
  const sailClothGeo = tracker.trackGeo(new THREE.BoxGeometry(0.108 * S, 0.39 * S, 0.007 * S));

  for (let armIdx = 0; armIdx < 4; armIdx++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (armIdx * Math.PI) / 2 + Math.PI / 4;
    sailHub.add(armGroup);

    const spar = shadowMesh(armSparGeo, mats.darkTimber);
    spar.position.y = 0.265 * S;
    armGroup.add(spar);

    const blade = new THREE.Group();
    blade.position.set(0.062 * S, 0.315 * S, 0.01 * S);
    blade.rotation.y = 0.16;
    armGroup.add(blade);

    blade.add(shadowMesh(sailClothGeo, mats.sailCanvas));

    const outerRail = shadowMesh(leadRailGeo, mats.oakTimber);
    outerRail.position.set(0.056 * S, 0, 0.004 * S);
    blade.add(outerRail);

    for (let r = -2; r <= 2; r++) {
      const rung = shadowMesh(latticeRungGeo, mats.oakTimber);
      rung.position.set(-0.004 * S, r * 0.085 * S, 0.006 * S);
      blade.add(rung);
    }
  }

  mergeStaticMeshesInHex(sailHub, 'windmill_sails', y0, tracker);
  sailHub.userData.animated = true;

  // --- Cozy Half-Timbered Red-Roofed Miller's Cottage with Dormer, Glowing Windows & Curling Smoke ---
  const cotPos = { x: 0.48 * S, z: -0.3 * S };
  const cottage = new THREE.Group();
  cottage.position.set(cotPos.x, yAt(cotPos.x, cotPos.z), cotPos.z);
  cottage.rotation.y = -0.46; // Faces SW toward cobbled farm lane & viewer!
  group.add(cottage);
  cottage.add(createContactShadow(0.36 * S, 0.48, tracker));

  // Grounded stone plinth foundation
  const cotPlinth = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.49 * S, 0.08 * S, 0.33 * S)),
    mats.northernGranite
  );
  cotPlinth.position.y = 0.02 * S;
  cottage.add(cotPlinth);

  // Cream-plaster cottage walls + solid cream plaster gable triangles
  const cotWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.47 * S, 0.2 * S, 0.31 * S)),
    mats.creamLimestone
  );
  cotWalls.position.y = 0.155 * S;
  cottage.add(cotWalls);

  const cotGableFill = shadowMesh(
    createIndexedGablePrismGeo(0.308 * S, 0.195 * S, 0.468 * S, tracker),
    mats.creamLimestone
  );
  cotGableFill.rotation.y = Math.PI / 2;
  cotGableFill.position.y = 0.252 * S;
  cottage.add(cotGableFill);

  // Half-timbered oak posts, girts & gable braces
  for (const bx of [-0.23, -0.075, 0.075, 0.23]) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.024 * S, 0.205 * S, 0.324 * S)),
      mats.darkTimber
    );
    post.position.set(bx * S, 0.155 * S, 0);
    cottage.add(post);
  }
  for (const by of [0.062, 0.252]) {
    const beam = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.486 * S, 0.02 * S, 0.328 * S)),
      mats.darkTimber
    );
    beam.position.y = by * S;
    cottage.add(beam);
  }
  // Gable collar beam & king-post on exposed east/west gable ends
  for (const side of [-1, 1] as const) {
    const collar = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.016 * S, 0.018 * S, 0.18 * S)),
      mats.darkTimber
    );
    collar.position.set(side * 0.235 * S, 0.335 * S, 0);
    cottage.add(collar);
    const king = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.016 * S, 0.18 * S, 0.02 * S)),
      mats.darkTimber
    );
    king.position.set(side * 0.235 * S, 0.345 * S, 0);
    cottage.add(king);
  }

  // Steep red terracotta-tile pitched gable roof with crisp timber ridge beam
  const cotRoof = shadowMesh(
    createIndexedGablePrismGeo(0.385 * S, 0.225 * S, 0.545 * S, tracker),
    mats.terracottaTile
  );
  cotRoof.rotation.y = Math.PI / 2;
  cotRoof.position.y = 0.244 * S;
  cottage.add(cotRoof);

  const cotRidge = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.555 * S, 0.022 * S, 0.026 * S)),
    mats.darkTimber
  );
  cotRidge.position.y = 0.468 * S;
  cottage.add(cotRidge);

  // Miniature pitched roof dormer facing the cobbled lane with glowing amber window
  const cotDormer = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.125 * S, 0.088 * S, 0.11 * S)),
    mats.creamLimestone
  );
  cotDormer.position.set(-0.04 * S, 0.342 * S, 0.115 * S);
  cottage.add(cotDormer);

  const cotDormerRoof = shadowMesh(
    createIndexedGablePrismGeo(0.152 * S, 0.068 * S, 0.135 * S, tracker),
    mats.terracottaTile
  );
  cotDormerRoof.position.set(-0.04 * S, 0.382 * S, 0.12 * S);
  cottage.add(cotDormerRoof);

  addArchedWindow(
    cottage,
    tracker,
    -0.04 * S,
    0.344 * S,
    0.172 * S,
    0,
    0.056 * S,
    0.06 * S,
    mats.darkTimber,
    mats.warmLantern
  );

  // Cozy side lean-to timber annex on east end
  const annexWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.15 * S, 0.145 * S, 0.23 * S)),
    mats.creamLimestone
  );
  annexWalls.position.set(0.305 * S, 0.095 * S, -0.02 * S);
  cottage.add(annexWalls);

  const annexRoof = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.19 * S, 0.022 * S, 0.275 * S)),
    mats.terracottaTile
  );
  annexRoof.position.set(0.315 * S, 0.18 * S, -0.02 * S);
  annexRoof.rotation.z = -0.34;
  cottage.add(annexRoof);

  // Timber front door + glowing warm amber windows on front & gable end
  const cotDoor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.075 * S, 0.125 * S, 0.022 * S)),
    mats.darkTimber
  );
  cotDoor.position.set(-0.145 * S, 0.118 * S, 0.158 * S);
  cottage.add(cotDoor);

  addArchedWindow(
    cottage,
    tracker,
    0.09 * S,
    0.152 * S,
    0.16 * S,
    0,
    0.068 * S,
    0.078 * S,
    mats.darkTimber,
    mats.warmLantern
  );
  addArchedWindow(
    cottage,
    tracker,
    -0.238 * S,
    0.155 * S,
    0,
    -Math.PI / 2,
    0.062 * S,
    0.074 * S,
    mats.darkTimber,
    mats.warmLantern
  );

  // Tapered stone chimney with soft curling watercolor smoke
  addChimneyWithSmoke(cottage, tracker, 0.14 * S, 0.34 * S, -0.05 * S, 0.22 * S, S, mats.northernGranite);

  // --- Wooden Farm Handcart Beside the Winding Lane ---
  addWoodenHandcart(group, tracker, -0.14 * S, yAt(-0.14 * S, 0.14 * S), 0.14 * S, 0.52, S);

  // --- Winding Limestone Cobbled Farm Lane Connecting Windmill, Cottage & Foreground ---
  addCobbledFootpath(
    group,
    tracker,
    [
      [-0.42 * S, 0.96 * S],
      [-0.14 * S, 0.62 * S],
      [0.04 * S, 0.26 * S],
      [-0.08 * S, -0.04 * S],
      [-0.28 * S, -0.2 * S],
    ],
    0.16 * S,
    yAt,
    S,
    mats.creamLimestone
  );
  addCobbledFootpath(
    group,
    tracker,
    [
      [0.02 * S, 0.14 * S],
      [0.24 * S, -0.02 * S],
      [0.34 * S, -0.12 * S],
    ],
    0.14 * S,
    yAt,
    S,
    mats.creamLimestone
  );

  // --- Sweeping Fenced Golden Wheat Fields with Soft Directional Furrow Ridges ---
  // 1. Broad SW sunlit golden wheat field hugging the left side of the winding lane
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (-0.84 + u * 0.44 + v * 0.12) * S,
      (0.46 + v * 0.36 - u * 0.14) * S,
    ],
    yAt,
    { segU: 8, segV: 10, furrows: 6, canopyH: 0.092, variant: 'wheat', seed: 'rg_sw', tuftCount: 10, S }
  );

  // 2. Broad SE/South-East sunlit golden wheat field curving along the right foreground (clears plaque!)
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (0.68 + u * 0.5 + v * 0.08) * S,
      (0.56 + v * 0.34 - u * 0.18) * S,
    ],
    yAt,
    { segU: 9, segV: 10, furrows: 6, canopyH: 0.092, variant: 'wheat', seed: 'rg_se', tuftCount: 10, S }
  );

  // 3. Rear sunlit golden barley plot nestled gently north of the cottage
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (0.32 + u * 0.34) * S,
      (-1.04 + v * 0.22) * S,
    ],
    yAt,
    { segU: 6, segV: 8, furrows: 4, canopyH: 0.082, variant: 'barley', seed: 'rg_n', tuftCount: 6, S }
  );

  // Rustic wooden rail fences lining both foreground wheat plots cleanly along the lane
  addWoodenRailFence(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.62 * S), 0.62 * S, 0.48 * S, 0.68, S);
  addWoodenRailFence(group, tracker, 0.34 * S, yAt(0.34 * S, 0.34 * S), 0.34 * S, 0.46 * S, -0.34, S);

  // Harvest flour barrels, golden wheat sheaves, hay bales & meadow wildflowers
  addCratesAndBarrels(group, tracker, 0.18 * S, yAt(0.18 * S, -0.36 * S), -0.36 * S, 0.25, S);
  for (const [sx, sz, sc] of [
    [-0.74, -0.02, 0.98],
    [0.82, 0.06, 0.96],
    [0.98, 0.14, 0.9],
    [-0.18, -0.88, 0.94],
  ] as const) {
    addWheatSheaf(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, sc * S);
  }
  const baleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.062 * S, 0.062 * S, 0.125 * S, 10));
  for (const [bx, bz, ry] of [
    [-0.86, -0.04, 0.3],
    [0.92, -0.04, -0.4],
  ] as const) {
    const bale = shadowMesh(baleGeo, mats.thatchStraw, false, true);
    bale.rotation.z = Math.PI / 2;
    bale.rotation.y = ry;
    bale.position.set(bx * S, yAt(bx * S, bz * S) + 0.056 * S, bz * S);
    group.add(bale);
  }

  for (const [wx, wz] of [
    [-0.22, 0.48],
    [0.16, 0.46],
    [0.72, -0.08],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }

  // Lush storybook broadleaf oak trees & cozy hedgerow shrubs framing the northern harvest skyline
  for (const [tx, tz, sc, mat] of [
    [-1.15, -0.46, 0.96, mats.hedgeBoxwood],
    [-0.8, -1.06, 0.9, mats.autumnGold],
    [0.02, -1.04, 0.92, mats.meadowEmerald],
    [1.08, -0.42, 0.94, mats.hedgeBoxwood],
    [0.98, -0.94, 0.86, mats.autumnGold],
  ] as const) {
    addBroadleafTree(group, tracker, tx * S, yAt(tx * S, tz * S), tz * S, sc * S, mat);
  }
  for (const [bx, bz, sc] of [
    [-0.88, -0.58, 0.88],
    [0.86, -0.52, 0.86],
    [-0.14, -0.7, 0.78],
  ] as const) {
    addOrganicShrub(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, sc * S, mats.meadowEmerald);
  }

  return {
    group,
    animate(elapsedSec: number) {
      sailHub.rotation.z = -elapsedSec * 0.85;
    },
  };
}

// ============================================================================
// 2. Riverrun Trident Watermills (`riverrun_watermills`) — CONCEPT SHEET 03 POLISH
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

  // --- SINGLE SEAMLESS PLANAR Y-FORK TRIDENT + SERENE CONFLUENCE MOAT WATER SHAPE ---
  // Calibrated to Concept Sheet 03's serene watercolor slate-cerulean (#5B9BB2 / #3B748F)
  // matching the Narrow Sea, with softer organic bank curves strictly inside the carved riverbed!
  const waterY = 0.049 * S;
  const riverMat = tracker.trackMat(
    createFlowingWaterMaterial('river', {
      deep: 0x3b748f,
      shallow: 0x5b9bb2,
      foam: 0xebe6d6,
      opacity: 0.94,
    })
  );
  // FLOWING_WATER_FRAG writes direct sRGB without colorspace_fragment: set raw RGB uniforms
  // so final on-screen pixels render as serene watercolor slate-cerulean (#487C91..#6096AA), NOT electric cyan!
  riverMat.uniforms.uDeepColor.value.setRGB(0.24, 0.43, 0.51);
  riverMat.uniforms.uShallowColor.value.setRGB(0.35, 0.56, 0.64);
  riverMat.uniforms.uFoamColor.value.setRGB(0.86, 0.85, 0.79);

  // Map world (wx, wz) -> Shape (sx = wx, sy = -wz) so rotateX(-PI/2) yields world (wx, 0, wz) with +Y normals
  const outerShape = new THREE.Shape();
  outerShape.moveTo(-0.18 * S, 1.48 * S);
  outerShape.quadraticCurveTo(-0.31 * S, 1.06 * S, -0.52 * S, 0.64 * S);
  outerShape.quadraticCurveTo(-0.72 * S, 0.24 * S, -0.9 * S, -0.14 * S);
  outerShape.quadraticCurveTo(-1.05 * S, -0.44 * S, -1.08 * S, -0.68 * S);
  // Soft rounded SW outflow bend strictly inside carved channel
  outerShape.quadraticCurveTo(-1.02 * S, -0.8 * S, -0.88 * S, -0.75 * S);
  outerShape.quadraticCurveTo(-0.76 * S, -0.64 * S, -0.64 * S, -0.42 * S);
  // Smooth southern confluence moat shoreline tucked cleanly inside the carved riverbed (z <= +0.33*S -> 0 terrain pokes!)
  outerShape.quadraticCurveTo(-0.5 * S, -0.27 * S, -0.3 * S, -0.29 * S);
  outerShape.quadraticCurveTo(0, -0.34 * S, 0.3 * S, -0.29 * S);
  // Smooth organic bend into SE mooring channel
  outerShape.quadraticCurveTo(0.5 * S, -0.27 * S, 0.64 * S, -0.42 * S);
  outerShape.quadraticCurveTo(0.76 * S, -0.64 * S, 0.88 * S, -0.75 * S);
  // Soft rounded SE outflow bend strictly inside carved channel
  outerShape.quadraticCurveTo(1.02 * S, -0.8 * S, 1.08 * S, -0.68 * S);
  // Up East outer bank back to NE headwater
  outerShape.quadraticCurveTo(1.05 * S, -0.44 * S, 0.9 * S, -0.14 * S);
  outerShape.quadraticCurveTo(0.72 * S, 0.24 * S, 0.52 * S, 0.64 * S);
  outerShape.quadraticCurveTo(0.31 * S, 1.06 * S, 0.18 * S, 1.48 * S);
  outerShape.quadraticCurveTo(0, 1.54 * S, -0.18 * S, 1.48 * S);
  outerShape.closePath();

  // Carve CW triangular island hole tucked inside Riverrun's granite quay foundation
  const islandHole = new THREE.Path();
  islandHole.moveTo(0, 0.82 * S);
  islandHole.lineTo(0.28 * S, 0.12 * S);
  islandHole.lineTo(-0.28 * S, 0.12 * S);
  islandHole.closePath();
  outerShape.holes.push(islandHole);

  const unifiedWaterGeo = tracker.trackGeo(new THREE.ShapeGeometry(outerShape, 12));
  unifiedWaterGeo.rotateX(-Math.PI / 2);

  // Guarantee every triangle winds CCW from +Y (upward FrontSide normals)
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

  // Downstream flow UVs with soft shoreline foam along riverbanks & island stone quay
  const wPos = unifiedWaterGeo.attributes.position;
  const wUvs = new Float32Array(wPos.count * 2);
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    const u = Math.max(0, Math.min(1, (wz + 1.56 * S) / (2.42 * S)));
    const forkCenter =
      wz < -1.08 * S
        ? 0.08 * S
        : Math.min(1.0 * S, 0.08 * S + (wz + 1.08 * S) * 0.5);
    const isIslandPerimeter =
      Math.abs(wx) <= 0.31 * S && wz >= -0.85 * S && wz <= -0.09 * S;
    const isSouthMoatEdge = Math.abs(wx) <= 0.5 * S && wz > 0.2 * S && wz < 0.36 * S;
    let v = 0.5;
    if (isIslandPerimeter) {
      v = 0.08;
    } else if (isSouthMoatEdge) {
      v = 0.92;
    } else if (wz < -1.12 * S) {
      v = 0.5 + 0.42 * Math.max(-1, Math.min(1, wx / (0.2 * S)));
    } else {
      const signed = (Math.abs(wx) - forkCenter) / (0.23 * S);
      v = 0.5 + 0.42 * Math.max(-1, Math.min(1, signed));
    }
    wUvs[i * 2] = u;
    wUvs[i * 2 + 1] = v;
  }
  unifiedWaterGeo.setAttribute('uv', new THREE.BufferAttribute(wUvs, 2));

  const unifiedRiverMesh = new THREE.Mesh(unifiedWaterGeo, riverMat);
  unifiedRiverMesh.position.y = waterY;
  unifiedRiverMesh.userData.animated = true;
  group.add(unifiedRiverMesh);

  // --- Richer Carved Crenellated Terracotta-Sandstone Triangular Fortress & Rounded Corner Turrets with Slate Caps ---
  const bastion = new THREE.Group();
  bastion.position.set(0, 0.02 * S, -0.44 * S);
  group.add(bastion);

  // Stepped dressed-granite island quay foundation rising solidly out of the confluence
  const quayShape = new THREE.Shape();
  quayShape.moveTo(0, 0.42 * S);
  quayShape.lineTo(0.325 * S, -0.34 * S);
  quayShape.lineTo(-0.325 * S, -0.34 * S);
  quayShape.closePath();

  const quayGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(quayShape, {
      depth: 0.125 * S,
      bevelEnabled: true,
      bevelSize: 0.018 * S,
      bevelThickness: 0.018 * S,
      bevelSegments: 2,
    })
  );
  quayGeo.rotateX(-Math.PI / 2);
  bastion.add(shadowMesh(quayGeo, mats.northernGranite));

  // Triangular Terracotta-Sandstone Curtain Keep with carved cornice ledge
  const keepShape = new THREE.Shape();
  keepShape.moveTo(0, 0.365 * S);
  keepShape.lineTo(0.275 * S, -0.28 * S);
  keepShape.lineTo(-0.275 * S, -0.28 * S);
  keepShape.closePath();

  const keepGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(keepShape, {
      depth: 0.36 * S,
      bevelEnabled: true,
      bevelSize: 0.014 * S,
      bevelThickness: 0.014 * S,
      bevelSegments: 2,
    })
  );
  keepGeo.rotateX(-Math.PI / 2);
  const prowKeep = shadowMesh(keepGeo, mats.redSandstone);
  prowKeep.position.y = 0.125 * S;
  bastion.add(prowKeep);

  // Carved warm cream-limestone stringcourse belt framing the curtain wall top
  const corniceGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(keepShape, {
      depth: 0.022 * S,
      bevelEnabled: true,
      bevelSize: 0.016 * S,
      bevelThickness: 0.008 * S,
      bevelSegments: 1,
    })
  );
  corniceGeo.rotateX(-Math.PI / 2);
  const cornice = shadowMesh(corniceGeo, mats.creamLimestone);
  cornice.position.y = 0.482 * S;
  bastion.add(cornice);

  // Perimeter parapet merlons crowning ALL THREE triangular curtain walls (South, NW, NE)
  const wallMerlonGeo = tracker.trackGeo(new THREE.BoxGeometry(0.048 * S, 0.056 * S, 0.044 * S));
  const addWallBattlements = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    count: number
  ) => {
    const yaw = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const m = shadowMesh(wallMerlonGeo, mats.redSandstone);
      m.position.set(
        (x0 + (x1 - x0) * t) * S,
        0.525 * S,
        (z0 + (z1 - z0) * t) * S
      );
      m.rotation.y = yaw;
      bastion.add(m);
    }
  };
  addWallBattlements(-0.24, 0.27, 0.24, 0.27, 4);
  addWallBattlements(-0.24, 0.25, 0, -0.34, 5);
  addWallBattlements(0.24, 0.25, 0, -0.34, 5);

  // Sculpted Arched Castle Watergate on southern curtain wall facing the stone bridge
  addSculptedArchGate(
    bastion,
    tracker,
    0,
    0.125 * S,
    0.295 * S,
    0,
    0.145 * S,
    0.165 * S,
    0.048 * S,
    mats.creamLimestone,
    false
  );
  const gateBacking = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.072 * S, 0.115 * S, 0.025 * S)),
    mats.darkTimber
  );
  gateBacking.position.set(0, 0.185 * S, 0.285 * S);
  bastion.add(gateBacking);

  // 3 Prominent Rounded Crenellated Corner Drum Turrets with Corbel Collars & Conical Slate Caps!
  for (const [tx, tz, r, h, winRot] of [
    [0, -0.345, 0.095, 0.51, Math.PI],
    [-0.265, 0.26, 0.088, 0.46, -0.45],
    [0.265, 0.26, 0.088, 0.46, 0.45],
  ] as const) {
    const turretG = new THREE.Group();
    turretG.position.set(tx * S, 0.125 * S, tz * S);
    bastion.add(turretG);

    const drum = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(r * S, r * 1.07 * S, h * S, 16)),
      mats.redSandstone
    );
    drum.position.y = h * 0.5 * S;
    turretG.add(drum);

    // Carved machicolation corbel collar + crenellated stone parapet crown
    const collar = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(r * 1.14 * S, r * 1.02 * S, 0.036 * S, 16)),
      mats.redSandstone
    );
    collar.position.y = (h - 0.012) * S;
    turretG.add(collar);

    addTowerCrenellations(turretG, tracker, r * 1.06 * S, (h + 0.006) * S, 7, mats.redSandstone, S);

    // Slate conical turret cap seated cleanly inside the crenellated crown
    const cap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(r * 1.02 * S, 0.135 * S, 16)),
      mats.slateShingle
    );
    cap.position.y = (h + 0.092) * S;
    turretG.add(cap);

    // Warm glowing arched arrow-slit window on outer turret face
    addArchedWindow(
      turretG,
      tracker,
      Math.sin(winRot) * (r * 1.02) * S,
      h * 0.62 * S,
      Math.cos(winRot) * (r * 1.02) * S,
      winRot,
      0.034 * S,
      0.068 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  // Central Crenellated Tully Keep Tower + Glowing Lancet Windows + Conical Slate Roof + Banner
  const upperKeep = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.142 * S, 0.162 * S, 0.28 * S, 16)),
    mats.redSandstone
  );
  upperKeep.position.set(0, 0.61 * S, 0.01 * S);
  bastion.add(upperKeep);

  const keepCollar = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.158 * S, 0.144 * S, 0.032 * S, 16)),
    mats.redSandstone
  );
  keepCollar.position.set(0, 0.742 * S, 0.01 * S);
  bastion.add(keepCollar);

  const upperCrownGroup = new THREE.Group();
  upperCrownGroup.position.set(0, 0, 0.01 * S);
  bastion.add(upperCrownGroup);
  addTowerCrenellations(upperCrownGroup, tracker, 0.15 * S, 0.758 * S, 8, mats.redSandstone, S);

  for (const rot of [0, Math.PI * 0.66, -Math.PI * 0.66]) {
    addArchedWindow(
      bastion,
      tracker,
      Math.sin(rot) * 0.152 * S,
      0.62 * S,
      0.01 * S + Math.cos(rot) * 0.152 * S,
      rot,
      0.038 * S,
      0.07 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  const turretRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.162 * S, 0.195 * S, 16)),
    mats.slateShingle
  );
  turretRoof.position.set(0, 0.875 * S, 0.01 * S);
  bastion.add(turretRoof);

  const pole = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, 0.16 * S, 6)),
    mats.silverSteel
  );
  pole.position.set(0, 1.03 * S, 0.01 * S);
  bastion.add(pole);

  const tullyBanner = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.04 * S, 0.145 * S, 3)),
    mats.crimsonCloth
  );
  tullyBanner.rotation.z = -Math.PI / 2;
  tullyBanner.scale.set(0.35, 1, 1);
  tullyBanner.position.set(0.072 * S, 1.075 * S, 0.01 * S);
  bastion.add(tullyBanner);

  // Glowing lancet windows flanking the southern watergate on the curtain wall
  for (const wx of [-0.14, 0.14]) {
    addArchedWindow(
      bastion,
      tracker,
      wx * S,
      0.34 * S,
      0.292 * S,
      0,
      0.034 * S,
      0.064 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  // --- Graceful Humped Arched Pale-Stone Bridge Spanning the Southern Confluence Moat (Concept Sheet 03 #2!) ---
  // Anchored cleanly from Riverrun's southern watergate (z = -0.12*S) across open water (z = -0.08..+0.32*S)
  // onto the mossy grassy southern riverbank (z = +0.38*S)!
  const rrBridge = new THREE.Group();
  rrBridge.position.set(0, 0, 0.13 * S);
  group.add(rrBridge);

  const bSpanHalf = 0.25 * S; // z = -0.12 .. +0.38 S
  const bWidth = 0.22 * S;
  const bridgeArchShape = new THREE.Shape();
  bridgeArchShape.moveTo(-bSpanHalf, 0.0);
  bridgeArchShape.lineTo(-0.155 * S, 0.0);
  // Crisp broad single vaulted arch letting calm slate-cerulean moat water visibly glide underneath!
  bridgeArchShape.absarc(0, 0.015 * S, 0.145 * S, Math.PI, 0, true);
  bridgeArchShape.lineTo(bSpanHalf, 0.0);
  bridgeArchShape.lineTo(bSpanHalf, 0.128 * S);
  // Gentle graceful storybook hump profile over the arch crown
  bridgeArchShape.quadraticCurveTo(0, 0.225 * S, -bSpanHalf, 0.128 * S);
  bridgeArchShape.closePath();

  const rrBridgeGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(bridgeArchShape, {
      depth: bWidth,
      bevelEnabled: true,
      bevelSize: 0.007 * S,
      bevelThickness: 0.007 * S,
      bevelSegments: 1,
      curveSegments: 10,
    })
  );
  rrBridgeGeo.translate(0, 0, -bWidth * 0.5);
  rrBridgeGeo.rotateY(Math.PI / 2);
  rrBridge.add(shadowMesh(rrBridgeGeo, mats.creamLimestone));

  // Matching humped stone parapet curbs flanking both edges of the bridge deck
  const parapetShape = new THREE.Shape();
  parapetShape.moveTo(-bSpanHalf, 0.124 * S);
  parapetShape.quadraticCurveTo(0, 0.222 * S, bSpanHalf, 0.124 * S);
  parapetShape.lineTo(bSpanHalf, 0.166 * S);
  parapetShape.quadraticCurveTo(0, 0.266 * S, -bSpanHalf, 0.166 * S);
  parapetShape.closePath();
  const parapetGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(parapetShape, {
      depth: 0.026 * S,
      bevelEnabled: false,
      curveSegments: 10,
    })
  );
  parapetGeo.translate(0, 0, -0.013 * S);
  parapetGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const parapet = shadowMesh(parapetGeo, mats.creamLimestone);
    parapet.position.x = side * (bWidth * 0.44);
    rrBridge.add(parapet);
  }

  // --- Flow-Aligned Animated Turning Wooden Waterwheels & Perpendicular Timber Axles ---
  const waterwheels: THREE.Group[] = [];
  const foamRings: THREE.Mesh[] = [];
  const wheelR = 0.156 * S;
  const rimGeo = tracker.trackGeo(new THREE.TorusGeometry(wheelR, 0.016 * S, 8, 20));
  rimGeo.rotateY(Math.PI / 2);

  const spokeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.02 * S, 0.015 * S, wheelR * 1.92));
  const paddleGeo = tracker.trackGeo(new THREE.BoxGeometry(0.082 * S, 0.048 * S, 0.014 * S));

  const flowLen = Math.hypot(0.44, 1.0);
  const flowTxMag = 0.44 / flowLen;
  const flowTz = 1.0 / flowLen;

  for (const side of [-1, 1] as const) {
    const tx = side * flowTxMag;
    const tz = flowTz;
    const flowYaw = Math.atan2(tx, tz);

    const wheelX = side * 0.46 * S;
    const wheelY = waterY + 0.132 * S;
    const wheelZ = -0.38 * S;

    const wheelRig = new THREE.Group();
    wheelRig.position.set(wheelX, wheelY, wheelZ);
    wheelRig.rotation.y = flowYaw;
    group.add(wheelRig);

    // Stone axle housing corbel anchored cleanly against the keep flank
    const axleHousing = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.08 * S, 0.11 * S, 0.11 * S)),
      mats.redSandstone
    );
    axleHousing.position.set(-side * 0.24 * S, -0.01 * S, 0);
    wheelRig.add(axleHousing);

    const axleLen = 0.34 * S;
    const axleBeam = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.02 * S, 0.022 * S, axleLen, 8)),
      mats.darkTimber
    );
    axleBeam.rotation.z = Math.PI / 2;
    axleBeam.position.set(-side * (axleLen * 0.42), 0, 0);
    wheelRig.add(axleBeam);

    const hubCap = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.032 * S, 0.032 * S, 0.095 * S, 10)),
      mats.weatheredIron
    );
    hubCap.rotation.z = Math.PI / 2;
    wheelRig.add(hubCap);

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

    // Animated churning white millrace foam directly beneath submerged paddles
    const foamRing = new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.046 * S, 0.115 * S, 14)),
      mats.waterFoam
    );
    foamRing.rotation.x = -Math.PI / 2;
    foamRing.position.set(0, -(wheelY - (waterY + 0.007 * S)), 0.02 * S);
    foamRing.scale.set(0.68, 1.32, 1);
    foamRing.userData.animated = true;
    wheelRig.add(foamRing);
    foamRings.push(foamRing);
  }

  // --- Grounded Timber River Dock & Moored Wooden Rowboat (Concept Sheet 03 #2!) ---
  // Dock extends from the SE dry inner shore at (0.56, 0.42) cleanly out over calm SE moat water toward (0.76, 0.36)
  const rrDock = new THREE.Group();
  rrDock.position.set(0.66 * S, 0, 0.4 * S);
  rrDock.rotation.y = 0.42;
  group.add(rrDock);

  const pilingGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.014 * S, 0.125 * S, 6));
  for (const [px, pz] of [
    [-0.1, -0.052],
    [0.0, -0.052],
    [0.1, -0.052],
    [-0.1, 0.052],
    [0.0, 0.052],
    [0.1, 0.052],
  ] as const) {
    const piling = shadowMesh(pilingGeo, mats.darkTimber);
    piling.position.set(px * S, 0.048 * S, pz * S);
    rrDock.add(piling);
  }
  // Planked timber deck + cross-bearers + mooring bollards
  const dockDeck = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.25 * S, 0.018 * S, 0.125 * S)),
    mats.oakTimber
  );
  dockDeck.position.y = waterY + 0.044 * S;
  rrDock.add(dockDeck);

  for (let pl = -2; pl <= 2; pl++) {
    const plank = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.036 * S, 0.008 * S, 0.128 * S)),
      pl % 2 === 0 ? mats.oakTimber : mats.darkTimber,
      false,
      true
    );
    plank.position.set(pl * 0.046 * S, waterY + 0.054 * S, 0);
    rrDock.add(plank);
  }
  for (const bz of [-0.048, 0.048]) {
    const bollard = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.036 * S, 6)),
      mats.darkTimber,
      false,
      true
    );
    bollard.position.set(0.105 * S, waterY + 0.072 * S, bz * S);
    rrDock.add(bollard);
  }

  // Moored Wooden Rowboat floating 100% cleanly inside open calm SE water right beside the dock!
  const riverBoat = addSculptedBoat(
    group,
    tracker,
    0.88 * S,
    waterY - 0.002 * S,
    0.55 * S,
    -0.52,
    0.84 * S,
    false
  );
  // Miniature resting wooden oar tucked inside the rowboat
  const oar = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.006, 0.007, 0.19, 5)),
    mats.darkTimber,
    false,
    true
  );
  oar.rotation.x = Math.PI / 2;
  oar.rotation.z = 0.22;
  oar.position.set(0.018, 0.048, 0.0);
  riverBoat.add(oar);
  riverBoat.userData.animated = true;

  // --- Lush Emerald-Moss Grassy Riverbanks Wrapping BOTH Forks & South Confluence Shore ---
  // Strictly positioned on dry banks OUTSIDE the water polygon (0 props inside water triangles!)
  addGrassyTurfPatch(group, tracker, -0.96 * S, -0.84 * S, 0.34 * S, 0.38 * S, -0.45, yAt, S, mats.meadowEmerald, 0.034);
  addGrassyTurfPatch(group, tracker, 0.96 * S, -0.84 * S, 0.34 * S, 0.38 * S, 0.45, yAt, S, mats.meadowEmerald, 0.034);
  addGrassyTurfPatch(group, tracker, -1.2 * S, -0.14 * S, 0.3 * S, 0.56 * S, -0.36, yAt, S, mats.meadowEmerald, 0.03);
  addGrassyTurfPatch(group, tracker, 1.2 * S, -0.14 * S, 0.3 * S, 0.56 * S, 0.36, yAt, S, mats.meadowEmerald, 0.03);
  addGrassyTurfPatch(group, tracker, -0.06 * S, 0.64 * S, 0.46 * S, 0.22 * S, 0.06, yAt, S, mats.meadowEmerald, 0.03);
  addGrassyTurfPatch(group, tracker, 0.38 * S, 0.64 * S, 0.24 * S, 0.16 * S, -0.22, yAt, S, mats.meadowEmerald, 0.028);

  // Lush shoreline reed tufts & mossy riverbank boulders seated STRICTLY on dry banks beside the water edge!
  const reedGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.ConeGeometry(0.011 * S, 0.095 * S, 5), {
      topHex: 0xfff8dc,
      midHex: 0xdce8c2,
      botHex: 0x45604d,
      seed: 6.4,
    })
  );
  const dryBankReedSpots: ReadonlyArray<readonly [number, number]> = [
    [-0.68, -0.84],
    [-0.96, -0.3],
    [-1.12, 0.32],
    [-0.56, 0.52],
    [-0.28, 0.46],
    [0.28, 0.46],
    [0.54, 0.54],
    [0.68, -0.84],
    [0.96, -0.3],
    [1.14, 0.28],
  ];
  for (let i = 0; i < dryBankReedSpots.length; i++) {
    const [rx, rz] = dryBankReedSpots[i];
    const ry = yAt(rx * S, rz * S);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + i * 1.1;
      const stalk = shadowMesh(reedGeo, mats.hedgeBoxwood, false, true);
      stalk.position.set(
        (rx + Math.cos(a) * 0.022) * S,
        ry + 0.038 * S,
        (rz + Math.sin(a) * 0.022) * S
      );
      stalk.rotation.set(Math.sin(a) * 0.14, a, Math.cos(a) * 0.14);
      group.add(stalk);
    }
  }

  // Mossy riverbank shrubs & smooth stream boulders hugging dry shores (keeping N/SW/SE outgoing river corridors 100% open!)
  for (const [mx, mz, sc] of [
    [-0.76, -0.88, 0.88],
    [0.76, -0.88, 0.88],
    [-0.46, 0.58, 0.78],
    [0.44, 0.62, 0.74],
    [-0.7, 0.8, 0.74],
    [0.68, 0.78, 0.74],
  ] as const) {
    addOrganicShrub(group, tracker, mx * S, yAt(mx * S, mz * S), mz * S, sc * S, mats.meadowEmerald);
  }
  for (const [bx, bz] of [
    [-0.64, -1.04],
    [0.64, -1.04],
    [-0.24, 0.58],
    [0.28, 0.56],
  ] as const) {
    addBoulderCluster(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, mats.northernGranite, [0.068 * S, 0.044 * S]);
  }

  // Winding cobbled approach lane from south bridge landing onto dry SW grassy bank (strictly outside water & plaque!)
  addCobbledFootpath(
    group,
    tracker,
    [
      [0.0 * S, 0.44 * S],
      [-0.14 * S, 0.66 * S],
      [-0.42 * S, 0.86 * S],
    ],
    0.14 * S,
    yAt,
    S,
    mats.creamLimestone
  );
  addCratesAndBarrels(group, tracker, 0.24 * S, yAt(0.24 * S, 0.58 * S), 0.58 * S, -0.35, S);

  // --- Dense Sweeping Golden Wheat Plots, Sheaves, Fences & Riverside Oak / Autumn Trees (0% Water Overlap!) ---
  // West fertile outer bank furrowed golden wheat plot (strictly outside West fork channel!)
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (-1.26 + u * 0.21 + v * 0.08) * S,
      (-0.16 + v * 0.34 - u * 0.14) * S,
    ],
    yAt,
    { segU: 6, segV: 8, furrows: 5, canopyH: 0.09, variant: 'wheat', seed: 'rr_west', tuftCount: 7, S }
  );

  // East fertile outer bank furrowed golden wheat plot (strictly outside East fork channel!)
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (1.26 + u * 0.21 - v * 0.08) * S,
      (-0.16 + v * 0.34 + u * 0.14) * S,
    ],
    yAt,
    { segU: 6, segV: 8, furrows: 5, canopyH: 0.09, variant: 'wheat', seed: 'rr_east', tuftCount: 7, S }
  );

  // Lower SW & SE harvest grain pockets tucked cleanly on dry inner banks (leaving SW/SE outgoing river corridors |x|>=0.80 100% clear!)
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (-0.59 + u * 0.14) * S,
      (1.04 + v * 0.11) * S,
    ],
    yAt,
    { segU: 5, segV: 6, furrows: 4, canopyH: 0.082, variant: 'barley', seed: 'rr_sw', tuftCount: 4, S }
  );
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (0.57 + u * 0.15) * S,
      (0.96 + v * 0.12) * S,
    ],
    yAt,
    { segU: 5, segV: 6, furrows: 4, canopyH: 0.082, variant: 'wheat', seed: 'rr_se', tuftCount: 4, S }
  );

  for (const side of [-1, 1] as const) {
    const sx = side * 1.24 * S;
    const sz = 0.34 * S;
    addWheatSheaf(group, tracker, sx, yAt(sx, sz), sz, 0.98 * S);
    addWheatSheaf(
      group,
      tracker,
      sx + side * 0.11 * S,
      yAt(sx + side * 0.11 * S, sz + 0.09 * S),
      sz + 0.09 * S,
      0.88 * S
    );
    addWoodenRailFence(
      group,
      tracker,
      side * 1.06 * S,
      yAt(side * 1.06 * S, -0.58 * S),
      -0.58 * S,
      0.34 * S,
      side * -0.45,
      S
    );
  }

  // Rich riverside oak & warm Riverlands autumn-gold broadleaf trees (strictly on dry banks!)
  for (const [tx, tz, sc, mat] of [
    [-0.96, -0.96, 0.96, mats.hedgeBoxwood],
    [0.96, -0.96, 0.94, mats.autumnGold],
    [-0.58, -1.24, 0.84, mats.autumnRusset],
    [0.58, -1.24, 0.86, mats.meadowEmerald],
    [-1.26, -0.68, 0.82, mats.autumnGold],
    [1.26, -0.68, 0.84, mats.hedgeBoxwood],
  ] as const) {
    addBroadleafTree(group, tracker, tx * S, yAt(tx * S, tz * S), tz * S, sc * S, mat);
  }

  return {
    group,
    animate(elapsedSec: number) {
      waterwheels[0].rotation.x = -elapsedSec * 1.65;
      waterwheels[1].rotation.x = -elapsedSec * 1.65;
      tullyBanner.rotation.y = Math.sin(elapsedSec * 3.1) * 0.24;
      riverBoat.position.y = waterY + (-0.002 + Math.sin(elapsedSec * 2.4) * 0.004) * S;
      riverBoat.rotation.z = Math.sin(elapsedSec * 1.9) * 0.055;
      foamRings.forEach((fr, idx) => {
        const s = 0.9 + 0.16 * Math.sin(elapsedSec * 5.2 + idx * 1.5);
        fr.scale.set(0.68 * s, 1.32 * s, 1);
      });
    },
  };
}

// ============================================================================
// 3. Sunlit Terraces of the Arbor (`arbor_terraces`) — CONCEPT SHEET 03 FIDELITY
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

  // Warm hand-laid ashlar limestone retaining walls (using dressed stoneMasonry texture!) + pale stone coping
  // + sunlit olive-meadow turf ledges (eliminating dark brown mud rings for Concept Sheet 03 sunlit fidelity!)
  const terraceWallMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xdcccb0,
        map: mats.northernGranite.map,
        bumpMap: mats.northernGranite.bumpMap,
        bumpScale: 0.022,
        roughness: 0.84,
        envMapIntensity: 0.28,
      }),
      'stone'
    )
  );
  const copingLedgeMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xebe0c8,
        map: mats.creamLimestone.map,
        bumpMap: mats.creamLimestone.bumpMap,
        bumpScale: 0.014,
        roughness: 0.78,
        envMapIntensity: 0.3,
      }),
      'stone'
    )
  );
  const terraceTurfMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x8fa354,
        map: mats.meadowEmerald.map,
        bumpMap: mats.meadowEmerald.bumpMap,
        bumpScale: 0.016,
        roughness: 0.86,
        envMapIntensity: 0.26,
      }),
      'terrain'
    )
  );
  const villaStuccoMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xe8d7b6,
        map: mats.creamLimestone.map,
        bumpMap: mats.creamLimestone.bumpMap,
        bumpScale: 0.016,
        roughness: 0.82,
        envMapIntensity: 0.28,
      }),
      'stone'
    )
  );
  const grapeClusterMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c2288, roughness: 0.56 })
  );

  // --- 3 Tall Dramatic Curved Limestone Hillside Terraces (100% Indexed Elliptical Cylinders!) ---
  const tiers = [
    { zc: -0.34, rx: 1.24, rz: 0.86, yBot: -0.05, yTop: 0.23 }, // Tier 1: Lower Golden Barley & East Vineyards
    { zc: -0.56, rx: 0.93, rz: 0.64, yBot: 0.19, yTop: 0.48 },  // Tier 2: Middle Arbor Vineyard & Barley Terrace
    { zc: -0.78, rx: 0.62, rz: 0.43, yBot: 0.44, yTop: 0.74 },  // Tier 3: Summit Italianate Villa Terrace
  ] as const;

  const makeIndexedEllipticalCylinder = (
    rx: number,
    rz: number,
    height: number,
    segments = 30
  ): THREE.BufferGeometry => {
    const geo = tracker.trackGeo(new THREE.CylinderGeometry(1, 1.015, height, segments, 1));
    geo.scale(rx, 1, rz);
    geo.translate(0, height * 0.5, 0);
    return geo;
  };

  for (const t of tiers) {
    const wallH = (t.yTop - t.yBot) * S;
    const wall = shadowMesh(
      makeIndexedEllipticalCylinder(t.rx * S, t.rz * S, wallH, 30),
      terraceWallMat
    );
    wall.position.set(0, y0 + t.yBot * S, t.zc * S);
    group.add(wall);

    // Crisp overhanging pale carved limestone coping rim
    const copingH = 0.028 * S;
    const coping = shadowMesh(
      makeIndexedEllipticalCylinder((t.rx + 0.025) * S, (t.rz + 0.025) * S, copingH, 30),
      copingLedgeMat
    );
    coping.position.set(0, y0 + (t.yTop - 0.024) * S, t.zc * S);
    group.add(coping);

    // Sunlit olive-meadow terrace turf inset cleanly inside the limestone coping rim
    const turf = shadowMesh(
      makeIndexedEllipticalCylinder((t.rx - 0.044) * S, (t.rz - 0.044) * S, 0.015 * S, 26),
      terraceTurfMat,
      false,
      true
    );
    turf.position.set(0, y0 + (t.yTop + 0.001) * S, t.zc * S);
    group.add(turf);
  }

  // --- Staggered Stepped Stone Staircases Connecting Every Level (Concept Sheet 03 #3!) ---
  const addAngledTerraceStaircase = (
    xStart: number,
    zStart: number,
    xEnd: number,
    zEnd: number,
    yStart: number,
    yEnd: number,
    stepCount: number
  ) => {
    const dx = xEnd - xStart;
    const dz = zEnd - zStart;
    const runLen = Math.hypot(dx, dz);
    const stairYaw = Math.atan2(dx, dz);
    const stairW = 0.165 * S;

    const stairG = new THREE.Group();
    stairG.position.set((xStart + xEnd) * 0.5, 0, (zStart + zEnd) * 0.5);
    stairG.rotation.y = stairYaw;
    group.add(stairG);

    const stepDepth = runLen / stepCount + 0.022 * S;
    for (let i = 0; i < stepCount; i++) {
      const frac = (i + 1) / stepCount;
      const stepTopY = yStart + (yEnd - yStart) * frac;
      const stepBaseY = yStart - 0.03 * S;
      const stepH = Math.max(0.04 * S, stepTopY - stepBaseY);
      const localZ = -runLen * 0.5 + runLen * ((i + 0.5) / stepCount);
      const step = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(stairW, stepH, stepDepth)),
        copingLedgeMat
      );
      step.position.set(0, stepBaseY + stepH * 0.5, localZ);
      stairG.add(step);
    }

    // Crisp stone cheek walls flanking each stepped flight
    const cheekH = (yEnd - yStart) * 0.74 + 0.055 * S;
    for (const side of [-1, 1] as const) {
      const cheek = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.028 * S, cheekH, runLen + 0.03 * S)),
        terraceWallMat
      );
      cheek.position.set(
        side * (stairW * 0.5 + 0.014 * S),
        yStart + cheekH * 0.5 - 0.02 * S,
        0
      );
      stairG.add(cheek);
    }
  };

  // Lower flight (ground -> Tier 1, gracefully offset right-of-center)
  addAngledTerraceStaircase(
    0.34 * S,
    0.66 * S,
    0.26 * S,
    0.46 * S,
    yAt(0.34 * S, 0.66 * S),
    y0 + 0.23 * S,
    4
  );
  // Middle flight (Tier 1 -> Tier 2, right-center stepping inward)
  addAngledTerraceStaircase(
    0.16 * S,
    0.24 * S,
    0.12 * S,
    0.04 * S,
    y0 + 0.23 * S,
    y0 + 0.48 * S,
    4
  );
  // Upper flight (Tier 2 -> Tier 3 Summit Villa Forecourt, stepping up left-center straight to the pergola!)
  addAngledTerraceStaircase(
    -0.14 * S,
    -0.16 * S,
    -0.08 * S,
    -0.36 * S,
    y0 + 0.48 * S,
    y0 + 0.74 * S,
    4
  );

  // Subtle stepped limestone garden path slabs linking landings across Tier 1 & Tier 2
  const landingSlabGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.075 * S, 0.082 * S, 0.016 * S, 8));
  for (const [lx, ly, lz] of [
    [0.22, y0 + 0.245 * S, 0.34],
    [0.02, y0 + 0.495 * S, -0.05],
    [-0.08, y0 + 0.495 * S, -0.11],
  ] as const) {
    const slab = shadowMesh(landingSlabGeo, copingLedgeMat, false, true);
    slab.position.set(lx * S, ly, lz * S);
    group.add(slab);
  }

  // --- TIER 1 WEST & SOUTH-WEST: Sweeping Curved Golden Barley Bed with Soft Furrow Ridges (0% Wall Clip!) ---
  const tier1Y = y0 + 0.244 * S;
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => {
      // u sweeps around the graceful curved southern-west arc; v spans strictly inset between Tier 1 & Tier 2 walls!
      const a = -0.04 - ((u + 1) * 0.5) * 1.32; // -0.04 .. -1.36 rad (clear of right-center staircase!)
      const fracV = (v + 1) * 0.5;
      const rx = (0.99 + fracV * 0.14) * S;
      const rz = (0.72 + fracV * 0.03) * S;
      const zc = (-0.54 + fracV * 0.18) * S;
      return [rx * Math.sin(a), zc + rz * Math.cos(a)];
    },
    () => tier1Y,
    { segU: 10, segV: 7, furrows: 4, canopyH: 0.086, skirtEmbed: 0.012, variant: 'wheat', seed: 'arbor_t1_w', tuftCount: 8, S }
  );

  // Lower SW outer hillside curved barley bed (sweeping around the bottom terrace toe, strictly clear of plaque!)
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => {
      const a = -0.34 - ((u + 1) * 0.5) * 0.95; // SW outer arc, well clear of south plaque & lower stairs
      const fracV = (v + 1) * 0.5;
      const rx = (1.33 + fracV * 0.2) * S;
      const rz = (0.94 + fracV * 0.15) * S;
      return [rx * Math.sin(a), -0.34 * S + rz * Math.cos(a)];
    },
    yAt,
    { segU: 9, segV: 6, furrows: 4, canopyH: 0.082, variant: 'barley', seed: 'arbor_outer_sw', tuftCount: 7, S }
  );

  // --- LUSH CLIMBING VINEYARD TRELLISES ON TIER 1 EAST & TIER 2 TERRACE RIMS (Concept Sheet 03 #3!) ---
  const addCurvedVineyardRow = (
    angles: readonly number[],
    rx: number,
    rz: number,
    zc: number,
    baseY: number,
    postH: number
  ) => {
    const pts: Array<{ x: number; z: number }> = [];
    const postGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.014 * S, postH, 6));
    const grapeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.02 * S, 6, 5));

    for (const a of angles) {
      const vx = rx * S * Math.sin(a);
      const vz = (zc + rz * Math.cos(a)) * S;
      pts.push({ x: vx, z: vz });

      const post = shadowMesh(postGeo, mats.darkTimber, false, true);
      post.position.set(vx, baseY + postH * 0.48, vz);
      group.add(post);

      addOrganicShrub(group, tracker, vx, baseY + 0.012 * S, vz, 0.82 * S, mats.vineyardGreen);

      for (const gOff of [-0.022, 0.024]) {
        const gCluster = new THREE.Mesh(grapeGeo, grapeClusterMat);
        gCluster.position.set(vx + gOff * S, baseY + 0.056 * S, vz + 0.032 * S);
        group.add(gCluster);
      }
    }

    // Continuous lush climbing vine foliage bridging consecutive posts + timber trellis rail
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      const mx = (p0.x + p1.x) * 0.5;
      const mz = (p0.z + p1.z) * 0.5;

      const rail = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, len, 5)),
        mats.oakTimber,
        false,
        true
      );
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = -Math.atan2(dz, dx);
      rail.position.set(mx, baseY + postH * 0.84, mz);
      group.add(rail);

      addOrganicShrub(group, tracker, mx, baseY + 0.02 * S, mz, 0.72 * S, mats.vineyardGreen);
    }
  };

  // Tier 1 East: Two parallel terraced vineyard rows (matching Concept Sheet 03 #3's lush right-side vineyard!)
  addCurvedVineyardRow([0.48, 0.78, 1.08, 1.36], 1.13, 0.75, -0.35, tier1Y, 0.135 * S);
  addCurvedVineyardRow([0.52, 0.86, 1.2], 1.01, 0.65, -0.42, tier1Y, 0.13 * S);

  // Tier 2: Lush climbing vineyard trellises wrapping BOTH flanks of the middle terrace rim!
  const tier2Y = y0 + 0.494 * S;
  addCurvedVineyardRow([0.38, 0.72, 1.06, 1.36], 0.78, 0.54, -0.66, tier2Y, 0.135 * S);
  addCurvedVineyardRow([-0.42, -0.76, -1.1, -1.38], 0.78, 0.54, -0.66, tier2Y, 0.135 * S);

  // --- TIER 3 SUMMIT: Terracotta-Roofed Italianate Villa with Left Belltower & Front Vine Pergola ---
  const villaY = y0 + 0.754 * S;
  const villa = new THREE.Group();
  villa.position.set(0, villaY, -0.78 * S);
  group.add(villa);
  villa.add(createContactShadow(0.46 * S, 0.44, tracker));

  // Main Italianate Villa Hall: spans x = [-0.17 .. +0.27], z = [-0.14 .. +0.10], flush-joined to left belltower at x = -0.17
  const hallW = 0.44 * S;
  const hallH = 0.24 * S;
  const hallD = 0.24 * S;
  const hallCenterX = 0.05 * S;
  const hallCenterZ = -0.02 * S;

  const mainHall = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(hallW, hallH, hallD)),
    villaStuccoMat
  );
  mainHall.position.set(hallCenterX, hallH * 0.5, hallCenterZ);
  villa.add(mainHall);

  // Solid warm stucco gable triangles + indexed pitched terracotta roof (stops flush at belltower east wall x = -0.17!)
  const hallGableFill = shadowMesh(
    createIndexedGablePrismGeo(hallD * 0.99, 0.135 * S, hallW * 0.995, tracker),
    villaStuccoMat
  );
  hallGableFill.rotation.y = Math.PI / 2;
  hallGableFill.position.set(hallCenterX, hallH - 0.004 * S, hallCenterZ);
  villa.add(hallGableFill);

  const mainRoofLen = 0.465 * S; // Spans x = [-0.17 .. +0.295]: flush stop at belltower, crisp east eave overhang!
  const mainRoof = shadowMesh(
    createIndexedGablePrismGeo(0.298 * S, 0.148 * S, mainRoofLen, tracker),
    mats.terracottaTile
  );
  mainRoof.rotation.y = Math.PI / 2;
  mainRoof.position.set(hallCenterX + 0.012 * S, hallH - 0.008 * S, hallCenterZ);
  villa.add(mainRoof);

  // Two tiers of warm glowing arched Italianate windows on the southern villa facade
  for (let w = -1; w <= 1; w++) {
    const wx = hallCenterX + w * 0.13 * S;
    addArchedWindow(
      villa,
      tracker,
      wx,
      hallH * 0.72,
      hallCenterZ + hallD * 0.5 + 0.004 * S,
      0,
      0.054 * S,
      0.072 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
    if (w !== 0) {
      addArchedWindow(
        villa,
        tracker,
        wx,
        hallH * 0.28,
        hallCenterZ + hallD * 0.5 + 0.004 * S,
        0,
        0.054 * S,
        0.074 * S,
        mats.creamLimestone,
        mats.warmLantern
      );
    }
  }
  // Arched central villa doorway opening under the vine pergola
  const villaDoor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.068 * S, 0.115 * S, 0.02 * S)),
    mats.darkTimber
  );
  villaDoor.position.set(hallCenterX, 0.058 * S, hallCenterZ + hallD * 0.5 + 0.004 * S);
  villa.add(villaDoor);

  // Tall Square Italianate Belltower (Campanile) flush-joined on the West side (x = -0.34 .. -0.17, Concept Sheet 03 #3!)
  const belW = 0.175 * S;
  const belH = 0.43 * S;
  const belX = -0.257 * S;
  const belZ = -0.02 * S;

  const belvedere = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(belW, belH, belW)),
    villaStuccoMat
  );
  belvedere.position.set(belX, belH * 0.5, belZ);
  villa.add(belvedere);

  const belCornice = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(belW + 0.024 * S, 0.02 * S, belW + 0.024 * S)),
    copingLedgeMat
  );
  belCornice.position.set(belX, belH * 0.66, belZ);
  villa.add(belCornice);

  // Glowing belfry lancet arches on exposed tower faces
  for (const rot of [0, Math.PI, -Math.PI / 2, Math.PI / 2]) {
    addArchedWindow(
      villa,
      tracker,
      belX + Math.sin(rot) * (belW * 0.5 + 0.004 * S),
      belH * 0.81,
      belZ + Math.cos(rot) * (belW * 0.5 + 0.004 * S),
      rot,
      0.048 * S,
      0.08 * S,
      mats.creamLimestone,
      mats.warmLantern
    );
  }

  // Uniform-scale pyramidal hipped terracotta belltower roof (`scale = (1, 1, 1)`)
  const belvedereRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.155 * S, 0.125 * S, 4)),
    mats.terracottaTile
  );
  belvedereRoof.rotation.y = Math.PI / 4;
  belvedereRoof.position.set(belX, belH + 0.06 * S, belZ);
  villa.add(belvedereRoof);

  // Smoking terracotta villa chimney
  addChimneyWithSmoke(villa, tracker, 0.2 * S, hallH + 0.05 * S, -0.06 * S, 0.17 * S, S, mats.terracottaTile);

  // Front Vine-Draped Pergola Portico framing the Italianate villa entrance!
  const pergolaX = hallCenterX;
  const pergolaZ = hallCenterZ + hallD * 0.5 + 0.095 * S;
  const pColGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.135 * S, 6));
  for (const px of [-0.1, 0.1]) {
    for (const pz of [-0.045, 0.045]) {
      const col = shadowMesh(pColGeo, copingLedgeMat);
      col.position.set(pergolaX + px * S, 0.068 * S, pergolaZ + pz * S);
      villa.add(col);
    }
  }
  const pergolaBeam = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.24 * S, 0.015 * S, 0.115 * S)),
    mats.oakTimber
  );
  pergolaBeam.position.set(pergolaX, 0.14 * S, pergolaZ);
  villa.add(pergolaBeam);
  // Lush climbing vine & grape canopy draped across the front pergola rafters!
  addOrganicShrub(villa, tracker, pergolaX - 0.05 * S, 0.142 * S, pergolaZ, 0.58 * S, mats.vineyardGreen);
  addOrganicShrub(villa, tracker, pergolaX + 0.055 * S, 0.142 * S, pergolaZ, 0.54 * S, mats.vineyardGreen);

  // Terracotta wine amphorae & garden wildflowers seated cleanly on forecourt & lower slopes
  const amphoraGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.018 * S, 0.068 * S, 8));
  for (const ax of [-0.18, 0.22, 0.28]) {
    const amp = shadowMesh(amphoraGeo, mats.terracottaTile);
    amp.position.set(ax * S, villaY + 0.034 * S, -0.56 * S);
    group.add(amp);
  }
  for (const [wx, wz] of [
    [-0.4, 0.64],
    [0.54, 0.64],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }

  // Dark Slender Tuscan Cypresses (varied heights grouped organically flanking the villa & curved terraces!)
  for (const [cx, cy, cz, sc] of [
    [-0.48, villaY, -0.78, 0.98],
    [-0.4, villaY, -0.61, 0.8],
    [0.46, villaY, -0.76, 0.96],
    [0.38, villaY, -0.59, 0.78],
    [-0.78, tier2Y, -0.74, 0.94],
    [0.78, tier2Y, -0.74, 0.94],
    [-1.12, yAt(-1.12 * S, 0.44 * S), 0.44, 0.92],
    [1.1, yAt(1.1 * S, 0.36 * S), 0.36, 0.96],
    [0.88, yAt(0.88 * S, 0.68 * S), 0.68, 0.86],
  ] as const) {
    addCypressTree(group, tracker, cx * S, cy, cz * S, sc * S);
  }

  // Sunlit Mediterranean Broadleaf Olive Trees framing the outer terrace flanks (Concept Sheet 03 #3!)
  addBroadleafTree(group, tracker, -1.16 * S, yAt(-1.16 * S, -0.26 * S), -0.26 * S, 0.92 * S, mats.meadowEmerald);
  addBroadleafTree(group, tracker, 1.18 * S, yAt(1.18 * S, -0.22 * S), -0.22 * S, 0.86 * S, mats.hedgeBoxwood);

  // Harvest wheat sheaves & wine crates flanking the lower southern approach
  for (const [gx, gz, sc] of [
    [0.68, 0.72, 0.94],
    [0.8, 0.82, 0.86],
    [-0.64, 0.96, 0.92],
  ] as const) {
    addWheatSheaf(group, tracker, gx * S, yAt(gx * S, gz * S), gz * S, sc * S);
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

  // --- Warm Sun-Baked Cobbled Farmyard & Grassy Verges (Concept Sheet 03 #4!) ---
  addGrassyTurfPatch(group, tracker, -0.82 * S, -0.3 * S, 0.44 * S, 0.42 * S, 0.25, yAt, S, mats.meadowEmerald, 0.024);
  addGrassyTurfPatch(group, tracker, 0.62 * S, -0.58 * S, 0.48 * S, 0.44 * S, -0.3, yAt, S, mats.meadowEmerald, 0.022);

  const courtPos = { x: -0.04 * S, z: 0.08 * S };
  const courtY = yAt(courtPos.x, courtPos.z);
  const courtyard = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.56 * S, 0.6 * S, 0.028 * S, 18)),
    mats.roadCauseway,
    false,
    true
  );
  courtyard.scale.set(1.12, 1, 0.82);
  courtyard.position.set(courtPos.x, courtY + 0.006 * S, courtPos.z);
  group.add(courtyard);

  addCobbledFootpath(
    group,
    tracker,
    [
      [-0.14 * S, 0.88 * S],
      [-0.1 * S, 0.44 * S],
      [-0.04 * S, 0.06 * S],
      [0.14 * S, -0.18 * S],
    ],
    0.18 * S,
    yAt,
    S,
    mats.creamLimestone
  );

  // --- Grand Half-Timbered Royal Tithe Barn with Timber Gable Trusses, Dormer & Covered Barrel Porch ---
  // Angled gracefully in the NE/North sector so BOTH the timber-trussed gable facade AND sweeping roof/dormer read clearly!
  const barnPos = { x: 0.24 * S, z: -0.44 * S };
  const barnY = yAt(barnPos.x, barnPos.z);
  const barn = new THREE.Group();
  barn.position.set(barnPos.x, barnY, barnPos.z);
  barn.rotation.y = -0.44; // Local +Z front gable faces SW right into the cobbled farmyard & viewer!
  group.add(barn);
  barn.add(createContactShadow(0.62 * S, 0.56, tracker));

  // Grounded ashlar stone foundation plinth (-0.03*S embed into slope) + stone corner buttresses
  const naveStone = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.58 * S, 0.135 * S, 0.86 * S)),
    mats.northernGranite
  );
  naveStone.position.y = 0.038 * S;
  barn.add(naveStone);

  for (const bx of [-0.295, 0.295]) {
    for (const bz of [-0.36, 0.0, 0.36]) {
      const buttress = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.052 * S, 0.15 * S, 0.062 * S)),
        mats.northernGranite
      );
      buttress.position.set(bx * S, 0.06 * S, bz * S);
      barn.add(buttress);
    }
  }

  // Warm cream-plaster barn walls + solid cream-plaster gable ends
  const naveWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.55 * S, 0.235 * S, 0.83 * S)),
    mats.creamLimestone
  );
  naveWalls.position.y = 0.22 * S;
  barn.add(naveWalls);

  const barnGableFill = shadowMesh(
    createIndexedGablePrismGeo(0.546 * S, 0.345 * S, 0.828 * S, tracker),
    mats.creamLimestone
  );
  barnGableFill.position.y = 0.334 * S;
  barn.add(barnGableFill);

  // Rich Dark-Timber Framing along the nave sides & iconic front Gable Trusses (Concept Sheet 03 #4!)
  for (let b = -2; b <= 2; b++) {
    const sidePost = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.576 * S, 0.24 * S, 0.028 * S)),
      mats.darkTimber
    );
    sidePost.position.set(0, 0.22 * S, b * 0.205 * S);
    barn.add(sidePost);
  }
  for (const gy of [0.11, 0.225, 0.338]) {
    const girt = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.58 * S, 0.024 * S, 0.854 * S)),
      mats.darkTimber
    );
    girt.position.y = gy * S;
    barn.add(girt);
  }

  // Front Gable (+Z) Vertical Studs, Collar Beam, King Post & Diagonal Timber Truss Struts!
  const fgZ = 0.422 * S;
  for (const fx of [-0.145, 0.145]) {
    const stud = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.026 * S, 0.24 * S, 0.022 * S)),
      mats.darkTimber
    );
    stud.position.set(fx * S, 0.22 * S, fgZ);
    barn.add(stud);
  }
  // Upper gable collar beam & central king post
  const gableCollar = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.32 * S, 0.024 * S, 0.024 * S)),
    mats.darkTimber
  );
  gableCollar.position.set(0, 0.49 * S, fgZ);
  barn.add(gableCollar);

  const kingPost = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.026 * S, 0.33 * S, 0.024 * S)),
    mats.darkTimber
  );
  kingPost.position.set(0, 0.505 * S, fgZ);
  barn.add(kingPost);

  // Diagonal V-struts bracing the front gable truss
  for (const side of [-1, 1] as const) {
    const strut = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.022 * S, 0.2 * S, 0.022 * S)),
      mats.darkTimber
    );
    strut.position.set(side * 0.125 * S, 0.415 * S, fgZ);
    strut.rotation.z = side * 0.52;
    barn.add(strut);
  }

  // Double Arched Open Timber Barn Doors + Stacked Golden Grain Hoard inside the front gable entrance!
  const doorFrame = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.24 * S, 0.2 * S, 0.04 * S)),
    mats.darkTimber
  );
  doorFrame.position.set(0, 0.115 * S, 0.42 * S);
  barn.add(doorFrame);

  const grainHoard = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.175 * S, 0.155 * S, 0.036 * S)),
    mats.wheatGold
  );
  grainHoard.position.set(0, 0.095 * S, 0.432 * S);
  barn.add(grainHoard);

  // Warm glowing hayloft window centered in the timber gable truss
  addArchedWindow(
    barn,
    tracker,
    0,
    0.42 * S,
    fgZ + 0.012 * S,
    0,
    0.072 * S,
    0.082 * S,
    mats.darkTimber,
    mats.warmLantern
  );

  // Sweeping Steep Wood-Shingled Pitched Barn Roof + Timber Ridge Pole (100% indexed!)
  const mainRoof = shadowMesh(
    createIndexedGablePrismGeo(0.675 * S, 0.395 * S, 0.94 * S, tracker),
    mats.woodShingle
  );
  mainRoof.position.y = 0.326 * S;
  barn.add(mainRoof);

  const ridgeBeam = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.032 * S, 0.028 * S, 0.955 * S)),
    mats.darkTimber
  );
  ridgeBeam.position.y = 0.722 * S;
  barn.add(ridgeBeam);

  // Pitched Gabled Roof Dormer projecting cleanly from the courtyard-facing (-X) roof slope!
  const dormer = new THREE.Group();
  dormer.position.set(-0.22 * S, 0.515 * S, -0.02 * S);
  dormer.rotation.y = -Math.PI / 2;
  barn.add(dormer);

  const dormerBox = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.16 * S, 0.115 * S, 0.14 * S)),
    mats.creamLimestone
  );
  dormer.add(dormerBox);

  const dormerRoof = shadowMesh(
    createIndexedGablePrismGeo(0.195 * S, 0.088 * S, 0.175 * S, tracker),
    mats.woodShingle
  );
  dormerRoof.position.y = 0.055 * S;
  dormer.add(dormerRoof);

  addArchedWindow(
    dormer,
    tracker,
    0,
    0.005 * S,
    0.072 * S,
    0,
    0.068 * S,
    0.074 * S,
    mats.darkTimber,
    mats.warmLantern
  );

  // Open Timber Side-Aisle Lean-To Porch sheltering oak grain barrels along the courtyard side (-X)
  const leanToRoof = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.24 * S, 0.024 * S, 0.78 * S)),
    mats.woodShingle
  );
  leanToRoof.position.set(-0.385 * S, 0.265 * S, -0.02 * S);
  leanToRoof.rotation.z = 0.36;
  barn.add(leanToRoof);

  const porchPostGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.013 * S, 0.015 * S, 0.24 * S, 6));
  for (const pz of [-0.36, -0.12, 0.12, 0.36]) {
    const pPost = shadowMesh(porchPostGeo, mats.darkTimber);
    pPost.position.set(-0.475 * S, 0.105 * S, pz * S);
    barn.add(pPost);
  }
  const barrelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.026 * S, 0.028 * S, 0.068 * S, 9));
  for (const bz of [-0.26, -0.18, 0.06, 0.14]) {
    const brl = shadowMesh(barrelGeo, mats.darkTimber, false, true);
    brl.position.set(-0.35 * S, 0.036 * S, bz * S);
    barn.add(brl);
  }

  // Smoking stone chimney rising cleanly from the barn roof slope
  addChimneyWithSmoke(barn, tracker, 0.14 * S, 0.52 * S, -0.28 * S, 0.24 * S, S, mats.northernGranite);

  // --- Stone Courtyard Well with Windlass Bucket & Pitched Shingled Bucket Roof (Concept Sheet 03 #4!) ---
  const wellPos = { x: -0.32 * S, z: 0.06 * S };
  const well = new THREE.Group();
  well.position.set(wellPos.x, yAt(wellPos.x, wellPos.z) + 0.014 * S, wellPos.z);
  well.rotation.y = 0.35;
  group.add(well);
  well.add(createContactShadow(0.18 * S, 0.45, tracker));

  const wellRing = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.118 * S, 0.132 * S, 0.122 * S, 14)),
    mats.northernGranite
  );
  wellRing.position.y = 0.058 * S;
  well.add(wellRing);

  const wellRim = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.118 * S, 0.014 * S, 6, 14)),
    mats.creamLimestone
  );
  wellRim.rotation.x = Math.PI / 2;
  wellRim.position.y = 0.118 * S;
  well.add(wellRim);

  const wellWaterMat = tracker.trackMat(
    createFlowingWaterMaterial('pool', {
      deep: 0x3b748f,
      shallow: 0x5b9bb2,
      foam: 0xebe6d6,
      opacity: 0.94,
    })
  );
  wellWaterMat.uniforms.uDeepColor.value.setRGB(0.24, 0.43, 0.51);
  wellWaterMat.uniforms.uShallowColor.value.setRGB(0.35, 0.56, 0.64);
  const wellWater = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.095 * S, 12)),
    wellWaterMat
  );
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = 0.104 * S;
  wellWater.userData.animated = true;
  well.add(wellWater);

  // Twin oak uprights + windlass bar + hanging timber bucket
  for (const side of [-1, 1] as const) {
    const wellPost = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.014 * S, 0.215 * S, 6)),
      mats.darkTimber
    );
    wellPost.position.set(side * 0.104 * S, 0.16 * S, 0);
    well.add(wellPost);
  }
  const windlass = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.01 * S, 0.225 * S, 6)),
    mats.oakTimber,
    false,
    true
  );
  windlass.rotation.z = Math.PI / 2;
  windlass.position.y = 0.21 * S;
  well.add(windlass);

  const bucket = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.026 * S, 0.02 * S, 0.042 * S, 8)),
    mats.oakTimber,
    false,
    true
  );
  bucket.position.set(0.015 * S, 0.155 * S, 0);
  well.add(bucket);

  // Pitched gabled wood-shingled A-frame bucket roof (100% indexed!)
  const wellRoof = shadowMesh(
    createIndexedGablePrismGeo(0.25 * S, 0.125 * S, 0.26 * S, tracker),
    mats.woodShingle
  );
  wellRoof.rotation.y = Math.PI / 2;
  wellRoof.position.y = 0.248 * S;
  well.add(wellRoof);

  // --- Stacked Golden Hay Bales on the NW Grassy Yard Flank (grouped solidly so 0 floating parts!) ---
  const hayStackPos = { x: -0.75 * S, z: -0.34 * S };
  const hayStack = new THREE.Group();
  hayStack.position.set(hayStackPos.x, yAt(hayStackPos.x, hayStackPos.z), hayStackPos.z);
  group.add(hayStack);
  hayStack.add(createContactShadow(0.26 * S, 0.42, tracker));

  const hayBaleGeo = tracker.trackGeo(new THREE.BoxGeometry(0.195 * S, 0.105 * S, 0.115 * S));
  const twineBandGeo = tracker.trackGeo(new THREE.BoxGeometry(0.012 * S, 0.11 * S, 0.12 * S));
  const addBoundHayBale = (lx: number, lyOff: number, lz: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(lx * S, lyOff * S, lz * S);
    g.rotation.y = ry;
    g.add(shadowMesh(hayBaleGeo, mats.thatchStraw));
    for (const tx of [-0.048, 0.048]) {
      const tw = shadowMesh(twineBandGeo, mats.darkTimber, false, true);
      tw.position.x = tx * S;
      g.add(tw);
    }
    hayStack.add(g);
  };
  addBoundHayBale(-0.09, 0.046, 0.0, 0.36);
  addBoundHayBale(0.07, 0.046, -0.09, 0.32);
  addBoundHayBale(0.02, 0.046, 0.12, 0.42);
  addBoundHayBale(-0.03, 0.148, -0.02, 0.38);
  addBoundHayBale(0.07, 0.148, 0.05, 0.28);

  // Stacked burlap sacks & grain crates near the hay bales and beside the barn entrance
  addCratesAndBarrels(group, tracker, -0.82 * S, yAt(-0.82 * S, 0.04 * S), 0.04 * S, 0.45, S);
  addCratesAndBarrels(group, tracker, 0.58 * S, yAt(0.58 * S, -0.1 * S), -0.1 * S, -0.4, S);

  // --- Loaded 4-Wheeled Wooden Harvest Wagon at SE Yard Edge (Concept Sheet 03 #4!) ---
  const wagonPos = { x: 0.42 * S, z: 0.44 * S };
  const wagon = new THREE.Group();
  wagon.position.set(wagonPos.x, yAt(wagonPos.x, wagonPos.z) + 0.008 * S, wagonPos.z);
  wagon.rotation.y = -0.52;
  group.add(wagon);
  wagon.add(createContactShadow(0.26 * S, 0.44, tracker));

  // Four spoked timber wheels touching ground cleanly
  const wWheelR = 0.062 * S;
  const wWheelGeo = tracker.trackGeo(new THREE.TorusGeometry(wWheelR, 0.013 * S, 6, 12));
  const wSpokeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.009 * S, wWheelR * 1.9, 0.009 * S));
  for (const wx of [-0.125, 0.125]) {
    for (const wz of [-0.105, 0.105]) {
      const wg = new THREE.Group();
      wg.position.set(wx * S, wWheelR, wz * S);
      wg.add(shadowMesh(wWheelGeo, mats.darkTimber));
      for (let s = 0; s < 2; s++) {
        const sp = shadowMesh(wSpokeGeo, mats.oakTimber, false, true);
        sp.rotation.z = (s * Math.PI) / 2;
        wg.add(sp);
      }
      wagon.add(wg);
    }
  }

  // Timber wagon floor, slatted side rails & forward resting draft shafts
  const wagonFloor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.36 * S, 0.026 * S, 0.195 * S)),
    mats.oakTimber
  );
  wagonFloor.position.y = 0.072 * S;
  wagon.add(wagonFloor);

  for (const side of [-1, 1] as const) {
    const rail = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.38 * S, 0.072 * S, 0.016 * S)),
      mats.oakTimber
    );
    rail.position.set(0, 0.122 * S, side * 0.095 * S);
    rail.rotation.x = side * -0.14;
    wagon.add(rail);

    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.18 * S, 0.014 * S, 0.016 * S)),
      mats.darkTimber,
      false,
      true
    );
    shaft.position.set(0.255 * S, 0.052 * S, side * 0.056 * S);
    shaft.rotation.z = -0.16;
    wagon.add(shaft);
  }

  // Heaped golden hay mound + plump burlap grain sacks loaded inside the harvest wagon!
  const hayLoad = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.088 * S, 0.098 * S, 0.31 * S, 10)),
    mats.thatchStraw
  );
  hayLoad.rotation.z = Math.PI / 2;
  hayLoad.scale.set(0.86, 1, 1.08);
  hayLoad.position.set(-0.01 * S, 0.178 * S, 0);
  wagon.add(hayLoad);

  const sackGeo = tracker.trackGeo(new THREE.SphereGeometry(0.05 * S, 8, 6));
  for (const [sx, sy, sz] of [
    [0.09, 0.17, -0.025],
    [0.07, 0.172, 0.032],
  ] as const) {
    const sack = shadowMesh(sackGeo, mats.burlapSack, false, true);
    sack.scale.set(1.15, 0.78, 0.92);
    sack.position.set(sx * S, sy * S, sz * S);
    wagon.add(sack);
  }

  // --- Fenced Sweeping Golden Grain Beds with Soft Directional Furrow Ridges ---
  // 1. Broad East/SE sunlit golden wheat field beside the barn & wagon
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (1.06 + u * 0.29 + v * 0.06) * S,
      (0.26 + v * 0.42 - u * 0.12) * S,
    ],
    yAt,
    { segU: 7, segV: 10, furrows: 6, canopyH: 0.092, variant: 'wheat', seed: 'bw_east', tuftCount: 8, S }
  );

  // 2. Sweeping SW/South-West golden barley bed framing the left yard edge (clears south plaque!)
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (-0.82 + u * 0.42 + v * 0.06) * S,
      (0.66 + v * 0.3 - u * 0.14) * S,
    ],
    yAt,
    { segU: 8, segV: 9, furrows: 6, canopyH: 0.09, variant: 'barley', seed: 'bw_sw', tuftCount: 8, S }
  );

  // 3. Compact NW rear golden wheat plot tucked neatly behind the hay stack
  addFurrowedWheatBed(
    group,
    tracker,
    (u, v) => [
      (-0.74 + u * 0.3) * S,
      (-0.96 + v * 0.22) * S,
    ],
    yAt,
    { segU: 6, segV: 7, furrows: 4, canopyH: 0.082, variant: 'wheat', seed: 'bw_nw', tuftCount: 5, S }
  );

  // Rustic wooden rail fences & low dry-stone farmyard wall bordering the grain beds & yard
  addWoodenRailFence(group, tracker, -0.78 * S, yAt(-0.78 * S, 0.32 * S), 0.32 * S, 0.54 * S, -0.32, S);
  addWoodenRailFence(group, tracker, 0.72 * S, yAt(0.72 * S, 0.12 * S), 0.12 * S, 0.46 * S, Math.PI / 2 - 0.32, S);
  addDryStoneWall(
    group,
    tracker,
    [
      [-0.44 * S, 0.9 * S],
      [-0.22 * S, 0.96 * S],
    ],
    0.072 * S,
    0.045 * S,
    yAt,
    S,
    mats.northernGranite
  );

  for (const [sx, sz, sc] of [
    [-0.96, 0.18, 0.94],
    [0.82, 0.76, 0.96],
    [0.96, 0.68, 0.88],
  ] as const) {
    addWheatSheaf(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, sc * S);
  }
  for (const [wx, wz] of [
    [-0.52, 0.28],
    [0.18, 0.56],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }

  // Storybook framing oak & warm autumn-gold broadleaf trees behind the barn and hay bales
  for (const [tx, tz, sc, mat] of [
    [-1.02, -0.72, 0.94, mats.autumnGold],
    [-0.22, -1.16, 0.96, mats.hedgeBoxwood],
    [1.1, -0.54, 0.92, mats.meadowEmerald],
    [-1.18, 0.16, 0.84, mats.autumnGold],
  ] as const) {
    addBroadleafTree(group, tracker, tx * S, yAt(tx * S, tz * S), tz * S, sc * S, mat);
  }
  addOrganicShrub(group, tracker, -0.46 * S, yAt(-0.46 * S, -0.76 * S), -0.76 * S, 0.82 * S, mats.meadowEmerald);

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
