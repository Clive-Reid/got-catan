/**
 * Museum-Grade Front-Rim Engraved Antique-Bronze Number Plaque (`tokenMedallion.ts`)
 * - Petite cartographic burnished-bronze escutcheon nameplate (`0.62 × 0.39 × 0.036 S`,
 *   tilted 22° / `0.38 rad`) seated flush on a slim tapered antique-bronze rim-hugging
 *   cradle lip along the front-south inner limestone rim ledge (`x = 0, z = +0.715 R`).
 * - Leaves 100% of the sculpted diorama interior (`z <= 1.35`) completely unobstructed,
 *   while guaranteeing >= 0.43 clearance from the south Settlement/City vertex & SE/SW roads.
 * - Globally cached 512×320 zero-glare matte antique-vellum `CanvasTexture` with double
 *   hand-inked bronze/ruby frame, oversized extra-bold Cinzel/Georgia serif numerals
 *   (~62% plaque height), crisp centered probability pips (1..5), and whisper-quiet
 *   corner resource micro-watermark (0.05 alpha).
 * - Per-plaque lightweight materials (sharing cached geometries & textures, 0 transmission)
 *   enable smooth per-hex auto-fade (`tokenOpacity` 0..1) on close-up zoom, Hex Inspect,
 *   and Pure Diorama mode with 0 draw calls when hidden and 0 sorting glitches when opaque.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTokenPips, ResourceType } from '../../../shared';
import {
  createContactShadow,
  DisposableTracker,
  shadowMesh,
} from './materials';

export interface TokenMedallionHandle {
  group: THREE.Group;
  update(
    elapsedSec: number,
    robbedProgress: number,
    producingProgress: number,
    tokenOpacity?: number
  ): void;
}

const PLAQUE_TILT_RAD = 0.38; // ~21.8° gallery-plaque reading angle toward viewer

interface CachedPlaqueGeometries {
  bronzeFrameGeo: THREE.BufferGeometry;
  inkEdgeGeo: THREE.BufferGeometry;
  rivetsGeo: THREE.BufferGeometry;
  cradleGeo: THREE.BufferGeometry;
  waystoneGeo: THREE.BufferGeometry;
  waystoneMossGeo: THREE.BufferGeometry;
  faceGeo: THREE.BufferGeometry;
  frostVeilGeo: THREE.BufferGeometry;
  restPlaqueY: number;
}

const plaqueGeoCache = new Map<string, CachedPlaqueGeometries>();
const plaqueTextureCache = new Map<string, THREE.CanvasTexture>();

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number
): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  // Counter-clockwise trace for outward +Z extrude / +Y rotated normals
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function getSharedPlaqueGeometries(
  hexRadius: number
): CachedPlaqueGeometries {
  const key = hexRadius.toFixed(4);
  const cached = plaqueGeoCache.get(key);
  if (cached) return cached;

  const S = hexRadius / 2.2;
  const outerW = 0.62 * S;
  const outerD = 0.39 * S;
  const restPlaqueY = 0.054 * S;

  // 1. Chamfered Rounded-Bevel Burnished Antique-Bronze Escutcheon Body
  // Total bounds including bevel: exact 0.620 S × 0.390 S × 0.036 S
  const bevelSize = 0.009 * S;
  const bevelThickness = 0.007 * S;
  const coreDepth = 0.022 * S;
  const frameShape = createRoundedRectShape(
    outerW - bevelSize * 2,
    outerD - bevelSize * 2,
    0.04 * S
  );
  const bronzeFrameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  bronzeFrameGeo.translate(0, 0, -coreDepth / 2);
  bronzeFrameGeo.rotateX(-Math.PI / 2);
  bronzeFrameGeo.computeVertexNormals();

  // 2. Subtle Dark-Sepia Hand-Inked Outer Bevel Outline Collar
  const edgeBevelSize = 0.006 * S;
  const edgeBevelThickness = 0.0035 * S;
  const edgeDepth = 0.011 * S;
  const edgeShape = createRoundedRectShape(
    outerW + 0.008 * S - edgeBevelSize * 2,
    outerD + 0.008 * S - edgeBevelSize * 2,
    0.044 * S
  );
  const inkEdgeGeo = new THREE.ExtrudeGeometry(edgeShape, {
    depth: edgeDepth,
    bevelEnabled: true,
    bevelThickness: edgeBevelThickness,
    bevelSize: edgeBevelSize,
    bevelSegments: 1,
    curveSegments: 8,
  });
  inkEdgeGeo.translate(0, 0, -edgeDepth / 2);
  inkEdgeGeo.rotateX(-Math.PI / 2);
  inkEdgeGeo.translate(0, -0.007 * S, 0);
  inkEdgeGeo.computeVertexNormals();

  // 3. Four Tiny Corner Brass Rivet Studs (merged into 1 single draw call!)
  const rivetRadius = 0.0105 * S;
  const baseDome = new THREE.SphereGeometry(
    rivetRadius,
    10,
    6,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.56
  );
  baseDome.scale(1, 0.56, 1);
  const rivetPositions: ReadonlyArray<readonly [number, number]> = [
    [-0.285 * S, -0.128 * S],
    [0.285 * S, -0.128 * S],
    [-0.285 * S, 0.128 * S],
    [0.285 * S, 0.128 * S],
  ];
  const rivetParts: THREE.BufferGeometry[] = [];
  for (const [rx, rz] of rivetPositions) {
    const part = baseDome.clone();
    part.translate(rx, 0.0176 * S, rz);
    rivetParts.push(part);
  }
  baseDome.dispose();
  const mergedRivets = mergeGeometries(rivetParts, false);
  for (const p of rivetParts) p.dispose();
  const rivetsGeo = mergedRivets ?? new THREE.BufferGeometry();

  // 4. Slim Tapered Antique-Bronze Rim-Hugging Lectern Cradle Lip
  // Sloped top matches exact 22° underside of tilted plaque; bottom embeds seamlessly into rim ledge.
  const sinT = Math.sin(PLAQUE_TILT_RAD);
  const cosT = Math.cos(PLAQUE_TILT_RAD);
  const localUnderY = -0.014 * S;
  const backLocalZ = -0.155 * S;
  const frontLocalZ = 0.142 * S;
  const zTopBack = backLocalZ * cosT + localUnderY * sinT;
  const yTopBack = restPlaqueY - backLocalZ * sinT + localUnderY * cosT;
  const zTopFront = frontLocalZ * cosT + localUnderY * sinT;
  const yTopFront = restPlaqueY - frontLocalZ * sinT + localUnderY * cosT;
  const yBot = -0.06 * S;
  const zBotBack = -0.138 * S;
  const zBotFront = 0.15 * S;

  const cradleProfile = new THREE.Shape();
  // CCW in (u = worldZ, v = worldY)
  cradleProfile.moveTo(zBotBack, yBot);
  cradleProfile.lineTo(zBotFront, yBot);
  cradleProfile.lineTo(zTopFront, yTopFront);
  cradleProfile.lineTo(zTopBack, yTopBack);
  cradleProfile.closePath();

  const cradleWidth = 0.46 * S;
  const cradleGeo = new THREE.ExtrudeGeometry(cradleProfile, {
    depth: cradleWidth,
    bevelEnabled: true,
    bevelThickness: 0.008 * S,
    bevelSize: 0.006 * S,
    bevelSegments: 1,
  });
  cradleGeo.translate(0, 0, -cradleWidth / 2);
  // Right-handed rotateY(-PI/2): (u, v, w) -> (-w, v, u) so shape X becomes world +Z
  cradleGeo.rotateY(-Math.PI / 2);
  cradleGeo.computeVertexNormals();

  // 4B. Weathered Mossy Limestone Waystone Base Wedge nestled organically into seamless grass/snow/sand (#332)
  const waystoneShape = createRoundedRectShape(0.56 * S, 0.34 * S, 0.085 * S);
  const waystoneGeo = new THREE.ExtrudeGeometry(waystoneShape, {
    depth: 0.044 * S,
    bevelEnabled: true,
    bevelThickness: 0.014 * S,
    bevelSize: 0.022 * S,
    bevelSegments: 2,
    curveSegments: 6,
  });
  waystoneGeo.rotateX(-Math.PI / 2);
  waystoneGeo.translate(0, -0.052 * S, 0.008 * S);
  waystoneGeo.computeVertexNormals();

  // Tiny soft moss cushion hugging the shaded rear-left stone shoulder of the waystone
  const mossParts: THREE.BufferGeometry[] = [];
  for (const [mx, my, mz, rx, ry, rz] of [
    [-0.22 * S, 0.008 * S, -0.105 * S, 0.068 * S, 0.024 * S, 0.048 * S],
    [0.21 * S, 0.006 * S, -0.095 * S, 0.056 * S, 0.02 * S, 0.042 * S],
  ] as const) {
    const tuft = new THREE.SphereGeometry(1, 8, 6);
    tuft.scale(rx, ry, rz);
    tuft.translate(mx, my, mz);
    mossParts.push(tuft);
  }
  const mergedMoss = mergeGeometries(mossParts, false);
  for (const mp of mossParts) mp.dispose();
  const waystoneMossGeo = mergedMoss ?? new THREE.BufferGeometry();

  // 5. Matte Antique-Vellum Nameplate Face (exact 1.600:1 aspect ratio matching 512×320!)
  const innerW = 0.536 * S;
  const innerD = 0.335 * S;
  const faceShape = createRoundedRectShape(innerW, innerD, 0.026 * S);
  const faceGeo = new THREE.ShapeGeometry(faceShape, 6);
  const posAttr = faceGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvArr[i * 2] = (px + innerW / 2) / innerW;
    uvArr[i * 2 + 1] = (py + innerD / 2) / innerD;
  }
  faceGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  faceGeo.rotateX(-Math.PI / 2);
  faceGeo.computeVertexNormals();

  // 6. Winter Frost Glaze Veil matching inset face
  const frostShape = createRoundedRectShape(
    innerW + 0.006 * S,
    innerD + 0.006 * S,
    0.027 * S
  );
  const frostVeilGeo = new THREE.ShapeGeometry(frostShape, 6);
  frostVeilGeo.rotateX(-Math.PI / 2);
  frostVeilGeo.computeVertexNormals();

  const result: CachedPlaqueGeometries = {
    bronzeFrameGeo,
    inkEdgeGeo,
    rivetsGeo,
    cradleGeo,
    waystoneGeo,
    waystoneMossGeo,
    faceGeo,
    frostVeilGeo,
    restPlaqueY,
  };
  plaqueGeoCache.set(key, result);
  return result;
}

function drawCornerResourceMicroWatermark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  resource: ResourceType | null
): void {
  if (!resource) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.28, 0.28);
  // Whisper-quiet 0.05 alpha micro-watermark — authentic cartographic detail without cluttering numerals
  ctx.strokeStyle = 'rgba(107, 84, 54, 0.055)';
  ctx.fillStyle = 'rgba(107, 84, 54, 0.045)';
  ctx.lineWidth = 6.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (resource) {
    case 'lumber': {
      ctx.beginPath();
      ctx.moveTo(0, -108);
      ctx.lineTo(54, -40);
      ctx.lineTo(26, -40);
      ctx.lineTo(76, 20);
      ctx.lineTo(38, 20);
      ctx.lineTo(88, 80);
      ctx.lineTo(-88, 80);
      ctx.lineTo(-38, 20);
      ctx.lineTo(-76, 20);
      ctx.lineTo(-26, -40);
      ctx.lineTo(-54, -40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-15, 80, 30, 34);
      break;
    }
    case 'wool': {
      const circles = [
        [0, -46, 46],
        [-48, -12, 42],
        [48, -12, 42],
        [-50, 36, 40],
        [50, 36, 40],
        [0, 48, 46],
      ] as const;
      ctx.beginPath();
      for (const [ox, oy, r] of circles) {
        ctx.moveTo(ox + r, oy);
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'grain': {
      ctx.beginPath();
      ctx.moveTo(0, 102);
      ctx.lineTo(0, -94);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const y = 44 - i * 36;
        for (const side of [-1, 1] as const) {
          ctx.beginPath();
          ctx.ellipse(side * 30, y, 24, 12, side * -0.58, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }
    case 'brick': {
      const rows = [
        { y: -56, bricks: [[-74, 68], [6, 68]] },
        { y: -12, bricks: [[-92, 56], [-28, 56], [36, 56]] },
        { y: 32, bricks: [[-74, 68], [6, 68]] },
      ];
      for (const row of rows) {
        for (const [bx, bw] of row.bricks) {
          ctx.beginPath();
          ctx.roundRect(bx, row.y, bw, 34, 6);
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }
    case 'ore': {
      const shards = [
        [
          [0, -106],
          [34, -28],
          [22, 86],
          [-22, 86],
          [-34, -28],
        ],
        [
          [-68, -40],
          [-32, -8],
          [-24, 86],
          [-78, 86],
        ],
        [
          [68, -40],
          [78, 86],
          [24, 86],
          [32, -8],
        ],
      ] as const;
      for (const poly of shards) {
        ctx.beginPath();
        poly.forEach(([px, py], idx) => {
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

function getPlaqueCanvasTexture(
  numberToken: number,
  pips: number,
  resource: ResourceType | null,
  tokenLetter?: string | null
): THREE.Texture | null {
  if (typeof document === 'undefined') return null;

  const cacheKey = `rim_plaque_v1:${numberToken}:${resource ?? 'none'}:${tokenLetter ?? ''}`;
  const cached = plaqueTextureCache.get(cacheKey);
  if (cached) return cached;

  // Globally cached 512×320 zero-glare matte antique-vellum nameplate canvas
  const width = 512;
  const height = 320;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = width / 2;
  const cy = height / 2;
  const isHighProb = numberToken === 6 || numberToken === 8;

  // 1. Zero-glare warm antique vellum parchment (#DFD3BC center -> #CCBEA3 edge)
  const vellumGrad = ctx.createRadialGradient(
    cx - 24,
    cy - 22,
    24,
    cx,
    cy,
    width * 0.56
  );
  vellumGrad.addColorStop(0, '#DFD3BC');
  vellumGrad.addColorStop(0.62, '#D6C9AF');
  vellumGrad.addColorStop(1, '#CCBEA3');
  ctx.fillStyle = vellumGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle warm edge patina wash (hand-inked cartographic museum plate feel)
  const patinaGrad = ctx.createLinearGradient(0, 0, 0, height);
  patinaGrad.addColorStop(0, 'rgba(107, 84, 54, 0.05)');
  patinaGrad.addColorStop(0.5, 'rgba(107, 84, 54, 0.0)');
  patinaGrad.addColorStop(1, 'rgba(84, 62, 38, 0.08)');
  ctx.fillStyle = patinaGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Fine Hand-Inked Double Antique-Bronze Inner Frame (#6B5436 standard / #8B1E1E ruby for 6 & 8)
  const frameStroke = isHighProb ? '#8B1E1E' : '#6B5436';
  const innerStroke = isHighProb
    ? 'rgba(139, 30, 30, 0.48)'
    : 'rgba(107, 84, 54, 0.48)';

  ctx.strokeStyle = frameStroke;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.roundRect(14, 14, width - 28, height - 28, 22);
  ctx.stroke();

  ctx.strokeStyle = innerStroke;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(26, 26, width - 52, height - 52, 15);
  ctx.stroke();

  // Four delicate corner engraved diamond accents
  const cornerPts = [
    [39, 39],
    [width - 39, 39],
    [39, height - 39],
    [width - 39, height - 39],
  ] as const;
  ctx.fillStyle = isHighProb
    ? 'rgba(139, 30, 30, 0.58)'
    : 'rgba(107, 84, 54, 0.58)';
  for (const [dx, dy] of cornerPts) {
    ctx.beginPath();
    ctx.moveTo(dx, dy - 5);
    ctx.lineTo(dx + 5, dy);
    ctx.lineTo(dx, dy + 5);
    ctx.lineTo(dx - 5, dy);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Whisper-quiet corner resource micro-watermark (0.05 alpha, top-right corner clear of numerals)
  drawCornerResourceMicroWatermark(ctx, width - 68, 72, resource);

  // 4. Optional subtle Catan spiral letter (A-R) tucked neatly in top-left corner
  if (tokenLetter) {
    ctx.fillStyle = isHighProb
      ? 'rgba(139, 30, 30, 0.56)'
      : 'rgba(59, 43, 30, 0.52)';
    ctx.font = '800 28px Cinzel, "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tokenLetter, 68, 66);
  }

  // 5. Extra-Bold Oversized Cinzel/Georgia Serif Numeral (~62% of plaque height for full-board 37-hex legibility!)
  const inkColor = isHighProb ? '#8B1E1E' : '#131A26';
  const numeralText = String(numberToken);
  const fontSize = numeralText.length >= 2 ? 192 : 208;
  ctx.save();
  ctx.font = `900 ${fontSize}px Cinzel, "Cormorant Garamond", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = isHighProb
    ? 'rgba(72, 12, 12, 0.45)'
    : 'rgba(19, 26, 38, 0.36)';
  ctx.strokeText(numeralText, cx, 134);
  ctx.fillStyle = inkColor;
  ctx.fillText(numeralText, cx, 134);
  ctx.restore();

  // 6. Crisp Centered Probability Pips (• to •••••) tucked cleanly underneath numeral
  const pipCount = Math.max(1, Math.min(5, pips));
  const pipRadius = isHighProb ? 15.5 : 13.8;
  const pipSpacing = isHighProb ? 43 : 40;
  const startX = cx - ((pipCount - 1) * pipSpacing) / 2;
  const pipY = 252;

  for (let i = 0; i < pipCount; i++) {
    const px = startX + i * pipSpacing;
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    ctx.arc(px, pipY, pipRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData = { ...(tex.userData || {}), sharpText: true };
  tex.needsUpdate = true;
  plaqueTextureCache.set(cacheKey, tex);
  return tex;
}

export function createTokenMedallion(
  hexId: string,
  numberToken: number | null,
  pipsInput: number | undefined,
  resource: ResourceType | null,
  tokenLetter: string | null | undefined,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker,
  sampleTerrainY?: (x: number, z: number) => number
): TokenMedallionHandle | null {
  if (numberToken === null || numberToken === undefined) {
    return null;
  }

  const S = hexRadius / 2.2;
  const pips =
    pipsInput && pipsInput > 0 ? pipsInput : getTokenPips(numberToken);
  const isHighProb = numberToken === 6 || numberToken === 8;

  const geos = getSharedPlaqueGeometries(hexRadius);
  const baseZ = hexRadius * 0.715;

  // Compute exact flush rim mount elevation across the plaque footprint so neither front bevel
  // nor back edge ever clips terrain or floats over sloped rims across all 37 hexes.
  const sampleY = sampleTerrainY ?? (() => terrainTopY);
  const yCenter = sampleY(0, baseZ);
  const yFront = Math.max(
    sampleY(0, baseZ + 0.17 * S),
    sampleY(-0.24 * S, baseZ + 0.14 * S),
    sampleY(0.24 * S, baseZ + 0.14 * S)
  );
  const yBack = Math.max(
    sampleY(0, baseZ - 0.16 * S),
    sampleY(-0.24 * S, baseZ - 0.14 * S),
    sampleY(0.24 * S, baseZ - 0.14 * S)
  );

  // Front bottom edge offset in local anchor Y = restPlaqueY - (0.195*sin(0.38) + 0.018*cos(0.38)) * S ≈ restPlaqueY - 0.089*S
  const frontDropY =
    (0.195 * Math.sin(PLAQUE_TILT_RAD) + 0.018 * Math.cos(PLAQUE_TILT_RAD)) * S;
  const backBottomY =
    geos.restPlaqueY +
    (0.195 * Math.sin(PLAQUE_TILT_RAD) - 0.018 * Math.cos(PLAQUE_TILT_RAD)) * S;
  const minFromCenter = Math.max(terrainTopY, yCenter) + 0.012 * S;
  const minFromFront = yFront + 0.012 * S + frontDropY - geos.restPlaqueY;
  const minFromBack = yBack + 0.008 * S - backBottomY;
  const mountY = Math.max(minFromCenter, minFromFront, minFromBack);

  const anchorGroup = new THREE.Group();
  anchorGroup.name = `TokenMedallion_${hexId}_${numberToken}`;
  anchorGroup.position.set(0, mountY, baseZ);

  // Smooth fade & recess container (scales & recesses softly during zoom/inspect/Pure Mode transitions)
  const fadeRig = new THREE.Group();
  fadeRig.name = `TokenFadeRig_${hexId}`;
  anchorGroup.add(fadeRig);

  // Per-plaque lightweight materials (sharing cached textures & geometries; 0 transmission > 0)
  // Isolated per hex so fading one hovered/inspected hex never affects neighboring hexes!
  const bronzeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: isHighProb ? 0xb59155 : 0x9c8358,
      metalness: 0.76,
      roughness: 0.36,
      emissive: isHighProb ? 0x5c3610 : 0x3b2c12,
      emissiveIntensity: 0.0,
      envMapIntensity: 0.92,
    })
  );

  const rivetMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: isHighProb ? 0xd4b26c : 0xc0a36b,
      metalness: 0.82,
      roughness: 0.28,
      envMapIntensity: 0.95,
    })
  );

  const inkEdgeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2a1e,
      metalness: 0.24,
      roughness: 0.72,
      envMapIntensity: 0.35,
    })
  );

  const faceTex = getPlaqueCanvasTexture(
    numberToken,
    pips,
    resource,
    tokenLetter
  );

  const faceMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex,
      emissive: isHighProb ? 0x6b1212 : 0x3b2d13,
      emissiveIntensity: 0.0,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.14,
    })
  );

  const waystoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbcb4a2,
      metalness: 0.02,
      roughness: 0.9,
      envMapIntensity: 0.24,
    })
  );

  const waystoneMossMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f9258,
      metalness: 0.0,
      roughness: 0.92,
      envMapIntensity: 0.22,
    })
  );

  const solidMats: THREE.MeshStandardMaterial[] = [
    bronzeMat,
    rivetMat,
    inkEdgeMat,
    faceMat,
    waystoneMat,
    waystoneMossMat,
  ];

  // Soft oval ground contact shadow seated directly on the actual terrain surface under the cradle
  const baseShadowOpacity = 0.32;
  const shadowDecal = createContactShadow(0.27 * S, baseShadowOpacity, tracker);
  // Clone material per plaque so scaling opacity during fade NEVER mutates global contactShadowMatCache!
  const shadowDecalMat = tracker.trackMat(
    (shadowDecal.material as THREE.MeshBasicMaterial).clone()
  );
  shadowDecalMat.opacity = baseShadowOpacity;
  shadowDecal.material = shadowDecalMat;
  shadowDecal.scale.set(1.24, 0.76, 1);
  shadowDecal.position.y = Math.max(-0.045 * S, yCenter - mountY + 0.004 * S);
  shadowDecal.userData.hexId = hexId;
  fadeRig.add(shadowDecal);

  // 1. Weathered Mossy Limestone Waystone Base + Slim Tapered Antique-Bronze Cradle Lip (#332)
  const waystoneMesh = shadowMesh(geos.waystoneGeo, waystoneMat, true, true);
  waystoneMesh.userData.hexId = hexId;
  fadeRig.add(waystoneMesh);

  const waystoneMossMesh = shadowMesh(
    geos.waystoneMossGeo,
    waystoneMossMat,
    false,
    true
  );
  waystoneMossMesh.userData.hexId = hexId;
  fadeRig.add(waystoneMossMesh);

  const cradleMesh = shadowMesh(geos.cradleGeo, bronzeMat, false, true);
  cradleMesh.userData.hexId = hexId;
  fadeRig.add(cradleMesh);

  // 2. Tilted Engraved Antique-Bronze Escutcheon Plaque (22° gallery angle toward viewer)
  const plaqueRig = new THREE.Group();
  plaqueRig.position.y = geos.restPlaqueY;
  plaqueRig.rotation.x = PLAQUE_TILT_RAD;
  fadeRig.add(plaqueRig);

  const inkEdgeMesh = shadowMesh(geos.inkEdgeGeo, inkEdgeMat, false, true);
  inkEdgeMesh.userData.hexId = hexId;
  plaqueRig.add(inkEdgeMesh);

  const bronzeFrameMesh = shadowMesh(geos.bronzeFrameGeo, bronzeMat, true, true);
  bronzeFrameMesh.userData.hexId = hexId;
  plaqueRig.add(bronzeFrameMesh);

  const rivetsMesh = shadowMesh(geos.rivetsGeo, rivetMat, false, true);
  rivetsMesh.userData.hexId = hexId;
  plaqueRig.add(rivetsMesh);

  const faceMesh = shadowMesh(geos.faceGeo, faceMat, false, true);
  faceMesh.position.y = 0.0195 * S;
  faceMesh.userData.hexId = hexId;
  plaqueRig.add(faceMesh);

  // 3. Robbed Winter Frost Glaze Veil (dims & freezes plaque when The Night King robs tile)
  const frostVeilMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x385975,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const frostVeil = new THREE.Mesh(geos.frostVeilGeo, frostVeilMat);
  frostVeil.position.y = 0.022 * S;
  frostVeil.visible = false;
  frostVeil.userData.hexId = hexId;
  plaqueRig.add(frostVeil);

  return {
    group: anchorGroup,
    update(
      elapsedSec: number,
      robbedProgress: number,
      producingProgress: number,
      tokenOpacity = 1
    ) {
      const clampedOpacity = THREE.MathUtils.clamp(tokenOpacity, 0, 1);

      // 0 draw calls in Pure Diorama / fully-faded inspect state
      if (clampedOpacity <= 0.02) {
        anchorGroup.visible = false;
        return;
      }
      anchorGroup.visible = true;

      // Keep solid opaque rendering (>= 0.98) for zero WebGL transparency sorting glitches
      const isOpaque = clampedOpacity >= 0.98;
      const effectiveOpacity = isOpaque ? 1.0 : clampedOpacity;

      for (let i = 0; i < solidMats.length; i++) {
        const m = solidMats[i];
        if (m.transparent !== !isOpaque) {
          m.transparent = !isOpaque;
          m.depthWrite = isOpaque;
        }
        m.opacity = effectiveOpacity;
      }
      shadowDecalMat.opacity = baseShadowOpacity * effectiveOpacity;

      // Gentle scale dip (0.90..1.00) & subtle vertical rim recess while fading
      const fadeScale = isOpaque ? 1.0 : 0.9 + 0.1 * effectiveOpacity;
      const fadeRecessY = isOpaque
        ? 0.0
        : -0.024 * S * (1 - effectiveOpacity);
      fadeRig.scale.setScalar(fadeScale);
      fadeRig.position.y = fadeRecessY;

      // Buoyant celebration hover-bounce & warm golden glow when tile produces resources
      if (producingProgress > 0.01) {
        const bounce =
          Math.abs(Math.sin(elapsedSec * 7.2)) *
          0.068 *
          S *
          producingProgress;
        plaqueRig.position.y = geos.restPlaqueY + bounce;
        const s = 1 + 0.085 * producingProgress;
        plaqueRig.scale.setScalar(s);
        faceMat.emissiveIntensity = producingProgress * 0.55;
        bronzeMat.emissiveIntensity = producingProgress * 0.42;
      } else {
        plaqueRig.position.y = geos.restPlaqueY;
        plaqueRig.scale.setScalar(1);
        bronzeMat.emissiveIntensity = 0.0;
      }

      // Dim & frost-glaze the nameplate when robbed by The Night King
      if (robbedProgress > 0.01) {
        frostVeil.visible = true;
        frostVeilMat.opacity = robbedProgress * 0.64 * effectiveOpacity;
        const dim = 1 - robbedProgress * 0.48;
        faceMat.color.setRGB(dim * 0.85, dim * 0.93, Math.min(1, dim * 1.08));
        if (producingProgress <= 0.01) {
          faceMat.emissiveIntensity = 0.0;
        }
      } else {
        frostVeil.visible = false;
        faceMat.color.setRGB(1, 1, 1);
        if (producingProgress <= 0.01) {
          faceMat.emissiveIntensity = 0.0;
        }
      }
    },
  };
}
