/**
 * 3 Collector-Grade Sculpted Game of Thrones Mountains Dioramas (`ore`):
 * 1. `casterly_rock_mines` — Towering sculpted sunlit gold-and-limestone coastal cliff headland
 *    with stratified rocky ledges feathering into unified alpine meadow, multi-turret crimson-and-gold
 *    Lannister fortress crown & battlements, terraced SW gold-mine quarry & timber ore-sorting crib,
 *    terraced timber mine adit portal with iron rails, riveted ore carts, lantern glow & packed-earth yard.
 * 2. `dragonstone_obsidian` — Readable smoky slate-indigo volcanic peak & stratified basalt cliffs
 *    feathering smoothly into unified alpine foothills, open glowing molten caldera, branching upper
 *    magma fissures, curling ash puffs strictly above the crater, gleaming amethyst-sheened obsidian
 *    crystal spire clusters, and a sweeping sunlit pale-stone arched viaduct bridge welcoming world roads.
 * 3. `eyrie_giants_lance` — Dramatic steep faceted alpine granite-and-snow peaks rising organically out
 *    of sunlit olive-sage alpine foothills with sharp sunlit summit snow crests, soaring delicate
 *    multi-spire white-marble Eyrie palace with cobalt-blue slate roofs, vaulted stone sky-bridge,
 *    glowing amber lancet windows, and lush alpine Ghibli fir groves.
 */

import * as THREE from 'three';
import { CoreMountainsSceneId } from '../../../shared';
import { SceneBuildResult, TerrainHeightSampler } from './forestScenes';
import {
  addArchedWindow,
  addBoulderCluster,
  addCratesAndBarrels,
  addPineTree,
  addSculptedArchGate,
  addTowerCrenellations,
  applyPainterlyStyle,
  applyPainterlyVertexGradient,
  createContactShadow,
  createSmoothMound,
  displaceGeometry,
  DisposableTracker,
  getSharedHexMaterials,
  shadowMesh,
} from './materials';

// ============================================================================
// Shared Sculptural Helpers (Stratified Cliffs, Alpine Ridges, Faceted Crystals)
// ============================================================================

/**
 * Creates a stratified sunlit golden-ochre & warm limestone coastal cliff crag
 * with bold vertical rock ribs, stepped horizontal ledges, and painterly vertex colors
 * matching Concept Sheet 05 #1 (Casterly Rock Mines).
 */
function createStratifiedGoldenCliff(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  amp: number,
  seed: string,
  mat: THREE.Material,
  tracker: DisposableTracker,
  options?: { terrace?: boolean; ridgeCount?: number }
): THREE.Mesh {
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
    3.6 / Math.max(0.24, radiusBottom),
    seed,
    {
      pinBottom: true,
      yScale: 0.34,
      faceted: true,
    }
  );

  // Carve vertical cliff buttress ribs & subtle horizontal sedimentary strata ledges
  const pos = sculpted.attributes.position;
  const ridgeN = options?.ridgeCount ?? 5;
  const seedOff = seed.length * 0.73;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const r = Math.hypot(vx, vz);
    if (r > 0.002 && hNorm > 0.05 && hNorm < 0.96) {
      const ang = Math.atan2(vz, vx);
      const rib =
        1 +
        0.095 * Math.sin(ang * ridgeN + seedOff) * Math.sin(hNorm * Math.PI) +
        (options?.terrace ? 0.042 * Math.sin(hNorm * Math.PI * 6.0) : 0);
      vx *= rib;
      vz *= rib;
      pos.setXYZ(i, vx, vy, vz);
    }
  }
  pos.needsUpdate = true;
  sculpted.computeVertexNormals();

  const norm = sculpted.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  // Feather mountain toe smoothly into Concept Sheet 08 unified alpine olive-sage meadow (#9EA97E)!
  const cMeadowToe = new THREE.Color(0x9ca77c);
  const cToe = new THREE.Color(0x96805c);
  const cShadowOchre = new THREE.Color(0xbc9860);
  const cWarmGold = new THREE.Color(0xdcb878);
  const cSunCrest = new THREE.Color(0xf2dfb2);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = Math.max(0, norm.getY(i));
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const strata = 0.5 + 0.5 * Math.sin(hNorm * 18.0 + vx * 3.2 - vz * 2.6);

    if (hNorm < 0.14) {
      tmp.copy(cMeadowToe).lerp(cToe, hNorm / 0.14);
    } else if (hNorm < 0.3) {
      tmp.copy(cToe).lerp(cShadowOchre, (hNorm - 0.14) / 0.16);
    } else {
      tmp.copy(cShadowOchre).lerp(cWarmGold, Math.min(1, (hNorm - 0.26) * 1.15));
    }
    if (hNorm > 0.25 && (ny > 0.48 || (hNorm > 0.72 && strata > 0.45))) {
      const lift = Math.min(0.85, Math.max(ny - 0.42, (hNorm - 0.68) * 0.9));
      tmp.lerp(cSunCrest, Math.max(0, lift));
    } else if (hNorm > 0.2 && strata < 0.35) {
      tmp.lerp(cToe, 0.2);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  sculpted.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tracker.trackGeo(sculpted);
  return shadowMesh(sculpted, mat, true, true);
}

/**
 * Creates a readable smoky slate-indigo volcanic basalt crag with sharp vertical flutes,
 * sunlit dusty lavender-slate ridges, and optional warm ember glow on upper crater lips
 * matching Concept Sheet 05 #2 (Dragonstone Obsidian — NEVER pitch-black!).
 */
function createVolcanicBasaltCrag(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  amp: number,
  seed: string,
  mat: THREE.Material,
  tracker: DisposableTracker,
  options?: { craterRimGlow?: boolean; fluteCount?: number }
): THREE.Mesh {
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
    3.5 / Math.max(0.24, radiusBottom),
    seed,
    {
      pinBottom: true,
      yScale: 0.42,
      faceted: true,
    }
  );

  const pos = sculpted.attributes.position;
  const flutes = options?.fluteCount ?? 7;
  const sOff = seed.length * 0.91;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const r = Math.hypot(vx, vz);
    if (r > 0.002 && hNorm > 0.05) {
      const ang = Math.atan2(vz, vx);
      // Dramatic fluted volcanic basalt ribs descending from peak
      const flute =
        1 +
        0.13 * Math.cos(ang * flutes + sOff) * Math.sin(hNorm * Math.PI * 0.92);
      vx *= flute;
      vz *= flute;
      pos.setXYZ(i, vx, vy, vz);
    }
  }
  pos.needsUpdate = true;
  sculpted.computeVertexNormals();

  const norm = sculpted.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  // Feather volcanic basalt foot cleanly into Concept Sheet 08 unified alpine meadow (#9EA97E)!
  const cMeadowFoot = new THREE.Color(0x9aa47b);
  const cAshSkirt = new THREE.Color(0x707578);
  const cDeepSlate = new THREE.Color(0x4b5063);
  const cMidIndigo = new THREE.Color(0x63687d);
  const cSunRidge = new THREE.Color(0x888ca4);
  const cEmberRim = new THREE.Color(0xc9612c);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = Math.max(0, norm.getY(i));
    const nx = norm.getX(i);
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const sunFace = Math.max(0, Math.min(1, 0.45 + ny * 0.55 + nx * 0.28));

    tmp.copy(cDeepSlate).lerp(cMidIndigo, Math.min(1, 0.28 + hNorm * 0.7));
    if (sunFace > 0.58) {
      tmp.lerp(cSunRidge, Math.min(0.75, (sunFace - 0.52) * 1.45));
    }
    // Soft alpine olive-slate meadow feathering across the bottom 22% mountain skirt (zero harsh dark ring!)
    if (hNorm < 0.22) {
      const footT = Math.max(0, Math.min(1, hNorm / 0.22));
      if (footT < 0.45) {
        tmp.copy(cMeadowFoot).lerp(cAshSkirt, footT / 0.45);
      } else {
        const rockCopy = tmp.clone();
        tmp.copy(cAshSkirt).lerp(rockCopy, (footT - 0.45) / 0.55);
      }
    }
    if (options?.craterRimGlow && hNorm > 0.84) {
      const rimT = Math.min(1, (hNorm - 0.84) / 0.16);
      const wave = 0.55 + 0.45 * Math.sin(Math.atan2(vz, vx) * 4 + 0.6);
      tmp.lerp(cEmberRim, rimT * 0.52 * wave);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  sculpted.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tracker.trackGeo(sculpted);
  return shadowMesh(sculpted, mat, true, true);
}

/**
 * Builds a razor-faceted hexagonal obsidian crystal prism tapering to a sharp 6-sided
 * crystal pyramid tip with crisp amethyst-sheen vertex facet highlights (ZERO transmission > 0!).
 */
function createObsidianCrystalGeo(
  baseRadius: number,
  height: number,
  tracker: DisposableTracker
): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(baseRadius * 0.92, 0),
    new THREE.Vector2(baseRadius * 1.06, height * 0.24),
    new THREE.Vector2(baseRadius * 0.82, height * 0.74),
    new THREE.Vector2(0.001, height),
  ];
  const raw = new THREE.LatheGeometry(profile, 6);
  const geo = raw.toNonIndexed();
  raw.dispose();
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const cCore = new THREE.Color(0x2d294a);
  const cFacet = new THREE.Color(0x564d84);
  const cTipSheen = new THREE.Color(0x9e90d8);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const hT = Math.max(0, Math.min(1, pos.getY(i) / Math.max(0.001, height)));
    const ny = Math.max(0, norm.getY(i));
    const nx = norm.getX(i);
    const glint = Math.max(0, nx * 0.55 + ny * 0.75);
    tmp.copy(cCore).lerp(cFacet, Math.min(1, hT * 0.7 + glint * 0.45));
    if (hT > 0.62 || glint > 0.72) {
      tmp.lerp(cTipSheen, Math.min(0.82, Math.max((hT - 0.55) * 1.1, glint - 0.55)));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return tracker.trackGeo(geo);
}

