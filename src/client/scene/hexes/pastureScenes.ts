/**
 * 4 Collector-Grade Sculpted Game of Thrones Pasture Dioramas (`wool`) — Concept Sheet 02 Fidelity:
 * 1. `dothraki_sea` — Twin rearing cast-bronze horse statues & curved dry-stone wing walls framing the Horse Gate road, snow-dusted Mother of Mountains crags, sunlit golden-wheat steppe mounds, felt-banded yurts, campfire & cauldron, horses & prominent white sheep.
 * 2. `highgarden_meadows` — Sculpted two-tone rose-hedge maze rings with blooming golden-rose dots & 4 rose-trellised archways, grand white-marble colonnaded gazebo dome, limestone walkways, sunlit golden-yellow corner trees, marble benches & 6 grazing white sheep.
 * 3. `vale_alyssas_tears` — Dramatic layered vertical slate-limestone cliff crags framing tumbling white waterfall & frothy turquoise plunge pool, mossy dry-stone sheepfold corral packed with white sheep, stone shepherd cottage with amber windows & smoke, circling falcon & cobbled path.
 * 4. `tarth_sapphire_downs` — Luminous shallow-aqua-to-sapphire watercolor cove with sandy beach & white lapping surf foam along sculpted pale chalk sea-cliffs, grounded wooden jetty & moored sailboat, blue-slate stone cottage with smoking chimney, dry-stone wall, windswept coastal pines & 10 grazing sheep.
 */

import * as THREE from 'three';
import { CorePastureSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addBroadleafTree,
  addChimneyWithSmoke,
  addCratesAndBarrels,
  addCypressTree,
  addDryStoneWall,
  addHorseMiniature,
  addOrganicShrub,
  addPineTree,
  addSculptedBoat,
  addSheepMiniature,
  addShorelineReedsAndFoam,
  addWildflowerCluster,
  addWoodenRailFence,
  applyPainterlyStyle,
  applyPainterlyVertexGradient,
  buildSculptedRearingStallion,
  createContactShadow,
  createFlowingWaterMaterial,
  createSmoothMound,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  markAnimated,
  shadowMesh,
} from './materials';

// ============================================================================
// Shared Lean Indexed Sculpting Helpers (100% indexed, 0 CapsuleGeometry, 0 transmission)
// ============================================================================

/**
 * Builds a 100% indexed, organically tapered, vertical-strata sculpted cliff buttress
 * with elevation + normal painterly vertex shading (zero round smooth traffic-cone pillars!).
 */
function buildSculptedCliffCragGeo(
  rx: number,
  rz: number,
  height: number,
  topScale: number,
  radialSegs: number,
  heightSegs: number,
  seed: number,
  palette: {
    footHex: number;
    shadowHex: number;
    faceHex: number;
    crestHex: number;
    snowAmt?: number;
  }
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1.0, 1.0, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;
  const halfH = height * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);
    const rad = Math.hypot(vx, vz);
    const t = Math.max(0, Math.min(1, (vy + halfH) / Math.max(0.0001, height)));

    if (rad > 0.0001) {
      const ang = Math.atan2(vz, vx);
      // Angular vertical buttress ribs + subtle stepped strata terraces
      const ribs =
        1.0 +
        0.18 * Math.cos(ang * 3 + seed) +
        0.11 * Math.sin(ang * 5 - seed * 1.3) +
        0.06 * Math.cos(ang * 7 + seed * 0.7);
      const strataStep = Math.sin(t * Math.PI * 3.5 + seed * 0.5) * 0.045 * (1 - t * 0.35);
      // Broad talus foot tapering cleanly to rugged upper cliff crown
      const taper = THREE.MathUtils.lerp(1.12, topScale, Math.pow(t, 0.82)) + strataStep;
      vx *= rx * taper * ribs;
      vz *= rz * taper * ribs;
      // Subtle organic crest undulation on upper rock shelf
      if (t > 0.92) {
        vy +=
          (Math.sin(ang * 3 + seed * 1.7) * 0.055 + Math.cos(ang * 2 - seed) * 0.035) * height;
      }
      // Gentle natural spine lean
      vx += Math.sin(t * 2.1 + seed) * rx * 0.07 * t;
      vz += Math.cos(t * 1.8 - seed) * rz * 0.06 * t;
    } else if (t > 0.5) {
      // Slightly domed rugged summit center
      vy += 0.05 * height;
    }

    pos.setXYZ(i, vx, vy, vz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const cFoot = new THREE.Color(palette.footHex);
  const cShadow = new THREE.Color(palette.shadowHex);
  const cFace = new THREE.Color(palette.faceHex);
  const cCrest = new THREE.Color(palette.crestHex);
  const cSnow = new THREE.Color(0xece7dc);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  const snowAmt = palette.snowAmt ?? 0;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = norm.getY(i);
    const nx = norm.getX(i);
    const t = Math.max(0, Math.min(1, (vy + halfH) / Math.max(0.0001, height)));
    const strataVar = Math.sin(t * 14.0 + vx * 5.0 + seed) * 0.07;

    if (t < 0.24) {
      tmp.copy(cFoot).lerp(cFace, t / 0.24);
    } else if (t < 0.78) {
      tmp.copy(cFace).lerp(cCrest, Math.max(0, Math.min(1, (t - 0.24) / 0.54 + strataVar)));
    } else {
      tmp.copy(cCrest);
      if (snowAmt > 0) {
        const snowBlend = Math.min(1, ((t - 0.74) / 0.26) * snowAmt * (0.65 + Math.max(0, ny) * 0.6));
        tmp.lerp(cSnow, snowBlend);
      }
    }

    // Crisp watercolor facet contrast: cool slate crevices on shadowed faces, warm light on sunlit upper slopes
    const sunDot = Math.max(0, nx * 0.45 + ny * 0.78 - vz * 0.12);
    if (sunDot < 0.35) {
      tmp.lerp(cShadow, Math.min(0.62, (0.35 - sunDot) * 1.45));
    } else if (ny > 0.62 && t > 0.45 && snowAmt === 0) {
      tmp.lerp(cCrest, (ny - 0.62) * 0.42);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a 100% indexed smooth terrain-conforming Outlanders packed-earth trail ribbon
 * (`#B99669` warm beaten soil with subtle twin wheel-ruts & feathered olive-earth edges).
 */
function buildTerrainRoadRibbon(
  pointsXZ: ReadonlyArray<[number, number]>,
  halfWidthStart: number,
  halfWidthEnd: number,
  sampleY: (x: number, z: number) => number,
  S: number,
  yLift = 0.011,
  samples = 22,
  taperEnds = true
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    pointsXZ.map(([x, z]) => new THREE.Vector3(x, 0, z))
  );
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Outlanders warm packed-earth palette: sunlit crown -> subtle darker twin cart ruts -> feathered verge
  const cCrown = new THREE.Color(0xfff1dc);
  const cRut = new THREE.Color(0xdac2a0);
  const cVerge = new THREE.Color(0xceca9c);

  // 5-point cross section: outerL, rutL, centerCrown, rutR, outerR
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

    // Preserve full weld width when `taperEnds === false` so worldConnections joins with 0.00 gap!
    const endFade = taperEnds ? Math.min(1, Math.min(t * 7.5, (1 - t) * 7.5)) : 1;
    const hw = THREE.MathUtils.lerp(halfWidthStart, halfWidthEnd, t) * (0.5 + 0.5 * endFade);

    for (let j = 0; j < cols; j++) {
      const wx = p.x + nx * hw * offsets[j];
      const wz = p.z + nz * hw * offsets[j];
      const wy = sampleY(wx, wz) + lifts[j];
      positions.push(wx, wy, wz);
      uvs.push(t * 3.0, j / (cols - 1));
      const sc = stationColors[j];
      colors.push(sc.r, sc.g, sc.b);
    }
  }

  for (let i = 0; i < samples; i++) {
    const r0 = i * cols;
    const r1 = (i + 1) * cols;
    for (let j = 0; j < cols - 1; j++) {
      const a = r0 + j;
      const b = r1 + j;
      const c = r0 + j + 1;
      const d = r1 + j + 1;
      // Outward +Y winding
      indices.push(a, c, b);
      indices.push(c, d, b);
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

/**
 * Builds a 100% indexed, sculpted two-tone rounded-crown curved hedge wall
 * (used in Highgarden Rose Labyrinth — ~5x leaner GPU memory than ExtrudeGeometry!).
 */
function buildIndexedCurvedHedgeArc(
  radius: number,
  halfThick: number,
  height: number,
  startAngle: number,
  endAngle: number,
  arcSegs: number,
  seed: number
): THREE.BufferGeometry {
  // 6-vertex cross section (outer-bottom -> outer-shoulder -> outer-crown -> inner-crown -> inner-shoulder -> inner-bottom)
  const profile: ReadonlyArray<{ dr: number; dy: number; v: number }> = [
    { dr: halfThick * 1.04, dy: -0.015 * height, v: 0.0 },
    { dr: halfThick * 0.98, dy: height * 0.72, v: 0.25 },
    { dr: halfThick * 0.56, dy: height * 1.0, v: 0.45 },
    { dr: -halfThick * 0.56, dy: height * 1.0, v: 0.55 },
    { dr: -halfThick * 0.98, dy: height * 0.72, v: 0.75 },
    { dr: -halfThick * 1.04, dy: -0.015 * height, v: 1.0 },
  ];
  const pCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= arcSegs; s++) {
    const t = s / arcSegs;
    const ang = THREE.MathUtils.lerp(startAngle, endAngle, t);
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const organicWave = Math.sin(t * Math.PI * 3 + seed) * 0.045;

    for (let k = 0; k < pCount; k++) {
      const pr = profile[k];
      const ripple = k >= 1 && k <= 4 ? organicWave * halfThick : 0;
      const r = radius + pr.dr + ripple;
      const y = pr.dy + (k === 2 || k === 3 ? Math.cos(t * Math.PI * 5 + seed) * height * 0.04 : 0);
      positions.push(cosA * r, y, sinA * r);
      uvs.push(t * 2.5, pr.v);
    }
  }

  for (let s = 0; s < arcSegs; s++) {
    const r0 = s * pCount;
    const r1 = (s + 1) * pCount;
    for (let k = 0; k < pCount - 1; k++) {
      const a = r0 + k;
      const b = r1 + k;
      const c = r0 + k + 1;
      const d = r1 + k + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  // Clean closed start & end caps
  const addEndCap = (stationIdx: number, flip: boolean) => {
    const base = stationIdx * pCount;
    const cx =
      (positions[base * 3] +
        positions[(base + 2) * 3] +
        positions[(base + 3) * 3] +
        positions[(base + 5) * 3]) *
      0.25;
    const cy = height * 0.45;
    const cz =
      (positions[base * 3 + 2] +
        positions[(base + 2) * 3 + 2] +
        positions[(base + 3) * 3 + 2] +
        positions[(base + 5) * 3 + 2]) *
      0.25;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0.5);
    for (let k = 0; k < pCount; k++) {
      const i0 = base + k;
      const i1 = base + ((k + 1) % pCount);
      if (flip) {
        indices.push(centerIdx, i1, i0);
      } else {
        indices.push(centerIdx, i0, i1);
      }
    }
  };
  addEndCap(0, false);
  addEndCap(arcSegs, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Crisp two-tone Highgarden rose-hedge gradient harmonized with Concept Sheet 08 sunlit olive-sage meadow!
  applyPainterlyVertexGradient(geo, {
    topHex: 0xeaeaa8,
    midHex: 0xc2d892,
    botHex: 0x45634b,
    yMin: 0,
    yMax: height,
    seed,
  });
  return geo;
}

/**
 * Builds a 100% indexed straight two-tone trimmed rose-hedge border segment.
 */
function buildIndexedStraightHedge(
  length: number,
  thickness: number,
  height: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(length, height, thickness, 4, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Shift bottom to y = -0.01*height and round top crown gently
    y += height * 0.48;
    const topT = Math.max(0, y / height);
    if (topT > 0.72) {
      z *= 0.84;
      x *= 0.96;
      y += Math.sin(x * 16 + seed) * height * 0.04;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  applyPainterlyVertexGradient(geo, {
    topHex: 0xeaeaa8,
    midHex: 0xc2d892,
    botHex: 0x45634b,
    yMin: 0,
    yMax: height,
    seed,
  });
  return geo;
}

/**
 * Windswept asymmetric coastal pine (bent gnarled trunk + flattened layered coastal needle pads)
 * crafted for the Emerald Downs of Tarth (Concept Sheet 02 #4).
 */
function addWindsweptCoastalPine(
  parent: THREE.Group,
  tracker: DisposableTracker,
  x: number,
  y: number,
  z: number,
  scale: number,
  leanDirAngle: number,
  foliageMat: THREE.Material
): THREE.Group {
  const mats = getSharedHexMaterials();
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.rotation.y = leanDirAngle;
  tree.scale.setScalar(scale);

  const seed = Math.round((x * 47 + z * 61) * 10);
  tree.add(createContactShadow(0.22, 0.42, tracker));

  // Gnarled wind-swept curved trunk leaning cleanly along +X
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.03, 0.1, 0.01),
    new THREE.Vector3(0.11, 0.22, -0.01),
    new THREE.Vector3(0.19, 0.31, 0.0),
  ]);
  const trunk = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(trunkCurve, 8, 0.024, 7, false)),
    mats.darkTimber
  );
  tree.add(trunk);

  // Secondary wind-swept branch bough
  const boughCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.19, 0.0),
    new THREE.Vector3(0.01, 0.25, 0.05),
    new THREE.Vector3(-0.06, 0.27, 0.07),
  ]);
  const bough = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(boughCurve, 6, 0.014, 6, false)),
    mats.darkTimber
  );
  tree.add(bough);

  // 4 wind-flattened umbrella-pine emerald foliage cloud pads
  const pads = [
    { px: 0.21, py: 0.33, pz: 0.0, r: 0.145, sx: 1.48, sy: 0.44, sz: 1.15 },
    { px: 0.13, py: 0.29, pz: -0.05, r: 0.115, sx: 1.38, sy: 0.42, sz: 1.08 },
    { px: -0.06, py: 0.28, pz: 0.07, r: 0.105, sx: 1.32, sy: 0.42, sz: 1.05 },
    { px: 0.25, py: 0.36, pz: 0.03, r: 0.092, sx: 1.28, sy: 0.4, sz: 0.96 },
  ];
  pads.forEach((p, idx) => {
    const raw = new THREE.SphereGeometry(p.r, 9, 6);
    const organic = displaceGeometry(raw, p.r * 0.14, 14, seed + idx * 17, {
      faceted: false,
      yScale: 0.45,
    });
    applyPainterlyVertexGradient(organic, {
      topHex: 0xfff8dc,
      midHex: 0xeaf2d6,
      botHex: 0x45606e,
      yMin: 0.22,
      yMax: 0.4,
      yOffset: p.py,
      seed: seed + idx * 9,
    });
    tracker.trackGeo(organic);
    const pad = shadowMesh(organic, foliageMat);
    pad.scale.set(p.sx, p.sy, p.sz);
    pad.position.set(p.px, p.py, p.pz);
    tree.add(pad);
  });

  parent.add(tree);
  return tree;
}

