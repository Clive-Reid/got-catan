/**
 * Tactile 3D Wafer-Thin Porcelain & Satin-Bronze Number Token Medallion (`tokenMedallion.ts`)
 * - Calm-luxury Apple heirloom design (#78): sleek wafer-thin warm alabaster porcelain
 *   chess-tile coin (`0.355 R`) resting neatly on a minimal whisper-thin satin-bronze collar
 *   (no chunky tall barrel!) in the foreground presentation pocket.
 * - High-DPI 512x512 CanvasTexture with razor-crisp dark slate `#1E293B` serif numerals,
 *   refined deep burgundy-crimson `#B91C1C` for high-probability 6 and 8, exact probability
 *   pips (1..5), delicate hairline bezel, and whisper-subtle vector resource sigil watermark.
 */

import * as THREE from 'three';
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
    producingProgress: number
  ): void;
}

function drawResourceWatermark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  resource: ResourceType | null
): void {
  if (!resource) return;
  ctx.save();
  ctx.translate(cx, cy - 10);
  ctx.strokeStyle = 'rgba(107, 84, 54, 0.045)';
  ctx.fillStyle = 'rgba(107, 84, 54, 0.025)';
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (resource) {
    case 'lumber': {
      // Three-tiered northern conifer silhouette
      ctx.beginPath();
      ctx.moveTo(0, -112);
      ctx.lineTo(54, -44);
      ctx.lineTo(26, -44);
      ctx.lineTo(76, 18);
      ctx.lineTo(38, 18);
      ctx.lineTo(90, 80);
      ctx.lineTo(-90, 80);
      ctx.lineTo(-38, 18);
      ctx.lineTo(-76, 18);
      ctx.lineTo(-26, -44);
      ctx.lineTo(-54, -44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-14, 80, 28, 34);
      break;
    }
    case 'wool': {
      // Fluffy fleece cloud / heraldic wool emblem
      const circles = [
        [0, -48, 46],
        [-48, -14, 42],
        [48, -14, 42],
        [-52, 36, 40],
        [52, 36, 40],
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
      // Golden wheat stalk & symmetrical kernels
      ctx.beginPath();
      ctx.moveTo(0, 105);
      ctx.lineTo(0, -95);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const y = 45 - i * 36;
        for (const side of [-1, 1] as const) {
          ctx.beginPath();
          ctx.ellipse(
            side * 30,
            y,
            24,
            12,
            side * -0.58,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }
    case 'brick': {
      // Coursed masonry bricks emblem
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
      // Faceted dragonglass / iron crystal cluster
      const shards = [
        [
          [0, -108],
          [34, -28],
          [22, 86],
          [-22, 86],
          [-34, -28],
        ],
        [
          [-68, -42],
          [-32, -8],
          [-24, 86],
          [-78, 86],
        ],
        [
          [68, -42],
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

const medallionTextureCache = new Map<string, THREE.CanvasTexture>();
let cachedBronzeHighMat: THREE.MeshStandardMaterial | null = null;
let cachedBronzeStdMat: THREE.MeshStandardMaterial | null = null;

function getSharedSatinBronzeMat(isHighProb: boolean): THREE.MeshStandardMaterial {
  if (isHighProb) {
    if (!cachedBronzeHighMat) {
      cachedBronzeHighMat = new THREE.MeshStandardMaterial({
        color: 0xb59763,
        metalness: 0.76,
        roughness: 0.36,
      });
    }
    return cachedBronzeHighMat;
  }
  if (!cachedBronzeStdMat) {
    cachedBronzeStdMat = new THREE.MeshStandardMaterial({
      color: 0xa18b64,
      metalness: 0.76,
      roughness: 0.36,
    });
  }
  return cachedBronzeStdMat;
}

function getMedallionCanvasTexture(
  numberToken: number,
  pips: number,
  resource: ResourceType | null,
  tokenLetter?: string | null
): THREE.Texture | null {
  if (typeof document === 'undefined') return null;

  const cacheKey = `${numberToken}:${resource ?? 'none'}:${tokenLetter ?? ''}`;
  const cached = medallionTextureCache.get(cacheKey);
  if (cached) return cached;

  // Razor-sharp 512x512 globally cached matte parchment canvas for 1:1 2x Retina display crispness (#190)
  const size = 512;
  const pixelSize = 512;
  const canvas = document.createElement('canvas');
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const isHighProb = numberToken === 6 || numberToken === 8;

  // 1. Zero-glare warm antique parchment face (#DFD3BC center -> #CCBFA4 edge — never blows out white! #167)
  const ivoryGrad = ctx.createRadialGradient(
    cx - 20,
    cy - 24,
    24,
    cx,
    cy,
    size * 0.5
  );
  ivoryGrad.addColorStop(0, '#DFD3BC');
  ivoryGrad.addColorStop(0.62, '#D6C9AF');
  ivoryGrad.addColorStop(1, '#CCBFA4');
  ctx.fillStyle = ivoryGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Crisp dark antique-bronze double bezel ring (#6B5436 regular / #7F1D1D rich crimson 6 & 8)
  ctx.strokeStyle = isHighProb ? '#7F1D1D' : '#6B5436';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.462, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isHighProb
    ? 'rgba(127, 29, 29, 0.44)'
    : 'rgba(107, 84, 54, 0.46)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.426, 0, Math.PI * 2);
  ctx.stroke();

  // Four subtle cardinal watch-dial micro-dots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const rDot = size * 0.426;
    ctx.fillStyle = isHighProb
      ? 'rgba(127, 29, 29, 0.65)'
      : 'rgba(107, 84, 54, 0.68)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rDot, cy + Math.sin(a) * rDot, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Whisper-quiet Resource Sigil Watermark (alpha 0.045 — zero distraction behind numerals)
  drawResourceWatermark(ctx, cx, cy, resource);

  // 4. Optional classical Catan spiral letter (A-R) delicately engraved at top
  if (tokenLetter) {
    ctx.fillStyle = isHighProb
      ? 'rgba(153, 27, 27, 0.72)'
      : 'rgba(30, 41, 59, 0.66)';
    ctx.font = '800 32px Cinzel, "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tokenLetter, cx, cy - 166);
  }

  // 5. Bold High-Contrast Serif Numeral (#991B1B rich crimson for 6/8, #0F172A deep obsidian-navy for others)
  const inkColor = isHighProb ? '#991B1B' : '#0F172A';
  const numeralText = String(numberToken);
  const fontSize = numeralText.length >= 2 ? 232 : 258;
  ctx.save();
  ctx.font = `900 ${fontSize}px Cinzel, "Cormorant Garamond", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = isHighProb
    ? 'rgba(69, 10, 10, 0.48)'
    : 'rgba(15, 23, 42, 0.42)';
  ctx.strokeText(numeralText, cx, cy - 14);
  ctx.fillStyle = inkColor;
  ctx.fillText(numeralText, cx, cy - 14);
  ctx.restore();

  // 6. Bold Crisp Probability Pips (• to •••••) for instant full-board 37-hex readability
  const pipCount = Math.max(1, Math.min(5, pips));
  const pipRadius = isHighProb ? 21 : 18.5;
  const pipSpacing = isHighProb ? 49 : 46;
  const startX = cx - ((pipCount - 1) * pipSpacing) / 2;
  const pipY = cy + 132;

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
  medallionTextureCache.set(cacheKey, tex);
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
  tracker: DisposableTracker
): TokenMedallionHandle | null {
  if (numberToken === null || numberToken === undefined) {
    return null;
  }

  const scaleFactor = hexRadius / 2.2;
  const coinRadius = 0.388 * scaleFactor;
  const pips = pipsInput && pipsInput > 0 ? pipsInput : getTokenPips(numberToken);
  const isHighProb = numberToken === 6 || numberToken === 8;

  // Positioned cleanly in the front-south foreground pocket:
  // - Trimmed 0.355R radius preserves 100% full-board legibility while giving the diorama generous breathing room
  // - Minimal wafer-thin satin champagne-bronze mount (NO thick chunky barrel underneath!)
  // - Clean air gap from The Night King Statue at hex center (0, y, 0) & SE/SW roads/vertices
  const anchorGroup = new THREE.Group();
  anchorGroup.name = `TokenMedallion_${hexId}_${numberToken}`;
  const baseZ = hexRadius * 0.485;
  anchorGroup.position.set(0, terrainTopY, baseZ);

  // Globally shared satin oxidized champagne-bronze bezel material (2 shared materials across all 37 hexes!)
  const satinBronzeMat = getSharedSatinBronzeMat(isHighProb);

  // Soft ground contact shadow decal grounding the wafer-thin tile organically onto the terrain
  const shadowDecal = createContactShadow(coinRadius * 1.18, 0.36, tracker);
  shadowDecal.position.y = 0.004;
  shadowDecal.userData.hexId = hexId;
  anchorGroup.add(shadowDecal);

  // 1. Minimal Whisper-Thin Satin-Bronze Collar Base (only 0.028 tall — replaces chunky tall barrel!)
  const brassCollar = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(
        coinRadius * 0.68,
        coinRadius * 0.82,
        0.028,
        32
      )
    ),
    satinBronzeMat,
    false,
    true
  );
  brassCollar.position.y = 0.014;
  brassCollar.userData.hexId = hexId;
  anchorGroup.add(brassCollar);

  // 2. Wafer-Thin Matte Parchment Chess-Tile Coin (sleek 0.030 thin profile, gentle 8 deg south tilt, zero front-lip clip!)
  const coinRig = new THREE.Group();
  const restCoinY = 0.102;
  coinRig.position.y = restCoinY;
  coinRig.rotation.x = 0.14;
  anchorGroup.add(coinRig);

  // Slim recessed satin-bronze tilt foot connecting coin seamlessly to the thin collar (completely hidden in silhouette)
  const cradleFoot = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(
        coinRadius * 0.46,
        coinRadius * 0.58,
        0.07,
        28
      )
    ),
    satinBronzeMat,
    false,
    true
  );
  cradleFoot.position.y = -0.05;
  cradleFoot.userData.hexId = hexId;
  coinRig.add(cradleFoot);

  // Wafer-thin chamfered satin-bronze coin rim (0.030 height — half the old thickness!)
  const coinBody = shadowMesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(
        coinRadius * 1.015,
        coinRadius * 1.045,
        0.03,
        36
      )
    ),
    satinBronzeMat,
    true,
    true
  );
  coinBody.userData.hexId = hexId;
  coinRig.add(coinBody);

  const bezelTorus = shadowMesh(
    tracker.trackGeo(new THREE.TorusGeometry(coinRadius * 1.0, 0.012, 10, 36)),
    satinBronzeMat,
    false,
    true
  );
  bezelTorus.rotation.x = Math.PI / 2;
  bezelTorus.position.y = 0.015;
  bezelTorus.userData.hexId = hexId;
  coinRig.add(bezelTorus);

  // Globally cached 384x384 Zero-Glare Matte Ceramic/Parchment Face Disc (never blows out under overhead light! #167)
  const faceTex = getMedallionCanvasTexture(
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

  const faceDisc = shadowMesh(
    tracker.trackGeo(new THREE.CircleGeometry(coinRadius * 0.982, 36)),
    faceMat,
    false,
    true
  );
  faceDisc.rotation.x = -Math.PI / 2;
  faceDisc.position.y = 0.018;
  faceDisc.userData.hexId = hexId;
  coinRig.add(faceDisc);

  // 3. Robbed Frost Glaze Veil over the Medallion Face (dims & freezes token when Night King robs tile)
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
  const frostVeil = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(coinRadius * 0.99, 28)),
    frostVeilMat
  );
  frostVeil.rotation.x = -Math.PI / 2;
  frostVeil.position.y = 0.021;
  frostVeil.visible = false;
  frostVeil.userData.hexId = hexId;
  coinRig.add(frostVeil);

  return {
    group: anchorGroup,
    update(
      elapsedSec: number,
      robbedProgress: number,
      producingProgress: number
    ) {
      // Buoyant celebration hover-bounce & warm glow when tile produces resources on dice roll
      if (producingProgress > 0.01) {
        const bounce =
          Math.abs(Math.sin(elapsedSec * 7.2)) * 0.075 * producingProgress;
        coinRig.position.y = restCoinY + bounce;
        const s = 1 + 0.08 * producingProgress;
        coinRig.scale.setScalar(s);
        faceMat.emissiveIntensity = producingProgress * 0.55;
      } else {
        coinRig.position.y = restCoinY;
        coinRig.scale.setScalar(1);
      }

      // Dim & frost-glaze the medallion when robbed by The Night King
      if (robbedProgress > 0.01) {
        frostVeil.visible = true;
        frostVeilMat.opacity = robbedProgress * 0.64;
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
