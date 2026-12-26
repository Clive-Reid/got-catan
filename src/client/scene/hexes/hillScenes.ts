/**
 * 3 Collector-Grade Sculpted Game of Thrones Hills Dioramas (`brick`), aligned to Concept Sheet 04:
 * 1. `dorne_princes_pass` — Dramatic stepped warm terracotta & golden-ochre stratified canyon mesas,
 *    winding terrain-conforming cobbled switchback pass road with carved milestone cairns & pointed
 *    sandstone arch, sun-bleached domed Dornish Martell watchtower with arched amber doorway &
 *    fluttering spear banner, crimson merchant awning, and lush emerald date-palm oasis framed by
 *    reeds & sandstone boulders.
 * 2. `lannisport_kilns` — Sculpted terraced red-clay quarry benches with cleated wooden ramp &
 *    timber pulley derrick crane, twin warm terracotta beehive brick kilns with glowing arched hearth
 *    mouths & curling watercolor smoke wisps, slatted wooden brick-drying racks, neat pallets of
 *    freshly fired crimson bricks, and terracotta-tile courtyard details.
 * 3. `harrenhal_godseye` — Sculpted weathered smoky-slate Gothic ruined towers (`#565C69` with warm
 *    sunlit masonry facets) & jagged broken pointed-arch curtain walls atop natural rust-clay bluffs,
 *    grounded weathered wooden jetty & moored skiff in the misty atmospheric watercolor Gods Eye cove
 *    lined with shoreline reeds & mossy boulders, gnarled scorched trees & windswept dark coastal pines.
 */

import * as THREE from 'three';
import { CoreHillsSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addCratesAndBarrels,
  addDryStoneWall,
  addOrganicShrub,
  addPineTree,
  addSculptedArchGate,
  addSculptedBoat,
  addShorelineReedsAndFoam,
  addWoodenRailFence,
  applyPainterlyStyle,
  applyPainterlyVertexGradient,
  createContactShadow,
  createFlowingWaterMaterial,
  createSculptedCrag,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  markAnimated,
  shadowMesh,
} from './materials';

// ============================================================================
// Shared Sculptural Helpers (Zero CapsuleGeometry, Zero transmission, Lean Geo)
// ============================================================================

/**
 * Converts any non-indexed `BufferGeometry` (e.g. `ExtrudeGeometry`) into a compact indexed
 * geometry by welding vertices that share identical position & normal (rounded to 1e-4), so
 * `mergeStaticMeshesInHex` preserves `allIndexed = true` across the entire material bucket (~3x leaner RAM!).
 */
function ensureIndexedGeometry<T extends THREE.BufferGeometry>(geo: T): T {
  if (geo.index) return geo;
  const pos = geo.attributes.position;
  if (!pos) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const col = geo.attributes.color;

  const vertMap = new Map<string, number>();
  const newPos: number[] = [];
  const newNorm: number[] = [];
  const newUv: number[] = [];
  const newCol: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const key = `${Math.round(px * 2000)},${Math.round(py * 2000)},${Math.round(pz * 2000)}|${Math.round(nx * 200)},${Math.round(ny * 200)},${Math.round(nz * 200)}`;
    let idx = vertMap.get(key);
    if (idx === undefined) {
      idx = newPos.length / 3;
      vertMap.set(key, idx);
      newPos.push(px, py, pz);
      newNorm.push(nx, ny, nz);
      if (uv) newUv.push(uv.getX(i), uv.getY(i));
      if (col) newCol.push(col.getX(i), col.getY(i), col.getZ(i));
    }
    indices.push(idx);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(newNorm, 3));
  if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(newCol, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a guaranteed-CCW `THREE.Shape` in `(x, -z)` space from world `(x, z)` polygon points
 * so `ExtrudeGeometry` / `ShapeGeometry` rotated by `rotateX(-Math.PI / 2)` lands at exact world `(x, z)`
 * with guaranteed upward `+Y` normals.
 */
function createWorldXZShape(
  worldPts: ReadonlyArray<readonly [number, number]>,
  smoothCurves = false
): THREE.Shape {
  const pts2d = worldPts.map(([x, z]) => [x, -z] as [number, number]);
  let signedArea = 0;
  for (let i = 0; i < pts2d.length; i++) {
    const [x0, y0] = pts2d[i];
    const [x1, y1] = pts2d[(i + 1) % pts2d.length];
    signedArea += x0 * y1 - x1 * y0;
  }
  if (signedArea < 0) {
    pts2d.reverse();
  }

  const shape = new THREE.Shape();
  if (!smoothCurves || pts2d.length < 3) {
    pts2d.forEach(([x, y], idx) => {
      if (idx === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    return shape;
  }

  // Smooth closed quadratic spline passing through midpoints of edges
  const n = pts2d.length;
  const startMx = (pts2d[n - 1][0] + pts2d[0][0]) * 0.5;
  const startMy = (pts2d[n - 1][1] + pts2d[0][1]) * 0.5;
  shape.moveTo(startMx, startMy);
  for (let i = 0; i < n; i++) {
    const [cx, cy] = pts2d[i];
    const [nx, ny] = pts2d[(i + 1) % n];
    shape.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds an organically weathered, beveled stratified rock/clay terrace slab in exact world `(x, z)`.
 * Optional `featherColors` paints a Concept-Sheet-08 bottom-skirt-to-crest vertex gradient so core
 * clay/sandstone earth cushions melt seamlessly into the unified olive-ochre continental meadow!
 */
function addStratifiedSlab(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  worldPts: ReadonlyArray<readonly [number, number]>,
  baseY: number,
  height: number,
  bevel: number,
  displaceAmp: number,
  seed: string,
  mat: THREE.Material,
  featherColors?: { topHex: number; midHex: number; botHex: number }
): THREE.Mesh {
  const shape = createWorldXZShape(worldPts, false);
  const rawGeo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.012, height - bevel * 2),
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 3,
  });
  rawGeo.rotateX(-Math.PI / 2);
  rawGeo.translate(0, bevel, 0);
  const sculpted = tracker.trackGeo(
    ensureIndexedGeometry(
      displaceGeometry(rawGeo, displaceAmp, 3.8, seed, {
        pinBottom: true,
        yScale: 0.24,
        faceted: false,
      })
    )
  );
  if (featherColors) {
    applyPainterlyVertexGradient(sculpted, {
      topHex: featherColors.topHex,
      midHex: featherColors.midHex,
      botHex: featherColors.botHex,
      yMin: 0,
      yMax: height,
      seed: seed.length * 3.7,
    });
  }
  const mesh = shadowMesh(sculpted, mat, true, true);
  mesh.position.y = baseY;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a terrain-conforming crowned sandy/clay road ribbon with tucked outer embankments
 * so switchback canyon roads hug sloped terrain seamlessly with zero floating edges or z-fighting.
 */
function addTerrainConformingRoad(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  controlPts: ReadonlyArray<readonly [number, number]>,
  halfWidth: number,
  yAt: (x: number, z: number) => number,
  S: number,
  mat: THREE.Material,
  segments = 28
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    controlPts.map(([x, z]) => new THREE.Vector3(x, 0, z))
  );
  const skirtW = halfWidth * 1.32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const tLen = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / tLen;
    const tz = tan.z / tLen;
    // Right vector in XZ such that (L -> R) x T = +Y
    const rx = -tz;
    const rz = tx;

    const offsets = [
      { d: -skirtW, dy: -0.016 * S, u: 0.0 },
      { d: -halfWidth, dy: 0.013 * S, u: 0.2 },
      { d: halfWidth, dy: 0.013 * S, u: 0.8 },
      { d: skirtW, dy: -0.016 * S, u: 1.0 },
    ];
    for (const o of offsets) {
      const px = pt.x + rx * o.d;
      const pz = pt.z + rz * o.d;
      const py = yAt(px, pz) + o.dy;
      positions.push(px, py, pz);
      uvs.push(o.u, t * 4.5);
    }

    if (i < segments) {
      const row0 = i * 4;
      const row1 = (i + 1) * 4;
      for (let c = 0; c < 3; c++) {
        indices.push(row0 + c, row0 + c + 1, row1 + c);
        indices.push(row0 + c + 1, row1 + c + 1, row1 + c);
      }
    }
  }

  const geo = tracker.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = shadowMesh(geo, mat, false, true);
  parent.add(mesh);
  return mesh;
}

/**
 * Lean, crisp stacked crimson brick pallet seated on a grounded timber skid (low vertex budget,
 * high readability at board-overview & closeup distances).
 */
function addBrickPallet(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number,
  brickGeo?: THREE.BufferGeometry
): void {
  const mats = getSharedHexMaterials();
  const pallet = new THREE.Group();
  pallet.position.set(x, y, z);
  pallet.rotation.y = rotY;
  pallet.add(createContactShadow(0.14 * S, 0.4, tracker));

  // Grounded oak skid extending slightly downward to seat flush on subtle slopes
  const skid = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.19 * S, 0.032 * S, 0.14 * S)),
    mats.oakTimber
  );
  skid.position.y = 0.002 * S;
  pallet.add(skid);

  const bGeo =
    brickGeo ??
    tracker.trackGeo(new THREE.BoxGeometry(0.056 * S, 0.028 * S, 0.044 * S));

  // 3 alternating cross-stacked courses (15 chunky stylized crimson bricks — 44% leaner than 27!)
  const layouts: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
    [
      [-0.06, -0.038, 0],
      [0, -0.038, 0],
      [0.06, -0.038, 0],
      [-0.06, 0.038, 0],
      [0, 0.038, 0],
      [0.06, 0.038, 0],
    ],
    [
      [-0.052, -0.026, Math.PI / 2],
      [0, -0.026, Math.PI / 2],
      [0.052, -0.026, Math.PI / 2],
      [-0.052, 0.03, Math.PI / 2],
      [0, 0.03, Math.PI / 2],
      [0.052, 0.03, Math.PI / 2],
    ],
    [
      [-0.04, -0.024, 0],
      [0.025, -0.024, 0],
      [-0.01, 0.028, 0.08],
    ],
  ];

  layouts.forEach((course, layer) => {
    const cy = (0.032 + layer * 0.029) * S;
    course.forEach(([bx, bz, ry], idx) => {
      const mat = (layer + idx) % 3 === 0 ? mats.redSandstone : mats.terracottaBrick;
      const brick = shadowMesh(bGeo, mat);
      brick.position.set(bx * S, cy, bz * S);
      brick.rotation.y = ry;
      pallet.add(brick);
    });
  });

  parent.add(pallet);
}

/**
 * Creates a gracefully arched date-palm frond geometry (curved 3-segment leaf blade, super lean).
 */
