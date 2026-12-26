/**
 * 4 Collector-Grade Sculpted Game of Thrones Pasture Dioramas (`wool`):
 * 1. `dothraki_sea` — Twin rearing cast-bronze horse statues arching over Vaes Dothrak Horse Gate road, sculpted steppe grass swells, Mother of Mountains crag, domed felt yurts & grazing horses.
 * 2. `highgarden_meadows` — Rolling emerald Mander meadows, veined Carrara marble octagonal rose-pavilion within sculpted concentric hedge-labyrinth rings, grazing white sheep & golden-blossom orchards.
 * 3. `vale_alyssas_tears` — Jagged sculpted Moon-Mountain cliffs, multi-ribbon silver waterfall cascading into billowing mist basin (Alyssa's Tears), dry-stone sheep corral, grazing sheep & Arryn falcon pillar.
 * 4. `tarth_sapphire_downs` — Sculpted jagged white-chalk coastal bluff dropping into sapphire-turquoise cove inlet with animated surf, blue-slate shingled shepherd cottage, wind-bent coastal pines & sheep flock.
 */

import * as THREE from 'three';
import { CorePastureSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addBroadleafTree,
  addHorseMiniature,
  addOrganicShrub,
  addPineTree,
  addSculptedBoat,
  addSheepMiniature,
  addWheatStalkPatch,
  addWoodenRailFence,
  createContactShadow,
  createFlowingWaterMaterial,
  createSculptedCrag,
  createSmoothMound,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

// ============================================================================
// 1. The Dothraki Sea & Vaes Dothrak Horse Gate (`dothraki_sea`)
// ============================================================================

function buildDothrakiSea(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_dothraki_sea';

  // Distant Craggy Mother of Mountains Peak on the far northern horizon
  // (Rolling steppe swells are sculpted directly into the continuous 9-ring hex terrain — ZERO flat pancakes!)
  const peak = createSculptedCrag(
    0.06 * S,
    0.44 * S,
    0.46 * S,
    9,
    4,
    0.055 * S,
    'dothraki_mother_of_mountains',
    mats.darkSlate,
    tracker
  );
  peak.scale.z = 0.78;
  peak.position.set(0, yAt(0, -1.08 * S) + 0.21 * S, -1.08 * S);
  group.add(peak);

  addBoulderCluster(group, tracker, -0.78 * S, yAt(-0.78 * S, -0.24 * S), -0.24 * S, mats.northernGranite, [
    0.11 * S,
    0.075 * S,
  ]);
  addBoulderCluster(group, tracker, 0.84 * S, yAt(0.84 * S, -0.18 * S), -0.18 * S, mats.northernGranite, [
    0.1 * S,
    0.07 * S,
  ]);

  // Stone firepit ring with glowing embers near the western Dothraki yurt
  const fireX = -0.58 * S;
  const fireZ = 0.08 * S;
  const fireY = yAt(fireX, fireZ);
  const fireRing = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.085 * S, 0.022 * S, 6, 12)),
    mats.northernGranite
  );
  fireRing.rotation.x = Math.PI / 2;
  fireRing.position.set(fireX, fireY + 0.018 * S, fireZ);
  group.add(fireRing);
  const fireCoal = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.052 * S, 8, 6)),
    mats.emberFire
  );
  fireCoal.scale.y = 0.5;
  fireCoal.position.set(fireX, fireY + 0.02 * S, fireZ);
  group.add(fireCoal);

  // Winding Contoured Dusty Godsway Road (curved TubeGeometry ribbon, no straight Box!)
  const roadMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa68e62,
      map: mats.ochreClay.map,
      bumpMap: mats.ochreClay.bumpMap,
      bumpScale: 0.018,
      roughness: 0.9,
    })
  );
  const godswayCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04 * S, y0 + 0.014 * S, 0.34 * S),
    new THREE.Vector3(0.04 * S, y0 + 0.014 * S, -0.05 * S),
    new THREE.Vector3(-0.02 * S, y0 + 0.014 * S, -0.45 * S),
    new THREE.Vector3(0.05 * S, y0 + 0.014 * S, -1.04 * S),
  ]);
  const godsway = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(godswayCurve, 22, 0.18 * S, 8, false)),
    roadMat,
    false,
    true
  );
  godsway.scale.y = 0.12;
  godsway.position.y = y0 * 0.88;
  group.add(godsway);

  // --- Monumental Twin Rearing Cast-Bronze Stallions on Tapered Octagonal Pedestals ---
  const gateZ = -0.3 * S;
  for (const side of [-1, 1] as const) {
    const plinthX = side * 0.36 * S;
    const py = yAt(plinthX, gateZ);

    const shadow = createContactShadow(0.28 * S, 0.52, tracker);
    shadow.position.set(plinthX, py + 0.004 * S, gateZ);
    group.add(shadow);

    const lowerPlinth = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.17 * S, 0.215 * S, 0.14 * S, 8)),
      mats.northernGranite
    );
    lowerPlinth.position.set(plinthX, py + 0.07 * S, gateZ);
    group.add(lowerPlinth);

    const upperPlinth = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.135 * S, 0.165 * S, 0.1 * S, 8)),
      mats.agedBronze
    );
    upperPlinth.position.set(plinthX, py + 0.19 * S, gateZ);
    group.add(upperPlinth);

    const rotY = side === -1 ? 0 : Math.PI;
    addHorseMiniature(
      group,
      tracker,
      plinthX - side * 0.03 * S,
      py + 0.24 * S,
      gateZ,
      rotY,
      mats.agedBronze,
      { rearing: true, scale: 2.15 * S }
    );
  }

  // 2 Domed Woven Dothraki Yurts (Gers) with felt grain, woven bands & horse-tail banners
  for (const ys of [
    { x: -0.92, z: 0.22, sc: 1.06 },
    { x: 0.9, z: -0.52, sc: 0.96 },
  ]) {
    const yx = ys.x * S;
    const yz = ys.z * S;
    const yurt = new THREE.Group();
    yurt.position.set(yx, yAt(yx, yz) + 0.015 * S, yz);
    yurt.scale.setScalar(ys.sc * S);
    group.add(yurt);
    yurt.add(createContactShadow(0.29, 0.48, tracker));

    const wall = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.235, 0.145, 22)),
      mats.yurtFelt
    );
    wall.position.y = 0.072;
    yurt.add(wall);

    const wovenBand = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.227, 0.227, 0.03, 22)),
      mats.crimsonCloth
    );
    wovenBand.position.y = 0.128;
    yurt.add(wovenBand);

    const dome = shadowMesh(
      tracker.trackGeo(
        new THREE.SphereGeometry(0.226, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.48)
      ),
      mats.yurtFelt
    );
    dome.scale.y = 0.58;
    dome.position.y = 0.138;
    yurt.add(dome);

    const crownRing = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.056, 0.014, 6, 16)),
      mats.darkTimber
    );
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 0.268;
    yurt.add(crownRing);

    const door = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.075, 0.11, 0.025)),
      mats.darkTimber
    );
    door.position.set(0, 0.055, 0.225);
    yurt.add(door);
  }

  // Grazing Steppe Horses & Fleece Herd on the sculpted grasslands
  const bayCoatMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x623922, roughness: 0.74 })
  );
  const chestnutCoatMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x824424, roughness: 0.74 })
  );
  addHorseMiniature(
    group,
    tracker,
    0.84 * S,
    yAt(0.84 * S, 0.26 * S),
    0.26 * S,
    -0.8,
    bayCoatMat,
    { scale: 0.94 * S }
  );
  addHorseMiniature(
    group,
    tracker,
    -0.78 * S,
    yAt(-0.78 * S, -0.68 * S),
    -0.68 * S,
    0.65,
    chestnutCoatMat,
    { scale: 0.9 * S }
  );

  for (const [sx, sz, rot, sc] of [
    [0.62, 0.52, 1.1, 0.96],
    [-0.64, 0.58, -0.5, 0.94],
    [0.98, -0.04, 2.2, 0.92],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, sc * S);
  }

  // --- Pass 5 Lush Vaes Dothrak Steppe Encampment Fill: 3 More Yurts (5 Total!), Campfires, Steppe Grass & Horse Herd ---
  for (const ey of [
    { x: -1.04, z: -0.44, sc: 0.92, rot: 0.9 },
    { x: 1.02, z: -0.48, sc: 0.94, rot: -0.85 },
    { x: -0.88, z: 0.42, sc: 0.84, rot: 0.3 },
  ]) {
    const yy = yAt(ey.x * S, ey.z * S);
    const yurt = new THREE.Group();
    yurt.position.set(ey.x * S, yy, ey.z * S);
    yurt.rotation.y = ey.rot;
    yurt.scale.setScalar(ey.sc * S);
    group.add(yurt);
    yurt.add(createContactShadow(0.28, 0.48, tracker));

    const wall = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.23, 0.14, 20)),
      mats.yurtFelt
    );
    wall.position.y = 0.07;
    yurt.add(wall);
    const band = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.225, 0.012, 6, 22)),
      mats.crimsonCloth
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.125;
    yurt.add(band);
    const dome = shadowMesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.225, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      mats.yurtFelt
    );
    dome.scale.y = 0.58;
    dome.position.y = 0.14;
    yurt.add(dome);
    const ring = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.056, 0.014, 6, 16)),
      mats.darkTimber
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.268;
    yurt.add(ring);
  }

  // Sweeping vertical golden Dothraki Sea steppe grass tussocks (ZERO flat pancake discs!)
  for (const [gx, gz, rot] of [
    [-1.12, 0.08, 0.4],
    [1.1, 0.18, -0.5],
    [-0.52, -0.94, 0.2],
    [0.54, -0.92, -0.3],
    [0.86, 0.58, 0.6],
    [-0.66, -0.26, -0.4],
  ] as const) {
    addWheatStalkPatch(
      group,
      tracker,
      gx * S,
      yAt(gx * S, gz * S),
      gz * S,
      4,
      3,
      0.095 * S,
      rot,
      S * 0.86,
      mats.steppeGrass
    );
  }

  // Expanding the Dothraki Khalasar horse herd (4 extra sculpted horses + Mother-of-Mountains crags + banners)
  const palominoMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb89662, roughness: 0.72 })
  );
  const blackCoatMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a2625, roughness: 0.7 })
  );
  for (const [hx, hz, rot, mat, sc] of [
    [-0.36, 0.34, 0.9, blackCoatMat, 0.92],
    [0.44, 0.24, -1.1, palominoMat, 0.9],
    [0.72, -0.78, 2.2, bayCoatMat, 0.88],
    [-1.16, 0.36, 0.4, chestnutCoatMat, 0.86],
  ] as const) {
    addHorseMiniature(group, tracker, hx * S, yAt(hx * S, hz * S), hz * S, rot, mat, {
      scale: sc * S,
    });
  }

  // Mother-of-Mountains weathered sandstone crag spurs anchoring the northern steppe horizon
  for (const [cx, cz, rB, ch, seed] of [
    [-0.64, -1.08, 0.3, 0.36, 'doth_crag_nw'],
    [0.68, -1.04, 0.28, 0.32, 'doth_crag_ne'],
    [0.02, -1.24, 0.32, 0.42, 'doth_crag_n'],
  ] as const) {
    const cy = yAt(cx * S, cz * S);
    const crag = createSculptedCrag(
      0.08 * S,
      rB * S,
      ch * S,
      7,
      3,
      0.04 * S,
      seed,
      mats.goldenLimestone,
      tracker
    );
    crag.position.set(cx * S, cy + ch * 0.45 * S, cz * S);
    group.add(crag);
  }

  return { group };
}

