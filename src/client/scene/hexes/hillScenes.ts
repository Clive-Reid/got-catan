/**
 * 3 Collector-Grade Sculpted Game of Thrones Hills Dioramas (`brick`):
 * 1. `dorne_princes_pass` — Sculpted stratified terracotta & rust-red sandstone mesas framing a winding canyon pass, crenellated Dornish onion-domed sandstone watchtower with gilded spire, oasis palms & sun-baked brick stacks.
 * 2. `lannisport_kilns` — Stepped ochre-red clay quarry amphitheater, twin beehive brick kilns with warm glowing ember mouths & rising sparks, timber A-frame crane derrick & neat pallets of fired red bricks.
 * 3. `harrenhal_godseye` — Dramatic dragonfire-melted, candle-wax-drooping blackened-and-crimson colossal ruined towers of Harrenhal atop sculpted clay bluffs beside a glimmering Gods Eye reed-lined cove & brick pits.
 */

import * as THREE from 'three';
import { CoreHillsSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addOrganicShrub,
  addPineTree,
  addSculptedArchGate,
  addSculptedBoat,
  addTowerCrenellations,
  createContactShadow,
  createFlowingWaterMaterial,
  createSculptedCrag,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

function addBrickPallet(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  rotY: number,
  S: number
): void {
  const mats = getSharedHexMaterials();
  const pallet = new THREE.Group();
  pallet.position.set(x, y, z);
  pallet.rotation.y = rotY;
  pallet.add(createContactShadow(0.14 * S, 0.42, tracker));

  const skid = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.19 * S, 0.018 * S, 0.14 * S)),
    mats.oakTimber
  );
  skid.position.y = 0.009 * S;
  pallet.add(skid);

  const brickGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.052 * S, 0.028 * S, 0.036 * S)
  );
  for (let layer = 0; layer < 3; layer++) {
    for (let bx = -1; bx <= 1; bx++) {
      for (let bz = -1; bz <= 1; bz++) {
        const brick = shadowMesh(brickGeo, mats.terracottaBrick);
        brick.position.set(
          bx * 0.056 * S,
          (0.032 + layer * 0.03) * S,
          bz * 0.04 * S
        );
        pallet.add(brick);
      }
    }
  }

  parent.add(pallet);
}