function createArchedPalmFrondGeometry(tracker: DisposableTracker): THREE.BufferGeometry {
  // 3 longitudinal segments drooping gracefully outward along +X
  const verts = new Float32Array([
    // root at crown
    0.0, 0.0, 0.0,
    // mid-inner left/right (rises slightly)
    0.085, 0.038, -0.034,
    0.085, 0.038, 0.034,
    // mid-outer left/right (arches gently down)
    0.185, 0.015, -0.042,
    0.185, 0.015, 0.042,
    // drooping pointed tip
    0.275, -0.058, 0.0,
  ]);
  const uvs = new Float32Array([
    0.5, 0.0,
    0.0, 0.35,
    1.0, 0.35,
    0.0, 0.72,
    1.0, 0.72,
    0.5, 1.0,
  ]);
  const idx = [
    0, 2, 1,
    1, 2, 4,
    1, 4, 3,
    3, 4, 5,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return tracker.trackGeo(geo);
}

/**
 * Lush curving emerald date palm with segmented tapering trunk, hanging golden date clusters,
 * and two-tier gracefully arching frond umbrella crown (matching Concept Sheet 04 #1!).
 */
function addOasisPalm(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  leanAngle: number,
  rotY: number,
  scale: number,
  sharedFrondGeo?: THREE.BufferGeometry
): void {
  const mats = getSharedHexMaterials();
  const palm = new THREE.Group();
  palm.position.set(x, y, z);
  palm.rotation.y = rotY;
  palm.scale.setScalar(scale);
  palm.add(createContactShadow(0.15, 0.36, tracker));

  // Subtle grounded root flare + 4 curved segmented palm trunk rings
  let curX = 0;
  let curY = -0.025;
  for (let seg = 0; seg < 4; seg++) {
    const h = 0.115;
    const tilt = (seg + 0.4) * 0.075 * leanAngle;
    const rTop = 0.024 - seg * 0.0025;
    const rBot = 0.03 - seg * 0.0028;
    const trunkSeg = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, 7)),
      seg % 2 === 0 ? mats.oakTimber : mats.darkTimber
    );
    trunkSeg.position.set(curX + Math.sin(tilt) * h * 0.45, curY + h * 0.5, 0);
    trunkSeg.rotation.z = -tilt;
    palm.add(trunkSeg);
    curX += Math.sin(tilt) * h * 0.88;
    curY += Math.cos(tilt) * h * 0.92;
  }

  // Hanging golden date clusters tucked beneath the crown
  const dateGeo = tracker.trackGeo(new THREE.SphereGeometry(0.019, 6, 5));
  for (let d = 0; d < 3; d++) {
    const da = d * 2.1 + 0.5;
    const dateCluster = shadowMesh(dateGeo, mats.barleyAmber, false, true);
    dateCluster.scale.set(0.85, 1.35, 0.85);
    dateCluster.position.set(
      curX + Math.cos(da) * 0.028,
      curY - 0.026,
      Math.sin(da) * 0.028
    );
    palm.add(dateCluster);
  }

  // Lush two-tier arching emerald frond crown (7 sweeping outer fronds + 5 rising inner sunlit fronds)
  const frondGeo = sharedFrondGeo ?? createArchedPalmFrondGeometry(tracker);
  for (let f = 0; f < 7; f++) {
    const a = (f / 7) * Math.PI * 2;
    const frond = shadowMesh(frondGeo, mats.palmFrond);
    frond.position.set(curX, curY + 0.005, 0);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = a;
    frond.rotation.z = -0.14;
    frond.scale.set(1.06, 1.0, 1.05);
    palm.add(frond);
  }
  const innerFrondGeo = tracker.trackGeo(frondGeo.clone());
  applyPainterlyVertexGradient(innerFrondGeo, {
    topHex: 0xfff8dc,
    midHex: 0xe2f0be,
    botHex: 0x557e4a,
    seed: x * 11 + z * 19,
  });
  for (let f = 0; f < 5; f++) {
    const a = (f / 5) * Math.PI * 2 + 0.35;
    const frond = shadowMesh(innerFrondGeo, mats.meadowEmerald);
    frond.position.set(curX, curY + 0.018, 0);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = a;
    frond.rotation.z = 0.24;
    frond.scale.set(0.76, 0.9, 0.85);
    palm.add(frond);
  }

  parent.add(palm);
}

/**
 * Adds a carved stacked sandstone milestone cairn embedded solidly into canyon terrain.
 */
function addMilestoneCairn(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  S: number
): void {
  const mats = getSharedHexMaterials();
  const cairn = new THREE.Group();
  cairn.position.set(x, y, z);
  cairn.add(createContactShadow(0.068 * S, 0.38, tracker));

  const tiers = [
    { rT: 0.044, rB: 0.054, h: 0.042, y: 0.006, mat: mats.redSandstone },
    { rT: 0.034, rB: 0.041, h: 0.032, y: 0.041, mat: mats.dornishAdobe },
    { rT: 0.022, rB: 0.03, h: 0.028, y: 0.068, mat: mats.ochreClay },
  ];
  for (const t of tiers) {
    const stone = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(t.rT * S, t.rB * S, t.h * S, 7)),
      t.mat
    );
    stone.position.y = t.y * S;
    cairn.add(stone);
  }
  const capstone = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.024 * S, 0.036 * S, 6)),
    mats.creamLimestone
  );
  capstone.position.y = 0.098 * S;
  cairn.add(capstone);
  parent.add(cairn);
}

/**
 * Adds a gnarled wind-twisted scorched dead tree (trunk + forked limbs, grouped & embedded).
 */
function addGnarledDeadTree(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  rotY: number,
  mat: THREE.Material
): void {
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.rotation.y = rotY;
  tree.scale.setScalar(scale);
  tree.add(createContactShadow(0.1, 0.34, tracker));

  const trunk = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.017, 0.04, 0.3, 6)),
    mat
  );
  trunk.position.set(0, 0.125, 0);
  trunk.rotation.z = 0.12;
  tree.add(trunk);

  const branches = [
    { px: 0.042, py: 0.23, pz: 0.012, rz: -0.68, rx: 0.18, len: 0.17, r: 0.014 },
    { px: -0.038, py: 0.21, pz: -0.02, rz: 0.72, rx: -0.22, len: 0.15, r: 0.012 },
    { px: 0.01, py: 0.27, pz: -0.036, rz: -0.25, rx: -0.66, len: 0.13, r: 0.01 },
  ];
  for (const b of branches) {
    const limb = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(b.r * 0.42, b.r, b.len, 5)),
      mat
    );
    limb.position.set(b.px, b.py, b.pz);
    limb.rotation.set(b.rx, 0, b.rz);
    tree.add(limb);
  }
  parent.add(tree);
}

// ============================================================================
// 1. Prince's Pass of the Red Mountains, Dorne (`dorne_princes_pass`)
// ============================================================================