/**
 * Sculpted soaring golden-brown Vale falcon (streamlined raptor body, swept wings, fanned tail)
 * for circling peacefully above Alyssa's Tears (Concept Sheet 02 #3).
 */
function buildSoaringFalcon(
  tracker: DisposableTracker,
  S: number
): THREE.Group {
  const mats = getSharedHexMaterials();
  const falcon = new THREE.Group();
  markAnimated(falcon);

  const featherMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x8d633b,
        roughness: 0.8,
        envMapIntensity: 0.28,
        vertexColors: true,
      }),
      'wood'
    )
  );
  const wingTipMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x5c3e24,
        roughness: 0.84,
        envMapIntensity: 0.25,
      }),
      'wood'
    )
  );

  // Streamlined raptor fuselage oriented along +Z
  const bodyProfile = [
    new THREE.Vector2(0.0, -0.095 * S),
    new THREE.Vector2(0.016 * S, -0.055 * S),
    new THREE.Vector2(0.025 * S, 0.0),
    new THREE.Vector2(0.022 * S, 0.048 * S),
    new THREE.Vector2(0.016 * S, 0.075 * S),
    new THREE.Vector2(0.0, 0.092 * S),
  ];
  const bodyGeo = tracker.trackGeo(
    applyPainterlyVertexGradient(new THREE.LatheGeometry(bodyProfile, 10), {
      topHex: 0xffeacc,
      midHex: 0xdec09a,
      botHex: 0x644c3a,
      seed: 2.3,
    })
  );
  bodyGeo.rotateX(Math.PI / 2);
  const body = shadowMesh(bodyGeo, featherMat, true, false);
  body.scale.set(1.0, 0.72, 1.0);
  falcon.add(body);

  // Hooked golden beak
  const beak = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.007 * S, 0.022 * S, 6)),
    mats.goldLeaf,
    false,
    false
  );
  beak.rotation.x = Math.PI * 0.56;
  beak.position.set(0, -0.002 * S, 0.096 * S);
  falcon.add(beak);

  // Fanned raptor tail
  const tailGeo = tracker.trackGeo(new THREE.ConeGeometry(0.036 * S, 0.072 * S, 4));
  tailGeo.rotateX(-Math.PI / 2);
  const tail = shadowMesh(tailGeo, wingTipMat, false, false);
  tail.scale.set(1.15, 0.16, 1.0);
  tail.position.set(0, 0.002 * S, -0.095 * S);
  falcon.add(tail);

  // Gracefully cambered swept raptor wings
  for (const side of [-1, 1] as const) {
    const innerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.004 * S, 0.018 * S),
      new THREE.Vector3(side * 0.075 * S, 0.022 * S, 0.028 * S),
      new THREE.Vector3(side * 0.145 * S, 0.016 * S, -0.004 * S),
      new THREE.Vector3(side * 0.195 * S, 0.028 * S, -0.038 * S),
    ]);
    const wingGeo = tracker.trackGeo(
      applyPainterlyVertexGradient(new THREE.TubeGeometry(innerCurve, 9, 0.016 * S, 6, false), {
        topHex: 0xfff0d4,
        midHex: 0xdab892,
        botHex: 0x5c4636,
        seed: side * 3,
      })
    );
    const wing = shadowMesh(wingGeo, featherMat, true, false);
    wing.scale.set(1.0, 0.24, 2.35);
    falcon.add(wing);

    // Darker primary wing-tip feathers
    const tipGeo = tracker.trackGeo(new THREE.ConeGeometry(0.018 * S, 0.075 * S, 5));
    tipGeo.rotateZ(-side * Math.PI * 0.52);
    const tip = shadowMesh(tipGeo, wingTipMat, false, false);
    tip.scale.set(1.0, 0.22, 1.45);
    tip.position.set(side * 0.185 * S, 0.024 * S, -0.036 * S);
    tip.rotation.y = side * 0.28;
    falcon.add(tip);
  }

  return falcon;
}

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

  // --- 1. Sunlit Olive-Ochre Steppe Turf Swells (Harmonized w/ Concept Sheet 08 Continent Meadow!) ---
  const steppeSwellMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb6b274,
        map: mats.steppeGrass.map,
        bumpMap: mats.steppeGrass.bumpMap,
        bumpScale: 0.014,
        roughness: 0.88,
        envMapIntensity: 0.26,
        vertexColors: true,
      }),
      'terrain'
    )
  );
  for (const [mx, mz, rTop, rBot, mh, seed] of [
    [-0.92, -0.18, 0.28, 0.48, 0.044, 'doth_mound_w'],
    [0.92, -0.18, 0.26, 0.46, 0.042, 'doth_mound_e'],
    [-0.78, 0.68, 0.24, 0.44, 0.036, 'doth_mound_sw'],
    [0.78, 0.68, 0.24, 0.42, 0.036, 'doth_mound_se'],
  ] as const) {
    const mound = createSmoothMound(
      rTop * S,
      rBot * S,
      mh * S,
      14,
      2,
      0.014 * S,
      seed,
      steppeSwellMat,
      tracker
    );
    applyPainterlyVertexGradient(mound.geometry, {
      topHex: 0xd6cf92,
      midHex: 0xbab778,
      botHex: 0x9aa468,
      seed: mx * 7 + mz * 11,
    });
    mound.position.set(mx * S, yAt(mx * S, mz * S) + mh * 0.34 * S, mz * S);
    mound.castShadow = false;
    group.add(mound);
  }

  // --- 2. Sculpted Snow-Dusted Mother of Mountains Crags (Framing an Open NW Godsway Pass!) ---
  const mountainMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.goldenLimestone.map,
        bumpMap: mats.goldenLimestone.bumpMap,
        bumpScale: 0.024,
        roughness: 0.86,
        metalness: 0.03,
        envMapIntensity: 0.28,
        vertexColors: true,
        flatShading: false,
      }),
      'stone'
    )
  );

  const cragConfigs = [
    { x: 0.18, z: -1.18, rx: 0.48, rz: 0.3, h: 0.82, top: 0.04, snow: 0.88, seed: 1.1 },
    { x: -0.22, z: -1.24, rx: 0.34, rz: 0.24, h: 0.56, top: 0.07, snow: 0.58, seed: 2.7 },
    { x: 0.62, z: -1.04, rx: 0.36, rz: 0.26, h: 0.56, top: 0.08, snow: 0.52, seed: 4.3 },
    { x: -0.04, z: -0.96, rx: 0.22, rz: 0.17, h: 0.3, top: 0.14, snow: 0.18, seed: 5.9 },
    { x: 0.38, z: -0.9, rx: 0.24, rz: 0.18, h: 0.32, top: 0.16, snow: 0.15, seed: 7.4 },
  ];
  for (const mc of cragConfigs) {
    const cragGeo = tracker.trackGeo(
      buildSculptedCliffCragGeo(mc.rx * S, mc.rz * S, mc.h * S, mc.top, 14, 5, mc.seed, {
        footHex: 0x9aa46a,
        shadowHex: 0x5c5b63,
        faceHex: 0xb9a888,
        crestHex: 0xdccbb0,
        snowAmt: mc.snow,
      })
    );
    const mesh = shadowMesh(cragGeo, mountainMat);
    const by = yAt(mc.x * S, mc.z * S);
    mesh.position.set(mc.x * S, by + mc.h * 0.45 * S - 0.03 * S, mc.z * S);
    group.add(mesh);
  }

  // --- 3. Smooth Outlanders Packed-Earth Godsway (#B99669, 0 Polka-Dot Stones!) Welding to Exact N/S Anchors ---
  const roadMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb99669,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.014,
        roughness: 0.92,
        envMapIntensity: 0.22,
        vertexColors: true,
      }),
      'terrain'
    )
  );
  // Exact local road anchors: South = (0.36, 1.14), Horse Gate Center = (0.00, -0.26), North-West Pass = (-0.68, -1.14)
  const roadPts: Array<[number, number]> = [
    [0.36 * S, 1.14 * S],
    [0.18 * S, 0.64 * S],
    [0.04 * S, 0.14 * S],
    [0.0 * S, -0.26 * S],
    [-0.32 * S, -0.74 * S],
    [-0.68 * S, -1.14 * S],
  ];
  const godswayGeo = tracker.trackGeo(
    buildTerrainRoadRibbon(roadPts, 0.145 * S, 0.145 * S, yAt, S, 0.014, 26, false)
  );
  const godsway = shadowMesh(godswayGeo, roadMat, false, true);
  group.add(godsway);

  // --- 4. Monumental Cast-Bronze Horse Gate Arch + Sturdy Curved Dry-Stone Flanking Walls ---
  const vaesBronzeMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xa67e4a,
      emissive: 0x1c1408,
      emissiveIntensity: 0.1,
      bumpMap: mats.agedBronze.bumpMap,
      bumpScale: 0.008,
      metalness: 0.68,
      roughness: 0.4,
      clearcoat: 0.12,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.58,
      vertexColors: true,
    })
  );

  const gateZ = -0.26 * S;
  const plinthHalfSpan = 0.39 * S;
  const gateBaseY = Math.max(yAt(-plinthHalfSpan, gateZ), yAt(plinthHalfSpan, gateZ));
  const plinthTopY = gateBaseY + 0.22 * S;

  for (const side of [-1, 1] as const) {
    const plinthX = side * plinthHalfSpan;
    const groundY = yAt(plinthX, gateZ);

    const shadow = createContactShadow(0.28 * S, 0.48, tracker);
    shadow.position.set(plinthX, groundY + 0.005 * S, gateZ);
    group.add(shadow);

    // Carved stepped warm-limestone rectangular/beveled monument pedestal (Concept Sheet 02 #1!)
    const stoneBaseH = plinthTopY - 0.065 * S - (groundY - 0.05 * S);
    const lowerPlinth = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.32 * S, stoneBaseH, 0.28 * S)),
      mats.creamLimestone
    );
    lowerPlinth.position.set(plinthX, groundY - 0.05 * S + stoneBaseH * 0.5, gateZ);
    group.add(lowerPlinth);

    const midTrim = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.35 * S, 0.032 * S, 0.31 * S)),
      mats.dornishAdobe
    );
    midTrim.position.set(plinthX, plinthTopY - 0.08 * S, gateZ);
    group.add(midTrim);

    // Burnished cast-bronze upper pedestal cap
    const upperPlinthGeo = tracker.trackGeo(
      applyPainterlyVertexGradient(new THREE.BoxGeometry(0.27 * S, 0.068 * S, 0.24 * S), {
        topHex: 0xf4dc9e,
        midHex: 0xc29c64,
        botHex: 0x564e3e,
        seed: side * 3,
      })
    );
    const upperPlinth = shadowMesh(upperPlinthGeo, vaesBronzeMat);
    upperPlinth.position.set(plinthX, plinthTopY - 0.034 * S, gateZ);
    group.add(upperPlinth);

    // Sturdy, unmistakably sculpted curved dry-stone flanking walls sweeping outward from each plinth!
    const wallPts: Array<[number, number]> = [
      [side * 0.52 * S, gateZ],
      [side * 0.76 * S, gateZ + 0.09 * S],
      [side * 1.0 * S, gateZ + 0.2 * S],
    ];
    addDryStoneWall(
      group,
      tracker,
      wallPts,
      0.14 * S,
      0.092 * S,
      yAt,
      S,
      mats.creamLimestone
    );
    // Low dry-stone end pier cap & weathered rubble stones anchoring the outer wing-wall ends
    const endX = side * 1.03 * S;
    const endZ = gateZ + 0.21 * S;
    const endY = yAt(endX, endZ);
    const endPier = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.175 * S, 0.11 * S)),
      mats.dornishAdobe
    );
    endPier.position.set(endX, endY + 0.075 * S, endZ);
    group.add(endPier);

    // Proud Muscular Cast-Bronze Rearing Stallion arching inward so forehooves clash at x = 0!
    buildSculptedRearingStallion(
      group,
      tracker,
      plinthX,
      plinthTopY,
      gateZ,
      side === -1 ? 0 : Math.PI,
      vaesBronzeMat,
      1.0 * S,
      side === 1
    );

    // Nomadic Dothraki horse-tail pennant standard flanking each wing wall
    const stdX = side * 0.66 * S;
    const stdZ = gateZ + 0.18 * S;
    const stdY = yAt(stdX, stdZ);
    const stdPole = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.014 * S, 0.42 * S, 7)),
      mats.darkTimber
    );
    stdPole.position.set(stdX, stdY + 0.19 * S, stdZ);
    group.add(stdPole);

    const stdCross = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.11 * S, 6)),
      mats.brushedBrass
    );
    stdCross.rotation.z = Math.PI / 2;
    stdCross.position.set(stdX, stdY + 0.36 * S, stdZ);
    group.add(stdCross);

    const stdTassel = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.022 * S, 0.11 * S, 8)),
      side === -1 ? mats.crimsonCloth : mats.goldCloth
    );
    stdTassel.rotation.x = Math.PI;
    stdTassel.position.set(stdX, stdY + 0.3 * S, stdZ);
    group.add(stdTassel);
  }

  // --- 5. Detailed Felt-Banded Dothraki Yurts with Timber Doors & Radiating Roof Ribs ---
  const addYurt = (yx: number, yz: number, sc: number, rotY: number) => {
    const yy = yAt(yx, yz);
    const yurt = new THREE.Group();
    yurt.position.set(yx, yy, yz);
    yurt.rotation.y = rotY;
    yurt.scale.setScalar(sc * S);
    group.add(yurt);
    yurt.add(createContactShadow(0.3, 0.48, tracker));

    // Grounded woven felt base skirt embedded slightly to prevent slope gaps
    const baseSkirt = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.232, 0.242, 0.045, 20)),
      mats.dornishAdobe
    );
    baseSkirt.position.y = 0.008;
    yurt.add(baseSkirt);

    const wall = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.232, 0.145, 20)),
      mats.yurtFelt
    );
    wall.position.y = 0.072;
    yurt.add(wall);

    // Signature crimson upper woven felt belt + golden geometric band (Concept Sheet 02 #1!)
    const crimsonBand = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.223, 0.015, 6, 20)),
      mats.crimsonCloth
    );
    crimsonBand.rotation.x = Math.PI / 2;
    crimsonBand.position.y = 0.132;
    yurt.add(crimsonBand);

    const goldBand = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.226, 0.008, 5, 20)),
      mats.goldCloth
    );
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 0.098;
    yurt.add(goldBand);

    // Conical-domed felt roof
    const dome = shadowMesh(
      tracker.trackGeo(new THREE.SphereGeometry(0.228, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.49)),
      mats.yurtFelt
    );
    dome.scale.y = 0.58;
    dome.position.y = 0.138;
    yurt.add(dome);

    // 6 delicate radiating crimson roof ribs converging toward the smoke-hole ring
    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * Math.PI * 2 + 0.25;
      const rib = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.011, 0.01, 0.175)),
        mats.crimsonCloth,
        false,
        true
      );
      rib.position.set(Math.cos(a) * 0.12, 0.205, Math.sin(a) * 0.12);
      rib.rotation.y = -a + Math.PI / 2;
      rib.rotation.x = 0.56;
      yurt.add(rib);
    }

    // Carved timber smoke-hole crown ring & cross-lattice
    const crownRing = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.056, 0.014, 6, 16)),
      mats.darkTimber
    );
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 0.265;
    yurt.add(crownRing);

    const smokeHole = new THREE.Mesh(
      tracker.trackGeo(new THREE.CircleGeometry(0.046, 10)),
      mats.sheepFaceDark
    );
    smokeHole.rotation.x = -Math.PI / 2;
    smokeHole.position.y = 0.264;
    yurt.add(smokeHole);

    // Recessed framed timber doorway + carved lintel + oak door leaves
    const doorFrame = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.092, 0.125, 0.032)),
      mats.oakTimber
    );
    doorFrame.position.set(0, 0.062, 0.218);
    yurt.add(doorFrame);

    const doorPanel = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.066, 0.106, 0.036)),
      mats.darkTimber
    );
    doorPanel.position.set(0, 0.054, 0.22);
    yurt.add(doorPanel);

    const lintel = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.112, 0.018, 0.04)),
      mats.darkTimber
    );
    lintel.position.set(0, 0.126, 0.222);
    yurt.add(lintel);
  };

  // Organic asymmetrical camp layout (2 hero foreground yurts framing the gate + 1 smaller NW yurt!)
  addYurt(-1.02 * S, 0.24 * S, 1.06, 0.82);
  addYurt(0.98 * S, 0.2 * S, 1.02, -0.78);
  addYurt(-0.96 * S, -0.58 * S, 0.84, 0.52);

  // --- 6. Glowing Nomadic Hearth Campfire, Cast-Iron Cauldron & Camp Bench ---
  const fireX = 0.62 * S;
  const fireZ = 0.44 * S;
  const fireY = yAt(fireX, fireZ);
  const fireGroup = new THREE.Group();
  fireGroup.position.set(fireX, fireY, fireZ);
  group.add(fireGroup);
  fireGroup.add(createContactShadow(0.16 * S, 0.46, tracker));

  // Hand-placed circular stone hearth ring
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2;
    const st = shadowMesh(
      tracker.trackGeo(new THREE.DodecahedronGeometry(0.025 * S, 0)),
      mats.northernGranite,
      false,
      true
    );
    st.scale.set(1.15, 0.68, 0.95);
    st.position.set(Math.cos(a) * 0.088 * S, 0.015 * S, Math.sin(a) * 0.088 * S);
    fireGroup.add(st);
  }

  for (const ang of [0.35, -0.55, 1.45]) {
    const fLog = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.014 * S, 0.135 * S, 6)),
      mats.darkTimber
    );
    fLog.rotation.z = Math.PI / 2;
    fLog.rotation.y = ang;
    fLog.position.y = 0.024 * S;
    fireGroup.add(fLog);
  }

  // Timber tripod & cast-iron cooking cauldron suspended over the hearth embers
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    const leg = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.006 * S, 0.008 * S, 0.19 * S, 5)),
      mats.darkTimber
    );
    leg.position.set(Math.cos(a) * 0.05 * S, 0.09 * S, Math.sin(a) * 0.05 * S);
    leg.rotation.z = Math.cos(a) * 0.42;
    leg.rotation.x = -Math.sin(a) * 0.42;
    fireGroup.add(leg);
  }
  const cauldron = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.035 * S, 8, 6)),
    mats.weatheredIron
  );
  cauldron.scale.y = 0.82;
  cauldron.position.y = 0.092 * S;
  fireGroup.add(cauldron);

  const fireCoal = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.052 * S, 9, 6)),
    mats.emberFire
  );
  fireCoal.scale.y = 0.5;
  fireCoal.position.y = 0.024 * S;
  fireGroup.add(fireCoal);

  const flameMat = tracker.trackMat(mats.emberFire.clone());
  const hearthFlame = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.04 * S, 0.115 * S, 8)),
    flameMat
  );
  hearthFlame.position.y = 0.072 * S;
  markAnimated(hearthFlame);
  fireGroup.add(hearthFlame);

  // Rustic nomadic timber camp bench & saddle crates beside the campfire (Concept Sheet 02 #1!)
  const benchX = 0.88 * S;
  const benchZ = 0.58 * S;
  const benchY = yAt(benchX, benchZ);
  const campBench = new THREE.Group();
  campBench.position.set(benchX, benchY, benchZ);
  campBench.rotation.y = -0.65;
  group.add(campBench);
  const benchTop = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.018 * S, 0.055 * S)),
    mats.oakTimber
  );
  benchTop.position.y = 0.046 * S;
  campBench.add(benchTop);
  for (const bx of [-0.048, 0.048]) {
    const leg = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.016 * S, 0.05 * S, 0.048 * S)),
      mats.darkTimber
    );
    leg.position.set(bx * S, 0.022 * S, 0);
    campBench.add(leg);
  }
  addCratesAndBarrels(group, tracker, -0.78 * S, yAt(-0.78 * S, 0.44 * S), 0.44 * S, 0.5, S);

  // --- 7. Anatomically Sculpted Grazing Dothraki Khalasar Horse Herd ---
  const makeHorseCoat = (hex: number) =>
    tracker.trackMat(
      applyPainterlyStyle(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.82,
          envMapIntensity: 0.26,
          vertexColors: true,
        }),
        'wood'
      )
    );
  const bayCoatMat = makeHorseCoat(0x7c4a2b);
  const chestnutCoatMat = makeHorseCoat(0xa85d34);
  const palominoMat = makeHorseCoat(0xd4b072);
  const dappleGreyMat = makeHorseCoat(0xc2c2be);
  const creamManeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeee2c6, roughness: 0.86 })
  );

  // Foreground grazing pair matching Concept Sheet 02 #1 + steppe herd behind wing walls
  const herdConfigs: ReadonlyArray<{
    x: number;
    z: number;
    rot: number;
    mat: THREE.Material;
    maneMat?: THREE.Material;
    pose: 'alert' | 'grazing';
    sc: number;
  }> = [
    { x: -0.54, z: 0.5, rot: -0.45, mat: bayCoatMat, pose: 'grazing', sc: 0.98 },
    { x: -0.32, z: 0.72, rot: -2.45, mat: chestnutCoatMat, pose: 'grazing', sc: 0.96 },
    { x: 0.78, z: -0.58, rot: -2.2, mat: palominoMat, maneMat: creamManeMat, pose: 'grazing', sc: 0.94 },
    { x: -0.68, z: -0.56, rot: 0.58, mat: dappleGreyMat, pose: 'alert', sc: 0.92 },
  ];
  for (const h of herdConfigs) {
    addHorseMiniature(group, tracker, h.x * S, yAt(h.x * S, h.z * S), h.z * S, h.rot, h.mat, {
      pose: h.pose,
      maneMat: h.maneMat,
      scale: h.sc * S,
    });
  }

  // --- 8. 5 Crisp Prominent Fluffy White Grazing Sheep in Open Sunlit Grass (>= 4 required!) ---
  for (const [sx, sz, rot, sc] of [
    [-0.84, 0.74, 0.52, 1.2],
    [-0.6, 0.9, -0.45, 1.18],
    [0.54, 0.68, 1.25, 1.22],
    [0.64, 0.92, -1.42, 1.18],
    [0.46, 0.08, -0.78, 1.18],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, sc * S);
  }

  // Golden steppe grass tussocks, wildflowers & weathered granite outcrops
  for (const [wx, wz] of [
    [-0.62, -0.1],
    [0.34, 0.28],
    [-0.96, 0.62],
    [0.92, -0.24],
    [0.16, 0.88],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }
  for (const [tx, tz, sc] of [
    [-0.82, -0.84, 0.92],
    [0.86, -0.82, 0.9],
    [-1.18, -0.14, 0.86],
    [1.18, -0.14, 0.86],
    [-0.74, 0.14, 0.78],
    [0.72, 0.02, 0.78],
    [-0.44, 1.06, 0.74],
    [0.72, 1.02, 0.74],
  ] as const) {
    const ty = yAt(tx * S, tz * S);
    const tuft = addOrganicShrub(group, tracker, tx * S, ty, tz * S, sc * S, mats.steppeGrass);
    tuft.scale.set(sc * S * 1.18, sc * S * 0.56, sc * S * 1.18);
  }

  addBoulderCluster(group, tracker, -0.82 * S, yAt(-0.82 * S, -0.28 * S), -0.28 * S, mats.dornishAdobe, [
    0.095 * S,
    0.062 * S,
  ]);
  addBoulderCluster(group, tracker, 1.08 * S, yAt(1.08 * S, -0.34 * S), -0.34 * S, mats.dornishAdobe, [
    0.092 * S,
    0.06 * S,
  ]);

  return {
    group,
    animate(elapsedSec: number) {
      const flicker = 0.88 + 0.16 * Math.sin(elapsedSec * 9.5) + 0.08 * Math.cos(elapsedSec * 15.2);
      hearthFlame.scale.set(1, flicker, 1);
      flameMat.emissiveIntensity = 1.25 + 0.35 * Math.sin(elapsedSec * 8.4);
    },
  };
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

  const center = { x: 0, z: -0.14 * S };
  const baseY = yAt(center.x, center.z);
  const maxTerraceGround = Math.max(
    baseY,
    yAt(center.x - 1.0 * S, center.z),
    yAt(center.x + 1.0 * S, center.z),
    yAt(center.x, center.z - 1.0 * S),
    yAt(center.x, center.z + 1.0 * S),
    yAt(center.x - 0.72 * S, center.z - 0.72 * S),
    yAt(center.x + 0.72 * S, center.z - 0.72 * S)
  );
  const gardenY = maxTerraceGround + 0.028 * S;

  // --- 1. Manicured Cream-Limestone Garden Terrace, Stone Paths & Inlaid Emerald Lawns (Concept Sheet 02 #2!) ---
  const rimBottomY = 0.018 * S;
  const rimH = Math.max(0.068 * S, gardenY - 0.008 * S - rimBottomY);
  const terraceRim = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(1.06 * S, 1.14 * S, rimH, 28)),
    mats.creamLimestone,
    false,
    true
  );
  terraceRim.position.set(center.x, rimBottomY + rimH * 0.5, center.z);
  group.add(terraceRim);

  // Crisp pale-limestone labyrinth walkway floor contrasting sharply against the lush rose hedges!
  const stoneFloor = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(1.02 * S, 1.04 * S, 0.016 * S, 28)),
    mats.creamLimestone,
    false,
    true
  );
  stoneFloor.position.set(center.x, gardenY - 0.004 * S, center.z);
  group.add(stoneFloor);

  // Sunlit olive-sage turf rings harmonized with Concept Sheet 08 unified continent meadow!
  const gardenMeadowMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x9cb062,
        map: mats.meadowEmerald.map,
        bumpMap: mats.meadowEmerald.bumpMap,
        bumpScale: 0.012,
        roughness: 0.86,
        envMapIntensity: 0.26,
      }),
      'terrain'
    )
  );
  for (const [innerR, outerR] of [
    [0.37, 0.51],
    [0.6, 0.76],
    [0.85, 1.0],
  ] as const) {
    const turfRing = shadowMesh(
      tracker.trackGeo(new THREE.RingGeometry(innerR * S, outerR * S, 28)),
      gardenMeadowMat,
      false,
      true
    );
    turfRing.rotation.x = -Math.PI / 2;
    turfRing.position.set(center.x, gardenY + 0.005 * S, center.z);
    group.add(turfRing);
  }

  // 4 cardinal pale-limestone garden entry walkways radiating cleanly out into the sunlit outer lawn
  for (const ang of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
    const walk = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.14 * S, 0.014 * S, 0.98 * S)),
      mats.carraraMarble,
      false,
      true
    );
    walk.rotation.y = ang;
    walk.position.set(
      center.x + Math.sin(ang) * 0.56 * S,
      gardenY + 0.003 * S,
      center.z + Math.cos(ang) * 0.56 * S
    );
    group.add(walk);
  }

  // --- 2. Grand White-Marble Colonnaded Gazebo Dome at Labyrinth Heart ---
  const pavilion = new THREE.Group();
  pavilion.position.set(center.x, gardenY + 0.005 * S, center.z);
  group.add(pavilion);
  pavilion.add(createContactShadow(0.37 * S, 0.48, tracker));

  // Two-tiered octagonal carved Carrara marble stylobate
  const step1 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.3 * S, 0.34 * S, 0.048 * S, 8)),
    mats.carraraMarble
  );
  step1.position.y = 0.024 * S;
  pavilion.add(step1);

  const step2 = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.255 * S, 0.282 * S, 0.042 * S, 8)),
    mats.carraraMarble
  );
  step2.position.y = 0.066 * S;
  pavilion.add(step2);

  // Subtle warm rose-lantern glow core beneath the marble pavilion cupola
  const innerGlow = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.046 * S, 0.056 * S, 0.16 * S, 8)),
    mats.warmLantern
  );
  innerGlow.position.y = 0.17 * S;
  pavilion.add(innerGlow);

  // 8 classical marble columns with sculpted bases & capitals + low marble balustrades on diagonal bays
  const colGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.018 * S, 0.023 * S, 0.255 * S, 10));
  const capGeo = tracker.trackGeo(new THREE.BoxGeometry(0.048 * S, 0.024 * S, 0.048 * S));
  const baseGeo = tracker.trackGeo(new THREE.BoxGeometry(0.052 * S, 0.022 * S, 0.052 * S));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * 0.215 * S;
    const cz = Math.sin(a) * 0.215 * S;

    const col = shadowMesh(colGeo, mats.carraraMarble);
    col.position.set(cx, 0.215 * S, cz);
    pavilion.add(col);

    const cBase = shadowMesh(baseGeo, mats.carraraMarble, false, true);
    cBase.position.set(cx, 0.095 * S, cz);
    cBase.rotation.y = -a;
    pavilion.add(cBase);

    const cCap = shadowMesh(capGeo, mats.carraraMarble, false, true);
    cCap.position.set(cx, 0.342 * S, cz);
    cCap.rotation.y = -a;
    pavilion.add(cCap);

    // Delicate low carved marble balustrade between diagonal column pairs (leaving N/S/E/W entries open!)
    if (i % 2 === 0) {
      const aNext = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const midA = (a + aNext) * 0.5;
      const rail = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.145 * S, 0.048 * S, 0.022 * S)),
        mats.carraraMarble,
        false,
        true
      );
      rail.position.set(Math.cos(midA) * 0.212 * S, 0.114 * S, Math.sin(midA) * 0.212 * S);
      rail.rotation.y = -midA + Math.PI / 2;
      pavilion.add(rail);
    }
  }

  // Molded classical octagonal cornice + gilded Tyrell frieze trim
  const cornice = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.275 * S, 0.246 * S, 0.046 * S, 8)),
    mats.carraraMarble
  );
  cornice.position.y = 0.365 * S;
  pavilion.add(cornice);

  const goldTrim = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.252 * S, 0.014 * S, 6, 20)),
    mats.goldLeaf
  );
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.position.y = 0.388 * S;
  pavilion.add(goldTrim);

  // Ribbed classical white-marble gazebo cupola dome
  const dome = shadowMesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.23 * S, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    mats.carraraMarble
  );
  dome.position.y = 0.384 * S;
  pavilion.add(dome);

  for (let r = 0; r < 8; r++) {
    const a = (r / 8) * Math.PI * 2;
    const rib = shadowMesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.232 * S, 0.008 * S, 5, 10, Math.PI * 0.5)),
      mats.creamLimestone,
      false,
      true
    );
    rib.position.y = 0.384 * S;
    rib.rotation.y = a;
    pavilion.add(rib);
  }

  // Gilded Highgarden Golden Rose finial atop the dome
  const roseStem = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.012 * S, 0.018 * S, 0.068 * S, 7)),
    mats.goldLeaf
  );
  roseStem.position.y = 0.625 * S;
  pavilion.add(roseStem);

  const roseBloom = shadowMesh(
    tracker.trackGeo(new THREE.DodecahedronGeometry(0.052 * S, 1)),
    mats.goldLeaf
  );
  roseBloom.scale.y = 0.72;
  roseBloom.position.y = 0.672 * S;
  pavilion.add(roseBloom);

  // --- 3. Sculpted Two-Tone Indexed Rose-Hedge Maze Rings + Blooming Golden-Rose Dots ---
  const ringConfigs = [
    { r: 0.44 * S, h: 0.132 * S, halfThick: 0.044 * S, arcs: 4, rotOffset: 0.18, gapRad: 0.36, segs: 8 },
    { r: 0.68 * S, h: 0.122 * S, halfThick: 0.044 * S, arcs: 6, rotOffset: 0.52, gapRad: 0.25, segs: 7 },
    { r: 0.93 * S, h: 0.118 * S, halfThick: 0.046 * S, arcs: 4, rotOffset: 0.22, gapRad: 0.42, segs: 10 },
  ];

  const roseBudGeo = tracker.trackGeo(new THREE.SphereGeometry(0.02 * S, 6, 5));

  for (let rIdx = 0; rIdx < ringConfigs.length; rIdx++) {
    const rc = ringConfigs[rIdx];
    const sector = (Math.PI * 2) / rc.arcs;
    const arcLen = sector - rc.gapRad;
    for (let i = 0; i < rc.arcs; i++) {
      const startAngle = rc.rotOffset + i * sector;
      const endAngle = startAngle + arcLen;

      const arcGeo = tracker.trackGeo(
        buildIndexedCurvedHedgeArc(
          rc.r,
          rc.halfThick,
          rc.h,
          startAngle,
          endAngle,
          rc.segs,
          rIdx * 11 + i * 3.7
        )
      );
      const hedgeArc = shadowMesh(arcGeo, mats.hedgeBoxwood);
      hedgeArc.position.set(center.x, gardenY + 0.004 * S, center.z);
      group.add(hedgeArc);

      // Generous blooming golden-rose & crimson-rose blossoms dotted across the sunlit hedge crown!
      const budCount = rc.r > 0.8 * S ? 6 : rc.r > 0.55 * S ? 4 : 4;
      for (let b = 0; b < budCount; b++) {
        const frac = (b + 0.5) / budCount;
        const a = startAngle + frac * arcLen;
        const radialJitter = ((b % 2) * 2 - 1) * rc.halfThick * 0.32;
        const bud = new THREE.Mesh(
          roseBudGeo,
          (i + b) % 3 === 0 ? mats.crimsonCloth : mats.blossomGold
        );
        bud.position.set(
          center.x + Math.cos(a) * (rc.r + radialJitter),
          gardenY + rc.h + 0.008 * S,
          center.z + Math.sin(a) * (rc.r + radialJitter)
        );
        group.add(bud);
      }
    }
  }

  // Low outer hex-framing sculpted rose-hedge parterre borders (leaving the North walkway (0, -1.16) 100% open!)
  const outerBorders: ReadonlyArray<{ x: number; z: number; len: number; rot: number }> = [
    { x: -0.42, z: -1.32, len: 0.36, rot: 0.22 },
    { x: 0.42, z: -1.32, len: 0.36, rot: -0.22 },
    { x: -1.1, z: -0.82, len: 0.46, rot: 0.98 },
    { x: 1.1, z: -0.82, len: 0.46, rot: -0.98 },
  ];
  outerBorders.forEach((ob, idx) => {
    const hGeo = tracker.trackGeo(
      buildIndexedStraightHedge(ob.len * S, 0.088 * S, 0.095 * S, idx * 5.3 + 2.1)
    );
    const border = shadowMesh(hGeo, mats.hedgeBoxwood);
    border.position.set(ob.x * S, yAt(ob.x * S, ob.z * S), ob.z * S);
    border.rotation.y = ob.rot;
    group.add(border);
    for (let b = -2; b <= 2; b++) {
      const off = (b / 2.5) * ob.len * 0.44 * S;
      const bx = ob.x * S + Math.cos(ob.rot) * off;
      const bz = ob.z * S - Math.sin(ob.rot) * off;
      const bud = new THREE.Mesh(roseBudGeo, b % 2 === 0 ? mats.blossomGold : mats.crimsonCloth);
      bud.position.set(bx, yAt(bx, bz) + 0.096 * S, bz);
      group.add(bud);
    }
  });

  // --- 4. 4 Grand Flowering Golden-Rose Trellised Archways Spanning the Diagonal Garden Gates ---
  for (let ca = 0; ca < 4; ca++) {
    const ang = (ca * Math.PI) / 2 + Math.PI / 4;
    const ax = center.x + Math.cos(ang) * 0.96 * S;
    const az = center.z + Math.sin(ang) * 0.96 * S;
    const archGroup = new THREE.Group();
    archGroup.position.set(ax, gardenY + 0.004 * S, az);
    archGroup.rotation.y = -ang + Math.PI / 2;
    group.add(archGroup);

    // Carved limestone base piers supporting each rose-trellised arch
    for (const side of [-1, 1] as const) {
      const pier = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.056 * S, 0.082 * S, 0.056 * S)),
        mats.creamLimestone
      );
      pier.position.set(side * 0.125 * S, 0.036 * S, 0);
      archGroup.add(pier);
    }

    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.125 * S, 0.05 * S, 0),
      new THREE.Vector3(-0.125 * S, 0.19 * S, 0),
      new THREE.Vector3(0, 0.285 * S, 0),
      new THREE.Vector3(0.125 * S, 0.19 * S, 0),
      new THREE.Vector3(0.125 * S, 0.05 * S, 0),
    ]);
    const trellisGeo = tracker.trackGeo(
      applyPainterlyVertexGradient(new THREE.TubeGeometry(archCurve, 14, 0.028 * S, 7, false), {
        topHex: 0xfff8cc,
        midHex: 0xddf0b8,
        botHex: 0x3b5c4a,
        seed: ca * 7.1,
      })
    );
    const trellis = shadowMesh(trellisGeo, mats.hedgeBoxwood);
    archGroup.add(trellis);

    // Lush blooming golden & crimson roses cascading over the trellis arch
    for (const [bx, by, bz, isCrimson] of [
      [-0.12, 0.14, 0.022, false],
      [-0.09, 0.23, 0.02, true],
      [0.0, 0.3, 0.018, false],
      [0.09, 0.23, 0.02, false],
      [0.12, 0.14, 0.022, true],
      [-0.045, 0.275, -0.02, false],
      [0.045, 0.275, -0.02, false],
    ] as const) {
      const rose = new THREE.Mesh(roseBudGeo, isCrimson ? mats.crimsonCloth : mats.blossomGold);
      rose.position.set(bx * S, by * S, bz * S);
      archGroup.add(rose);
    }
  }

  // --- 5. Carved White-Marble Garden Benches Flanking Outer Terrace Landings (Keeping W/E/N/S Road Gates Open!) ---
  const benchConfigs: ReadonlyArray<{ x: number; z: number; rot: number }> = [
    { x: -1.04, z: -0.44, rot: 1.22 },
    { x: 1.04, z: -0.44, rot: -1.22 },
    { x: -0.34, z: -1.14, rot: 0.22 },
    { x: 0.34, z: -1.14, rot: -0.22 },
  ];
  for (const bc of benchConfigs) {
    const bx = bc.x * S;
    const bz = bc.z * S;
    const by = yAt(bx, bz);
    const bench = new THREE.Group();
    bench.position.set(bx, by, bz);
    bench.rotation.y = bc.rot;
    group.add(bench);

    const seat = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.165 * S, 0.02 * S, 0.058 * S)),
      mats.carraraMarble
    );
    seat.position.y = 0.046 * S;
    bench.add(seat);

    const back = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.162 * S, 0.042 * S, 0.016 * S)),
      mats.carraraMarble
    );
    back.position.set(0, 0.072 * S, -0.024 * S);
    bench.add(back);

    for (const lx of [-0.058, 0.058]) {
      const leg = shadowMesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.024 * S, 0.048 * S, 0.048 * S)),
        mats.creamLimestone
      );
      leg.position.set(lx * S, 0.02 * S, 0);
      bench.add(leg);
    }
  }

  // --- 6. Sunlit Golden-Yellow Ornamental Corner Trees & Entry Cypresses (Concept Sheet 02 #2!) ---
  for (const [tx, tz, sc, useWarmGold] of [
    [-1.18, -0.52, 0.98, false],
    [1.18, -0.52, 0.98, true],
    [-1.16, 0.36, 0.94, true],
    [1.16, 0.36, 0.94, false],
    [-0.68, -1.12, 0.92, false],
    [0.68, -1.12, 0.92, true],
  ] as const) {
    addBroadleafTree(
      group,
      tracker,
      tx * S,
      yAt(tx * S, tz * S),
      tz * S,
      sc * S,
      useWarmGold ? mats.autumnGold : mats.blossomGold
    );
  }

  // Twin slender manicured ornamental cypress accents framing the sunlit southern entrance walk
  for (const cx of [-0.3, 0.3]) {
    addCypressTree(group, tracker, cx * S, yAt(cx * S, 0.92 * S), 0.92 * S, 0.64 * S);
  }

  // Sunlit wildflower tufts tucked around outer lawns & tree bases
  for (const [wx, wz] of [
    [-0.96, 0.56],
    [0.96, 0.56],
    [-1.26, -0.26],
    [1.26, -0.26],
    [-0.18, 1.06],
    [0.2, 1.04],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }

  // --- 7. 6 Crisp Prominent Fluffy White Pastoral Sheep on Sunlit Outer Lawn Clearings ---
  for (const [sx, sz, rot, sc] of [
    [-0.86, 0.78, 0.55, 1.2],
    [-0.58, 1.02, -0.38, 1.22],
    [0.58, 1.0, 2.25, 1.22],
    [0.86, 0.76, -1.05, 1.2],
    [-1.28, -0.04, 0.95, 1.16],
    [1.28, -0.04, -2.1, 1.16],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, sc * S);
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

  // --- 1. Dramatic Layered Vertical Slate-Limestone Cliff Crags Framing the Waterfall Gorge ---
  const cliffMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.darkSlate.map,
        bumpMap: mats.darkSlate.bumpMap,
        bumpScale: 0.026,
        roughness: 0.84,
        metalness: 0.04,
        envMapIntensity: 0.28,
        vertexColors: true,
        flatShading: false,
      }),
      'stone'
    )
  );

  // Interlocking stepped vertical slate-limestone escarpment forming a sculpted waterfall V-gorge
  const notchBaseY = yAt(0.0, -1.04 * S);
  const notchH = 0.7 * S;
  const notchLipY = notchBaseY + notchH * 0.94 - 0.02 * S;
  const cliffButtresses = [
    { x: -0.35, z: -0.88, rx: 0.31, rz: 0.28, h: 0.98, top: 0.52, seed: 1.4, mossyTop: true },
    { x: 0.35, z: -0.88, rx: 0.32, rz: 0.28, h: 0.94, top: 0.54, seed: 2.8, mossyTop: true },
    { x: 0.0, z: -1.04, rx: 0.34, rz: 0.25, h: 0.7, top: 0.64, seed: 4.1, mossyTop: false },
    { x: -0.72, z: -0.72, rx: 0.28, rz: 0.25, h: 0.68, top: 0.48, seed: 5.5, mossyTop: true },
    { x: 0.72, z: -0.74, rx: 0.28, rz: 0.25, h: 0.66, top: 0.48, seed: 6.9, mossyTop: true },
    { x: -0.54, z: -0.56, rx: 0.2, rz: 0.18, h: 0.44, top: 0.58, seed: 8.2, mossyTop: false },
    { x: 0.56, z: -0.58, rx: 0.2, rz: 0.18, h: 0.42, top: 0.58, seed: 9.6, mossyTop: false },
  ];

  const valeMossMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0x92a85e,
        map: mats.meadowEmerald.map,
        bumpMap: mats.meadowEmerald.bumpMap,
        bumpScale: 0.014,
        roughness: 0.86,
        envMapIntensity: 0.26,
        vertexColors: true,
      }),
      'foliage'
    )
  );

  for (const cb of cliffButtresses) {
    const cy = yAt(cb.x * S, cb.z * S);
    const cragGeo = tracker.trackGeo(
      buildSculptedCliffCragGeo(cb.rx * S, cb.rz * S, cb.h * S, cb.top, 11, 5, cb.seed, {
        footHex: 0x7a8a62,
        shadowHex: 0x455264,
        faceHex: 0x86919c,
        crestHex: 0xc2c4ba,
      })
    );
    const cliff = shadowMesh(cragGeo, cliffMat);
    cliff.position.set(cb.x * S, cy + cb.h * 0.45 * S - 0.03 * S, cb.z * S);
    group.add(cliff);

    // Organic olive-moss alpine grass cushions hugging upper cliff ledges naturally (no neon green!)
    if (cb.mossyTop) {
      const mossCap = createSmoothMound(
        cb.rx * cb.top * 0.82 * S,
        cb.rx * cb.top * 1.02 * S,
        0.048 * S,
        12,
        1,
        0.014 * S,
        `vale_moss_${cb.seed}`,
        valeMossMat,
        tracker
      );
      applyPainterlyVertexGradient(mossCap.geometry, {
        topHex: 0xdde6a8,
        midHex: 0xb6c87e,
        botHex: 0x62784e,
        seed: cb.seed,
      });
      mossCap.position.set(cb.x * S, cy + cb.h * 0.91 * S, cb.z * S);
      group.add(mossCap);
    }
  }

  // --- 2. Tumbling White Waterfall & Frothy Luminous Turquoise Plunge Pool ---
  const poolPos = { x: 0.0 * S, z: -0.26 * S };
  const poolY = yAt(poolPos.x, poolPos.z);
  const maxPoolSlopeY = Math.max(
    poolY,
    yAt(0.0, -0.58 * S),
    yAt(-0.4 * S, -0.42 * S),
    yAt(0.4 * S, -0.42 * S),
    yAt(0.0, 0.04 * S)
  );
  const poolSurfaceY = maxPoolSlopeY + 0.022 * S;

  // Natural organic plunge-pool shape in world XZ (x in [-0.46, +0.46], z in [-0.60, +0.06])
  const poolShape = new THREE.Shape();
  // Remember rotateX(-Math.PI/2) maps shape (sx, sy) -> world (sx, -sy)
  poolShape.moveTo(-0.42 * S, 0.24 * S);
  poolShape.quadraticCurveTo(-0.46 * S, 0.56 * S, 0.0 * S, 0.62 * S);
  poolShape.quadraticCurveTo(0.46 * S, 0.56 * S, 0.44 * S, 0.22 * S);
  poolShape.quadraticCurveTo(0.4 * S, -0.06 * S, 0.02 * S, -0.08 * S);
  poolShape.quadraticCurveTo(-0.36 * S, -0.06 * S, -0.42 * S, 0.24 * S);
  poolShape.closePath();

  // Solid natural slate-stone basin collar embedded into the sloping valley floor so zero air gaps!
  const basinCollarGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(poolShape, { depth: 0.065 * S, bevelEnabled: false, curveSegments: 14 })
  );
  basinCollarGeo.rotateX(-Math.PI / 2);
  const poolBed = shadowMesh(basinCollarGeo, mats.darkSlate, false, true);
  poolBed.scale.set(1.07, 1.0, 1.07);
  poolBed.position.set(0, poolSurfaceY - 0.072 * S, 0);
  group.add(poolBed);

  const plungePoolMat = tracker.trackMat(
    createFlowingWaterMaterial('pool', {
      deep: 0x347c96,
      shallow: 0x76c2ce,
      foam: 0xf7faf8,
      opacity: 0.95,
    })
  );
  const plungePoolGeo = tracker.trackGeo(new THREE.ShapeGeometry(poolShape, 20));
  plungePoolGeo.rotateX(-Math.PI / 2);
  const plungePool = new THREE.Mesh(plungePoolGeo, plungePoolMat);
  plungePool.position.set(0, poolSurfaceY, 0);
  markAnimated(plungePool);
  group.add(plungePool);

  // Seamless alpine outlet stream sloping smoothly from plunge pool lip down under the stone footbridge (0.00-gap weld!)
  const outletStreamMat = tracker.trackMat(
    createFlowingWaterMaterial('river', {
      deep: 0x367e98,
      shallow: 0x78c4d0,
      foam: 0xf7faf8,
      opacity: 0.95,
    })
  );
  const outletRibbonGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.22 * S, 0.66 * S, 4, 12));
  outletRibbonGeo.rotateX(-Math.PI / 2);
  // Rotate UVs so downstream river flow runs along +Z (south out of pool and cleanly beneath the footbridge at z=0.48!)
  const oPos = outletRibbonGeo.attributes.position;
  const oUv = outletRibbonGeo.attributes.uv;
  for (let i = 0; i < oPos.count; i++) {
    const px = oPos.getX(i);
    const pz = oPos.getZ(i);
    const tFlow = pz / (0.66 * S) + 0.5; // 0 = north inside pool (-0.08), 1 = south beyond bridge (+0.58)
    const curveShiftX = -0.02 * S * tFlow;
    const widthScale = 1.08 - 0.16 * tFlow;
    const wx = px * widthScale + curveShiftX;
    const wz = -0.08 * S + tFlow * 0.66 * S;
    const groundWaterY = yAt(wx, wz) + 0.018 * S;
    // Smooth S-curve drop from poolSurfaceY at t=0..0.25 down to groundWaterY by t=0.65 (cleanly under footbridge!)
    const slopeT = Math.max(0, Math.min(1, (tFlow - 0.18) / 0.52));
    const smoothSlope = slopeT * slopeT * (3 - 2 * slopeT);
    const targetY = Math.max(groundWaterY, THREE.MathUtils.lerp(poolSurfaceY - 0.001 * S, groundWaterY, smoothSlope));
    oPos.setXYZ(i, wx, targetY, wz);
    oUv.setXY(i, tFlow * 1.4, px / (0.22 * S) + 0.5);
  }
  oPos.needsUpdate = true;
  oUv.needsUpdate = true;
  outletRibbonGeo.computeVertexNormals();
  const outletStream = new THREE.Mesh(outletRibbonGeo, outletStreamMat);
  markAnimated(outletStream);
  group.add(outletStream);

  // Upper highland creek feeding cleanly over the central cliff V-notch into Alyssa's Tears
  const cascadeMat = tracker.trackMat(
    createFlowingWaterMaterial('waterfall', {
      deep: 0x6ec2dc,
      shallow: 0xdcf4fc,
      foam: 0xffffff,
      opacity: 0.95,
    })
  );
  const upperCreekGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.16 * S, 0.3 * S, 1, 4));
  upperCreekGeo.rotateX(-Math.PI / 2);
  const upperCreek = new THREE.Mesh(upperCreekGeo, cascadeMat);
  upperCreek.position.set(0.0 * S, notchLipY + 0.012 * S, -0.95 * S);
  markAnimated(upperCreek);
  group.add(upperCreek);

  // Gracefully curving tumbling white waterfall curtain arching forward from the cliff lip into the plunge pool
  const buildCurvedCascade = (
    topW: number,
    botW: number,
    xCenter: number,
    topY: number,
    botY: number,
    topZ: number,
    botZ: number
  ): THREE.BufferGeometry => {
    const segs = 10;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs; // 0 = bottom, 1 = top (matches shader vUv.y splash at 0!)
      const fallCurve = Math.sin((1 - t) * Math.PI * 0.5);
      const wy = THREE.MathUtils.lerp(botY, topY, t);
      const wz = THREE.MathUtils.lerp(topZ, botZ, fallCurve);
      const halfW = THREE.MathUtils.lerp(botW, topW, Math.pow(t, 0.7)) * 0.5;
      positions.push(xCenter - halfW, wy, wz, xCenter + halfW, wy, wz);
      uvs.push(0, t, 1, t);
    }
    for (let i = 0; i < segs; i++) {
      const r0 = i * 2;
      const r1 = (i + 1) * 2;
      indices.push(r0, r0 + 1, r1);
      indices.push(r0 + 1, r1 + 1, r1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };

  const mainFall = new THREE.Mesh(
    tracker.trackGeo(
      buildCurvedCascade(
        0.16 * S,
        0.27 * S,
        0.0 * S,
        notchLipY + 0.012 * S,
        poolSurfaceY - 0.01 * S,
        -0.81 * S,
        -0.46 * S
      )
    ),
    cascadeMat
  );
  markAnimated(mainFall);
  group.add(mainFall);

  // Delicate secondary silver veil cascade trickling down the right rock ledge
  const sideFall = new THREE.Mesh(
    tracker.trackGeo(
      buildCurvedCascade(
        0.055 * S,
        0.095 * S,
        0.16 * S,
        notchLipY - 0.12 * S,
        poolSurfaceY - 0.01 * S,
        -0.76 * S,
        -0.45 * S
      )
    ),
    cascadeMat
  );
  markAnimated(sideFall);
  group.add(sideFall);

  // Soft low-profile frothy splash-mist puffs seated CLEANLY at poolSurfaceY!
  const mistPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const r = (0.055 + (i % 3) * 0.014) * S;
    const puff = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(r, 9, 7)),
      mats.waterFoam
    );
    puff.position.set(
      (i - 2.5) * 0.062 * S,
      poolSurfaceY + 0.014 * S,
      -0.45 * S + (i % 2) * 0.048 * S
    );
    puff.scale.set(1.25, 0.46, 1.1);
    markAnimated(puff);
    group.add(puff);
    mistPuffs.push(puff);
  }

  // Crisp shoreline foam hugging the left & right pool rims (keeping the southern outlet channel [-0.14..+0.14] clear!)
  addShorelineReedsAndFoam(
    group,
    tracker,
    [
      [-0.38 * S, -0.22 * S],
      [-0.3 * S, -0.02 * S],
      [-0.16 * S, 0.04 * S],
    ],
    poolSurfaceY,
    S,
    { foam: true, reeds: false, foamWidth: 0.044 * S }
  );
  addShorelineReedsAndFoam(
    group,
    tracker,
    [
      [0.16 * S, 0.04 * S],
      [0.32 * S, -0.02 * S],
      [0.4 * S, -0.24 * S],
    ],
    poolSurfaceY,
    S,
    { foam: true, reeds: false, foamWidth: 0.044 * S }
  );
  addShorelineReedsAndFoam(
    group,
    tracker,
    [
      [-0.46 * S, -0.18 * S],
      [-0.34 * S, 0.06 * S],
      [0.34 * S, 0.06 * S],
      [0.48 * S, -0.18 * S],
    ],
    poolSurfaceY,
    S,
    { foam: false, reeds: true }
  );

  // Mossy slate boulders framing the dry bank collar of the plunge pool & outlet throat (outside water interior!)
  for (const [bx, bz] of [
    [-0.5, -0.26],
    [0.5, -0.28],
    [-0.44, 0.06],
    [0.46, 0.04],
    [-0.22, 0.16],
    [0.2, 0.16],
  ] as const) {
    addBoulderCluster(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, mats.darkSlate, [
      0.08 * S,
      0.05 * S,
    ]);
  }

  // --- 3. Mossy Dry-Stone Sheepfold Corral Packed with White Sheep (SW Foreground — Concept Sheet 02 #3!) ---
  const corralCenter = { x: -0.66 * S, z: 0.44 * S };
  const corralRx = 0.39 * S;
  const corralRz = 0.31 * S;
  const stoneCount = 20;
  for (let i = 0; i < stoneCount; i++) {
    // Leave clean opening facing East toward the cobbled garden path
    if (i === 0 || i === 19) continue;
    const a = (i / stoneCount) * Math.PI * 2;
    const wx = corralCenter.x + Math.cos(a) * corralRx;
    const wz = corralCenter.z + Math.sin(a) * corralRz;
    const tangAngle = Math.atan2(Math.cos(a) * corralRz, -Math.sin(a) * corralRx);

    // Indexed displaced weathered stone block (indexed so northernGranite stays compact!)
    const stoneGeo = tracker.trackGeo(
      displaceGeometry(new THREE.DodecahedronGeometry(0.068 * S, 1), 0.012 * S, 16, `vale_c_${i}`, {
        faceted: false,
      })
    );
    const stoneWall = shadowMesh(stoneGeo, mats.northernGranite);
    stoneWall.scale.set(1.48, 0.84, 0.88);
    stoneWall.position.set(wx, yAt(wx, wz) + 0.044 * S, wz);
    stoneWall.rotation.y = -tangAngle;
    group.add(stoneWall);

    // Subtle mossy stone-top accents nestled snugly into select corral stones
    if (i % 3 === 0) {
      const mossPatch = shadowMesh(
        tracker.trackGeo(new THREE.SphereGeometry(0.032 * S, 6, 5)),
        mats.meadowEmerald,
        false,
        true
      );
      mossPatch.scale.set(1.38, 0.36, 0.88);
      mossPatch.position.set(wx, yAt(wx, wz) + 0.08 * S, wz);
      group.add(mossPatch);
    }
  }

  // Grounded oak gate posts & double rail gate at the corral entrance
  const gateX = corralCenter.x + corralRx * 0.96;
  const gateZ = corralCenter.z + 0.02 * S;
  const gateY = yAt(gateX, gateZ);
  const gateGroup = new THREE.Group();
  gateGroup.position.set(gateX, gateY, gateZ);
  gateGroup.rotation.y = Math.PI * 0.48;
  group.add(gateGroup);
  for (const px of [-0.088, 0.088]) {
    const post = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.015 * S, 0.018 * S, 0.13 * S, 6)),
      mats.darkTimber
    );
    post.position.set(px * S, 0.048 * S, 0);
    gateGroup.add(post);
  }
  for (const gy of [0.036, 0.076]) {
    const rail = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.011 * S, 0.011 * S, 0.2 * S, 6)),
      mats.oakTimber
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.y = gy * S;
    gateGroup.add(rail);
  }

  // --- 4. Cozy Vale Stone Shepherd Cottage with Glowing Amber Windows & Chimney Smoke (SE Foreground!) ---
  const cotX = 0.62 * S;
  const cotZ = 0.34 * S;
  const cotY = yAt(cotX, cotZ);
  const vCot = new THREE.Group();
  vCot.position.set(cotX, cotY, cotZ);
  vCot.rotation.y = -0.58;
  group.add(vCot);
  vCot.add(createContactShadow(0.32 * S, 0.48, tracker));

  // Stone foundation plinth embedded cleanly into sloped meadow
  const vcPlinth = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.41 * S, 0.065 * S, 0.3 * S)),
    mats.northernGranite
  );
  vcPlinth.position.y = -0.005 * S;
  vCot.add(vcPlinth);

  const vcWalls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.38 * S, 0.21 * S, 0.27 * S)),
    mats.creamLimestone
  );
  vcWalls.position.y = 0.105 * S;
  vCot.add(vcWalls);

  // Dressed stone corner quoins for authentic hand-built Vale masonry
  const quoinGeo = tracker.trackGeo(new THREE.BoxGeometry(0.042 * S, 0.212 * S, 0.042 * S));
  for (const qx of [-0.18, 0.18]) {
    for (const qz of [-0.125, 0.125]) {
      const q = shadowMesh(quoinGeo, mats.northernGranite, false, true);
      q.position.set(qx * S, 0.105 * S, qz * S);
      vCot.add(q);
    }
  }

  // Steep pitched weathered timber/slate shingled gable roof (Concept Sheet 02 #3!)
  const vcGable = new THREE.Shape();
  vcGable.moveTo(-0.165 * S, 0);
  vcGable.lineTo(0.165 * S, 0);
  vcGable.lineTo(0, 0.175 * S);
  vcGable.closePath();
  const vcRoofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(vcGable, { depth: 0.43 * S, bevelEnabled: false })
  );
  vcRoofGeo.translate(0, 0, -0.215 * S);
  vcRoofGeo.rotateY(Math.PI / 2);
  const vcRoof = shadowMesh(vcRoofGeo, mats.woodShingle);
  vcRoof.position.y = 0.205 * S;
  vCot.add(vcRoof);

  // Timber roof ridge beam & oak cottage doorway
  const ridgeBeam = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.44 * S, 0.022 * S, 0.024 * S)),
    mats.darkTimber
  );
  ridgeBeam.position.set(0, 0.38 * S, 0);
  vCot.add(ridgeBeam);

  const cotDoor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.068 * S, 0.12 * S, 0.024 * S)),
    mats.darkTimber
  );
  cotDoor.position.set(-0.07 * S, 0.064 * S, 0.135 * S);
  vCot.add(cotDoor);

  // Cozy side stone wood-shed / entrance porch
  const porch = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.11 * S, 0.14 * S)),
    mats.northernGranite
  );
  porch.position.set(0.22 * S, 0.055 * S, -0.02 * S);
  vCot.add(porch);
  const porchRoof = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.13 * S, 0.02 * S, 0.16 * S)),
    mats.slateShingle
  );
  porchRoof.position.set(0.225 * S, 0.118 * S, -0.02 * S);
  porchRoof.rotation.z = -0.25;
  vCot.add(porchRoof);

  // 2 Glowing warm-amber arched windows + stone chimney with drifting cream watercolor smoke!
  addArchedWindow(
    vCot,
    tracker,
    0.075 * S,
    0.115 * S,
    0.138 * S,
    0,
    0.062 * S,
    0.072 * S,
    mats.northernGranite,
    mats.warmLantern
  );
  addArchedWindow(
    vCot,
    tracker,
    -0.193 * S,
    0.12 * S,
    0.0,
    -Math.PI / 2,
    0.056 * S,
    0.066 * S,
    mats.northernGranite,
    mats.warmLantern
  );
  addChimneyWithSmoke(vCot, tracker, -0.11 * S, 0.23 * S, -0.05 * S, 0.19 * S, S);
  addCratesAndBarrels(group, tracker, 0.88 * S, yAt(0.88 * S, 0.44 * S), 0.44 * S, -0.5, S);

  // --- 5. Smooth Outlanders Packed-Earth Garden Path (#B99669, 0 Polka-Dot Stones!) + Arched Stone Footbridge ---
  const pathMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb99669,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.012,
        roughness: 0.92,
        envMapIntensity: 0.22,
        vertexColors: true,
      }),
      'terrain'
    )
  );
  // Cottage doorstep east approach -> arched footbridge across outlet brook -> corral gate!
  const eastPathPts: Array<[number, number]> = [
    [0.86 * S, 0.56 * S],
    [0.46 * S, 0.5 * S],
    [0.14 * S, 0.48 * S],
  ];
  group.add(
    shadowMesh(
      tracker.trackGeo(buildTerrainRoadRibbon(eastPathPts, 0.1 * S, 0.092 * S, yAt, S, 0.011, 14, false)),
      pathMat,
      false,
      true
    )
  );
  const westPathPts: Array<[number, number]> = [
    [-0.18 * S, 0.48 * S],
    [-0.28 * S, 0.46 * S],
  ];
  group.add(
    shadowMesh(
      tracker.trackGeo(buildTerrainRoadRibbon(westPathPts, 0.092 * S, 0.088 * S, yAt, S, 0.011, 6, true)),
      pathMat,
      false,
      true
    )
  );

  // Charming arched limestone stone footbridge carrying the cottage-to-corral lane over the outlet stream!
  const bridgeGroup = new THREE.Group();
  const bridgeX = -0.02 * S;
  const bridgeZ = 0.48 * S;
  const bridgeBaseY = yAt(bridgeX, bridgeZ);
  bridgeGroup.position.set(bridgeX, bridgeBaseY, bridgeZ);
  group.add(bridgeGroup);
  const archSpanCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18 * S, 0.01 * S, 0),
    new THREE.Vector3(-0.09 * S, 0.068 * S, 0),
    new THREE.Vector3(0.0, 0.088 * S, 0),
    new THREE.Vector3(0.09 * S, 0.068 * S, 0),
    new THREE.Vector3(0.18 * S, 0.01 * S, 0),
  ]);
  const bridgeDeck = shadowMesh(
    tracker.trackGeo(new THREE.TubeGeometry(archSpanCurve, 12, 0.022 * S, 6, false)),
    mats.creamLimestone
  );
  bridgeDeck.scale.set(1.0, 0.72, 2.75);
  bridgeGroup.add(bridgeDeck);
  for (const bz of [-0.056, 0.056]) {
    const parapet = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(archSpanCurve, 12, 0.013 * S, 6, false)),
      mats.northernGranite
    );
    parapet.position.set(0, 0.032 * S, bz * S);
    bridgeGroup.add(parapet);
  }
  for (const bx of [-0.175, 0.175]) {
    const abut = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.055 * S, 0.08 * S, 0.13 * S)),
      mats.northernGranite
    );
    abut.position.set(bx * S, 0.01 * S, 0);
    bridgeGroup.add(abut);
  }

  // --- 6. Lush Alpine Pine Groves Flanking Both Cliff Shoulders (Concept Sheet 02 #3!) ---
  for (const [px, pz, sc] of [
    [-1.16, -0.34, 1.02],
    [-1.04, -0.66, 0.96],
    [-1.24, 0.02, 0.94],
    [-0.96, -0.16, 0.88],
    [-1.14, 0.34, 0.84],
    [-1.04, 0.72, 0.8],
    [1.06, -0.52, 0.98],
    [1.2, -0.18, 0.94],
    [0.98, -0.16, 0.86],
    [1.14, 0.18, 0.88],
    [1.0, 0.62, 0.82],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: px < 0 ? mats.pineDark : mats.pineEmerald,
    });
  }

  // Rustic wooden pasture fence beside the eastern garden meadow
  addWoodenRailFence(group, tracker, 0.72 * S, yAt(0.72 * S, 0.72 * S), 0.72 * S, 0.44 * S, -0.45, S);

  // --- 7. 10 Crisp White Sheep (5 Packed Inside Sheepfold Corral + 5 on Sunlit Valley Meadows, Clearing Stream!) ---
  for (const [sx, sz, rot, sc] of [
    // Inside mossy dry-stone sheepfold corral
    [-0.78, 0.34, 0.45, 1.1],
    [-0.54, 0.32, -1.15, 1.08],
    [-0.76, 0.54, 1.95, 1.1],
    [-0.54, 0.56, -0.35, 1.08],
    [-0.66, 0.44, 0.85, 1.06],
    // Open sunlit valley meadows (strictly clear of the central outlet river channel!)
    [0.32, 0.18, 2.15, 1.1],
    [-0.54, 0.92, 0.72, 1.12],
    [-0.32, 0.86, -0.55, 1.12],
    [0.32, 0.84, -1.65, 1.12],
    [0.56, 0.88, 1.25, 1.08],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, sc * S);
  }

  // Wildflowers & mossy olive meadow shrubs
  for (const [wx, wz] of [
    [0.36, 0.66],
    [-0.32, 0.72],
    [0.84, 0.14],
    [-0.92, 0.1],
    [0.24, 0.96],
  ] as const) {
    addWildflowerCluster(group, tracker, wx * S, yAt(wx * S, wz * S), wz * S, S, mats.blossomGold);
  }
  for (const [bx, bz] of [
    [-0.98, 0.08],
    [0.84, -0.02],
    [0.44, 0.7],
  ] as const) {
    addOrganicShrub(group, tracker, bx * S, yAt(bx * S, bz * S), bz * S, 0.92 * S, valeMossMat, mats.blossomGold);
  }

  // --- 8. Circling Arryn Falcon Soaring High Above Alyssa's Tears (Concept Sheet 02 #3!) ---
  const falcon = buildSoaringFalcon(tracker, S);
  const falconOrbitCenter = { x: -0.14 * S, y: y0 + 1.18 * S, z: -0.62 * S };
  const falconOrbitR = 0.42 * S;
  falcon.position.set(
    falconOrbitCenter.x + falconOrbitR,
    falconOrbitCenter.y,
    falconOrbitCenter.z
  );
  group.add(falcon);

  return {
    group,
    animate(elapsedSec: number) {
      for (let i = 0; i < mistPuffs.length; i++) {
        const s = 0.88 + 0.2 * Math.sin(elapsedSec * 3.4 + i * 1.25);
        mistPuffs[i].scale.set(s * 1.25, s * 0.46, s * 1.1);
      }
      // Serene thermal circling flight above the waterfall crags
      const theta = elapsedSec * 0.55;
      falcon.position.set(
        falconOrbitCenter.x + Math.cos(theta) * falconOrbitR,
        falconOrbitCenter.y + Math.sin(elapsedSec * 1.1) * 0.045 * S,
        falconOrbitCenter.z + Math.sin(theta) * falconOrbitR * 0.78
      );
      const dx = -Math.sin(theta) * falconOrbitR;
      const dz = Math.cos(theta) * falconOrbitR * 0.78;
      falcon.rotation.y = Math.atan2(dx, dz);
      falcon.rotation.z = 0.24 + Math.sin(elapsedSec * 1.8) * 0.05;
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

  const waterY = 0.056 * S;
  const bluffTopY = y0 + 0.268 * S;

  // --- 1. Luminous Watercolor Cerulean-Jade Cove Inlet (Strictly r <= 1.62*S, 0 plaque hits!) ---
  const coveMat = tracker.trackMat(
    createFlowingWaterMaterial('cove', {
      deep: 0x367d98,
      shallow: 0x7bc6c8,
      foam: 0xf7f5ec,
      opacity: 0.95,
    })
  );

  // Shape coordinates (sx, sy) map via rotateX(-PI/2) to world (x = sx, z = -sy)
  const coveShape = new THREE.Shape();
  coveShape.moveTo(0.16 * S, -0.96 * S); // world (0.16, +0.96)
  coveShape.quadraticCurveTo(0.84 * S, -1.12 * S, 1.38 * S, -0.68 * S); // SE bay
  coveShape.quadraticCurveTo(1.62 * S, -0.02 * S, 1.38 * S, 0.56 * S); // E bay
  coveShape.quadraticCurveTo(1.06 * S, 0.78 * S, 0.64 * S, 0.56 * S); // NE cliff foot
  coveShape.quadraticCurveTo(0.32 * S, 0.26 * S, 0.24 * S, -0.22 * S); // Inner cliff shoreline
  coveShape.quadraticCurveTo(0.16 * S, -0.58 * S, 0.16 * S, -0.96 * S);
  coveShape.closePath();

  const coveGeo = tracker.trackGeo(new THREE.ShapeGeometry(coveShape, 20));
  coveGeo.rotateX(-Math.PI / 2);
  const coveWater = new THREE.Mesh(coveGeo, coveMat);
  coveWater.position.y = waterY;
  markAnimated(coveWater);
  group.add(coveWater);

  // Warm sunlit pale-sand crescent cove beach nestled between the chalk cliffs & lapping aqua surf (Concept Sheet 02 #4!)
  const sandBeachMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xe8d9b5,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.012,
        roughness: 0.9,
        envMapIntensity: 0.24,
      }),
      'terrain'
    )
  );
  const beachShape = new THREE.Shape();
  beachShape.moveTo(-0.08 * S, -0.82 * S); // world (-0.08, +0.82)
  beachShape.quadraticCurveTo(0.14 * S, -0.88 * S, 0.24 * S, -0.64 * S);
  beachShape.quadraticCurveTo(0.24 * S, -0.24 * S, 0.14 * S, 0.02 * S);
  beachShape.quadraticCurveTo(-0.06 * S, -0.02 * S, -0.14 * S, -0.34 * S);
  beachShape.quadraticCurveTo(-0.18 * S, -0.64 * S, -0.08 * S, -0.82 * S);
  beachShape.closePath();
  const beachGeo = tracker.trackGeo(new THREE.ShapeGeometry(beachShape, 14));
  beachGeo.rotateX(-Math.PI / 2);
  const beachMesh = shadowMesh(beachGeo, sandBeachMat, false, true);
  beachMesh.position.y = waterY + 0.009 * S;
  group.add(beachMesh);

  // Crisp white lapping sea-foam surf rim kissing the sandy cove & chalk sea-cliffs!
  addShorelineReedsAndFoam(
    group,
    tracker,
    [
      [0.24 * S, 0.88 * S],
      [0.32 * S, 0.56 * S],
      [0.3 * S, 0.22 * S],
      [0.36 * S, -0.12 * S],
      [0.58 * S, -0.46 * S],
      [0.92 * S, -0.62 * S],
    ],
    waterY,
    S,
    { foam: true, reeds: false, foamWidth: 0.056 * S }
  );

  // Animated translucent white lapping wave crest curving gently across the shallow bay
  const surfArc = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.46 * S, 0.02 * S, 6, 20, Math.PI * 0.88)),
    mats.waterFoam
  );
  surfArc.rotation.x = Math.PI / 2;
  surfArc.rotation.z = 1.62;
  surfArc.position.set(0.56 * S, waterY + 0.006 * S, 0.06 * S);
  markAnimated(surfArc);
  group.add(surfArc);

  // --- 2. Sculpted Pale Chalk Sea-Cliffs Topped with Rolling Lush Emerald Turf Downs ---
  const chalkCliffMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mats.whiteChalk.map,
        bumpMap: mats.whiteChalk.bumpMap,
        bumpScale: 0.022,
        roughness: 0.86,
        metalness: 0.02,
        envMapIntensity: 0.26,
        vertexColors: true,
        flatShading: false,
      }),
      'stone'
    )
  );

  const chalkSegments = [
    { x: -0.46, z: -0.14, rTop: 0.65, rBot: 0.74, h: 0.24, seed: 1.5 },
    { x: 0.06, z: -0.64, rTop: 0.54, rBot: 0.62, h: 0.24, seed: 3.1 },
    { x: 0.54, z: -0.78, rTop: 0.42, rBot: 0.5, h: 0.24, seed: 4.7 },
    { x: -0.62, z: 0.34, rTop: 0.46, rBot: 0.54, h: 0.22, seed: 6.2 },
    { x: -0.96, z: -0.28, rTop: 0.4, rBot: 0.48, h: 0.22, seed: 7.8 },
  ];

  // Harmonized Concept Sheet 08 sunlit olive-sage downs turf (eliminates neon-lime cap pop!)
  const tarthDownsTurfMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xa2b468,
        map: mats.meadowEmerald.map,
        bumpMap: mats.meadowEmerald.bumpMap,
        bumpScale: 0.014,
        roughness: 0.86,
        envMapIntensity: 0.26,
        vertexColors: true,
      }),
      'terrain'
    )
  );

  for (const seg of chalkSegments) {
    // Deeply embedded chalk cliff wall (-0.09*S into seabed) so cliff faces NEVER hover above cove water!
    const wallH = (seg.h + 0.1) * S;
    const chalkGeo = tracker.trackGeo(
      buildSculptedCliffCragGeo(
        seg.rBot * S,
        seg.rBot * S,
        wallH,
        seg.rTop / seg.rBot,
        14,
        3,
        seg.seed,
        {
          footHex: 0x9aaeb8,
          shadowHex: 0x8a9eb0,
          faceHex: 0xdce2e6,
          crestHex: 0xf4f2ea,
        }
      )
    );
    const chalkWall = shadowMesh(chalkGeo, chalkCliffMat);
    chalkWall.position.set(seg.x * S, y0 + seg.h * S + 0.015 * S - wallH * 0.5, seg.z * S);
    group.add(chalkWall);

    // Sunlit overhanging olive-sage grass downs cap matching the unified continent meadow
    const rawTurf = new THREE.CylinderGeometry(
      seg.rTop * 0.99 * S,
      seg.rTop * 1.05 * S,
      0.044 * S,
      14,
      1
    );
    const turfGeo = tracker.trackGeo(
      displaceGeometry(rawTurf, 0.02 * S, 4.8, `tarth_turf_${seg.seed}`, {
        pinBottom: true,
        faceted: false,
      })
    );
    applyPainterlyVertexGradient(turfGeo, {
      topHex: 0xdce2a8,
      midHex: 0xb6c47e,
      botHex: 0x6f8552,
      seed: seg.seed,
    });
    const turfTop = shadowMesh(turfGeo, tarthDownsTurfMat);
    turfTop.position.set(seg.x * S, bluffTopY - 0.018 * S, seg.z * S);
    group.add(turfTop);
  }

  // Winding Outlanders packed-earth coastal footpath crossing the downs from the cottage toward the cove beach
  const coastalPathMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb99669,
        map: mats.ochreClay.map,
        bumpMap: mats.ochreClay.bumpMap,
        bumpScale: 0.012,
        roughness: 0.92,
        envMapIntensity: 0.22,
        vertexColors: true,
      }),
      'terrain'
    )
  );
  const bluffPathGeo = tracker.trackGeo(
    buildTerrainRoadRibbon(
      [
        [0.18 * S, -0.54 * S],
        [-0.12 * S, -0.28 * S],
        [-0.26 * S, 0.04 * S],
        [-0.22 * S, 0.28 * S],
      ],
      0.095 * S,
      0.085 * S,
      () => bluffTopY,
      S,
      0.008,
      14
    )
  );
  group.add(shadowMesh(bluffPathGeo, coastalPathMat, false, true));

  // Carved timber-and-chalk coastal cliff steps descending smoothly from the emerald bluff down to the sandy jetty landing!
  for (let st = 0; st < 5; st++) {
    const f = st / 4;
    const sx = THREE.MathUtils.lerp(-0.18 * S, 0.04 * S, f);
    const sz = THREE.MathUtils.lerp(0.33 * S, 0.45 * S, f);
    const sy = THREE.MathUtils.lerp(bluffTopY - 0.015 * S, waterY + 0.055 * S, f);
    const stepH = Math.max(0.04 * S, sy - (waterY - 0.02 * S));
    const step = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, stepH, 0.13 * S)),
      st % 2 === 0 ? mats.oakTimber : mats.creamLimestone
    );
    step.position.set(sx, sy - stepH * 0.5, sz);
    step.rotation.y = -0.46;
    group.add(step);
  }

  // --- 3. Coastal Stone Cottage with Blue-Slate Roof & Smoking Chimney (NE Headland — Concept Sheet 02 #4!) ---
  const cottage = new THREE.Group();
  cottage.position.set(0.32 * S, bluffTopY, -0.74 * S);
  cottage.rotation.y = -0.38;
  group.add(cottage);
  cottage.add(createContactShadow(0.34 * S, 0.48, tracker));

  const cotPlinth = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.43 * S, 0.05 * S, 0.31 * S)),
    mats.northernGranite
  );
  cotPlinth.position.y = 0.004 * S;
  cottage.add(cotPlinth);

  const walls = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.4 * S, 0.215 * S, 0.28 * S)),
    mats.creamLimestone
  );
  walls.position.y = 0.11 * S;
  cottage.add(walls);

  // Dressed granite corner quoins
  const qGeo = tracker.trackGeo(new THREE.BoxGeometry(0.042 * S, 0.218 * S, 0.042 * S));
  for (const qx of [-0.19, 0.19]) {
    for (const qz of [-0.13, 0.13]) {
      const q = shadowMesh(qGeo, mats.northernGranite, false, true);
      q.position.set(qx * S, 0.11 * S, qz * S);
      cottage.add(q);
    }
  }

  // Crisp blue-slate shingled gable roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.172 * S, 0);
  roofShape.lineTo(0.172 * S, 0);
  roofShape.lineTo(0, 0.17 * S);
  roofShape.closePath();
  const roofGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 0.45 * S,
      bevelEnabled: false,
    })
  );
  roofGeo.translate(0, 0, -0.225 * S);
  roofGeo.rotateY(Math.PI / 2);

  const slateRoof = shadowMesh(roofGeo, mats.slateShingle);
  slateRoof.position.y = 0.21 * S;
  cottage.add(slateRoof);

  const ridge = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.46 * S, 0.022 * S, 0.024 * S)),
    mats.darkTimber
  );
  ridge.position.set(0, 0.382 * S, 0);
  cottage.add(ridge);

  // Stone chimney with drifting cream watercolor smoke wisps
  addChimneyWithSmoke(cottage, tracker, 0.13 * S, 0.23 * S, -0.05 * S, 0.19 * S, S);

  // Glowing amber arched cottage windows & solid dark-oak doorway
  addArchedWindow(
    cottage,
    tracker,
    0.08 * S,
    0.118 * S,
    0.142 * S,
    0,
    0.064 * S,
    0.072 * S,
    mats.northernGranite,
    mats.warmLantern
  );
  addArchedWindow(
    cottage,
    tracker,
    -0.202 * S,
    0.12 * S,
    0.0,
    -Math.PI / 2,
    0.054 * S,
    0.064 * S,
    mats.northernGranite,
    mats.warmLantern
  );

  const oakDoor = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.068 * S, 0.125 * S, 0.024 * S)),
    mats.darkTimber
  );
  oakDoor.position.set(-0.072 * S, 0.068 * S, 0.14 * S);
  cottage.add(oakDoor);

  addCratesAndBarrels(group, tracker, 0.56 * S, bluffTopY, -0.62 * S, 0.45, S);

  // --- 4. Hand-Laid Dry-Stone Coastal Meadow Wall & Rustic Pasture Rail Fence ---
  addDryStoneWall(
    group,
    tracker,
    [
      [-0.84 * S, -0.4 * S],
      [-0.42 * S, -0.58 * S],
      [-0.08 * S, -0.78 * S],
    ],
    0.095 * S,
    0.054 * S,
    () => bluffTopY,
    S,
    mats.northernGranite
  );
  addWoodenRailFence(group, tracker, -0.58 * S, bluffTopY, 0.08 * S, 0.4 * S, 0.34, S);

  // --- 5. Grounded Beamed Wooden Jetty & Moored Tarth Sailboat (Concept Sheet 02 #4!) ---
  const pierGroup = new THREE.Group();
  pierGroup.position.set(0.32 * S, 0, 0.5 * S);
  pierGroup.rotation.y = -0.22;
  group.add(pierGroup);

  // Individual weathered timber jetty planks supported on sturdy longitudinal beams
  for (let p = 0; p < 7; p++) {
    const plank = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.062 * S, 0.02 * S, 0.135 * S)),
      p % 2 === 0 ? mats.oakTimber : mats.darkTimber
    );
    plank.position.set((-0.21 + p * 0.07) * S, waterY + 0.052 * S, 0);
    pierGroup.add(plank);
  }
  for (const bz of [-0.048, 0.048]) {
    const stringer = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.49 * S, 0.022 * S, 0.018 * S)),
      mats.darkTimber
    );
    stringer.position.set(0, waterY + 0.036 * S, bz * S);
    pierGroup.add(stringer);
  }
  // 8 sturdy pilings embedded solidly from seabed up through the deck into mooring bollards
  for (const px of [-0.21, -0.07, 0.07, 0.21]) {
    for (const pz of [-0.056, 0.056]) {
      const piling = shadowMesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.014 * S, 0.017 * S, 0.155 * S, 6)),
        mats.darkTimber
      );
      piling.position.set(px * S, waterY + 0.008 * S, pz * S);
      pierGroup.add(piling);
    }
  }
  // Wooden steps connecting jetty landing cleanly to the sandy beach & bluff path
  const landingStep = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.09 * S, 0.045 * S, 0.14 * S)),
    mats.oakTimber
  );
  landingStep.position.set(-0.26 * S, waterY + 0.04 * S, 0);
  pierGroup.add(landingStep);

  // Sculpted wooden Tarth sailboat moored gracefully right alongside the seaward pier edge!
  const skiff = addSculptedBoat(
    group,
    tracker,
    0.58 * S,
    waterY - 0.002 * S,
    0.26 * S,
    0.38,
    1.26 * S,
    true
  );
  markAnimated(skiff);

  // --- 6. Windswept Coastal Pines Bending Inland from Shipbreaker Bay (Concept Sheet 02 #4!) ---
  for (const cp of [
    { x: -0.96, z: -0.42, sc: 1.06, dir: 2.65, onBluff: true },
    { x: -0.72, z: -0.56, sc: 0.96, dir: 2.5, onBluff: true },
    { x: -1.06, z: -0.04, sc: 0.96, dir: 2.75, onBluff: true },
    { x: -0.86, z: 0.42, sc: 0.88, dir: 2.55, onBluff: true },
  ]) {
    const py = cp.onBluff ? bluffTopY : yAt(cp.x * S, cp.z * S);
    addWindsweptCoastalPine(group, tracker, cp.x * S, py, cp.z * S, cp.sc * S, cp.dir, mats.pineEmerald);
  }

  // Lush coastal pines framing the far NW & SW outer emerald margins (well clear of cove & plaque!)
  for (const [px, pz, sc] of [
    [-1.22, -0.58, 0.92],
    [-0.44, -1.12, 0.9],
    [-1.08, 0.78, 0.84],
    [0.84, -1.08, 0.82],
  ] as const) {
    const pine = addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      foliageMat: mats.pineDark,
    });
    pine.rotation.z = 0.12;
  }

  // --- 7. 10 Crisp Prominent Grazing White Sheep Across the Emerald Downs (>= 9 required!) ---
  // 6 grazing atop the sunlit raised chalk bluff downs
  for (const [sx, sz, rot, sc] of [
    [-0.62, -0.26, 0.55, 1.14],
    [-0.32, -0.36, -0.82, 1.12],
    [-0.64, 0.16, 1.35, 1.14],
    [-0.36, 0.28, 0.25, 1.12],
    [-0.06, -0.48, -1.48, 1.12],
    [-0.84, -0.06, 0.92, 1.1],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, bluffTopY, sz * S, rot, sc * S);
  }
  // 4 grazing on the lower sunlit SW & W coastal emerald meadow (100% clear of cove water & plaque!)
  for (const [sx, sz, rot, sc] of [
    [-0.76, 0.82, 0.45, 1.08],
    [-0.48, 0.98, -0.75, 1.08],
    [-0.22, 0.86, 1.85, 1.06],
    [-1.24, 0.34, -0.35, 1.06],
  ] as const) {
    addSheepMiniature(group, tracker, sx * S, yAt(sx * S, sz * S), sz * S, rot, sc * S);
  }

  // Coastal wildflowers & dry-shore white-chalk outcrops (strictly outside cove water triangles & r <= 1.56*S!)
  for (const [wx, wz, onBluff] of [
    [-0.48, -0.04, true],
    [-0.24, 0.18, true],
    [0.06, -0.78, true],
    [-0.88, 0.64, false],
    [-0.58, 0.84, false],
  ] as const) {
    addWildflowerCluster(
      group,
      tracker,
      wx * S,
      onBluff ? bluffTopY : yAt(wx * S, wz * S),
      wz * S,
      S,
      mats.blossomGold
    );
  }
  for (const [rx, rz] of [
    [1.04, -0.94],
    [-0.48, 0.72],
    [-1.16, 0.62],
  ] as const) {
    addBoulderCluster(group, tracker, rx * S, yAt(rx * S, rz * S), rz * S, mats.whiteChalk, [
      0.1 * S,
      0.065 * S,
    ]);
  }

  return {
    group,
    animate(elapsedSec: number) {
      const wave = Math.sin(elapsedSec * 2.2);
      surfArc.position.x = (0.54 + wave * 0.028) * S;
      surfArc.scale.setScalar(0.97 + 0.04 * wave);
      skiff.position.y = (waterY - 0.002 + Math.sin(elapsedSec * 2.5) * 0.004) * S;
      skiff.rotation.z = Math.sin(elapsedSec * 2.0) * 0.065;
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