function addOasisPalm(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  leanAngle: number,
  rotY: number,
  scale: number
): void {
  const mats = getSharedHexMaterials();
  const palm = new THREE.Group();
  palm.position.set(x, y, z);
  palm.rotation.y = rotY;
  palm.scale.setScalar(scale);
  palm.add(createContactShadow(0.14, 0.38, tracker));

  for (let seg = 0; seg < 4; seg++) {
    const trunkSeg = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(
          0.022 - seg * 0.002,
          0.026 - seg * 0.002,
          0.11,
          7
        )
      ),
      mats.oakTimber
    );
    trunkSeg.position.set(seg * seg * 0.012 * leanAngle, 0.05 + seg * 0.1, 0);
    trunkSeg.rotation.z = -seg * 0.08 * leanAngle;
    palm.add(trunkSeg);
  }

  const crownPos = new THREE.Vector3(0.11 * leanAngle, 0.42, 0);
  const frondGeo = tracker.trackGeo(new THREE.ConeGeometry(0.042, 0.24, 4));
  for (let f = 0; f < 7; f++) {
    const a = (f / 7) * Math.PI * 2;
    const frond = shadowMesh(frondGeo, mats.palmFrond);
    frond.scale.set(0.35, 1, 1);
    frond.position.set(
      crownPos.x + Math.cos(a) * 0.1,
      crownPos.y - 0.02,
      Math.sin(a) * 0.1
    );
    frond.rotation.y = -a;
    frond.rotation.z = -1.12;
    palm.add(frond);
  }

  parent.add(palm);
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

  // Winding Sandy Canyon Road snaking through Prince's Pass
  const passRoadMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a672,
      map: mats.ochreClay.map,
      bumpMap: mats.ochreClay.bumpMap,
      bumpScale: 0.025,
      roughness: 0.88,
    })
  );
  const canyonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, y0 + 0.012 * S, -1.15 * S),
    new THREE.Vector3(-0.14 * S, y0 + 0.012 * S, -0.45 * S),
    new THREE.Vector3(0.16 * S, y0 + 0.012 * S, 0.12 * S),
    new THREE.Vector3(-0.48 * S, y0 + 0.012 * S, 0.56 * S),
  ]);
  const passRoad = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(canyonCurve, 24, 0.165 * S, 8, false)),
    passRoadMat,
    false,
    true
  );
  passRoad.scale.y = 0.14;
  passRoad.position.y = y0 * 0.86;
  group.add(passRoad);

  // Sculpted Stratified Terracotta & Rust-Red Sedimentary Sandstone Mesas
  const strataMats = [
    mats.ochreClay,
    mats.redSandstone,
    mats.terracottaBrick,
    mats.dornishAdobe,
  ];

  // Western multi-strata displaced mesa
  const westLayers = [
    { rTop: 0.56, rBot: 0.68, h: 0.17, y: 0.085 },
    { rTop: 0.45, rBot: 0.55, h: 0.16, y: 0.24 },
    { rTop: 0.35, rBot: 0.44, h: 0.14, y: 0.38 },
  ];
  const westY = yAt(-0.74 * S, -0.34 * S);
  westLayers.forEach((wl, idx) => {
    const mesa = createSculptedCrag(
      wl.rTop * S,
      wl.rBot * S,
      wl.h * S,
      10,
      2,
      0.042 * S,
      `dorne_west_${idx}`,
      strataMats[idx % strataMats.length],
      tracker
    );
    mesa.position.set(-0.74 * S, westY + wl.y * S, -0.34 * S);
    group.add(mesa);
  });

  // Eastern commanding sculpted mesa plateau supporting the Dornish Watchtower
  const eastPos = { x: 0.62 * S, z: -0.44 * S };
  const eastBaseY = yAt(eastPos.x, eastPos.z);
  const eastLayers = [
    { rTop: 0.58, rBot: 0.69, h: 0.18, y: 0.09 },
    { rTop: 0.48, rBot: 0.57, h: 0.16, y: 0.26 },
  ];
  eastLayers.forEach((el, idx) => {
    const mesa = createSculptedCrag(
      el.rTop * S,
      el.rBot * S,
      el.h * S,
      10,
      2,
      0.04 * S,
      `dorne_east_${idx}`,
      strataMats[(idx + 1) % strataMats.length],
      tracker
    );
    mesa.position.set(eastPos.x, eastBaseY + el.y * S, eastPos.z);
    group.add(mesa);
  });

  const eastMesaTopY = eastBaseY + 0.335 * S;

  // --- Crenellated Dornish Sandstone Watchtower with Gilded Bulbous Onion Dome ---
  const tower = new THREE.Group();
  tower.position.set(eastPos.x, eastMesaTopY, eastPos.z);
  group.add(tower);
  tower.add(createContactShadow(0.28 * S, 0.52, tracker));

  const octagonalShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.185 * S, 0.225 * S, 0.45 * S, 8)),
    mats.dornishAdobe
  );
  octagonalShaft.position.y = 0.225 * S;
  tower.add(octagonalShaft);

  const mosaicBand = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.2 * S, 0.2 * S, 0.048 * S, 8)),
    mats.terracottaBrick
  );
  mosaicBand.position.y = 0.395 * S;
  tower.add(mosaicBand);

  const parapet = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.23 * S, 0.195 * S, 0.062 * S, 8)),
    mats.dornishAdobe
  );
  parapet.position.y = 0.455 * S;
  tower.add(parapet);
  addTowerCrenellations(tower, tracker, 0.22 * S, 0.485 * S, 8, mats.dornishAdobe, S);

  for (let w = 0; w < 4; w++) {
    const a = (w * Math.PI) / 2 + 0.4;
    addArchedWindow(
      tower,
      tracker,
      Math.sin(a) * 0.196 * S,
      0.28 * S,
      Math.cos(a) * 0.196 * S,
      a,
      0.052 * S,
      0.092 * S,
      mats.terracottaBrick,
      mats.warmLantern
    );
  }

  const onionPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.135 * S, 0.01 * S),
    new THREE.Vector2(0.195 * S, 0.085 * S),
    new THREE.Vector2(0.175 * S, 0.165 * S),
    new THREE.Vector2(0.082 * S, 0.245 * S),
    new THREE.Vector2(0.018 * S, 0.315 * S),
    new THREE.Vector2(0.0, 0.345 * S),
  ];
  const onionDome = shadowMesh(
    tracker.trackGeo(new THREE.LatheGeometry(onionPoints, 20)),
    mats.goldLeaf
  );
  onionDome.position.y = 0.49 * S;
  tower.add(onionDome);

  const sunSpire = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.006 * S, 0.015 * S, 0.165 * S, 6)),
    mats.goldLeaf
  );
  sunSpire.position.y = 0.89 * S;
  tower.add(sunSpire);

  const sunDisc = shadowMesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.034 * S, 0)),
    mats.goldLeaf
  );
  sunDisc.position.y = 0.975 * S;
  tower.add(sunDisc);

  // Sculpted Pointed Dornish Sandstone Gateway Arch straddling the canyon pass road!
  addSculptedArchGate(
    group,
    tracker,
    -0.08 * S,
    yAt(-0.08 * S, -0.35 * S),
    -0.35 * S,
    0.22,
    0.46 * S,
    0.3 * S,
    0.11 * S,
    mats.redSandstone,
    true
  );

  // Canyon Live Rippling Oasis Spring, Red Sandstone Boulders & Date-Palm Cluster
  const oasisPos = { x: -0.68 * S, z: 0.3 * S };
  const oasisPool = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.24 * S, 20)),
    createFlowingWaterMaterial('pool', {
      deep: 0x0b5269,
      shallow: 0x1ca3b8,
      foam: 0xdff6ff,
      opacity: 0.94,
    })
  );
  oasisPool.rotation.x = -Math.PI / 2;
  oasisPool.position.set(oasisPos.x, yAt(oasisPos.x, oasisPos.z) + 0.015 * S, oasisPos.z);
  oasisPool.userData.animated = true;
  group.add(oasisPool);

  // Date palms firmly rooted on dry sandy banks framing the turquoise oasis spring (r >= 0.30 from pool center!)
  addOasisPalm(group, tracker, -0.98 * S, yAt(-0.98 * S, 0.24 * S), 0.24 * S, 1.1, 0.4, 1.06 * S);
  addOasisPalm(group, tracker, -0.78 * S, yAt(-0.78 * S, 0.6 * S), 0.6 * S, 0.9, -0.9, 0.94 * S);
  addOasisPalm(group, tracker, -0.38 * S, yAt(-0.38 * S, 0.16 * S), 0.16 * S, 0.8, 1.8, 0.88 * S);

  addBoulderCluster(group, tracker, 0.04 * S, yAt(0.04 * S, -0.92 * S), -0.92 * S, mats.ochreClay, [
    0.15 * S,
    0.1 * S,
  ]);

  addBrickPallet(group, tracker, 0.72 * S, yAt(0.72 * S, 0.26 * S), 0.26 * S, -0.35, S);
  addBrickPallet(group, tracker, 0.92 * S, yAt(0.92 * S, 0.08 * S), 0.08 * S, 0.2, S);

  // --- Pass 5 Lush Red Mountains Canyon Pass Fill: Flanking Sandstone Mesas, Oasis Grove, Desert Merchant Awning & Bricks ---
  for (const [mx, mz, rT, rB, mh, seed, mat] of [
    [-1.12, -0.42, 0.22, 0.4, 0.52, 'dorne_m_nw', mats.redSandstone],
    [-1.18, 0.14, 0.18, 0.34, 0.36, 'dorne_m_w', mats.dornishAdobe],
    [-0.92, 0.66, 0.16, 0.3, 0.24, 'dorne_m_sw', mats.ochreClay],
    [1.14, -0.14, 0.2, 0.36, 0.42, 'dorne_m_e', mats.redSandstone],
    [0.98, 0.54, 0.16, 0.3, 0.26, 'dorne_m_se', mats.dornishAdobe],
    [-0.48, -1.04, 0.2, 0.38, 0.48, 'dorne_m_nnw', mats.ochreClay],
  ] as const) {
    const my = yAt(mx * S, mz * S);
    const mesa = createSculptedCrag(
      rT * S,
      rB * S,
      mh * S,
      8,
      3,
      0.036 * S,
      seed,
      mat,
      tracker
    );
    mesa.position.set(mx * S, my + mh * 0.45 * S, mz * S);
    group.add(mesa);
  }

  // Lush expanded oasis palm grove + desert spice-merchant silk awning beside the pass road
  addOasisPalm(group, tracker, -0.52 * S, yAt(-0.52 * S, 0.54 * S), 0.54 * S, 0.92, 0.6, 0.94 * S);
  addOasisPalm(group, tracker, -0.96 * S, yAt(-0.96 * S, 0.04 * S), 0.04 * S, 1.0, -0.5, 0.96 * S);
  addOasisPalm(group, tracker, 0.84 * S, yAt(0.84 * S, -0.78 * S), -0.78 * S, 0.9, 1.2, 0.92 * S);

  const tentPos = { x: 0.64 * S, z: 0.56 * S };
  const awning = new THREE.Group();
  awning.position.set(tentPos.x, yAt(tentPos.x, tentPos.z), tentPos.z);
  awning.rotation.y = -0.45;
  group.add(awning);
  const canopy = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.22 * S, 0.14 * S, 4)),
    mats.crimsonCloth
  );
  canopy.rotation.y = Math.PI / 4;
  canopy.position.y = 0.2 * S;
  awning.add(canopy);
  for (const [px, pz] of [
    [-0.12, -0.12],
    [0.12, -0.12],
    [-0.12, 0.12],
    [0.12, 0.12],
  ] as const) {
    // Grounded poles extended -0.09 S into the canyon slope so downhill posts never hover (#141)
    const pole = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.01 * S, 0.012 * S, 0.28 * S, 6)),
      mats.oakTimber
    );
    pole.position.set(px * S, 0.045 * S, pz * S);
    awning.add(pole);
  }

  addBrickPallet(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.02 * S), 0.02 * S, 0.55, S);
  addBrickPallet(group, tracker, 0.94 * S, yAt(0.94 * S, 0.34 * S), 0.34 * S, -0.25, S);

  return { group };
}