/**
 * Builds a dramatic steep faceted alpine granite-and-snow peak using BOTH surface normal slope
 * AND ridge-crest aspect AND altitude so sharp sunlit snow crests contrast crisply against
 * faceted alpine blue-slate cliff faces (ZERO marshmallow/gumdrop horizontal airbrush bands!).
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
  mat: THREE.Material,
  tracker: DisposableTracker,
  ridgeCount = 4
): THREE.Mesh {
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
    3.5 / Math.max(0.24, radiusBottom),
    seed,
    {
      pinBottom: true,
      yScale: 0.44,
      faceted: true,
    }
  );

  // Carve sharp angular alpine ridge arêtes descending down each mountain peak
  const pos = sculpted.attributes.position;
  const sSeed = typeof seed === 'number' ? seed : seed.length * 0.83;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const r = Math.hypot(vx, vz);
    if (r > 0.002 && hNorm > 0.04 && hNorm < 0.96) {
      const ang = Math.atan2(vz, vx);
      // Angular sharp ridges using abs(sin) crease profile
      const ridgeCrest = Math.abs(Math.cos(ang * (ridgeCount * 0.5) + sSeed));
      const mult = 0.89 + ridgeCrest * 0.24 * Math.sin(hNorm * Math.PI);
      vx *= mult;
      vz *= mult;
      pos.setXYZ(i, vx, vy, vz);
    }
  }
  pos.needsUpdate = true;
  sculpted.computeVertexNormals();

  const norm = sculpted.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  // Feather mountain foot directly into Concept Sheet 08 unified alpine olive-sage meadow (#9EA97E)!
  const cAlpineMeadow = new THREE.Color(0x9ea97e);
  const cMossyRock = new THREE.Color(0x738274);
  const cGraniteDeep = new THREE.Color(0x526274);
  const cGraniteMid = new THREE.Color(0x72859a);
  const cSnowShadow = new THREE.Color(0xc4d8ea);
  const cSnowSun = new THREE.Color(0xf0f6fc);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ny = Math.max(0, norm.getY(i));
    const nx = norm.getX(i);
    const nz = norm.getZ(i);
    const hNorm = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const ang = Math.atan2(vz, vx);

    // Crisp alpine snow lives on the upper peaks & sunlit high ridges (matching Concept Sheet 08 top-left!),
    // while lower mountain skirts feather seamlessly into sunlit olive-sage alpine foothills!
    const ridgeMask = Math.sin(ang * ridgeCount + sSeed) * 0.13;
    const sunDot = Math.max(0, ny * 0.72 + nx * 0.22 + nz * 0.26);
    const snowScore =
      ny * 0.72 +
      (hNorm - snowStartFrac) * 1.05 +
      ridgeMask +
      (sunDot - 0.45) * 0.2;

    if (hNorm > 0.28 && snowScore > 0.44) {
      const sunLift = Math.max(0, Math.min(1, (sunDot - 0.34) * 1.9));
      tmp.copy(cSnowShadow).lerp(cSnowSun, sunLift);
    } else if (hNorm > 0.26 && snowScore > 0.31) {
      const t = (snowScore - 0.31) / 0.13;
      tmp.copy(cGraniteMid).lerp(cSnowShadow, t);
    } else {
      const rockLift = Math.max(0, Math.min(1, 0.25 + sunDot * 0.9));
      tmp.copy(cGraniteDeep).lerp(cGraniteMid, rockLift);
    }

    // Smooth grassy alpine foothill skirt across bottom 24% of every peak (zero stark white/grey disk!)
    if (hNorm < 0.24) {
      const footT = Math.max(0, Math.min(1, hNorm / 0.24));
      if (footT < 0.48) {
        tmp.copy(cAlpineMeadow).lerp(cMossyRock, footT / 0.48);
      } else {
        const rockCopy = tmp.clone();
        tmp.copy(cMossyRock).lerp(rockCopy, (footT - 0.48) / 0.52);
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  sculpted.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tracker.trackGeo(sculpted);
  return shadowMesh(sculpted, mat, true, true);
}

/**
 * Builds a clean curved stone viaduct causeway ribbon (flat paved deck + twin raised
 * crenellated stone parapet curbs) along a 3D CatmullRomCurve3 — zero round noodle tubes!
 */
