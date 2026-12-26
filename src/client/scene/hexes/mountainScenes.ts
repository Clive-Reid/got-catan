/**
 * 3 Collector-Grade Sculpted Game of Thrones Mountains Dioramas (`ore`):
 * 1. `casterly_rock_mines` — Organically displaced pale-gold limestone Lion's Mouth cliff massif, crenellated Lannister cliff-top keep spire with glowing windows, ashlar-and-timber glowing mine entrance, iron rails & ore cart, and glinting gold/iron crystal veins.
 * 2. `dragonstone_obsidian` — Craggy sculpted volcanic basalt peak of Dragonmount with columnar lava shelves, pulsing orange-red magma rivers, rising embers, smoked translucent dragonglass crystal clusters & serpentine stone stair.
 * 3. `eyrie_giants_lance` — Razor-sculpted snow-capped slate needle peaks of the Giant's Lance, gleaming veined Carrara marble Eyrie towers with textured sapphire-slate spires, arched stone sky-bridge & metallic iron ore seams.
 */

import * as THREE from 'three';
import { CoreMountainsSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addPineTree,
  addSculptedArchGate,
  addTowerCrenellations,
  createContactShadow,
  createSculptedCrag,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

/**
 * Builds a single continuous alpine slate-to-snow mountain crag using smooth vertex-color
 * blending so rock transitions organically into sunlit summit snow with ZERO overhanging cap
 * or stepped seam (`#88` Eyrie & Giant's Lance continuity upgrade).
 */
function createSnowCappedCrag(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  amp: number,
  seed: string | number,
  snowStartFrac: number,
  tracker: DisposableTracker
): THREE.Mesh {
  const mats = getSharedHexMaterials();
  const raw = new THREE.CylinderGeometry(
    radiusTop,
    radiusBottom,
    height,
    radialSegments,
    heightSegments
  );
  const sculpted = displaceGeometry(
    raw,
    amp,
    3.4 / Math.max(0.25, radiusBottom),
    seed,
    {
      pinBottom: true,
      yScale: 0.42,
      faceted: true,
    }
  );
  tracker.trackGeo(sculpted);

  const pos = sculpted.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSlateDeep = new THREE.Color(0x3a434e);
  const cSlateMid = new THREE.Color(0x525e6c);
  const cFrostBand = new THREE.Color(0xbac9d7);
  const cSnow = new THREE.Color(0xebf2f8);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const angle = Math.atan2(vz, vx);
    // Natural wind-swept undulating snowline around mountain ridges
    const snowWave = Math.sin(angle * 3 + 0.7) * 0.055 + Math.cos(angle * 5 - 0.4) * 0.03;
    const tSnow = Math.max(
      0,
      Math.min(1, (hNorm - (snowStartFrac + snowWave)) / 0.24)
    );

    tmp.copy(cSlateDeep).lerp(cSlateMid, Math.min(1, hNorm * 1.15));
    if (tSnow > 0) {
      if (tSnow < 0.45) {
        tmp.lerp(cFrostBand, tSnow / 0.45);
      } else {
        tmp.copy(cFrostBand).lerp(cSnow, (tSnow - 0.45) / 0.55);
      }
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  sculpted.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const snowRockMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      bumpMap: mats.darkSlate.bumpMap,
      bumpScale: 0.015,
      roughness: 0.76,
      metalness: 0.06,
      flatShading: true,
    })
  );
  return shadowMesh(sculpted, snowRockMat, true, true);
}

// ============================================================================
// 1. Golden & Iron Mines of Casterly Rock (`casterly_rock_mines`)
// ============================================================================