// ============================================================================
// 2. Highgarden Rose-Labyrinth Meadows (`highgarden_meadows`)
// ============================================================================

function buildHighgardenMeadows(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_highgarden_meadows';

  const center = { x: 0, z: -0.32 * S };
  const baseY = yAt(center.x, center.z);

  // Sculpted Limestone-Rimmed Emerald Garden Terrace under the Labyrinth
  const terraceRim = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.92 * S, 1.02 * S, 0.065 * S, 24)),
    mats.creamLimestone
  );
  terraceRim.position.set(center.x, baseY + 0.025 * S, center.z);
  group.add(terraceRim);

  const gardenTurf = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.88 * S, 0.9 * S, 0.025 * S, 24)),
    mats.meadowEmerald
  );
  gardenTurf.position.set(center.x, baseY + 0.056 * S, center.z);
  group.add(gardenTurf);

  const gardenY = baseY + 0.068 * S;

  // --- Veined White-Marble Octagonal Rose Pavilion at Labyrinth Heart ---
  const pavilion = new THREE.Group();
  pavilion.position.set(center.x, gardenY, center.z);
  group.add(pavilion);
  pavilion.add(createContactShadow(0.36 * S, 0.5, tracker));

  const step1 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.28 * S, 0.315 * S, 0.048 * S, 8)),
    mats.carraraMarble
  );
  step1.position.y = 0.024 * S;
  pavilion.add(step1);

  const step2 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.24 * S, 0.265 * S, 0.042 * S, 8)),
    mats.carraraMarble
  );
  step2.position.y = 0.066 * S;
  pavilion.add(step2);

  // Warm rose-lantern inner glow beneath the marble pavilion dome
  const innerGlow = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.05 * S, 0.06 * S, 0.16 * S, 8)),
    mats.warmLantern
  );
  innerGlow.position.y = 0.17 * S;
  pavilion.add(innerGlow);

  const colGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.018 * S, 0.023 * S, 0.245 * S, 10)
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const col = shadowMesh(colGeo, mats.carraraMarble);
    col.position.set(Math.cos(a) * 0.2 * S, 0.205 * S, Math.sin(a) * 0.2 * S);
    pavilion.add(col);
  }

  const cornice = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.255 * S, 0.232 * S, 0.042 * S, 8)),
    mats.carraraMarble
  );
  cornice.position.y = 0.34 * S;
  pavilion.add(cornice);

  const goldTrim = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.234 * S, 0.013 * S, 8, 24)),
    mats.goldLeaf
  );
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.position.y = 0.36 * S;
  pavilion.add(goldTrim);

  const dome = shadowMesh(
    tracker.trackGeo(
      new THREE.SphereGeometry(0.215 * S, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)
    ),
    mats.carraraMarble
  );
  dome.position.y = 0.355 * S;
  pavilion.add(dome);

  const roseStem = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.018 * S, 0.065 * S, 8)),
    mats.goldLeaf
  );
  roseStem.position.y = 0.58 * S;
  pavilion.add(roseStem);

  const roseBloom = shadowMesh(
    tracker.trackGeo(new THREE.DodecahedronGeometry(0.05 * S, 1)),
    mats.goldLeaf
  );
  roseBloom.scale.y = 0.72;
  roseBloom.position.y = 0.625 * S;
  pavilion.add(roseBloom);

  // --- 3 Smooth Curved Extruded Topiary Hedge-Labyrinth Rings (zero segmented Box blocks!) ---
  const ringConfigs = [
    { r: 0.42 * S, h: 0.115 * S, arcs: 4, rotOffset: 0.0, gapRad: 0.36 },
    { r: 0.62 * S, h: 0.105 * S, arcs: 5, rotOffset: 0.62, gapRad: 0.28 },
    { r: 0.82 * S, h: 0.098 * S, arcs: 6, rotOffset: 0.31, gapRad: 0.24 },
  ];

  const roseBudGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(0.022 * S, 0));

  for (const rc of ringConfigs) {
    const sector = (Math.PI * 2) / rc.arcs;
    const arcLen = sector - rc.gapRad;
    const halfThick = 0.04 * S;
    for (let i = 0; i < rc.arcs; i++) {
      const startAngle = rc.rotOffset + i * sector;
      const midAngle = startAngle + arcLen * 0.5;
      if (rc.r > 0.75 * S && Math.sin(midAngle) > 0.78) continue;

      // Smooth curved arc shape in XZ via ExtrudeGeometry with rounded bevel crown!
      const arcShape = new THREE.Shape();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const a = startAngle + (s / segs) * arcLen;
        const px = Math.cos(a) * (rc.r + halfThick);
        const py = -Math.sin(a) * (rc.r + halfThick);
        if (s === 0) arcShape.moveTo(px, py);
        else arcShape.lineTo(px, py);
      }
      for (let s = segs; s >= 0; s--) {
        const a = startAngle + (s / segs) * arcLen;
        const px = Math.cos(a) * (rc.r - halfThick);
        const py = -Math.sin(a) * (rc.r - halfThick);
        arcShape.lineTo(px, py);
      }
      arcShape.closePath();

      const arcGeo = tracker.trackGeo(
        new THREE.ExtrudeGeometry(arcShape, {
          depth: rc.h * 0.82,
          bevelEnabled: true,
          bevelSize: 0.015 * S,
          bevelThickness: 0.018 * S,
          bevelSegments: 2,
        })
      );
      arcGeo.rotateX(-Math.PI / 2);
      const hedgeArc = shadowMesh(arcGeo, mats.hedgeBoxwood);
      hedgeArc.position.set(center.x, gardenY, center.z);
      group.add(hedgeArc);

      for (let b = 0; b < 3; b++) {
        const a = startAngle + ((b + 0.5) / 3) * arcLen;
        const bud = new THREE.Mesh(
          roseBudGeo,
          (i + b) % 2 === 0 ? mats.crimsonCloth : mats.blossomGold
        );
        bud.position.set(
          center.x + Math.cos(a) * rc.r,
          gardenY + rc.h + 0.008 * S,
          center.z + Math.sin(a) * rc.r
        );
        group.add(bud);
      }
    }
  }

  // Golden-Blossom Reach Orchard Trees & Grazing White Sheep
  for (const [tx, tz, sc] of [
    [-1.02, -0.44, 0.96],
    [1.02, -0.42, 0.98],
    [-0.58, -1.12, 0.92],
    [0.58, -1.1, 0.9],
  ] as const) {
    addBroadleafTree(
      group,
      tracker,
      tx * S,
      yAt(tx * S, tz * S),
      tz * S,
      sc * S,
      mats.blossomGold
    );
  }

  for (const [sx, sz, rot] of [
    [-0.92, 0.24, 0.5],
    [-0.68, 0.58, 1.2],
    [0.94, 0.22, -0.8],
    [0.7, 0.56, 2.4],
    [-1.12, -0.02, 0.2],
    [1.1, -0.04, -1.6],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, 0.98 * S);
  }

  return { group };
}