function buildDornePrincesPass(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_dorne_princes_pass';

  // Concept-Sheet-08 meadow-feathered mesa rock material (base skirts melt seamlessly into #C2B57E steppe meadow!)
  const dorneMesaFeatheredMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.024,
        roughness: 0.85,
        metalness: 0.02,
        envMapIntensity: 0.28,
        vertexColors: true,
      }),
      'stone'
    )
  );
  const goldenOchreMesaMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xd69f68,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.024,
        roughness: 0.84,
        metalness: 0.02,
        envMapIntensity: 0.28,
      }),
      'stone'
    )
  );
  // Smooth Outlanders packed-earth canyon road (#C4A474) matching worldConnections.ts country roads!
  const sandyPassRoadMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xc4a474,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.015,
        roughness: 0.89,
        metalness: 0.02,
        envMapIntensity: 0.25,
      }),
      'stone'
    )
  );
  const oasisBankMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xc0b07a,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.016,
        roughness: 0.88,
        metalness: 0.02,
      }),
      'stone'
    )
  );

  // --- 1. Dramatic Stepped Terracotta & Golden-Ochre Stratified Canyon Mesas (Tightly Feathered <= 0.95*S!) ---
  // NW / North commanding terraced sandstone cliff massif supporting the Martell Watchtower
  const nwBaseY = Math.min(
    yAt(-0.52 * S, -0.5 * S),
    yAt(-0.88 * S, -0.24 * S),
    yAt(-0.18 * S, -0.82 * S)
  ) - 0.03 * S;

  addStratifiedSlab(
    group,
    tracker,
    [
      [-0.86 * S, -0.14 * S],
      [-0.76 * S, -0.44 * S],
      [-0.5 * S, -0.72 * S],
      [-0.12 * S, -0.78 * S],
      [-0.02 * S, -0.44 * S],
      [-0.2 * S, -0.14 * S],
      [-0.52 * S, 0.04 * S],
      [-0.82 * S, 0.06 * S],
    ],
    nwBaseY,
    0.2 * S,
    0.022 * S,
    0.022 * S,
    'dorne_nw_strata_1',
    dorneMesaFeatheredMat,
    { topHex: 0xc97b54, midHex: 0xc69668, botHex: 0xc2b57e }
  );
  addStratifiedSlab(
    group,
    tracker,
    [
      [-0.86 * S, -0.22 * S],
      [-0.76 * S, -0.54 * S],
      [-0.48 * S, -0.76 * S],
      [-0.14 * S, -0.72 * S],
      [-0.12 * S, -0.38 * S],
      [-0.38 * S, -0.14 * S],
      [-0.74 * S, -0.08 * S],
    ],
    nwBaseY + 0.175 * S,
    0.165 * S,
    0.02 * S,
    0.024 * S,
    'dorne_nw_strata_2',
    goldenOchreMesaMat
  );
  addStratifiedSlab(
    group,
    tracker,
    [
      [-0.78 * S, -0.3 * S],
      [-0.68 * S, -0.62 * S],
      [-0.42 * S, -0.74 * S],
      [-0.2 * S, -0.58 * S],
      [-0.22 * S, -0.32 * S],
      [-0.46 * S, -0.2 * S],
    ],
    nwBaseY + 0.315 * S,
    0.14 * S,
    0.018 * S,
    0.018 * S,
    'dorne_nw_strata_3',
    mats.terracottaBrick
  );

  // Compact canyon cliff buttress spires hugging the core escarpment (<= 0.94*S!)
  for (const [cx, cz, rT, rB, h, seed, topH] of [
    [-0.86, -0.36, 0.12, 0.22, 0.42, 'dorne_butt_nw1', 0xc8744e],
    [-0.82, 0.04, 0.11, 0.2, 0.28, 'dorne_butt_w1', 0xd29760],
    [-0.24, -0.86, 0.12, 0.22, 0.34, 'dorne_butt_n1', 0xd29760],
  ] as const) {
    const cy = yAt(cx * S, cz * S) - 0.03 * S;
    const crag = createSculptedCrag(rT * S, rB * S, h * S, 9, 3, 0.03 * S, seed, dorneMesaFeatheredMat, tracker);
    applyPainterlyVertexGradient(crag.geometry, {
      topHex: topH,
      midHex: 0xc99a6a,
      botHex: 0xc2b57e,
      seed: cx * 19 + cz * 31,
    });
    crag.position.set(cx * S, cy + h * 0.48 * S, cz * S);
    group.add(crag);
  }

  // NE / East Red Mountains Canyon Wall (tightened inside r <= 0.95*S, clearing North pass entry [0.28,-0.96]!)
  const neBaseY = Math.min(
    yAt(0.68 * S, -0.32 * S),
    yAt(0.86 * S, -0.18 * S),
    yAt(0.52 * S, -0.62 * S)
  ) - 0.03 * S;
  addStratifiedSlab(
    group,
    tracker,
    [
      [0.44 * S, -0.7 * S],
      [0.7 * S, -0.54 * S],
      [0.86 * S, -0.2 * S],
      [0.84 * S, 0.08 * S],
      [0.58 * S, 0.08 * S],
      [0.42 * S, -0.18 * S],
      [0.36 * S, -0.46 * S],
    ],
    neBaseY,
    0.19 * S,
    0.02 * S,
    0.022 * S,
    'dorne_ne_strata_1',
    dorneMesaFeatheredMat,
    { topHex: 0xc97b54, midHex: 0xc69668, botHex: 0xc2b57e }
  );
  addStratifiedSlab(
    group,
    tracker,
    [
      [0.52 * S, -0.62 * S],
      [0.78 * S, -0.5 * S],
      [0.86 * S, -0.2 * S],
      [0.7 * S, -0.02 * S],
      [0.48 * S, -0.22 * S],
    ],
    neBaseY + 0.165 * S,
    0.17 * S,
    0.018 * S,
    0.024 * S,
    'dorne_ne_strata_2',
    goldenOchreMesaMat
  );
  for (const [cx, cz, rT, rB, h, seed, topH] of [
    [0.72, -0.34, 0.12, 0.22, 0.54, 'dorne_ne_spire1', 0xc8704a],
    [0.84, -0.14, 0.1, 0.19, 0.4, 'dorne_ne_spire2', 0xc97b54],
    [0.56, -0.58, 0.1, 0.19, 0.34, 'dorne_ne_spire3', 0xd69e66],
  ] as const) {
    const cy = yAt(cx * S, cz * S) - 0.02 * S;
    const spire = createSculptedCrag(rT * S, rB * S, h * S, 9, 3, 0.032 * S, seed, dorneMesaFeatheredMat, tracker);
    applyPainterlyVertexGradient(spire.geometry, {
      topHex: topH,
      midHex: 0xc99a6a,
      botHex: 0xc2b57e,
      seed: cx * 23 + cz * 17,
    });
    spire.position.set(cx * S, cy + h * 0.48 * S, cz * S);
    group.add(spire);
  }

  // --- 2. Sun-Bleached Domed Dornish Martell Watchtower with Arched Amber Doorway & Spear Banner ---
  const towerPos = { x: -0.5 * S, z: -0.48 * S };
  const towerBaseY = nwBaseY + 0.445 * S;
  const tower = new THREE.Group();
  tower.position.set(towerPos.x, towerBaseY, towerPos.z);
  tower.rotation.y = 0.58; // faces SE down the switchback canyon pass!
  group.add(tower);
  tower.add(createContactShadow(0.32 * S, 0.52, tracker));

  // Embedded stepped sandstone base plinth
  const plinth = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.42 * S, 0.1 * S, 0.42 * S)),
    mats.creamLimestone
  );
  plinth.position.y = 0.01 * S;
  tower.add(plinth);

  // Main sun-bleached battered Dornish square watchtower shaft
  const shaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.22 * S, 0.26 * S, 0.44 * S, 4)),
    mats.dornishAdobe
  );
  shaft.rotation.y = Math.PI / 4;
  shaft.position.y = 0.26 * S;
  tower.add(shaft);

  // Terracotta geometric frieze collar & flared corbelled parapet deck
  const frieze = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.345 * S, 0.044 * S, 0.345 * S)),
    mats.terracottaBrick
  );
  frieze.position.y = 0.435 * S;
  tower.add(frieze);

  const parapetDeck = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.41 * S, 0.056 * S, 0.41 * S)),
    mats.creamLimestone
  );
  parapetDeck.position.y = 0.485 * S;
  tower.add(parapetDeck);

  // Crisp crenellated battlements around all 4 square parapet edges
  const merlonGeo = tracker.trackGeo(new THREE.BoxGeometry(0.056 * S, 0.058 * S, 0.042 * S));
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    for (const off of [-0.15, -0.05, 0.05, 0.15]) {
      const m = shadowMesh(merlonGeo, mats.dornishAdobe);
      m.position.set(
        sin * 0.185 * S + cos * off * S,
        0.54 * S,
        cos * 0.185 * S - sin * off * S
      );
      m.rotation.y = a;
      tower.add(m);
    }
  }

  // Arched glowing amber doorway facing down the switchback pass (+Z in tower local space)
  const doorArch = addSculptedArchGate(
    tower,
    tracker,
    0,
    0.05 * S,
    0.185 * S,
    0,
    0.165 * S,
    0.205 * S,
    0.05 * S,
    mats.redSandstone,
    true
  );
  ensureIndexedGeometry(doorArch.geometry);
  const amberDoorGlow = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.088 * S, 0.135 * S, 0.022 * S)),
    mats.warmLantern
  );
  amberDoorGlow.position.set(0, 0.125 * S, 0.174 * S);
  tower.add(amberDoorGlow);

  // Two tiny sun-bleached limestone steps outside the doorway
  for (let st = 0; st < 2; st++) {
    const step = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry((0.18 + st * 0.035) * S, 0.028 * S, 0.055 * S)),
      mats.creamLimestone
    );
    step.position.set(0, (0.045 - st * 0.025) * S, (0.22 + st * 0.042) * S);
    tower.add(step);
  }

  // Glowing arched lancet windows on the upper tower faces
  for (let w = 0; w < 4; w++) {
    const a = (w * Math.PI) / 2;
    addArchedWindow(
      tower,
      tracker,
      Math.sin(a) * 0.172 * S,
      0.32 * S,
      Math.cos(a) * 0.172 * S,
      a,
      0.048 * S,
      0.086 * S,
      mats.terracottaBrick,
      mats.warmLantern
    );
  }

  // Sun-bleached octagonal drum & gilded bulbous Dornish dome crowned with golden sun-spear spire
  const drum = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.128 * S, 0.14 * S, 0.095 * S, 8)),
    mats.creamLimestone
  );
  drum.position.y = 0.555 * S;
  tower.add(drum);

  const domePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.115 * S, 0.01 * S),
    new THREE.Vector2(0.155 * S, 0.068 * S),
    new THREE.Vector2(0.138 * S, 0.135 * S),
    new THREE.Vector2(0.066 * S, 0.2 * S),
    new THREE.Vector2(0.016 * S, 0.255 * S),
    new THREE.Vector2(0.0, 0.28 * S),
  ];
  const gildedDome = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(domePoints, 16)),
    mats.goldLeaf
  );
  gildedDome.position.y = 0.595 * S;
  tower.add(gildedDome);

  const sunSpire = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.006 * S, 0.014 * S, 0.145 * S, 6)),
    mats.goldLeaf
  );
  sunSpire.position.y = 0.92 * S;
  tower.add(sunSpire);

  const sunDisc = shadowMesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.028 * S, 0)),
    mats.goldLeaf
  );
  sunDisc.position.y = 0.99 * S;
  tower.add(sunDisc);

  // Martell Spear Banner mounted on the eastern parapet corner (fluttering gently in desert wind!)
  const bannerPole = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.007 * S, 0.01 * S, 0.34 * S, 6)),
    mats.goldLeaf
  );
  bannerPole.position.set(0.175 * S, 0.67 * S, -0.15 * S);
  tower.add(bannerPole);

  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(0, 0.044 * S);
  pennantShape.lineTo(0.24 * S, 0.012 * S);
  pennantShape.lineTo(0.19 * S, 0.0);
  pennantShape.lineTo(0.24 * S, -0.024 * S);
  pennantShape.lineTo(0, -0.044 * S);
  pennantShape.closePath();
  const pennantGeo = tracker.trackGeo(new THREE.ShapeGeometry(pennantShape));
  const bannerFlag = markAnimated(new THREE.Group());
  bannerFlag.position.set(0.18 * S, 0.785 * S, -0.15 * S);
  const mainPennant = shadowMesh(pennantGeo, mats.goldCloth, false, true);
  bannerFlag.add(mainPennant);
  const crimsonStripe = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.018 * S, 0.006 * S)),
    mats.crimsonCloth,
    false,
    false
  );
  crimsonStripe.position.set(0.075 * S, 0, 0.002 * S);
  bannerFlag.add(crimsonStripe);
  tower.add(bannerFlag);

  // --- 3. Smooth Outlanders Packed-Earth Switchback Pass Road (0.000-Gap Weld to SCENE_WORLD_ANCHORS!) ---
  // Exact N anchor: [0.28,-0.96] -> [0.18,-0.68]; exact S anchor: [-0.14,0.74] -> [-0.20,1.02]!
  const passPts: ReadonlyArray<readonly [number, number]> = [
    [0.28 * S, -0.96 * S],
    [0.18 * S, -0.68 * S],
    [0.16 * S, -0.34 * S],
    [0.12 * S, -0.04 * S],
    [-0.08 * S, 0.28 * S],
    [-0.14 * S, 0.74 * S],
    [-0.2 * S, 1.02 * S],
  ];
  addTerrainConformingRoad(group, tracker, passPts, 0.125 * S, yAt, S, sandyPassRoadMat, 28);

  // Sculpted Pointed Dornish Sandstone Gateway Arch spanning the upper canyon saddle
  const archPos = { x: 0.16 * S, z: -0.44 * S };
  const passArch = addSculptedArchGate(
    group,
    tracker,
    archPos.x,
    yAt(archPos.x, archPos.z) - 0.025 * S,
    archPos.z,
    -0.14,
    0.4 * S,
    0.31 * S,
    0.1 * S,
    mats.redSandstone,
    true
  );
  ensureIndexedGeometry(passArch.geometry);

  // Low curving sandstone canyon parapet wall along the western switchback drop-off
  addDryStoneWall(
    group,
    tracker,
    [
      [-0.26 * S, 0.02 * S],
      [-0.42 * S, 0.18 * S],
      [-0.5 * S, 0.36 * S],
    ],
    0.068 * S,
    0.042 * S,
    yAt,
    S,
    mats.dornishAdobe
  );

  // Carved sandstone milestone cairns marking the switchback pass bends (strictly clear of road!)
  for (const [cx, cz] of [
    [0.32, -0.06],
    [-0.24, 0.14],
    [0.06, 0.42],
    [-0.36, 0.84],
  ] as const) {
    addMilestoneCairn(group, tracker, cx * S, yAt(cx * S, cz * S) - 0.008 * S, cz * S, S);
  }

  // --- 4. Lush Emerald Date-Palm Oasis Framed by Reeds & Sandstone Boulders (SE Hollow <= 0.92*S!) ---
  const oasisCenter = { x: 0.46 * S, z: 0.48 * S };
  const oasisRimWorld: ReadonlyArray<readonly [number, number]> = [
    [0.18 * S, 0.48 * S],
    [0.26 * S, 0.32 * S],
    [0.48 * S, 0.28 * S],
    [0.72 * S, 0.36 * S],
    [0.78 * S, 0.52 * S],
    [0.62 * S, 0.68 * S],
    [0.36 * S, 0.68 * S],
    [0.2 * S, 0.6 * S],
  ];
  let oasisMinY = Infinity;
  let oasisMaxY = -Infinity;
  for (const [ox, oz] of oasisRimWorld) {
    const oy = yAt(ox, oz);
    if (oy < oasisMinY) oasisMinY = oy;
    if (oy > oasisMaxY) oasisMaxY = oy;
  }
  const oasisWaterY = oasisMaxY + 0.01 * S;

  // Compact meadow-blended sand bank wedges hugging the oasis rim tightly (r <= 0.94*S, zero geometry in water!)
  const oasisBermOuter = oasisRimWorld.map(([ox, oz]) => [
    oasisCenter.x + (ox - oasisCenter.x) * 1.15,
    oasisCenter.z + (oz - oasisCenter.z) * 1.16,
  ] as [number, number]);
  const oasisBermInner = oasisRimWorld.map(([ox, oz]) => [
    oasisCenter.x + (ox - oasisCenter.x) * 1.02,
    oasisCenter.z + (oz - oasisCenter.z) * 1.02,
  ] as [number, number]);
  const bermH = oasisWaterY - oasisMinY + 0.026 * S;
  for (let i = 0; i < oasisRimWorld.length; i++) {
    const j = (i + 1) % oasisRimWorld.length;
    addStratifiedSlab(
      group,
      tracker,
      [oasisBermInner[i], oasisBermOuter[i], oasisBermOuter[j], oasisBermInner[j]],
      oasisMinY - 0.025 * S,
      bermH,
      0.01 * S,
      0.007 * S,
      `dorne_oasis_berm_${i}`,
      oasisBankMat
    );
  }

  // Sparkling animated watercolor turquoise desert spring
  const oasisShape = createWorldXZShape(oasisRimWorld, true);
  const oasisGeo = tracker.trackGeo(new THREE.ShapeGeometry(oasisShape, 14));
  oasisGeo.rotateX(-Math.PI / 2);
  const oasisPool = new THREE.Mesh(
    oasisGeo,
    tracker.trackMat(
      createFlowingWaterMaterial('pool', {
        deep: 0x228496,
        shallow: 0x62d2d8,
        foam: 0xf7f3e4,
        opacity: 0.94,
      })
    )
  );
  oasisPool.position.y = oasisWaterY + 0.008 * S;
  oasisPool.userData.animated = true;
  group.add(oasisPool);

  // Shoreline white foam collar + reeds placed cleanly outside the water edge!
  const reedRimPts: [number, number][] = [
    [0.14 * S, 0.5 * S],
    [0.26 * S, 0.28 * S],
    [0.52 * S, 0.24 * S],
    [0.8 * S, 0.38 * S],
    [0.8 * S, 0.58 * S],
    [0.6 * S, 0.73 * S],
    [0.28 * S, 0.72 * S],
  ];
  addShorelineReedsAndFoam(group, tracker, reedRimPts, oasisWaterY + 0.006 * S, S, {
    foam: true,
    reeds: true,
    foamWidth: 0.022 * S,
  });

  // Rounded sandstone boulders & lush green oasis shrubs framing the dry bank perimeter
  for (const [bx, bz, rads] of [
    [0.88, 0.3, [0.1, 0.07]],
    [0.84, 0.64, [0.095, 0.064]],
    [0.16, 0.68, [0.085, 0.056]],
    [0.36, 0.2, [0.09, 0.058]],
  ] as const) {
    addBoulderCluster(
      group,
      tracker,
      bx * S,
      yAt(bx * S, bz * S) - 0.005 * S,
      bz * S,
      mats.dornishAdobe,
      rads.map((r) => r * S)
    );
  }
  for (const [sx, sz] of [
    [0.22, 0.28],
    [0.72, 0.22],
    [0.7, 0.78],
    [0.26, 0.78],
  ] as const) {
    addOrganicShrub(
      group,
      tracker,
      sx * S,
      yAt(sx * S, sz * S),
      sz * S,
      0.84 * S,
      mats.meadowEmerald
    );
  }

  // 6 Graceful Sculpted Emerald Date Palms firmly rooted on dry banks around the oasis & canyon cleft
  const sharedFrondGeo = createArchedPalmFrondGeometry(tracker);
  for (const [px, pz, lean, rot, sc] of [
    [0.06, 0.54, 0.85, 2.9, 1.02],
    [0.92, 0.48, 0.85, -0.1, 0.98],
    [0.78, 0.14, 0.88, -1.2, 0.9],
    [0.44, 0.9, 0.82, 1.55, 0.88],
    [0.96, -0.02, 0.86, 0.4, 0.86],
    [0.44, -0.78, 0.84, -0.5, 0.84],
  ] as const) {
    addOasisPalm(
      group,
      tracker,
      px * S,
      yAt(px * S, pz * S),
      pz * S,
      lean,
      rot,
      sc * S,
      sharedFrondGeo
    );
  }

  // --- 5. Crimson Merchant Caravan Awning, Spice Crates & Sun-Baked Brick Stacks (SW Canyon Foot) ---
  const tentPos = { x: -0.72 * S, z: 0.36 * S };
  const tentY = yAt(tentPos.x, tentPos.z);
  const awning = new THREE.Group();
  awning.position.set(tentPos.x, tentY, tentPos.z);
  awning.rotation.y = 0.52;
  group.add(awning);
  awning.add(createContactShadow(0.24 * S, 0.44, tracker));

  // Sloped crimson silk pavilion canopy with warm golden ridge bar
  const canopy = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.24 * S, 0.13 * S, 4)),
    mats.crimsonCloth
  );
  canopy.rotation.y = Math.PI / 4;
  canopy.scale.set(1.18, 1.0, 0.92);
  canopy.position.y = 0.215 * S;
  awning.add(canopy);
  const ridgeCap = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.02 * S, 6, 5)),
    mats.goldLeaf
  );
  ridgeCap.position.y = 0.282 * S;
  awning.add(ridgeCap);

  // 4 grounded oak tent poles extending -0.09 S into the slope so downhill legs never hover
  const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.29 * S, 6));
  for (const [px, pz] of [
    [-0.145, -0.11],
    [0.145, -0.11],
    [-0.145, 0.11],
    [0.145, 0.11],
  ] as const) {
    const pole = shadowMesh(poleGeo, mats.oakTimber);
    pole.position.set(px * S, 0.045 * S, pz * S);
    awning.add(pole);
  }
  addCratesAndBarrels(awning, tracker, -0.02 * S, 0, 0.01 * S, 0.3, S * 0.95);

  // Sun-baked Dornish brick stacks tucked tightly beside the caravan rest & eastern edge (<= 1.0*S)
  const sharedDorneBrickGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.056 * S, 0.028 * S, 0.044 * S)
  );
  addBrickPallet(group, tracker, -0.62 * S, yAt(-0.62 * S, 0.68 * S), 0.68 * S, 0.38, S, sharedDorneBrickGeo);
  addBrickPallet(group, tracker, -0.92 * S, yAt(-0.92 * S, 0.48 * S), 0.48 * S, -0.22, S, sharedDorneBrickGeo);
  addBrickPallet(group, tracker, 0.96 * S, yAt(0.96 * S, 0.24 * S), 0.24 * S, 0.45, S, sharedDorneBrickGeo);

  // Arid desert scrub tufts along rocky footings
  for (const [dx, dz] of [
    [-0.94, 0.08],
    [-0.42, 0.88],
    [0.98, 0.64],
  ] as const) {
    addOrganicShrub(group, tracker, dx * S, yAt(dx * S, dz * S), dz * S, 0.74 * S, mats.steppeGrass);
  }

  return {
    group,
    animate(elapsedSec: number) {
      bannerFlag.rotation.y = Math.sin(elapsedSec * 3.1) * 0.14;
      bannerFlag.rotation.z = Math.cos(elapsedSec * 2.4) * 0.04;
    },
  };
}