function buildCasterlyRockMines(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_casterly_rock_mines';

  const rockPos = { x: -0.16 * S, z: -0.58 * S };
  const rockBaseY = yAt(rockPos.x, rockPos.z);

  const massifShadow = createContactShadow(0.84 * S, 0.58, tracker);
  massifShadow.position.set(rockPos.x, rockBaseY + 0.005 * S, rockPos.z);
  group.add(massifShadow);

  // Dramatic Stratified Rugged Slate Bedrock + Angular Golden-Limestone Promontory of Casterly Rock
  // Front skirt stops cleanly at z <= +0.12 so the Lion's Mouth portal & mine rails emerge with ZERO clipping!
  const bedrockBase = createSculptedCrag(
    0.5 * S,
    0.68 * S,
    0.34 * S,
    10,
    3,
    0.056 * S,
    'casterly_bedrock',
    mats.darkSlate,
    tracker
  );
  bedrockBase.position.set(rockPos.x, rockBaseY + 0.16 * S, rockPos.z);
  group.add(bedrockBase);

  const mainMassif = createSculptedCrag(
    0.34 * S,
    0.6 * S,
    0.68 * S,
    10,
    5,
    0.054 * S,
    'casterly_main',
    mats.goldenLimestone,
    tracker
  );
  mainMassif.position.set(rockPos.x, rockBaseY + 0.56 * S, rockPos.z);
  group.add(mainMassif);

  // Sheer Lion's Brow coastal cliff ridge & sharp angular flanking crags (layered slate + gold limestone)
  const lionProw = createSculptedCrag(
    0.05 * S,
    0.26 * S,
    0.52 * S,
    6,
    4,
    0.044 * S,
    'casterly_prow',
    mats.goldenLimestone,
    tracker
  );
  lionProw.position.set(-0.04 * S, rockBaseY + 0.72 * S, -0.42 * S);
  lionProw.rotation.x = 0.24;
  group.add(lionProw);

  for (const [cx, cz, rT, rB, ch, seed, isSlate] of [
    [-0.72, -0.36, 0.12, 0.44, 0.64, 'casterly_w', true],
    [0.52, -0.54, 0.12, 0.42, 0.58, 'casterly_e', true],
    [-0.46, -0.86, 0.1, 0.34, 0.76, 'casterly_nw', false],
    [0.34, -0.88, 0.08, 0.32, 0.66, 'casterly_ne', false],
  ] as const) {
    const cy = yAt(cx * S, cz * S);
    const crag = createSculptedCrag(
      rT * S,
      rB * S,
      ch * S,
      7,
      4,
      0.058 * S,
      seed,
      isSlate ? mats.darkSlate : mats.goldenLimestone,
      tracker
    );
    crag.position.set(cx * S, cy + ch * 0.46 * S, cz * S);
    group.add(crag);
  }

  // --- Multi-Turreted Crimson-and-Gold Lannister Citadel Embedded Seamlessly into Casterly Rock Crown ---
  // Plinth base radius (0.25 S) is strictly inside displaced summit crown (0.34 - 0.054 = 0.286 S)
  // and embeds -0.09 S down inside the peak so ZERO corner ever overhangs rock!
  const keepBaseY = rockBaseY + 0.85 * S;
  const keep = new THREE.Group();
  keep.position.set(rockPos.x, keepBaseY, rockPos.z);
  group.add(keep);

  const stonePlinth = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.215 * S, 0.25 * S, 0.21 * S, 18)),
    mats.creamLimestone
  );
  stonePlinth.position.y = 0.015 * S;
  keep.add(stonePlinth);

  // Twin flanking Lannister corner watch-turrets seated tightly inside the plinth crown (smooth 16-seg stone!)
  for (const side of [-1, 1] as const) {
    const sideT = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.058 * S, 0.068 * S, 0.26 * S, 16)),
      mats.creamLimestone
    );
    sideT.position.set(side * 0.165 * S, 0.17 * S, 0.05 * S);
    keep.add(sideT);
    const sideCap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.072 * S, 0.13 * S, 16)),
      mats.crimsonCloth
    );
    sideCap.position.set(side * 0.165 * S, 0.36 * S, 0.05 * S);
    keep.add(sideCap);
  }

  const citadelDrum = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.155 * S, 0.185 * S, 0.3 * S, 18)),
    mats.redSandstone
  );
  citadelDrum.position.y = 0.24 * S;
  keep.add(citadelDrum);
  addTowerCrenellations(keep, tracker, 0.162 * S, 0.39 * S, 8, mats.goldLeaf, S);

  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    addArchedWindow(
      keep,
      tracker,
      Math.sin(rot) * 0.172 * S,
      0.24 * S,
      Math.cos(rot) * 0.172 * S,
      rot,
      0.042 * S,
      0.074 * S,
      mats.goldLeaf,
      mats.warmLantern
    );
  }

  const keepSpire = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.16 * S, 0.27 * S, 18)),
    mats.goldLeaf
  );
  keepSpire.position.y = 0.52 * S;
  keep.add(keepSpire);

  // --- Cleanly Recessed Stone-and-Timber "Lion's Mouth" Mine Portal, Iron Rails & Ore Cart (Zero Clipping!) ---
  const portalPos = { x: 0.12 * S, z: 0.1 * S };
  const portalY = yAt(portalPos.x, portalPos.z);
  const portal = new THREE.Group();
  portal.position.set(portalPos.x, portalY, portalPos.z);
  portal.rotation.y = 0.62;
  group.add(portal);
  portal.add(createContactShadow(0.28 * S, 0.5, tracker));

  // Stone portal frame recessed cleanly into cliff base
  addSculptedArchGate(
    portal,
    tracker,
    0,
    0,
    -0.06 * S,
    0,
    0.34 * S,
    0.3 * S,
    0.14 * S,
    mats.northernGranite,
    false
  );

  for (const side of [-1, 1] as const) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.028 * S, 0.034 * S, 0.25 * S, 8)),
      mats.darkTimber
    );
    post.position.set(side * 0.115 * S, 0.125 * S, 0.02 * S);
    portal.add(post);
  }
  const lintel = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.032 * S, 0.034 * S, 0.31 * S, 8)),
    mats.darkTimber
  );
  lintel.rotation.z = Math.PI / 2;
  lintel.position.set(0, 0.255 * S, 0.02 * S);
  portal.add(lintel);

  const mineGlowMat = tracker.trackMat(mats.warmLantern.clone());
  const mineOpening = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.088 * S, 0.095 * S, 0.2 * S, 10)),
    mineGlowMat
  );
  mineOpening.scale.set(1, 1, 0.4);
  mineOpening.position.set(0, 0.105 * S, -0.04 * S);
  portal.add(mineOpening);

  // Iron Rail Tracks emerging cleanly straight out of the Lion's Mouth portal onto the eastern quarry yard
  const railLength = 0.64 * S;
  const trackGroup = new THREE.Group();
  trackGroup.position.set(0, 0.008 * S, 0.36 * S);
  portal.add(trackGroup);

  for (const side of [-1, 1] as const) {
    const rail = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.018 * S, 0.022 * S, railLength)),
      mats.silverSteel
    );
    rail.position.set(side * 0.06 * S, 0.02 * S, 0);
    trackGroup.add(rail);
  }
  for (let sl = -4; sl <= 4; sl++) {
    const sleeper = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.175 * S, 0.015 * S, 0.032 * S)),
      mats.darkTimber
    );
    sleeper.position.set(0, 0.008 * S, sl * 0.08 * S);
    trackGroup.add(sleeper);
  }

  // Flared Riveted Iron Ore Cart heaped with Glinting Gold & Iron Nuggets (tapered hopper!)
  const cart = new THREE.Group();
  cart.position.set(0, 0.03 * S, 0.14 * S);
  trackGroup.add(cart);

  const hopperShape = new THREE.Shape();
  hopperShape.moveTo(-0.062 * S, 0);
  hopperShape.lineTo(0.062 * S, 0);
  hopperShape.lineTo(0.088 * S, 0.115 * S);
  hopperShape.lineTo(-0.088 * S, 0.115 * S);
  hopperShape.closePath();
  const hopperGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(hopperShape, {
      depth: 0.22 * S,
      bevelEnabled: true,
      bevelSize: 0.008 * S,
      bevelThickness: 0.008 * S,
      bevelSegments: 2,
    })
  );
  hopperGeo.translate(0, 0, -0.11 * S);
  const hopper = shadowMesh(hopperGeo, mats.weatheredIron);
  hopper.position.y = 0.024 * S;
  cart.add(hopper);

  const cartWheelGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.028 * S, 0.028 * S, 0.016 * S, 10)
  );
  for (const wx of [-0.072, 0.072]) {
    for (const wz of [-0.072, 0.072]) {
      const cw = shadowMesh(cartWheelGeo, mats.silverSteel);
      cw.rotation.z = Math.PI / 2;
      cw.position.set(wx * S, 0.026 * S, wz * S);
      cart.add(cw);
    }
  }

  const nuggetGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.04 * S, 0));
  for (const [nx, ny, nz, isGold] of [
    [-0.03, 0.14, -0.04, true],
    [0.03, 0.145, 0.02, false],
    [0.0, 0.16, 0.05, true],
    [-0.02, 0.142, 0.07, false],
  ] as const) {
    const nug = shadowMesh(nuggetGeo, isGold ? mats.goldLeaf : mats.silverSteel);
    nug.position.set(nx * S, ny * S, nz * S);
    cart.add(nug);
  }

  // Exposed Glinting 24K Gold & Iron Crystal Veins firmly grounded in cliff-base rock outcrops (ZERO floating shards!)
  const veinCrystalGeo = tracker.trackGeo(new THREE.ConeGeometry(0.048 * S, 0.2 * S, 5));
  for (const vs of [
    { x: -0.62, z: -0.06, gold: true, tilt: 0.36 },
    { x: -0.76, z: 0.12, gold: false, tilt: 0.42 },
    { x: 0.52, z: -0.24, gold: true, tilt: -0.34 },
    { x: 0.68, z: -0.08, gold: false, tilt: -0.42 },
    { x: -0.46, z: -0.36, gold: true, tilt: 0.28 },
  ]) {
    const vy = yAt(vs.x * S, vs.z * S);
    for (let c = 0; c < 3; c++) {
      const crystal = shadowMesh(
        veinCrystalGeo,
        (c === 1 ? !vs.gold : vs.gold) ? mats.goldLeaf : mats.silverSteel
      );
      crystal.position.set(
        (vs.x + (c - 1) * 0.045) * S,
        vy + (0.065 + (c % 2) * 0.018) * S,
        (vs.z + (c - 1) * 0.03) * S
      );
      crystal.rotation.z = vs.tilt + (c - 1) * 0.18;
      crystal.rotation.x = 0.2;
      group.add(crystal);
    }
  }

  // --- Pass 5 Lush Flank Fill: Flanking Sea-Cliff Spurs, Lannister Watch-Bastion, Second Ore Trestle & Smelter ---
  // Dramatic descending slate & golden-limestone coastal ridges wrapping left, right & south-side flanks!
  for (const [fx, fz, rT, rB, fh, seed, isSlate] of [
    [-1.12, -0.02, 0.14, 0.38, 0.42, 'cr_sp_w1', true],
    [-1.08, 0.48, 0.12, 0.34, 0.28, 'cr_sp_w2', false],
    [-0.78, 0.72, 0.1, 0.28, 0.2, 'cr_sp_sw', true],
    [1.06, -0.22, 0.14, 0.36, 0.38, 'cr_sp_e1', false],
    [1.14, 0.28, 0.12, 0.32, 0.26, 'cr_sp_e2', true],
    [0.84, 0.68, 0.1, 0.28, 0.2, 'cr_sp_se', false],
  ] as const) {
    const fy = yAt(fx * S, fz * S);
    const spur = createSculptedCrag(
      rT * S,
      rB * S,
      fh * S,
      7,
      3,
      0.042 * S,
      seed,
      isSlate ? mats.darkSlate : mats.goldenLimestone,
      tracker
    );
    spur.position.set(fx * S, fy + fh * 0.45 * S, fz * S);
    group.add(spur);
  }

  // Western Lannister Red-Roofed Cliff Watch-Bastion overlooking the approach road
  const bastionPos = { x: -0.96 * S, z: 0.24 * S };
  const bastionY = yAt(bastionPos.x, bastionPos.z);
  const wBastion = new THREE.Group();
  wBastion.position.set(bastionPos.x, bastionY, bastionPos.z);
  group.add(wBastion);
  wBastion.add(createContactShadow(0.2 * S, 0.48, tracker));

  const wTower = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.115 * S, 0.14 * S, 0.3 * S, 18)),
    mats.creamLimestone
  );
  wTower.position.y = 0.15 * S;
  wBastion.add(wTower);
  addTowerCrenellations(wBastion, tracker, 0.12 * S, 0.3 * S, 6, mats.goldLeaf, S);
  const wRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.14 * S, 0.18 * S, 18)),
    mats.crimsonCloth
  );
  wRoof.position.y = 0.39 * S;
  wBastion.add(wRoof);

  // Eastern Gold-Ore Smelter Furnace, Timber Timber-Yard & Second Ore Spur Cart
  const smelterPos = { x: 0.9 * S, z: 0.16 * S };
  const smelter = new THREE.Group();
  smelter.position.set(smelterPos.x, yAt(smelterPos.x, smelterPos.z), smelterPos.z);
  smelter.rotation.y = -0.5;
  group.add(smelter);
  smelter.add(createContactShadow(0.22 * S, 0.48, tracker));

  const smelterBase = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.13 * S, 0.17 * S, 0.22 * S, 18)),
    mats.northernGranite
  );
  smelterBase.position.y = 0.11 * S;
  smelter.add(smelterBase);
  const smelterStack = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.055 * S, 0.08 * S, 0.22 * S, 14)),
    mats.terracottaBrick
  );
  smelterStack.position.set(0.04 * S, 0.28 * S, -0.02 * S);
  smelter.add(smelterStack);
  const smelterFire = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.052 * S, 8, 6)),
    mineGlowMat
  );
  smelterFire.position.set(0, 0.075 * S, 0.135 * S);
  smelter.add(smelterFire);

  // Extra gleaming gold-vein & iron crystal outcrops + rugged coastal pines tucked into cliff bases
  for (const [gx, gz] of [
    [-0.66, 0.44],
    [0.64, 0.42],
    [-1.12, -0.48],
    [0.98, -0.62],
  ] as const) {
    const gy = yAt(gx * S, gz * S);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + gx;
      const vein = shadowMesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.036 * S, (0.11 + k * 0.03) * S, 5)),
        k % 2 === 0 ? mats.goldLeaf : mats.silverSteel
      );
      vein.position.set(gx * S + Math.cos(a) * 0.05 * S, gy + 0.055 * S, gz * S + Math.sin(a) * 0.05 * S);
      vein.rotation.set((k - 1) * 0.3, a, (k - 1) * 0.25);
      group.add(vein);
    }
  }
  for (const [px, pz, sc] of [
    [-1.24, 0.14, 0.72],
    [-0.92, -0.78, 0.76],
    [1.18, -0.04, 0.74],
    [0.86, -0.84, 0.78],
    [-0.58, 0.78, 0.68],
    [0.62, 0.78, 0.68],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: mats.pineDark,
    });
  }

  addBoulderCluster(group, tracker, -0.82 * S, yAt(-0.82 * S, 0.42 * S), 0.42 * S, mats.goldenLimestone, [
    0.13 * S,
    0.085 * S,
  ]);
  addBoulderCluster(group, tracker, 0.74 * S, yAt(0.74 * S, -0.18 * S), -0.18 * S, mats.darkSlate, [
    0.12 * S,
    0.08 * S,
  ]);

  return {
    group,
    animate(elapsedSec: number) {
      mineGlowMat.emissiveIntensity =
        1.18 + 0.34 * Math.sin(elapsedSec * 4.2);
    },
  };
}