function buildCurvedStoneViaductDeck(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  deckThick: number,
  parapetH: number,
  parapetW: number,
  deckMat: THREE.Material,
  parapetMat: THREE.Material,
  tracker: DisposableTracker
): THREE.Group {
  const g = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const right = new THREE.Vector3();

  // Build swept rectangular prism helper along curve
  const buildSweptBox = (
    offsetX: number,
    offsetY: number,
    w: number,
    h: number
  ): THREE.BufferGeometry => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    // 4 cross-section corners: BL, BR, TR, TL
    const ringPts = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ] as const;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const p = curve.getPoint(t);
      curve.getTangent(t, tangent).normalize();
      right.crossVectors(tangent, up).normalize();
      if (right.lengthSq() < 0.01) right.set(1, 0, 0);

      for (let c = 0; c < 4; c++) {
        const lx = offsetX + ringPts[c][0];
        const ly = offsetY + ringPts[c][1];
        positions.push(
          p.x + right.x * lx,
          p.y + ly,
          p.z + right.z * lx
        );
        uvs.push(t * 6, c / 4);
      }
    }

    for (let s = 0; s < segments; s++) {
      const a = s * 4;
      const b = (s + 1) * 4;
      // 4 side quads (CCW outward)
      for (let q = 0; q < 4; q++) {
        const qn = (q + 1) % 4;
        indices.push(a + q, a + qn, b + qn);
        indices.push(a + q, b + qn, b + q);
      }
    }
    // End caps
    indices.push(0, 2, 1, 0, 3, 2);
    const e = segments * 4;
    indices.push(e + 0, e + 1, e + 2, e + 0, e + 2, e + 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return tracker.trackGeo(geo);
  };

  // Main flat stone deck slab
  g.add(shadowMesh(buildSweptBox(0, -deckThick * 0.5, halfWidth * 2, deckThick), deckMat));
  // Left & Right raised stone parapet walls
  for (const side of [-1, 1] as const) {
    g.add(
      shadowMesh(
        buildSweptBox(
          side * (halfWidth - parapetW * 0.5),
          parapetH * 0.5 - 0.002,
          parapetW,
          parapetH
        ),
        parapetMat
      )
    );
  }
  return g;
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

  // Stratified sunlit gold-and-limestone coastal cliff material (Concept Sheet 05 #1!)
  const goldenCliffMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: mats.goldenLimestone.map,
        bumpMap: mats.goldenLimestone.bumpMap,
        bumpScale: 0.026,
        roughness: 0.82,
        metalness: 0.04,
        envMapIntensity: 0.3,
        flatShading: true,
      }),
      'stone'
    )
  );

  // Rich sunlit crimson Lannister turret spire roof material (textured shingles!)
  const lannisterRoofMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xc23a2b,
        map: mats.slateShingle.map,
        bumpMap: mats.slateShingle.bumpMap,
        bumpScale: 0.022,
        roughness: 0.72,
        metalness: 0.05,
        envMapIntensity: 0.3,
      }),
      'stone'
    )
  );

  const rockPos = { x: -0.18 * S, z: -0.34 * S };
  const rockBaseY = yAt(rockPos.x, rockPos.z);

  const massifShadow = createContactShadow(0.92 * S, 0.52, tracker);
  massifShadow.position.set(rockPos.x, rockBaseY + 0.005 * S, rockPos.z);
  group.add(massifShadow);

  // --- Towering Sculpted Sunlit Gold-and-Limestone Coastal Cliff Headland ---
  // Broad terraced main headland plateau supporting the entire multi-turret Lannister fortress
  const mainMassif = createStratifiedGoldenCliff(
    0.46 * S,
    0.72 * S,
    0.76 * S,
    9,
    4,
    0.048 * S,
    'casterly_headland_main',
    goldenCliffMat,
    tracker,
    { terrace: true, ridgeCount: 6 }
  );
  mainMassif.position.set(rockPos.x, rockBaseY + 0.36 * S, rockPos.z);
  group.add(mainMassif);

  // Sculpted stratified vertical cliff buttress ribs framing the coastal headland (ZERO SW cove overlap!)
  for (const [cx, cz, rT, rB, ch, seed, ridges] of [
    [-0.64, -0.24, 0.2, 0.42, 0.64, 'cr_rib_w', 5],
    [-0.5, -0.74, 0.18, 0.38, 0.7, 'cr_rib_nw', 5],
    [0.24, -0.72, 0.2, 0.4, 0.66, 'cr_rib_n', 5],
    [0.42, -0.36, 0.22, 0.44, 0.58, 'cr_rib_e', 6],
    [-0.22, 0.02, 0.2, 0.34, 0.56, 'cr_rib_sw_brow', 5],
    [0.14, -0.02, 0.18, 0.32, 0.48, 'cr_rib_s_brow', 5],
    // Stepped western & eastern coastal headland ledges (strictly outside SW cove z < 0.26 on W!)
    [-0.98, -0.14, 0.16, 0.34, 0.38, 'cr_ledge_w', 4],
    [-0.92, -0.58, 0.14, 0.32, 0.44, 'cr_ledge_wnw', 4],
    [0.86, -0.26, 0.22, 0.4, 0.4, 'cr_ledge_e_grass', 5],
    [0.98, 0.18, 0.16, 0.34, 0.32, 'cr_ledge_ese', 4],
    [0.72, 0.44, 0.14, 0.3, 0.24, 'cr_ledge_se', 4],
  ] as const) {
    const cy = yAt(cx * S, cz * S);
    const rib = createStratifiedGoldenCliff(
      rT * S,
      rB * S,
      ch * S,
      6,
      3,
      0.044 * S,
      seed,
      goldenCliffMat,
      tracker,
      { terrace: true, ridgeCount: ridges }
    );
    rib.position.set(cx * S, cy + ch * 0.46 * S, cz * S);
    group.add(rib);
  }

  // Sunlit olive-emerald grassy coastal shoulder on the upper-east terrace (matching Concept 05 #1!)
  const grassShoulder = createSmoothMound(
    0.26 * S,
    0.34 * S,
    0.09 * S,
    12,
    2,
    0.014 * S,
    'cr_east_grass_ledge',
    mats.meadowEmerald,
    tracker
  );
  const grassBaseY = yAt(0.86 * S, -0.26 * S) + 0.34 * S;
  grassShoulder.position.set(0.84 * S, grassBaseY, -0.26 * S);
  group.add(grassShoulder);

  // --- Multi-Turret Crimson-and-Gold Lannister Fortress Crown & Battlements ---
  // Seated deeply (-0.11 S) inside the flat-terraced summit plateau (`rTop = 0.46 S`) so 0% ever overhangs!
  const summitY = rockBaseY + 0.72 * S;
  const keep = new THREE.Group();
  keep.position.set(rockPos.x, summitY, rockPos.z);
  group.add(keep);

  // Stepped warm cream-limestone outer curtain wall & terraced fortress plinth
  const curtainPlinth = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.32 * S, 0.37 * S, 0.22 * S, 10)),
    mats.creamLimestone
  );
  curtainPlinth.position.y = 0.01 * S;
  keep.add(curtainPlinth);
  addTowerCrenellations(keep, tracker, 0.322 * S, 0.12 * S, 12, mats.creamLimestone, S);

  // Rectangular Great Hall / Palace Wing nestled inside the battlements
  const greatHall = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.34 * S, 0.22 * S, 0.22 * S)),
    mats.creamLimestone
  );
  greatHall.position.set(0.02 * S, 0.19 * S, -0.02 * S);
  keep.add(greatHall);

  const hallRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.18 * S, 0.14 * S, 4)),
    lannisterRoofMat
  );
  hallRoof.rotation.y = Math.PI / 4;
  hallRoof.scale.set(1.35, 1, 0.88);
  hallRoof.position.set(0.02 * S, 0.37 * S, -0.02 * S);
  keep.add(hallRoof);

  // Soaring Central Lannister Keep Tower + Golden Trim + Crimson Conical Spire + Fluttering Banner
  const centralKeep = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.112 * S, 0.132 * S, 0.4 * S, 16)),
    mats.creamLimestone
  );
  centralKeep.position.set(-0.04 * S, 0.27 * S, -0.02 * S);
  keep.add(centralKeep);

  const keepGoldBand = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.122 * S, 0.122 * S, 0.024 * S, 16)),
    mats.goldLeaf
  );
  keepGoldBand.position.set(-0.04 * S, 0.455 * S, -0.02 * S);
  keep.add(keepGoldBand);
  addTowerCrenellations(keep, tracker, 0.118 * S, 0.47 * S, 8, mats.creamLimestone, S);

  const centralSpire = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.126 * S, 0.24 * S, 16)),
    lannisterRoofMat
  );
  centralSpire.position.set(-0.04 * S, 0.61 * S, -0.02 * S);
  keep.add(centralSpire);

  const spireFinial = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.008 * S, 0.012 * S, 0.11 * S, 6)),
    mats.goldLeaf
  );
  spireFinial.position.set(-0.04 * S, 0.77 * S, -0.02 * S);
  keep.add(spireFinial);

  // Tiny fluttering crimson Lannister lion pennant atop the central keep
  const bannerFlag = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.095 * S, 0.042 * S, 0.008 * S)),
    mats.crimsonCloth
  );
  bannerFlag.position.set(0.008 * S, 0.8 * S, -0.02 * S);
  keep.add(bannerFlag);

  // 4 Flanking Slender Round Lannister Corner Turrets with Crimson Conical Roofs & Gold Finials
  const turretSpecs = [
    { x: -0.22, z: 0.14, r: 0.064, h: 0.28, roofH: 0.15, hasFlag: true },
    { x: 0.22, z: 0.13, r: 0.062, h: 0.26, roofH: 0.14, hasFlag: false },
    { x: -0.21, z: -0.15, r: 0.06, h: 0.31, roofH: 0.16, hasFlag: false },
    { x: 0.2, z: -0.14, r: 0.068, h: 0.34, roofH: 0.17, hasFlag: true },
  ] as const;

  const finialGeo = tracker.trackGeo(new THREE.ConeGeometry(0.014 * S, 0.052 * S, 6));
  for (const t of turretSpecs) {
    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(t.r * 0.92 * S, t.r * 1.06 * S, t.h * S, 12)),
      mats.creamLimestone
    );
    shaft.position.set(t.x * S, (0.06 + t.h * 0.5) * S, t.z * S);
    keep.add(shaft);

    const goldRing = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(t.r * 1.04 * S, t.r * 1.04 * S, 0.018 * S, 12)),
      mats.goldLeaf
    );
    goldRing.position.set(t.x * S, (0.06 + t.h) * S, t.z * S);
    keep.add(goldRing);

    const cap = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(t.r * 1.18 * S, t.roofH * S, 12)),
      lannisterRoofMat
    );
    cap.position.set(t.x * S, (0.06 + t.h + t.roofH * 0.5) * S, t.z * S);
    keep.add(cap);

    const fin = shadowMesh(finialGeo, mats.goldLeaf);
    fin.position.set(t.x * S, (0.06 + t.h + t.roofH + 0.022) * S, t.z * S);
    keep.add(fin);
  }

  // Warm glowing amber arched lancet windows around fortress keep & battlements
  for (const [wx, wy, wz, rot, ww, wh] of [
    [-0.04, 0.32, 0.105, 0, 0.032, 0.062],
    [0.08, 0.22, 0.092, 0, 0.026, 0.05],
    [-0.22, 0.22, 0.202, -0.35, 0.022, 0.042],
    [0.22, 0.2, 0.192, 0.35, 0.022, 0.042],
    [-0.16, 0.32, -0.02, -Math.PI / 2, 0.028, 0.054],
    [0.18, 0.26, -0.02, Math.PI / 2, 0.026, 0.05],
  ] as const) {
    addArchedWindow(
      keep,
      tracker,
      wx * S,
      wy * S,
      wz * S,
      rot,
      ww * S,
      wh * S,
      mats.goldLeaf,
      mats.warmLantern
    );
  }

  // --- Exposed Glinting 24K Gold Ore Veins Hugging the Stratified Cliff Faces (ZERO Floating Spikes!) ---
  const goldVeinCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34 * S, rockBaseY + 0.56 * S, 0.18 * S),
      new THREE.Vector3(-0.42 * S, rockBaseY + 0.36 * S, 0.24 * S),
      new THREE.Vector3(-0.36 * S, rockBaseY + 0.14 * S, 0.3 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04 * S, rockBaseY + 0.52 * S, 0.2 * S),
      new THREE.Vector3(-0.1 * S, rockBaseY + 0.3 * S, 0.27 * S),
      new THREE.Vector3(-0.02 * S, rockBaseY + 0.1 * S, 0.33 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.56 * S, rockBaseY + 0.44 * S, -0.02 * S),
      new THREE.Vector3(0.68 * S, rockBaseY + 0.26 * S, 0.12 * S),
      new THREE.Vector3(0.76 * S, rockBaseY + 0.08 * S, 0.26 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.74 * S, rockBaseY + 0.38 * S, -0.04 * S),
      new THREE.Vector3(-0.84 * S, rockBaseY + 0.22 * S, 0.1 * S),
      new THREE.Vector3(-0.86 * S, rockBaseY + 0.08 * S, 0.2 * S),
    ]),
  ];
  for (const vc of goldVeinCurves) {
    const seam = shadowMesh(
      tracker.trackGeo(new THREE.TubeGeometry(vc, 10, 0.021 * S, 5, false)),
      mats.goldLeaf,
      false,
      true
    );
    group.add(seam);
  }

  // --- Terraced Golden-Limestone SW Mine Quarry Ledge & Ore-Sorting Deck (ZERO isolated cyan puddle!) ---
  // Replaces the disconnected inland turquoise bathtub with an authentic terraced gold-mine quarry,
  // weathered limestone arch outcrop, stacked mine shoring timbers, and flush Outlanders packed-earth yard!
  for (const [qx, qz, rT, rB, qh, seed] of [
    [-0.94, 0.28, 0.18, 0.34, 0.34, 'cr_quarry_w1'],
    [-0.78, 0.58, 0.14, 0.28, 0.22, 'cr_quarry_sw'],
  ] as const) {
    const qy = yAt(qx * S, qz * S);
    const qLedge = createStratifiedGoldenCliff(
      rT * S,
      rB * S,
      qh * S,
      6,
      3,
      0.032 * S,
      seed,
      goldenCliffMat,
      tracker,
      { terrace: true, ridgeCount: 4 }
    );
    qLedge.position.set(qx * S, qy + qh * 0.44 * S, qz * S);
    group.add(qLedge);
  }

  // Timber ore-sorting trestle deck & stacked shoring logs tucked cleanly at the SW quarry bench
  const cribPos = { x: -0.46 * S, z: 0.52 * S };
  const cribY = yAt(cribPos.x, cribPos.z);
  const cribGroup = new THREE.Group();
  cribGroup.position.set(cribPos.x, cribY, cribPos.z);
  cribGroup.rotation.y = 0.42;
  group.add(cribGroup);

  const cribDeck = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.24 * S, 0.036 * S, 0.16 * S)),
    mats.oakTimber
  );
  cribDeck.position.y = 0.022 * S;
  cribGroup.add(cribDeck);

  const logGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.018 * S, 0.02 * S, 0.19 * S, 6));
  for (let l = 0; l < 3; l++) {
    const log = shadowMesh(logGeo, mats.darkTimber);
    log.rotation.z = Math.PI / 2;
    log.position.set(-0.01 * S, (0.056 + (l === 2 ? 0.026 : 0)) * S, (-0.024 + (l % 2) * 0.044) * S);
    cribGroup.add(log);
  }
  const quarryNugGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.032 * S, 0));
  for (const [nx, nz, gold] of [
    [0.06, -0.02, true],
    [0.08, 0.03, true],
    [0.04, 0.04, false],
  ] as const) {
    const orePile = shadowMesh(quarryNugGeo, gold ? mats.goldLeaf : mats.silverSteel);
    orePile.position.set(nx * S, 0.058 * S, nz * S);
    cribGroup.add(orePile);
  }

  // Flush warm Outlanders packed-earth mine-yard apron (#B99669) meeting road anchor (0.02, 0.92)!
  // Thin smoothly-sloped earth pad sitting flush on terrain (zero thick raised cookie slab!)
  const packedEarthMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb99669,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.012,
        roughness: 0.9,
        metalness: 0.02,
        envMapIntensity: 0.24,
      }),
      'terrain'
    )
  );
  const mineYardApron = createSmoothMound(
    0.34 * S,
    0.56 * S,
    0.02 * S,
    12,
    1,
    0.004 * S,
    'cr_packed_earth_yard',
    packedEarthMat,
    tracker
  );
  const yardY = yAt(0.14 * S, 0.64 * S);
  mineYardApron.position.set(0.14 * S, yardY + 0.003 * S, 0.64 * S);
  group.add(mineYardApron);

  // --- Terraced Timber Mine Adit Portal, Iron Rails, Riveted Ore Carts & Lantern Glow ---
  const portalPos = { x: 0.36 * S, z: 0.16 * S };
  const portalY = Math.max(yAt(portalPos.x, portalPos.z), yardY + 0.012 * S);
  const portal = new THREE.Group();
  portal.position.set(portalPos.x, portalY, portalPos.z);
  portal.rotation.y = -0.46; // Aimed diagonally SW/S onto the golden mine yard clear of both cove & plaque!
  group.add(portal);
  portal.add(createContactShadow(0.28 * S, 0.48, tracker));

  // Stone portal surround recessed solidly into the eastern cliff face
  addSculptedArchGate(
    portal,
    tracker,
    0,
    -0.015 * S,
    -0.07 * S,
    0,
    0.34 * S,
    0.31 * S,
    0.15 * S,
    mats.goldenLimestone,
    false
  );

  // Heavy weathered dark-timber mine shoring posts, diagonal braces & beam lintel
  const postGeo = tracker.trackGeo(new THREE.BoxGeometry(0.044 * S, 0.25 * S, 0.048 * S));
  for (const side of [-1, 1] as const) {
    const post = shadowMesh(postGeo, mats.darkTimber);
    post.position.set(side * 0.118 * S, 0.12 * S, 0.025 * S);
    portal.add(post);

    const brace = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.028 * S, 0.085 * S, 0.032 * S)),
      mats.oakTimber
    );
    brace.position.set(side * 0.088 * S, 0.205 * S, 0.025 * S);
    brace.rotation.z = side * 0.72;
    portal.add(brace);
  }
  const lintel = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.32 * S, 0.052 * S, 0.068 * S)),
    mats.darkTimber
  );
  lintel.position.set(0, 0.255 * S, 0.025 * S);
  portal.add(lintel);

  // Deep dark mine interior + warm pulsing amber lantern glow at portal brow
  const mineGlowMat = tracker.trackMat(mats.warmLantern.clone());
  const mineBack = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.18 * S, 0.21 * S, 0.04 * S)),
    mats.charredBasalt
  );
  mineBack.position.set(0, 0.105 * S, -0.075 * S);
  portal.add(mineBack);

  const mineGlowCore = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.068 * S, 0.075 * S, 0.16 * S, 10)),
    mineGlowMat
  );
  mineGlowCore.scale.set(1, 1, 0.32);
  mineGlowCore.position.set(0, 0.1 * S, -0.042 * S);
  portal.add(mineGlowCore);

  // Hanging iron-and-amber mine lantern suspended from the portal lintel
  const lanternCap = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.028 * S, 0.024 * S, 6)),
    mats.weatheredIron
  );
  lanternCap.position.set(0.115 * S, 0.232 * S, 0.068 * S);
  portal.add(lanternCap);
  const lanternBulb = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.021 * S, 0)),
    mineGlowMat
  );
  lanternBulb.position.set(0.115 * S, 0.206 * S, 0.068 * S);
  portal.add(lanternBulb);

  // Iron Rail Tracks on Timber Sleepers emerging straight onto the golden mine yard
  const railLength = 0.72 * S;
  const trackGroup = new THREE.Group();
  trackGroup.position.set(0, 0.004 * S, 0.37 * S);
  portal.add(trackGroup);

  const railGeo = tracker.trackGeo(new THREE.BoxGeometry(0.017 * S, 0.022 * S, railLength));
  for (const side of [-1, 1] as const) {
    const rail = shadowMesh(railGeo, mats.silverSteel);
    rail.position.set(side * 0.058 * S, 0.018 * S, 0);
    trackGroup.add(rail);
  }
  const sleeperGeo = tracker.trackGeo(new THREE.BoxGeometry(0.172 * S, 0.014 * S, 0.03 * S));
  for (let sl = -4; sl <= 4; sl++) {
    const sleeper = shadowMesh(sleeperGeo, mats.darkTimber);
    sleeper.position.set(0, 0.007 * S, sl * 0.082 * S);
    trackGroup.add(sleeper);
  }

  // Reusable Flared Riveted Iron Ore Cart builder heaped with glittering gold nuggets!
  const hopperShape = new THREE.Shape();
  hopperShape.moveTo(-0.058 * S, 0);
  hopperShape.lineTo(0.058 * S, 0);
  hopperShape.lineTo(0.084 * S, 0.105 * S);
  hopperShape.lineTo(-0.084 * S, 0.105 * S);
  hopperShape.closePath();
  const hopperGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(hopperShape, {
      depth: 0.19 * S,
      bevelEnabled: true,
      bevelSize: 0.007 * S,
      bevelThickness: 0.007 * S,
      bevelSegments: 1,
    })
  );
  hopperGeo.translate(0, 0, -0.095 * S);
  const cartWheelGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.026 * S, 0.026 * S, 0.015 * S, 10)
  );
  const nuggetGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.036 * S, 0));

  const addOreCart = (parentObj: THREE.Object3D, cx: number, cy: number, cz: number, rotY = 0, sc = 1.0) => {
    const cart = new THREE.Group();
    cart.position.set(cx, cy, cz);
    cart.rotation.y = rotY;
    cart.scale.setScalar(sc);
    parentObj.add(cart);

    const hopper = shadowMesh(hopperGeo, mats.weatheredIron);
    hopper.position.y = 0.024 * S;
    cart.add(hopper);

    for (const wx of [-0.068, 0.068]) {
      for (const wz of [-0.064, 0.064]) {
        const cw = shadowMesh(cartWheelGeo, mats.silverSteel);
        cw.rotation.z = Math.PI / 2;
        cw.position.set(wx * S, 0.025 * S, wz * S);
        cart.add(cw);
      }
    }

    for (const [nx, ny, nz, isGold] of [
      [-0.026, 0.132, -0.035, true],
      [0.028, 0.138, 0.015, true],
      [0.0, 0.152, 0.045, true],
      [-0.02, 0.132, 0.062, false],
      [0.022, 0.13, -0.052, false],
    ] as const) {
      const nug = shadowMesh(nuggetGeo, isGold ? mats.goldLeaf : mats.silverSteel);
      nug.position.set(nx * S, ny * S, nz * S);
      cart.add(nug);
    }
  };

  // Primary loaded gold ore cart on the iron rails + second trailing ore cart emerging from tunnel!
  addOreCart(trackGroup, 0, 0.024 * S, 0.16 * S, 0, 1.0);
  addOreCart(trackGroup, 0, 0.024 * S, -0.11 * S, 0, 0.92);

  // Mining crates, barrels & dry quarry rock clusters (strictly outside cove & plaque box!)
  addCratesAndBarrels(group, tracker, 0.46 * S, Math.max(yAt(0.46 * S, 0.68 * S), 0.105 * S), 0.68 * S, -0.35, S);
  addBoulderCluster(group, tracker, 0.72 * S, yAt(0.72 * S, 0.78 * S), 0.78 * S, mats.goldenLimestone, [
    0.11 * S,
    0.072 * S,
  ]);
  addBoulderCluster(group, tracker, -1.16 * S, yAt(-1.16 * S, 0.08 * S), 0.08 * S, mats.goldenLimestone, [
    0.115 * S,
    0.075 * S,
  ]);

  // --- Picturesque Dark-Emerald Coastal Ghibli Pines on the Upper-East Grassy Cliff Shoulder ---
  // Matches Concept Sheet 05 #1's clean iconic silhouette (4 grouped pines on NE/E grassy bluff + 1 accent)
  for (const [px, pz, sc, pyOverride] of [
    [0.82, -0.32, 0.78, grassBaseY + 0.04 * S],
    [0.98, -0.22, 0.7, grassBaseY + 0.02 * S],
    [0.72, -0.44, 0.72, grassBaseY + 0.02 * S],
    [1.1, -0.08, 0.68, undefined],
    [-1.06, -0.72, 0.74, undefined],
  ] as const) {
    const py = pyOverride ?? yAt(px * S, pz * S);
    addPineTree(group, tracker, px * S, py, pz * S, sc * S, {
      foliageMat: px > 0.85 ? mats.pineEmerald : mats.pineDark,
    });
  }

  return {
    group,
    animate(elapsedSec: number) {
      mineGlowMat.emissiveIntensity =
        1.22 + 0.36 * Math.sin(elapsedSec * 4.4);
      bannerFlag.rotation.y = Math.sin(elapsedSec * 3.8) * 0.18;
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

  // Readable smoky slate-indigo volcanic basalt material (NOT pitch-black!)
  const volcanicRockMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: mats.charredBasalt.map,
        bumpMap: mats.charredBasalt.bumpMap,
        bumpScale: 0.028,
        roughness: 0.76,
        metalness: 0.12,
        envMapIntensity: 0.34,
        flatShading: true,
      }),
      'stone'
    )
  );

  // Gleaming amethyst-sheened volcanic obsidian crystal material (ZERO transmission > 0!)
  const amethystObsidianMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: 0x352864,
      emissiveIntensity: 0.34,
      roughness: 0.08,
      metalness: 0.24,
      ior: 1.54,
      sheen: 1.0,
      sheenColor: new THREE.Color(0xb8a0f4),
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      flatShading: true,
    })
  );

  // Sunlit weathered pale-stone viaduct masonry material (pops crisply against smoky indigo peak!)
  const viaductStoneMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xc8c0b4,
        map: mats.northernGranite.map,
        bumpMap: mats.northernGranite.bumpMap,
        bumpScale: 0.022,
        roughness: 0.8,
        metalness: 0.04,
        envMapIntensity: 0.3,
      }),
      'stone'
    )
  );
  const viaductParapetMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xddd4c4,
        map: mats.creamLimestone.map,
        bumpMap: mats.creamLimestone.bumpMap,
        bumpScale: 0.018,
        roughness: 0.78,
        metalness: 0.03,
        envMapIntensity: 0.3,
      }),
      'stone'
    )
  );

  // --- Main Fluted Smoky Slate-Indigo Volcanic Peak of Dragonmount ---
  const peakPos = { x: -0.06 * S, z: -0.28 * S };
  const peakBaseY = yAt(peakPos.x, peakPos.z);
  const peakH = 1.02 * S;

  const volcanoShadow = createContactShadow(0.98 * S, 0.56, tracker);
  volcanoShadow.position.set(peakPos.x, peakBaseY + 0.005 * S, peakPos.z);
  group.add(volcanoShadow);

  const mainVolcano = createVolcanicBasaltCrag(
    0.22 * S,
    0.84 * S,
    peakH,
    9,
    4,
    0.072 * S,
    'dragonmount_main_cone',
    volcanicRockMat,
    tracker,
    { craterRimGlow: true, fluteCount: 8 }
  );
  // Recess the top center of the volcano cone slightly so the molten caldera sits in a true 3D bowl!
  const volPos = mainVolcano.geometry.attributes.position;
  for (let i = 0; i < volPos.count; i++) {
    const vy = volPos.getY(i);
    if (vy > peakH * 0.44) {
      const rXZ = Math.hypot(volPos.getX(i), volPos.getZ(i));
      if (rXZ < 0.16 * S) {
        volPos.setY(i, vy - 0.11 * S);
      }
    }
  }
  volPos.needsUpdate = true;
  mainVolcano.geometry.computeVertexNormals();
  mainVolcano.position.set(peakPos.x, peakBaseY + peakH * 0.46, peakPos.z);
  group.add(mainVolcano);

  // Jagged Open Volcanic Caldera Rim Teeth surrounding the recessed glowing magma pool
  // (Seated strictly around outer rim r = 0.24 S with rB = 0.06 S so ZERO overlap with r = 0.155 S craterPool!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.25;
    const toothH = (0.14 + (i % 3) * 0.045) * S;
    const tooth = createVolcanicBasaltCrag(
      0.015 * S,
      0.06 * S,
      toothH,
      5,
      2,
      0.011 * S,
      `dm_rim_${i}`,
      volcanicRockMat,
      tracker,
      { craterRimGlow: true, fluteCount: 3 }
    );
    tooth.position.set(
      peakPos.x + Math.cos(a) * 0.24 * S,
      peakBaseY + peakH * 0.92 + toothH * 0.22,
      peakPos.z + Math.sin(a) * 0.24 * S
    );
    tooth.rotation.z = -Math.cos(a) * 0.18;
    tooth.rotation.x = Math.sin(a) * 0.18;
    group.add(tooth);
  }

  // Stratified flanking basalt ridges & volcanic caldera buttresses (feathered neatly inside r <= 1.12 S!)
  for (const [rx, rz, rT, rB, rh, tilt, seed] of [
    [-0.6, -0.32, 0.06, 0.42, 0.72, 0.12, 'dm_flank_w'],
    [-0.28, -0.8, 0.06, 0.38, 0.78, 0.06, 'dm_flank_nw'],
    [0.32, -0.8, 0.06, 0.36, 0.72, -0.08, 'dm_flank_ne'],
    [0.62, -0.42, 0.08, 0.38, 0.62, -0.12, 'dm_flank_e'],
    [-0.88, -0.04, 0.08, 0.3, 0.4, 0.15, 'dm_spur_w'],
    [-0.86, -0.54, 0.08, 0.3, 0.46, 0.1, 'dm_spur_wnw'],
    [0.88, -0.54, 0.08, 0.28, 0.42, -0.1, 'dm_spur_ene'],
    [-0.84, 0.44, 0.08, 0.26, 0.24, 0.14, 'dm_spur_sw'],
    [0.92, 0.14, 0.08, 0.26, 0.26, -0.12, 'dm_spur_ese'],
  ] as const) {
    const ry = yAt(rx * S, rz * S);
    const ridge = createVolcanicBasaltCrag(
      rT * S,
      rB * S,
      rh * S,
      6,
      3,
      0.048 * S,
      seed,
      volcanicRockMat,
      tracker,
      { fluteCount: 5 }
    );
    ridge.position.set(rx * S, ry + rh * 0.45 * S, rz * S);
    ridge.rotation.z = tilt;
    group.add(ridge);
  }

  // --- Glowing Molten Caldera Pool, Upper Flank Lava Fissures & Rising Volcanic Ash Puffs ---
  // All magma stays strictly inside the open recessed crater & elevated upper volcano flanks (ZERO props in lava!)
  const magmaMat = tracker.trackMat(mats.magmaGlow.clone());

  const craterPool = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(0.155 * S, 12)),
    magmaMat
  );
  craterPool.rotation.x = -Math.PI / 2;
  craterPool.position.set(peakPos.x, peakBaseY + peakH * 0.945, peakPos.z);
  group.add(craterPool);

  // Branching incandescent molten caldera fissures spilling cleanly through the notches BETWEEN rim teeth!
  // Rim teeth sit at a_i = (i/8)*2*PI + 0.25, so notches sit at (1.5/8), (2.5/8), (6.5/8) + 0.25 (ZERO overlap!)
  const notchDir = (slot: number) => {
    const ang = (slot / 8) * Math.PI * 2 + 0.25;
    return { cx: Math.cos(ang), cz: Math.sin(ang) };
  };
  const n1 = notchDir(1.5); // Front-South face
  const n2 = notchDir(2.5); // Front-SW face
  const n3 = notchDir(6.5); // Upper-NE face
  const fissureCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(peakPos.x + n1.cx * 0.25 * S, peakBaseY + 0.91 * S, peakPos.z + n1.cz * 0.25 * S),
      new THREE.Vector3(peakPos.x + n1.cx * 0.42 * S, peakBaseY + 0.62 * S, peakPos.z + n1.cz * 0.42 * S),
      new THREE.Vector3(peakPos.x + n1.cx * 0.58 * S, peakBaseY + 0.36 * S, peakPos.z + n1.cz * 0.58 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(peakPos.x + n2.cx * 0.25 * S, peakBaseY + 0.9 * S, peakPos.z + n2.cz * 0.25 * S),
      new THREE.Vector3(peakPos.x + n2.cx * 0.43 * S, peakBaseY + 0.61 * S, peakPos.z + n2.cz * 0.43 * S),
      new THREE.Vector3(peakPos.x + n2.cx * 0.58 * S, peakBaseY + 0.35 * S, peakPos.z + n2.cz * 0.58 * S),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(peakPos.x + n3.cx * 0.25 * S, peakBaseY + 0.89 * S, peakPos.z + n3.cz * 0.25 * S),
      new THREE.Vector3(peakPos.x + n3.cx * 0.44 * S, peakBaseY + 0.62 * S, peakPos.z + n3.cz * 0.44 * S),
    ]),
  ];
  for (const fc of fissureCurves) {
    const magmaVein = new THREE.Mesh(
      tracker.trackGeo(new THREE.TubeGeometry(fc, 10, 0.02 * S, 5, false)),
      magmaMat
    );
    group.add(magmaVein);
  }

  // Soft curling translucent volcanic ash-smoke plume strictly ABOVE the open crater (ZERO chimney cap!)
  const craterSmokeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8cfc4,
      emissive: 0x5c3620,
      emissiveIntensity: 0.16,
      roughness: 0.96,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  const ashPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const puffR = (0.045 + i * 0.024) * S;
    const puff = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(puffR, 8, 6)),
      craterSmokeMat
    );
    puff.scale.set(1.22, 0.84, 1.12);
    puff.position.set(
      peakPos.x + (0.03 + i * 0.068) * S,
      peakBaseY + (1.16 + i * 0.125) * S,
      peakPos.z - (0.01 + i * 0.042) * S
    );
    group.add(puff);
    ashPuffs.push(puff);
  }

  const emberGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.02 * S, 0));
  const craterEmbers: THREE.Mesh[] = [];
  for (let e = 0; e < 5; e++) {
    const em = new THREE.Mesh(emberGeo, magmaMat);
    group.add(em);
    craterEmbers.push(em);
  }

  // --- Gleaming Amethyst-Sheened Obsidian Crystal Spire Clusters (Concept Sheet 05 #2!) ---
  const heroCrystalGeo = createObsidianCrystalGeo(0.088 * S, 0.56 * S, tracker);
  const medCrystalGeo = createObsidianCrystalGeo(0.064 * S, 0.38 * S, tracker);

  const addObsidianCluster = (
    cx: number,
    cz: number,
    scale: number,
    leanDirX: number,
    leanDirZ: number,
    elevBoost = 0
  ) => {
    const cy = yAt(cx * S, cz * S) + elevBoost * S;
    const cluster = new THREE.Group();
    cluster.position.set(cx * S, cy - 0.02 * S, cz * S);
    cluster.scale.setScalar(scale);
    group.add(cluster);
    if (elevBoost < 0.05) {
      cluster.add(createContactShadow(0.22 * S, 0.44, tracker));
    }

    const specs = [
      { ox: 0, oz: 0, h: 1.0, r: 1.0, rx: leanDirZ * 0.18, rz: -leanDirX * 0.22, hero: true },
      { ox: 0.075, oz: 0.04, h: 0.76, r: 0.85, rx: 0.28 + leanDirZ * 0.12, rz: -0.34, hero: false },
      { ox: -0.07, oz: 0.05, h: 0.82, r: 0.9, rx: 0.24, rz: 0.36, hero: false },
      { ox: 0.02, oz: -0.07, h: 0.68, r: 0.78, rx: -0.32, rz: 0.12, hero: false },
    ] as const;

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const shard = shadowMesh(sp.hero ? heroCrystalGeo : medCrystalGeo, amethystObsidianMat);
      shard.scale.set(sp.r, sp.h, sp.r);
      shard.position.set(sp.ox * S, 0, sp.oz * S);
      shard.rotation.set(sp.rx, i * 1.15, sp.rz);
      cluster.add(shard);
    }
  };

  // Dramatic asymmetric obsidian crystal spire clusters bursting from the volcanic flanks!
  addObsidianCluster(-0.84, -0.14, 1.15, -1, 0.2, 0.08);
  addObsidianCluster(-0.78, 0.56, 1.05, -0.8, 0.8, 0.0);
  addObsidianCluster(-0.46, 0.22, 0.88, -0.6, 0.6, 0.12);
  addObsidianCluster(0.76, -0.34, 1.12, 1, -0.2, 0.14);
  addObsidianCluster(-0.56, -0.78, 0.92, -0.7, -0.8, 0.08);
  addObsidianCluster(0.92, 0.52, 0.82, 0.9, 0.6, 0.0);

  // --- Sweeping Sunlit Pale-Stone Arched Viaduct Bridge Hugging Dragonmount's Flank ---
  // Sweeps gracefully from SW-center-front ramp (-0.38, 0.88) -> SE curve -> East flank -> Upper Flank Portal
  // Strictly clear of Front-Rim Bronze Plaque box (|x| < 0.36 S && z > 1.32 S) and r <= 1.62 S!
  // Exact Outlanders country road anchor sits flush at (-0.42, 0.90) leading directly onto the viaduct ramp!
  const viaductControlPts = [
    new THREE.Vector3(-0.38 * S, yAt(-0.38 * S, 0.88 * S) + 0.022 * S, 0.88 * S),
    new THREE.Vector3(0.18 * S, y0 + 0.14 * S, 0.8 * S),
    new THREE.Vector3(0.68 * S, y0 + 0.26 * S, 0.52 * S),
    new THREE.Vector3(0.86 * S, y0 + 0.38 * S, 0.08 * S),
    new THREE.Vector3(0.66 * S, y0 + 0.49 * S, -0.22 * S),
    new THREE.Vector3(0.38 * S, y0 + 0.55 * S, -0.24 * S),
  ];
  const viaductCurve = new THREE.CatmullRomCurve3(viaductControlPts);

  // Flush warm Outlanders packed-earth trailhead pad (#B99669) welding world road anchor (-0.42, 0.90) into viaduct ramp
  const dsTrailMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xb99669,
        map: mats.dornishAdobe.map,
        bumpMap: mats.dornishAdobe.bumpMap,
        bumpScale: 0.012,
        roughness: 0.9,
        metalness: 0.02,
      }),
      'terrain'
    )
  );
  const viaductApproach = createSmoothMound(
    0.11 * S,
    0.2 * S,
    0.016 * S,
    10,
    1,
    0.003 * S,
    'ds_viaduct_approach',
    dsTrailMat,
    tracker
  );
  viaductApproach.position.set(-0.42 * S, yAt(-0.42 * S, 0.9 * S) + 0.004 * S, 0.9 * S);
  group.add(viaductApproach);

  // Flat paved stone viaduct causeway deck + twin raised pale-stone parapet walls
  const viaductDeckGroup = buildCurvedStoneViaductDeck(
    viaductCurve,
    20,
    0.084 * S,
    0.036 * S,
    0.038 * S,
    0.022 * S,
    viaductStoneMat,
    viaductParapetMat,
    tracker
  );
  group.add(viaductDeckGroup);

  // Tall grounded dressed-stone viaduct piers & open vaulted stone arches underneath the causeway!
  const pierCount = 7;
  const pierPositions: THREE.Vector3[] = [];
  for (let i = 0; i < pierCount; i++) {
    const t = 0.06 + (i / (pierCount - 1)) * 0.86;
    const p = viaductCurve.getPoint(t);
    const tan = viaductCurve.getTangent(t).normalize();
    pierPositions.push(p);

    const gY = yAt(p.x, p.z) - 0.04 * S;
    const pierH = Math.max(0.06 * S, p.y - 0.02 * S - gY);
    const pier = shadowMesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.082 * S, pierH, 0.148 * S)),
      viaductStoneMat
    );
    pier.position.set(p.x, gY + pierH * 0.5, p.z);
    pier.rotation.y = Math.atan2(-tan.z, tan.x);
    group.add(pier);
  }

  // Sculpted stone arch spandrels bridging cleanly between adjacent piers (creating true viaduct arcade!)
  for (let i = 0; i < pierCount - 1; i++) {
    const p0 = pierPositions[i];
    const p1 = pierPositions[i + 1];
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const span = p0.distanceTo(p1);
    const gMid = yAt(mid.x, mid.z);
    const clearH = mid.y - 0.025 * S - gMid;
    if (clearH < 0.09 * S) continue;

    const rotY = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
    const archH = Math.min(clearH * 0.96, 0.24 * S);
    addSculptedArchGate(
      group,
      tracker,
      mid.x,
      mid.y - 0.025 * S - archH,
      mid.z,
      rotY,
      span * 0.92,
      archH,
      0.125 * S,
      viaductStoneMat,
      false
    );
  }

  // --- Vaulted Flank Tunnel Archway & Dragon-Spired Citadel perched on Dragonmount's Upper Shoulder ---
  // Strictly on the eastern flank shoulder `(0.38 S, -0.24 S)` — 100% visible outside peak & NEVER in crater!
  const citadelAnchor = new THREE.Vector3(0.38 * S, y0 + 0.53 * S, -0.24 * S);
  addSculptedArchGate(
    group,
    tracker,
    citadelAnchor.x,
    citadelAnchor.y - 0.02 * S,
    citadelAnchor.z,
    Math.PI * 0.48,
    0.22 * S,
    0.24 * S,
    0.1 * S,
    viaductParapetMat,
    true
  );

  // Dark recessed tunnel interior behind flank portal
  const tunnelDark = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.11 * S, 0.16 * S, 0.06 * S)),
    mats.weatheredIron
  );
  tunnelDark.position.set(citadelAnchor.x - 0.045 * S, citadelAnchor.y + 0.07 * S, citadelAnchor.z);
  tunnelDark.rotation.y = Math.PI * 0.48;
  group.add(tunnelDark);

  // Miniature Gothic Dragonstone Citadel Spire & Twin Dragon-Horned Turrets seated on eastern volcanic shoulder
  const dCitadel = new THREE.Group();
  dCitadel.position.set(0.56 * S, y0 + 0.52 * S, -0.44 * S);
  group.add(dCitadel);

  const cBase = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.115 * S, 0.148 * S, 0.24 * S, 8)),
    mats.charredBasalt
  );
  cBase.position.y = 0.04 * S;
  dCitadel.add(cBase);
  addTowerCrenellations(dCitadel, tracker, 0.116 * S, 0.16 * S, 6, mats.charredBasalt, S);

  const cKeepSpire = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.11 * S, 0.26 * S, 8)),
    amethystObsidianMat
  );
  cKeepSpire.position.y = 0.29 * S;
  dCitadel.add(cKeepSpire);

  for (const [tx, tz, th] of [
    [-0.1, 0.06, 0.2],
    [0.1, 0.05, 0.18],
  ] as const) {
    const tur = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.036 * S, 0.046 * S, th * S, 7)),
      mats.charredBasalt
    );
    tur.position.set(tx * S, (0.04 + th * 0.5) * S, tz * S);
    dCitadel.add(tur);
    const tip = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.044 * S, 0.11 * S, 7)),
      amethystObsidianMat
    );
    tip.position.set(tx * S, (0.04 + th + 0.055) * S, tz * S);
    dCitadel.add(tip);
  }
  addArchedWindow(
    dCitadel,
    tracker,
    0,
    0.09 * S,
    0.125 * S,
    0,
    0.028 * S,
    0.058 * S,
    viaductStoneMat,
    mats.warmLantern
  );

  // Weathered basalt boulder outcrops grounding the front-left & far-east approach
  addBoulderCluster(group, tracker, -0.52 * S, yAt(-0.52 * S, 0.86 * S), 0.86 * S, mats.charredBasalt, [
    0.105 * S,
    0.07 * S,
  ]);
  addBoulderCluster(group, tracker, 1.14 * S, yAt(1.14 * S, -0.14 * S), -0.14 * S, mats.charredBasalt, [
    0.11 * S,
    0.072 * S,
  ]);

  return {
    group,
    animate(elapsedSec: number) {
      magmaMat.emissiveIntensity =
        1.58 + 0.52 * Math.sin(elapsedSec * 2.6) + 0.14 * Math.sin(elapsedSec * 6.2);
      for (let i = 0; i < ashPuffs.length; i++) {
        ashPuffs[i].position.y =
          peakBaseY + (1.16 + i * 0.125 + Math.sin(elapsedSec * 1.1 + i * 1.4) * 0.024) * S;
      }
      for (let i = 0; i < craterEmbers.length; i++) {
        const cyc = (elapsedSec * 0.46 + i * 0.2) % 1;
        craterEmbers[i].position.set(
          peakPos.x + Math.sin(elapsedSec * 2.3 + i * 1.9) * 0.13 * S,
          peakBaseY + (1.02 + cyc * 0.4) * S,
          peakPos.z + Math.cos(elapsedSec * 2.0 + i * 1.4) * 0.13 * S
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

  // Shared faceted alpine granite-and-snow material (one material = all alpine crags merge cleanly!)
  const alpineSnowRockMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: mats.darkSlate.map,
        bumpMap: mats.darkSlate.bumpMap,
        bumpScale: 0.02,
        roughness: 0.78,
        metalness: 0.05,
        envMapIntensity: 0.3,
        flatShading: true,
      }),
      'stone'
    )
  );

  // Rich cobalt-sapphire-blue slate roof material for the Eyrie's fairytale spires
  const arrynBlueRoofMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshPhysicalMaterial({
        color: 0x3264b5,
        map: mats.slateShingle.map,
        bumpMap: mats.slateShingle.bumpMap,
        bumpScale: 0.026,
        roughness: 0.44,
        metalness: 0.12,
        clearcoat: 0.38,
        clearcoatRoughness: 0.28,
        envMapIntensity: 0.34,
      }),
      'stone'
    )
  );

  // --- Sunlit Alpine Olive-Meadow Foothill Swells (matching Concept Sheet 08 top-left — ZERO white snow disk!) ---
  // Mountain peaks rise organically out of unified olive-sage alpine grass (#9EA97E) with crisp snow high on ridges!
  const alpineFoothillMat = tracker.trackMat(
    applyPainterlyStyle(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: mats.meadowEmerald.map,
        bumpMap: mats.meadowEmerald.bumpMap,
        bumpScale: 0.014,
        roughness: 0.84,
        metalness: 0.02,
        envMapIntensity: 0.26,
      }),
      'terrain'
    )
  );
  for (const [sx, sz, rT, rB, sh, seed] of [
    [-0.1, 0.24, 0.28, 0.56, 0.085, 'ey_foot_mid'],
    [-0.64, 0.28, 0.22, 0.42, 0.09, 'ey_foot_sw'],
    [0.64, 0.24, 0.22, 0.42, 0.085, 'ey_foot_se'],
  ] as const) {
    const sy = yAt(sx * S, sz * S);
    const swell = createSmoothMound(
      rT * S,
      rB * S,
      sh * S,
      10,
      2,
      0.014 * S,
      seed,
      alpineFoothillMat,
      tracker
    );
    applyPainterlyVertexGradient(swell.geometry, {
      topHex: 0xa4b282,
      midHex: 0x9ea97e,
      botHex: 0x8b9970,
      seed: sx * 11 + sz * 17,
    });
    swell.position.set(sx * S, sy + sh * 0.24 * S, sz * S);
    group.add(swell);
  }

  // --- Dramatic Steep Faceted Alpine Granite-and-Snow Peaks of Giant's Lance ---
  const eastPeakPos = { x: 0.26 * S, z: -0.34 * S };
  const eastBaseY = yAt(eastPeakPos.x, eastPeakPos.z);
  const eastPeakH = 0.88 * S;

  const eastShadow = createContactShadow(0.76 * S, 0.5, tracker);
  eastShadow.position.set(eastPeakPos.x, eastBaseY + 0.005 * S, eastPeakPos.z);
  group.add(eastShadow);

  // Citadel summit massif (`rTop = 0.30 S` cleanly cradles the Eyrie palace with 0% overhang!)
  const eastNeedle = createSnowCappedCrag(
    0.3 * S,
    0.7 * S,
    eastPeakH,
    9,
    4,
    0.044 * S,
    'eyrie_east_massif',
    0.46,
    alpineSnowRockMat,
    tracker,
    5
  );
  eastNeedle.position.set(eastPeakPos.x, eastBaseY + eastPeakH * 0.46, eastPeakPos.z);
  group.add(eastNeedle);

  // Dramatic Western Sharp Alpine Peak across the snowy pass (matching Concept 05 #3 left peak!)
  const westPeakPos = { x: -0.56 * S, z: -0.28 * S };
  const westBaseY = yAt(westPeakPos.x, westPeakPos.z);
  const westPeakH = 0.96 * S;

  const westShadow = createContactShadow(0.66 * S, 0.5, tracker);
  westShadow.position.set(westPeakPos.x, westBaseY + 0.005 * S, westPeakPos.z);
  group.add(westShadow);

  const westNeedle = createSnowCappedCrag(
    0.055 * S,
    0.62 * S,
    westPeakH,
    8,
    4,
    0.055 * S,
    'eyrie_west_crest',
    0.42,
    alpineSnowRockMat,
    tracker,
    4
  );
  westNeedle.position.set(westPeakPos.x, westBaseY + westPeakH * 0.46, westPeakPos.z);
  group.add(westNeedle);

  // Western Sky-Gate Shoulder Crag supporting the vaulted stone sky-bridge's western bastion
  const gateShoulderPos = { x: -0.36 * S, z: -0.22 * S };
  const gateShoulderY = yAt(gateShoulderPos.x, gateShoulderPos.z);
  const gateShoulderH = 0.68 * S;
  const gateShoulder = createSnowCappedCrag(
    0.155 * S,
    0.42 * S,
    gateShoulderH,
    7,
    3,
    0.032 * S,
    'eyrie_sky_shoulder',
    0.48,
    alpineSnowRockMat,
    tracker,
    4
  );
  gateShoulder.position.set(
    gateShoulderPos.x,
    gateShoulderY + gateShoulderH * 0.46,
    gateShoulderPos.z
  );
  group.add(gateShoulder);

  // Rear Towering Giant's Lance Needle Spire soaring majestically behind the Eyrie
  const lanceBaseY = yAt(-0.12 * S, -0.84 * S);
  const lanceSpire = createSnowCappedCrag(
    0.025 * S,
    0.52 * S,
    1.34 * S,
    8,
    5,
    0.058 * S,
    'giants_lance_needle',
    0.38,
    alpineSnowRockMat,
    tracker,
    5
  );
  lanceSpire.position.set(-0.12 * S, lanceBaseY + 0.64 * S, -0.84 * S);
  group.add(lanceSpire);

  // Flanking Faceted Alpine Ridge Buttresses tapering smoothly inside r <= 1.05 S into alpine meadow!
  for (const [fx, fz, rT, rB, fh, seed, snowStart] of [
    [-0.88, -0.18, 0.06, 0.4, 0.54, 'ey_ridge_w', 0.48],
    [0.86, -0.32, 0.06, 0.4, 0.58, 'ey_ridge_e', 0.48],
    [0.5, -0.82, 0.05, 0.36, 0.74, 'ey_ridge_ne', 0.44],
    [-0.62, -0.8, 0.05, 0.36, 0.68, 'ey_ridge_nw', 0.44],
    [0.86, 0.12, 0.07, 0.32, 0.32, 'ey_ridge_ese', 0.54],
    [-0.84, 0.24, 0.07, 0.3, 0.28, 'ey_ridge_wsw', 0.54],
  ] as const) {
    const fy = yAt(fx * S, fz * S);
    const buttress = createSnowCappedCrag(
      rT * S,
      rB * S,
      fh * S,
      6,
      3,
      0.042 * S,
      seed,
      snowStart,
      alpineSnowRockMat,
      tracker,
      4
    );
    buttress.position.set(fx * S, fy + fh * 0.45 * S, fz * S);
    group.add(buttress);
  }

  // --- Soaring Delicate Multi-Spire White-Marble Eyrie Palace with Cobalt-Blue Slate Roofs ---
  // Seated deeply (-0.11 S) inside `eastNeedle` summit crown (`rTop = 0.30 S`) for 0% overhang!
  const eastSummitY = eastBaseY + eastPeakH * 0.94;
  const eyrieY = eastSummitY + 0.045 * S;
  const eyrieGroup = new THREE.Group();
  eyrieGroup.position.set(eastPeakPos.x, eyrieY, eastPeakPos.z);
  group.add(eyrieGroup);

  // Sculpted white-marble terraced citadel substructure & slender cliff buttresses
  const citadelPlinth = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.215 * S, 0.255 * S, 0.21 * S, 16)),
    mats.carraraMarble
  );
  citadelPlinth.position.y = -0.075 * S;
  eyrieGroup.add(citadelPlinth);
  addTowerCrenellations(eyrieGroup, tracker, 0.216 * S, 0.03 * S, 12, mats.carraraMarble, S);

  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2 + 0.32;
    const buttress = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.02 * S, 0.042 * S, 0.21 * S, 6)),
      mats.carraraMarble
    );
    buttress.position.set(Math.cos(ba) * 0.215 * S, -0.085 * S, Math.sin(ba) * 0.215 * S);
    eyrieGroup.add(buttress);
  }

  // Fairytale Gothic White-Marble High Hall Wing with Steep Cobalt-Blue Pitched Roof
  const palaceHall = shadowMesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.24 * S, 0.22 * S, 0.14 * S)),
    mats.carraraMarble
  );
  palaceHall.position.set(0.01 * S, 0.12 * S, 0.01 * S);
  eyrieGroup.add(palaceHall);

  const palaceRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.145 * S, 0.14 * S, 4)),
    arrynBlueRoofMat
  );
  palaceRoof.rotation.y = Math.PI / 4;
  palaceRoof.scale.set(1.22, 1, 0.72);
  palaceRoof.position.set(0.01 * S, 0.295 * S, 0.01 * S);
  eyrieGroup.add(palaceRoof);

  // 7 Delicate Slender White-Marble Eyrie Spires with Tall Cobalt-Blue Conical Roofs & Silver Finials
  const spireFinialGeo = tracker.trackGeo(new THREE.ConeGeometry(0.01 * S, 0.065 * S, 5));
  const towerSpecs = [
    { x: 0.0, z: -0.02, r: 0.072, h: 0.45, spireH: 0.24, hasWin: true },
    { x: -0.115, z: 0.055, r: 0.048, h: 0.31, spireH: 0.17, hasWin: true },
    { x: 0.118, z: 0.048, r: 0.05, h: 0.34, spireH: 0.18, hasWin: true },
    { x: -0.092, z: -0.088, r: 0.046, h: 0.36, spireH: 0.19, hasWin: false },
    { x: 0.095, z: -0.085, r: 0.048, h: 0.3, spireH: 0.16, hasWin: false },
    { x: -0.01, z: 0.118, r: 0.044, h: 0.24, spireH: 0.14, hasWin: true },
    { x: 0.015, z: -0.122, r: 0.045, h: 0.29, spireH: 0.16, hasWin: false },
  ] as const;

  for (let idx = 0; idx < towerSpecs.length; idx++) {
    const t = towerSpecs[idx];
    const shaft = shadowMesh(
      tracker.trackGeo(new THREE.CylinderGeometry(t.r * 0.88 * S, t.r * 1.02 * S, (t.h + 0.04) * S, 12)),
      mats.carraraMarble
    );
    shaft.position.set(t.x * S, (t.h * 0.5 - 0.01) * S, t.z * S);
    eyrieGroup.add(shaft);

    if (idx === 0) {
      addTowerCrenellations(eyrieGroup, tracker, t.r * 0.96 * S, (t.h + 0.01) * S, 8, mats.carraraMarble, S);
    }

    const coneRoof = shadowMesh(
      tracker.trackGeo(new THREE.ConeGeometry(t.r * 1.18 * S, t.spireH * S, 12)),
      arrynBlueRoofMat
    );
    coneRoof.position.set(t.x * S, (t.h + 0.01 + t.spireH * 0.5) * S, t.z * S);
    eyrieGroup.add(coneRoof);

    const needle = shadowMesh(spireFinialGeo, mats.silverSteel);
    needle.position.set(t.x * S, (t.h + 0.01 + t.spireH + 0.028) * S, t.z * S);
    eyrieGroup.add(needle);

    if (t.hasWin) {
      addArchedWindow(
        eyrieGroup,
        tracker,
        t.x * S,
        t.h * 0.6 * S,
        (t.z + t.r * 0.96) * S,
        0,
        (idx === 0 ? 0.026 : 0.02) * S,
        (idx === 0 ? 0.064 : 0.046) * S,
        mats.carraraMarble,
        mats.warmLantern
      );
    }
  }
  // Glowing amber lancet windows along the High Hall facade
  for (const wx of [-0.045, 0.055]) {
    addArchedWindow(
      eyrieGroup,
      tracker,
      wx * S,
      0.13 * S,
      0.084 * S,
      0,
      0.024 * S,
      0.056 * S,
      mats.carraraMarble,
      mats.warmLantern
    );
  }

  // Western Sky-Gate Marble Bastion Tower anchored solidly into `gateShoulder`
  const gateSummitY = gateShoulderY + gateShoulderH * 0.92;
  const westGateTower = shadowMesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.068 * S, 0.088 * S, 0.28 * S, 12)),
    mats.carraraMarble
  );
  westGateTower.position.set(gateShoulderPos.x, gateSummitY + 0.06 * S, gateShoulderPos.z);
  group.add(westGateTower);

  const westGateRoof = shadowMesh(
    tracker.trackGeo(new THREE.ConeGeometry(0.084 * S, 0.16 * S, 12)),
    arrynBlueRoofMat
  );
  westGateRoof.position.set(gateShoulderPos.x, gateSummitY + 0.28 * S, gateShoulderPos.z);
  group.add(westGateRoof);

  addArchedWindow(
    group,
    tracker,
    gateShoulderPos.x,
    gateSummitY + 0.1 * S,
    gateShoulderPos.z + 0.076 * S,
    0,
    0.022 * S,
    0.046 * S,
    mats.carraraMarble,
    mats.warmLantern
  );

  // --- Vaulted White-Marble Stone Sky-Bridge spanning the Snowy Chasm ---
  const pStart = new THREE.Vector3(
    gateShoulderPos.x + 0.04 * S,
    gateSummitY + 0.04 * S,
    gateShoulderPos.z + 0.01 * S
  );
  const pEnd = new THREE.Vector3(
    eastPeakPos.x - 0.17 * S,
    eyrieY - 0.01 * S,
    eastPeakPos.z + 0.04 * S
  );
  const pMid = pStart.clone().add(pEnd).multiplyScalar(0.5);
  pMid.y += 0.055 * S;

  const bridgeCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
  const skyBridgeDeck = buildCurvedStoneViaductDeck(
    bridgeCurve,
    12,
    0.044 * S,
    0.026 * S,
    0.024 * S,
    0.012 * S,
    mats.carraraMarble,
    mats.carraraMarble,
    tracker
  );
  group.add(skyBridgeDeck);

  // Sculpted vaulted marble arch rib springing beneath the sky-bridge
  const vaultMid = pStart.clone().add(pEnd).multiplyScalar(0.5);
  const vaultSpan = pStart.distanceTo(pEnd);
  const vaultRot = Math.atan2(-(pEnd.z - pStart.z), pEnd.x - pStart.x);
  addSculptedArchGate(
    group,
    tracker,
    vaultMid.x,
    Math.min(pStart.y, pEnd.y) - 0.125 * S,
    vaultMid.z,
    vaultRot,
    vaultSpan * 0.94,
    0.155 * S,
    0.068 * S,
    mats.carraraMarble,
    false
  );

  // --- Lush Alpine Ghibli Fir Groves (Concept Sheet 08 top-left: green foothill pines + snow-dusted upper shoulder firs!) ---
  // Grouped naturally along W/SW & E/SE foothills (0 in plaque box!)
  for (const [px, pz, sc, dark, snowy] of [
    // Western alpine foothill fir grove
    [-1.1, 0.18, 0.78, true, false],
    [-0.9, 0.46, 0.84, false, false],
    [-0.68, 0.7, 0.72, true, false],
    [-1.04, -0.54, 0.76, true, true],
    // Eastern alpine foothill fir grove
    [1.06, 0.18, 0.78, true, false],
    [0.88, 0.46, 0.84, false, false],
    [0.66, 0.74, 0.72, true, false],
    [1.0, -0.58, 0.76, true, true],
  ] as const) {
    addPineTree(group, tracker, px * S, yAt(px * S, pz * S), pz * S, sc * S, {
      snowCapped: snowy,
      foliageMat: dark ? mats.pineDark : mats.pineEmerald,
    });
  }

  // Exposed Sculpted Metallic Vale Iron Ore Outcrops & Mossy Alpine Granite Boulders
  const rawOre = new THREE.DodecahedronGeometry(0.062 * S, 0);
  const ironOreGeo = tracker.trackGeo(
    displaceGeometry(rawOre, 0.014 * S, 16, 'eyrie_vale_iron', { faceted: true })
  );
  for (const [ox, oz] of [
    [-0.62, 0.18],
    [0.6, 0.14],
    [0.3, 0.52],
    [-0.4, 0.62],
  ] as const) {
    const seam = shadowMesh(ironOreGeo, mats.silverSteel);
    seam.scale.set(1.25, 0.72, 0.9);
    seam.position.set(ox * S, yAt(ox * S, oz * S) + 0.028 * S, oz * S);
    seam.rotation.set(ox, oz * 2, ox * 0.5);
    group.add(seam);
  }
  addBoulderCluster(group, tracker, -0.44 * S, yAt(-0.44 * S, 0.84 * S), 0.84 * S, mats.northernGranite, [
    0.09 * S,
    0.058 * S,
  ]);
  addBoulderCluster(group, tracker, 0.48 * S, yAt(0.48 * S, 0.6 * S), 0.6 * S, mats.northernGranite, [
    0.088 * S,
    0.056 * S,
  ]);

  // Soaring White Arryn Falcon with swept curved wings circling high above Giant's Lance!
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
        -0.42 * S + Math.sin(a) * r * 0.75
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