// ============================================================================
// 2. Lannisport Clay Quarries & Beehive Brick Kilns (`lannisport_kilns`)
// ============================================================================

/**
 * Adds a multi-shelf slatted timber brick-drying rack packed neatly with drying crimson bricks
 * (Concept Sheet 04 #2 lower-left iconic silhouette!).
 */
function addBrickDryingRack(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number,
  sharedBrickGeo: THREE.BufferGeometry,
  withTileEave = false
): void {
  const mats = getSharedHexMaterials();
  const rack = new THREE.Group();
  rack.position.set(x, y, z);
  rack.rotation.y = rotY;
  rack.add(createContactShadow(0.18 * S, 0.4, tracker));

  const postH = (withTileEave ? 0.25 : 0.21) * S;
  const postGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, postH, 6));
  for (const [px, pz] of [
    [-0.13, -0.055],
    [0.13, -0.055],
    [-0.13, 0.055],
    [0.13, 0.055],
  ] as const) {
    const post = shadowMesh(postGeo, mats.darkTimber);
    post.position.set(px * S, postH * 0.5 - 0.045 * S, pz * S);
    rack.add(post);
  }

  const shelfGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28 * S, 0.014 * S, 0.125 * S));
  for (let s = 0; s < 3; s++) {
    const sy = (0.04 + s * 0.056) * S;
    const shelf = shadowMesh(shelfGeo, mats.oakTimber);
    shelf.position.y = sy;
    rack.add(shelf);

    // 4 neat drying crimson bricks per shelf
    for (let b = 0; b < 4; b++) {
      const brick = shadowMesh(
        sharedBrickGeo,
        (s + b) % 3 === 0 ? mats.redSandstone : mats.terracottaBrick
      );
      brick.position.set((-0.095 + b * 0.063) * S, sy + 0.02 * S, 0);
      rack.add(brick);
    }
  }

  if (withTileEave) {
    const eave = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.34 * S, 0.024 * S, 0.19 * S)),
      mats.terracottaTile
    );
    eave.position.y = 0.215 * S;
    eave.rotation.x = 0.18;
    rack.add(eave);
  }

  parent.add(rack);
}