// ============================================================================
// 2. Dragonmount Obsidian Peaks (`dragonstone_obsidian`)
// ============================================================================

function buildDragonstoneObsidian(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_dragonstone_obsidian';

  // Sculpted Volcanic Basalt Floor Terraces & Columnar Ridges (silky bumpScale <= 0.026)
  const basaltRidgeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x333644,
      map: mats.charredBasalt.map,
      bumpMap: mats.charredBasalt.bumpMap,
      bumpScale: 0.024,
      roughness: 0.66,
      metalness: 0.18,
      flatShading: true,
    })
  );

  for (const fs of [
    { x: -0.68, z: 0.18, rT: 0.4, rB: 0.54, h: 0.11 },
    { x: 0.72, z: 0.14, rT: 0.38, rB: 0.52, h: 0.12 },
    { x: -0.82, z: -0.44, rT: 0.32, rB: 0.46, h: 0.17 },
    { x: 0.84, z: -0.42, rT: 0.32, rB: 0.46, h: 0.16 },
  ]) {
    const sy = yAt(fs.x * S, fs.z * S);
    const shelf = createSculptedCrag(
      fs.rT * S,
      fs.rB * S,
      fs.h * S,
      7,
      2,
      0.036 * S,
      `ds_shelf_${fs.x}_${fs.z}`,
      basaltRidgeMat,
      tracker
    );
    shelf.position.set(fs.x * S, sy + fs.h * 0.42 * S, fs.z * S);
    group.add(shelf);
  }

  // Craggy Sculpted Main Volcanic Basalt Peak of Dragonmount
  const peakPos = { x: 0.04 * S, z: -0.44 * S };
  const peakBaseY = yAt(peakPos.x, peakPos.z);

  const volcanoShadow = createContactShadow(0.95 * S, 0.62, tracker);
  volcanoShadow.position.set(peakPos.x, peakBaseY + 0.005 * S, peakPos.z);
  group.add(volcanoShadow);

  const mainVolcano = createSculptedCrag(
    0.2 * S,
    0.84 * S,
    1.02 * S,
    10,
    5,
    0.095 * S,
    'dragonmount_peak',
    mats.charredBasalt,
    tracker
  );
  mainVolcano.position.set(peakPos.x, peakBaseY + 0.48 * S, peakPos.z);
  group.add(mainVolcano);

  // Secondary jagged volcanic spines flanking the main cone
  for (const [rx, rz, rB, rh, tilt, seed] of [
    [-0.58, -0.34, 0.44, 0.74, 0.14, 'dm_w'],
    [0.6, -0.38, 0.42, 0.68, -0.15, 'dm_e'],
    [-0.24, -0.88, 0.38, 0.8, 0.08, 'dm_nw'],
    [0.34, -0.86, 0.34, 0.66, -0.1, 'dm_ne'],
    [-0.86, 0.02, 0.24, 0.36, 0.2, 'dm_sw'],
    [0.86, -0.02, 0.24, 0.34, -0.18, 'dm_se'],
  ] as const) {
    const ry = yAt(rx * S, rz * S);
    const ridge = createSculptedCrag(
      0.04 * S,
      rB * S,
      rh * S,
      7,
      4,
      0.055 * S,
      seed,
      rh < 0.4 ? basaltRidgeMat : mats.charredBasalt,
      tracker
    );
    ridge.position.set(rx * S, ry + rh * 0.45 * S, rz * S);
    ridge.rotation.z = tilt;
    group.add(ridge);
  }

  // Glowing Orange-Red Volcanic Crater, Branching Magma Rivers & Rising Ember Motes
  const magmaMat = tracker.trackMat(mats.magmaGlow.clone());

  const craterPool = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.18 * S, 12)),
    magmaMat
  );
  craterPool.rotation.x = -Math.PI / 2;
  craterPool.position.set(peakPos.x, peakBaseY + 1.0 * S, peakPos.z);
  group.add(craterPool);

  for (const [lx, lz, lr] of [
    [-0.44, 0.26, 0.16],
    [0.48, 0.24, 0.15],
    [0.02, 0.14, 0.12],
  ] as const) {
    const lavaPool = new THREE.Mesh(
      tracker.trackGeo(new THREE.CircleGeometry(lr * S, 10)),
      magmaMat
    );
    lavaPool.rotation.x = -Math.PI / 2;
    lavaPool.position.set(lx * S, yAt(lx * S, lz * S) + 0.028 * S, lz * S);
    group.add(lavaPool);
  }

  const fissureCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04 * S, peakBaseY + 0.94 * S, -0.3 * S),
      new THREE.Vector3(-0.08 * S, peakBaseY + 0.56 * S, -0.06 * S),
      new THREE.Vector3(-0.34 * S, y0 + 0.14 * S, 0.18 * S),
      new THREE.Vector3(-0.48 * S, y0 + 0.05 * S, 0.28 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14 * S, peakBaseY + 0.86 * S, -0.34 * S),
      new THREE.Vector3(0.32 * S, peakBaseY + 0.46 * S, -0.1 * S),
      new THREE.Vector3(0.48 * S, y0 + 0.08 * S, 0.22 * S),
      new THREE.Vector3(0.68 * S, y0 + 0.04 * S, 0.42 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08 * S, peakBaseY + 0.78 * S, -0.4 * S),
      new THREE.Vector3(-0.44 * S, y0 + 0.38 * S, -0.18 * S),
      new THREE.Vector3(-0.78 * S, y0 + 0.1 * S, 0.06 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.24 * S, peakBaseY + 0.68 * S, -0.42 * S),
      new THREE.Vector3(0.58 * S, y0 + 0.34 * S, -0.22 * S),
      new THREE.Vector3(0.86 * S, y0 + 0.1 * S, -0.04 * S),
    ]),
  ];

  for (const fc of fissureCurves) {
    const magmaVein = new THREE.Mesh(
      tracker.trackGeo(new THREE.TubeGeometry(fc, 16, 0.032 * S, 6, false)),
      magmaMat
    );
    group.add(magmaVein);
  }

  // Rising glowing volcanic embers floating from Dragonmount crater
  const emberGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.022 * S, 0));
  const craterEmbers: THREE.Mesh[] = [];
  for (let e = 0; e < 5; e++) {
    const em = new THREE.Mesh(emberGeo, magmaMat);
    group.add(em);
    craterEmbers.push(em);
  }

  // --- Clusters of Smoked Translucent Dragonglass / Obsidian Crystal Shards ---
  const obsidianShardGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.01 * S, 0.082 * S, 0.46 * S, 6)
  );
  for (const oc of [
    { x: -0.76, z: 0.24, sc: 1.25 },
    { x: 0.76, z: 0.22, sc: 1.2 },
    { x: -0.36, z: 0.06, sc: 1.05 },
    { x: 0.38, z: 0.06, sc: 1.04 },
    { x: 0.88, z: -0.34, sc: 1.12 },
    { x: -0.92, z: -0.22, sc: 1.14 },
    { x: 0.64, z: 0.56, sc: 0.96 },
    { x: -0.64, z: 0.56, sc: 0.96 },
  ]) {
    const oy = yAt(oc.x * S, oc.z * S);
    const cluster = new THREE.Group();
    cluster.position.set(oc.x * S, oy, oc.z * S);
    cluster.scale.setScalar(oc.sc);
    group.add(cluster);
    cluster.add(createContactShadow(0.18 * S, 0.48, tracker));

    for (const [rx, rz, hScale] of [
      [0, 0, 1.0],
      [0.34, 0.22, 0.78],
      [-0.32, 0.18, 0.84],
      [0.14, -0.34, 0.72],
    ] as const) {
      const shard = shadowMesh(obsidianShardGeo, mats.volcanicObsidian);
      shard.scale.y = hScale;
      shard.position.y = 0.16 * hScale * S;
      shard.rotation.set(rx, rx * 2.1, rz);
      cluster.add(shard);
    }
  }

  // --- Solid Grounded Serpentine Dragonstone Stone Causeway Stair Viaduct + Gothic Valyrian Arch (#137) ---
  // Every step rests atop a solid stone pier descending all the way into bedrock (ZERO floating midair discs!)
  const stairBlocks = 13;
  for (let i = 0; i < stairBlocks; i++) {
    const t = i / (stairBlocks - 1);
    const sx = (-0.64 + t * 0.68 + Math.sin(t * Math.PI * 2) * 0.14) * S;
    const sz = (0.46 - t * 0.72) * S;
    const topY = y0 + (0.06 + t * 0.52) * S;
    const groundY = yAt(sx, sz) - 0.03 * S;
    const pierH = Math.max(0.06 * S, topY - groundY);

    const stepPier = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.076 * S, 0.095 * S, pierH, 6)),
      i % 2 === 0 ? mats.northernGranite : mats.charredBasalt
    );
    stepPier.scale.set(1.12, 1, 0.74);
    stepPier.position.set(sx, groundY + pierH * 0.5, sz);
    stepPier.rotation.y = 0.55 + Math.cos(t * Math.PI * 2) * 0.42;
    group.add(stepPier);
  }
  addSculptedArchGate(
    group,
    tracker,
    -0.54 * S,
    yAt(-0.54 * S, 0.42 * S),
    0.42 * S,
    0.55,
    0.26 * S,
    0.26 * S,
    0.08 * S,
    mats.charredBasalt,
    true
  );

  // --- Pass 5 Lush Volcanic Landscape Fill: Outer Caldera Basalt Crags, Drum-Bridge Arches, Watchtower & Extra Dragonglass ---
  for (const [bx, bz, rT, rB, bh, seed] of [
    [-1.14, -0.44, 0.14, 0.36, 0.56, 'ds_cal_nw'],
    [1.14, -0.46, 0.14, 0.36, 0.54, 'ds_cal_ne'],
    [-1.22, 0.16, 0.12, 0.34, 0.4, 'ds_cal_w'],
    [1.2, 0.14, 0.12, 0.34, 0.42, 'ds_cal_e'],
    [-0.98, 0.62, 0.1, 0.28, 0.28, 'ds_cal_sw'],
    [0.98, 0.6, 0.1, 0.28, 0.3, 'ds_cal_se'],
    [-0.54, -1.04, 0.12, 0.34, 0.58, 'ds_cal_nnw'],
    [0.64, -1.02, 0.12, 0.34, 0.56, 'ds_cal_nne'],
  ] as const) {
    const by = yAt(bx * S, bz * S);
    const crag = createSculptedCrag(
      rT * S,
      rB * S,
      bh * S,
      7,
      3,
      0.048 * S,
      seed,
      basaltRidgeMat,
      tracker
    );
    crag.position.set(bx * S, by + bh * 0.46 * S, bz * S);
    group.add(crag);
  }

  // Iconic Dragonstone Winding Stone Drum-Bridge Arches + Western Valyrian Basalt Watchtower
  for (const [ax, az, rot] of [
    [-0.78, 0.48, 0.55],
    [-0.98, 0.34, 0.92],
  ] as const) {
    addSculptedArchGate(
      group,
      tracker,
      ax * S,
      yAt(ax * S, az * S),
      az * S,
      rot,
      0.24 * S,
      0.22 * S,
      0.08 * S,
      mats.charredBasalt,
      true
    );
  }

  const dTowerPos = { x: -1.04 * S, z: -0.08 * S };
  const dTower = new THREE.Group();
  dTower.position.set(dTowerPos.x, yAt(dTowerPos.x, dTowerPos.z), dTowerPos.z);
  group.add(dTower);
  const dtShaft = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.105 * S, 0.135 * S, 0.42 * S, 8)),
    mats.charredBasalt
  );
  dtShaft.position.y = 0.21 * S;
  dTower.add(dtShaft);
  addTowerCrenellations(dTower, tracker, 0.11 * S, 0.42 * S, 6, mats.charredBasalt, S);
  const dtSpire = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.115 * S, 0.2 * S, 8)),
    mats.volcanicObsidian
  );
  dtSpire.position.y = 0.52 * S;
  dTower.add(dtSpire);

  // Additional glowing magma vents & sprawling obsidian crystal clusters across outer volcanic flats
  for (const [vx, vz] of [
    [-0.94, 0.44],
    [0.92, 0.36],
    [0.86, -0.76],
    [-0.84, -0.78],
  ] as const) {
    const vy = yAt(vx * S, vz * S);
    const ventPool = new THREE.Mesh(
      tracker.trackGeo(new THREE.CircleGeometry(0.11 * S, 10)),
      magmaMat
    );
    ventPool.rotation.x = -Math.PI / 2;
    ventPool.position.set(vx * S, vy + 0.022 * S, vz * S);
    group.add(ventPool);

    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + vx;
      const sh = shadowMesh(obsidianShardGeo, mats.volcanicObsidian);
      sh.scale.set(0.72, 0.56 + k * 0.14, 0.72);
      sh.position.set(vx * S + Math.cos(a) * 0.14 * S, vy + 0.12 * S, vz * S + Math.sin(a) * 0.14 * S);
      sh.rotation.set((k - 1) * 0.32, a, (k - 1) * 0.25);
      group.add(sh);
    }
  }

  return {
    group,
    animate(elapsedSec: number) {
      magmaMat.emissiveIntensity =
        1.55 + 0.55 * Math.sin(elapsedSec * 2.6) + 0.15 * Math.sin(elapsedSec * 6.4);
      for (let i = 0; i < craterEmbers.length; i++) {
        const cyc = (elapsedSec * 0.48 + i * 0.2) % 1;
        craterEmbers[i].position.set(
          peakPos.x + Math.sin(elapsedSec * 2.4 + i * 1.9) * 0.12 * S,
          peakBaseY + (1.02 + cyc * 0.36) * S,
          peakPos.z + Math.cos(elapsedSec * 2.1 + i * 1.4) * 0.12 * S
        );
        craterEmbers[i].scale.setScalar(1 - cyc * 0.75);
      }
    },
  };
}