// ============================================================================
// 3. Vale Pastures & Alyssa's Tears (`vale_alyssas_tears`)
// ============================================================================

function buildValeAlyssasTears(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_vale_alyssas_tears';

  // Sculpted Craggy Moon-Mountain Slate Escarpment along the northern rim
  const cliffConfigs = [
    { x: -0.34, z: -0.88, rTop: 0.22, rBot: 0.48, h: 0.9 },
    { x: -0.78, z: -0.66, rTop: 0.16, rBot: 0.42, h: 0.7 },
    { x: 0.14, z: -0.94, rTop: 0.18, rBot: 0.44, h: 0.78 },
  ];
  for (const cc of cliffConfigs) {
    const cy = yAt(cc.x * S, cc.z * S);
    const cliff = createSculptedCrag(
      cc.rTop * S,
      cc.rBot * S,
      cc.h * S,
      9,
      4,
      0.065 * S,
      `vale_cliff_${cc.x}`,
      mats.darkSlate,
      tracker
    );
    cliff.position.set(cc.x * S, cy + cc.h * 0.46 * S, cc.z * S);
    group.add(cliff);

    const cap = createSmoothMound(
      cc.rTop * 0.88 * S,
      cc.rTop * 1.04 * S,
      0.055 * S,
      14,
      1,
      0.014 * S,
      `vale_cap_${cc.x}`,
      mats.meadowEmerald,
      tracker
    );
    cap.position.set(cc.x * S, cy + cc.h * 0.94 * S, cc.z * S);
    group.add(cap);
  }

  // --- Alyssa's Tears Live Flowing Silver Waterfall & Concentric-Ripple Mist Plunge Basin ---
  const poolPos = { x: -0.26 * S, z: -0.34 * S };
  const poolY = yAt(poolPos.x, poolPos.z);
  const poolSurfaceY = poolY + 0.036 * S;

  // Carved dark-slate alpine basin lip cradling the plunge pool cleanly above the sloping cliff base
  const basinCollar = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.41 * S, 0.46 * S, 0.056 * S, 20)),
    mats.darkSlate
  );
  basinCollar.position.set(poolPos.x, poolSurfaceY - 0.03 * S, poolPos.z);
  group.add(basinCollar);

  const plungePoolMat = createFlowingWaterMaterial('pool');
  const plungePool = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.37 * S, 26)),
    plungePoolMat
  );
  plungePool.rotation.x = -Math.PI / 2;
  plungePool.position.set(poolPos.x, poolSurfaceY, poolPos.z);
  plungePool.userData.animated = true;
  group.add(plungePool);

  // Real GPU-scrolling cascading silver-cyan waterfall ribbon plunging down the Moon-Mountain escarpment!
  const cascadeMat = createFlowingWaterMaterial('waterfall');
  const upperFall = new THREE.Mesh(
    tracker.trackGeo(new THREE.PlaneGeometry(0.18 * S, 0.84 * S, 1, 8)),
    cascadeMat
  );
  upperFall.position.set(-0.3 * S, poolY + 0.44 * S, -0.54 * S);
  upperFall.rotation.x = -0.24;
  upperFall.userData.animated = true;
  group.add(upperFall);

  const mistPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry((0.075 + i * 0.013) * S, 10, 8)),
      mats.waterFoam
    );
    puff.position.set(
      poolPos.x + (i - 2) * 0.068 * S,
      poolY + 0.056 * S,
      poolPos.z - 0.1 * S + (i % 2) * 0.05 * S
    );
    group.add(puff);
    mistPuffs.push(puff);
  }

  // --- Rounded Organic Dry-Stone Alpine Sheep Corral (no boxy blocks!) ---
  const corralCenter = { x: 0.56 * S, z: -0.14 * S };
  const corralR = 0.4 * S;
  const stoneCount = 20;
  for (let i = 0; i < stoneCount; i++) {
    if (i === 7 || i === 8) continue;
    const a = (i / stoneCount) * Math.PI * 2;
    const wx = corralCenter.x + Math.cos(a) * corralR;
    const wz = corralCenter.z + Math.sin(a) * corralR;
    const stoneWall = shadowMesh(
      tracker.trackGeo(
        displaceGeometry(
          new THREE.DodecahedronGeometry(0.068 * S, 1),
          0.014 * S,
          16,
          `corral_st_${i}`,
          { faceted: true }
        )
      ),
      mats.northernGranite
    );
    stoneWall.scale.set(1.45, 0.72, 0.85);
    stoneWall.position.set(wx, yAt(wx, wz) + 0.042 * S, wz);
    stoneWall.rotation.y = -a + Math.PI / 2;
    group.add(stoneWall);
  }

  // Rustic twin timber rail fence gate firmly grounded by twin vertical oak gate posts (#137)
  const gateX = corralCenter.x - 0.34 * S;
  const gateZ = corralCenter.z + 0.18 * S;
  const gateY = yAt(gateX, gateZ);
  const gateGroup = new THREE.Group();
  gateGroup.position.set(gateX, gateY, gateZ);
  gateGroup.rotation.y = 1.05;
  group.add(gateGroup);
  for (const px of [-0.095, 0.095]) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.015 * S, 0.018 * S, 0.12 * S, 6)),
      mats.darkTimber
    );
    post.position.set(px * S, 0.042 * S, 0);
    gateGroup.add(post);
  }
  for (const gy of [0.032, 0.068]) {
    const rail = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.011 * S, 0.22 * S, 6)),
      mats.oakTimber
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.y = gy * S;
    gateGroup.add(rail);
  }

  // --- Pale-Stone House Arryn Falcon Watch-Pillar on western alpine crag ---
  const pillarPos = { x: -0.88 * S, z: 0.14 * S };
  const spurY = yAt(pillarPos.x, pillarPos.z);
  const pillarSpur = createSculptedCrag(
    0.19 * S,
    0.29 * S,
    0.15 * S,
    9,
    2,
    0.03 * S,
    'vale_falcon_spur',
    mats.northernGranite,
    tracker
  );
  pillarSpur.position.set(pillarPos.x, spurY + 0.07 * S, pillarPos.z);
  group.add(pillarSpur);

  const pillarGroup = new THREE.Group();
  pillarGroup.position.set(pillarPos.x, spurY + 0.14 * S, pillarPos.z);
  group.add(pillarGroup);

  const shaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.052 * S, 0.074 * S, 0.44 * S, 12)),
    mats.carraraMarble
  );
  shaft.position.y = 0.22 * S;
  pillarGroup.add(shaft);

  const capital = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.095 * S, 0.056 * S, 0.052 * S, 12)),
    mats.carraraMarble
  );
  capital.position.y = 0.46 * S;
  pillarGroup.add(capital);

  const falconBody = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.034 * S, 0.115 * S, 6)),
    mats.silverSteel
  );
  falconBody.position.y = 0.535 * S;
  pillarGroup.add(falconBody);

  // Sculpted swept-wing silver Arryn Falcon atop watch-pillar
  for (const side of [-1, 1] as const) {
    const wCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.535 * S, 0),
      new THREE.Vector3(side * 0.075 * S, 0.57 * S, -0.015 * S),
      new THREE.Vector3(side * 0.145 * S, 0.545 * S, -0.032 * S),
    ]);
    const wing = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(wCurve, 8, 0.015 * S, 6, false)),
      mats.silverSteel
    );
    wing.scale.set(1, 0.52, 1.5);
    pillarGroup.add(wing);
  }

  for (const [sx, sz, rot] of [
    [0.48, -0.22, 0.4],
    [0.68, -0.06, -1.1],
    [0.54, 0.06, 2.1],
    [0.14, 0.18, -0.4],
    [-0.56, 0.32, 0.9],
    [0.82, 0.42, -1.8],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, 0.98 * S);
  }

  addBoulderCluster(group, tracker, 0.66 * S, yAt(0.66 * S, -0.84 * S), -0.84 * S, mats.northernGranite, [
    0.14 * S,
    0.09 * S,
  ]);

  // --- Pass 5 Lush Vale Alpine Meadow Fill: Flanking Slate Foothills, Shepherd Cottage, 10 Alpine Pines, Fences & Flock ---
  for (const [fx, fz, rT, rB, fh, seed] of [
    [-1.12, -0.44, 0.14, 0.34, 0.48, 'vale_sp_nw'],
    [0.86, -0.78, 0.14, 0.34, 0.44, 'vale_sp_ne'],
    [-1.18, 0.12, 0.12, 0.3, 0.32, 'vale_sp_w'],
    [1.12, -0.34, 0.12, 0.3, 0.32, 'vale_sp_e'],
  ] as const) {
    const fy = yAt(fx * S, fz * S);
    const spur = createSculptedCrag(
      rT * S,
      rB * S,
      fh * S,
      7,
      3,
      0.045 * S,
      seed,
      mats.darkSlate,
      tracker
    );
    spur.position.set(fx * S, fy + fh * 0.45 * S, fz * S);
    group.add(spur);
  }

  // Steep-roofed Vale stone shepherd cottage with true rectangular pitched slate gable roof (zero skewed cone!)
  const vCot = new THREE.Group();
  vCot.position.set(0.96 * S, yAt(0.96 * S, 0.18 * S), 0.18 * S);
  vCot.rotation.y = -0.68;
  group.add(vCot);
  vCot.add(createContactShadow(0.24 * S, 0.46, tracker));
  const vcWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.28 * S, 0.17 * S, 0.21 * S)),
    mats.creamLimestone
  );
  vcWalls.position.y = 0.085 * S;
  vCot.add(vcWalls);
  const vcGable = new THREE.Shape();
  vcGable.moveTo(-0.13 * S, 0);
  vcGable.lineTo(0.13 * S, 0);
  vcGable.lineTo(0, 0.155 * S);
  vcGable.closePath();
  const vcRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(vcGable, { depth: 0.32 * S, bevelEnabled: false })
  );
  vcRoofGeo.translate(0, 0, -0.16 * S);
  vcRoofGeo.rotateY(Math.PI / 2);
  const vcRoof = shadowMesh(vcRoofGeo, mats.slateShingle);
  vcRoof.position.y = 0.165 * S;
  vCot.add(vcRoof);

  // Lush alpine pine & spruce grove framing the waterfall valley + split-rail fences + expanded mountain sheep flock
  for (const [px, pz, sc] of [
    [-1.12, -0.08, 0.95],
    [-1.02, 0.44, 0.88],
    [-0.78, 0.68, 0.84],
    [1.16, -0.06, 0.92],
    [1.04, 0.56, 0.84],
    [0.54, -1.04, 0.9],
    [-0.96, -0.78, 0.92],
    [1.14, -0.58, 0.86],
    [-0.56, 0.78, 0.78],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: px < 0 ? mats.pineDark : mats.pineEmerald,
    });
  }
  addWoodenRailFence(group, tracker, -0.78 * S, yAt(-0.78 * S, 0.34 * S), 0.34 * S, 0.46 * S, 0.45, S);
  addWoodenRailFence(group, tracker, 0.74 * S, yAt(0.74 * S, 0.64 * S), 0.64 * S, 0.44 * S, -0.48, S);

  for (const [sx, sz, rot] of [
    [-0.84, 0.14, 0.6],
    [-0.68, 0.48, -0.9],
    [-0.38, 0.38, 1.5],
    [0.62, 0.48, -0.4],
    [0.92, -0.26, 2.0],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, 0.92 * S);
  }
  for (const [bx, bz] of [
    [-0.94, 0.24],
    [0.44, 0.48],
    [0.92, -0.46],
  ] as const) {
    addOrganicShrub(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, 1.0 * S, mats.meadowEmerald, mats.blossomGold);
  }

  return {
    group,
    animate(elapsedSec: number) {
      for (let i = 0; i < mistPuffs.length; i++) {
        const s = 0.86 + 0.24 * Math.sin(elapsedSec * 3.4 + i * 1.3);
        mistPuffs[i].scale.set(s * 1.22, s * 0.78, s);
      }
    },
  };
}

