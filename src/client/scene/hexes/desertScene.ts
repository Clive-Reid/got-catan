/**
 * 1 Collector-Grade Sculpted Game of Thrones Desert / Frozen Waste Diorama (`lands_of_always_winter`):
 * - Sculpted crisp pale-cyan fractured glacial ice-floe mosaic & wind-carved snow banks encircling
 *   a deep cerulean glacial fissure floor (ZERO `transmission > 0`, ZERO water-prop collisions!)
 * - 7 towering razor-faceted glacier-jade monoliths with frosted crystal facet highlights & twin
 *   crystalline base buttress shards paired with frosty blue-slate boulder clusters
 * - Ancient 3-tiered dark-slate carved Weirwood ritual ring with subtle glowing pale-cyan concentric
 *   rune rings, radial rune glyphs, frosted white-bark Weirwood roots & northern-lights shimmer motes!
 */

import * as THREE from 'three';
import { CoreDesertSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addBoulderCluster,
  applyPainterlyStyle,
  applyPainterlyVertexGradient,
  createContactShadow,
  createSculptedCrag,
  createSmoothMound,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

/**
 * Builds a towering razor-faceted hexagonal glacier-jade crystal monolith tapering to a crisp
 * asymmetric crystal summit with frosted snow-white highlights & luminous aquamarine facets
 * (ZERO `transmission > 0`!).
 */
function createGlacierMonolithGeo(
  baseRadius: number,
  height: number,
  seed: number,
  tracker: DisposableTracker
): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(baseRadius * 1.05, 0),
    new THREE.Vector2(baseRadius * 0.96, height * 0.24),
    new THREE.Vector2(baseRadius * 0.84, height * 0.72),
    new THREE.Vector2(baseRadius * 0.42, height * 0.91),
    new THREE.Vector2(0.001, height),
  ];
  const raw = new THREE.LatheGeometry(profile, 6);
  const geo = raw.toNonIndexed();
  raw.dispose();

  // Subtle organic crystal chisel asymmetry so each of the 7 monoliths feels hand-carved
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const hT = Math.max(0, Math.min(1, vy / Math.max(0.001, height)));
    const r = Math.hypot(vx, vz);
    if (r > 0.002) {
      const ang = Math.atan2(vz, vx);
      const asym = 1 + 0.11 * Math.sin(ang * 2 + seed) + 0.06 * Math.cos(ang * 3 - seed);
      vx *= asym;
      vz *= asym;
      // Slight sculpted bevel taper toward summit
      vx += Math.sin(seed * 1.7) * 0.06 * baseRadius * hT;
      pos.setXYZ(i, vx, vy, vz);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const cDeepJade = new THREE.Color(0x3a9db8);
  const cMidGlacier = new THREE.Color(0x7fd6ea);
  const cFrostTip = new THREE.Color(0xe6f8ff);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vy = pos.getY(i);
    const hT = Math.max(0, Math.min(1, vy / Math.max(0.001, height)));
    const ny = Math.max(0, norm.getY(i));
    const nx = norm.getX(i);
    const glint = Math.max(0, ny * 0.75 + nx * 0.35 + 0.15);

    tmp.copy(cDeepJade).lerp(cMidGlacier, Math.min(1, 0.25 + hT * 0.55 + glint * 0.32));
    // Crisp frosted crystal highlights along upper facets & beveled shoulders
    if (hT > 0.66 || ny > 0.45) {
      const frostT = Math.min(0.92, Math.max((hT - 0.6) * 1.35, (ny - 0.36) * 1.3));
      tmp.lerp(cFrostTip, Math.max(0, frostT));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return tracker.trackGeo(geo);
}

/**
 * Builds a beveled polygonal pale-cyan & snow-white fractured glacial ice-floe plate
 * with bright snow-crusted top face and cool glacier-cyan beveled ice walls.
 */
function createIceFloePlate(
  verts: ReadonlyArray<readonly [number, number]>,
  thickness: number,
  mat: THREE.Material,
  tracker: DisposableTracker
): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i < verts.length; i++) {
    // rotateX(-PI/2) maps Shape (x, y) -> World (x, 0, -y), so pass -z as shape y
    const [vx, vz] = verts[i];
    if (i === 0) shape.moveTo(vx, -vz);
    else shape.lineTo(vx, -vz);
  }
  shape.closePath();

  const geo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: true,
      bevelSize: thickness * 0.26,
      bevelThickness: thickness * 0.24,
      bevelSegments: 1,
    })
  );
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();

  // Vertex-color bright snow-white flat tops vs crisp glacier-cyan beveled cliff edges!
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const cTopSnow = new THREE.Color(0xf0f8fe);
  const cMidCyan = new THREE.Color(0xc2e6f7);
  const cEdgeIce = new THREE.Color(0x78c0de);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = Math.max(0, norm.getY(i));
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const dapple = 0.06 * Math.sin(vx * 5.2 + vz * 4.4);
    if (ny > 0.82) {
      tmp.copy(cMidCyan).lerp(cTopSnow, Math.min(1, 0.72 + dapple));
    } else if (ny > 0.35) {
      tmp.copy(cEdgeIce).lerp(cMidCyan, (ny - 0.35) / 0.47);
    } else {
      tmp.copy(cEdgeIce);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return shadowMesh(geo, mat, false, true);
}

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

  const altarCenter = { x: 0, z: -0.02 * S };
  const altarY = yAt(altarCenter.x, altarCenter.z);

  // --- Solid Luminous Cerulean Glacial Crevasse Ice Bed (ZERO transmission > 0, ZERO liquid water collision!) ---
  const crevasseIceMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4aa5cc,
      emissive: 0x145c80,
      emissiveIntensity: 0.24,
      map: mats.snowPure.map,
      bumpMap: mats.snowPure.bumpMap,
      bumpScale: 0.014,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 0.94,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.45,
    })
  );
  const crevasseBed = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.96 * S, 28)),
    crevasseIceMat
  );
  crevasseBed.rotation.x = -Math.PI / 2;
  crevasseBed.position.set(altarCenter.x, 0.03 * S, altarCenter.z);
  crevasseBed.receiveShadow = true;
  group.add(crevasseBed);

  // --- Sculpted Crisp Pale-Cyan Fractured Glacial Ice-Floe Plates & Snow-Bank Ridges (Concept 06 #1!) ---
  const iceFloeMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: mats.snowPure.map,
        bumpMap: mats.snowPure.bumpMap,
        bumpScale: 0.015,
        roughness: 0.36,
        metalness: 0.03,
        clearcoat: 0.38,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.38,
      }),
      'stone'
    )
  );

  // Inner ring: 7 irregular fractured polygonal glacial ice-floe slabs framing the central ritual ring
  for (let f = 0; f < 7; f++) {
    const a0 = (f / 7) * Math.PI * 2 + 0.12;
    const a1 = a0 + (Math.PI * 2) / 7 - 0.085;
    const aMid = (a0 + a1) * 0.5;
    const rIn0 = (0.45 + (f % 2) * 0.025) * S;
    const rIn1 = (0.47 - (f % 2) * 0.02) * S;
    const rOut0 = (0.88 + ((f + 1) % 3) * 0.03) * S;
    const rOutMid = (0.95 + (f % 2) * 0.035) * S;
    const rOut1 = (0.87 + (f % 3) * 0.025) * S;

    const plate = createIceFloePlate(
      [
        [altarCenter.x + Math.cos(a0) * rIn0, altarCenter.z + Math.sin(a0) * rIn0],
        [altarCenter.x + Math.cos(a0 + 0.02) * rOut0, altarCenter.z + Math.sin(a0 + 0.02) * rOut0],
        [altarCenter.x + Math.cos(aMid) * rOutMid, altarCenter.z + Math.sin(aMid) * rOutMid],
        [altarCenter.x + Math.cos(a1 - 0.02) * rOut1, altarCenter.z + Math.sin(a1 - 0.02) * rOut1],
        [altarCenter.x + Math.cos(a1) * rIn1, altarCenter.z + Math.sin(a1) * rIn1],
      ],
      0.022 * S,
      iceFloeMat,
      tracker
    );
    plate.position.y = 0.034 * S + (f % 2) * 0.005 * S;
    group.add(plate);
  }

  // Outer ring: 10 sculpted fractured glacial ice-floe ridges conforming organically to the outer snow shelf (`r <= 1.62 S`)
  for (let o = 0; o < 10; o++) {
    const a0 = (o / 10) * Math.PI * 2 + 0.08;
    const a1 = a0 + (Math.PI * 2) / 10 - 0.075;
    const aMid = (a0 + a1) * 0.5;
    const cx = altarCenter.x + Math.cos(aMid) * 1.24 * S;
    const cz = altarCenter.z + Math.sin(aMid) * 1.24 * S;
    const rIn = 1.02 * S;
    const rOut = (1.5 + (o % 2) * 0.06) * S;

    // Local coordinates around (cx, cz) so each outer floe tilts cleanly with the glacial bowl rim!
    const localPts: Array<[number, number]> = [
      [altarCenter.x + Math.cos(a0) * rIn - cx, altarCenter.z + Math.sin(a0) * rIn - cz],
      [altarCenter.x + Math.cos(a0 + 0.03) * rOut - cx, altarCenter.z + Math.sin(a0 + 0.03) * rOut - cz],
      [altarCenter.x + Math.cos(aMid) * (rOut + 0.05 * S) - cx, altarCenter.z + Math.sin(aMid) * (rOut + 0.05 * S) - cz],
      [altarCenter.x + Math.cos(a1 - 0.03) * rOut - cx, altarCenter.z + Math.sin(a1 - 0.03) * rOut - cz],
      [altarCenter.x + Math.cos(a1) * rIn - cx, altarCenter.z + Math.sin(a1) * rIn - cz],
    ];
    const outerFloe = createIceFloePlate(localPts, 0.028 * S, iceFloeMat, tracker);
    const localY = Math.min(
      yAt(cx, cz),
      yAt(altarCenter.x + Math.cos(aMid) * 1.48 * S, altarCenter.z + Math.sin(aMid) * 1.48 * S) + 0.025 * S
    );
    outerFloe.position.set(cx, localY - 0.008 * S, cz);
    group.add(outerFloe);
  }

  // --- Carved 3-Tiered Dark-Slate Weirwood Ritual Ring with Subtle Pale-Cyan Rune Glow ---
  const daisGroup = new THREE.Group();
  daisGroup.position.set(altarCenter.x, 0.032 * S, altarCenter.z);
  group.add(daisGroup);
  daisGroup.add(createContactShadow(0.49 * S, 0.42, tracker));

  // Stepped circular ancient stone dais (matches Concept Sheet 06 #1's iconic rune-carved stone plinth!)
  const tier1 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.43 * S, 0.47 * S, 0.034 * S, 24)),
    mats.darkSlate
  );
  tier1.position.y = 0.017 * S;
  daisGroup.add(tier1);

  const tier2 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.365 * S, 0.395 * S, 0.032 * S, 24)),
    mats.northernGranite
  );
  tier2.position.y = 0.048 * S;
  daisGroup.add(tier2);

  const tier3 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.275 * S, 0.305 * S, 0.026 * S, 20)),
    mats.darkSlate
  );
  tier3.position.y = 0.072 * S;
  daisGroup.add(tier3);

  // Four carved cardinal stone ritual stair buttresses stepping down onto the ice floes
  const stepButtressGeo = tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.056 * S, 0.13 * S));
  for (let c = 0; c < 4; c++) {
    const ca = (c / 4) * Math.PI * 2 + Math.PI / 4;
    const step = shadowMesh(stepButtressGeo, mats.northernGranite);
    step.position.set(Math.cos(ca) * 0.425 * S, 0.028 * S, Math.sin(ca) * 0.425 * S);
    step.rotation.y = -ca + Math.PI / 2;
    daisGroup.add(step);
  }

  // Subtle Pale-Cyan Glowing Concentric Rune Rings & 8 Engraved Radial Rune Bars
  // Keep static concentric rings/bars on shared `mats.iceRuneGlow` so they merge into 1 draw call!
  const ritualHeartMat = tracker.trackMat(mats.iceRuneGlow.clone());
  ritualHeartMat.emissiveIntensity = 0.92;

  const outerRuneRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.345 * S, 0.009 * S, 5, 22)),
    mats.iceRuneGlow
  );
  outerRuneRing.rotation.x = Math.PI / 2;
  outerRuneRing.position.y = 0.066 * S;
  daisGroup.add(outerRuneRing);

  const innerRuneRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.245 * S, 0.008 * S, 5, 20)),
    mats.iceRuneGlow
  );
  innerRuneRing.rotation.x = Math.PI / 2;
  innerRuneRing.position.y = 0.087 * S;
  daisGroup.add(innerRuneRing);

  const runeBarGeo = tracker.trackGeo(new THREE.BoxGeometry(0.016 * S, 0.006 * S, 0.044 * S));
  for (let g = 0; g < 8; g++) {
    const ga = (g / 8) * Math.PI * 2;
    const glyph = new THREE.Mesh(runeBarGeo, mats.iceRuneGlow);
    glyph.position.set(Math.cos(ga) * 0.312 * S, 0.066 * S, Math.sin(ga) * 0.312 * S);
    glyph.rotation.y = -ga + Math.PI / 2;
    daisGroup.add(glyph);
  }

  // --- Ancient Snow-Bound Weirwood Ritual Stump & Gnarled Frosted White-Bark Roots ---
  const frostedBarkMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshPhysicalMaterial({
        color: 0xd8eaf6,
        map: mats.birchWeirwood.map,
        bumpMap: mats.birchWeirwood.bumpMap,
        bumpScale: 0.016,
        roughness: 0.42,
        metalness: 0.04,
        clearcoat: 0.52,
        clearcoatRoughness: 0.22,
      }),
      'wood'
    )
  );

  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2 + 0.25;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.09 * S, 0.135 * S, Math.sin(a) * 0.09 * S),
      new THREE.Vector3(Math.cos(a + 0.16) * 0.2 * S, 0.092 * S, Math.sin(a + 0.16) * 0.2 * S),
      new THREE.Vector3(Math.cos(a + 0.06) * 0.32 * S, 0.058 * S, Math.sin(a + 0.06) * 0.32 * S),
    ]);
    const root = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(rootCurve, 7, 0.022 * S, 5, false)),
      frostedBarkMat
    );
    daisGroup.add(root);
  }

  const deadStump = createSculptedCrag(
    0.125 * S,
    0.185 * S,
    0.125 * S,
    8,
    3,
    0.016 * S,
    'winter_weirwood_stump',
    frostedBarkMat,
    tracker
  );
  deadStump.position.y = 0.125 * S;
  daisGroup.add(deadStump);

  const ritualHeart = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.056 * S, 0)),
    ritualHeartMat
  );
  ritualHeart.position.y = 0.205 * S;
  daisGroup.add(ritualHeart);

  // --- 7 Towering Faceted Glacier-Jade Monoliths (ZERO transmission > 0 — Crisp Frosted Crystal Highlights!) ---
  const glacierMonolithMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: 0x166a8a,
      emissiveIntensity: 0.24,
      bumpMap: mats.glacialIce.bumpMap,
      bumpScale: 0.014,
      roughness: 0.11,
      metalness: 0.06,
      ior: 1.56,
      sheen: 0.92,
      sheenColor: new THREE.Color(0xdcf6ff),
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      flatShading: true,
    })
  );

  // Shared snow-bank material cradling the base of each towering crystal monolith
  const snowBankMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: mats.snowPure.map,
        bumpMap: mats.snowPure.bumpMap,
        bumpScale: 0.014,
        roughness: 0.72,
        metalness: 0.02,
      }),
      'stone'
    )
  );

  const monolithCount = 7;
  const monolithMeshes: THREE.Mesh[] = [];
  // Reuse 2 sculpted hero monolith crystal geometries + 1 baby crystal shard for ultra-lean GPU Geo RAM!
  const heroMonoGeoA = createGlacierMonolithGeo(0.132 * S, 0.72 * S, 1.4, tracker);
  const heroMonoGeoB = createGlacierMonolithGeo(0.122 * S, 0.68 * S, 3.8, tracker);
  const babyCrystalGeo = createGlacierMonolithGeo(0.054 * S, 0.23 * S, 2.7, tracker);

  // Subtle trailing frost crystal shards tracing the iconic 7-arm White Walker spiral
  const rawTrailShard = new THREE.ConeGeometry(0.036 * S, 0.115 * S, 5, 1);
  const spiralShardGeo = tracker.trackGeo(
    displaceGeometry(rawTrailShard, 0.008 * S, 16, 'winter_spiral_shard', {
      pinBottom: true,
      faceted: true,
    })
  );

  for (let arm = 0; arm < monolithCount; arm++) {
    const baseAngle = (arm / monolithCount) * Math.PI * 2 + 0.18;

    // 3 low-profile trailing spiral frost shards radiating cleanly from altar toward monolith
    for (let step = 0; step < 3; step++) {
      const t = step / 3;
      const rad = (0.56 + t * 0.34) * S;
      const theta = baseAngle + t * 0.72;
      const sx = altarCenter.x + Math.cos(theta) * rad;
      const sz = altarCenter.z + Math.sin(theta) * rad;
      const sy = Math.max(yAt(sx, sz), 0.05 * S);

      const trailShard = shadowMesh(
        spiralShardGeo,
        step === 1 ? mats.frostBoulder : mats.glacialIce,
        false,
        true
      );
      const stScale = 0.68 + t * 0.34;
      trailShard.scale.set(stScale, stScale, stScale * 0.8);
      trailShard.position.set(sx, sy + 0.042 * stScale * S, sz);
      trailShard.rotation.y = -theta + 0.35;
      trailShard.rotation.z = Math.cos(theta) * 0.14;
      group.add(trailShard);
    }

    // Towering Faceted Glacier-Jade Monolith standing proudly around the outer ice ring
    const monoTheta = baseAngle + 0.85;
    const monoRad = (1.1 + (arm % 2) * 0.07) * S;
    const monoH = (0.66 + (arm % 3) * 0.095) * S;
    const monoW = (0.125 + (arm % 2) * 0.018) * S;

    const mx = altarCenter.x + Math.cos(monoTheta) * monoRad;
    const mz = altarCenter.z + Math.sin(monoTheta) * monoRad;
    const my = yAt(mx, mz);

    const monoShadow = createContactShadow(monoW * 1.8, 0.42, tracker);
    monoShadow.position.set(mx, my + 0.006 * S, mz);
    group.add(monoShadow);

    // Wind-carved snow bank cradling the monolith's base (matching Concept Sheet 06 #1!)
    const bank = createSmoothMound(
      monoW * 1.15,
      monoW * 2.15,
      0.09 * S,
      10,
      2,
      0.015 * S,
      `mono_snowbank_${arm}`,
      snowBankMat,
      tracker
    );
    applyPainterlyVertexGradient(bank.geometry, {
      topHex: 0xf4fafe,
      midHex: 0xd8ebf7,
      botHex: 0x8fb8d4,
      seed: arm * 5.3,
    });
    bank.position.set(mx, my + 0.025 * S, mz);
    group.add(bank);

    // Main towering crystal monolith (nearly upright with subtle poetic 4–6° lean like Concept 06 #1!)
    const monolith = shadowMesh(
      arm % 2 === 0 ? heroMonoGeoA : heroMonoGeoB,
      glacierMonolithMat,
      true,
      true
    );
    monolith.scale.set(monoW / (0.128 * S), monoH / (0.7 * S), monoW / (0.128 * S));
    monolith.position.set(mx, my - 0.015 * S, mz);
    monolith.rotation.y = -monoTheta + 0.25 + arm * 0.6;
    monolith.rotation.z = -Math.cos(monoTheta) * 0.07;
    monolith.rotation.x = -Math.sin(monoTheta) * 0.07;
    group.add(monolith);
    monolithMeshes.push(monolith);

    // Twin smaller faceted crystal buttress shards hugging the monolith base
    for (const side of [-1, 1] as const) {
      const ba = monoTheta + side * 0.14;
      const bx = mx + Math.cos(ba + Math.PI * 0.45 * side) * monoW * 0.92;
      const bz = mz + Math.sin(ba + Math.PI * 0.45 * side) * monoW * 0.92;
      const baby = shadowMesh(babyCrystalGeo, glacierMonolithMat, true, true);
      baby.scale.setScalar(side > 0 ? 0.95 : 0.78);
      baby.position.set(bx, my - 0.01 * S, bz);
      baby.rotation.set(side * 0.14, ba, -side * 0.18);
      group.add(baby);
    }

    // Sculpted frosty blue-slate glacial boulders tucked cleanly between monoliths (`r <= 1.54 S`)
    const cragAngle = monoTheta + 0.42;
    const cragX = altarCenter.x + Math.cos(cragAngle) * 1.32 * S;
    const cragZ = altarCenter.z + Math.sin(cragAngle) * 1.32 * S;
    addBoulderCluster(group, tracker, cragX, yAt(cragX, cragZ), cragZ, mats.frostBoulder, [
      0.115 * S,
      0.078 * S,
      0.052 * S,
    ]);
  }

  // Ethereal rising northern-lights pale-cyan frost shimmer motes
  const moteGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.017 * S, 0));
  const frostMotes: THREE.Mesh[] = [];
  for (let m = 0; m < 6; m++) {
    const mote = new THREE.Mesh(moteGeo, ritualHeartMat);
    group.add(mote);
    frostMotes.push(mote);
  }

  const baseMonoScaleY = monolithMeshes.map((m) => m.scale.y);

  return {
    group,
    animate(elapsedSec: number) {
      ritualHeart.rotation.y = elapsedSec * 0.85;
      ritualHeartMat.emissiveIntensity =
        0.88 + 0.36 * Math.sin(elapsedSec * 2.2);

      for (let i = 0; i < monolithMeshes.length; i++) {
        const wave = 1 + 0.022 * Math.sin(elapsedSec * 1.9 - i * 0.9);
        monolithMeshes[i].scale.y = baseMonoScaleY[i] * wave;
      }

      for (let i = 0; i < frostMotes.length; i++) {
        const cyc = (elapsedSec * 0.32 + i / frostMotes.length) % 1;
        const a = elapsedSec * 0.42 + i * 1.05;
        const r = (0.42 + 0.48 * cyc) * S;
        frostMotes[i].position.set(
          Math.cos(a) * r,
          altarY + (0.18 + cyc * 0.68) * S,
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