// ============================================================================
// 2. Lannisport Clay Quarries & Beehive Brick Kilns (`lannisport_kilns`)
// ============================================================================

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

  // Sculpted Stepped Ochre-Red Clay Quarry Amphitheater along the northern arc
  const quarryBenches = [
    { y: 0.065, rOuter: 1.08, mat: mats.ochreClay },
    { y: 0.155, rOuter: 1.04, mat: mats.redSandstone },
    { y: 0.25, rOuter: 0.96, mat: mats.terracottaBrick },
  ];

  quarryBenches.forEach((qb, idx) => {
    const rawBench = new THREE.CylinderGeometry(
      qb.rOuter * S,
      (qb.rOuter + 0.07) * S,
      0.1 * S,
      22,
      2,
      false,
      Math.PI * 0.58,
      Math.PI * 0.84
    );
    const benchGeo = tracker.trackGeo(
      displaceGeometry(rawBench, 0.022 * S, 6, `lannis_quarry_${idx}`, {
        pinBottom: true,
        faceted: false,
      })
    );
    const bench = shadowMesh(benchGeo, qb.mat);
    bench.position.set(0, y0 + qb.y * S, (-0.18 - idx * 0.08) * S);
    group.add(bench);
  });

  // --- Twin Beehive Brick Kilns with Glowing Ember Firebox Mouths & Rising Sparks ---
  const emberMats: THREE.MeshStandardMaterial[] = [];
  const kilnSparks: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
  const sparkGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.016 * S, 0));

  for (const kp of [
    { x: -0.44, z: -0.34, sc: 1.08, rotY: 0.32 },
    { x: 0.22, z: -0.48, sc: 0.98, rotY: -0.18 },
  ]) {
    const kx = kp.x * S;
    const kz = kp.z * S;
    const ky = yAt(kx, kz);
    const kiln = new THREE.Group();
    kiln.position.set(kx, ky, kz);
    kiln.rotation.y = kp.rotY;
    kiln.scale.setScalar(kp.sc * S);
    group.add(kiln);
    kiln.add(createContactShadow(0.36, 0.56, tracker));

    const drum = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.285, 0.318, 0.205, 22)),
      mats.terracottaBrick
    );
    drum.position.y = 0.102;
    kiln.add(drum);

    const dome = shadowMesh(
      tracker.trackGeo(
        new THREE.SphereGeometry(0.287, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)
      ),
      mats.terracottaBrick
    );
    dome.scale.y = 0.95;
    dome.position.y = 0.2;
    kiln.add(dome);

    for (const hy of [0.11, 0.215]) {
      const hoop = shadowMesh(
        tracker.trackGeo(new THREE.TorusGeometry(0.294, 0.012, 6, 24)),
        mats.weatheredIron
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      kiln.add(hoop);
    }

    const vent = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.078, 0.095, 0.085, 16)),
      mats.charredBasalt
    );
    vent.position.y = 0.465;
    kiln.add(vent);

    // Vaulted Brick Kiln Firebox Arch + Glowing Ember Core (no boxy tunnel!)
    addSculptedArchGate(
      kiln,
      tracker,
      0,
      0,
      0.275,
      0,
      0.22,
      0.185,
      0.13,
      mats.charredBasalt,
      false
    );

    const emberMat = tracker.trackMat(mats.emberFire.clone());
    emberMats.push(emberMat);

    const glowingMouth = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.056, 0.062, 0.115, 10)),
      emberMat
    );
    glowingMouth.scale.set(1, 1, 0.55);
    glowingMouth.position.set(0, 0.065, 0.305);
    kiln.add(glowingMouth);

    // Rising kiln flue embers
    for (let sp = 0; sp < 2; sp++) {
      const spark = new THREE.Mesh(sparkGeo, mats.emberFire);
      group.add(spark);
      kilnSparks.push({
        mesh: spark,
        baseX: kx,
        baseY: ky + 0.5 * kp.sc * S,
        baseZ: kz,
        phase: sp * 0.5 + kp.x,
      });
    }
  }

  // --- Timber A-Frame Quarry Crane Derrick Lifting a Suspended Brick Load ---
  const cranePos = { x: 0.76 * S, z: -0.14 * S };
  const crane = new THREE.Group();
  crane.position.set(cranePos.x, yAt(cranePos.x, cranePos.z), cranePos.z);
  crane.rotation.y = -0.75;
  group.add(crane);
  crane.add(createContactShadow(0.24 * S, 0.45, tracker));

  for (const side of [-1, 1] as const) {
    const leg = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.018 * S, 0.025 * S, 0.58 * S, 6)),
      mats.darkTimber
    );
    leg.position.set(side * 0.11 * S, 0.27 * S, 0);
    leg.rotation.z = side * 0.19;
    leg.rotation.x = 0.22;
    crane.add(leg);
  }

  const boom = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.016 * S, 0.022 * S, 0.64 * S, 6)),
    mats.oakTimber
  );
  boom.position.set(0, 0.36 * S, 0.16 * S);
  boom.rotation.x = 0.72;
  crane.add(boom);

  const hoistRope = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.011 * S, 0.32 * S, 6)),
    mats.weatheredIron
  );
  hoistRope.position.set(0, 0.41 * S, 0.38 * S);
  crane.add(hoistRope);

  const suspendedLoad = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.135 * S, 0.082 * S, 0.115 * S)),
    mats.terracottaBrick
  );
  suspendedLoad.position.set(0, 0.23 * S, 0.38 * S);
  crane.add(suspendedLoad);

  addBrickPallet(group, tracker, -0.86 * S, yAt(-0.86 * S, 0.22 * S), 0.22 * S, 0.2, S);
  addBrickPallet(group, tracker, -0.62 * S, yAt(-0.62 * S, 0.46 * S), 0.46 * S, -0.15, S);
  addBrickPallet(group, tracker, 0.64 * S, yAt(0.64 * S, 0.42 * S), 0.42 * S, 0.45, S);

  // --- Pass 5 Lush Lannisport Brickworks Fill: Quarry Terraces, Open-Air Drying Shed, Extra Pallets & Scrub Pines ---
  for (const [qx, qz, rT, rB, qh, seed, mat] of [
    [-1.12, -0.38, 0.22, 0.38, 0.34, 'lk_q_nw', mats.redSandstone],
    [-1.16, 0.22, 0.18, 0.34, 0.24, 'lk_q_w', mats.ochreClay],
    [1.14, -0.34, 0.22, 0.38, 0.32, 'lk_q_ne', mats.terracottaBrick],
    [1.12, 0.3, 0.18, 0.32, 0.22, 'lk_q_e', mats.ochreClay],
    [-0.08, -1.14, 0.24, 0.42, 0.38, 'lk_q_n', mats.redSandstone],
  ] as const) {
    const qy = yAt(qx * S, qz * S);
    const bench = createSculptedCrag(
      rT * S,
      rB * S,
      qh * S,
      8,
      2,
      0.03 * S,
      seed,
      mat,
      tracker
    );
    bench.position.set(qx * S, qy + qh * 0.45 * S, qz * S);
    group.add(bench);
  }

  // Timber-framed open-air brick drying shed on the eastern quarry yard
  const shedPos = { x: 0.94 * S, z: 0.04 * S };
  const shed = new THREE.Group();
  shed.position.set(shedPos.x, yAt(shedPos.x, shedPos.z), shedPos.z);
  shed.rotation.y = -0.38;
  group.add(shed);
  shed.add(createContactShadow(0.28 * S, 0.45, tracker));
  for (const [px, pz] of [
    [-0.16, -0.1],
    [0.16, -0.1],
    [-0.16, 0.1],
    [0.16, 0.1],
  ] as const) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.016 * S, 0.2 * S, 6)),
      mats.darkTimber
    );
    post.position.set(px * S, 0.1 * S, pz * S);
    shed.add(post);
  }
  const shedRoof = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.42 * S, 0.032 * S, 0.28 * S)),
    mats.terracottaTile
  );
  shedRoof.position.y = 0.21 * S;
  shedRoof.rotation.x = 0.16;
  shed.add(shedRoof);
  addBrickPallet(shed, tracker, 0, 0.0, 0, 0.1, S * 0.88);

  // Additional stacked brick pallets, stacked timber firewood cords & coastal scrub pines
  addBrickPallet(group, tracker, -0.88 * S, yAt(-0.88 * S, 0.56 * S), 0.56 * S, 0.6, S);
  addBrickPallet(group, tracker, 0.84 * S, yAt(0.84 * S, 0.58 * S), 0.58 * S, -0.3, S);
  addBrickPallet(group, tracker, -0.96 * S, yAt(-0.96 * S, -0.06 * S), -0.06 * S, 0.35, S);

  for (const [px, pz, sc] of [
    [-0.84, -0.88, 0.82],
    [0.86, -0.86, 0.84],
    [-1.18, 0.52, 0.72],
    [1.18, -0.02, 0.76],
    [0.48, -1.14, 0.78],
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
          1.35 +
          0.45 * Math.sin(elapsedSec * 5.8 + idx * 1.9) +
          0.18 * Math.cos(elapsedSec * 11.4);
        mat.emissiveIntensity = pulse;
      });
      suspendedLoad.rotation.y = Math.sin(elapsedSec * 1.8) * 0.16;
      for (const ks of kilnSparks) {
        const cyc = (elapsedSec * 0.55 + Math.abs(ks.phase)) % 1;
        ks.mesh.position.set(
          ks.baseX + Math.sin(elapsedSec * 2.5 + ks.phase * 5) * 0.05 * S,
          ks.baseY + cyc * 0.26 * S,
          ks.baseZ + Math.cos(elapsedSec * 2.2 + ks.phase * 3) * 0.05 * S
        );
        ks.mesh.scale.setScalar(1 - cyc * 0.72);
      }
    },
  };
}

