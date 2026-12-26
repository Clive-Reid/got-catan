/**
 * 4 Collector-Grade Sculpted Game of Thrones Forest Dioramas (`lumber`) — Concept Sheet 01 Fidelity:
 * 1. `wolfswood_godswood` — Gnarled bone-white Weirwood Heart Tree with sprawling root system, solemn sculpted
 *    Old Gods face & layered burgundy/crimson/scarlet gouache foliage canopy, luminous slate-indigo watercolor
 *    mirror pool ringed by mossy boulders & stepping stones, 4 weathered First Men runestones & dense northern firs.
 * 2. `haunted_forest` — Sculpted snowy crag of the Fist of the First Men crowned by a cohesive snow-capped stone
 *    ringfort wall & arched gatehouse with warm amber torches, crackling campfire & pitched Night's Watch ranger
 *    tents, lashed timber barricade logs, snowdrifted cobbled footpath & lush pillowy snow-draped Ghibli firs.
 * 3. `kingswood_hunt` — Flowing cerulean woodland brook & vaulted ashlar stone arch footbridge spanning strictly
 *    perpendicular DRY-to-DRY, ornate crimson-and-cream striped royal hunting pavilion with gilded pennant & hearth
 *    camp, mossy fallen hollow oak log, brookside wildflowers/reeds & rich multi-tone autumn oak/maple canopies.
 * 4. `deepwood_motte` — Tiered mossy earth-and-rock motte hillock, sturdy timber palisade wall with inner rampart
 *    walk & shingled gatehouse arch, stepped wooden hillside stairs meeting a cobbled uphill trail, pitched
 *    timber-and-shingle Glover longhall with glowing windows & smoking chimney alongside the watchtower keep,
 *    woodcutter lumber yard & dense multi-tone northern evergreens.
 */

import * as THREE from 'three';
import { CoreForestSceneId } from '../../../shared';
import {
  addArchedWindow,
  addBoulderCluster,
  addBroadleafTree,
  addChimneyWithSmoke,
  addCratesAndBarrels,
  addOrganicShrub,
  addPineTree,
  addSculptedArchGate,
  addShorelineReedsAndFoam,
  addTowerCrenellations,
  addWildflowerCluster,
  applyPainterlyStyle,
  applyPainterlyVertexGradient,
  createContactShadow,
  createFlowingRiverRibbon,
  createFlowingWaterMaterial,
  createSculptedCrag,
  createSmoothMound,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  markAnimated,
  shadowMesh,
} from './materials';

export interface SceneBuildResult {
  group: THREE.Group;
  animate?: (elapsedSec: number) => void;
}

export type TerrainHeightSampler = (x: number, z: number) => number;

// ============================================================================
// Shared Bespoke Forest Micro-Builders (Ultra-Lean & Hand-Inked Painterly)
// ============================================================================

/**
 * Smooth terrain-conforming *Outlanders* packed-earth forest trail ribbon (zero polka-dot pebble disks!)
 * with subtle twin cart-rut shading and feathered olive-verge edges for seamless world-road welds.
 */
function buildOutlandersTrailRibbon(
  pointsXZ: ReadonlyArray<[number, number]>,
  halfWidthStart: number,
  halfWidthEnd: number,
  sampleY: (x: number, z: number) => number,
  S: number,
  yLift = 0.011,
  samples = 18,
  taperStart = true,
  taperEnd = false
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    pointsXZ.map(([x, z]) => new THREE.Vector3(x, 0, z))
  );
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cCrown = new THREE.Color(0xfff1dc);
  const cRut = new THREE.Color(0xdac2a0);
  const cVerge = new THREE.Color(0xc8c496);

  const cols = 5;
  const offsets = [-1.0, -0.42, 0.0, 0.42, 1.0];
  const lifts = [0.002 * S, yLift * 0.92 * S, yLift * S, yLift * 0.92 * S, 0.002 * S];
  const stationColors = [cVerge, cRut, cCrown, cRut, cVerge];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = curve.getPoint(t);
    const tang = curve.getTangent(t);
    const len = Math.hypot(tang.x, tang.z) || 1;
    const nx = -tang.z / len;
    const nz = tang.x / len;

    const fadeS = taperStart ? Math.min(1, t * 7.5) : 1;
    const fadeE = taperEnd ? Math.min(1, (1 - t) * 7.5) : 1;
    const endFade = Math.min(fadeS, fadeE);
    const hw = THREE.MathUtils.lerp(halfWidthStart, halfWidthEnd, t) * (0.55 + 0.45 * endFade);

    for (let j = 0; j < cols; j++) {
      const wx = p.x + nx * hw * offsets[j];
      const wz = p.z + nz * hw * offsets[j];
      const wy = sampleY(wx, wz) + lifts[j];
      positions.push(wx, wy, wz);
      uvs.push(j / (cols - 1), t * 3.0);
      colors.push(stationColors[j].r, stationColors[j].g, stationColors[j].b);
    }

    if (i < samples) {
      const row0 = i * cols;
      const row1 = (i + 1) * cols;
      for (let j = 0; j < cols - 1; j++) {
        indices.push(row0 + j, row0 + j + 1, row1 + j);
        indices.push(row0 + j + 1, row1 + j + 1, row1 + j);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createOutlandersTrailMaterial(
  tracker: DisposableTracker,
  mats: ReturnType<typeof getSharedHexMaterials>,
  colorHex = 0xb99669
): THREE.MeshStandardMaterial {
  return tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.008,
        roughness: 0.91,
        metalness: 0.01,
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      'terrain'
    )
  );
}

/**
 * Feathers a sculpted mound/crag's lower skirt vertices cleanly into the unified Concept-Sheet-08
 * continental meadow tone so zero hillocks or snow crowns stamp stark sticker edges!
 */
function applyContinentalSkirtGradient(
  geo: THREE.BufferGeometry,
  skirtHex: number,
  midHex: number,
  topHex: number,
  skirtSpan = 0.28,
  topStart = 0.62
): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const pos = geo.attributes.position;
  if (!pos || !geo.boundingBox) return geo;
  const minY = geo.boundingBox.min.y;
  const maxY = geo.boundingBox.max.y;
  const spanY = Math.max(0.001, maxY - minY);

  const cSkirt = new THREE.Color(skirtHex);
  const cMid = new THREE.Color(midHex);
  const cTop = new THREE.Color(topHex);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const hNorm = Math.max(0, Math.min(1, (pos.getY(i) - minY) / spanY));
    if (hNorm < skirtSpan) {
      tmp.copy(cSkirt).lerp(cMid, hNorm / Math.max(0.001, skirtSpan));
    } else if (hNorm < topStart) {
      tmp.copy(cMid);
    } else {
      tmp.copy(cMid).lerp(cTop, (hNorm - topStart) / Math.max(0.001, 1 - topStart));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Weathered mossy First Men standing runestone monolith with subtle carved rune line & mossy base.
 */
function addWeatheredRunestone(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  width: number,
  height: number,
  S: number,
  stoneMat: THREE.Material,
  mossMat: THREE.Material
): void {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  g.position.set(x, y - 0.015 * S, z);
  g.rotation.y = rotY;
  g.rotation.z = ((Math.sin(x * 13 + z * 7) * 0.5) * 0.14);

  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw * 0.86, height * 0.72);
  shape.quadraticCurveTo(hw * 0.65, height, 0, height * 1.03);
  shape.quadraticCurveTo(-hw * 0.68, height * 0.98, -hw * 0.88, height * 0.72);
  shape.closePath();

  const depth = width * 0.42;
  const slabGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: 0.01 * S,
      bevelThickness: 0.01 * S,
      bevelSegments: 1,
      curveSegments: 6,
    })
  );
  slabGeo.translate(0, 0, -depth * 0.5);
  g.add(shadowMesh(slabGeo, stoneMat));

  // Carved shallow First Men vertical & cross rune mark on front face
  const runeStem = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.012 * S, height * 0.44, 0.008 * S)),
    mats.darkSlate
  );
  runeStem.position.set(0, height * 0.5, depth * 0.5 + 0.009 * S);
  g.add(runeStem);

  const runeCross = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(width * 0.42, 0.011 * S, 0.008 * S)),
    mats.darkSlate
  );
  runeCross.position.set(0, height * 0.6, depth * 0.5 + 0.009 * S);
  runeCross.rotation.z = 0.28;
  g.add(runeCross);

  // Mossy turf collar hugging the standing stone base
  const mossGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.SphereGeometry(width * 0.46, 7, 5), {
      topHex: 0xfff8de,
      midHex: 0xe6edd2,
      botHex: 0x4e6456,
      seed: x * 19 + z * 11,
    })
  );
  const mossCap = shadowMesh(mossGeo, mossMat, false, true);
  mossCap.scale.set(1.25, 0.42, 0.95);
  mossCap.position.set(0.01 * S, 0.022 * S, 0.012 * S);
  g.add(mossCap);

  parent.add(g);
}

/**
 * Snug pitched Night's Watch A-frame ranger ridge tent with crossed timber poles & warm campfire doorway glow.
 */