// ============================================================================
// 4. Sapphire Downs of Tarth (`tarth_sapphire_downs`)
// ============================================================================

function buildTarthSapphireDowns(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_tarth_sapphire_downs';

  // Live Animated Flowing Sapphire-Turquoise Narrow Sea Cove Inlet recessed seamlessly along the eastern shore!
  const coveMat = createFlowingWaterMaterial('cove');
  const coveShape = new THREE.Shape();
  coveShape.moveTo(0.28 * S, 0.84 * S);
  coveShape.quadraticCurveTo(1.06 * S, 0.9 * S, 1.54 * S, 0.34 * S);
  coveShape.quadraticCurveTo(1.68 * S, -0.32 * S, 1.2 * S, -0.94 * S);
  coveShape.quadraticCurveTo(0.62 * S, -1.0 * S, 0.3 * S, -0.52 * S);
  coveShape.quadraticCurveTo(0.18 * S, 0.16 * S, 0.28 * S, 0.84 * S);
  coveShape.closePath();

  const coveGeo = tracker.trackGeo(new THREE.ShapeGeometry(coveShape, 20));
  coveGeo.rotateX(-Math.PI / 2);
  const coveWater = new THREE.Mesh(coveGeo, coveMat);
  coveWater.position.y = 0.056 * S;
  coveWater.userData.animated = true;
  group.add(coveWater);

  // Animated white sea-foam surf line kissing the chalk cliff base
  const surfArc = new THREE.Mesh(
    tracker.trackGeo(
      new THREE.TorusGeometry(0.48 * S, 0.024 * S, 6, 22, Math.PI * 0.92)
    ),
    mats.waterFoam
  );
  surfArc.rotation.x = Math.PI / 2;
  surfArc.rotation.z = 1.65;
  surfArc.position.set(0.46 * S, 0.062 * S, -0.06 * S);
  group.add(surfArc);

  // Organically Sculpted White-Chalk Coastal Cliffs topped with Emerald Turf Downs
  const chalkSegments = [
    { x: -0.36, z: -0.36, rTop: 0.72, rBot: 0.82, h: 0.25 },
    { x: -0.68, z: 0.16, rTop: 0.46, rBot: 0.55, h: 0.23 },
    { x: 0.18, z: -0.82, rTop: 0.4, rBot: 0.48, h: 0.23 },
  ];

  const bluffTopY = y0 + 0.285 * S;

  for (const seg of chalkSegments) {
    // Extend cliff base downward +0.09 S into the seabed so seaward bluff toes never hover above cove water (#141)
    const wallH = (seg.h + 0.09) * S;
    const chalkWall = createSculptedCrag(
      seg.rTop * S,
      seg.rBot * S,
      wallH,
      12,
      3,
      0.048 * S,
      `tarth_chalk_${seg.x}_${seg.z}`,
      mats.whiteChalk,
      tracker
    );
    chalkWall.position.set(seg.x * S, y0 + seg.h * S + 0.02 * S - wallH * 0.5, seg.z * S);
    group.add(chalkWall);

    const rawTurf = new THREE.CylinderGeometry(
      seg.rTop * 0.97 * S,
      seg.rTop * 1.02 * S,
      0.042 * S,
      12,
      1
    );
    const turfGeo = tracker.trackGeo(
      displaceGeometry(rawTurf, 0.022 * S, 5, `tarth_turf_${seg.x}`, {
        pinBottom: true,
      })
    );
    const turfTop = shadowMesh(turfGeo, mats.meadowEmerald);
    turfTop.position.set(seg.x * S, y0 + seg.h * S + 0.032 * S, seg.z * S);
    group.add(turfTop);
  }

  // --- Blue-Slate Shingled Stone Shepherd Cottage perched atop the Chalk Bluff ---
  const cottage = new THREE.Group();
  cottage.position.set(-0.34 * S, bluffTopY, -0.52 * S);
  cottage.rotation.y = 0.42;
  group.add(cottage);
  cottage.add(createContactShadow(0.32 * S, 0.5, tracker));

  const walls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.39 * S, 0.205 * S, 0.27 * S)),
    mats.creamLimestone
  );
  walls.position.y = 0.102 * S;
  cottage.add(walls);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.165 * S, 0);
  roofShape.lineTo(0.165 * S, 0);
  roofShape.lineTo(0, 0.16 * S);
  roofShape.closePath();
  const roofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 0.43 * S,
      bevelEnabled: false,
    })
  );
  roofGeo.translate(0, 0, -0.215 * S);
  roofGeo.rotateY(Math.PI / 2);

  const slateRoof = shadowMesh(roofGeo, mats.slateShingle);
  slateRoof.position.y = 0.2 * S;
  cottage.add(slateRoof);

  const chimney = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.075 * S, 0.25 * S, 0.075 * S)),
    mats.northernGranite
  );
  chimney.position.set(-0.13 * S, 0.245 * S, -0.05 * S);
  cottage.add(chimney);

  const hearthWindow = addArchedWindow(
    cottage,
    tracker,
    0.08 * S,
    0.105 * S,
    0.136 * S,
    0,
    0.068 * S,
    0.072 * S,
    mats.northernGranite,
    mats.warmLantern
  );
  void hearthWindow;

  const oakDoor = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.032 * S, 0.035 * S, 0.125 * S, 8)),
    mats.darkTimber
  );
  oakDoor.scale.set(1, 1, 0.35);
  oakDoor.position.set(-0.06 * S, 0.062 * S, 0.134 * S);
  cottage.add(oakDoor);

  // Wind-Sculpted Leaning Coastal Pines bent inland away from Shipbreaker Bay
  for (const cp of [
    { x: 0.14, z: -0.84, lean: -0.24, sc: 0.96 },
    { x: -0.86, z: -0.46, lean: -0.2, sc: 1.04 },
    { x: -0.96, z: 0.18, lean: -0.22, sc: 0.92 },
  ]) {
    const pine = addPineTree(
      group,
      tracker,
      cp.x * S,
      bluffTopY,
      cp.z * S,
      cp.sc * S,
      { foliageMat: mats.pineEmerald }
    );
    pine.rotation.z = -cp.lean;
  }

  for (const [sx, sz, rot] of [
    [-0.18, -0.14, 0.6],
    [-0.48, -0.18, -0.8],
    [-0.64, 0.18, 1.4],
    [-0.46, 0.34, 0.2],
    [0.24, -0.68, -1.5],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, bluffTopY, sz * S, rot, 0.96 * S);
  }

  // Sculpted curved-hull wooden Tarth fishing skiff floating right on the sapphire cove waterline (0.056 S, ZERO air gap!)
  const skiff = addSculptedBoat(
    group,
    tracker,
    0.76 * S,
    0.054 * S,
    0.12 * S,
    0.55,
    1.15 * S,
    true
  );

  // Sea-stack chalk boulder rising solidly from the seabed inside the turquoise cove
  addBoulderCluster(group, tracker, 0.88 * S, yAt(0.88 * S, -0.46 * S), -0.46 * S, mats.whiteChalk, [
    0.11 * S,
    0.075 * S,
  ]);

  // --- Pass 5 Lush Tarth Coastal Downs Fill: White-Chalk Lighthouse Beacon, Coastal Pine Grove, Pilings Pier & Flock ---
  // White-chalk coastal watch-beacon tower on the northern headland overlooking Shipbreaker Bay
  const beaconPos = { x: 0.2 * S, z: -0.92 * S };
  const beacon = new THREE.Group();
  beacon.position.set(beaconPos.x, bluffTopY - 0.02 * S, beaconPos.z);
  group.add(beacon);
  const bShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.082 * S, 0.11 * S, 0.36 * S, 10)),
    mats.whiteChalk
  );
  bShaft.position.y = 0.18 * S;
  beacon.add(bShaft);
  const bCap = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.105 * S, 0.088 * S, 0.045 * S, 10)),
    mats.northernGranite
  );
  bCap.position.y = 0.37 * S;
  beacon.add(bCap);
  const bFire = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.052 * S, 0)),
    mats.emberFire
  );
  bFire.position.y = 0.42 * S;
  beacon.add(bFire);

  // Pilings-anchored wooden harbor pier jutting cleanly from the chalk cliff shore into the sapphire cove (#137)
  const pierGroup = new THREE.Group();
  pierGroup.position.set(0.36 * S, 0, 0.44 * S);
  pierGroup.rotation.y = -0.22;
  group.add(pierGroup);
  const jettyDeck = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.44 * S, 0.028 * S, 0.12 * S)),
    mats.oakTimber
  );
  jettyDeck.position.set(0, 0.088 * S, 0);
  pierGroup.add(jettyDeck);
  for (const px of [-0.16, 0.0, 0.17]) {
    for (const pz of [-0.046, 0.046]) {
      const piling = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.013 * S, 0.015 * S, 0.125 * S, 6)),
        mats.darkTimber
      );
      piling.position.set(px * S, 0.042 * S, pz * S);
      pierGroup.add(piling);
    }
  }

  // Lush coastal emerald pine & heather grove filling western, northern & southern shoreline margins
  for (const [px, pz, sc, onBluff] of [
    [-1.12, -0.22, 0.94, false],
    [-1.08, 0.46, 0.88, false],
    [-0.78, 0.72, 0.84, false],
    [-0.84, -0.84, 0.96, false],
    [-0.32, -1.08, 0.92, false],
    [0.56, -1.04, 0.86, false],
    [-0.64, -0.64, 0.84, true],
  ] as const) {
    const py = onBluff ? bluffTopY : yAt(px * S, pz * S);
    const pine = addPineTree(group, tracker, px * S, py, pz * S, sc * S, {
      foliageMat: mats.pineEmerald,
    });
    pine.rotation.z = 0.14;
  }

  // Southern & northern dry-shoreline white-chalk coastal outcrops (clear of open cove water!)
  for (const [rx, rz] of [
    [0.64, 0.96],
    [1.18, 0.76],
    [1.22, -0.96],
    [-0.44, 0.68],
  ] as const) {
    addBoulderCluster(group, tracker, rx * S, yAt(rx * S, rz * S), rz * S, mats.whiteChalk, [
      0.11 * S,
      0.072 * S,
    ]);
  }
  for (const [sx, sz, rot] of [
    [-0.92, -0.02, 0.4],
    [-0.86, 0.48, -0.7],
    [-0.14, -0.78, 1.3],
    [-0.58, 0.56, 2.2],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, 0.92 * S);
  }
  addWoodenRailFence(group, tracker, -0.58 * S, bluffTopY, 0.04 * S, 0.42 * S, 0.35, S);

  return {
    group,
    animate(elapsedSec: number) {
      const wave = Math.sin(elapsedSec * 2.3);
      surfArc.position.x = (0.42 + wave * 0.028) * S;
      surfArc.scale.setScalar(0.97 + 0.04 * wave);
      skiff.position.y = (0.054 + Math.sin(elapsedSec * 2.6) * 0.004) * S;
      skiff.rotation.z = Math.sin(elapsedSec * 2.1) * 0.07;
    },
  };
}

export function buildPastureScene(
  sceneId: CorePastureSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  switch (sceneId) {
    case 'dothraki_sea':
      return buildDothrakiSea(hexRadius, terrainTopY, tracker, sampleY);
    case 'highgarden_meadows':
      return buildHighgardenMeadows(hexRadius, terrainTopY, tracker, sampleY);
    case 'vale_alyssas_tears':
      return buildValeAlyssasTears(hexRadius, terrainTopY, tracker, sampleY);
    case 'tarth_sapphire_downs':
      return buildTarthSapphireDowns(hexRadius, terrainTopY, tracker, sampleY);
    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}