// ============================================================================
// 3. Scorched Ruins of Harrenhal & the Gods Eye (`harrenhal_godseye`)
// ============================================================================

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

  // Live Animated Rippling Gods Eye Lake Cove recessed seamlessly into the carved eastern depression!
  const godsEyeMat = tracker.trackMat(
    createFlowingWaterMaterial('pool', {
      deep: 0x0e3847,
      shallow: 0x1c6878,
      foam: 0x9fd2e0,
      opacity: 0.94,
    })
  );
  const coveShape = new THREE.Shape();
  coveShape.moveTo(0.2 * S, 0.72 * S);
  coveShape.quadraticCurveTo(0.98 * S, 0.92 * S, 1.5 * S, 0.34 * S);
  coveShape.quadraticCurveTo(1.66 * S, -0.28 * S, 1.2 * S, -0.88 * S);
  coveShape.quadraticCurveTo(0.56 * S, -1.0 * S, 0.24 * S, -0.46 * S);
  coveShape.quadraticCurveTo(0.08 * S, 0.14 * S, 0.2 * S, 0.72 * S);
  coveShape.closePath();

  const coveGeo = tracker.trackGeo(new THREE.ShapeGeometry(coveShape, 20));
  coveGeo.rotateX(-Math.PI / 2);
  const cove = new THREE.Mesh(coveGeo, godsEyeMat);
  cove.position.y = y0 + 0.008 * S;
  cove.userData.animated = true;
  group.add(cove);

  // Pilings-anchored mossy timber Gods Eye lake pier extending solidly from dry western shore into lakebed (#137)
  const jettyGroup = new THREE.Group();
  jettyGroup.position.set(0.36 * S, 0, 0.16 * S);
  group.add(jettyGroup);
  for (const sz of [-0.055, 0.055]) {
    const stringer = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.46 * S, 0.022 * S, 0.022 * S)),
      mats.darkTimber
    );
    stringer.position.set(0, 0.08 * S, sz * S);
    jettyGroup.add(stringer);
  }
  for (const px of [-0.18, 0.0, 0.18]) {
    for (const pz of [-0.055, 0.055]) {
      const piling = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.016 * S, 0.13 * S, 6)),
        mats.darkTimber
      );
      piling.position.set(px * S, 0.04 * S, pz * S);
      jettyGroup.add(piling);
    }
  }
  for (let j = 0; j < 6; j++) {
    const plank = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.056 * S, 0.016 * S, 0.165 * S)),
      mats.oakTimber,
      false,
      true
    );
    plank.position.set((-0.18 + j * 0.072) * S, 0.095 * S, 0);
    jettyGroup.add(plank);
  }
  addBoulderCluster(group, tracker, 0.34 * S, yAt(0.34 * S, -0.84 * S), -0.84 * S, mats.charredBasalt, [
    0.15 * S,
    0.1 * S,
    0.075 * S,
  ]);
  addBoulderCluster(group, tracker, -1.08 * S, yAt(-1.08 * S, -0.52 * S), -0.52 * S, mats.charredBasalt, [
    0.16 * S,
    0.11 * S,
  ]);

  // 2 gnarled charred dead oak trees (trunk + attached limbs grouped cleanly inside grounded THREE.Group!)
  for (const [bx, bz] of [
    [-1.12, 0.08],
    [-0.18, -1.16],
  ] as const) {
    const by = yAt(bx * S, bz * S);
    const deadOak = new THREE.Group();
    deadOak.position.set(bx * S, by, bz * S);
    group.add(deadOak);
    const deadTrunk = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.018 * S, 0.042 * S, 0.28 * S, 6)),
      mats.charredBasalt
    );
    deadTrunk.position.set(0, 0.13 * S, 0);
    deadTrunk.rotation.z = 0.14;
    deadOak.add(deadTrunk);
    for (const side of [-1, 1] as const) {
      const deadLimb = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.016 * S, 0.16 * S, 5)),
        mats.charredBasalt
      );
      deadLimb.position.set(side * 0.05 * S, 0.25 * S, 0);
      deadLimb.rotation.z = -side * 0.65;
      deadOak.add(deadLimb);
    }
  }

  // Tall golden-green cattail reed clusters lining the Gods Eye shore (thickened cleanly to prevent pixel-aliasing)
  const reedMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x62702c, roughness: 0.8 })
  );
  const reedGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.011 * S, 0.014 * S, 0.17 * S, 6)
  );
  for (const [rx, rz] of [
    [0.24, 0.18],
    [0.22, -0.14],
    [0.34, -0.44],
    [0.72, 0.56],
    [0.92, -0.32],
  ] as const) {
    const ry = yAt(rx * S, rz * S);
    for (let k = 0; k < 4; k++) {
      const reed = shadowMesh(reedGeo, reedMat);
      reed.position.set(
        (rx + (k - 1.5) * 0.022) * S,
        ry + 0.08 * S,
        (rz + (k % 2) * 0.024) * S
      );
      reed.rotation.z = (k - 1.5) * 0.09;
      group.add(reed);
    }
  }

  // Sculpted Rust-Red Clay Bluff Platform supporting Harrenhal's Ruined Curtain Wall & Towers
  const bluffPos = { x: -0.28 * S, z: -0.38 * S };
  const bluffBaseY = yAt(bluffPos.x, bluffPos.z);
  const clayBluff = createSculptedCrag(
    0.66 * S,
    0.85 * S,
    0.22 * S,
    12,
    3,
    0.048 * S,
    'harrenhal_bluff',
    mats.ochreClay,
    tracker
  );
  clayBluff.position.set(bluffPos.x, bluffBaseY + 0.095 * S, bluffPos.z);
  group.add(clayBluff);

  const bluffY = bluffBaseY + 0.195 * S;

  // Vitrified crimson-black dragonfire slag (melted by Balerion the Black Dread!)
  const moltenSlagMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b0f13,
      emissive: 0x4c0c0c,
      emissiveIntensity: 0.3,
      bumpMap: mats.charredBasalt.bumpMap,
      bumpScale: 0.04,
      roughness: 0.24,
      metalness: 0.2,
      clearcoat: 0.8,
      clearcoatRoughness: 0.18,
    })
  );

  // --- 3 Colossal Sculpted Dragonfire-Melted Blackened Towers of Harrenhal ---
  const meltedTowers = [
    { x: -0.3, z: -0.5, r: 0.21, h: 0.76, leanX: 0.09, leanZ: 0.07 },
    { x: -0.66, z: -0.24, r: 0.175, h: 0.58, leanX: -0.11, leanZ: 0.06 },
    { x: 0.06, z: -0.34, r: 0.165, h: 0.52, leanX: 0.08, leanZ: 0.09 },
  ];

  for (const mt of meltedTowers) {
    const tGroup = new THREE.Group();
    tGroup.position.set(mt.x * S, bluffY, mt.z * S);
    group.add(tGroup);
    tGroup.add(createContactShadow(mt.r * 1.45 * S, 0.58, tracker));

    const shaft = createSculptedCrag(
      mt.r * 0.82 * S,
      mt.r * 1.1 * S,
      mt.h * S,
      10,
      4,
      0.026 * S,
      `harren_t_${mt.x}`,
      mats.charredBasalt,
      tracker
    );
    shaft.position.y = mt.h * 0.48 * S;
    shaft.rotation.set(mt.leanZ, 0, -mt.leanX);
    tGroup.add(shaft);

    // Drooping candle-wax melted dragonfire drips + slumped battlements
    for (let d = 0; d < 6; d++) {
      const a = (d / 6) * Math.PI * 2;
      const dripLen = (0.17 + (d % 3) * 0.09) * S;
      const drip = shadowMesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.05 * S, dripLen, 6)),
        d % 2 === 0 ? moltenSlagMat : mats.charredBasalt
      );
      drip.rotation.x = Math.PI;
      drip.position.set(
        Math.cos(a) * mt.r * 0.86 * S,
        (mt.h - dripLen * 0.44) * S,
        Math.sin(a) * mt.r * 0.86 * S
      );
      tGroup.add(drip);

      const merlon = shadowMesh(
        tracker.trackGeo(new THREE.SphereGeometry(0.052 * S, 7, 6)),
        d % 3 === 0 ? moltenSlagMat : mats.charredBasalt
      );
      merlon.scale.set(0.9, 1.45, 0.9);
      merlon.position.set(
        Math.cos(a + 0.3) * mt.r * 0.72 * S,
        mt.h * 0.98 * S,
        Math.sin(a + 0.3) * mt.r * 0.72 * S
      );
      tGroup.add(merlon);
    }
  }

  // Ruined Pointed-Arch Gothic Curtain Wall connecting the melted Harrenhal towers!
  addSculptedArchGate(
    group,
    tracker,
    -0.48 * S,
    bluffY,
    -0.37 * S,
    -0.6,
    0.48 * S,
    0.26 * S,
    0.11 * S,
    mats.charredBasalt,
    true
  );

  // Excavated Red-Clay Brick Pit & Stacked Salvaged Masonry Bricks
  const pitPos = { x: -0.82 * S, z: 0.26 * S };
  const clayPit = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.24 * S, 0.2 * S, 0.05 * S, 10)),
    mats.terracottaBrick
  );
  clayPit.position.set(pitPos.x, yAt(pitPos.x, pitPos.z) + 0.022 * S, pitPos.z);
  group.add(clayPit);

  addBrickPallet(group, tracker, -0.64 * S, yAt(-0.64 * S, 0.48 * S), 0.48 * S, 0.4, S);

  // --- Pass 5 Lush Harrenhal Ruined Citadel Fill: Shattered Outer Curtain Walls, Barbican Towers, Charred Oaks & Lake Jetty ---
  // Sweeping ruined outer blackened curtain-wall battlements & 3 broken barbican towers on western & northern bluffs
  for (const [tx, tz, r, h] of [
    [-1.08, -0.14, 0.115, 0.42],
    [-0.96, 0.48, 0.105, 0.32],
    [0.14, -1.04, 0.115, 0.46],
  ] as const) {
    const ty = yAt(tx * S, tz * S);
    const ruinT = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(r * 0.92 * S, r * 1.1 * S, h * S, 8)),
      mats.charredBasalt
    );
    ruinT.position.set(tx * S, ty + h * 0.48 * S, tz * S);
    ruinT.rotation.z = tx < 0 ? 0.08 : -0.06;
    group.add(ruinT);

    // Jagged ruined stone crown shards
    for (let m = 0; m < 4; m++) {
      const a = (m / 4) * Math.PI * 2 + tx;
      const tooth = shadowMesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.036 * S, 0.1 * S, 5)),
        mats.charredBasalt
      );
      tooth.position.set(
        tx * S + Math.cos(a) * r * 0.72 * S,
        ty + h * 0.96 * S,
        tz * S + Math.sin(a) * r * 0.72 * S
      );
      group.add(tooth);
    }
  }

  // Ruined Gothic barbican gatehouse arch & broken curtain segments along the western bluff
  addSculptedArchGate(
    group,
    tracker,
    -1.02 * S,
    yAt(-1.02 * S, 0.18 * S),
    0.18 * S,
    1.35,
    0.34 * S,
    0.24 * S,
    0.09 * S,
    mats.charredBasalt,
    true
  );

  // Gnarled charred dead oaks (grouped cleanly!) & blackened dragonfire rubble piles across the scorched grounds
  for (const [ox, oz, sc] of [
    [-1.12, -0.58, 0.92],
    [-0.56, 0.74, 0.84],
    [-0.58, -1.04, 0.9],
    [0.54, -1.02, 0.86],
  ] as const) {
    const oy = yAt(ox * S, oz * S);
    const charredOak = new THREE.Group();
    charredOak.position.set(ox * S, oy, oz * S);
    group.add(charredOak);
    const trunk = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.044 * S, 0.34 * S * sc, 6)),
      mats.charredBasalt
    );
    trunk.position.set(0, 0.16 * S * sc, 0);
    trunk.rotation.z = (ox < 0 ? 1 : -1) * 0.14;
    charredOak.add(trunk);
    for (let b = 0; b < 3; b++) {
      const ba = b * 2.1 + ox;
      const limb = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.02 * S, 0.18 * S * sc, 5)),
        mats.charredBasalt
      );
      limb.position.set(Math.cos(ba) * 0.06 * S, 0.28 * S * sc, Math.sin(ba) * 0.06 * S);
      limb.rotation.set(Math.sin(ba) * 0.7, ba, Math.cos(ba) * 0.7);
      charredOak.add(limb);
    }
    addBoulderCluster(group, tracker, (ox + 0.12) * S, oy, (oz + 0.08) * S, mats.charredBasalt, [
      0.09 * S,
      0.06 * S,
    ]);
  }

  // Weathered wooden Gods Eye fishing skiff floating right on the lake waterline (y0 + 0.006 S) + dry shoreline shrubs (clear of cove & medallion!)
  addSculptedBoat(group, tracker, 0.82 * S, y0 + 0.006 * S, 0.12 * S, 0.8, 0.94 * S, false);
  for (const [rx, rz] of [
    [-0.64, 0.76],
    [-0.84, -0.82],
    [1.26, -0.74],
    [0.2, -0.9],
  ] as const) {
    addOrganicShrub(group, tracker, rx * S, yAt(rx * S, rz * S), rz * S, 0.92 * S, mats.pineDark);
  }

  return { group };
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