function addRangerRidgeTent(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  width: number,
  height: number,
  length: number,
  S: number,
  canvasMat: THREE.Material
): void {
  const mats = getSharedHexMaterials();
  const g = new THREE.Group();
  g.position.set(x, y - 0.008 * S, z);
  g.rotation.y = rotY;
  g.add(createContactShadow(Math.max(width, length) * 0.68, 0.44, tracker));

  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const tentGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: true,
      bevelSize: 0.005 * S,
      bevelThickness: 0.005 * S,
      bevelSegments: 1,
    })
  );
  tentGeo.translate(0, 0, -length * 0.5);
  g.add(shadowMesh(tentGeo, canvasMat));

  // Subtle snow dusting ridge cap along the tent crest
  const snowCap = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.026 * S, length * 0.92, 6)),
    mats.snowPure,
    false,
    true
  );
  snowCap.rotation.x = Math.PI / 2;
  snowCap.scale.set(1.35, 1, 0.65);
  snowCap.position.set(0, height * 0.92, 0);
  g.add(snowCap);

  // Warm lantern glow tucked inside the front tent flap facing the campfire (+Z)
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-hw * 0.36, 0.005 * S);
  doorShape.lineTo(hw * 0.36, 0.005 * S);
  doorShape.lineTo(0, height * 0.64);
  doorShape.closePath();
  const doorGlow = new THREE.Mesh(
    tracker.trackGeo(new THREE.ShapeGeometry(doorShape)),
    mats.warmLantern
  );
  doorGlow.position.set(0, 0, length * 0.5 + 0.007 * S);
  g.add(doorGlow);

  // Crossed timber A-frame ridge poles at front & back gable
  const poleGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.006 * S, 0.007 * S, height * 1.18, 5)
  );
  for (const endZ of [-length * 0.51, length * 0.51]) {
    for (const side of [-1, 1] as const) {
      const pole = shadowMesh(poleGeo, mats.darkTimber, false, true);
      pole.position.set(side * hw * 0.38, height * 0.56, endZ);
      pole.rotation.z = side * 0.42;
      g.add(pole);
    }
  }

  parent.add(g);
}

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

  // Painterly mossy granite & velvety forest moss materials (reusing cached watercolor shader programs!)
  const mossyRockMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x627360,
        map: mats.northernGranite.map,
        bumpMap: mats.northernGranite.bumpMap,
        bumpScale: 0.022,
        roughness: 0.86,
        envMapIntensity: 0.28,
      }),
      'stone'
    )
  );
  const forestMossMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x6e8c50,
        map: mats.pineEmerald.map,
        bumpMap: mats.pineEmerald.bumpMap,
        bumpScale: 0.016,
        roughness: 0.86,
        envMapIntensity: 0.28,
        vertexColors: true,
      }),
      'foliage'
    )
  );

  // --- Softer Luminous Slate-Indigo Watercolor Mirror Pool (Front-Right Clearing, Concept Sheet 01 #1!) ---
  const poolPos = { x: 0.32 * S, z: 0.28 * S };
  const poolY = yAt(poolPos.x, poolPos.z);

  // Exact organic kidney-pond boundary helper so EVERY shore prop stays strictly OUTSIDE water triangles!
  const poolBoundaryPt = (angle: number, scale = 1.0): [number, number] => {
    const rx = (0.44 + 0.052 * Math.sin(angle * 2 + 0.45) - 0.036 * Math.cos(angle * 3 - 0.6)) * S;
    const rz = (0.31 + 0.034 * Math.cos(angle * 2 - 0.4) - 0.024 * Math.sin(angle * 3 + 0.2)) * S;
    return [
      poolPos.x + Math.cos(angle) * rx * scale,
      poolPos.z + Math.sin(angle) * rz * scale,
    ];
  };

  const buildPondShape = (scale: number): THREE.Shape => {
    const sh = new THREE.Shape();
    const pts = 24;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const [wx, wz] = poolBoundaryPt(a, scale);
      const lx = wx - poolPos.x;
      const ly = -(wz - poolPos.z); // After rotateX(-PI/2), shape +Y maps to world -Z
      if (i === 0) sh.moveTo(lx, ly);
      else sh.lineTo(lx, ly);
    }
    sh.closePath();
    return sh;
  };

  // Soft mossy earthen-stone shore collar ring hugging the pond rim gently (true hollow ring — ZERO overlap under water!)
  const bankShape = buildPondShape(1.13);
  const bankHole = new THREE.Path();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const [wx, wz] = poolBoundaryPt(a, 0.99);
    const lx = wx - poolPos.x;
    const ly = -(wz - poolPos.z);
    if (i === 0) bankHole.moveTo(lx, ly);
    else bankHole.lineTo(lx, ly);
  }
  bankShape.holes.push(bankHole);
  const bankGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(bankShape, {
      depth: 0.032 * S,
      bevelEnabled: true,
      bevelSize: 0.018 * S,
      bevelThickness: 0.01 * S,
      bevelSegments: 1,
    })
  );
  bankGeo.rotateX(-Math.PI / 2);
  const poolBank = shadowMesh(bankGeo, mossyRockMat, false, true);
  poolBank.position.set(poolPos.x, poolY - 0.004 * S, poolPos.z);
  group.add(poolBank);

  // Luminous slate-indigo watercolor water surface (rich painted depth, NOT a pitch-black hole!)
  const poolSurfaceY = poolY + 0.036 * S;
  const godswoodWaterMat = tracker.trackMat(
    createFlowingWaterMaterial('pool', {
      deep: 0x26405c,
      shallow: 0x4f7a9c,
      foam: 0xadd2e6,
      opacity: 0.93,
    })
  );
  const waterGeo = tracker.trackGeo(new THREE.ShapeGeometry(buildPondShape(1.0), 4));
  waterGeo.rotateX(-Math.PI / 2);
  // Normalize UVs smoothly across [0..1] for the flowing watercolor pool shader
  const wPos = waterGeo.attributes.position;
  const wUvs = new Float32Array(wPos.count * 2);
  for (let i = 0; i < wPos.count; i++) {
    wUvs[i * 2] = 0.5 + wPos.getX(i) / (1.02 * S);
    wUvs[i * 2 + 1] = 0.5 + wPos.getZ(i) / (0.74 * S);
  }
  waterGeo.setAttribute('uv', new THREE.BufferAttribute(wUvs, 2));

  const poolWater = new THREE.Mesh(waterGeo, godswoodWaterMat);
  poolWater.position.set(poolPos.x, poolSurfaceY, poolPos.z);
  markAnimated(poolWater);
  group.add(poolWater);

  // Whisper-soft animated slate-sky watercolor ripple shimmer on the mirror pool
  const rippleMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xb6d4e6,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const rippleRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.RingGeometry(0.11 * S, 0.132 * S, 24)),
    rippleMat
  );
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.set(poolPos.x - 0.04 * S, poolSurfaceY + 0.004 * S, poolPos.z - 0.02 * S);
  markAnimated(rippleRing);
  group.add(rippleRing);

  // Ring of mossy boulders & shoreline reeds placed STRICTLY OUTSIDE the water contour (ZERO vertices in water!)
  const rimRockAngles = [0.22, 1.05, 2.24, 3.38, 4.35, 5.45];
  rimRockAngles.forEach((ang, idx) => {
    const [rx, rz] = poolBoundaryPt(ang, 1.44 + (idx % 2) * 0.08);
    addBoulderCluster(
      group,
      tracker,
      rx,
      yAt(rx, rz),
      rz,
      idx % 2 === 0 ? mossyRockMat : mats.northernGranite,
      [(0.068 + (idx % 3) * 0.014) * S, 0.044 * S]
    );
  });

  // Dry-bank shoreline reeds hugging the outer pond bank (strictly outside water triangles!)
  const dryReedPts: Array<[number, number]> = [
    poolBoundaryPt(0.62, 1.28),
    poolBoundaryPt(1.52, 1.3),
    poolBoundaryPt(4.85, 1.28),
    poolBoundaryPt(5.78, 1.3),
  ];
  addShorelineReedsAndFoam(group, tracker, dryReedPts, poolSurfaceY - 0.014 * S, S, {
    foam: false,
    reeds: true,
  });

  // Smooth *Outlanders* warm packed-earth glade trail curving from SW entry (-0.74, +0.88) to the Heart Tree clearing
  const godswoodTrailMat = createOutlandersTrailMaterial(tracker, mats, 0xb5956b);
  const godswoodTrailGeo = tracker.trackGeo(
    buildOutlandersTrailRibbon(
      [
        [-0.74 * S, 0.88 * S],
        [-0.56 * S, 0.56 * S],
        [-0.38 * S, 0.28 * S],
        [-0.24 * S, 0.06 * S],
      ],
      0.095 * S,
      0.08 * S,
      yAt,
      S,
      0.01,
      16,
      false,
      true
    )
  );
  group.add(shadowMesh(godswoodTrailGeo, godswoodTrailMat, false, true));

  // --- Ancient Bone-White Gnarled Weirwood Heart Tree (North-Center Glade, Concept Sheet 01 #1!) ---
  const knollPos = { x: -0.2 * S, z: -0.44 * S };
  const weirwood = new THREE.Group();
  weirwood.position.set(knollPos.x, yAt(knollPos.x, knollPos.z) - 0.012 * S, knollPos.z);
  group.add(weirwood);

  const treeShadow = createContactShadow(0.68 * S, 0.56, tracker);
  treeShadow.position.y = 0.02 * S;
  weirwood.add(treeShadow);

  // 8 primary sinuous bone-white roots sprawling across the mossy glade + 4 forked root tendrils (all strictly dry!)
  const rootAngles = [-2.85, -2.18, -1.52, -0.78, -0.14, 0.42, 1.28, 2.38];
  rootAngles.forEach((a, i) => {
    const reach = (i === 5 || i === 6 ? 0.36 : 0.48 + (i % 3) * 0.05) * S; // Keep SE roots well clear of mirror pool!
    const bend = (i % 2 === 0 ? 1 : -1) * 0.22;
    const endX = Math.cos(a + bend * 0.35) * reach;
    const endZ = Math.sin(a + bend * 0.35) * reach;
    const endY = yAt(knollPos.x + endX, knollPos.z + endZ) - yAt(knollPos.x, knollPos.z) - 0.015 * S;

    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.13 * S, 0.19 * S, Math.sin(a) * 0.13 * S),
      new THREE.Vector3(Math.cos(a + bend) * reach * 0.54, 0.08 * S, Math.sin(a + bend) * reach * 0.54),
      new THREE.Vector3(endX, Math.min(-0.01 * S, endY), endZ),
    ]);
    weirwood.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(rootCurve, 8, 0.044 * S, 6, false)),
        mats.birchWeirwood
      )
    );

    // Secondary gnarly root tendril branching off front/side roots
    if (i % 2 === 0) {
      const subAng = a + (i % 4 === 0 ? 0.34 : -0.34);
      const subCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a + bend) * reach * 0.5, 0.068 * S, Math.sin(a + bend) * reach * 0.5),
        new THREE.Vector3(Math.cos(subAng) * reach * 0.82, 0.025 * S, Math.sin(subAng) * reach * 0.82),
        new THREE.Vector3(Math.cos(subAng) * reach * 1.06, -0.018 * S, Math.sin(subAng) * reach * 1.06),
      ]);
      weirwood.add(
        shadowMesh(
          tracker.trackGeo(new THREE.TubeGeometry(subCurve, 6, 0.022 * S, 5, false)),
          mats.birchWeirwood
        )
      );
    }
  });

  // Noble Ancient Flared Bone-White Weirwood Trunk (`LatheGeometry` + organic bark displacement)
  const trunkProfile = [
    new THREE.Vector2(0.31 * S, 0.0),
    new THREE.Vector2(0.245 * S, 0.1 * S),
    new THREE.Vector2(0.195 * S, 0.26 * S),
    new THREE.Vector2(0.18 * S, 0.44 * S),
    new THREE.Vector2(0.215 * S, 0.58 * S),
    new THREE.Vector2(0.155 * S, 0.63 * S),
  ];
  const trunkGeo = tracker.trackGeo(
    displaceGeometry(new THREE.LatheGeometry(trunkProfile, 14), 0.017 * S, 8, 'weirwood_trunk_v2', {
      pinBottom: true,
    })
  );
  weirwood.add(shadowMesh(trunkGeo, mats.birchWeirwood));

  // Solemn Sculpted Carved Old Gods Face (brow ridge, nose bridge, recessed weeping crimson eyes & somber mouth!)
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0.055 * S, 0.32 * S, 0.172 * S);
  faceGroup.rotation.y = 0.28;
  weirwood.add(faceGroup);

  const sapMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xa4161e,
      emissive: 0x5c090d,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      clearcoat: 0.88,
    })
  );
  const carveShadowMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c5752,
      roughness: 0.9,
    })
  );

  // Sculpted solemn bone-white brow ridge & nose bridge
  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.072 * S, 0.068 * S, -0.008 * S),
    new THREE.Vector3(-0.032 * S, 0.08 * S, 0.012 * S),
    new THREE.Vector3(0, 0.072 * S, 0.016 * S),
    new THREE.Vector3(0.032 * S, 0.08 * S, 0.012 * S),
    new THREE.Vector3(0.072 * S, 0.068 * S, -0.008 * S),
  ]);
  faceGroup.add(
    shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(browCurve, 8, 0.013 * S, 5, false)),
      mats.birchWeirwood
    )
  );
  const noseBridge = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.017 * S, 0.075 * S, 5)),
    mats.birchWeirwood
  );
  noseBridge.position.set(0, 0.025 * S, 0.012 * S);
  noseBridge.scale.set(0.8, 1, 0.9);
  faceGroup.add(noseBridge);

  // Recessed solemn almond eyes + weeping crimson sap teardrops
  for (const side of [-1, 1] as const) {
    const socket = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.024 * S, 7, 5)),
      carveShadowMat
    );
    socket.scale.set(1.25, 0.56, 0.45);
    socket.position.set(side * 0.044 * S, 0.048 * S, 0.002 * S);
    socket.rotation.z = side * -0.16;
    faceGroup.add(socket);

    const eye = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.018 * S, 7, 5)),
      sapMat
    );
    eye.scale.set(1.22, 0.48, 0.48);
    eye.position.set(side * 0.044 * S, 0.048 * S, 0.009 * S);
    eye.rotation.z = side * -0.16;
    faceGroup.add(eye);

    const tearCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.044 * S, 0.036 * S, 0.009 * S),
      new THREE.Vector3(side * 0.048 * S, -0.008 * S, 0.011 * S),
      new THREE.Vector3(side * 0.041 * S, -0.058 * S, 0.006 * S),
    ]);
    faceGroup.add(
      new THREE.Mesh(tracker.trackGeo(new THREE.TubeGeometry(tearCurve, 6, 0.005 * S, 5, false)), sapMat)
    );
  }

  // Solemn downturned carved Old Gods mouth
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.038 * S, -0.048 * S, 0.003 * S),
    new THREE.Vector3(0, -0.034 * S, 0.012 * S),
    new THREE.Vector3(0.038 * S, -0.048 * S, 0.003 * S),
  ]);
  faceGroup.add(
    new THREE.Mesh(
      tracker.trackGeo(new THREE.TubeGeometry(mouthCurve, 6, 0.009 * S, 5, false)),
      carveShadowMat
    )
  );
  const mouthSap = new THREE.Mesh(
    tracker.trackGeo(new THREE.TubeGeometry(mouthCurve, 6, 0.006 * S, 5, false)),
    sapMat
  );
  mouthSap.position.z = 0.004 * S;
  faceGroup.add(mouthSap);

  // 3-Tone Layered Gouache Weirwood Foliage Palette (deep wine shadow -> lush crimson -> sunlit scarlet!)
  const crimsonDeepMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x7b1820,
        emissive: 0x220406,
        emissiveIntensity: 0.14,
        map: mats.weirwoodCrimson.map,
        bumpMap: mats.weirwoodCrimson.bumpMap,
        bumpScale: 0.014,
        roughness: 0.78,
        envMapIntensity: 0.3,
        vertexColors: true,
      }),
      'foliage'
    )
  );
  const crimsonMidMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb7242b,
        emissive: 0x2f0608,
        emissiveIntensity: 0.15,
        map: mats.weirwoodCrimson.map,
        bumpMap: mats.weirwoodCrimson.bumpMap,
        bumpScale: 0.014,
        roughness: 0.74,
        envMapIntensity: 0.3,
        vertexColors: true,
      }),
      'foliage'
    )
  );
  const crimsonScarletMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xde3d34,
        emissive: 0x3b0809,
        emissiveIntensity: 0.16,
        map: mats.weirwoodCrimson.map,
        bumpMap: mats.weirwoodCrimson.bumpMap,
        bumpScale: 0.014,
        roughness: 0.72,
        envMapIntensity: 0.3,
        vertexColors: true,
      }),
      'foliage'
    )
  );

  // 8 gnarled spreading white Weirwood boughs carrying a lush, wide multi-tiered crimson dome!
  const boughConfigs = [
    { cx: -0.48, cy: 0.72, cz: 0.2, r: 0.18 },
    { cx: 0.48, cy: 0.75, cz: -0.14, r: 0.185 },
    { cx: -0.38, cy: 0.74, cz: -0.4, r: 0.18 },
    { cx: 0.36, cy: 0.7, cz: 0.26, r: 0.17 },
    { cx: -0.14, cy: 0.96, cz: -0.1, r: 0.2 },
    { cx: 0.2, cy: 0.92, cz: -0.32, r: 0.175 },
    { cx: -0.26, cy: 0.88, cz: 0.12, r: 0.17 },
    { cx: 0.06, cy: 0.86, cz: 0.28, r: 0.16 },
  ];

  boughConfigs.forEach((b, idx) => {
    const midY = 0.54 + (idx % 2) * 0.06;
    const boughCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.46 * S, 0),
      new THREE.Vector3(b.cx * 0.48 * S, midY * S, b.cz * 0.48 * S),
      new THREE.Vector3(b.cx * 0.96 * S, (b.cy - 0.04) * S, b.cz * 0.96 * S),
    ]);
    weirwood.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(boughCurve, 8, 0.032 * S, 6, false)),
        mats.birchWeirwood
      )
    );

    // Layered deep-burgundy underside -> lush crimson mid-cloud -> sunlit scarlet peak tuft
    const tiers = idx < 4 ? [0, 1] : [0, 1, 2];
    for (const sub of tiers) {
      const subR = b.r * (sub === 0 ? 1.05 : sub === 1 ? 0.82 : 0.66);
      const rawLeaf = new THREE.SphereGeometry(subR * S, 8, 6);
      const organicLeaf = tracker.trackGeo(
        displaceGeometry(rawLeaf, subR * 0.16 * S, 10.5, `weir_cloud_${idx}_${sub}`, {
          faceted: false,
          yScale: 0.52,
        })
      );
      const ly = (b.cy + (sub === 0 ? 0.0 : sub === 1 ? 0.085 : 0.155)) * S;
      applyPainterlyVertexGradient(organicLeaf, {
        topHex: 0xfff6dc,
        midHex: 0xf7f1ec,
        botHex: 0x584468,
        yMin: 0.56 * S,
        yMax: 1.16 * S,
        yOffset: ly,
        seed: idx * 7 + sub * 17,
      });
      const leafMat =
        sub === 0
          ? idx % 2 === 0
            ? crimsonDeepMat
            : crimsonMidMat
          : sub === 1
          ? crimsonMidMat
          : crimsonScarletMat;
      const leafCluster = shadowMesh(organicLeaf, leafMat);
      leafCluster.scale.set(1.26, 0.64, 1.18);
      leafCluster.position.set(
        (b.cx + (sub === 1 ? (idx % 2 === 0 ? 0.09 : -0.09) : sub === 2 ? -0.04 : 0)) * S,
        ly,
        (b.cz + (sub === 1 ? -0.06 : sub === 2 ? 0.05 : 0)) * S
      );
      weirwood.add(leafCluster);
    }
  });

  // Fallen 5-pointed crimson Weirwood leaves carpeting the DRY mossy roots & outer pond banks (ZERO inside water!)
  const fallenLeafGeo = tracker.trackGeo(new THREE.CircleGeometry(0.034 * S, 5));
  fallenLeafGeo.rotateX(-Math.PI / 2);
  const dryLeafSpots: ReadonlyArray<[number, number]> = [
    [-0.48, -0.14],
    [-0.28, -0.06],
    [-0.12, -0.02],
    [-0.56, 0.12],
    [-0.32, 0.16],
    [-0.16, 0.42],
    [-0.42, 0.54],
    [0.14, -0.22],
    [0.44, -0.24],
    [0.72, -0.14],
    [0.88, 0.08],
    [0.64, 0.68],
    [0.16, 0.72],
    [-0.08, -0.78],
  ];
  dryLeafSpots.forEach(([lx, lz], idx) => {
    const leaf = new THREE.Mesh(
      fallenLeafGeo,
      idx % 3 === 0 ? crimsonScarletMat : crimsonMidMat
    );
    leaf.rotation.y = lx * 4.7 + idx * 1.1;
    leaf.position.set(lx * S, yAt(lx * S, lz * S) + 0.018 * S, lz * S);
    group.add(leaf);
  });

  // 4 Weathered Mossy Ancient First Men Standing Runestones framing the sacred clearing (Concept Sheet 01 #1!)
  const runestones: ReadonlyArray<[number, number, number, number, number]> = [
    [-0.84, 0.46, 0.55, 0.135, 0.31], // Front-left sentinel runestone
    [0.98, 0.36, -0.68, 0.14, 0.32],  // Front-right runestone past pond rim
    [0.82, -0.44, -0.95, 0.125, 0.27], // Back-right weathered runestone
    [-0.88, -0.26, 0.92, 0.12, 0.25],  // West mossy runestone
  ];
  for (const [rx, rz, rot, rw, rh] of runestones) {
    addWeatheredRunestone(
      group,
      tracker,
      rx * S,
      yAt(rx * S, rz * S),
      rz * S,
      rot,
      rw * S,
      rh * S,
      S,
      mossyRockMat,
      forestMossMat
    );
  }

  // Mossy woodland shrubs & golden wildflowers tucked around boulders & runestones
  for (const [sx, sz, sc] of [
    [-0.64, 0.62, 0.85],
    [0.84, 0.64, 0.88],
    [-0.78, -0.58, 0.92],
    [0.54, -0.76, 0.86],
  ] as const) {
    addOrganicShrub(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, sc * S, forestMossMat);
  }
  for (const [wx, wz] of [
    [-0.58, 0.36],
    [-0.22, 0.66],
    [0.74, 0.58],
    [0.64, -0.34],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }

  // Dense multi-tone Northern Wolfswood sentinel firs framing the sacred glade (leaving front sightline open!)
  const pinePositions = [
    [-1.14, -0.28, 1.2],
    [-0.96, -0.78, 1.32],
    [-0.46, -1.14, 1.18],
    [0.24, -1.16, 1.24],
    [0.8, -0.9, 1.28],
    [1.12, -0.44, 1.14],
    [-1.08, 0.22, 1.04],
    [1.12, 0.08, 0.96],
    [-1.02, 0.58, 0.88],
  ] as const;

  pinePositions.forEach(([px, pz, sc], idx) => {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat:
        idx % 3 === 0
          ? mats.pineDark
          : idx % 3 === 1
          ? mats.pineEmerald
          : mats.cedarLush,
    });
  });

  // Gentle drifting red Weirwood leaf motes floating through the air beneath the canopy
  const driftingLeaves: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const dl = new THREE.Mesh(fallenLeafGeo, crimsonScarletMat);
    const bx = (-0.28 + (i - 2) * 0.2) * S;
    const bz = (-0.34 + (i % 2) * 0.24) * S;
    dl.position.set(bx, y0 + 0.55 * S, bz);
    markAnimated(dl);
    group.add(dl);
    driftingLeaves.push({ mesh: dl, baseX: bx, baseZ: bz, phase: i * 1.45 });
  }

  return {
    group,
    animate(elapsedSec: number) {
      const t = (elapsedSec * 0.36) % 1;
      const scale = 0.55 + t * 1.6;
      rippleRing.scale.set(scale, scale, 1);
      rippleMat.opacity = Math.sin(t * Math.PI) * 0.16;

      for (const dl of driftingLeaves) {
        const cycle = (elapsedSec * 0.22 + dl.phase) % 1;
        dl.mesh.position.set(
          dl.baseX + Math.sin(elapsedSec * 1.3 + dl.phase) * 0.13 * S,
          y0 + (0.76 - cycle * 0.54) * S,
          dl.baseZ + Math.cos(elapsedSec * 1.05 + dl.phase) * 0.1 * S
        );
        dl.mesh.rotation.set(elapsedSec * 1.5, elapsedSec * 1.1, cycle * 3.1);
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

  const fortCenter = { x: 0.0 * S, z: -0.24 * S };
  const baseY = yAt(fortCenter.x, fortCenter.z);

  // Concept-Sheet-08 Harmonized Frost-Crag & Soft Snow Materials (feather seamlessly into #B4C2AB pale-sage meadow!)
  const frostCragMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.darkSlate.map,
        bumpMap: mats.darkSlate.bumpMap,
        bumpScale: 0.024,
        roughness: 0.86,
        envMapIntensity: 0.26,
        vertexColors: true,
      }),
      'stone'
    )
  );
  const softFrostSnowMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.snowPure.map,
        bumpMap: mats.snowPure.bumpMap,
        bumpScale: 0.014,
        roughness: 0.84,
        envMapIntensity: 0.24,
        vertexColors: true,
      }),
      'stone'
    )
  );

  // Tightly Clustered Craggy Fist Hilltop + Soft Feathered Snow Crown (strictly within r <= 0.95*S, zero stark sticker disk!)
  const lowerHill = createSculptedCrag(
    0.58 * S,
    0.68 * S,
    0.2 * S,
    14,
    3,
    0.036 * S,
    'fist_hill_rock_v2',
    frostCragMat,
    tracker
  );
  applyContinentalSkirtGradient(lowerHill.geometry, 0xb0bea6, 0x6b7780, 0x86929a, 0.36, 0.72);
  lowerHill.position.set(fortCenter.x, baseY + 0.08 * S, fortCenter.z);
  group.add(lowerHill);

  const snowCrown = createSmoothMound(
    0.55 * S,
    0.61 * S,
    0.1 * S,
    16,
    2,
    0.014 * S,
    'fist_hill_snow_v2',
    softFrostSnowMat,
    tracker
  );
  applyContinentalSkirtGradient(snowCrown.geometry, 0xb2c0a8, 0xcad6dc, 0xdce5ea, 0.36, 0.65);
  snowCrown.position.set(fortCenter.x, baseY + 0.21 * S, fortCenter.z);
  group.add(snowCrown);

  // Exposed dark-slate rocky crag outcrops clustered organically around the central Fist hillock (r <= 0.85*S)
  for (const [cx, cz, rad, h] of [
    [0.34, 0.34, 0.17, 0.15],
    [0.02, 0.44, 0.15, 0.13],
    [-0.54, 0.26, 0.145, 0.13],
    [0.62, 0.1, 0.14, 0.14],
  ] as const) {
    const crag = createSculptedCrag(
      rad * 0.52 * S,
      rad * S,
      h * S,
      7,
      2,
      0.024 * S,
      `fist_outcrop_${cx}_${cz}`,
      frostCragMat,
      tracker
    );
    applyContinentalSkirtGradient(crag.geometry, 0xb0bea6, 0x67727c, 0x8c98a0, 0.32, 0.74);
    crag.position.set(cx * S, yAt(cx * S, cz * S) + h * 0.42 * S, cz * S);
    group.add(crag);
  }

  const fortTopY = baseY + 0.26 * S;

  // --- Cohesive Weathered Snow-Capped Stone Ringfort Wall & Sculpted Archway Gate (Concept Sheet 01 #2!) ---
  const ringR = 0.54 * S;
  const wallThick = 0.105 * S;
  const wallH = 0.21 * S;
  const gateAngle = 2.08; // Facing front-southwest toward viewer & winding trail!
  const gateGapHalf = 0.32;

  // Continuous curved dry-stone circular-arc ringfort curtain wall (zero scattered pillar gaps!)
  const wallShape = new THREE.Shape();
  const arcSegs = 24;
  const aStart = gateAngle + gateGapHalf;
  const aEnd = gateAngle + Math.PI * 2 - gateGapHalf;
  const rOut = ringR + wallThick * 0.5;
  const rIn = ringR - wallThick * 0.5;
  for (let i = 0; i <= arcSegs; i++) {
    const a = aStart + (i / arcSegs) * (aEnd - aStart);
    const sx = Math.cos(a) * rOut;
    const sy = -Math.sin(a) * rOut; // Shape +Y maps to world -Z after rotateX(-PI/2)
    if (i === 0) wallShape.moveTo(sx, sy);
    else wallShape.lineTo(sx, sy);
  }
  for (let i = arcSegs; i >= 0; i--) {
    const a = aStart + (i / arcSegs) * (aEnd - aStart);
    wallShape.lineTo(Math.cos(a) * rIn, -Math.sin(a) * rIn);
  }
  wallShape.closePath();

  const ringWallGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(wallShape, {
      depth: wallH,
      bevelEnabled: true,
      bevelSize: 0.009 * S,
      bevelThickness: 0.009 * S,
      bevelSegments: 1,
    })
  );
  ringWallGeo.rotateX(-Math.PI / 2);
  const ringWall = shadowMesh(ringWallGeo, mats.northernGranite);
  ringWall.position.set(fortCenter.x, fortTopY - 0.014 * S, fortCenter.z);
  group.add(ringWall);

  // Weathered crenellation merlons & pillowy snowdrift caps crowning the stone ringfort parapet
  const merlonGeo = tracker.trackGeo(new THREE.BoxGeometry(0.105 * S, 0.056 * S, 0.088 * S));
  const snowCapGeo = tracker.trackGeo(
    displaceGeometry(new THREE.SphereGeometry(0.062 * S, 7, 5), 0.01 * S, 9, 'ring_snow_cap', {
      faceted: false,
      yScale: 0.4,
    })
  );
  const merlonCount = 14;
  for (let i = 0; i < merlonCount; i++) {
    const t = (i + 0.5) / merlonCount;
    const a = aStart + t * (aEnd - aStart);
    const mx = fortCenter.x + Math.cos(a) * ringR;
    const mz = fortCenter.z + Math.sin(a) * ringR;
    const hScale = 0.78 + ((i * 7) % 4) * 0.14; // Subtle weathered ancient ruins silhouette
    const merlon = shadowMesh(merlonGeo, i % 4 === 0 ? mats.frostBoulder : mats.northernGranite);
    merlon.scale.set(1, hScale, 1);
    merlon.position.set(mx, fortTopY + wallH + 0.02 * S * hScale, mz);
    merlon.rotation.y = -a + Math.PI / 2;
    group.add(merlon);

    if (i % 2 === 0) {
      const cap = shadowMesh(snowCapGeo, mats.snowPure, false, true);
      cap.scale.set(1.22, 0.45, 0.88);
      cap.position.set(mx, fortTopY + wallH + 0.048 * S * hScale, mz);
      cap.rotation.y = -a + Math.PI / 2;
      group.add(cap);
    }
  }

  // Sculpted Weathered Stone Ringfort Archway Gatehouse facing the winding snow footpath
  const gateX = fortCenter.x + Math.cos(gateAngle) * ringR;
  const gateZ = fortCenter.z + Math.sin(gateAngle) * ringR;
  const gateRotY = -gateAngle + Math.PI / 2;
  addSculptedArchGate(
    group,
    tracker,
    gateX,
    fortTopY - 0.014 * S,
    gateZ,
    gateRotY,
    0.34 * S,
    0.29 * S,
    0.135 * S,
    mats.northernGranite,
    false
  );
  // Snowdrift cap resting atop the stone gatehouse lintel
  const gateSnow = shadowMesh(snowCapGeo, mats.snowPure, false, true);
  gateSnow.scale.set(2.35, 0.48, 1.05);
  gateSnow.position.set(gateX, fortTopY + 0.285 * S, gateZ);
  gateSnow.rotation.y = gateRotY;
  group.add(gateSnow);

  // Twin Warm Amber Glowing Torches mounted flanking the stone ringfort archway!
  const torchFlames: THREE.Mesh[] = [];
  const torchPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, 0.16 * S, 6));
  const torchCupGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.02 * S, 0.011 * S, 0.032 * S, 6));
  const torchFlameGeo = tracker.trackGeo(new THREE.ConeGeometry(0.022 * S, 0.062 * S, 6));
  const gateTanX = -Math.sin(gateAngle);
  const gateTanZ = Math.cos(gateAngle);
  const gateOutX = Math.cos(gateAngle);
  const gateOutZ = Math.sin(gateAngle);

  for (const side of [-1, 1] as const) {
    const tx = gateX + gateTanX * side * 0.145 * S + gateOutX * 0.088 * S;
    const tz = gateZ + gateTanZ * side * 0.145 * S + gateOutZ * 0.088 * S;
    const ty = fortTopY + 0.06 * S;

    const pole = shadowMesh(torchPoleGeo, mats.weatheredIron, false, true);
    pole.position.set(tx, ty + 0.04 * S, tz);
    group.add(pole);

    const cup = shadowMesh(torchCupGeo, mats.weatheredIron, false, true);
    cup.position.set(tx, ty + 0.125 * S, tz);
    group.add(cup);

    const tFlame = new THREE.Mesh(torchFlameGeo, mats.emberFire);
    tFlame.position.set(tx, ty + 0.162 * S, tz);
    markAnimated(tFlame);
    group.add(tFlame);
    torchFlames.push(tFlame);
  }

  // Weathered timber siege/watch ladder leaning on outer SE ringfort stone wall (Concept Sheet 01 #2!)
  const ladderAng = 0.85;
  const ladderGroup = new THREE.Group();
  ladderGroup.position.set(
    fortCenter.x + Math.cos(ladderAng) * (rOut + 0.045 * S),
    fortTopY - 0.01 * S,
    fortCenter.z + Math.sin(ladderAng) * (rOut + 0.045 * S)
  );
  ladderGroup.rotation.y = -ladderAng + Math.PI / 2;
  ladderGroup.rotation.x = -0.34;
  group.add(ladderGroup);
  const railGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.007 * S, 0.007 * S, 0.24 * S, 5));
  for (const sx of [-0.032, 0.032]) {
    const rail = shadowMesh(railGeo, mats.darkTimber, false, true);
    rail.position.set(sx * S, 0.11 * S, 0);
    ladderGroup.add(rail);
  }
  const rungGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.005 * S, 0.005 * S, 0.064 * S, 5));
  for (let r = 0; r < 4; r++) {
    const rung = shadowMesh(rungGeo, mats.oakTimber, false, true);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, (0.04 + r * 0.05) * S, 0);
    ladderGroup.add(rung);
  }

  // --- Cozy Night's Watch Ringfort Encampment: 3 Pitched Ranger Tents + Crackling Campfire ---
  const rangerCanvasMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x463d38,
        map: mats.yurtFelt.map,
        bumpMap: mats.yurtFelt.bumpMap,
        bumpScale: 0.012,
        roughness: 0.88,
        envMapIntensity: 0.26,
      }),
      'stone'
    )
  );

  // 3 pitched A-frame ranger ridge tents arranged in a semicircle around the central campfire
  const tentSpecs: ReadonlyArray<[number, number, number, number, number]> = [
    [-2.42, 0.28, 0.16, 0.175, 0.21],
    [-1.42, 0.29, 0.15, 0.165, 0.19],
    [-0.44, 0.28, 0.155, 0.17, 0.2],
  ];
  for (const [ang, dist, w, h, len] of tentSpecs) {
    const tx = fortCenter.x + Math.cos(ang) * dist * S;
    const tz = fortCenter.z + Math.sin(ang) * dist * S;
    const rotToCenter = Math.atan2(fortCenter.x - tx, fortCenter.z - tz);
    addRangerRidgeTent(
      group,
      tracker,
      tx,
      fortTopY,
      tz,
      rotToCenter,
      w * S,
      h * S,
      len * S,
      S,
      rangerCanvasMat
    );
  }

  // Hewn timber log benches & supply crates tucked inside the ringfort courtyard
  const benchGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.02 * S, 0.022 * S, 0.16 * S, 7));
  for (const [lx, lz, rot] of [
    [0.24, 0.16, 0.72],
    [-0.22, 0.18, -0.68],
  ] as const) {
    const bench = shadowMesh(benchGeo, mats.darkTimber);
    bench.rotation.z = Math.PI / 2;
    bench.rotation.y = rot;
    bench.position.set(fortCenter.x + lx * S, fortTopY + 0.02 * S, fortCenter.z + lz * S);
    group.add(bench);
  }

  // Crackling Glowing Campfire (hearth stone ring, crossed firewood logs, glowing coals, flames & rising sparks!)
  const fireGroup = new THREE.Group();
  fireGroup.position.set(fortCenter.x + 0.01 * S, fortTopY, fortCenter.z + 0.02 * S);
  group.add(fireGroup);
  fireGroup.add(createContactShadow(0.22 * S, 0.5, tracker));

  const hearthStoneGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(0.028 * S, 0));
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2;
    const stone = shadowMesh(hearthStoneGeo, mats.darkSlate, false, true);
    stone.scale.set(1.15, 0.65, 1.0);
    stone.position.set(Math.cos(a) * 0.125 * S, 0.014 * S, Math.sin(a) * 0.125 * S);
    stone.rotation.y = a;
    fireGroup.add(stone);
  }

  // Crossed charred firewood log teepee + glowing coal bed
  const fireLogGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.013 * S, 0.017 * S, 0.18 * S, 6));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.2;
    const log = shadowMesh(fireLogGeo, mats.darkTimber, false, true);
    log.position.set(Math.cos(a) * 0.048 * S, 0.052 * S, Math.sin(a) * 0.048 * S);
    log.rotation.z = Math.cos(a) * 0.52;
    log.rotation.x = -Math.sin(a) * 0.52;
    fireGroup.add(log);
  }
  const coalBed = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.088 * S, 0.105 * S, 0.028 * S, 10)),
    mats.magmaGlow
  );
  coalBed.position.y = 0.016 * S;
  fireGroup.add(coalBed);

  const flameMat = tracker.trackMat(mats.emberFire.clone());
  const flameMain = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.095 * S, 0.25 * S, 7)),
    flameMat
  );
  flameMain.position.y = 0.145 * S;
  markAnimated(flameMain);
  fireGroup.add(flameMain);

  const flameCore = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.058 * S, 0.185 * S, 6)),
    mats.warmLantern
  );
  flameCore.position.y = 0.128 * S;
  markAnimated(flameCore);
  fireGroup.add(flameCore);

  const sparkGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.015 * S, 0));
  const sparks: THREE.Mesh[] = [];
  for (let sp = 0; sp < 5; sp++) {
    const spark = new THREE.Mesh(sparkGeo, mats.warmLantern);
    markAnimated(spark);
    fireGroup.add(spark);
    sparks.push(spark);
  }

  // --- Lashed Timber Barricade Logs (`chevaux-de-frise`), Snowdrifted Cobbled Footpath & Cut Stump ---
  const addTimberBarricade = (bx: number, bz: number, rotY: number) => {
    const bg = new THREE.Group();
    bg.position.set(bx, yAt(bx, bz), bz);
    bg.rotation.y = rotY;
    const beam = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.026 * S, 0.28 * S, 7)),
      mats.darkTimber
    );
    beam.rotation.z = Math.PI / 2;
    beam.position.y = 0.048 * S;
    bg.add(beam);

    const stakeGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.015 * S, 0.17 * S, 5));
    for (const sx of [-0.08, 0.08]) {
      for (const tilt of [-0.62, 0.62]) {
        const st = shadowMesh(stakeGeo, mats.oakTimber, false, true);
        st.position.set(sx * S, 0.062 * S, 0);
        st.rotation.x = tilt;
        bg.add(st);
      }
    }
    group.add(bg);
  };
  addTimberBarricade(0.56 * S, 0.44 * S, -0.48);
  addTimberBarricade(-0.72 * S, 0.24 * S, 0.56);

  // Smooth *Outlanders* worn-earth highland footpath curving down from the Fist stone archway to (-0.22, +1.02)
  const fistTrailMat = createOutlandersTrailMaterial(tracker, mats, 0xaa9c84);
  const fistTrailGeo = tracker.trackGeo(
    buildOutlandersTrailRibbon(
      [
        [-0.24 * S, 0.26 * S],
        [-0.38 * S, 0.52 * S],
        [-0.34 * S, 0.78 * S],
        [-0.22 * S, 1.02 * S],
      ],
      0.085 * S,
      0.1 * S,
      yAt,
      S,
      0.01,
      16,
      true,
      false
    )
  );
  group.add(shadowMesh(fistTrailGeo, fistTrailMat, false, true));

  // Snow-dusted weathered cut tree stump tucked inside the central highland ring (r = 0.79 <= 0.95*S)
  const stumpX = -0.56 * S;
  const stumpZ = 0.56 * S;
  const stumpY = yAt(stumpX, stumpZ);
  const stump = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.055 * S, 0.075 * S, 0.075 * S, 8)),
    mats.darkTimber
  );
  stump.position.set(stumpX, stumpY + 0.032 * S, stumpZ);
  group.add(stump);
  const stumpSnow = shadowMesh(snowCapGeo, mats.snowPure, false, true);
  stumpSnow.scale.set(0.84, 0.32, 0.84);
  stumpSnow.position.set(stumpX, stumpY + 0.072 * S, stumpZ);
  group.add(stumpSnow);

  // Weathered granite boulders nestled cleanly inside the pale-sage foothills (zero icy-blue rim glare!)
  addBoulderCluster(group, tracker, 0.82 * S, yAt(0.82 * S, 0.2 * S), 0.2 * S, mats.northernGranite, [
    0.13 * S,
    0.085 * S,
  ]);
  addBoulderCluster(group, tracker, -0.82 * S, yAt(-0.82 * S, 0.32 * S), 0.32 * S, mats.northernGranite, [
    0.12 * S,
    0.082 * S,
  ]);

  // Snow-draped Ghibli firs clustering tightly around the Fist hillock; outer southern firs blend into northern green!
  const sentinelPines = [
    [-1.02, -0.24, 1.24, true],
    [-0.88, -0.76, 1.28, true],
    [-0.36, -1.06, 1.2, true],
    [0.34, -1.06, 1.24, true],
    [0.86, -0.76, 1.22, true],
    [1.04, -0.24, 1.16, true],
    [-1.02, 0.36, 1.04, false],
    [0.98, 0.34, 1.04, false],
    [0.72, 0.68, 0.96, false],
  ] as const;

  sentinelPines.forEach(([px, pz, sc, snowy], idx) => {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      snowCapped: snowy,
      foliageMat: idx % 2 === 0 ? mats.pineDark : mats.pineEmerald,
    });
  });

  return {
    group,
    animate(elapsedSec: number) {
      const flicker =
        1 + 0.14 * Math.sin(elapsedSec * 9.3) + 0.08 * Math.cos(elapsedSec * 14.7);
      flameMain.scale.set(
        0.94 + 0.08 * Math.sin(elapsedSec * 7.1),
        flicker,
        0.94 + 0.08 * Math.cos(elapsedSec * 8.3)
      );
      flameMain.rotation.y = elapsedSec * 1.4;
      flameCore.scale.set(0.95, 0.92 + 0.12 * Math.sin(elapsedSec * 11.4), 0.95);
      flameMat.emissiveIntensity = 1.45 + 0.48 * flicker;

      for (let tIdx = 0; tIdx < torchFlames.length; tIdx++) {
        const tf = torchFlames[tIdx];
        const tFlick = 0.92 + 0.16 * Math.sin(elapsedSec * 10.2 + tIdx * 2.1);
        tf.scale.set(0.95, tFlick, 0.95);
      }

      for (let i = 0; i < sparks.length; i++) {
        const cycle = (elapsedSec * 0.72 + i * 0.2) % 1;
        sparks[i].position.set(
          Math.sin(elapsedSec * 3.1 + i * 2.1) * 0.072 * S,
          (0.24 + cycle * 0.34) * S,
          Math.cos(elapsedSec * 2.6 + i * 1.7) * 0.072 * S
        );
        sparks[i].scale.setScalar(1 - cycle * 0.72);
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

  // Exact carved Kingswood brook centerline from `materials.ts`: brookZ = 0.06 * S + x * 0.165
  const brookZAt = (x: number) => 0.06 * S + x * 0.165;
  const brookY = 0.046 * S;
  const brookWidth = 0.25 * S; // Half-width = 0.125 S; every bank prop stays >= 0.175 S from centerline!

  const brookPoints = [
    new THREE.Vector3(-1.52 * S, brookY, brookZAt(-1.52 * S)),
    new THREE.Vector3(-0.76 * S, brookY, brookZAt(-0.76 * S)),
    new THREE.Vector3(0.0, brookY, brookZAt(0.0)),
    new THREE.Vector3(0.74 * S, brookY, brookZAt(0.74 * S)),
    new THREE.Vector3(1.48 * S, brookY, brookZAt(1.48 * S)),
  ];
  const brookCurve = new THREE.CatmullRomCurve3(brookPoints);
  const brookWaterMat = createFlowingWaterMaterial('river');
  const brookMesh = createFlowingRiverRibbon(
    brookCurve,
    brookWidth,
    28,
    brookY,
    brookWaterMat,
    tracker,
    true
  );
  group.add(brookMesh);

  // --- Vaulted Ashlar Stone Arched Bridge — STRICTLY Perpendicular DRY-to-DRY (Concept Sheet 01 #3!) ---
  // Brook tangent T = (0.9866, 0, +0.1628) -> rotation.y = -Math.atan2(0.165, 1) puts local Z strictly across BOTH dry banks!
  const bridgeX = 0.22 * S;
  const bridgeZ = brookZAt(bridgeX);
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(bridgeX, 0, bridgeZ);
  bridgeGroup.rotation.y = -Math.atan2(0.165, 1.0);
  group.add(bridgeGroup);

  const bHalfSpan = 0.31 * S; // Spans 0.62 S cleanly over 0.25 S brook onto BOTH dry banks!
  const bWidth = 0.22 * S;
  const archOpenHalf = 0.15 * S; // Strictly > 0.125 S brook half-width -> piers sit 100% on DRY banks!

  const archProfile = new THREE.Shape();
  archProfile.moveTo(-bHalfSpan, 0.0);
  archProfile.lineTo(-archOpenHalf, 0.0);
  archProfile.absarc(0, 0.03 * S, archOpenHalf, Math.PI, 0, true);
  archProfile.lineTo(bHalfSpan, 0.0);
  archProfile.lineTo(bHalfSpan, 0.145 * S);
  archProfile.quadraticCurveTo(0, 0.265 * S, -bHalfSpan, 0.145 * S);
  archProfile.closePath();

  const bridgeArchGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(archProfile, {
      depth: bWidth,
      bevelEnabled: true,
      bevelSize: 0.008 * S,
      bevelThickness: 0.008 * S,
      bevelSegments: 1,
      curveSegments: 10,
    })
  );
  bridgeArchGeo.translate(0, 0, -bWidth * 0.5);
  bridgeArchGeo.rotateY(Math.PI / 2);
  bridgeGroup.add(shadowMesh(bridgeArchGeo, mats.creamLimestone));

  // Twin curved dressed-ashlar parapet walls + 4 corner bollard piers anchored strictly on dry bank ends!
  const parapetShape = new THREE.Shape();
  parapetShape.moveTo(-bHalfSpan, 0.14 * S);
  parapetShape.quadraticCurveTo(0, 0.26 * S, bHalfSpan, 0.14 * S);
  parapetShape.lineTo(bHalfSpan, 0.195 * S);
  parapetShape.quadraticCurveTo(0, 0.315 * S, -bHalfSpan, 0.195 * S);
  parapetShape.closePath();
  const parapetGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(parapetShape, { depth: 0.03 * S, bevelEnabled: false, curveSegments: 10 })
  );
  parapetGeo.translate(0, 0, -0.015 * S);
  parapetGeo.rotateY(Math.PI / 2);

  // Subtle curved stone arch-ring molding on both outer faces
  const voussoirShape = new THREE.Shape();
  voussoirShape.absarc(0, 0.03 * S, archOpenHalf + 0.022 * S, 0, Math.PI, false);
  voussoirShape.absarc(0, 0.03 * S, archOpenHalf - 0.004 * S, Math.PI, 0, true);
  voussoirShape.closePath();
  const voussoirGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(voussoirShape, { depth: 0.014 * S, bevelEnabled: false, curveSegments: 10 })
  );
  voussoirGeo.translate(0, 0, -0.007 * S);
  voussoirGeo.rotateY(Math.PI / 2);

  const bollardGeo = tracker.trackGeo(new THREE.BoxGeometry(0.044 * S, 0.075 * S, 0.044 * S));
  for (const side of [-1, 1] as const) {
    const wall = shadowMesh(parapetGeo, mats.northernGranite);
    wall.position.x = side * (bWidth * 0.45);
    bridgeGroup.add(wall);

    const archTrim = shadowMesh(voussoirGeo, mats.northernGranite, false, true);
    archTrim.position.x = side * (bWidth * 0.515);
    bridgeGroup.add(archTrim);

    for (const endZ of [-bHalfSpan + 0.015 * S, bHalfSpan - 0.015 * S]) {
      const post = shadowMesh(bollardGeo, mats.northernGranite);
      post.position.set(side * (bWidth * 0.45), 0.175 * S, endZ);
      bridgeGroup.add(post);
    }
  }

  // Dry cobbled approach aprons touching both dry bank ends of the arched bridge
  const apronGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.075 * S, 0.085 * S, 0.016 * S, 8));
  for (const dz of [-0.36 * S, 0.36 * S]) {
    const apron = shadowMesh(apronGeo, mats.northernGranite, false, true);
    apron.scale.set(1.25, 1, 0.78);
    apron.position.set(0, 0.068 * S, dz);
    bridgeGroup.add(apron);
  }

  // --- Ornate Crimson-and-Gold Striped Royal Hunting Pavilion (Northwest Glade, Concept Sheet 01 #3!) ---
  const pavPos = { x: -0.32 * S, z: -0.54 * S };
  const pavilion = new THREE.Group();
  pavilion.position.set(pavPos.x, yAt(pavPos.x, pavPos.z), pavPos.z);
  group.add(pavilion);
  pavilion.add(createContactShadow(0.46 * S, 0.5, tracker));

  const royalCrimsonMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xa2242a,
        map: mats.yurtFelt.map,
        bumpMap: mats.yurtFelt.bumpMap,
        bumpScale: 0.008,
        roughness: 0.78,
        envMapIntensity: 0.28,
        side: THREE.DoubleSide,
      }),
      'stone'
    )
  );
  const royalCreamMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xede2ca,
        map: mats.yurtFelt.map,
        bumpMap: mats.yurtFelt.bumpMap,
        bumpScale: 0.01,
        roughness: 0.84,
        envMapIntensity: 0.28,
        side: THREE.DoubleSide,
      }),
      'stone'
    )
  );

  const tentRadius = 0.34 * S;
  const wallH = 0.23 * S;
  const roofH = 0.3 * S;
  const sides = 12;

  // Grounded circular timber camp platform beneath the royal hunting pavilion
  const tentFloor = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(tentRadius * 1.06, tentRadius * 1.11, 0.04 * S, 20)),
    mats.darkTimber
  );
  tentFloor.position.y = 0.008 * S;
  pavilion.add(tentFloor);

  // Concave swept pavilion roof profile shared across 12 alternating crimson & cream striped gores!
  const roofProfile = [
    new THREE.Vector2(tentRadius * 1.14, 0),
    new THREE.Vector2(tentRadius * 0.86, roofH * 0.28),
    new THREE.Vector2(tentRadius * 0.48, roofH * 0.62),
    new THREE.Vector2(tentRadius * 0.14, roofH * 0.9),
    new THREE.Vector2(0, roofH),
  ];
  const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.009 * S, 0.011 * S, wallH * 1.08, 6));

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const clothMat = i % 2 === 0 ? royalCrimsonMat : royalCreamMat;

    // Alternating crimson-and-cream striped conical pavilion roof gores (Concept Sheet 01 #3!)
    const roofGore = shadowMesh(
      tracker.trackGeo(new THREE.LatheGeometry(roofProfile, 2, a0, a1 - a0)),
      clothMat
    );
    roofGore.position.y = wallH + 0.02 * S;
    pavilion.add(roofGore);

    // Alternating draped pavilion walls with open entrance facing front-southeast (i === 1)
    if (i !== 1) {
      const wallSeg = shadowMesh(
        tracker.trackGeo(
          new THREE.CylinderGeometry(tentRadius, tentRadius * 1.05, wallH, 2, 1, true, a0, a1 - a0)
        ),
        clothMat
      );
      wallSeg.position.y = wallH * 0.5 + 0.02 * S;
      pavilion.add(wallSeg);
    } else {
      // Warm glowing interior hearth lantern visible through the parted royal tent flaps
      const lanternCore = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.105 * S, 0.13 * S, wallH * 0.78, 12)),
        mats.warmLantern
      );
      lanternCore.position.y = wallH * 0.44 + 0.02 * S;
      pavilion.add(lanternCore);
    }

    // Perimeter oak tent poles & guy-stake pegs
    if (i % 2 === 0) {
      const pole = shadowMesh(poleGeo, mats.darkTimber, false, true);
      pole.position.set(
        Math.cos(a0) * tentRadius * 1.03,
        wallH * 0.52 + 0.02 * S,
        Math.sin(a0) * tentRadius * 1.03
      );
      pavilion.add(pole);
    }
  }

  // Scalloped golden drapery valance skirt + antique-brass eaves collar
  const valanceGeo = new THREE.CylinderGeometry(
    tentRadius * 1.11,
    tentRadius * 1.14,
    0.045 * S,
    24,
    1,
    true
  );
  const vPos = valanceGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const vy = vPos.getY(i);
    if (vy < 0) {
      const ang = Math.atan2(vPos.getZ(i), vPos.getX(i));
      vPos.setY(i, vy + Math.sin(ang * 12) * 0.012 * S);
    }
  }
  valanceGeo.computeVertexNormals();
  tracker.trackGeo(valanceGeo);
  const valance = shadowMesh(valanceGeo, mats.goldCloth);
  valance.position.y = wallH - 0.002 * S;
  pavilion.add(valance);

  const goldCollar = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(tentRadius * 1.12, 0.016 * S, 7, 24)),
    mats.brushedBrass
  );
  goldCollar.rotation.x = Math.PI / 2;
  goldCollar.position.y = wallH + 0.022 * S;
  pavilion.add(goldCollar);

  const mast = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.016 * S, 0.24 * S, 8)),
    mats.goldLeaf
  );
  mast.position.y = wallH + roofH + 0.11 * S;
  pavilion.add(mast);

  // Animated Fluttering Royal Cream-Gold Pavilion Peak Pennant
  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, wallH + roofH + 0.21 * S, 0);
  markAnimated(pennantPivot);
  pavilion.add(pennantPivot);

  const pennantFlag = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.048 * S, 0.22 * S, 3)),
    mats.goldCloth
  );
  pennantFlag.rotation.z = -Math.PI / 2;
  pennantFlag.scale.set(0.32, 1, 1);
  pennantFlag.position.set(0.11 * S, -0.018 * S, 0);
  pennantPivot.add(pennantFlag);

  // Smooth *Outlanders* packed-earth bridge approaches welding 1:1 to worldConnections road anchors:
  // North anchor: inside (0.16, -0.44) -> exit (0.06, -0.84); South anchor: inside (0.28, +0.56) -> exit (0.38, +0.90)
  const kwTrailMat = createOutlandersTrailMaterial(tracker, mats, 0xb99669);
  const kwNorthTrailGeo = tracker.trackGeo(
    buildOutlandersTrailRibbon(
      [
        [0.06 * S, -0.84 * S],
        [0.14 * S, -0.46 * S],
        [0.17 * S, -0.22 * S],
      ],
      0.105 * S,
      0.095 * S,
      yAt,
      S,
      0.011,
      12,
      false,
      false
    )
  );
  group.add(shadowMesh(kwNorthTrailGeo, kwTrailMat, false, true));

  const kwSouthTrailGeo = tracker.trackGeo(
    buildOutlandersTrailRibbon(
      [
        [0.27 * S, 0.4 * S],
        [0.28 * S, 0.56 * S],
        [0.38 * S, 0.9 * S],
      ],
      0.095 * S,
      0.105 * S,
      yAt,
      S,
      0.011,
      12,
      false,
      false
    )
  );
  group.add(shadowMesh(kwSouthTrailGeo, kwTrailMat, false, true));

  // --- Cozy Royal Hunting Camp Hearth, Supplies & Crimson-Gold Banner (Strictly Dry & Clear of Bridge Road!) ---
  const campX = 0.42 * S;
  const campZ = -0.42 * S;
  const campY = yAt(campX, campZ);
  const campHearth = new THREE.Group();
  campHearth.position.set(campX, campY, campZ);
  group.add(campHearth);

  const cStoneGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(0.022 * S, 0));
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2;
    const st = shadowMesh(cStoneGeo, mats.northernGranite, false, true);
    st.scale.set(1.15, 0.65, 1);
    st.position.set(Math.cos(a) * 0.082 * S, 0.012 * S, Math.sin(a) * 0.082 * S);
    campHearth.add(st);
  }
  const cLogGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.12 * S, 5));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const lg = shadowMesh(cLogGeo, mats.darkTimber, false, true);
    lg.rotation.z = Math.PI / 2;
    lg.rotation.y = a;
    lg.position.y = 0.018 * S;
    campHearth.add(lg);
  }
  const campFlame = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.042 * S, 0.11 * S, 6)),
    mats.emberFire
  );
  campFlame.position.y = 0.068 * S;
  markAnimated(campFlame);
  campHearth.add(campFlame);

  addCratesAndBarrels(group, tracker, 0.58 * S, yAt(0.58 * S, -0.54 * S), -0.54 * S, -0.5, S);

  // Fluttering crimson-and-gold hunting pennant beside the camp trail (dry north bank, east of bridge road)
  const bannerGroup = new THREE.Group();
  const bPoleX = 0.38 * S;
  const bPoleZ = -0.22 * S;
  const bPoleY = yAt(bPoleX, bPoleZ);
  bannerGroup.position.set(bPoleX, bPoleY, bPoleZ);
  group.add(bannerGroup);
  const bPole = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.009 * S, 0.011 * S, 0.25 * S, 6)),
    mats.darkTimber
  );
  bPole.position.set(0, 0.125 * S, 0);
  bannerGroup.add(bPole);
  const bPennant = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.03 * S, 0.12 * S, 3)),
    royalCrimsonMat
  );
  bPennant.rotation.z = -Math.PI / 2;
  bPennant.scale.set(0.32, 1, 1);
  bPennant.position.set(0.06 * S, 0.215 * S, 0);
  bannerGroup.add(bPennant);

  // --- Iconic Mossy Fallen Hollow Oak Log on the Dry Southwest Bank (Concept Sheet 01 #3!) ---
  const mossMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x6c8d4c,
        map: mats.pineEmerald.map,
        bumpMap: mats.pineEmerald.bumpMap,
        bumpScale: 0.016,
        roughness: 0.86,
        envMapIntensity: 0.28,
        vertexColors: true,
      }),
      'foliage'
    )
  );
  const logX = -0.68 * S;
  const logZ = 0.38 * S;
  const fallenLog = new THREE.Group();
  fallenLog.position.set(logX, yAt(logX, logZ) + 0.044 * S, logZ);
  fallenLog.rotation.y = 0.42;
  group.add(fallenLog);
  fallenLog.add(createContactShadow(0.28 * S, 0.42, tracker));

  const logBody = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.056 * S, 0.072 * S, 0.5 * S, 10)),
    mats.darkTimber
  );
  logBody.rotation.z = Math.PI / 2;
  fallenLog.add(logBody);

  const logBranch = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.02 * S, 0.03 * S, 0.16 * S, 6)),
    mats.oakTimber
  );
  logBranch.position.set(0.06 * S, 0.055 * S, -0.04 * S);
  logBranch.rotation.set(-0.55, 0.2, 0.65);
  fallenLog.add(logBranch);

  const mossStripGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.SphereGeometry(0.045 * S, 7, 5), {
      topHex: 0xfff8de,
      midHex: 0xeaf0d4,
      botHex: 0x4c6652,
      seed: 3.1,
    })
  );
  for (const mx of [-0.12, 0.02, 0.14]) {
    const mPatch = shadowMesh(mossStripGeo, mossMat, false, true);
    mPatch.scale.set(1.65, 0.48, 1.05);
    mPatch.position.set(mx * S, 0.05 * S, 0);
    fallenLog.add(mPatch);
  }

  // --- Mossy Brookside Boulders, Reeds & Colorful Wildflowers — STRICTLY ON DRY BANKS! ---
  // North bank dry points (z <= brookZAt(x) - 0.185 S)
  const northBankReeds: Array<[number, number]> = [
    [-1.08 * S, brookZAt(-1.08 * S) - 0.19 * S],
    [-0.64 * S, brookZAt(-0.64 * S) - 0.19 * S],
    [-0.22 * S, brookZAt(-0.22 * S) - 0.19 * S],
    [0.64 * S, brookZAt(0.64 * S) - 0.19 * S],
    [1.04 * S, brookZAt(1.04 * S) - 0.19 * S],
  ];
  // South bank dry points (z >= brookZAt(x) + 0.195 S)
  const southBankReeds: Array<[number, number]> = [
    [-1.02 * S, brookZAt(-1.02 * S) + 0.2 * S],
    [-0.48 * S, brookZAt(-0.48 * S) + 0.2 * S],
    [-0.14 * S, brookZAt(-0.14 * S) + 0.2 * S],
    [0.66 * S, brookZAt(0.66 * S) + 0.2 * S],
    [1.02 * S, brookZAt(1.02 * S) + 0.2 * S],
  ];
  addShorelineReedsAndFoam(group, tracker, northBankReeds, brookY - 0.008 * S, S, {
    foam: false,
    reeds: true,
  });
  addShorelineReedsAndFoam(group, tracker, southBankReeds, brookY - 0.008 * S, S, {
    foam: false,
    reeds: true,
  });

  // Mossy river boulders nestled along both dry banks (strictly outside brook ribbon!)
  for (const [bx, bz] of [
    [-0.86, brookZAt(-0.86 * S) / S - 0.31],
    [0.6, brookZAt(0.6 * S) / S - 0.3],
    [-0.32, brookZAt(-0.32 * S) / S + 0.3],
    [0.82, brookZAt(0.82 * S) / S + 0.31],
  ] as const) {
    addBoulderCluster(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, mats.northernGranite, [
      0.076 * S,
      0.048 * S,
    ]);
  }

  // Cheerful gold, scarlet & cream woodland wildflowers carpeting both mossy dry banks (Concept Sheet 01 #3!)
  const flowerSpots: ReadonlyArray<[number, number, number]> = [
    [-0.46, 0.3, 0],
    [-0.24, 0.34, 1],
    [0.54, 0.44, 0],
    [0.72, 0.5, 2],
    [-0.82, 0.22, 1],
    [-0.12, -0.22, 0],
    [0.52, -0.18, 1],
    [0.76, -0.1, 0],
  ];
  for (const [wx, wz, tone] of flowerSpots) {
    const fMat =
      tone === 0 ? mats.blossomGold : tone === 1 ? royalCrimsonMat : royalCreamMat;
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, fMat);
  }

  // --- Richer 4-Tone Sunlit Autumn Oak & Maple Canopy Layering (Gold, Rust, Vermilion, Olive!) ---
  const autumnVermilionMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xd6482b,
        map: mats.autumnRusset.map,
        bumpMap: mats.autumnRusset.bumpMap,
        bumpScale: 0.014,
        roughness: 0.78,
        envMapIntensity: 0.3,
        vertexColors: true,
      }),
      'foliage'
    )
  );
  const autumnOliveMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x95a042,
        map: mats.autumnGold.map,
        bumpMap: mats.autumnGold.bumpMap,
        bumpScale: 0.014,
        roughness: 0.82,
        envMapIntensity: 0.3,
        vertexColors: true,
      }),
      'foliage'
    )
  );

  // 14 multi-tone autumn oaks & maples framing the royal pavilion & mossy brook (strictly DRY & clear of plaque!)
  const autumnPalette = [
    mats.autumnGold,
    mats.autumnRusset,
    autumnVermilionMat,
    autumnOliveMat,
  ];
  const autumnCanopy: ReadonlyArray<[number, number, number, number]> = [
    // Lush sunlit north & west forest wall behind the striped royal pavilion
    [-1.02, -0.44, 1.24, 2], // Fiery vermilion maple left of pavilion
    [-0.84, -0.88, 1.28, 0], // Golden oak NW
    [-0.36, -1.12, 1.32, 1], // Warm rust oak N
    [0.18, -1.14, 1.22, 0],  // Sunlit gold oak N-NE
    [0.68, -0.92, 1.26, 2],  // Scarlet-vermilion maple NE
    [1.06, -0.54, 1.18, 3],  // Olive-ochre oak E
    [0.88, -0.18, 1.02, 0],  // Golden oak hugging right brook bank
    [-1.18, -0.78, 1.06, 3], // Olive oak far NW
    // Dry southwest & southeast foreground grove accents framing the brook & stone arch bridge
    [-1.08, 0.28, 1.12, 1],  // Russet oak SW
    [-0.92, 0.64, 1.02, 0],  // Golden oak SW foreground
    [-0.58, 0.72, 0.94, 3],  // Olive oak south-west
    [0.64, 0.68, 1.06, 2],   // Vermilion maple SE
    [1.02, 0.62, 1.02, 0],   // Golden oak far SE
    [0.44, -0.86, 1.08, 1],  // Rust oak behind camp
  ];

  for (const [ox, oz, sc, matIdx] of autumnCanopy) {
    addBroadleafTree(
      group,
      tracker,
      ox * S,
      yAt(ox * S, oz * S),
      oz * S,
      sc * S,
      autumnPalette[matIdx]
    );
  }

  // 2 deep emerald northern pine accents adding lush dark-green depth behind the golden canopy
  for (const [px, pz, sc] of [
    [-0.08, -1.2, 1.02],
    [1.14, -0.22, 0.94],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: mats.pineEmerald,
    });
  }

  // Multi-tone autumn undergrowth shrubs strictly on dry ground (clear of bridge road!)
  for (const [fx, fz, matIdx] of [
    [-0.52, 0.52, 0],
    [0.56, 0.54, 2],
    [0.74, -0.36, 3],
    [-0.88, -0.36, 1],
    [-0.92, 0.22, 0],
  ] as const) {
    addOrganicShrub(
      group,
      tracker,
      fx * S,
      yAt(fx * S, fz * S),
      fz * S,
      0.96 * S,
      autumnPalette[matIdx]
    );
  }

  return {
    group,
    animate(elapsedSec: number) {
      pennantPivot.rotation.y = 0.25 + Math.sin(elapsedSec * 3.4) * 0.32;
      pennantFlag.rotation.x = Math.sin(elapsedSec * 6.2) * 0.18;
      campFlame.scale.set(
        0.92 + 0.1 * Math.sin(elapsedSec * 8.4),
        0.94 + 0.16 * Math.sin(elapsedSec * 11.2),
        0.92 + 0.1 * Math.cos(elapsedSec * 7.6)
      );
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

  const motteCenter = { x: 0.0 * S, z: -0.26 * S };
  const baseY = yAt(motteCenter.x, motteCenter.z);

  // --- Layered Mossy Hillock Steps & Exposed Granite Outcrops (Concept-Sheet-08 Harmonized Olive-Sage!) ---
  const motteTurfMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.meadowEmerald.map,
        bumpMap: mats.meadowEmerald.bumpMap,
        bumpScale: 0.018,
        roughness: 0.86,
        vertexColors: true,
      }),
      'terrain'
    )
  );
  const motteEarthMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.018,
        roughness: 0.88,
        vertexColors: true,
      }),
      'terrain'
    )
  );

  // Tier 1: Lower mossy olive-sage hillock step feathered seamlessly into #8FA65E continental forest meadow
  const tierLower = createSmoothMound(
    0.74 * S,
    0.94 * S,
    0.13 * S,
    14,
    2,
    0.024 * S,
    'deepwood_tier1',
    motteTurfMat,
    tracker
  );
  applyContinentalSkirtGradient(tierLower.geometry, 0x8fa65e, 0x849c56, 0x7c9450, 0.38, 0.72);
  tierLower.position.set(motteCenter.x, baseY + 0.055 * S, motteCenter.z);
  group.add(tierLower);

  // Tier 2: Steep warm-earth hillock bluff feathered into olive-sage at base
  const tierMid = createSmoothMound(
    0.62 * S,
    0.78 * S,
    0.16 * S,
    14,
    2,
    0.022 * S,
    'deepwood_tier2',
    motteEarthMat,
    tracker
  );
  applyContinentalSkirtGradient(tierMid.geometry, 0x859859, 0x9b805c, 0x927856, 0.26, 0.72);
  tierMid.position.set(motteCenter.x, baseY + 0.18 * S, motteCenter.z);
  group.add(tierMid);

  // Tier 3: Lush olive-sage bailey crest pad
  const tierTop = createSmoothMound(
    0.58 * S,
    0.64 * S,
    0.08 * S,
    14,
    2,
    0.014 * S,
    'deepwood_tier3',
    motteTurfMat,
    tracker
  );
  applyContinentalSkirtGradient(tierTop.geometry, 0x947c58, 0x849c56, 0x8da45c, 0.25, 0.65);
  tierTop.position.set(motteCenter.x, baseY + 0.285 * S, motteCenter.z);
  group.add(tierTop);

  const summitY = baseY + 0.32 * S;

  // Exposed mossy granite rock outcrops anchoring the hillside flanks (Concept Sheet 01 #4!)
  for (const [rx, rz, rTop, rBot, h] of [
    [0.24, 0.42, 0.09, 0.16, 0.17],
    [0.54, 0.22, 0.08, 0.14, 0.15],
    [-0.1, 0.46, 0.085, 0.145, 0.16],
    [-0.68, 0.12, 0.08, 0.135, 0.15],
  ] as const) {
    const outcrop = createSculptedCrag(
      rTop * S,
      rBot * S,
      h * S,
      7,
      2,
      0.022 * S,
      `motte_rock_${rx}_${rz}`,
      mats.northernGranite,
      tracker
    );
    outcrop.position.set(rx * S, yAt(rx * S, rz * S) + h * 0.44 * S, rz * S);
    group.add(outcrop);
  }

  // --- Sturdy Sharpened-Log Timber Palisade, Gatehouse Arch & Inner Rampart Walk ---
  const palisadeR = 0.54 * S;
  const gateAngle = 2.15; // Facing front-southwest toward viewer & wooden hillside stairs!
  const stakeCount = 36;
  const stakeGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.01 * S, 0.028 * S, 0.24 * S, 6)
  );

  for (let i = 0; i < stakeCount; i++) {
    const a = (i / stakeCount) * Math.PI * 2;
    const dAng = Math.atan2(Math.sin(a - gateAngle), Math.cos(a - gateAngle));
    if (Math.abs(dAng) < 0.27) continue; // Clean breach for timber gatehouse arch
    const hVar = 0.92 + ((i * 5) % 4) * 0.05;
    const stake = shadowMesh(stakeGeo, i % 2 === 0 ? mats.darkTimber : mats.oakTimber);
    stake.scale.set(1, hVar, 1);
    stake.position.set(
      motteCenter.x + Math.cos(a) * palisadeR,
      summitY + 0.11 * S * hVar,
      motteCenter.z + Math.sin(a) * palisadeR
    );
    group.add(stake);
  }

  // Double horizontal timber binding rails + sturdy inner wooden rampart walk with stanchion posts!
  const railArcLen = Math.PI * 2 - 0.56;
  const railRotZ = -(gateAngle + 0.28);
  for (const ry of [0.09, 0.175]) {
    const bindRail = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(palisadeR * 0.99, 0.012 * S, 5, 26, railArcLen)),
      mats.darkTimber
    );
    bindRail.rotation.x = Math.PI / 2;
    bindRail.rotation.z = railRotZ;
    bindRail.position.set(motteCenter.x, summitY + ry * S, motteCenter.z);
    group.add(bindRail);
  }

  const rampartR = palisadeR * 0.85;
  const rampartWalk = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(rampartR, 0.036 * S, 5, 26, railArcLen)),
    mats.oakTimber
  );
  rampartWalk.rotation.x = Math.PI / 2;
  rampartWalk.rotation.z = railRotZ;
  rampartWalk.scale.set(1, 1, 0.36);
  rampartWalk.position.set(motteCenter.x, summitY + 0.088 * S, motteCenter.z);
  group.add(rampartWalk);

  const stanchionGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.09 * S, 5));
  for (let p = 0; p < 10; p++) {
    const a = gateAngle + 0.34 + (p / 9) * (Math.PI * 2 - 0.68);
    const post = shadowMesh(stanchionGeo, mats.darkTimber, false, true);
    post.position.set(
      motteCenter.x + Math.cos(a) * rampartR,
      summitY + 0.042 * S,
      motteCenter.z + Math.sin(a) * rampartR
    );
    group.add(post);
  }

  // Sturdy Timber Palisade Gatehouse Arch + Pitched Shingled Gate Roof (Concept Sheet 01 #4!)
  const gateX = motteCenter.x + Math.cos(gateAngle) * palisadeR;
  const gateZ = motteCenter.z + Math.sin(gateAngle) * palisadeR;
  const gateRotY = -gateAngle + Math.PI / 2;
  addSculptedArchGate(
    group,
    tracker,
    gateX,
    summitY - 0.01 * S,
    gateZ,
    gateRotY,
    0.29 * S,
    0.27 * S,
    0.11 * S,
    mats.darkTimber,
    false
  );
  // Charming pitched wood-shingled gatehouse lintel roof over the timber arch
  const gateRoofShape = new THREE.Shape();
  gateRoofShape.moveTo(-0.085 * S, 0);
  gateRoofShape.lineTo(0.085 * S, 0);
  gateRoofShape.lineTo(0, 0.068 * S);
  gateRoofShape.closePath();
  const gateRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(gateRoofShape, { depth: 0.34 * S, bevelEnabled: false })
  );
  gateRoofGeo.translate(0, 0, -0.17 * S);
  gateRoofGeo.rotateY(Math.PI / 2);
  const gateRoof = shadowMesh(gateRoofGeo, mats.woodShingle);
  gateRoof.position.set(gateX, summitY + 0.258 * S, gateZ);
  gateRoof.rotation.y = gateRotY;
  group.add(gateRoof);

  // --- Stepped Wooden Hillside Stairway with Handrails & Cobbled Uphill Trail (Concept Sheet 01 #4!) ---
  const stairDirX = Math.cos(gateAngle);
  const stairDirZ = Math.sin(gateAngle);
  const stairTanX = -stairDirZ;
  const stairTanZ = stairDirX;
  const stairStartR = palisadeR + 0.05 * S;
  const stairEndR = 1.02 * S;
  const stairFootX = motteCenter.x + stairDirX * stairEndR;
  const stairFootZ = motteCenter.z + stairDirZ * stairEndR;
  const stairFootY = yAt(stairFootX, stairFootZ) + 0.015 * S;

  const stepGeo = tracker.trackGeo(new THREE.BoxGeometry(0.19 * S, 0.026 * S, 0.062 * S));
  const stairSteps = 9;
  for (let st = 0; st < stairSteps; st++) {
    const t = st / (stairSteps - 1);
    const r = stairStartR + t * (stairEndR - stairStartR);
    const sx = motteCenter.x + stairDirX * r;
    const sz = motteCenter.z + stairDirZ * r;
    const sy = (summitY - 0.01 * S) * (1 - t) + stairFootY * t;
    const tread = shadowMesh(stepGeo, st % 2 === 0 ? mats.oakTimber : mats.darkTimber);
    tread.position.set(sx, sy, sz);
    tread.rotation.y = gateRotY;
    group.add(tread);
  }

  // Twin sloped wooden stair handrails + vertical stair posts
  const railPostGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.009 * S, 0.011 * S, 0.11 * S, 5));
  for (const side of [-1, 1] as const) {
    const pTop = new THREE.Vector3(
      motteCenter.x + stairDirX * stairStartR + stairTanX * side * 0.095 * S,
      summitY + 0.065 * S,
      motteCenter.z + stairDirZ * stairStartR + stairTanZ * side * 0.095 * S
    );
    const pBot = new THREE.Vector3(
      stairFootX + stairTanX * side * 0.095 * S,
      stairFootY + 0.075 * S,
      stairFootZ + stairTanZ * side * 0.095 * S
    );
    const railCurve = new THREE.CatmullRomCurve3([pTop, pBot]);
    group.add(
      shadowMesh(
        tracker.trackGeo(new THREE.TubeGeometry(railCurve, 4, 0.01 * S, 5, false)),
        mats.darkTimber
      )
    );
    for (const ptT of [0.1, 0.55, 0.96]) {
      const px = pTop.x + (pBot.x - pTop.x) * ptT;
      const py = pTop.y + (pBot.y - pTop.y) * ptT - 0.048 * S;
      const pz = pTop.z + (pBot.z - pTop.z) * ptT;
      const post = shadowMesh(railPostGeo, mats.darkTimber, false, true);
      post.position.set(px, py, pz);
      group.add(post);
    }
  }

  // Smooth *Outlanders* packed-earth uphill trail from wooden stair foot (-0.56, +0.59) to SW road mouth (-0.42, +0.98)
  const motteTrailMat = createOutlandersTrailMaterial(tracker, mats, 0xb99669);
  const motteTrailGeo = tracker.trackGeo(
    buildOutlandersTrailRibbon(
      [
        [stairFootX, stairFootZ],
        [-0.5 * S, 0.78 * S],
        [-0.42 * S, 0.98 * S],
      ],
      0.095 * S,
      0.105 * S,
      yAt,
      S,
      0.011,
      14,
      true,
      false
    )
  );
  group.add(shadowMesh(motteTrailGeo, motteTrailMat, false, true));

  // --- Pitched Timber-and-Shingle Glover Longhall (West/Center Bailey, glowing windows & chimney smoke!) ---
  const longhall = new THREE.Group();
  longhall.position.set(motteCenter.x - 0.17 * S, summitY, motteCenter.z - 0.04 * S);
  longhall.rotation.y = 0.34;
  group.add(longhall);
  longhall.add(createContactShadow(0.26 * S, 0.45, tracker));

  // Stone cellar sill + timber planked great-hall walls + oak corner studs
  const hallSill = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.32 * S, 0.048 * S, 0.21 * S)),
    mats.northernGranite
  );
  hallSill.position.y = 0.02 * S;
  longhall.add(hallSill);

  const hallWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.3 * S, 0.155 * S, 0.195 * S)),
    mats.darkTimber
  );
  hallWalls.position.y = 0.115 * S;
  longhall.add(hallWalls);

  const hPostGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.016 * S, 0.17 * S, 5));
  for (const hx of [-0.148, 0.148]) {
    for (const hz of [-0.095, 0.095]) {
      const hp = shadowMesh(hPostGeo, mats.oakTimber, false, true);
      hp.position.set(hx * S, 0.115 * S, hz * S);
      longhall.add(hp);
    }
  }

  // Steep Pitched Wood-Shingled Gable Roof + Oak Ridge Beam & Crossed Gable Horns
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.13 * S, 0);
  gableShape.lineTo(0.13 * S, 0);
  gableShape.lineTo(0, 0.145 * S);
  gableShape.closePath();
  const hallRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(gableShape, { depth: 0.35 * S, bevelEnabled: false })
  );
  hallRoofGeo.translate(0, 0, -0.175 * S);
  hallRoofGeo.rotateY(Math.PI / 2);
  const hallRoof = shadowMesh(hallRoofGeo, mats.woodShingle);
  hallRoof.position.y = 0.185 * S;
  longhall.add(hallRoof);

  const ridgeBeam = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.012 * S, 0.37 * S, 6)),
    mats.oakTimber
  );
  ridgeBeam.rotation.z = Math.PI / 2;
  ridgeBeam.position.y = 0.33 * S;
  longhall.add(ridgeBeam);

  // Warm glowing arched longhall windows along front & back walls + arched hall doorway
  for (const wx of [-0.075, 0.065]) {
    addArchedWindow(
      longhall,
      tracker,
      wx * S,
      0.12 * S,
      0.098 * S,
      0,
      0.044 * S,
      0.056 * S,
      mats.oakTimber,
      mats.warmLantern
    );
  }
  addArchedWindow(
    longhall,
    tracker,
    0.152 * S,
    0.105 * S,
    0,
    Math.PI / 2,
    0.054 * S,
    0.072 * S,
    mats.oakTimber,
    mats.warmLantern
  );

  // Smoking stone hearth chimney rising warmly from the Glover longhall roof!
  addChimneyWithSmoke(longhall, tracker, -0.07 * S, 0.18 * S, -0.055 * S, 0.24 * S, S);

  // --- Northern Timber-and-Shingle Watchtower Keep (Back-Right Bailey, Concept Sheet 01 #4!) ---
  const towerGroup = new THREE.Group();
  towerGroup.position.set(motteCenter.x + 0.19 * S, summitY, motteCenter.z - 0.14 * S);
  towerGroup.rotation.y = 0.28;
  group.add(towerGroup);
  towerGroup.add(createContactShadow(0.28 * S, 0.52, tracker));

  const stonePlinth = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.195 * S, 0.23 * S, 0.11 * S, 8)),
    mats.northernGranite
  );
  stonePlinth.position.y = 0.052 * S;
  towerGroup.add(stonePlinth);

  const towerShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.175 * S, 0.195 * S, 0.37 * S, 4)),
    mats.darkTimber
  );
  towerShaft.rotation.y = Math.PI / 4;
  towerShaft.position.y = 0.27 * S;
  towerGroup.add(towerShaft);

  const postGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.028 * S, 0.48 * S, 5));
  for (const cx of [-0.125, 0.125]) {
    for (const cz of [-0.125, 0.125]) {
      const post = shadowMesh(postGeo, mats.oakTimber);
      post.position.set(cx * S, 0.24 * S, cz * S);
      towerGroup.add(post);
    }
  }

  // Overhanging Flared Timber Hoarding Gallery + Battlements + Glowing Watch Windows
  const hoarding = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.245 * S, 0.21 * S, 0.115 * S, 4)),
    mats.oakTimber
  );
  hoarding.rotation.y = Math.PI / 4;
  hoarding.position.y = 0.485 * S;
  towerGroup.add(hoarding);
  addTowerCrenellations(towerGroup, tracker, 0.178 * S, 0.54 * S, 8, mats.darkTimber, S);

  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    addArchedWindow(
      towerGroup,
      tracker,
      Math.sin(rot) * 0.172 * S,
      0.485 * S,
      Math.cos(rot) * 0.172 * S,
      rot,
      0.062 * S,
      0.052 * S,
      mats.darkTimber,
      mats.warmLantern
    );
  }

  // Steep Textured Wood-Shingled Pyramidal Watchtower Roof + Fluttering House Glover Crimson Banner
  const towerRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.285 * S, 0.25 * S, 4)),
    mats.woodShingle
  );
  towerRoof.position.y = 0.665 * S;
  towerRoof.rotation.y = Math.PI / 4;
  towerGroup.add(towerRoof);

  const bannerPole = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.013 * S, 0.19 * S, 6)),
    mats.silverSteel
  );
  bannerPole.position.set(0, 0.855 * S, 0);
  towerGroup.add(bannerPole);

  const gloverBanner = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.072 * S, 0.01 * S)),
    mats.crimsonCloth
  );
  gloverBanner.position.set(0.058 * S, 0.905 * S, 0);
  markAnimated(gloverBanner);
  towerGroup.add(gloverBanner);

  // --- Lower Woodcutter Yard (Cut Lumber Pile & Crates tucked neatly clear of SE road corridor [0.36,0.68]->[0.56,0.96]!) ---
  const logPilePos = { x: 0.64 * S, z: 0.42 * S };
  const logPile = new THREE.Group();
  logPile.position.set(logPilePos.x, yAt(logPilePos.x, logPilePos.z), logPilePos.z);
  logPile.rotation.y = -0.45;
  group.add(logPile);
  logPile.add(createContactShadow(0.22 * S, 0.42, tracker));

  const cutLogGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.03 * S, 0.03 * S, 0.25 * S, 6));
  for (const [lx, ly] of [
    [-0.064, 0.03],
    [0, 0.03],
    [0.064, 0.03],
    [-0.032, 0.084],
    [0.032, 0.084],
    [0, 0.138],
  ] as const) {
    const cutLog = shadowMesh(cutLogGeo, mats.oakTimber);
    cutLog.rotation.x = Math.PI / 2;
    cutLog.position.set(lx * S, ly * S, 0);
    logPile.add(cutLog);
  }
  addCratesAndBarrels(group, tracker, 0.24 * S, yAt(0.24 * S, 0.56 * S), 0.56 * S, 0.35, S);

  // Mossy undergrowth shrubs & woodland wildflowers tucked around the hillock base
  for (const [sx, sz, sc] of [
    [-0.78, 0.52, 0.92],
    [0.24, 0.68, 0.85],
    [0.82, 0.38, 0.94],
    [-0.84, -0.48, 0.96],
  ] as const) {
    addOrganicShrub(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, sc * S, mats.cedarLush);
  }
  for (const [wx, wz] of [
    [-0.22, 0.72],
    [0.22, 0.56],
    [-0.66, 0.76],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }

  // Dense Multi-Tone Northern Evergreens blanketing flanks, back & hillside base (Concept Sheet 01 #4!)
  const northernEvergreens = [
    [-1.16, -0.24, 1.28],
    [-0.98, -0.8, 1.34],
    [-0.44, -1.16, 1.24],
    [0.32, -1.18, 1.28],
    [0.88, -0.82, 1.3],
    [1.14, -0.26, 1.22],
    [1.06, 0.26, 1.14],
    [-1.06, 0.26, 1.14],
    [-0.86, 0.7, 0.98],
    [0.86, 0.66, 1.0],
  ] as const;

  northernEvergreens.forEach(([px, pz, sc], idx) => {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat:
        idx % 3 === 0
          ? mats.pineDark
          : idx % 3 === 1
          ? mats.cedarLush
          : mats.pineEmerald,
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