function buildLannisportKilns(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_lannisport_kilns';

  const sharedBrickGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.054 * S, 0.026 * S, 0.042 * S)
  );

  // Concept-Sheet-08 meadow-feathered terracotta clay quarry bench material (skirts melt into #B8AC79 olive-ochre meadow!)
  const lannisClayBenchMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.024,
        roughness: 0.87,
        metalness: 0.02,
        vertexColors: true,
      }),
      'stone'
    )
  );
  const clayPitFloorMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xa46246,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.024,
        roughness: 0.9,
        metalness: 0.02,
      }),
      'stone'
    )
  );
  // Smooth Outlanders packed-earth kiln yard road (#C2A476) matching worldConnections.ts country roads!
  const courtyardSandMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xc2a476,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.015,
        roughness: 0.89,
        metalness: 0.02,
      }),
      'stone'
    )
  );
  const kilnSmokeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4eee4,
      roughness: 0.96,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );

  // --- 1. Twin Warm Terracotta Beehive Brick Kilns with Glowing Arched Hearth Mouths & Curling Smoke ---
  const emberMats: THREE.MeshStandardMaterial[] = [];
  const kilnSparks: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
  const smokeWisps: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; idx: number; phase: number }[] = [];
  const sparkGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.014 * S, 0));
  const smokePuffGeo = tracker.trackGeo(new THREE.SphereGeometry(0.036 * S, 7, 6));

  // Classic curved parabolic beehive brick kiln profile with flared chimney collar
  const beehiveProfile = [
    new THREE.Vector2(0.325, -0.04),
    new THREE.Vector2(0.33, 0.02),
    new THREE.Vector2(0.315, 0.14),
    new THREE.Vector2(0.282, 0.25),
    new THREE.Vector2(0.222, 0.35),
    new THREE.Vector2(0.142, 0.43),
    new THREE.Vector2(0.088, 0.48),
    new THREE.Vector2(0.102, 0.53),
    new THREE.Vector2(0.082, 0.545),
    new THREE.Vector2(0.06, 0.51),
  ];
  const beehiveGeo = tracker.trackGeo(new THREE.LatheGeometry(beehiveProfile, 16));

  for (const kp of [
    { x: -0.48, z: -0.28, sc: 0.98, rotY: 0.58 },
    { x: 0.04, z: -0.54, sc: 1.05, rotY: 0.22 },
  ]) {
    const kx = kp.x * S;
    const kz = kp.z * S;
    const ky = yAt(kx, kz);
    const kiln = new THREE.Group();
    kiln.position.set(kx, ky, kz);
    kiln.rotation.y = kp.rotY;
    kiln.scale.setScalar(kp.sc * S);
    group.add(kiln);
    kiln.add(createContactShadow(0.39, 0.56, tracker));

    // Dressed stone-and-brick hearth base ring
    const basePlinth = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.342, 0.356, 0.065, 16)),
      mats.dornishAdobe
    );
    basePlinth.position.y = 0.005;
    kiln.add(basePlinth);

    // Sculpted terracotta beehive kiln dome
    const dome = shadowMesh(beehiveGeo, mats.terracottaBrick);
    kiln.add(dome);

    // Warm brick masonry belt course + dark iron tension band
    const brickBelt = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.305, 0.014, 6, 18)),
      mats.redSandstone
    );
    brickBelt.rotation.x = Math.PI / 2;
    brickBelt.position.y = 0.175;
    kiln.add(brickBelt);

    const ironBand = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.268, 0.009, 6, 18)),
      mats.weatheredIron
    );
    ironBand.rotation.x = Math.PI / 2;
    ironBand.position.y = 0.275;
    kiln.add(ironBand);

    // Dark flue interior cap
    const flueHole = new THREE.Mesh(
      tracker.trackGeo(new THREE.CircleGeometry(0.064, 10)),
      mats.charredBasalt
    );
    flueHole.rotation.x = -Math.PI / 2;
    flueHole.position.y = 0.525;
    kiln.add(flueHole);

    // Sculpted Arched Brick Hearth Mouth Vestibule (warm cream-sandstone & terracotta voussoir arch!)
    const hearthArch = addSculptedArchGate(
      kiln,
      tracker,
      0,
      -0.02,
      0.305,
      0,
      0.245,
      0.225,
      0.135,
      mats.dornishAdobe,
      false
    );
    ensureIndexedGeometry(hearthArch.geometry);
    // Warm brick hearth apron sill in front of the mouth
    const hearthSlab = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.24, 0.026, 0.14)),
      mats.terracottaTile,
      false,
      true
    );
    hearthSlab.position.set(0, 0.006, 0.365);
    kiln.add(hearthSlab);

    // Vivid pulsing glowing orange-gold ember firebox core + inner white-gold coal heart
    const emberMat = tracker.trackMat(mats.emberFire.clone());
    emberMats.push(emberMat);

    const outerGlow = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.068, 0.074, 0.13, 10)),
      emberMat
    );
    outerGlow.scale.set(1.02, 1.0, 0.48);
    outerGlow.position.set(0, 0.068, 0.312);
    kiln.add(outerGlow);

    const innerCoal = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.052, 8, 6)),
      mats.warmLantern
    );
    innerCoal.scale.set(1.08, 0.65, 0.58);
    innerCoal.position.set(0, 0.042, 0.328);
    kiln.add(innerCoal);

    // Curling watercolor smoke wisps drifting gently upward from each kiln flue!
    for (let sm = 0; sm < 3; sm++) {
      const puff = markAnimated(new THREE.Mesh(smokePuffGeo, kilnSmokeMat));
      const pScale = 0.78 + sm * 0.36;
      puff.scale.set(pScale * 1.15, pScale * 0.85, pScale);
      group.add(puff);
      smokeWisps.push({
        mesh: puff,
        baseX: kx,
        baseY: ky + 0.54 * kp.sc * S,
        baseZ: kz,
        idx: sm,
        phase: kp.x * 2.1 + sm * 1.6,
      });
    }

    // Subtle rising flue ember spark
    const spark = markAnimated(new THREE.Mesh(sparkGeo, mats.emberFire));
    group.add(spark);
    kilnSparks.push({
      mesh: spark,
      baseX: kx,
      baseY: ky + 0.53 * kp.sc * S,
      baseZ: kz,
      phase: kp.x,
    });
  }

  // --- 2. Terraced Red-Clay Quarry Pit & Benches Tightly Feathered inside r <= 0.94*S (Concept Sheet 08!) ---
  const pitBaseY = Math.min(
    yAt(0.18 * S, 0.26 * S),
    yAt(0.62 * S, 0.34 * S),
    yAt(0.42 * S, 0.54 * S)
  );

  // Recessed muted terracotta clay quarry pit floor (strictly r <= 0.72*S)
  addStratifiedSlab(
    group,
    tracker,
    [
      [0.18 * S, 0.18 * S],
      [0.44 * S, 0.1 * S],
      [0.64 * S, 0.22 * S],
      [0.62 * S, 0.44 * S],
      [0.42 * S, 0.54 * S],
      [0.22 * S, 0.44 * S],
    ],
    pitBaseY - 0.014 * S,
    0.028 * S,
    0.008 * S,
    0.007 * S,
    'lk_pit_floor',
    clayPitFloorMat
  );

  // 3 stepped angular clay quarry benches strictly inside r <= 0.94*S with sage-ochre meadow skirt feathering!
  addStratifiedSlab(
    group,
    tracker,
    [
      [0.12 * S, 0.1 * S],
      [0.44 * S, -0.02 * S],
      [0.78 * S, 0.06 * S],
      [0.86 * S, 0.32 * S],
      [0.72 * S, 0.58 * S],
      [0.42 * S, 0.64 * S],
      [0.3 * S, 0.54 * S],
      [0.56 * S, 0.46 * S],
      [0.64 * S, 0.28 * S],
      [0.48 * S, 0.14 * S],
      [0.24 * S, 0.18 * S],
    ],
    pitBaseY - 0.018 * S,
    0.092 * S,
    0.014 * S,
    0.014 * S,
    'lk_bench_1',
    lannisClayBenchMat,
    { topHex: 0xc2845c, midHex: 0xbd986a, botHex: 0xb8ac79 }
  );
  addStratifiedSlab(
    group,
    tracker,
    [
      [0.36 * S, -0.08 * S],
      [0.76 * S, -0.08 * S],
      [0.86 * S, 0.18 * S],
      [0.75 * S, 0.48 * S],
      [0.5 * S, 0.64 * S],
      [0.4 * S, 0.56 * S],
      [0.64 * S, 0.44 * S],
      [0.72 * S, 0.24 * S],
      [0.64 * S, 0.06 * S],
      [0.4 * S, 0.04 * S],
    ],
    pitBaseY + 0.04 * S,
    0.1 * S,
    0.014 * S,
    0.014 * S,
    'lk_bench_2',
    lannisClayBenchMat,
    { topHex: 0xc47752, midHex: 0xc09266, botHex: 0xb8ac79 }
  );
  addStratifiedSlab(
    group,
    tracker,
    [
      [0.58 * S, -0.14 * S],
      [0.84 * S, -0.04 * S],
      [0.86 * S, 0.22 * S],
      [0.72 * S, 0.5 * S],
      [0.62 * S, 0.44 * S],
      [0.75 * S, 0.22 * S],
      [0.7 * S, 0.02 * S],
      [0.54 * S, -0.02 * S],
    ],
    pitBaseY + 0.1 * S,
    0.095 * S,
    0.014 * S,
    0.014 * S,
    'lk_bench_3',
    lannisClayBenchMat,
    { topHex: 0xc66e4a, midHex: 0xc28a5e, botHex: 0xb8ac79 }
  );

  // Compact meadow-feathered clay outcrops tightly behind the kilns (r <= 0.90*S, ZERO outer orange blobs!)
  for (const [qx, qz, rT, rB, qh, seed] of [
    [-0.78, -0.44, 0.12, 0.22, 0.2, 'lk_q_nw'],
    [-0.36, -0.78, 0.13, 0.24, 0.22, 'lk_q_nnw'],
    [0.48, -0.68, 0.12, 0.22, 0.19, 'lk_q_nne'],
  ] as const) {
    const qy = yAt(qx * S, qz * S) - 0.025 * S;
    const bank = createSculptedCrag(rT * S, rB * S, qh * S, 9, 2, 0.022 * S, seed, lannisClayBenchMat, tracker);
    applyPainterlyVertexGradient(bank.geometry, {
      topHex: 0xc27e56,
      midHex: 0xbd9568,
      botHex: 0xb8ac79,
      seed: qx * 17 + qz * 23,
    });
    bank.position.set(qx * S, qy + qh * 0.45 * S, qz * S);
    group.add(bank);
  }

  // Cleated Wooden Quarry Ramp climbing cleanly from the clay pit floor onto the SW/front yard
  const rampGroup = new THREE.Group();
  const rampAnchor = { x: 0.16 * S, z: 0.46 * S };
  rampGroup.position.set(rampAnchor.x, yAt(rampAnchor.x, rampAnchor.z) + 0.005 * S, rampAnchor.z);
  rampGroup.rotation.y = 0.88; // angled cleanly from pit down-inward to yard edge!
  group.add(rampGroup);
  for (const sx of [-0.058, 0.058]) {
    const rail = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.018 * S, 0.022 * S, 0.3 * S)),
      mats.darkTimber
    );
    rail.position.set(sx * S, 0.044 * S, 0);
    rail.rotation.x = 0.24;
    rampGroup.add(rail);
  }
  const plankGeo = tracker.trackGeo(new THREE.BoxGeometry(0.135 * S, 0.015 * S, 0.034 * S));
  for (let p = 0; p < 7; p++) {
    const t = p / 6 - 0.5;
    const plank = shadowMesh(plankGeo, mats.oakTimber);
    plank.position.set(0, (0.052 - t * 0.068) * S, t * 0.26 * S);
    plank.rotation.x = 0.24;
    rampGroup.add(plank);
  }
  for (const sx of [-0.064, 0.064]) {
    const endPost = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.13 * S, 6)),
      mats.darkTimber
    );
    endPost.position.set(sx * S, 0.052 * S, -0.13 * S);
    rampGroup.add(endPost);
  }

  // Timber safety rail fence edging the quarry lip between kilns & pit (Concept Sheet 04 #2!)
  addWoodenRailFence(
    group,
    tracker,
    0.1 * S,
    yAt(0.1 * S, 0.0 * S),
    0.0 * S,
    0.32 * S,
    0.58,
    S
  );

  // --- 3. Timber Pulley Crane / Quarry Derrick overlooking the Terraced Clay Pit (NE Rim <= 0.72*S!) ---
  const cranePos = { x: 0.64 * S, z: -0.24 * S };
  const craneY = yAt(cranePos.x, cranePos.z);
  const crane = new THREE.Group();
  crane.position.set(cranePos.x, craneY, cranePos.z);
  crane.rotation.y = -2.28; // boom reaches smoothly out over the terraced clay pit!
  group.add(crane);
  crane.add(createContactShadow(0.24 * S, 0.46, tracker));

  // Grounded heavy cross-braced timber base crib (embedded -0.04 S)
  const crib = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.26 * S, 0.075 * S, 0.22 * S)),
    mats.darkTimber
  );
  crib.position.y = 0.005 * S;
  crane.add(crib);

  // Sturdy vertical king-post + angled timber A-frame struts
  const kingPost = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.028 * S, 0.44 * S, 6)),
    mats.darkTimber
  );
  kingPost.position.set(0, 0.24 * S, -0.04 * S);
  crane.add(kingPost);

  for (const side of [-1, 1] as const) {
    const leg = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.015 * S, 0.02 * S, 0.42 * S, 6)),
      mats.oakTimber
    );
    leg.position.set(side * 0.085 * S, 0.21 * S, -0.02 * S);
    leg.rotation.z = side * 0.26;
    leg.rotation.x = 0.14;
    crane.add(leg);
  }

  // Angled crane jib boom + diagonal tie brace + pulley wheel sheave
  const boom = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.016 * S, 0.022 * S, 0.62 * S, 6)),
    mats.oakTimber
  );
  boom.position.set(0, 0.35 * S, 0.15 * S);
  boom.rotation.x = 0.84;
  crane.add(boom);

  const tieStrut = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.011 * S, 0.34 * S, 6)),
    mats.weatheredIron
  );
  tieStrut.position.set(0, 0.48 * S, 0.14 * S);
  tieStrut.rotation.x = 1.24;
  crane.add(tieStrut);

  const pulleyWheel = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.032 * S, 0.009 * S, 6, 12)),
    mats.weatheredIron
  );
  pulleyWheel.rotation.y = Math.PI / 2;
  pulleyWheel.position.set(0, 0.53 * S, 0.365 * S);
  crane.add(pulleyWheel);

  // Gently swaying hoist rope + suspended crimson-brick cradle load
  const hoistPivot = markAnimated(new THREE.Group());
  hoistPivot.position.set(0, 0.52 * S, 0.365 * S);
  crane.add(hoistPivot);

  const hoistRope = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.009 * S, 0.009 * S, 0.28 * S, 6)),
    mats.weatheredIron
  );
  hoistRope.position.y = -0.14 * S;
  hoistPivot.add(hoistRope);

  const slingTray = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.022 * S, 0.12 * S)),
    mats.oakTimber
  );
  slingTray.position.y = -0.285 * S;
  hoistPivot.add(slingTray);

  const suspendedBricks = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.115 * S, 0.072 * S, 0.098 * S)),
    mats.terracottaBrick
  );
  suspendedBricks.position.y = -0.24 * S;
  hoistPivot.add(suspendedBricks);

  // --- 4. Wooden Brick-Drying Racks, Brick Pallets & Smooth Outlanders Yard Track (S anchor [-0.24, 0.98]!) ---
  addTerrainConformingRoad(
    group,
    tracker,
    [
      [-0.36 * S, 0.02 * S],
      [-0.14 * S, 0.2 * S],
      [-0.2 * S, 0.66 * S],
      [-0.24 * S, 0.98 * S],
    ],
    0.125 * S,
    yAt,
    S,
    courtyardSandMat,
    20
  );
  // Subtle terracotta-tiled hearth apron flagstones tightly beside the twin kilns (<= 0.56*S)
  for (const [tx, tz, rot] of [
    [-0.3, 0.08, 0.2],
    [-0.12, -0.14, -0.15],
    [-0.46, 0.18, 0.42],
  ] as const) {
    const tileSlab = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.016 * S, 0.11 * S)),
      mats.terracottaTile,
      false,
      true
    );
    tileSlab.position.set(tx * S, yAt(tx * S, tz * S) + 0.008 * S, tz * S);
    tileSlab.rotation.y = rot;
    group.add(tileSlab);
  }

  // 3 Wooden Brick-Drying Racks packed with crimson bricks on the SW yard (<= 0.88*S, clear of S road!)
  addBrickDryingRack(
    group,
    tracker,
    -0.72 * S,
    yAt(-0.72 * S, 0.2 * S),
    0.2 * S,
    0.42,
    S,
    sharedBrickGeo,
    false
  );
  addBrickDryingRack(
    group,
    tracker,
    -0.56 * S,
    yAt(-0.56 * S, 0.48 * S),
    0.48 * S,
    0.42,
    S,
    sharedBrickGeo,
    false
  );
  addBrickDryingRack(
    group,
    tracker,
    -0.84 * S,
    yAt(-0.84 * S, -0.08 * S),
    -0.08 * S,
    0.72,
    S,
    sharedBrickGeo,
    true
  );

  // Neat pallets of freshly fired crimson bricks tucked tightly inside r <= 0.92*S (clear of S road & plaque!)
  addBrickPallet(group, tracker, -0.82 * S, yAt(-0.82 * S, -0.32 * S), -0.32 * S, 0.3, S, sharedBrickGeo);
  addBrickPallet(group, tracker, -0.52 * S, yAt(-0.52 * S, 0.72 * S), 0.72 * S, -0.25, S, sharedBrickGeo);
  addBrickPallet(group, tracker, 0.1 * S, yAt(0.1 * S, 0.74 * S), 0.74 * S, 0.35, S, sharedBrickGeo);
  addBrickPallet(group, tracker, 0.38 * S, yAt(0.38 * S, -0.52 * S), -0.52 * S, -0.4, S, sharedBrickGeo);

  // Brickmaker supply crates, clay-mixing water barrels & stacked kiln firewood cord
  addCratesAndBarrels(group, tracker, -0.34 * S, yAt(-0.34 * S, 0.32 * S), 0.32 * S, 0.5, S);
  const logGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.017 * S, 0.018 * S, 0.18 * S, 6));
  const woodPos = { x: 0.24 * S, z: -0.28 * S };
  const woodY = yAt(woodPos.x, woodPos.z);
  for (let l = 0; l < 5; l++) {
    const row = l < 3 ? 0 : 1;
    const col = row === 0 ? l - 1 : l - 3.5;
    const log = shadowMesh(logGeo, mats.darkTimber);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = 0.25;
    log.position.set(
      woodPos.x + col * 0.02 * S,
      woodY + (0.018 + row * 0.028) * S,
      woodPos.z + col * 0.036 * S
    );
    group.add(log);
  }

  // Sunlit olive-meadow shrubs & 3 framing cypress pines nestled organically into the continental meadow
  for (const [sx, sz] of [
    [-0.96, 0.34],
    [0.84, 0.72],
    [0.34, -0.86],
    [-0.76, -0.68],
  ] as const) {
    addOrganicShrub(
      group,
      tracker,
      sx * S,
      yAt(sx * S, sz * S),
      sz * S,
      0.78 * S,
      mats.meadowEmerald
    );
  }
  for (const [px, pz, sc] of [
    [-0.72, -0.84, 0.72],
    [0.54, -0.92, 0.74],
    [0.98, -0.48, 0.68],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: mats.cypressGreen,
    });
  }

  return {
    group,
    animate(elapsedSec: number) {
      emberMats.forEach((mat, idx) => {
        const pulse =
          1.45 +
          0.42 * Math.sin(elapsedSec * 5.2 + idx * 1.8) +
          0.16 * Math.cos(elapsedSec * 10.6);
        mat.emissiveIntensity = pulse;
      });
      hoistPivot.rotation.z = Math.sin(elapsedSec * 1.65) * 0.075;
      hoistPivot.rotation.y = Math.sin(elapsedSec * 1.1) * 0.14;

      for (const sw of smokeWisps) {
        const cyc = (elapsedSec * 0.22 + sw.idx * 0.33 + Math.abs(sw.phase * 0.1)) % 1;
        sw.mesh.position.set(
          sw.baseX + cyc * 0.18 * S + Math.sin(elapsedSec * 1.4 + sw.phase) * 0.025 * S,
          sw.baseY + cyc * 0.34 * S,
          sw.baseZ - cyc * 0.07 * S + Math.cos(elapsedSec * 1.2 + sw.phase) * 0.02 * S
        );
        const s = 0.55 + Math.sin(cyc * Math.PI) * 0.85;
        sw.mesh.scale.set(s * 1.18, s * 0.84, s);
      }

      for (const ks of kilnSparks) {
        const cyc = (elapsedSec * 0.55 + Math.abs(ks.phase)) % 1;
        ks.mesh.position.set(
          ks.baseX + Math.sin(elapsedSec * 2.5 + ks.phase * 5) * 0.045 * S,
          ks.baseY + cyc * 0.26 * S,
          ks.baseZ + Math.cos(elapsedSec * 2.2 + ks.phase * 3) * 0.045 * S
        );
        ks.mesh.scale.setScalar(1 - cyc * 0.72);
      }
    },
  };
}

