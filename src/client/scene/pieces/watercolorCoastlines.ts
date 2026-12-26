import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyPainterlyPieceShader } from './housePieces';

export interface SurroundingContinentsHandle {
  group: THREE.Group;
  setTheme(isNight: boolean): void;
  update(elapsedSec: number): void;
  dispose(): void;
}

// Globally cached 512x512 hand-painted watercolor meadow/cliff/paper texture (seamless, ~1 MB VRAM)
let cachedWatercolorCoastTexture: THREE.CanvasTexture | null = null;

function getWatercolorCoastTexture(): THREE.CanvasTexture {
  if (cachedWatercolorCoastTexture) return cachedWatercolorCoastTexture;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // 1. Luminous warm cold-press cotton paper base (keeps vertex colors bright & watercolor-clean!)
    ctx.fillStyle = '#F6F1E4';
    ctx.fillRect(0, 0, size, size);

    // Deterministic PRNG for seamless repeatable painterly brushwork
    let seed = 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const stampWrapped = (draw: (ox: number, oy: number) => void) => {
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          draw(ox, oy);
        }
      }
    };

    // 2. Cold-press Arches watercolor paper tooth (fine warm/cool cotton fibers)
    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 2 + rand() * 8;
      const h = 1 + rand() * 2.4;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 252, 244, 0.22)' : 'rgba(176, 160, 132, 0.08)';
      ctx.fillRect(x, y, w, h);
    }

    // 3. Broad wet-on-wet watercolor pigment blooms with authentic darkened drying rims!
    const bloomPalettes: Array<[string, string]> = [
      ['rgba(218, 232, 190, 0.16)', 'rgba(170, 194, 140, 0.24)'], // dappled sage wash
      ['rgba(244, 234, 198, 0.18)', 'rgba(208, 188, 144, 0.22)'], // sunlit golden parchment
      ['rgba(198, 220, 174, 0.15)', 'rgba(146, 174, 124, 0.23)'], // mossy emerald bloom
      ['rgba(250, 244, 224, 0.22)', 'rgba(222, 210, 182, 0.18)'], // warm cream highlight
      ['rgba(226, 214, 184, 0.15)', 'rgba(168, 148, 116, 0.22)'], // pale limestone ochre wash
      ['rgba(210, 224, 172, 0.16)', 'rgba(164, 184, 118, 0.22)'], // chartreuse meadow glow
    ];
    for (let i = 0; i < 145; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 20 + rand() * 54;
      const ry = 14 + rand() * 40;
      const rot = rand() * Math.PI;
      const [innerCol, rimCol] = bloomPalettes[i % bloomPalettes.length];
      stampWrapped((ox, oy) => {
        if (x + ox + rx < -4 || x + ox - rx > size + 4 || y + oy + ry < -4 || y + oy - ry > size + 4) {
          return;
        }
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.scale(1, ry / rx);
        const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        grad.addColorStop(0.0, innerCol);
        grad.addColorStop(0.74, innerCol);
        grad.addColorStop(0.94, rimCol);
        grad.addColorStop(1.0, 'rgba(246, 241, 228, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    // 4. Painterly botanical meadow dabs & watercolor pigment granulation
    for (let i = 0; i < 480; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 2.2 + rand() * 7.5;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(112, 140, 82, 0.16)'
          : i % 4 === 1
            ? 'rgba(252, 245, 218, 0.20)'
            : i % 4 === 2
              ? 'rgba(148, 122, 82, 0.13)'
              : 'rgba(182, 198, 122, 0.15)';
      stampWrapped((ox, oy) => {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) return;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 5. Hand-inked sepia topographic contour hatching & limestone cliff strata lines (atlas ink!)
    ctx.lineCap = 'round';
    for (let i = 0; i < 165; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const clusterCount = 2 + (i % 3);
      const baseAng = -0.28 + rand() * 0.56;
      const len = 7 + rand() * 16;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(84, 62, 40, 0.20)' : 'rgba(104, 82, 56, 0.14)';
      ctx.lineWidth = i % 3 === 0 ? 1.35 : 1.0;
      stampWrapped((ox, oy) => {
        if (x + ox < -24 || x + ox > size + 24 || y + oy < -24 || y + oy > size + 24) return;
        for (let k = 0; k < clusterCount; k++) {
          const sx = x + ox + k * 2.8;
          const sy = y + oy + k * 3.2;
          const l = len * (1 - k * 0.18);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(
            sx + Math.cos(baseAng) * l * 0.5,
            sy + Math.sin(baseAng) * l * 0.5 - 1.4,
            sx + Math.cos(baseAng) * l,
            sy + Math.sin(baseAng) * l
          );
          ctx.stroke();
        }
      });
    }

    // 6. Delicate grass-tuft & pebble stipple flecks for tactile miniature scale
    ctx.strokeStyle = 'rgba(72, 92, 52, 0.16)';
    ctx.lineWidth = 1.05;
    for (let i = 0; i < 180; i++) {
      const x = rand() * size;
      const y = rand() * size;
      stampWrapped((ox, oy) => {
        if (x + ox < -8 || x + ox > size + 8 || y + oy < -8 || y + oy > size + 8) return;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox - 2.2, y + oy - 4.5);
        ctx.moveTo(x + ox + 1.4, y + oy);
        ctx.lineTo(x + ox + 3.2, y + oy - 4.2);
        ctx.stroke();
      });
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedWatercolorCoastTexture = tex;
  return tex;
}

// Lightweight contour-hugging antique-atlas shoreline ripple shader (1 draw call, 0 textures!)
const COAST_SHORE_VERT = /* glsl */ `
  attribute float aDist;
  varying float vDist;
  varying vec3 vWorldPos;

  void main() {
    vDist = aDist;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const COAST_SHORE_FRAG = /* glsl */ `
  precision mediump float;

  uniform float uTime;
  uniform vec3 uShoalColor;
  uniform vec3 uRippleColor;
  uniform vec3 uInkColor;
  uniform float uShoalAlpha;
  uniform float uRippleAlpha;

  varying float vDist;
  varying vec3 vWorldPos;

  void main() {
    // Silky organic hand-drawn fountain-pen contour wobble
    float wobble =
      0.025 * sin(vWorldPos.x * 0.56 + vWorldPos.z * 0.46 + uTime * 0.72) +
      0.013 * cos(vWorldPos.z * 1.1 - vWorldPos.x * 0.86 - uTime * 0.54) +
      0.007 * sin(vWorldPos.x * 1.9 - vWorldPos.z * 1.6);
    float d = vDist + wobble;

    // Soft luminous pale-aqua watercolor shallow cove shoal wash hugging every bay & islet
    float shoalOuter = smoothstep(-1.48, -0.05, d);
    float shoalInner = 1.0 - smoothstep(0.01, 0.14, d);
    float shoalMask = shoalOuter * shoalInner;
    float coveGlow = smoothstep(-0.6, -0.02, d) * shoalInner;

    // Delicate hand-inked breath along the outer ripples so lines feel naturally hand-painted
    float breath1 = 0.86 + 0.14 * sin(vWorldPos.x * 0.85 + vWorldPos.z * 1.05);
    float breath2 = 0.76 + 0.24 * cos(vWorldPos.x * 1.2 - vWorldPos.z * 0.85 + 1.2);
    float breath3 = 0.64 + 0.36 * sin(vWorldPos.x * 1.4 + vWorldPos.z * 1.28 - 0.7);

    // 3 feather-fine antique-atlas concentric watercolor shoreline ripples (matching ui_concept_02!)
    float r1 = (1.0 - smoothstep(0.0, 0.032, abs(d + 0.13))) * breath1;
    float r2 = (1.0 - smoothstep(0.0, 0.028, abs(d + 0.44))) * 0.64 * breath2;
    float r3 = (1.0 - smoothstep(0.0, 0.025, abs(d + 0.82))) * 0.36 * breath3;
    float rippleLine = clamp(max(r1, max(r2, r3)), 0.0, 1.0);

    // Crisp warm-sepia pen-and-ink shoreline contour right at water's edge (d ≈ 0.0)
    float shoreInk = (1.0 - smoothstep(0.0, 0.038, abs(d - 0.008))) * 0.74;

    vec3 col = uShoalColor;
    float alpha = (shoalMask * 0.72 + coveGlow * 0.42) * uShoalAlpha;

    col = mix(col, uRippleColor, rippleLine * 0.94);
    alpha = max(alpha, rippleLine * uRippleAlpha);

    col = mix(col, uInkColor, shoreInk * 0.92);
    alpha = max(alpha, shoreInk * 0.68);

    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Smooth polynomial minimum — strictly obeys smin(a, b, k) <= min(a, b) with zero sharp corners! */
function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Smooth polynomial maximum — organically blends continental lobes into continuous sweeping coasts! */
function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

interface LandLobe {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rot: number;
  seed: number;
  wobbleAmp: number;
}

/** Signed distance inside a smoothly warped organic landmass lobe (+inland, -sea). */
function evalOrganicLobe(x: number, z: number, l: LandLobe): number {
  const dx = x - l.cx;
  const dz = z - l.cz;
  const c = Math.cos(-l.rot);
  const s = Math.sin(-l.rot);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const ang = Math.atan2(lz, lx);
  const wobble =
    1.0 +
    l.wobbleAmp *
      (0.55 * Math.sin(ang * 3.0 + l.seed) +
        0.3 * Math.cos(ang * 5.0 - l.seed * 1.37) +
        0.15 * Math.sin(ang * 7.0 + l.seed * 2.1));
  const normR = Math.hypot(lx / (l.rx * wobble), lz / (l.rz * wobble));
  return (1.0 - normR) * Math.min(l.rx, l.rz);
}

// Fully enclosed, domain-warped organic Westeros Mainland Peninsula (ZERO straight box edges in 360°!)
const WESTEROS_LOBES: readonly LandLobe[] = [
  // Far-NW tapering headland cape (curves organically across Lobby upper-left with clean channel past N-NW islet!)
  { cx: -23.0, cz: -20.6, rx: 9.2, rz: 6.2, rot: 0.44, seed: 1.7, wobbleAmp: 0.15 },
  // NW Crownlands / Dragonstone-facing broad rolling hills
  { cx: -27.2, cz: -12.4, rx: 10.6, rz: 9.2, rot: 0.18, seed: 3.1, wobbleAmp: 0.15 },
  // Central-West lush rolling woodland coast
  { cx: -28.2, cz: -1.4, rx: 10.4, rz: 9.8, rot: -0.1, seed: 4.8, wobbleAmp: 0.15 },
  // SW Stormlands tapering coastal headland
  { cx: -27.0, cz: 8.6, rx: 9.0, rz: 7.2, rot: -0.34, seed: 6.3, wobbleAmp: 0.15 },
];

// Fully enclosed, domain-warped organic Essos Golden Capes Peninsula (ZERO straight box edges in 360°!)
const ESSOS_LOBES: readonly LandLobe[] = [
  // Far-NE Braavosi outer cape curving organically with clean sea channel past N-NE islet!
  { cx: 23.4, cz: -19.8, rx: 8.8, rz: 6.0, rot: -0.4, seed: 2.3, wobbleAmp: 0.15 },
  // NE Pentoshi golden headland massif
  { cx: 27.4, cz: -11.2, rx: 10.4, rz: 8.8, rot: -0.18, seed: 5.2, wobbleAmp: 0.15 },
  // Central-East sunlit Mediterranean plains & capes
  { cx: 28.4, cz: -0.6, rx: 10.2, rz: 9.6, rot: 0.12, seed: 7.5, wobbleAmp: 0.15 },
  // SE Disputed Lands tapering southern peninsula
  { cx: 26.8, cz: 8.4, rx: 8.8, rz: 6.6, rot: 0.34, seed: 8.9, wobbleAmp: 0.15 },
];

interface IsletSpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rot: number;
  seed: number;
  essos: boolean;
  heightBoost: number;
}

const STEPSTONES_ISLETS: readonly IsletSpec[] = [
  // SW Tarth Channel Islet (r = 20.0, prominent bottom-left in gameplay, clean open channel from Westeros!)
  { cx: -15.4, cz: 13.0, rx: 2.42, rz: 1.7, rot: -0.4, seed: 1.2, essos: false, heightBoost: 0.78 },
  // S-SW Sunstone Reef (r = 19.2)
  { cx: -8.6, cz: 17.2, rx: 2.08, rz: 1.46, rot: 0.28, seed: 2.5, essos: false, heightBoost: 0.66 },
  // S-SE Grey Gallows Islet (r = 19.2)
  { cx: 8.8, cz: 17.1, rx: 2.04, rz: 1.42, rot: -0.22, seed: 3.7, essos: true, heightBoost: 0.66 },
  // SE Bloodstone Crag (r = 20.1, prominent bottom-right in BOTH Lobby & Gameplay!)
  { cx: 15.6, cz: 12.9, rx: 2.48, rz: 1.74, rot: 0.36, seed: 4.9, essos: true, heightBoost: 0.84 },
  // N-NW Shivering Sea Outcrop (r = 19.3, crisp open sea channel from NW Westeros headland!)
  { cx: -7.9, cz: -17.6, rx: 2.08, rz: 1.44, rot: 0.18, seed: 6.1, essos: false, heightBoost: 0.74 },
  // N-NE Braavosi Sea Stack (r = 19.5, crisp open sea channel from NE Essos cape!)
  { cx: 8.5, cz: -17.5, rx: 1.88, rz: 1.32, rot: -0.35, seed: 7.4, essos: true, heightBoost: 0.72 },
  // Picturesque tiny offshore rocky skerries in clean open water (zero mainland ripple pinch, >= +8.0 clearance!)
  { cx: -15.4, cz: -15.2, rx: 0.72, rz: 0.54, rot: 0.36, seed: 8.8, essos: false, heightBoost: 0.46 },
  { cx: 15.8, cz: -14.6, rx: 0.7, rz: 0.52, rot: -0.42, seed: 9.6, essos: true, heightBoost: 0.44 },
];

// Sheltered sandy village coves (calm wide sunlit golden sandy beaches where villages & jetties nestle!)
const SHELTERED_BAYS: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: -19.2, z: -10.2, r: 4.0 }, // NW Westeros Cove Village Bay
  { x: -19.0, z: 3.2, r: 3.8 },   // West Westeros Bay Village
  { x: 19.4, z: -7.0, r: 4.0 },   // NE Essos Pentoshi Cove
  { x: 19.2, z: 3.8, r: 3.7 },    // SE Essos Cove Hamlet
  { x: -14.7, z: 12.2, r: 1.8 },  // SW Tarth sheltered inner landing
  { x: 14.9, z: 12.1, r: 1.8 },   // SE Bloodstone sheltered inner landing
];

function sampleCliffFactor(x: number, z: number): number {
  const headlandWave =
    0.56 +
    0.34 * Math.sin(z * 0.44 + x * 0.14 + 0.85) +
    0.18 * Math.cos(z * 0.85 - x * 0.24);
  let cliff = Math.max(0, Math.min(1, headlandWave));

  for (let i = 0; i < SHELTERED_BAYS.length; i++) {
    const b = SHELTERED_BAYS[i];
    const d = Math.hypot(x - b.x, z - b.z);
    if (d < b.r) {
      const calm = 1.0 - smoothstep(b.r * 0.35, b.r, d);
      cliff *= 1.0 - calm * 0.92;
    }
  }
  return cliff;
}

/**
 * Continuous 100% closed-contour signed-distance field for Westeros, Essos & Stepstones
 * in normalized `scale = 1.0` coordinates (where refBoardOuterR = 11.45 -> >= +5.10 open sea clearance!).
 * Every landmass tapers organically into smooth scalloped coves & peninsulas well inside [-42, 42] x [-32, 22],
 * eliminating ANY straight rectangular mesh edges from ALL camera angles (Lobby, 4P, 8P, 360° orbit!).
 */
function sampleCoastSdf(x: number, z: number): {
  distInland: number;
  isEssos: boolean;
  heightBoost: number;
} {
  const r = Math.hypot(x, z);
  // Strict circular Narrow Sea channel clear of all 9-12 Harbors + moored ships (+5.10 margin >= +4.8!)
  const channelClear = r - 16.55;

  // Smooth multi-octave organic domain warp -> hand-painted scalloped coves & undulating capes!
  const wx = x + 1.15 * Math.sin(z * 0.24 + 0.5) + 0.52 * Math.cos(z * 0.54 - x * 0.16);
  const wz = z + 0.95 * Math.cos(x * 0.22 - 0.35) + 0.44 * Math.sin(x * 0.48 + z * 0.18);

  // 1. Enclosed West / NW Westeros Mainland Peninsula
  let westerosRaw = -999;
  for (let i = 0; i < WESTEROS_LOBES.length; i++) {
    const d = evalOrganicLobe(wx, wz, WESTEROS_LOBES[i]);
    westerosRaw = i === 0 ? d : smax(westerosRaw, d, 3.6);
  }
  // Smooth open-mouthed crescent cove scoops for our 2 Westeros coastal fishing villages (zero tight pinches!)
  const nwCoveCarve = Math.hypot((x + 15.8) / 1.15, (z + 10.2) / 1.65) - 2.3;
  const westCoveCarve = Math.hypot((x + 16.0) / 1.15, (z - 3.2) / 1.6) - 2.15;
  westerosRaw = smin(westerosRaw, nwCoveCarve, 2.2);
  westerosRaw = smin(westerosRaw, westCoveCarve, 2.1);
  const westerosDist = smin(westerosRaw, channelClear, 1.45);

  // 2. Enclosed East / NE Essos Golden Capes Peninsula
  let essosRaw = -999;
  for (let i = 0; i < ESSOS_LOBES.length; i++) {
    const d = evalOrganicLobe(wx, wz, ESSOS_LOBES[i]);
    essosRaw = i === 0 ? d : smax(essosRaw, d, 3.6);
  }
  // Smooth open-mouthed crescent cove scoops for Pentoshi Bay & SE Essos Harbor Hamlet
  const neCoveCarve = Math.hypot((x - 16.2) / 1.15, (z + 7.0) / 1.6) - 2.25;
  const seCoveCarve = Math.hypot((x - 16.2) / 1.15, (z - 3.8) / 1.55) - 2.1;
  essosRaw = smin(essosRaw, neCoveCarve, 2.2);
  essosRaw = smin(essosRaw, seCoveCarve, 2.1);
  const essosDist = smin(essosRaw, channelClear, 1.45);

  let bestDist = westerosDist;
  let isEssos = false;
  let heightBoost = 1.0;

  if (essosDist > bestDist) {
    bestDist = essosDist;
    isEssos = true;
  }

  // 3. Organic Stepstones Rocky Islets & Offshore Skerries
  for (let i = 0; i < STEPSTONES_ISLETS.length; i++) {
    const isl = STEPSTONES_ISLETS[i];
    const dx = x - isl.cx;
    const dz = z - isl.cz;
    if (Math.abs(dx) > isl.rx + 2.4 || Math.abs(dz) > isl.rz + 2.4) continue;
    const c = Math.cos(-isl.rot);
    const s = Math.sin(-isl.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const ang = Math.atan2(lz, lx);
    const wobble =
      1.0 +
      0.16 * Math.sin(ang * 3.0 + isl.seed) +
      0.09 * Math.cos(ang * 5.0 - isl.seed * 1.4);
    const normR = Math.hypot(lx / (isl.rx * wobble), lz / (isl.rz * wobble));
    const islDist = smin((1.0 - normR) * Math.min(isl.rx, isl.rz), channelClear, 0.75);
    if (islDist > bestDist) {
      bestDist = islDist;
      isEssos = isl.essos;
      heightBoost = isl.heightBoost;
    }
  }

  return { distInland: bestDist, isEssos, heightBoost };
}

function sampleCoastHeight(x: number, z: number, distInland: number, heightBoost: number): number {
  if (distInland <= 0) {
    // Submerge cleanly beneath ocean plane (-0.125) so zero floating gaps ever appear
    return -0.108 + Math.max(-0.24, distInland * 0.36);
  }
  const cliff = sampleCliffFactor(x, z);

  // Sheltered golden sandy cove ramp vs. crisp stepped coastal limestone cliff escarpment!
  const beachRise = 0.16 * smoothstep(0.0, 1.05, distInland);
  const cliffEscarpment =
    cliff *
    (0.56 * smoothstep(0.06, 0.58, distInland) + 0.25 * smoothstep(0.9, 1.6, distInland)) *
    Math.min(1.0, heightBoost * 1.08);
  const uplandRise = (0.94 - cliff * 0.22) * smoothstep(0.95, 5.2, distInland) * heightBoost;

  const rollingHills =
    (0.42 * Math.sin(x * 0.24 + Math.cos(z * 0.21) * 1.35) +
      0.28 * Math.cos(z * 0.3 - Math.sin(x * 0.26) * 1.15) +
      0.14 * Math.sin(x * 0.55 + z * 0.49)) *
    smoothstep(0.8, 3.2, distInland) *
    heightBoost;

  return -0.108 + beachRise + cliffEscarpment + uplandRise + Math.max(-0.08, rollingHills);
}

/**
 * Traces along (dirX, dirZ) starting reliably inland toward the sea to locate the exact
 * shoreline crossing (distInland ≈ 0) for grounding coastal stone harbor jetties!
 */
function findShorelineCrossing(
  anchorX: number,
  anchorZ: number,
  seaDirX: number,
  seaDirZ: number,
  maxDist = 9.0
): { x: number; z: number } | null {
  const len = Math.hypot(seaDirX, seaDirZ) || 1;
  const ux = seaDirX / len;
  const uz = seaDirZ / len;
  // Back up slightly inland if anchor sits near water so we always cross from +inland to -sea
  let sx = anchorX;
  let sz = anchorZ;
  if (sampleCoastSdf(sx, sz).distInland < 0.6) {
    sx -= ux * 2.2;
    sz -= uz * 2.2;
  }
  let prevD = sampleCoastSdf(sx, sz).distInland;
  const step = 0.1;
  for (let t = step; t <= maxDist; t += step) {
    const x = sx + ux * t;
    const z = sz + uz * t;
    const d = sampleCoastSdf(x, z).distInland;
    if (prevD >= 0 && d <= 0) {
      const frac = prevD / Math.max(1e-5, prevD - d);
      const hitT = t - step + frac * step;
      return { x: sx + ux * hitT, z: sz + uz * hitT };
    }
    prevD = d;
  }
  return null;
}

/**
 * Builds lush, organically sculpted hand-painted watercolor continental coastlines & Stepstones islets
 * matching ui_concept_01 & ui_concept_02 (<= 0.85 MB GPU Geo RAM, <= 22k tris, 11 merged draw calls,
 * 0 extra shader keys, ZERO straight rectangular mesh edges in 360°, strict >= +5.0 open-sea clearance!).
 */
export function buildSurroundingContinents(scale: number): SurroundingContinentsHandle {
  const group = new THREE.Group();
  group.name = 'SurroundingWesterosEssosCoastlines';

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  const coastWatercolorTex = getWatercolorCoastTexture();

  // 1. Hand-Painted Watercolor Coastal Terrain Material (512x512 watercolor canvas + smooth vertex colors + sepia ink!)
  const coastTerrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: coastWatercolorTex,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
    })
  );
  applyPainterlyPieceShader(coastTerrainMat, 'stone');

  // 2. Contour-Hugging Antique-Atlas Shoreline Ripple Skirt (1 draw call, 0 textures!)
  const shoreUniforms = {
    uTime: { value: 0 },
    uShoalColor: { value: new THREE.Color(0x82c6d4) },
    uRippleColor: { value: new THREE.Color(0xf6f1e4) },
    uInkColor: { value: new THREE.Color(0x4c3a28) },
    uShoalAlpha: { value: 0.31 },
    uRippleAlpha: { value: 0.62 },
  };
  const shoreRippleMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: COAST_SHORE_VERT,
      fragmentShader: COAST_SHORE_FRAG,
      uniforms: shoreUniforms,
      transparent: true,
      depthWrite: false,
    })
  );

  // 3. 4-Tone Studio Ghibli Watercolor Woodland Foliage + Mossy Boulders + Coastal Village Materials
  const foliageDeepPineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x39663d, roughness: 0.82, metalness: 0.0 })
  );
  const foliageMossySageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5f8c49, roughness: 0.82, metalness: 0.0 })
  );
  const foliageSunlitOliveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8fb050, roughness: 0.82, metalness: 0.0 })
  );
  const foliageAutumnGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc5a248, roughness: 0.81, metalness: 0.0 })
  );
  const boulderRockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9f9986, roughness: 0.86, metalness: 0.02 })
  );
  const timberBarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6d4d34, roughness: 0.86, metalness: 0.0 })
  );
  const archStoneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.78, metalness: 0.02 })
  );
  const roofTerracottaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc86646, roughness: 0.74, metalness: 0.02 })
  );
  const lighthouseBeaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.76,
      roughness: 0.2,
      metalness: 0.0,
    })
  );

  applyPainterlyPieceShader(foliageDeepPineMat, 'enamel');
  applyPainterlyPieceShader(foliageMossySageMat, 'enamel');
  applyPainterlyPieceShader(foliageSunlitOliveMat, 'enamel');
  applyPainterlyPieceShader(foliageAutumnGoldMat, 'enamel');
  applyPainterlyPieceShader(boulderRockMat, 'stone');
  applyPainterlyPieceShader(timberBarkMat, 'stone');
  applyPainterlyPieceShader(archStoneMat, 'stone');
  applyPainterlyPieceShader(roofTerracottaMat, 'enamel');

  // Terraced golden wheat patches nestled near our coastal villages
  const wheatPatches: ReadonlyArray<{ x: number; z: number; rx: number; rz: number; rot: number }> = [
    { x: -23.0, z: -12.0, rx: 2.35, rz: 1.55, rot: 0.28 },
    { x: -23.1, z: 4.9, rx: 2.25, rz: 1.45, rot: -0.22 },
    { x: 23.0, z: -8.9, rx: 2.35, rz: 1.5, rot: -0.32 },
    { x: 22.9, z: 5.2, rx: 2.15, rz: 1.38, rot: 0.24 },
  ];

  // =========================================================================
  // UNIFIED SINGLE NON-OVERLAPPING HEIGHTFIELD GRID (ZERO SEAMS, ZERO CUT EDGES!)
  // Every landmass & shore ripple sits strictly inside [-45, 45] x [-35.5, 22.5] (0 boundary touches!).
  // =========================================================================
  const xMin = -45.0;
  const xMax = 45.0;
  const zMin = -35.5;
  const zMax = 22.5;
  const step = 0.92;
  const nx = Math.round((xMax - xMin) / step);
  const nz = Math.round((zMax - zMin) / step);
  const dx = (xMax - xMin) / nx;
  const dz = (zMax - zMin) / nz;

  const gridDist = new Float32Array((nx + 1) * (nz + 1));
  const gridH = new Float32Array((nx + 1) * (nz + 1));
  const gridEssos = new Uint8Array((nx + 1) * (nz + 1));
  const terrainVertMap = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const shoreVertMap = new Int32Array((nx + 1) * (nz + 1)).fill(-1);

  for (let iz = 0; iz <= nz; iz++) {
    const z = zMin + iz * dz;
    for (let ix = 0; ix <= nx; ix++) {
      const x = xMin + ix * dx;
      const idx = iz * (nx + 1) + ix;
      const s = sampleCoastSdf(x, z);
      gridDist[idx] = s.distInland;
      gridEssos[idx] = s.isEssos ? 1 : 0;
      gridH[idx] = sampleCoastHeight(x, z, s.distInland, s.heightBoost);
    }
  }

  const terrainPos: number[] = [];
  const terrainUv: number[] = [];
  const terrainCol: number[] = [];
  const terrainIdx: number[] = [];
  const shorePos: number[] = [];
  const shoreDist: number[] = [];
  const shoreIdx: number[] = [];

  const tmpCol = new THREE.Color();
  const colShoreInk = new THREE.Color(0xb89c72);
  const colBeachSun = new THREE.Color(0xf7e7be);
  const colLimestoneLight = new THREE.Color(0xefe3c8);
  const colLimestoneMid = new THREE.Color(0xd2bf9a);
  const colCliffCrevice = new THREE.Color(0x9e845f);
  const colEssosSandstone = new THREE.Color(0xe8c78d);
  const colMeadowDeep = new THREE.Color(0x7ca456);
  const colMeadowMid = new THREE.Color(0x9cc06b);
  const colMeadowSun = new THREE.Color(0xc5d584);
  const colEssosMeadow = new THREE.Color(0xa6bb68);
  const colWheatLight = new THREE.Color(0xecd17a);
  const colWheatFurrow = new THREE.Color(0xcfa852);
  const colRoadCenter = new THREE.Color(0xe5cda0);
  const colRoadEdge = new THREE.Color(0xb99a6a);

  const getOrAddTerrainVert = (ix: number, iz: number): number => {
    const gIdx = iz * (nx + 1) + ix;
    if (terrainVertMap[gIdx] >= 0) return terrainVertMap[gIdx];
    const vIndex = terrainPos.length / 3;
    terrainVertMap[gIdx] = vIndex;

    const x = xMin + ix * dx;
    const z = zMin + iz * dz;
    const h = gridH[gIdx];
    const d = gridDist[gIdx];
    const isEssos = gridEssos[gIdx] === 1;
    const cliffFactor = sampleCliffFactor(x, z);

    // Finite-difference slope for crisp coastal limestone/ochre cliff escarpments!
    const hL = gridH[iz * (nx + 1) + Math.max(0, ix - 1)];
    const hR = gridH[iz * (nx + 1) + Math.min(nx, ix + 1)];
    const hD = gridH[Math.max(0, iz - 1) * (nx + 1) + ix];
    const hU = gridH[Math.min(nz, iz + 1) * (nx + 1) + ix];
    const slope = Math.hypot((hR - hL) / (2 * dx), (hU - hD) / (2 * dz));

    // Lush dappled emerald-sage watercolor meadow washes (high painterly richness!)
    const mottle1 = 0.5 + 0.5 * Math.sin(x * 0.36 + Math.cos(z * 0.32) * 1.7);
    const mottle2 = 0.5 + 0.5 * Math.cos(x * 0.64 - z * 0.5 + 1.1);
    const sunlitUpland = smoothstep(0.52, 1.38, h);
    const meadowBase = isEssos
      ? tmpCol
          .copy(colEssosMeadow)
          .lerp(colMeadowMid, mottle1 * 0.45)
          .lerp(colMeadowSun, sunlitUpland * 0.52 + mottle2 * 0.2)
      : tmpCol
          .copy(colMeadowDeep)
          .lerp(colMeadowMid, mottle1 * 0.72)
          .lerp(colMeadowSun, sunlitUpland * 0.48 + mottle2 * 0.18);
    const finalCol = meadowBase.clone();

    // Subtle terraced coastal wheat patches nestled organically near our villages!
    for (let i = 0; i < wheatPatches.length; i++) {
      const wp = wheatPatches[i];
      const px = x - wp.x;
      const pz = z - wp.z;
      if (Math.abs(px) > wp.rx + 0.6 || Math.abs(pz) > wp.rz + 0.6) continue;
      const c = Math.cos(wp.rot);
      const s = Math.sin(wp.rot);
      const lx = px * c - pz * s;
      const lz = px * s + pz * c;
      const nr = Math.hypot(lx / wp.rx, lz / wp.rz);
      const mask = (1.0 - smoothstep(0.68, 1.05, nr)) * smoothstep(0.95, 1.6, d);
      if (mask > 0.01) {
        const furrow = 0.5 + 0.5 * Math.sin(lx * 6.8 + Math.sin(lz * 1.4) * 0.8);
        tmpCol.copy(colWheatFurrow).lerp(colWheatLight, furrow * 0.78 + 0.18);
        finalCol.lerp(tmpCol, mask * 0.86);
      }
    }

    // Sunlit golden sandy cove beaches (broad in sheltered bays, slender beneath headlands!)
    const beachReach = 1.24 - cliffFactor * 0.66;
    const beachMix = 1.0 - smoothstep(0.14, Math.max(0.46, beachReach), d);
    finalCol.lerp(colBeachSun, beachMix * (0.94 - cliffFactor * 0.25));

    // Crisp warm-sepia ink rim right along the wet sand waterline
    const edgeMix = 1.0 - smoothstep(-0.08, 0.2, d);
    finalCol.lerp(colShoreInk, edgeMix * 0.62);

    // Sculpted stratified coastal cliff faces (banded pale-limestone / golden-ochre + sepia strata shadows!)
    const cliffMask =
      smoothstep(0.24, 0.52, slope) * smoothstep(0.06, 0.48, d) * (0.55 + cliffFactor * 0.45);
    if (cliffMask > 0.01) {
      const strata = 0.5 + 0.5 * Math.sin(h * 17.5 + x * 0.45 + z * 0.45);
      const crevice = smoothstep(0.55, 0.92, 1.0 - strata);
      tmpCol
        .copy(isEssos ? colEssosSandstone : colLimestoneLight)
        .lerp(colLimestoneMid, (1.0 - strata) * 0.62)
        .lerp(colCliffCrevice, crevice * 0.45);
      finalCol.lerp(tmpCol, cliffMask * 0.9);
    }

    // Winding ochre-sepia coastal dirt roads connecting villages & lighthouses!
    const roadW =
      Math.abs(x + 21.8 - Math.sin(z * 0.25 + 0.35) * 1.3 - Math.cos(z * 0.5) * 0.42);
    const roadE =
      Math.abs(x - 21.9 + Math.cos(z * 0.26 - 0.2) * 1.28 + Math.sin(z * 0.52) * 0.4);
    const distRoad = isEssos ? roadE : roadW;
    const roadWindow =
      smoothstep(0.85, 1.55, d) *
      (1.0 - smoothstep(12.2, 15.2, Math.abs(z))) *
      (1.0 - smoothstep(0.32, 0.52, slope));
    if (roadWindow > 0.01 && distRoad < 0.78) {
      const edgeBand = (1.0 - smoothstep(0.36, 0.74, distRoad)) * roadWindow;
      const coreBand = (1.0 - smoothstep(0.18, 0.44, distRoad)) * roadWindow;
      finalCol.lerp(colRoadEdge, edgeBand * 0.62);
      finalCol.lerp(colRoadCenter, coreBand * 0.78);
    }

    terrainPos.push(x * scale, h, z * scale);
    const uvWarpX = 0.035 * Math.sin(z * 0.21);
    const uvWarpZ = 0.035 * Math.cos(x * 0.19);
    terrainUv.push(x * 0.145 + uvWarpX, z * 0.145 + uvWarpZ);
    terrainCol.push(finalCol.r, finalCol.g, finalCol.b);
    return vIndex;
  };

  const getOrAddShoreVert = (ix: number, iz: number): number => {
    const gIdx = iz * (nx + 1) + ix;
    if (shoreVertMap[gIdx] >= 0) return shoreVertMap[gIdx];
    const vIndex = shorePos.length / 3;
    shoreVertMap[gIdx] = vIndex;
    const x = xMin + ix * dx;
    const z = zMin + iz * dz;
    shorePos.push(x * scale, -0.114, z * scale);
    shoreDist.push(gridDist[gIdx]);
    return vIndex;
  };

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i00 = iz * (nx + 1) + ix;
      const i10 = i00 + 1;
      const i01 = i00 + (nx + 1);
      const i11 = i01 + 1;

      const d00 = gridDist[i00];
      const d10 = gridDist[i10];
      const d01 = gridDist[i01];
      const d11 = gridDist[i11];
      const maxD = Math.max(d00, d10, d01, d11);
      const minD = Math.min(d00, d10, d01, d11);

      // Emit solid terrain triangles ONLY where cell reaches coastal skirt (skips empty sea completely!)
      if (maxD > -0.48) {
        const a = getOrAddTerrainVert(ix, iz);
        const b = getOrAddTerrainVert(ix + 1, iz);
        const c = getOrAddTerrainVert(ix, iz + 1);
        const d = getOrAddTerrainVert(ix + 1, iz + 1);
        terrainIdx.push(a, c, b, b, c, d);
      }

      // Emit silky contour-hugging shoreline ripple skirt ONLY in narrow coastal water band [-1.52, +0.22]
      if (maxD > -1.52 && minD < 0.22) {
        const a = getOrAddShoreVert(ix, iz);
        const b = getOrAddShoreVert(ix + 1, iz);
        const c = getOrAddShoreVert(ix, iz + 1);
        const d = getOrAddShoreVert(ix + 1, iz + 1);
        shoreIdx.push(a, c, b, b, c, d);
      }
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(terrainPos, 3));
  terrainGeo.setAttribute('uv', new THREE.Float32BufferAttribute(terrainUv, 2));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(terrainCol, 3));
  terrainGeo.setIndex(terrainIdx);
  terrainGeo.computeVertexNormals();
  trackGeo(terrainGeo);

  const terrainMesh = new THREE.Mesh(terrainGeo, coastTerrainMat);
  terrainMesh.name = 'ContinentLayer_watercolorTerrain';
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  const shoreGeo = new THREE.BufferGeometry();
  shoreGeo.setAttribute('position', new THREE.Float32BufferAttribute(shorePos, 3));
  shoreGeo.setAttribute('aDist', new THREE.Float32BufferAttribute(shoreDist, 1));
  shoreGeo.setIndex(shoreIdx);
  shoreGeo.computeVertexNormals();
  trackGeo(shoreGeo);

  const shoreMesh = new THREE.Mesh(shoreGeo, shoreRippleMat);
  shoreMesh.name = 'ContinentLayer_shoreRipples';
  shoreMesh.renderOrder = 1;
  group.add(shoreMesh);

  // =========================================================================
  // DENSE OVERLAPPING 4-TONE WATERCOLOR WOODLAND GROVES, MOSSY BOULDERS & VILLAGES
  // =========================================================================
  type FoliageTone = 'deepPine' | 'mossySage' | 'sunlitOlive' | 'autumnGold';
  type PropBucket =
    | FoliageTone
    | 'boulder'
    | 'bark'
    | 'archStone'
    | 'roof'
    | 'beacon';

  const buckets: Record<PropBucket, THREE.BufferGeometry[]> = {
    deepPine: [],
    mossySage: [],
    sunlitOlive: [],
    autumnGold: [],
    boulder: [],
    bark: [],
    archStone: [],
    roof: [],
    beacon: [],
  };

  const pushProp = (
    key: PropBucket,
    raw: THREE.BufferGeometry,
    tx: number,
    ty: number,
    tz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(tx, ty, tz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    g.applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.uv) g.deleteAttribute('uv');
    buckets[key].push(g);
  };

  // Full billowing Studio Ghibli watercolor woodland tree (overlapping clouds, zero isolated lollipop sticks!)
  const addGroveTree = (
    wx: number,
    wz: number,
    s: number,
    primaryTone: FoliageTone,
    accentTone: FoliageTone,
    seed: number,
    isCypress = false,
    dualLobe = true
  ) => {
    const sdf = sampleCoastSdf(wx, wz);
    if (sdf.distInland < 0.56) return;
    const wy = sampleCoastHeight(wx, wz, sdf.distInland, sdf.heightBoost) - 0.05;
    const x = wx * scale;
    const z = wz * scale;

    const tr = 0.072 * s * scale;
    const th = 0.22 * s;
    pushProp('bark', new THREE.CylinderGeometry(tr * 0.65, tr * 1.15, th, 4, 1, true), x, wy + th * 0.48, z);

    if (isCypress) {
      const prof = [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.18 * s * scale, 0.24 * s),
        new THREE.Vector2(0.2 * s * scale, 0.58 * s),
        new THREE.Vector2(0.12 * s * scale, 0.92 * s),
        new THREE.Vector2(0.01, 1.24 * s),
      ];
      pushProp(primaryTone, new THREE.LatheGeometry(prof, 6), x, wy + th * 0.45, z);
      return;
    }

    const r = 0.48 * s * scale;
    const ang = seed * 2.399;
    // Main broad billowing watercolor canopy cloud
    pushProp(
      primaryTone,
      new THREE.SphereGeometry(r, 5, 4),
      x,
      wy + th * 0.74 + r * 0.52,
      z,
      0,
      ang,
      0,
      1.2,
      0.8,
      1.12
    );
    if (dualLobe) {
      // Overlapping secondary crown puff in complementary hue for rich multi-tone canopy depth
      const ox = Math.cos(ang) * r * 0.56;
      const oz = Math.sin(ang) * r * 0.56;
      pushProp(
        accentTone,
        new THREE.SphereGeometry(r * 0.78, 5, 3),
        x + ox,
        wy + th * 0.7 + r * 0.36,
        z + oz,
        0,
        ang + 1.1,
        0,
        1.12,
        0.78,
        1.05
      );
    }
  };

  // Low mossy hillside undergrowth bush hugging grove skirts, boulders & cottage yards!
  const addUndergrowthBush = (wx: number, wz: number, s: number, tone: FoliageTone, seed: number) => {
    const sdf = sampleCoastSdf(wx, wz);
    if (sdf.distInland < 0.35) return;
    const wy = sampleCoastHeight(wx, wz, sdf.distInland, sdf.heightBoost) - 0.05;
    const r = 0.32 * s * scale;
    pushProp(
      tone,
      new THREE.SphereGeometry(r, 5, 3),
      wx * scale,
      wy + r * 0.42,
      wz * scale,
      0,
      seed * 1.7,
      0,
      1.34,
      0.56,
      1.18
    );
  };

  // Weathered coastal boulder seated organically into hillside/headland
  const addMossyBoulder = (wx: number, wz: number, br: number, idx: number, withMossBush = false) => {
    const sdf = sampleCoastSdf(wx, wz);
    if (sdf.distInland < 0.1) return;
    const by = sampleCoastHeight(wx, wz, sdf.distInland, sdf.heightBoost) - 0.05;
    pushProp(
      'boulder',
      new THREE.DodecahedronGeometry(br * scale, 0),
      wx * scale,
      by + br * 0.35,
      wz * scale,
      idx * 0.5,
      idx * 1.15,
      0,
      1.28,
      0.7,
      1.08
    );
    if (withMossBush) {
      addUndergrowthBush(wx + Math.cos(idx) * 0.3, wz + Math.sin(idx) * 0.3, br * 1.4, 'mossySage', idx + 3);
    }
  };

  // Place dense, tightly overlapping multi-tone woodland groves across Westeros, Essos & Stepstones!
  interface WoodlandGrove {
    cx: number;
    cz: number;
    count: number;
    rx: number;
    rz: number;
    essos?: boolean;
    cypressMix?: boolean;
    autumnRich?: boolean;
  }

  const groveClusters: readonly WoodlandGrove[] = [
    // Westeros NW & West Dense Woodland Groves (framing BOTH Lobby top-left & Gameplay West like ui_concept_02!)
    { cx: -21.8, cz: -20.6, count: 9, rx: 2.0, rz: 1.55, autumnRich: true },
    { cx: -26.8, cz: -18.2, count: 8, rx: 2.1, rz: 1.7 },
    { cx: -22.8, cz: -15.0, count: 9, rx: 1.9, rz: 1.6, autumnRich: true },
    { cx: -27.6, cz: -12.2, count: 8, rx: 2.0, rz: 1.75 },
    { cx: -25.8, cz: -7.8, count: 8, rx: 1.95, rz: 1.6, autumnRich: true },
    { cx: -22.2, cz: -5.4, count: 9, rx: 1.85, rz: 1.6 },
    { cx: -27.4, cz: -2.2, count: 8, rx: 2.0, rz: 1.7, autumnRich: true },
    { cx: -21.4, cz: -0.4, count: 7, rx: 1.5, rz: 1.3 },
    { cx: -23.8, cz: 7.4, count: 9, rx: 1.95, rz: 1.6, autumnRich: true },
    { cx: -28.0, cz: 10.4, count: 7, rx: 1.9, rz: 1.55 },

    // Essos Golden Capes Groves (rich Mediterranean olive, sage, autumn-gold & slender cypress clusters!)
    { cx: 22.8, cz: -19.2, count: 8, rx: 1.95, rz: 1.55, essos: true, cypressMix: true },
    { cx: 23.0, cz: -12.4, count: 9, rx: 1.9, rz: 1.6, essos: true, cypressMix: true, autumnRich: true },
    { cx: 27.8, cz: -10.4, count: 7, rx: 1.95, rz: 1.6, essos: true, autumnRich: true },
    { cx: 21.8, cz: -2.2, count: 9, rx: 1.8, rz: 1.5, essos: true, cypressMix: true },
    { cx: 27.4, cz: 0.4, count: 7, rx: 1.9, rz: 1.55, essos: true, autumnRich: true },
    { cx: 23.4, cz: 8.2, count: 8, rx: 1.9, rz: 1.55, essos: true, cypressMix: true, autumnRich: true },

    // Stepstones Islet Compact Overlapping Mini-Groves
    { cx: -15.8, cz: 13.3, count: 6, rx: 0.88, rz: 0.68 },
    { cx: -8.6, cz: 17.3, count: 5, rx: 0.74, rz: 0.58 },
    { cx: 8.8, cz: 17.2, count: 5, rx: 0.74, rz: 0.58, essos: true },
    { cx: 16.0, cz: 13.2, count: 6, rx: 0.9, rz: 0.68, essos: true, cypressMix: true, autumnRich: true },
    { cx: -8.0, cz: -17.6, count: 6, rx: 0.8, rz: 0.6, autumnRich: true },
    { cx: 8.5, cz: -17.5, count: 5, rx: 0.72, rz: 0.54, essos: true, cypressMix: true },
  ];

  const villageClearZones: ReadonlyArray<{ x: number; z: number; r: number }> = [
    { x: -19.8, z: -12.2, r: 1.15 }, // NW Lighthouse headland
    { x: -21.1, z: -10.0, r: 1.9 },  // NW Cove Hamlet
    { x: -19.8, z: 1.4, r: 1.15 },   // West Watchtower
    { x: -21.0, z: 3.4, r: 1.9 },    // West Bay Hamlet
    { x: 20.1, z: -8.8, r: 1.35 },   // NE Pentoshi Pavilion
    { x: 21.3, z: -6.9, r: 1.85 },   // NE Pentoshi Cottages
    { x: 20.0, z: 2.3, r: 1.15 },    // SE Essos Beacon
    { x: 21.0, z: 4.1, r: 1.75 },    // SE Essos Hamlet
    { x: 15.2, z: 12.6, r: 0.95 },   // Bloodstone Cairn & Cottage
    { x: -15.0, z: 12.6, r: 0.95 },  // Tarth Watchtower & Cottage
  ];

  const isInsideVillagePlaza = (wx: number, wz: number): boolean => {
    for (let i = 0; i < villageClearZones.length; i++) {
      const c = villageClearZones[i];
      if (Math.hypot(wx - c.x, wz - c.z) < c.r) return true;
    }
    return false;
  };

  let treeSeed = 17;
  const westerosTones: readonly FoliageTone[] = ['deepPine', 'mossySage', 'sunlitOlive', 'mossySage', 'deepPine', 'autumnGold'];
  const essosTones: readonly FoliageTone[] = ['mossySage', 'sunlitOlive', 'autumnGold', 'deepPine', 'sunlitOlive', 'mossySage'];

  for (const g of groveClusters) {
    // Tight Vogel-spiral organic canopy packing so adjacent crowns physically overlap into lush woodland clouds!
    for (let i = 0; i < g.count; i++) {
      treeSeed++;
      const frac = (i + 0.3) / g.count;
      const radNorm = Math.sqrt(frac) * 0.92;
      const ang = i * 2.39996 + (treeSeed % 7) * 0.27;
      const wx = g.cx + Math.cos(ang) * g.rx * radNorm;
      const wz = g.cz + Math.sin(ang) * g.rz * radNorm;
      if (isInsideVillagePlaza(wx, wz)) continue;

      const s = 0.88 + (1.0 - radNorm) * 0.32 + ((treeSeed * 19) % 22) / 100;
      const palette = g.essos ? essosTones : westerosTones;
      let primary = palette[(treeSeed + i) % palette.length];
      if (g.autumnRich && i === g.count - 2) primary = 'autumnGold';
      const accent =
        primary === 'deepPine'
          ? 'mossySage'
          : primary === 'mossySage'
            ? 'sunlitOlive'
            : primary === 'sunlitOlive'
              ? g.autumnRich
                ? 'autumnGold'
                : 'mossySage'
              : 'sunlitOlive';
      const isCypress = Boolean(g.cypressMix) && i % 3 === 1;
      addGroveTree(wx, wz, s, primary, accent, treeSeed, isCypress, i % 2 === 0 || radNorm > 0.62);
    }

    // Tuck 2-3 lush low undergrowth pillows & a mossy boulder along each grove's skirt
    for (let b = 0; b < 3; b++) {
      treeSeed++;
      const ba = b * 2.15 + g.cx * 0.3;
      const bx = g.cx + Math.cos(ba) * g.rx * 0.92;
      const bz = g.cz + Math.sin(ba) * g.rz * 0.92;
      if (!isInsideVillagePlaza(bx, bz)) {
        addUndergrowthBush(bx, bz, 0.88 + (b % 2) * 0.24, b === 0 ? 'deepPine' : b === 1 ? 'mossySage' : 'sunlitOlive', treeSeed);
      }
    }
    const rockAng = (g.cx + g.cz) * 0.4;
    const rx = g.cx + Math.cos(rockAng) * g.rx * 0.9;
    const rz = g.cz + Math.sin(rockAng) * g.rz * 0.9;
    if (!isInsideVillagePlaza(rx, rz)) {
      addMossyBoulder(rx, rz, 0.32, treeSeed, false);
    }
  }

  // Sculpted shoreline & headland mossy boulders framing dramatic cliffs & sandy coves
  const coastalBoulders: ReadonlyArray<[number, number, number, boolean]> = [
    [-19.2, -16.2, 0.42, true],
    [-19.6, -13.2, 0.38, false],
    [-19.4, -6.2, 0.44, true],
    [-20.2, -2.6, 0.38, false],
    [-19.2, 0.4, 0.38, true],
    [-19.8, 6.6, 0.42, true],
    [-16.4, 11.8, 0.34, true],
    [-9.5, 16.2, 0.32, false],
    [19.5, -13.2, 0.42, true],
    [19.4, -4.4, 0.38, true],
    [19.8, -1.2, 0.4, false],
    [19.2, 1.4, 0.38, true],
    [19.8, 6.6, 0.38, false],
    [16.5, 11.8, 0.36, true],
    [9.4, 16.1, 0.32, false],
    [-9.2, -16.3, 0.36, true],
    [9.9, -16.3, 0.34, false],
  ];
  coastalBoulders.forEach(([bx, bz, br, moss], idx) => {
    addMossyBoulder(bx, bz, br, idx + 40, moss);
  });

  // =========================================================================
  // CHARMING MINIATURE COASTAL VILLAGES, STONE HARBOR JETTIES & LIGHTHOUSES
  // =========================================================================

  // Stone-and-terracotta coastal cottage with sunk masonry plinth (zero floating on hills!) + chimney + amber window
  const addCoastalCottage = (wx: number, wz: number, yaw: number, sc = 1.0) => {
    const sdf = sampleCoastSdf(wx, wz);
    if (sdf.distInland < 0.42) return;
    const wy = sampleCoastHeight(wx, wz, sdf.distInland, sdf.heightBoost) - 0.04;
    const x = wx * scale;
    const z = wz * scale;
    const w = 0.62 * sc * scale;
    const h = 0.38 * sc;
    const d = 0.46 * sc * scale;
    const plinthH = 0.24 * sc;

    pushProp('archStone', new THREE.BoxGeometry(w * 1.06, plinthH, d * 1.06), x, wy - plinthH * 0.35, z, 0, yaw, 0);
    pushProp('archStone', new THREE.BoxGeometry(w, h, d), x, wy + h * 0.5, z, 0, yaw, 0);

    const roofGeo = new THREE.CylinderGeometry(d * 0.64, d * 0.64, w * 1.12, 3);
    roofGeo.rotateZ(Math.PI / 2);
    roofGeo.rotateX(Math.PI / 2);
    pushProp('roof', roofGeo, x, wy + h + d * 0.25, z, 0, yaw, 0, 1, 0.86, 1);

    const chX = x + Math.cos(yaw) * w * 0.28;
    const chZ = z - Math.sin(yaw) * w * 0.28;
    pushProp('archStone', new THREE.BoxGeometry(0.11 * sc * scale, 0.28 * sc, 0.11 * sc * scale), chX, wy + h + 0.24 * sc, chZ, 0, yaw, 0);

    pushProp(
      'beacon',
      new THREE.BoxGeometry(0.12 * sc * scale, 0.13 * sc, 0.06 * sc * scale),
      x + Math.sin(yaw) * d * 0.5,
      wy + h * 0.52,
      z + Math.cos(yaw) * d * 0.5,
      0,
      yaw,
      0
    );
  };

  // Miniature coastal stone harbor breakwater wall + timber cove jetty + docked wooden rowboat!
  // Auto-grounds right at exact cove shoreline while guaranteeing >= 16.85 open-sea radius!
  const addCoveStoneJetty = (
    originX: number,
    originZ: number,
    seaDirX: number,
    seaDirZ: number,
    jettyLen = 1.08
  ) => {
    const shore = findShorelineCrossing(originX, originZ, seaDirX, seaDirZ, 8.5);
    if (!shore) return;
    const len = Math.hypot(seaDirX, seaDirZ) || 1;
    const ux = seaDirX / len;
    const uz = seaDirZ / len;
    const tipX = shore.x + ux * (jettyLen * 0.72);
    const tipZ = shore.z + uz * (jettyLen * 0.72);
    if (Math.hypot(tipX, tipZ) < 16.85) return;

    const midX = (shore.x + ux * (jettyLen * 0.2)) * scale;
    const midZ = (shore.z + uz * (jettyLen * 0.2)) * scale;
    const yaw = Math.atan2(ux, uz);
    const deckY = -0.025;
    const wallH = 0.26;

    pushProp(
      'archStone',
      new THREE.BoxGeometry(0.28 * scale, wallH, jettyLen * scale),
      midX,
      deckY - wallH * 0.42,
      midZ,
      0,
      yaw,
      0
    );
    const endX = (shore.x + ux * (jettyLen * 0.64)) * scale;
    const endZ = (shore.z + uz * (jettyLen * 0.64)) * scale;
    pushProp(
      'archStone',
      new THREE.CylinderGeometry(0.16 * scale, 0.2 * scale, wallH + 0.08, 7),
      endX,
      deckY - wallH * 0.34,
      endZ
    );
    pushProp('beacon', new THREE.SphereGeometry(0.058 * scale, 5, 4), endX, deckY + 0.14, endZ);

    const perpX = -uz;
    const perpZ = ux;
    const pierX = (shore.x + ux * (jettyLen * 0.32) + perpX * 0.36) * scale;
    const pierZ = (shore.z + uz * (jettyLen * 0.32) + perpZ * 0.36) * scale;
    pushProp('bark', new THREE.BoxGeometry(0.56 * scale, 0.06, 0.18 * scale), pierX, deckY + 0.01, pierZ, 0, yaw, 0);

    const boatX = (shore.x + ux * (jettyLen * 0.42) - perpX * 0.34) * scale;
    const boatZ = (shore.z + uz * (jettyLen * 0.42) - perpZ * 0.34) * scale;
    pushProp(
      'bark',
      new THREE.SphereGeometry(0.14 * scale, 6, 4),
      boatX,
      -0.1,
      boatZ,
      0,
      yaw + 0.18,
      0,
      0.85,
      0.42,
      2.1
    );
  };

  // --- LANDMARK 1: NW Westeros Cove Village, Stone Harbor Jetty & Cliff Lighthouse (HERO Lobby & Gameplay NW!) ---
  {
    const lx = -19.8;
    const lz = -12.2;
    const sdf = sampleCoastSdf(lx, lz);
    const ly = sampleCoastHeight(lx, lz, sdf.distInland, sdf.heightBoost) - 0.06;
    const px = lx * scale;
    const pz = lz * scale;
    pushProp('archStone', new THREE.CylinderGeometry(0.42 * scale, 0.56 * scale, 0.42, 8), px, ly + 0.04, pz);
    pushProp('archStone', new THREE.CylinderGeometry(0.22 * scale, 0.32 * scale, 1.06, 8), px, ly + 0.72, pz);
    pushProp('archStone', new THREE.CylinderGeometry(0.29 * scale, 0.26 * scale, 0.11, 8), px, ly + 1.28, pz);
    pushProp('beacon', new THREE.CylinderGeometry(0.17 * scale, 0.17 * scale, 0.24, 7), px, ly + 1.45, pz);
    pushProp('roof', new THREE.ConeGeometry(0.28 * scale, 0.36, 8), px, ly + 1.74, pz);

    addCoastalCottage(-20.9, -10.8, 0.75, 0.96);
    addCoastalCottage(-21.6, -9.7, 1.18, 0.88);
    addCoastalCottage(-20.8, -8.8, 1.52, 0.84);
    addCoveStoneJetty(-21.2, -10.2, 0.88, 0.32, 1.1);
    addUndergrowthBush(-21.8, -11.0, 0.76, 'mossySage', 91);
    addUndergrowthBush(-21.5, -8.4, 0.74, 'sunlitOlive', 92);
  }

  // --- LANDMARK 2: West Westeros Bay Fishing Village, Watchtower & Stone Harbor Wall ---
  {
    const wx = -19.8;
    const wz = 1.4;
    const sdf = sampleCoastSdf(wx, wz);
    const wy = sampleCoastHeight(wx, wz, sdf.distInland, sdf.heightBoost) - 0.06;
    const px = wx * scale;
    const pz = wz * scale;
    pushProp('archStone', new THREE.CylinderGeometry(0.36 * scale, 0.46 * scale, 0.34, 8), px, wy + 0.02, pz);
    pushProp('archStone', new THREE.CylinderGeometry(0.27 * scale, 0.34 * scale, 0.84, 8), px, wy + 0.56, pz);
    pushProp('archStone', new THREE.CylinderGeometry(0.34 * scale, 0.31 * scale, 0.12, 8), px, wy + 1.02, pz);
    pushProp('roof', new THREE.ConeGeometry(0.34 * scale, 0.32, 8), px, wy + 1.24, pz);
    pushProp('beacon', new THREE.SphereGeometry(0.095 * scale, 6, 4), px + 0.21 * scale, wy + 0.74, pz);

    addCoastalCottage(-20.8, 2.7, 1.12, 0.94);
    addCoastalCottage(-21.5, 3.6, 1.48, 0.88);
    addCoastalCottage(-20.6, 4.3, 1.88, 0.84);
    addCoveStoneJetty(-21.2, 3.2, 0.95, -0.1, 1.08);
    addUndergrowthBush(-21.9, 2.5, 0.78, 'deepPine', 93);
    addUndergrowthBush(-21.3, 4.8, 0.75, 'autumnGold', 94);
  }

  // --- LANDMARK 3: NE Essos Pentoshi Bay Domed Pavilion, Minaret, 3-Cottage Port & Stone Quay ---
  {
    const ex = 20.1;
    const ez = -8.8;
    const sdf = sampleCoastSdf(ex, ez);
    const ey = sampleCoastHeight(ex, ez, sdf.distInland, sdf.heightBoost) - 0.06;
    const px = ex * scale;
    const pz = ez * scale;
    pushProp('archStone', new THREE.CylinderGeometry(0.48 * scale, 0.58 * scale, 0.38, 8), px, ey + 0.05, pz);
    pushProp('archStone', new THREE.CylinderGeometry(0.34 * scale, 0.38 * scale, 0.48, 8), px, ey + 0.46, pz);
    pushProp(
      'roof',
      new THREE.SphereGeometry(0.35 * scale, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56),
      px,
      ey + 0.68,
      pz
    );
    const mx = px + 0.48 * scale;
    const mz = pz - 0.26 * scale;
    pushProp('archStone', new THREE.CylinderGeometry(0.1 * scale, 0.15 * scale, 0.94, 7), mx, ey + 0.44, mz);
    pushProp('beacon', new THREE.SphereGeometry(0.095 * scale, 6, 4), mx, ey + 0.96, mz);
    pushProp('roof', new THREE.ConeGeometry(0.13 * scale, 0.22, 7), mx, ey + 1.15, mz);

    addCoastalCottage(21.2, -7.4, -0.95, 0.94);
    addCoastalCottage(21.9, -6.4, -1.35, 0.88);
    addCoastalCottage(20.9, -5.8, -1.78, 0.84);
    addCoveStoneJetty(21.4, -7.2, -0.9, 0.2, 1.08);
    addUndergrowthBush(22.2, -7.9, 0.76, 'sunlitOlive', 95);
    addUndergrowthBush(21.5, -5.2, 0.72, 'autumnGold', 96);
  }

  // --- LANDMARK 4: SE Essos Cove Hamlet, Beacon Tower & Stone Landing Pier ---
  {
    const ex = 20.0;
    const ez = 2.3;
    const sdf = sampleCoastSdf(ex, ez);
    const ey = sampleCoastHeight(ex, ez, sdf.distInland, sdf.heightBoost) - 0.06;
    const px = ex * scale;
    const pz = ez * scale;
    pushProp('archStone', new THREE.CylinderGeometry(0.28 * scale, 0.36 * scale, 0.3, 8), px, ey + 0.02, pz);
    pushProp('archStone', new THREE.CylinderGeometry(0.21 * scale, 0.26 * scale, 0.76, 8), px, ey + 0.5, pz);
    pushProp('beacon', new THREE.CylinderGeometry(0.14 * scale, 0.14 * scale, 0.18, 6), px, ey + 0.96, pz);
    pushProp('roof', new THREE.ConeGeometry(0.24 * scale, 0.28, 8), px, ey + 1.18, pz);

    addCoastalCottage(21.0, 3.6, -1.22, 0.92);
    addCoastalCottage(21.6, 4.5, -1.62, 0.84);
    addCoveStoneJetty(21.2, 3.8, -0.94, -0.15, 1.04);
    addUndergrowthBush(22.0, 3.3, 0.72, 'mossySage', 97);
  }

  // --- LANDMARK 5 & 6: Stepstones Outposts (SE Bloodstone Crag & SW Tarth Channel Islet!) ---
  {
    const cx = 15.2;
    const cz = 12.6;
    const sdf = sampleCoastSdf(cx, cz);
    const cy = sampleCoastHeight(cx, cz, sdf.distInland, sdf.heightBoost) - 0.05;
    pushProp('archStone', new THREE.CylinderGeometry(0.2 * scale, 0.29 * scale, 0.64, 7), cx * scale, cy + 0.26, cz * scale);
    pushProp('roof', new THREE.ConeGeometry(0.25 * scale, 0.25, 7), cx * scale, cy + 0.68, cz * scale);
    pushProp('beacon', new THREE.SphereGeometry(0.08 * scale, 5, 4), (cx - 0.14) * scale, cy + 0.5, (cz - 0.14) * scale);
    addCoastalCottage(16.1, 12.4, -2.25, 0.76);
    addCoveStoneJetty(15.4, 12.6, -0.72, -0.68, 0.82);
  }

  {
    const tx = -15.0;
    const tz = 12.6;
    const sdf = sampleCoastSdf(tx, tz);
    const ty = sampleCoastHeight(tx, tz, sdf.distInland, sdf.heightBoost) - 0.05;
    pushProp('archStone', new THREE.CylinderGeometry(0.19 * scale, 0.27 * scale, 0.62, 7), tx * scale, ty + 0.25, tz * scale);
    pushProp('roof', new THREE.ConeGeometry(0.24 * scale, 0.24, 7), tx * scale, ty + 0.66, tz * scale);
    pushProp('beacon', new THREE.SphereGeometry(0.08 * scale, 5, 4), (tx + 0.14) * scale, ty + 0.48, (tz - 0.14) * scale);
    addCoastalCottage(-15.9, 12.5, 2.35, 0.76);
    addCoveStoneJetty(-15.2, 12.6, 0.72, -0.68, 0.82);
  }

  // Tiny Braavosi Sea-Cairn Beacon on N-NE Islet
  {
    const nx = 8.4;
    const nz = -17.2;
    const sdf = sampleCoastSdf(nx, nz);
    const ny = sampleCoastHeight(nx, nz, sdf.distInland, sdf.heightBoost) - 0.05;
    pushProp('archStone', new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 0.52, 7), nx * scale, ny + 0.22, nz * scale);
    pushProp('roof', new THREE.ConeGeometry(0.2 * scale, 0.2, 7), nx * scale, ny + 0.57, nz * scale);
    pushProp('beacon', new THREE.SphereGeometry(0.068 * scale, 5, 4), nx * scale, ny + 0.44, (nz + 0.14) * scale);
  }

  const propMatCfg: Record<
    PropBucket,
    { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean }
  > = {
    deepPine: { mat: foliageDeepPineMat, castShadow: true, receiveShadow: true },
    mossySage: { mat: foliageMossySageMat, castShadow: true, receiveShadow: true },
    sunlitOlive: { mat: foliageSunlitOliveMat, castShadow: true, receiveShadow: true },
    autumnGold: { mat: foliageAutumnGoldMat, castShadow: true, receiveShadow: true },
    boulder: { mat: boulderRockMat, castShadow: true, receiveShadow: true },
    bark: { mat: timberBarkMat, castShadow: true, receiveShadow: false },
    archStone: { mat: archStoneMat, castShadow: true, receiveShadow: true },
    roof: { mat: roofTerracottaMat, castShadow: true, receiveShadow: true },
    beacon: { mat: lighthouseBeaconMat, castShadow: false, receiveShadow: false },
  };

  (Object.keys(buckets) as PropBucket[]).forEach((key) => {
    const list = buckets[key];
    if (list.length === 0) return;
    const mergedRaw = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!mergedRaw) return;
    const merged = mergeVertices(mergedRaw, 1e-4);
    mergedRaw.dispose();
    trackGeo(merged);
    const cfg = propMatCfg[key];
    const mesh = new THREE.Mesh(merged, cfg.mat);
    mesh.name = `ContinentLayer_${key}`;
    mesh.castShadow = cfg.castShadow;
    mesh.receiveShadow = cfg.receiveShadow;
    group.add(mesh);
  });

  let isNightMode = false;

  const setTheme = (isNight: boolean) => {
    isNightMode = isNight;
    if (isNight) {
      shoreUniforms.uShoalColor.value.setHex(0x2a6288);
      shoreUniforms.uRippleColor.value.setHex(0xbad9ee);
      shoreUniforms.uInkColor.value.setHex(0x1b2e46);
      shoreUniforms.uShoalAlpha.value = 0.25;
      shoreUniforms.uRippleAlpha.value = 0.48;
      lighthouseBeaconMat.emissiveIntensity = 3.15;
    } else {
      shoreUniforms.uShoalColor.value.setHex(0x82c6d4);
      shoreUniforms.uRippleColor.value.setHex(0xf6f1e4);
      shoreUniforms.uInkColor.value.setHex(0x4c3a28);
      shoreUniforms.uShoalAlpha.value = 0.31;
      shoreUniforms.uRippleAlpha.value = 0.62;
      lighthouseBeaconMat.emissiveIntensity = 0.76;
    }
  };

  const update = (elapsedSec: number) => {
    shoreUniforms.uTime.value = elapsedSec;
    const baseBeacon = isNightMode ? 3.1 : 0.76;
    lighthouseBeaconMat.emissiveIntensity =
      baseBeacon + (isNightMode ? 0.45 : 0.14) * Math.sin(elapsedSec * 2.6);
  };

  const dispose = () => {
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
  };

  return { group, setTheme, update, dispose };
}