// ============================================================================
// 3. The Eyrie & Giant's Lance (`eyrie_giants_lance`)
// ============================================================================

function buildEyrieGiantsLance(
  hexRadius: number,
  y0: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  const S = hexRadius / 2.2;
  const yAt = (x: number, z: number) => (sampleY ? sampleY(x, z) : y0);
  const mats = getSharedHexMaterials();
  const group = new THREE.Group();
  group.name = 'Scene_eyrie_giants_lance';

  // --- Continuous Alpine Snow-Gradient Slate Needle Peaks of Giant's Lance (ZERO Overhanging Caps!) ---
  const eastPeakPos = { x: 0.36 * S, z: -0.44 * S };
  const eastBaseY = yAt(eastPeakPos.x, eastPeakPos.z);
  const eastPeakH = 0.96 * S;

  const eastShadow = createContactShadow(0.7 * S, 0.56, tracker);
  eastShadow.position.set(eastPeakPos.x, eastBaseY + 0.005 * S, eastPeakPos.z);
  group.add(eastShadow);

  // Single seamless slate-to-snow mountain crag (`rTop = 0.285 S`, `amp = 0.045 S` -> min crown r = 0.24 S!)
  const eastNeedle = createSnowCappedCrag(
    0.285 * S,
    0.65 * S,
    eastPeakH,
    12,
    6,
    0.045 * S,
    'eyrie_east_needle',
    0.58,
    tracker
  );
  eastNeedle.position.set(eastPeakPos.x, eastBaseY + eastPeakH * 0.48, eastPeakPos.z);
  group.add(eastNeedle);

  // Western Moon-Gate needle peak across the dizzying chasm (single seamless rock-to-snow mesh!)
  const westPeakPos = { x: -0.48 * S, z: -0.34 * S };
  const westBaseY = yAt(westPeakPos.x, westPeakPos.z);
  const westPeakH = 0.84 * S;

  const westShadow = createContactShadow(0.62 * S, 0.54, tracker);
  westShadow.position.set(westPeakPos.x, westBaseY + 0.005 * S, westPeakPos.z);
  group.add(westShadow);

  const westNeedle = createSnowCappedCrag(
    0.19 * S,
    0.55 * S,
    westPeakH,
    10,
    6,
    0.042 * S,
    'eyrie_west_needle',
    0.56,
    tracker
  );
  westNeedle.position.set(westPeakPos.x, westBaseY + westPeakH * 0.48, westPeakPos.z);
  group.add(westNeedle);

  // Rear towering Giant's Lance summit spire behind the Eyrie (single tall seamless snowy needle!)
  const lanceBaseY = yAt(-0.06 * S, -0.92 * S);
  const lanceSpire = createSnowCappedCrag(
    0.03 * S,
    0.48 * S,
    1.44 * S,
    10,
    7,
    0.062 * S,
    'giants_lance_spire',
    0.46,
    tracker
  );
  lanceSpire.position.set(-0.06 * S, lanceBaseY + 0.7 * S, -0.92 * S);
  group.add(lanceSpire);

  // --- Gleaming Veined White-Marble Towers of The Eyrie Seated Seamlessly Inside the Peak Crown ---
  const arrynBlueRoofMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2a579a,
      map: mats.slateShingle.map,
      bumpMap: mats.slateShingle.bumpMap,
      bumpScale: 0.032,
      roughness: 0.34,
      metalness: 0.16,
      clearcoat: 0.58,
    })
  );

  // Tapered marble citadel curtain-plinth (`rBot = 0.222 S < 0.24 S` min displaced summit!)
  // Embedded -0.095 S down inside `eastNeedle` summit so castle grows directly out of rock with 0% overhang!
  const eastSummitY = eastBaseY + eastPeakH * 0.98;
  const eyrieY = eastSummitY + 0.075 * S;
  const eyrieGroup = new THREE.Group();
  eyrieGroup.position.set(eastPeakPos.x, eyrieY, eastPeakPos.z);
  group.add(eyrieGroup);

  const citadelPlinth = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.185 * S, 0.222 * S, 0.185 * S, 20)
    ),
    mats.carraraMarble
  );
  citadelPlinth.position.y = -0.082 * S;
  eyrieGroup.add(citadelPlinth);

  // Sculpted stone curtain-wall buttresses anchoring the Eyrie plinth straight into the rocky shoulder
  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2 + 0.3;
    const buttress = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.022 * S, 0.042 * S, 0.18 * S, 6)),
      mats.carraraMarble
    );
    buttress.position.set(
      Math.cos(ba) * 0.185 * S,
      -0.095 * S,
      Math.sin(ba) * 0.185 * S
    );
    eyrieGroup.add(buttress);
  }

  // All 7 slender veined-marble Eyrie towers grouped tightly within `r <= 0.165 S` inside the 0.185 S plinth
  const towerOffsets = [
    { x: 0, z: 0, r: 0.084, h: 0.38 },
    { x: -0.096, z: 0.052, r: 0.054, h: 0.28 },
    { x: 0.096, z: 0.046, r: 0.054, h: 0.29 },
    { x: -0.08, z: -0.078, r: 0.05, h: 0.26 },
    { x: 0.086, z: -0.076, r: 0.05, h: 0.27 },
    { x: 0, z: 0.102, r: 0.048, h: 0.23 },
    { x: 0, z: -0.108, r: 0.05, h: 0.25 },
  ];

  towerOffsets.forEach((to, idx) => {
    const shaftH = (to.h + 0.04) * S;
    const marbleShaft = shadowMesh(
      tracker.trackGeo(
        new THREE.CylinderGeometry(to.r * 0.9 * S, to.r * S, shaftH, 18)
      ),
      mats.carraraMarble
    );
    marbleShaft.position.set(to.x * S, (to.h * 0.5 - 0.02) * S, to.z * S);
    eyrieGroup.add(marbleShaft);

    if (idx === 0) {
      addTowerCrenellations(eyrieGroup, tracker, to.r * 0.98 * S, to.h * S, 8, mats.carraraMarble, S);
      const slit = new THREE.Mesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.024 * S, 0.07 * S, 0.015 * S)),
        mats.warmLantern
      );
      slit.position.set(0, to.h * 0.56 * S, to.r * 0.96 * S);
      eyrieGroup.add(slit);
    }

    const spireRoof = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(to.r * 1.15 * S, to.r * 2.15 * S, 18)),
      arrynBlueRoofMat
    );
    spireRoof.position.set(to.x * S, (to.h + to.r * 1.05) * S, to.z * S);
    eyrieGroup.add(spireRoof);
  });

  // Western Spur Stone Guard-Gatehouse (Sky Bastion) embedded -0.07 S inside `westNeedle` (`0.098 < 0.148 S`!)
  const westSummitY = westBaseY + westPeakH * 0.98;
  const westGateTower = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.078 * S, 0.096 * S, 0.3 * S, 18)),
    mats.carraraMarble
  );
  westGateTower.position.set(
    westPeakPos.x + 0.025 * S,
    westSummitY + 0.075 * S,
    westPeakPos.z + 0.02 * S
  );
  group.add(westGateTower);

  const westGateRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.094 * S, 0.155 * S, 18)),
    arrynBlueRoofMat
  );
  westGateRoof.position.set(
    westPeakPos.x + 0.025 * S,
    westSummitY + 0.3 * S,
    westPeakPos.z + 0.02 * S
  );
  group.add(westGateRoof);

  // --- Delicate Arched Veined-Marble Sky-Bridge Anchored Deep Inside Both Marble Bastions ---
  const pStart = new THREE.Vector3(
    westPeakPos.x + 0.03 * S,
    westSummitY + 0.06 * S,
    westPeakPos.z + 0.02 * S
  );
  const pEnd = new THREE.Vector3(
    eastPeakPos.x - 0.12 * S,
    eyrieY - 0.025 * S,
    eastPeakPos.z + 0.02 * S
  );
  const pMid = pStart.clone().add(pEnd).multiplyScalar(0.5);
  pMid.y += 0.08 * S;

  const bridgeCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
  const skyBridge = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(bridgeCurve, 20, 0.028 * S, 8, false)),
    mats.carraraMarble
  );
  skyBridge.scale.y = 0.72;
  group.add(skyBridge);

  // Exposed Sculpted Metallic Vale Iron Ore Seams firmly grounded in rocky scree (ZERO floating rocks!)
  const rawOre = new THREE.DodecahedronGeometry(0.072 * S, 1);
  const ironOreGeo = tracker.trackGeo(
    displaceGeometry(rawOre, 0.018 * S, 16, 'eyrie_iron_ore', { faceted: true })
  );
  for (const [ox, oz] of [
    [-0.78, 0.12],
    [-0.64, 0.06],
    [0.76, -0.08],
    [0.64, -0.14],
    [0.02, -0.12],
    [0.84, 0.24],
  ] as const) {
    const seam = shadowMesh(ironOreGeo, mats.silverSteel);
    seam.scale.set(1.3, 0.75, 0.9);
    seam.position.set(ox * S, yAt(ox * S, oz * S) + 0.032 * S, oz * S);
    seam.rotation.set(ox, oz * 2, ox * 0.5);
    group.add(seam);
  }

  // Lower rocky foothill crags & sheltered alpine snow-dusted pines filling the full Eyrie basin
  for (const [fx, fz, rB, fh, seed] of [
    [-1.02, -0.04, 0.34, 0.38, 'eyrie_foot_w'],
    [1.04, -0.12, 0.32, 0.36, 'eyrie_foot_e'],
    [-0.84, 0.56, 0.28, 0.24, 'eyrie_foot_sw'],
    [0.86, 0.52, 0.28, 0.22, 'eyrie_foot_se'],
  ] as const) {
    const fy = yAt(fx * S, fz * S);
    const foot = createSculptedCrag(
      0.08 * S,
      rB * S,
      fh * S,
      7,
      3,
      0.045 * S,
      seed,
      mats.darkSlate,
      tracker
    );
    foot.position.set(fx * S, fy + fh * 0.44 * S, fz * S);
    group.add(foot);
  }

  for (const [px, pz, sc] of [
    [-0.98, 0.34, 0.84],
    [0.98, 0.28, 0.82],
    [-1.08, -0.58, 0.86],
    [1.06, -0.62, 0.86],
    [0.02, 0.18, 0.76],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      snowCapped: true,
      foliageMat: mats.pineDark,
    });
  }

  // Soaring White Arryn Falcon with curved swept wings circling high above Giant's Lance!
  const soaringFalcon = new THREE.Group();
  const fBody = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.018 * S, 0.075 * S, 6)),
    mats.carraraMarble
  );
  fBody.rotation.x = Math.PI / 2;
  soaringFalcon.add(fBody);
  for (const side of [-1, 1] as const) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.055 * S, 0.012 * S, -0.01 * S),
      new THREE.Vector3(side * 0.115 * S, 0.002 * S, -0.025 * S),
    ]);
    const fWing = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(wingCurve, 7, 0.009 * S, 5, false)),
      mats.carraraMarble
    );
    fWing.scale.set(1, 0.45, 1.8);
    soaringFalcon.add(fWing);
  }
  group.add(soaringFalcon);

  return {
    group,
    animate(elapsedSec: number) {
      const a = elapsedSec * 0.75;
      const r = 0.52 * S;
      soaringFalcon.position.set(
        Math.cos(a) * r,
        y0 + 1.38 * S + Math.sin(elapsedSec * 1.6) * 0.045 * S,
        -0.44 * S + Math.sin(a) * r * 0.75
      );
      soaringFalcon.rotation.y = -a;
      soaringFalcon.rotation.z = 0.22;
    },
  };
}

export function buildMountainsScene(
  sceneId: CoreMountainsSceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleY?: TerrainHeightSampler
): SceneBuildResult {
  switch (sceneId) {
    case 'casterly_rock_mines':
      return buildCasterlyRockMines(hexRadius, terrainTopY, tracker, sampleY);
    case 'dragonstone_obsidian':
      return buildDragonstoneObsidian(hexRadius, terrainTopY, tracker, sampleY);
    case 'eyrie_giants_lance':
      return buildEyrieGiantsLance(hexRadius, terrainTopY, tracker, sampleY);
    default: {
      const _exhaustive: never = sceneId;
      return _exhaustive;
    }
  }
}