// ============================================================================
// 3. Scorched Ruins of Harrenhal & the Gods Eye (`harrenhal_godseye`)
// ============================================================================

/**
 * Adds a sculpted Gothic ruined tower of Harrenhal with corner stone buttresses, recessed
 * pointed-arch lancet windows, and a dramatically jagged broken parapet crown (rich readable
 * weathered charcoal-slate `#565C69` with warm sunlit stone facets!).
 */
function addGothicRuinedTower(
  parent: THREE.Object3D,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  rotY: number,
  S: number,
  slateMat: THREE.Material,
  recessMat: THREE.Material,
  seed: number,
  breakSlopeSign: 1 | -1 = 1
): THREE.Group {
  const tower = new THREE.Group();
  tower.position.set(x, y, z);
  tower.rotation.y = rotY;
  tower.add(createContactShadow(Math.max(width, depth) * 0.92, 0.54, tracker));

  const gradOpts = {
    topHex: 0xf2ece0,
    midHex: 0xbac2cf,
    botHex: 0x5c6372,
    yMin: -0.06 * S,
    yMax: height + 0.14 * S,
    seed,
  };

  // Embedded battered foundation plinth (extends -0.08 S into hillside slope!)
  const plinthH = 0.14 * S;
  const plinthGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(
      new THREE.BoxGeometry(width * 1.18, plinthH, depth * 1.18),
      { ...gradOpts, yOffset: plinthH * 0.5 - 0.08 * S }
    )
  );
  const plinth = shadowMesh(plinthGeo, slateMat);
  plinth.position.y = plinthH * 0.5 - 0.08 * S;
  tower.add(plinth);

  // Main tall weathered Gothic ashlar tower body (tapered subtly via displaced box)
  const mainH = height * 0.78;
  const mainGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(
      displaceGeometry(new THREE.BoxGeometry(width, mainH, depth, 2, 3, 2), 0.009 * S, 9, seed, {
        pinBottom: true,
        yScale: 0.25,
        faceted: false,
      }),
      { ...gradOpts, yOffset: mainH * 0.5 }
    )
  );
  const mainBody = shadowMesh(mainGeo, slateMat);
  mainBody.position.y = mainH * 0.5;
  tower.add(mainBody);

  // 4 Vertical stepped Gothic corner stone buttresses framing the sunlit silhouette
  const buttGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(
      new THREE.BoxGeometry(width * 0.22, mainH * 0.88, depth * 0.22),
      { ...gradOpts, yOffset: mainH * 0.44 }
    )
  );
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const butt = shadowMesh(buttGeo, slateMat);
      butt.position.set(sx * width * 0.48, mainH * 0.44, sz * depth * 0.48);
      tower.add(butt);
    }
  }

  // Dark shadowed roofless ruined interior well
  const hollowTop = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(width * 0.72, 0.03 * S, depth * 0.72)),
    recessMat
  );
  hollowTop.position.y = mainH - 0.005 * S;
  tower.add(hollowTop);

  // Jagged Broken Gothic Wall Crown (tall shattered masonry shards on one side, collapsed lower on the other!)
  const wallT = Math.min(width, depth) * 0.2;
  const crownShards: ReadonlyArray<{
    px: number;
    pz: number;
    w: number;
    d: number;
    h: number;
  }> = [
    { px: -width * 0.36 * breakSlopeSign, pz: -depth * 0.4, w: width * 0.32, d: wallT, h: height * 0.32 },
    { px: 0.0, pz: -depth * 0.4, w: width * 0.28, d: wallT, h: height * 0.2 },
    { px: width * 0.36 * breakSlopeSign, pz: -depth * 0.4, w: width * 0.28, d: wallT, h: height * 0.12 },
    { px: -width * 0.4 * breakSlopeSign, pz: 0.0, w: wallT, d: depth * 0.56, h: height * 0.26 },
    { px: -width * 0.34 * breakSlopeSign, pz: depth * 0.4, w: width * 0.34, d: wallT, h: height * 0.22 },
    { px: width * 0.34 * breakSlopeSign, pz: depth * 0.4, w: width * 0.24, d: wallT, h: height * 0.1 },
    { px: width * 0.4 * breakSlopeSign, pz: -depth * 0.1, w: wallT, d: depth * 0.36, h: height * 0.15 },
  ];
  crownShards.forEach((sh, idx) => {
    const sGeo = tracker.trackGeo(
      applyPainterlyVertexGradient(
        displaceGeometry(new THREE.BoxGeometry(sh.w, sh.h, sh.d, 2, 2, 1), 0.008 * S, 12, seed + idx * 7, {
          pinBottom: true,
          yScale: 0.5,
          faceted: false,
        }),
        { ...gradOpts, yOffset: mainH + sh.h * 0.5 }
      )
    );
    const shard = shadowMesh(sGeo, slateMat);
    shard.position.set(sh.px, mainH + sh.h * 0.5 - 0.01 * S, sh.pz);
    tower.add(shard);
  });

  // Lean indexed Gothic pointed-arch lancet window (7 verts, 5 tris — 95% lighter than ExtrudeGeometry!)
  const lw = width * 0.125;
  const lh = height * 0.165;
  const lancetVerts = new Float32Array([
    -lw, 0, 0.008 * S,
    lw, 0, 0.008 * S,
    lw, lh * 0.58, 0.008 * S,
    lw * 0.65, lh * 0.84, 0.008 * S,
    0, lh, 0.008 * S,
    -lw * 0.65, lh * 0.84, 0.008 * S,
    -lw, lh * 0.58, 0.008 * S,
  ]);
  const lancetGeo = tracker.trackGeo(new THREE.BufferGeometry());
  lancetGeo.setAttribute('position', new THREE.BufferAttribute(lancetVerts, 3));
  lancetGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(14), 2));
  lancetGeo.setIndex([0, 1, 2, 0, 2, 6, 6, 2, 3, 6, 3, 5, 5, 3, 4]);
  lancetGeo.computeVertexNormals();

  const windowYLevels = height > 0.65 * S ? [0.34, 0.58] : [0.42];
  for (const yFrac of windowYLevels) {
    for (const face of [
      { px: 0, pz: depth * 0.502, ry: 0 },
      { px: width * 0.502, pz: 0, ry: Math.PI / 2 },
      { px: -width * 0.502, pz: 0, ry: -Math.PI / 2 },
    ]) {
      const win = new THREE.Mesh(lancetGeo, recessMat);
      win.position.set(face.px, height * yFrac - lh * 0.45, face.pz);
      win.rotation.y = face.ry;
      tower.add(win);
    }
  }

  parent.add(tower);
  return tower;
}

function buildHarrenhalGodseye(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_harrenhal_godseye';

  // Rich readable weathered charcoal-slate stone (`#565C69` base with sunlit masonry facets!)
  const harrenhalSlateMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x565c69,
        map: mats.northernGranite.map,
        bumpMap: mats.northernGranite.bumpMap,
        bumpScale: 0.032,
        roughness: 0.78,
        metalness: 0.06,
        envMapIntensity: 0.36,
        vertexColors: true,
      }),
      'stone'
    )
  );
  const harrenhalRecessMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x2a2f3a,
        roughness: 0.92,
        metalness: 0.04,
      }),
      'stone'
    )
  );
  // Concept-Sheet-08 meadow-feathered core clay knoll material (skirts fade smoothly into #B8AC79 olive-ochre!)
  const harrenKnollMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.024,
        roughness: 0.87,
        metalness: 0.02,
        vertexColors: true,
      }),
      'stone'
    )
  );
  const harrenTrailMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xc2a476,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.015,
        roughness: 0.89,
        metalness: 0.02,
      }),
      'stone'
    )
  );

  // --- 1. Misty Atmospheric Watercolor Gods Eye Cove (Exact 0.000-Gap Weld to SCENE_WORLD_ANCHORS!) ---
  // Calibrated to match worldConnections.ts outlets:
  //   East: inside [1.20, 0.00] -> exit [1.48, 0.02]
  //   NE:   inside [0.96,-0.58] -> exit [1.22,-0.72]
  //   SE:   inside [0.96, 0.58] -> exit [1.22, 0.72]
  const coveWorldPts: ReadonlyArray<readonly [number, number]> = [
    [0.32 * S, -0.78 * S],
    [0.78 * S, -0.86 * S],
    [1.3 * S, -0.74 * S],
    [1.51 * S, -0.26 * S],
    [1.52 * S, 0.26 * S],
    [1.3 * S, 0.74 * S],
    [0.84 * S, 0.9 * S],
    [0.44 * S, 0.8 * S],
    [0.24 * S, 0.48 * S],
    [0.22 * S, 0.14 * S],
    [0.22 * S, -0.22 * S],
    [0.24 * S, -0.54 * S],
  ];
  const coveShape = createWorldXZShape(coveWorldPts, true);
  const coveGeo = tracker.trackGeo(new THREE.ShapeGeometry(coveShape, 18));
  coveGeo.rotateX(-Math.PI / 2);

  // Exact `0.053 * S` surface elevation (`y0 - 0.003*S` at y0=0.056) matching `worldConnections.ts`!
  const waterY = y0 - 0.003 * S;
  const coveWaterMat = tracker.trackMat(
    createFlowingWaterMaterial('cove', {
      deep: 0x3b748f,
      shallow: 0x5b9bb2,
      foam: 0xebe6d6,
      opacity: 0.94,
    })
  );
  coveWaterMat.uniforms.uDeepColor.value.setRGB(0.24, 0.43, 0.51);
  coveWaterMat.uniforms.uShallowColor.value.setRGB(0.35, 0.56, 0.64);
  coveWaterMat.uniforms.uFoamColor.value.setRGB(0.86, 0.85, 0.79);
  const cove = new THREE.Mesh(coveGeo, coveWaterMat);
  cove.position.y = waterY;
  cove.userData.animated = true;
  group.add(cove);

  // --- 2. Grounded Weathered Wooden Jetty & Moored Fishing Skiff (Concept Sheet 04 #3!) ---
  const jettyGroup = new THREE.Group();
  jettyGroup.position.set(0.4 * S, 0, 0.3 * S);
  jettyGroup.rotation.y = -0.12;
  group.add(jettyGroup);

  const deckY = waterY + 0.052 * S;
  // Dry-stone shore abutment grounding the landward head cleanly into the western clay bank
  const abutment = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.12 * S, 0.11 * S, 0.22 * S)),
    mats.darkSlate
  );
  abutment.position.set(-0.26 * S, deckY - 0.052 * S, 0);
  jettyGroup.add(abutment);

  // Twin weathered longitudinal timber stringers
  for (const sz of [-0.064, 0.064]) {
    const stringer = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.54 * S, 0.022 * S, 0.024 * S)),
      mats.darkTimber
    );
    stringer.position.set(0.01 * S, deckY - 0.016 * S, sz * S);
    jettyGroup.add(stringer);
  }
  // 8 vertical timber pilings anchored deep below the lakebed (y = y0 - 0.08 S -> deckY + 0.035 S!)
  const pilingH = deckY + 0.036 * S - (y0 - 0.08 * S);
  const pilingGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.016 * S, pilingH, 6));
  for (const px of [-0.21, -0.06, 0.09, 0.24]) {
    for (const pz of [-0.072, 0.072]) {
      const piling = shadowMesh(pilingGeo, mats.darkTimber);
      piling.position.set(px * S, y0 - 0.08 * S + pilingH * 0.5, pz * S);
      jettyGroup.add(piling);
    }
  }
  // 9 weathered timber deck planks
  const plankGeo = tracker.trackGeo(new THREE.BoxGeometry(0.048 * S, 0.016 * S, 0.18 * S));
  for (let j = 0; j < 9; j++) {
    const plank = shadowMesh(
      plankGeo,
      j % 3 === 0 ? mats.darkTimber : mats.oakTimber,
      false,
      true
    );
    plank.position.set((-0.22 + j * 0.058) * S, deckY, 0);
    jettyGroup.add(plank);
  }

  // Moored wooden skiff resting gently on the misty cove surface beside the jetty!
  const skiff = markAnimated(
    addSculptedBoat(group, tracker, 0.62 * S, waterY + 0.004 * S, 0.52 * S, 1.32, 0.96 * S, false)
  );

  // --- 3. Shoreline Reeds, Lapping Foam & Mossy Boulders (100% Verified on Dry Bank Outside Water!) ---
  // Delicate shore-hugging watercolor foam rim strictly along the western/southern cove shoreline
  addShorelineReedsAndFoam(
    group,
    tracker,
    [
      [0.24 * S, -0.52 * S],
      [0.22 * S, -0.18 * S],
      [0.22 * S, 0.14 * S],
      [0.25 * S, 0.48 * S],
      [0.44 * S, 0.8 * S],
      [0.84 * S, 0.9 * S],
    ],
    waterY + 0.004 * S,
    S,
    { foam: true, reeds: false, foamWidth: 0.026 * S }
  );

  // Dry-shoreline reed tufts hugging the western/southern/northern cove perimeter (100% CLEAR of East/NE/SE river outlets!)
  const reedPts: ReadonlyArray<readonly [number, number]> = [
    [0.14, -0.44],
    [0.12, -0.06],
    [0.14, 0.54],
    [0.36, 0.88],
    [0.74, 0.98],
    [0.62, -0.94],
  ];
  const reedGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.ConeGeometry(0.011 * S, 0.125 * S, 5), {
      topHex: 0xeee9be,
      midHex: 0xaab878,
      botHex: 0x455a44,
      seed: 9.4,
    })
  );
  reedPts.forEach(([rx, rz], idx) => {
    const ry = yAt(rx * S, rz * S);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + idx * 0.9;
      const stalk = shadowMesh(reedGeo, mats.meadowEmerald, false, true);
      stalk.position.set(
        rx * S + Math.cos(a) * 0.026 * S,
        ry + 0.055 * S,
        rz * S + Math.sin(a) * 0.026 * S
      );
      stalk.rotation.set(Math.sin(a) * 0.16, a, Math.cos(a) * 0.16);
      group.add(stalk);
    }
  });

  // Mossy weathered slate shoreline boulders + nestled emerald moss tufts (100% CLEAR of NE/E/SE river outlets!)
  for (const [bx, bz, rads, hasMoss] of [
    [0.12, -0.68, [0.12, 0.08, 0.055], true],
    [0.06, 0.44, [0.11, 0.072], true],
    [0.48, 0.96, [0.12, 0.08], true],
    [0.74, -0.96, [0.1, 0.068], true],
    [-0.92, 0.56, [0.12, 0.08], false],
    [-1.08, -0.26, [0.13, 0.088], false],
  ] as const) {
    const by = yAt(bx * S, bz * S) - 0.006 * S;
    addBoulderCluster(
      group,
      tracker,
      bx * S,
      by,
      bz * S,
      mats.darkSlate,
      rads.map((r) => r * S)
    );
    if (hasMoss) {
      addOrganicShrub(
        group,
        tracker,
        (bx - 0.05) * S,
        by + 0.015 * S,
        (bz + 0.04) * S,
        0.58 * S,
        mats.pineDark
      );
    }
  }

  // --- 4. Sculpted Core Rust-Clay & Slate Rocky Knoll Tightly Feathered inside r <= 0.92*S ---
  const knollBaseY = Math.min(
    yAt(-0.34 * S, -0.48 * S),
    yAt(-0.7 * S, -0.24 * S),
    yAt(0.02 * S, -0.38 * S)
  ) - 0.025 * S;

  // Compact organic weathered clay hillside rise (strictly r <= 0.90*S, skirts blended into #B8AC79 sage-ochre!)
  addStratifiedSlab(
    group,
    tracker,
    [
      [-0.84 * S, -0.14 * S],
      [-0.72 * S, -0.48 * S],
      [-0.38 * S, -0.76 * S],
      [0.08 * S, -0.64 * S],
      [0.14 * S, -0.26 * S],
      [-0.08 * S, -0.04 * S],
      [-0.58 * S, 0.02 * S],
    ],
    knollBaseY,
    0.105 * S,
    0.022 * S,
    0.018 * S,
    'harren_knoll_1',
    harrenKnollMat,
    { topHex: 0xb67b5b, midHex: 0xb7966b, botHex: 0xb8ac79 }
  );
  // Protruding weathered slate bedrock spurs anchoring the ruins tightly inside r <= 0.88*S
  for (const [rx, rz, rT, rB, rh, seed] of [
    [-0.78, -0.4, 0.11, 0.21, 0.15, 'harren_rock_w'],
    [-0.14, -0.74, 0.12, 0.22, 0.16, 'harren_rock_n'],
    [0.06, -0.22, 0.1, 0.18, 0.12, 'harren_rock_e'],
  ] as const) {
    const ry = yAt(rx * S, rz * S) - 0.02 * S;
    const spur = createSculptedCrag(rT * S, rB * S, rh * S, 8, 2, 0.022 * S, seed, mats.darkSlate, tracker);
    spur.position.set(rx * S, ry + rh * 0.45 * S, rz * S);
    group.add(spur);
  }

  const ruinFloorY = knollBaseY + 0.095 * S;

  // --- 5. Sculpted Weathered Smoky-Slate Gothic Ruined Towers & Broken Pointed-Arch Curtain Walls ---
  // Central Soaring Kingspyre Ruined Keep
  addGothicRuinedTower(
    group,
    tracker,
    -0.34 * S,
    ruinFloorY,
    -0.48 * S,
    0.34 * S,
    0.3 * S,
    0.9 * S,
    0.18,
    S,
    harrenhalSlateMat,
    harrenhalRecessMat,
    11.3,
    1
  );
  // Western Ruined Wailing Tower
  addGothicRuinedTower(
    group,
    tracker,
    -0.7 * S,
    ruinFloorY - 0.015 * S,
    -0.24 * S,
    0.27 * S,
    0.25 * S,
    0.66 * S,
    0.44,
    S,
    harrenhalSlateMat,
    harrenhalRecessMat,
    27.1,
    -1
  );
  // Eastern Ruined Widow's Tower overlooking Gods Eye
  addGothicRuinedTower(
    group,
    tracker,
    0.02 * S,
    ruinFloorY - 0.015 * S,
    -0.38 * S,
    0.25 * S,
    0.24 * S,
    0.6 * S,
    -0.26,
    S,
    harrenhalSlateMat,
    harrenhalRecessMat,
    43.7,
    1
  );

  // Helper for ruined pointed-arch Gothic curtain wall bay with jagged broken stone parapet crown!
  const addRuinedCurtainWall = (
    wx: number,
    wy: number,
    wz: number,
    rotY: number,
    outerW: number,
    outerH: number,
    depth: number,
    seed: number
  ) => {
    const wall = addSculptedArchGate(
      group,
      tracker,
      wx,
      wy - 0.03 * S,
      wz,
      rotY,
      outerW,
      outerH,
      depth,
      harrenhalSlateMat,
      true
    );
    ensureIndexedGeometry(wall.geometry);
    applyPainterlyVertexGradient(wall.geometry, {
      topHex: 0xeee8dc,
      midHex: 0xb6becb,
      botHex: 0x5c6372,
      yMin: 0,
      yMax: outerH + 0.08 * S,
      seed,
    });

    // Jagged broken crenellation teeth crowning the ruined curtain wall
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const teeth = [
      { off: -outerW * 0.36, h: 0.095 * S, w: outerW * 0.22 },
      { off: -outerW * 0.08, h: 0.048 * S, w: outerW * 0.16 },
      { off: outerW * 0.32, h: 0.082 * S, w: outerW * 0.24 },
    ];
    teeth.forEach((t, ti) => {
      const tGeo = tracker.trackGeo(
        applyPainterlyVertexGradient(
          new THREE.BoxGeometry(t.w, t.h, depth * 0.92),
          {
            topHex: 0xf0eae0,
            midHex: 0xc2c9d4,
            botHex: 0x767f90,
            seed: seed + ti * 5,
          }
        )
      );
      const tooth = shadowMesh(tGeo, harrenhalSlateMat);
      tooth.position.set(
        wx + cos * t.off,
        wy - 0.03 * S + outerH + t.h * 0.44,
        wz - sin * t.off
      );
      tooth.rotation.y = rotY;
      group.add(tooth);
    });
  };

  // West-to-Center & Center-to-East Ruined Pointed-Arch Curtain Walls
  addRuinedCurtainWall(-0.52 * S, ruinFloorY, -0.36 * S, 0.56, 0.42 * S, 0.34 * S, 0.11 * S, 51.2);
  addRuinedCurtainWall(-0.15 * S, ruinFloorY, -0.43 * S, -0.32, 0.38 * S, 0.32 * S, 0.1 * S, 63.8);
  // Iconic Front Shattered Pointed-Arch Barbican Gateway opening toward the Gods Eye jetty!
  addRuinedCurtainWall(-0.28 * S, ruinFloorY - 0.01 * S, -0.12 * S, 0.32, 0.44 * S, 0.31 * S, 0.11 * S, 79.4);
  // Broken Western Outer Curtain Ruin Spur (tightened <= 0.86*S)
  addRuinedCurtainWall(-0.84 * S, yAt(-0.84 * S, 0.08 * S), 0.08 * S, 1.32, 0.32 * S, 0.24 * S, 0.095 * S, 91.7);

  // Subtle fallen ashlar masonry rubble & weathered stone blocks scattered around the shattered gate
  const rubbleGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.BoxGeometry(0.068 * S, 0.044 * S, 0.056 * S), {
      topHex: 0xeae4d8,
      midHex: 0xb6becb,
      botHex: 0x626a79,
      seed: 105,
    })
  );
  for (const [rx, rz, ry] of [
    [-0.5, 0.08, 0.4],
    [-0.1, 0.04, -0.6],
    [-0.64, 0.24, 1.1],
    [-0.92, 0.3, -0.3],
  ] as const) {
    const block = shadowMesh(rubbleGeo, harrenhalSlateMat);
    block.position.set(rx * S, yAt(rx * S, rz * S) + 0.018 * S, rz * S);
    block.rotation.set(0.18, ry, 0.12);
    group.add(block);
  }

  // Smooth Outlanders packed-earth track connecting Harrenhal's gate to the wooden jetty AND SW road anchor [-0.42, 0.98]
  addTerrainConformingRoad(
    group,
    tracker,
    [
      [-0.24 * S, -0.02 * S],
      [-0.12 * S, 0.18 * S],
      [0.1 * S, 0.28 * S],
    ],
    0.095 * S,
    yAt,
    S,
    harrenTrailMat,
    12
  );
  addTerrainConformingRoad(
    group,
    tracker,
    [
      [-0.12 * S, 0.18 * S],
      [-0.22 * S, 0.44 * S],
      [-0.3 * S, 0.64 * S],
      [-0.42 * S, 0.98 * S],
    ],
    0.11 * S,
    yAt,
    S,
    harrenTrailMat,
    14
  );
  addCratesAndBarrels(group, tracker, 0.02 * S, yAt(0.02 * S, 0.16 * S), 0.16 * S, 0.4, S * 0.88);

  // Subtle salvaged crimson-brick stack tucked along the SW red-clay slope (clear of SW road anchor!)
  const harrenBrickGeo = tracker.trackGeo(new THREE.BoxGeometry(0.052 * S, 0.026 * S, 0.04 * S));
  addBrickPallet(group, tracker, -0.66 * S, yAt(-0.66 * S, 0.44 * S), 0.44 * S, 0.36, S * 0.94, harrenBrickGeo);

  // --- 6. Windswept Dark Coastal Pines & Gnarled Scorched Dead Trees (Strictly Dry Land!) ---
  for (const [px, pz, sc, lean] of [
    [-1.16, -0.56, 0.94, 0.09],
    [-1.22, 0.16, 0.84, 0.08],
    [-0.9, 0.78, 0.88, 0.07],
    [-0.46, -1.14, 0.9, 0.08],
    [0.34, -1.1, 0.84, -0.08],
  ] as const) {
    const pine = addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: mats.pineDark,
    });
    pine.rotation.z += lean;
  }

  // 3 gnarled weathered dead trees on the scorched red-clay hillside (Concept Sheet 04 #3 accent!)
  for (const [dx, dz, sc, rot] of [
    [-1.06, -0.14, 0.92, 0.4],
    [-0.58, 0.72, 0.82, 2.1],
    [-0.08, -0.94, 0.88, -1.2],
  ] as const) {
    addGnarledDeadTree(
      group,
      tracker,
      dx * S,
      yAt(dx * S, dz * S),
      dz * S,
      sc * S,
      rot,
      mats.charredBasalt
    );
  }

  return {
    group,
    animate(elapsedSec: number) {
      skiff.position.y = waterY + (0.004 + Math.sin(elapsedSec * 1.9) * 0.004) * S;
      skiff.rotation.z = Math.sin(elapsedSec * 1.6 + 0.5) * 0.032;
    },
  };
}

export function buildHillsScene(
  sceneId: CoreHillsSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  switch (sceneId) {
    case 'dorne_princes_pass':
      return buildDornePrincesPass(hexRadius, terrainTopY, tracker, sampleY);
    case 'lannisport_kilns':
      return buildLannisportKilns(hexRadius, terrainTopY, tracker, sampleY);
    case 'harrenhal_godseye':
      return buildHarrenhalGodseye(hexRadius, terrainTopY, tracker, sampleY);
    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}
