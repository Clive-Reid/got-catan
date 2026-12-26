import * as THREE from 'three';
import type { HouseId } from '../../../shared/types';

interface HouseMaterialSet {
  primary: THREE.MeshPhysicalMaterial;
  secondary: THREE.MeshPhysicalMaterial;
  metal: THREE.MeshPhysicalMaterial;
  stone: THREE.MeshPhysicalMaterial;
  timber: THREE.MeshStandardMaterial;
  banner: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  specialGlass?: THREE.MeshPhysicalMaterial;
  specialAccent?: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
  roadDecalTex: THREE.CanvasTexture;
  roadDecalMat: THREE.MeshStandardMaterial;
  settleClearingTex: THREE.CanvasTexture;
  settleClearingMat: THREE.MeshStandardMaterial;
  cityClearingTex: THREE.CanvasTexture;
  cityClearingMat: THREE.MeshStandardMaterial;
}

const materialCache = new Map<HouseId, HouseMaterialSet>();
let activeTheme: 'citadel-day' | 'obsidian-night' = 'citadel-day';

// ============================================================================
// HAND-INKED WATERCOLOR / GOUACHE MINIATURE SHADER (Zero extra passes / 0 textures)
// Shared deterministic 3-key program cache across all 8 Houses, Night King & Harbors!
// ============================================================================
export type PiecePainterlyPreset = 'enamel' | 'stone' | 'metal';

const sharedPainterlyThemeUniforms = {
  uPaintSunDir: { value: new THREE.Vector3(22, 18.5, 13.5).normalize() },
  uPaintWarmTint: { value: new THREE.Vector3(1.08, 1.03, 0.93) },
  uPaintCoolShadow: { value: new THREE.Vector3(0.72, 0.84, 1.12) },
  uPaintRimColor: { value: new THREE.Vector3(1.0, 0.95, 0.82) },
  uPaintFootTint: { value: new THREE.Vector3(0.76, 0.71, 0.65) },
  // True linear warm-sepia ink (#271D15 display tone under AgX) — never harsh black, never chalky on dark stone!
  uPaintInkColor: { value: new THREE.Vector3(0.034, 0.022, 0.014) },
};

const PAINTERLY_PRESET_UNIFORMS: Record<
  PiecePainterlyPreset,
  {
    uPaintHueShift: { value: number };
    uPaintRimStrength: { value: number };
    uPaintGrainStrength: { value: number };
    uPaintAoStrength: { value: number };
    uInkStrength: { value: number };
    uSilStrength: { value: number };
  }
> = {
  enamel: {
    uPaintHueShift: { value: 0.66 },
    uPaintRimStrength: { value: 0.14 },
    uPaintGrainStrength: { value: 0.052 },
    uPaintAoStrength: { value: 0.68 },
    uInkStrength: { value: 0.74 },
    uSilStrength: { value: 0.58 },
  },
  stone: {
    uPaintHueShift: { value: 0.82 },
    uPaintRimStrength: { value: 0.12 },
    uPaintGrainStrength: { value: 0.072 },
    uPaintAoStrength: { value: 0.94 },
    uInkStrength: { value: 0.82 },
    uSilStrength: { value: 0.62 },
  },
  metal: {
    uPaintHueShift: { value: 0.4 },
    uPaintRimStrength: { value: 0.1 },
    uPaintGrainStrength: { value: 0.034 },
    uPaintAoStrength: { value: 0.5 },
    uInkStrength: { value: 0.62 },
    uSilStrength: { value: 0.48 },
  },
};

function syncPainterlyPieceUniforms(theme: 'citadel-day' | 'obsidian-night'): void {
  if (theme === 'obsidian-night') {
    // Moonlit sapphire watercolor dusk + cozy warm amber rim + midnight-sepia ink contours
    sharedPainterlyThemeUniforms.uPaintSunDir.value.set(18, 20, 14).normalize();
    sharedPainterlyThemeUniforms.uPaintWarmTint.value.set(0.92, 0.98, 1.12);
    sharedPainterlyThemeUniforms.uPaintCoolShadow.value.set(0.62, 0.76, 1.16);
    sharedPainterlyThemeUniforms.uPaintRimColor.value.set(1.0, 0.84, 0.56);
    sharedPainterlyThemeUniforms.uPaintFootTint.value.set(0.68, 0.74, 0.88);
    sharedPainterlyThemeUniforms.uPaintInkColor.value.set(0.018, 0.024, 0.042);
  } else {
    // Sunlit illustrated watercolor daylight — airy slate-periwinkle shadows + warm sepia pen-and-ink (#271D15)
    sharedPainterlyThemeUniforms.uPaintSunDir.value.set(22, 18.5, 13.5).normalize();
    sharedPainterlyThemeUniforms.uPaintWarmTint.value.set(1.08, 1.03, 0.93);
    sharedPainterlyThemeUniforms.uPaintCoolShadow.value.set(0.72, 0.84, 1.12);
    sharedPainterlyThemeUniforms.uPaintRimColor.value.set(1.0, 0.95, 0.82);
    sharedPainterlyThemeUniforms.uPaintFootTint.value.set(0.76, 0.71, 0.65);
    sharedPainterlyThemeUniforms.uPaintInkColor.value.set(0.034, 0.022, 0.014);
  }
}

export function applyPainterlyPieceShader(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  preset: PiecePainterlyPreset
): void {
  const presetUniforms = PAINTERLY_PRESET_UNIFORMS[preset];
  mat.customProgramCacheKey = () => `wc_piece_gouache_v1_${preset}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaintSunDir = sharedPainterlyThemeUniforms.uPaintSunDir;
    shader.uniforms.uPaintWarmTint = sharedPainterlyThemeUniforms.uPaintWarmTint;
    shader.uniforms.uPaintCoolShadow = sharedPainterlyThemeUniforms.uPaintCoolShadow;
    shader.uniforms.uPaintRimColor = sharedPainterlyThemeUniforms.uPaintRimColor;
    shader.uniforms.uPaintFootTint = sharedPainterlyThemeUniforms.uPaintFootTint;
    shader.uniforms.uPaintInkColor = sharedPainterlyThemeUniforms.uPaintInkColor;
    shader.uniforms.uPaintHueShift = presetUniforms.uPaintHueShift;
    shader.uniforms.uPaintRimStrength = presetUniforms.uPaintRimStrength;
    shader.uniforms.uPaintGrainStrength = presetUniforms.uPaintGrainStrength;
    shader.uniforms.uPaintAoStrength = presetUniforms.uPaintAoStrength;
    shader.uniforms.uInkStrength = presetUniforms.uInkStrength;
    shader.uniforms.uSilStrength = presetUniforms.uSilStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPieceWorldPos;
        varying vec3 vPieceWorldNormal;
        varying vec3 vWcViewNormal;`
      )
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        vWcViewNormal = normalize( transformedNormal );`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wcPieceWorldPos = vec4( transformed, 1.0 );
        vec3 wcPieceWorldNorm = objectNormal;
        #ifdef USE_INSTANCING
          wcPieceWorldPos = instanceMatrix * wcPieceWorldPos;
          wcPieceWorldNorm = mat3( instanceMatrix ) * wcPieceWorldNorm;
        #endif
        wcPieceWorldPos = modelMatrix * wcPieceWorldPos;
        vPieceWorldPos = wcPieceWorldPos.xyz;
        vPieceWorldNormal = normalize( mat3( modelMatrix ) * wcPieceWorldNorm );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uPaintSunDir;
        uniform vec3 uPaintWarmTint;
        uniform vec3 uPaintCoolShadow;
        uniform vec3 uPaintRimColor;
        uniform vec3 uPaintFootTint;
        uniform vec3 uPaintInkColor;
        uniform float uPaintHueShift;
        uniform float uPaintRimStrength;
        uniform float uPaintGrainStrength;
        uniform float uPaintAoStrength;
        uniform float uInkStrength;
        uniform float uSilStrength;
        varying vec3 vPieceWorldPos;
        varying vec3 vPieceWorldNormal;
        varying vec3 vWcViewNormal;`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `{
          vec3 wcN = normalize( vPieceWorldNormal );
          vec3 wcNV = normalize( vWcViewNormal );
          #ifdef DOUBLE_SIDED
            float wcFaceSign = float( gl_FrontFacing ) * 2.0 - 1.0;
            wcN *= wcFaceSign;
            wcNV *= wcFaceSign;
          #endif
          vec3 wcV = normalize( cameraPosition - vPieceWorldPos );
          float wcSunWrap = clamp( dot( wcN, uPaintSunDir ) * 0.5 + 0.5, 0.0, 1.0 );

          // 1. Soft airy 3-band watercolor/gouache tonal shaping (~35% blend)
          float wcGouacheBand = mix(
            0.32,
            mix( 0.69, 1.0, smoothstep( 0.54, 0.74, wcSunWrap ) ),
            smoothstep( 0.22, 0.42, wcSunWrap )
          );
          float wcLitMask = mix( smoothstep( 0.15, 0.85, wcSunWrap ), wcGouacheBand, 0.35 );
          float wcBandLift = mix( 1.0, 0.92 + 0.13 * wcGouacheBand, uPaintHueShift * 0.6 );

          // 2. Airy sunlit watercolor warm-sun / soft slate-periwinkle shadow wash (lifts dark shadows!)
          vec3 wcHueGrade = mix( uPaintCoolShadow, uPaintWarmTint, wcLitMask );
          gl_FragColor.rgb *= mix( vec3( 1.0 ), wcHueGrade, uPaintHueShift ) * wcBandLift;
          float wcShadowMask = 1.0 - wcLitMask;
          float wcLuma = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
          gl_FragColor.rgb += uPaintCoolShadow * ( 0.028 * wcShadowMask * uPaintHueShift * smoothstep( 0.008, 0.24, wcLuma + 0.035 ) );

          // 3. Grounded warm-sepia base contact-AO footing near board terrain surface
          float wcBaseAo = smoothstep( 0.0, 0.16, vPieceWorldPos.y );
          vec3 wcFootGrade = mix( uPaintFootTint, vec3( 1.0 ), wcBaseAo );
          gl_FragColor.rgb *= mix( vec3( 1.0 ), wcFootGrade, uPaintAoStrength );

          // 4. Subtle backlit Fresnel rim glow (warm sunlit cream in Day / cozy candlelight in Night)
          float wcNdVWorld = clamp( abs( dot( wcN, wcV ) ), 0.0, 1.0 );
          float wcFresnel = pow( max( 0.0001, 1.0 - wcNdVWorld ), 2.9 );
          gl_FragColor.rgb += uPaintRimColor * ( wcFresnel * mix( 0.35, 1.0, wcLitMask ) * uPaintRimStrength );

          // 5. Cold-pressed watercolor paper tooth & organic brushwork pigment variation (0 texture fetches)
          vec3 wcP = vPieceWorldPos * 16.0;
          float wcBrushA = sin( wcP.x * 1.13 + cos( wcP.z * 1.37 + wcP.y * 0.91 ) );
          float wcBrushB = cos( wcP.y * 1.71 - sin( wcP.x * 1.49 - wcP.z * 1.23 ) );
          float wcTooth = sin( wcP.x * 4.7 + wcP.z * 5.3 ) * cos( wcP.y * 5.1 - wcP.x * 3.9 );
          gl_FragColor.rgb *= ( 1.0 + ( wcBrushA * 0.45 + wcBrushB * 0.35 + wcTooth * 0.2 ) * uPaintGrainStrength );

          // 6. Real-time Warm-Sepia Pen-and-Ink Linework (architectural creases + organic grazing silhouette!)
          float nGrad = length( fwidth( wcNV ) );
          float creaseInk = smoothstep( 0.26, 0.72, nGrad ) * uInkStrength;
          float ndotv = clamp( abs( dot( wcNV, normalize( vViewPosition ) ) ), 0.0, 1.0 );
          float silInk = smoothstep( 0.68, 0.87, 1.0 - ndotv ) * uSilStrength;
          float inkFade = clamp( 1.25 - length( vViewPosition ) * 0.011, 0.64, 1.0 );
          float inkAmt = clamp( max( creaseInk, silInk ) * inkFade, 0.0, 0.74 );
          vec3 wcInkCol = min( gl_FragColor.rgb * 0.45, uPaintInkColor );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, wcInkCol, inkAmt );
        }
        #include <tonemapping_fragment>`
      );
  };
}

// Cached Procedural Micro-Bump/Roughness PBR Textures & Organic Courtyard / Kingsroad Materials!
// Strictly shares the exact 3 wc_piece_gouache_v1_{enamel,stone,metal} shader keys (0 extra compiles!)
interface SharedPieceTextures {
  stoneBump: THREE.CanvasTexture;
  jadeVein: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  contactAo: THREE.CanvasTexture;
  contactAoMat: THREE.MeshBasicMaterial;
  earthVergeMat: THREE.MeshStandardMaterial;
  courtyardStoneMat: THREE.MeshStandardMaterial;
  cobbleDarkMat: THREE.MeshStandardMaterial;
  mossTuftMat: THREE.MeshStandardMaterial;
  weatheredOakMat: THREE.MeshStandardMaterial;
}

let sharedTextures: SharedPieceTextures | null = null;

function createAshlarStoneBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9a9a9a';
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4;
      const colW = size / cols;
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = 142 + ((r * 31 + c * 47) % 34);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);
      }
      ctx.fillStyle = '#484848';
      ctx.fillRect(0, r * rowH, size, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createGemstoneVeinTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const twoPi = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      const v = (y / size) * twoPi;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * twoPi;
        const val =
          0.42 * Math.sin(u * 2 + Math.cos(v * 3) * 1.2) +
          0.32 * Math.cos(v * 3 - Math.sin(u * 2) * 1.3) +
          0.16 * Math.sin(u * 6 + v * 5) +
          0.1 * Math.cos(u * 11 - v * 9);
        const c = Math.max(0, Math.min(255, Math.round(128 + val * 82)));
        const idx = (y * size + x) * 4;
        d[idx] = c;
        d[idx + 1] = c;
        d[idx + 2] = c;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Silky isotropic satin-patina metal micro-variation (zero 3D-print horizontal banding lines!)
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const twoPi = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      const v = (y / size) * twoPi;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * twoPi;
        const m =
          0.45 * Math.sin(u * 2 + v * 2) +
          0.35 * Math.cos(u * 3 - v * 2) +
          0.2 * Math.sin(u * 5 + v * 4);
        const c = Math.max(0, Math.min(255, Math.round(132 + m * 22)));
        const idx = (y * size + x) * 4;
        d[idx] = c;
        d[idx + 1] = c;
        d[idx + 2] = c;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createPieceContactAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(cx, cy, size * 0.16, cx, cy, size * 0.49);
    grad.addColorStop(0.0, 'rgba(5, 10, 18, 0.72)');
    grad.addColorStop(0.62, 'rgba(5, 10, 18, 0.36)');
    grad.addColorStop(1.0, 'rgba(5, 10, 18, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getSharedPieceTextures(): SharedPieceTextures {
  if (sharedTextures) return sharedTextures;
  const stoneBump = createAshlarStoneBumpTexture();
  const jadeVein = createGemstoneVeinTexture();
  const brushedMetal = createBrushedMetalTexture();
  const contactAo = createPieceContactAoTexture();
  const contactAoMat = new THREE.MeshBasicMaterial({
    map: contactAo,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  // Organic Dorfromantik meadow-earth verge, weathered limestone courtyard cobbles, moss tufts & timber
  const earthVergeMat = new THREE.MeshStandardMaterial({
    color: 0x7a885e,
    roughness: 0.9,
    metalness: 0.0,
    bumpMap: stoneBump,
    bumpScale: 0.005,
  });
  const courtyardStoneMat = new THREE.MeshStandardMaterial({
    color: 0xb5aa96,
    roughness: 0.82,
    metalness: 0.04,
    bumpMap: stoneBump,
    bumpScale: 0.0085,
  });
  const cobbleDarkMat = new THREE.MeshStandardMaterial({
    color: 0x877d6d,
    roughness: 0.86,
    metalness: 0.04,
    bumpMap: stoneBump,
    bumpScale: 0.008,
  });
  const mossTuftMat = new THREE.MeshStandardMaterial({
    color: 0x5c8549,
    roughness: 0.86,
    metalness: 0.0,
  });
  const weatheredOakMat = new THREE.MeshStandardMaterial({
    color: 0x5e432c,
    roughness: 0.78,
    metalness: 0.04,
  });

  applyPainterlyPieceShader(earthVergeMat, 'stone');
  applyPainterlyPieceShader(courtyardStoneMat, 'stone');
  applyPainterlyPieceShader(cobbleDarkMat, 'stone');
  applyPainterlyPieceShader(mossTuftMat, 'stone');
  applyPainterlyPieceShader(weatheredOakMat, 'stone');

  sharedTextures = {
    stoneBump,
    jadeVein,
    brushedMetal,
    contactAo,
    contactAoMat,
    earthVergeMat,
    courtyardStoneMat,
    cobbleDarkMat,
    mossTuftMat,
    weatheredOakMat,
  };
  return sharedTextures;
}

function addContactAoBase(
  parent: THREE.Group,
  widthX: number,
  depthZ: number,
  y = 0.004
): void {
  const { contactAoMat } = getSharedPieceTextures();
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(widthX, depthZ), contactAoMat);
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = y;
  ao.renderOrder = 1;
  parent.add(ao);
}

function applyThemeToMaterialSet(house: HouseId, set: HouseMaterialSet, theme: 'citadel-day' | 'obsidian-night') {
  const isNight = theme === 'obsidian-night';
  switch (house) {
    case 'stark':
      set.glow.emissiveIntensity = isNight ? 2.2 : 0.85;
      if (set.specialGlass) {
        set.specialGlass.emissiveIntensity = isNight ? 0.85 : 0.28;
      }
      break;
    case 'lannister':
      set.glow.emissiveIntensity = isNight ? 2.3 : 0.9;
      break;
    case 'targaryen':
      set.glow.emissiveIntensity = isNight ? 2.9 : 1.45;
      break;
    case 'baratheon':
      set.glow.emissiveIntensity = isNight ? 2.6 : 1.15;
      break;
    case 'tyrell':
      set.glow.emissiveIntensity = isNight ? 1.9 : 0.65;
      break;
    case 'greyjoy':
      set.glow.emissiveIntensity = isNight ? 2.4 : 1.0;
      break;
    case 'martell':
      set.glow.emissiveIntensity = isNight ? 2.5 : 1.05;
      if (set.specialGlass) {
        set.specialGlass.emissiveIntensity = isNight ? 0.72 : 0.26;
      }
      break;
    case 'arryn':
      set.glow.emissiveIntensity = isNight ? 2.3 : 0.95;
      break;
  }
}

function smoothstepJS(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export type OutlandersRoadStyle =
  | 'roadDirtTrack'
  | 'roadFlagstone'
  | 'roadSlatePave'
  | 'roadGardenLane';

export function getOutlandersRoadStyle(house: HouseId): OutlandersRoadStyle {
  switch (house) {
    case 'stark':
    case 'greyjoy':
      return 'roadDirtTrack';
    case 'lannister':
    case 'arryn':
      return 'roadFlagstone';
    case 'targaryen':
    case 'baratheon':
      return 'roadSlatePave';
    case 'tyrell':
    case 'martell':
      return 'roadGardenLane';
  }
}

/**
 * Hand-painted alpha-feathered *Outlanders*-style material-varied road texture (`256×96`):
 * ZERO scattered grey pebble polka dots! Four authentic, tactile surface materials:
 *  1. `roadDirtTrack`  (Stark/Greyjoy): warm packed earth `#B99669` + twin soft cart-wheel ruts `#9D7B50`
 *  2. `roadFlagstone`  (Lannister/Arryn): smooth fitted honey-limestone paving `#D4C29A` + faint warm mortar seams
 *  3. `roadSlatePave`  (Targaryen/Baratheon): smooth weathered ash-slate paving `#9E988C` + warm ochre-earth verges
 *  4. `roadGardenLane` (Tyrell/Martell): sunlit warm terracotta-sandstone & packed-ochre garden lane `#D6B784`
 */
function createFeatheredRoadTexture(house: HouseId): THREE.CanvasTexture {
  const w = 256;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const style = getOutlandersRoadStyle(house);

  if (ctx) {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const dv = Math.abs(v - 0.5) * 2; // 0 at center, 1 at outer verge
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        const edgeNoise =
          0.1 * Math.sin(u * 17.0 + (v > 0.5 ? 2.1 : 0.4)) +
          0.065 * Math.cos(u * 35.0 - v * 6.0) +
          0.035 * Math.sin(u * 71.0 + v * 11.0);
        // Generous overlap at ends so adjacent road segments blend continuously into village courtyards!
        const endFade = smoothstepJS(0.0, 0.08, u) * smoothstepJS(0.0, 0.08, 1.0 - u);
        const sideAlpha = 1.0 - smoothstepJS(0.44 + edgeNoise, 0.92 + edgeNoise, dv);
        const alpha = Math.max(0, Math.min(1, sideAlpha * endFade));

        // Soft watercolor earth/stone paper tooth
        const grain =
          0.042 * Math.sin(u * 47.0 + v * 29.0) +
          0.028 * Math.cos(u * 97.0 - v * 37.0) +
          0.018 * Math.sin(u * 163.0 + v * 61.0);

        let r = 185;
        let g = 150;
        let b = 105;

        if (style === 'roadDirtTrack') {
          // Outlanders worn packed-earth dirt track (#B99669) + twin soft cart-wheel ruts (#9D7B50)
          const rutW =
            Math.exp(-Math.pow((dv - 0.34) / 0.14, 2)) * 0.72 +
            Math.exp(-Math.pow((dv - 0.0) / 0.18, 2)) * 0.12;
          const vergeGrass = smoothstepJS(0.54, 0.88, dv);
          r = 189 * (1 - rutW * 0.16) - vergeGrass * 24;
          g = 154 * (1 - rutW * 0.18) - vergeGrass * 8;
          b = 108 * (1 - rutW * 0.22) - vergeGrass * 16;
          // Subtle sunlit dusty crown down the middle between wheel tracks
          const crown = (1 - smoothstepJS(0.0, 0.22, dv)) * 10;
          r += crown;
          g += crown * 0.92;
          b += crown * 0.76;
        } else if (style === 'roadFlagstone') {
          // Smooth fitted honey-limestone ashlar paving (#D4C29A) with delicate warm mortar seams
          const rowF = v * 3.8;
          const row = Math.floor(rowF);
          const colF = u * 11.0 + (row % 2) * 0.5;
          const fx = colF - Math.floor(colF);
          const fy = rowF - Math.floor(rowF);
          const seamX = 1.0 - smoothstepJS(0.0, 0.075, Math.min(fx, 1 - fx));
          const seamY = 1.0 - smoothstepJS(0.0, 0.095, Math.min(fy, 1 - fy));
          const pavedMask = 1.0 - smoothstepJS(0.56 + edgeNoise * 0.35, 0.76, dv);
          const seam = Math.max(seamX, seamY) * pavedMask * 0.16;
          const slabVar = 0.96 + 0.08 * Math.sin(Math.floor(colF) * 13.7 + row * 19.3);
          const vergeR = 190;
          const vergeG = 164;
          const vergeB = 122;
          r = (212 * slabVar * (1 - seam)) * pavedMask + vergeR * (1 - pavedMask);
          g = (194 * slabVar * (1 - seam)) * pavedMask + vergeG * (1 - pavedMask);
          b = (154 * slabVar * (1 - seam)) * pavedMask + vergeB * (1 - pavedMask);
        } else if (style === 'roadSlatePave') {
          // Smooth weathered ash-slate Crownlands fitted paving (#9E988C) bordered by warm ochre earth verges!
          const rowF = v * 4.2;
          const row = Math.floor(rowF);
          const colF = u * 12.5 + (row % 2) * 0.45;
          const fx = colF - Math.floor(colF);
          const fy = rowF - Math.floor(rowF);
          const seamX = 1.0 - smoothstepJS(0.0, 0.07, Math.min(fx, 1 - fx));
          const seamY = 1.0 - smoothstepJS(0.0, 0.09, Math.min(fy, 1 - fy));
          const pavedMask = 1.0 - smoothstepJS(0.52 + edgeNoise * 0.35, 0.72, dv);
          const seam = Math.max(seamX, seamY) * pavedMask * 0.18;
          const slabVar = 0.95 + 0.09 * Math.cos(Math.floor(colF) * 11.3 + row * 23.1);
          const vergeR = 186;
          const vergeG = 158;
          const vergeB = 116;
          r = (158 * slabVar * (1 - seam)) * pavedMask + vergeR * (1 - pavedMask);
          g = (152 * slabVar * (1 - seam)) * pavedMask + vergeG * (1 - pavedMask);
          b = (140 * slabVar * (1 - seam)) * pavedMask + vergeB * (1 - pavedMask);
        } else {
          // Tyrell/Martell: sunlit warm packed-ochre & terracotta-sandstone garden gravel trail (#D6B784)
          const borderEdge =
            smoothstepJS(0.46, 0.56, dv) * (1.0 - smoothstepJS(0.62, 0.74, dv)) * 0.14;
          const warmWash = 0.5 + 0.5 * Math.sin(u * 14.0 + v * 5.0);
          r = 214 - borderEdge * 42 + warmWash * 7;
          g = 183 - borderEdge * 44 + warmWash * 5;
          b = 132 - borderEdge * 38 + warmWash * 3;
        }

        const shade = 1.0 + grain;
        const idx = (y * w + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(r * shade)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(g * shade)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(b * shade)));
        d[idx + 3] = Math.round(alpha * 234);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Hand-painted alpha-feathered *Outlanders* packed-earth village courtyard clearing (`256×256`):
 * Warm sunlit beaten earth fading organically into grass/snow/sand (ZERO polka-dot pebbles, ZERO bright circle!).
 */
function createFeatheredClearingTexture(
  house: HouseId,
  isCity: boolean
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const style = getOutlandersRoadStyle(house);

  // Harmonious warm packed-earth / sandstone yard tones matching the 4 Outlanders road families
  const baseRGB: [number, number, number] =
    style === 'roadFlagstone'
      ? [208, 189, 150]
      : style === 'roadSlatePave'
        ? [178, 166, 144]
        : style === 'roadGardenLane'
          ? [210, 182, 136]
          : [188, 158, 114];

  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const half = size * 0.5;
    const seed = isCity ? 1.9 : 0.7;

    for (let y = 0; y < size; y++) {
      const ny = (y - half) / half;
      for (let x = 0; x < size; x++) {
        const nx = (x - half) / half;
        const rad = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);

        // Organic scalloped village clearing edge (melts invisibly into the continent!)
        const edgeWave =
          0.088 * Math.sin(ang * 3 + seed) +
          0.056 * Math.cos(ang * 5 - seed * 1.3) +
          0.032 * Math.sin(ang * 8 + seed * 0.6);
        const effR = rad - edgeWave;

        const alpha = 1.0 - smoothstepJS(0.48, 0.92, effR);
        if (alpha <= 0.002) continue;

        const grain =
          0.044 * Math.sin(nx * 24 + ny * 19) + 0.03 * Math.cos(nx * 41 - ny * 33);
        const centerAo = 1.0 - 0.18 * (1.0 - smoothstepJS(0.16, 0.54, rad));
        const shade = (1.0 + grain) * centerAo;

        const idx = (y * size + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(baseRGB[0] * shade)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRGB[1] * shade)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRGB[2] * shade)));
        d[idx + 3] = Math.round(alpha * 224);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function getHouseMaterials(house: HouseId): HouseMaterialSet {
  const existing = materialCache.get(house);
  if (existing) return existing;

  const roadStyle = getOutlandersRoadStyle(house);
  const roadDecalTex = createFeatheredRoadTexture(house);
  const roadDecalMat = new THREE.MeshStandardMaterial({
    name: `RoadDecal_${roadStyle}`,
    map: roadDecalTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.16,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  roadDecalMat.userData = { ...roadDecalMat.userData, roadStyle };

  const settleClearingTex = createFeatheredClearingTexture(house, false);
  const settleClearingMat = new THREE.MeshStandardMaterial({
    name: `ClearingDecal_${house}_settle`,
    map: settleClearingTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.16,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const cityClearingTex = createFeatheredClearingTexture(house, true);
  const cityClearingMat = new THREE.MeshStandardMaterial({
    name: `ClearingDecal_${house}_city`,
    map: cityClearingTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.16,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  let set: HouseMaterialSet;

  // CONCEPT SHEET 09 HAND-PAINTED STORYBOOK ARCHITECTURAL PALETTE (ALL 8 GREAT HOUSES):
  // Warm natural limestone/plaster/granite/timber + harmonious muted watercolor roofs — ZERO plastic neon / jet-black!
  switch (house) {
    case 'stark': {
      // Concept Sheet 09 Top-Left: Northern Timber, Mossy Granite & Weathered Slate-Blue Roofs
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x6a7782, // Weathered northern slate-blue roof
          roughness: 0.72,
          metalness: 0.04,
          clearcoat: 0.08,
          clearcoatRoughness: 0.45,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xddd6c4, // Warm northern plaster & dressed stone
          roughness: 0.76,
          metalness: 0.02,
          clearcoat: 0.06,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xbcc4cc, // Satin antique brushed pewter
          metalness: 0.76,
          roughness: 0.34,
          clearcoat: 0.28,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x969994, // Weathered mossy northern granite
          roughness: 0.82,
          metalness: 0.04,
          clearcoat: 0.04,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x6e523a, // Warm weathered oak beams
          roughness: 0.82,
          metalness: 0.02,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xefece2, // Crisp ivory-linen Stark banner
          roughness: 0.68,
          metalness: 0.02,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf6db9b,
          emissive: 0xe8a43e,
          emissiveIntensity: 0.85,
          roughness: 0.24,
        }),
        specialGlass: new THREE.MeshPhysicalMaterial({
          color: 0x8cc9dc,
          emissive: 0x3b89a8,
          emissiveIntensity: 0.24,
          metalness: 0.04,
          roughness: 0.16,
          transparent: true,
          opacity: 0.78,
          depthWrite: true,
          transmission: 0,
          clearcoat: 0.65,
        }),
        specialAccent: new THREE.MeshPhysicalMaterial({
          color: 0xa8423b, // Muted autumn-crimson Weirwood canopy (zero neon!)
          roughness: 0.74,
          metalness: 0.0,
          clearcoat: 0.06,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'lannister': {
      // Concept Sheet 09 Top-Right: Westerlands Honey Limestone, Warm Terracotta-Crimson Roofs & Antique Gold
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0xb65c48, // Warm terracotta-crimson clay tiles
          roughness: 0.7,
          metalness: 0.02,
          clearcoat: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xdfcda6, // Sunlit honey limestone walls
          roughness: 0.74,
          metalness: 0.02,
          clearcoat: 0.06,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xd6ac4c, // Satin antique burnished gold
          metalness: 0.82,
          roughness: 0.28,
          clearcoat: 0.36,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xc8b288, // Warm Westerlands sandstone plinth
          roughness: 0.82,
          metalness: 0.03,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x6e4b32,
          roughness: 0.8,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xae3b32, // Rich heraldic Lannister crimson
          roughness: 0.66,
          metalness: 0.04,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf7df9c,
          emissive: 0xe6a13c,
          emissiveIntensity: 0.9,
          roughness: 0.24,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'targaryen': {
      // Concept Sheet 09 Bottom-Left: Weathered Warm Ash-Grey Medieval Stone Keep, Muted Antique-Burgundy Roofs
      // & Warm Cream Half-Timbered Plaster Gables (ZERO jet-black #111 or fire-engine red!)
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x8c4141, // Muted antique-burgundy / deep terracotta slate roofs
          roughness: 0.72,
          metalness: 0.04,
          clearcoat: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xe2d7c0, // Warm cream lime-plaster gables & cottages
          roughness: 0.78,
          metalness: 0.02,
          clearcoat: 0.04,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xc79b4b, // Warm antique gold-bronze heraldic trim
          metalness: 0.78,
          roughness: 0.3,
          clearcoat: 0.32,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x7a7578, // Weathered warm ash-grey medieval castle stone
          roughness: 0.82,
          metalness: 0.06,
          clearcoat: 0.06,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x59463a, // Dark weathered oak half-timber beams
          roughness: 0.82,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x9e3434, // Deep royal burgundy Targaryen pennant
          roughness: 0.66,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf7d89c,
          emissive: 0xe08d38,
          emissiveIntensity: 1.15,
          roughness: 0.22,
        }),
        specialAccent: new THREE.MeshStandardMaterial({
          color: 0x4d4a48, // Matte forged wrought iron for street lanterns
          metalness: 0.65,
          roughness: 0.45,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'baratheon': {
      // Concept Sheet 09 Bottom-Left: Stormlands Weathered Limestone, Warm Charcoal-Slate Roofs & Stag-Gold Banner
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x686860, // Warm charcoal-slate shingles
          roughness: 0.74,
          metalness: 0.04,
          clearcoat: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xc9be9f, // Weathered honey-ochre limestone walls
          roughness: 0.78,
          metalness: 0.03,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xd4a83e, // Warm burnished stag-gold
          metalness: 0.8,
          roughness: 0.28,
          clearcoat: 0.32,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xa69f8f, // Weathered stormland limestone masonry
          roughness: 0.82,
          metalness: 0.04,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x5c4633,
          roughness: 0.82,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xd9a732, // Heraldic Stormlands ochre-gold banner
          roughness: 0.66,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf7df9a,
          emissive: 0xe69f38,
          emissiveIntensity: 1.05,
          roughness: 0.22,
        }),
        specialAccent: new THREE.MeshStandardMaterial({
          color: 0x4e4c4a, // Matte forged wrought iron
          metalness: 0.68,
          roughness: 0.44,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'tyrell': {
      // Concept Sheet 09 Bottom-Right: Sunlit Cream Lime-Plaster, Soft Muted Sage-Moss Roofs & Warm Cedar
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x718b5d, // Soft muted sage-moss shingle roofs (ZERO neon emerald!)
          roughness: 0.74,
          metalness: 0.02,
          clearcoat: 0.06,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xeae0c8, // Sunlit warm cream lime-plaster (ZERO hospital white!)
          roughness: 0.76,
          metalness: 0.0,
          clearcoat: 0.04,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xd9b652, // Warm sunlit brass-gold rose finials
          metalness: 0.8,
          roughness: 0.28,
          clearcoat: 0.32,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xd5ccb6, // Warm pale Reach limestone
          roughness: 0.8,
          metalness: 0.02,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x7a5b40, // Warm cedar garden pergola beams
          roughness: 0.8,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x4d7d54, // Rich muted Reach sage-emerald heraldic banner
          roughness: 0.66,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf7e3a4,
          emissive: 0xe5b248,
          emissiveIntensity: 0.75,
          roughness: 0.24,
        }),
        specialAccent: new THREE.MeshPhysicalMaterial({
          color: 0x5a7c4a, // Storybook garden cypress green
          roughness: 0.82,
          clearcoat: 0.04,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'greyjoy': {
      // Iron Islands Weathered Coastal Sea-Granite, Driftwood Plaster & Storm-Slate Roofs
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x5e6b75, // Weathered storm-slate roofs (ZERO neon cyan!)
          roughness: 0.74,
          metalness: 0.04,
          clearcoat: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xcfc9bc, // Pale weathered driftwood-plaster
          roughness: 0.78,
          metalness: 0.02,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xb8864e, // Patinated antique sea-bronze
          metalness: 0.78,
          roughness: 0.34,
          clearcoat: 0.26,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x8c908c, // Weathered sea-granite
          roughness: 0.84,
          metalness: 0.05,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x665444, // Salt-weathered driftwood oak
          roughness: 0.82,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x3e758c, // Muted maritime slate-teal Greyjoy pennant
          roughness: 0.66,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf5dba0,
          emissive: 0xdca048,
          emissiveIntensity: 0.9,
          roughness: 0.24,
        }),
        specialAccent: new THREE.MeshStandardMaterial({
          color: 0x52585e,
          metalness: 0.65,
          roughness: 0.44,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'martell': {
      // Concept Sheet 09 Bottom-Right: Sun-Baked Dornish Ochre Sandstone & Warm Terracotta Roofs
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0xc2764a, // Warm sunlit terracotta clay tiles
          roughness: 0.72,
          metalness: 0.02,
          clearcoat: 0.06,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xe4cca0, // Sun-baked ochre lime-stucco
          roughness: 0.78,
          metalness: 0.02,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xd9ac46, // Warm hammered Rhoynish gold
          metalness: 0.8,
          roughness: 0.28,
          clearcoat: 0.34,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xd6b484, // Sun-baked Dornish sandstone
          roughness: 0.82,
          metalness: 0.02,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x7d563a,
          roughness: 0.8,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xc86832, // Warm saffron-terracotta Martell banner
          roughness: 0.66,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf7df9c,
          emissive: 0xe69c3c,
          emissiveIntensity: 0.95,
          roughness: 0.24,
        }),
        specialGlass: new THREE.MeshPhysicalMaterial({
          color: 0x5ba8a6, // Soft watercolor turquoise courtyard oasis
          emissive: 0x2c6e72,
          emissiveIntensity: 0.2,
          roughness: 0.22,
          clearcoat: 0.55,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }

    case 'arryn': {
      // Vale Pale Alpine Limestone & Soft Sky-Slate Roofs (ZERO electric blue or clinical white!)
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x6e859a, // Soft alpine sky-slate shingles
          roughness: 0.72,
          metalness: 0.04,
          clearcoat: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xddd8cc, // Pale warm alpine limestone
          roughness: 0.76,
          metalness: 0.0,
          clearcoat: 0.06,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xc8cfd6, // Satin antique silver
          metalness: 0.78,
          roughness: 0.3,
          clearcoat: 0.3,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xa8aead, // Cool alpine grey-limestone crag
          roughness: 0.82,
          metalness: 0.04,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x685645,
          roughness: 0.8,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x4d719a, // Muted royal Vale sky-blue pennant
          roughness: 0.66,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xf7e3aa,
          emissive: 0xdfb25c,
          emissiveIntensity: 0.85,
          roughness: 0.24,
        }),
        roadDecalTex,
        roadDecalMat,
        settleClearingTex,
        settleClearingMat,
        cityClearingTex,
        cityClearingMat,
      };
      break;
    }
  }

  const tex = getSharedPieceTextures();
  set.primary.bumpMap = tex.stoneBump;
  set.primary.bumpScale = 0.005;
  set.secondary.bumpMap = tex.stoneBump;
  set.secondary.bumpScale = 0.006;
  set.stone.bumpMap = tex.stoneBump;
  set.stone.bumpScale = 0.0085;
  set.metal.bumpMap = tex.brushedMetal;
  set.metal.bumpScale = 0.0025;
  set.metal.roughnessMap = tex.brushedMetal;

  // Hand-painted storybook matte-satin finishes (zero glossy plastic clearcoat!)
  set.primary.roughness = Math.max(set.primary.roughness, 0.66);
  set.primary.clearcoat = Math.min(set.primary.clearcoat, 0.1);
  set.primary.clearcoatRoughness = Math.max(set.primary.clearcoatRoughness, 0.42);
  set.secondary.roughness = Math.max(set.secondary.roughness, 0.72);
  set.secondary.clearcoat = Math.min(set.secondary.clearcoat, 0.08);
  set.stone.roughness = Math.max(set.stone.roughness, 0.78);
  set.stone.clearcoat = Math.min(set.stone.clearcoat, 0.06);
  set.metal.roughness = Math.max(set.metal.roughness, 0.28);
  set.metal.clearcoat = Math.min(set.metal.clearcoat, 0.34);
  set.timber.roughness = Math.max(set.timber.roughness, 0.78);
  set.banner.roughness = Math.max(set.banner.roughness, 0.66);

  // Inject shared deterministic painterly gouache shader across all architectural & faction materials (excluding glow/glass)
  applyPainterlyPieceShader(set.primary, 'enamel');
  applyPainterlyPieceShader(set.secondary, 'stone');
  applyPainterlyPieceShader(set.stone, 'stone');
  applyPainterlyPieceShader(set.metal, 'metal');
  applyPainterlyPieceShader(set.timber, 'stone');
  applyPainterlyPieceShader(set.banner, 'stone');
  if (set.specialAccent) {
    applyPainterlyPieceShader(
      set.specialAccent,
      house === 'baratheon' || house === 'greyjoy' || house === 'targaryen' ? 'metal' : 'stone'
    );
  }

  syncPainterlyPieceUniforms(activeTheme);
  applyThemeToMaterialSet(house, set, activeTheme);
  materialCache.set(house, set);
  return set;
}

export function setHousePiecesTheme(theme: 'citadel-day' | 'obsidian-night'): void {
  activeTheme = theme;
  syncPainterlyPieceUniforms(theme);
  for (const [house, set] of materialCache.entries()) {
    applyThemeToMaterialSet(house, set, theme);
  }
}

export function disposeHousePiece(piece: THREE.Object3D): void {
  piece.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      child.geometry.dispose();
    }
  });
}

export function disposeHousePieceMaterials(): void {
  for (const set of materialCache.values()) {
    set.primary.dispose();
    set.secondary.dispose();
    set.metal.dispose();
    set.stone.dispose();
    set.timber.dispose();
    set.banner.dispose();
    set.glow.dispose();
    set.specialGlass?.dispose();
    set.specialAccent?.dispose();
    set.roadDecalTex.dispose();
    set.roadDecalMat.dispose();
    set.settleClearingTex.dispose();
    set.settleClearingMat.dispose();
    set.cityClearingTex.dispose();
    set.cityClearingMat.dispose();
  }
  materialCache.clear();
  if (sharedTextures) {
    sharedTextures.stoneBump.dispose();
    sharedTextures.jadeVein.dispose();
    sharedTextures.brushedMetal.dispose();
    sharedTextures.contactAo.dispose();
    sharedTextures.contactAoMat.dispose();
    sharedTextures.earthVergeMat.dispose();
    sharedTextures.courtyardStoneMat.dispose();
    sharedTextures.cobbleDarkMat.dispose();
    sharedTextures.mossTuftMat.dispose();
    sharedTextures.weatheredOakMat.dispose();
    sharedTextures = null;
  }
}

function shadowMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  cast = true,
  receive = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/**
 * Shared helper: builds a TRUE GROUND-FLUSH alpha-feathered earthen & flagstone Village Clearing (#347)
 * (ZERO thick green/grey raised mounds, ZERO poker-chip rings!).
 * Buildings grow directly out of the natural terrain at y = 0.047 while a compact buried stone
 * retaining footing underneath keeps coastal cliff settlements watertight!
 */
function addVertexPlinth(
  group: THREE.Group,
  mats: HouseMaterialSet,
  radius: number,
  _height: number,
  isCity: boolean
): void {
  const shared = getSharedPieceTextures();
  const groundY = 0.047;

  // 1. Paper-thin alpha-feathered earthen & flagstone village clearing decal melting 100% into terrain!
  const decalSize = radius * (isCity ? 2.48 : 2.55);
  const clearingDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(decalSize, decalSize),
    isCity ? mats.cityClearingMat : mats.settleClearingMat
  );
  clearingDecal.rotation.x = -Math.PI / 2;
  clearingDecal.position.y = groundY + 0.0025;
  clearingDecal.receiveShadow = true;
  clearingDecal.renderOrder = 2;
  group.add(clearingDecal);

  // 2. Compact stone retaining footing strictly UNDER building footprint (invisible on inland grass; prevents coastal cliff hover!)
  const footing = shadowMesh(
    new THREE.CylinderGeometry(radius * 0.66, radius * 0.72, 0.145, 16),
    shared.courtyardStoneMat,
    false,
    true
  );
  footing.position.y = groundY - 0.074;
  group.add(footing);

  // 3. Soft mossy garden tufts tucked naturally beside the yard edges (ZERO scattered grey polka-dot pebbles!)
  const tuftCount = isCity ? 3 : 2;
  for (let i = 0; i < tuftCount; i++) {
    const a = (i / tuftCount) * Math.PI * 2 + 1.15;
    const dist = radius * (isCity ? 0.84 : 0.8);
    const detail = shadowMesh(
      new THREE.DodecahedronGeometry(isCity ? 0.026 : 0.022, 0),
      shared.mossTuftMat,
      true,
      true
    );
    detail.scale.set(1.25, 0.56, 1.0);
    detail.position.set(Math.cos(a) * dist, groundY + 0.008, Math.sin(a) * dist);
    group.add(detail);
  }

  // 5. Crisp grounded House Gate Banner Standard (planted cleanly into the village clearing for instant 8P read!)
  if (!isCity) {
    addBannerStandard(
      group,
      mats,
      -radius * 0.72,
      groundY,
      radius * 0.56,
      0.27,
      0.088,
      0.105
    );
  }
}

function addBannerStandard(
  parent: THREE.Group,
  mats: HouseMaterialSet,
  x: number,
  y: number,
  z: number,
  poleHeight: number,
  flagW = 0.085,
  flagH = 0.11
): THREE.Group {
  const std = new THREE.Group();
  std.position.set(x, y, z);
  parent.add(std);

  const pole = shadowMesh(
    new THREE.CylinderGeometry(0.008, 0.01, poleHeight, 12),
    mats.metal
  );
  pole.position.y = poleHeight * 0.5;
  std.add(pole);

  const finial = shadowMesh(new THREE.OctahedronGeometry(0.02, 0), mats.metal);
  finial.position.y = poleHeight + 0.016;
  std.add(finial);

  // Sculpted fluttering swallowtail cloth banner (curved Shape — zero stiff rectangular boxes!)
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.quadraticCurveTo(flagW * 0.5, 0.014, flagW, 0.004);
  flagShape.lineTo(flagW * 0.78, -flagH * 0.5);
  flagShape.lineTo(flagW, -flagH);
  flagShape.quadraticCurveTo(flagW * 0.5, -flagH + 0.012, 0, -flagH * 0.95);
  flagShape.closePath();

  const flag = shadowMesh(
    new THREE.ExtrudeGeometry(flagShape, { depth: 0.006, bevelEnabled: false }),
    mats.banner
  );
  flag.position.set(0.006, poleHeight - 0.008, -0.003);
  std.add(flag);

  const crossbar = shadowMesh(
    new THREE.CylinderGeometry(0.006, 0.006, flagW + 0.01, 8),
    mats.metal
  );
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(flagW * 0.5 + 0.005, poleHeight - 0.006, 0);
  std.add(crossbar);

  return std;
}

/**
 * Helper: builds a beveled chamfered architectural block (never a raw sharp-edged BoxGeometry!)
 */
function createBeveledBlockGeo(
  widthX: number,
  heightY: number,
  depthZ: number,
  bevel = 0.012
): THREE.BufferGeometry {
  const hw = Math.max(0.005, widthX * 0.5 - bevel);
  const hd = Math.max(0.005, depthZ * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.005, heightY - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel - heightY * 0.5, 0);
  return geo;
}

// ============================================================================
// STEP 3A: CONCEPT SHEET 09 ORGANIC MEDIEVAL COUNTRY ROADS (#364)
// Natural warm sunlit ochre dirt & irregular pale-sandstone cobbles (ZERO
// painted stripes, ZERO railway tracks!) + ONE upright House banner standard
// + asymmetric Concept-Sheet-09 roadside storytelling (fence / stone wall /
// glowing street lanterns / flowering hedgerow)!
// ============================================================================
function roadSCurveZ(x: number, halfLen = 0.83): number {
  const t = Math.max(-1, Math.min(1, x / halfLen));
  return Math.sin(t * Math.PI) * 0.062;
}

function createGroundFlushSCurvedRoadGeo(
  length = 1.66,
  width = 0.44,
  segs = 18
): THREE.BufferGeometry {
  const halfLen = length * 0.5;
  const halfW = width * 0.5;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = -halfLen + u * length;
    const zc = roadSCurveZ(x, halfLen);
    const dzdx = (Math.cos((x / halfLen) * Math.PI) * Math.PI * 0.062) / halfLen;
    const invLen = 1 / Math.hypot(1, dzdx);
    const nx = -dzdx * invLen;
    const nz = 1 * invLen;

    positions.push(x - nx * halfW, 0, zc - nz * halfW);
    normals.push(0, 1, 0);
    uvs.push(u, 0);

    positions.push(x + nx * halfW, 0, zc + nz * halfW);
    normals.push(0, 1, 0);
    uvs.push(u, 1);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function addGroundFlushCountryRoadBase(
  group: THREE.Group,
  house: HouseId,
  mats: HouseMaterialSet
): number {
  const shared = getSharedPieceTextures();
  const groundY = 0.047;
  const style = getOutlandersRoadStyle(house);

  // 1. Paper-thin alpha-feathered gently S-curved *Outlanders* road ribbon (ZERO grey pebble dots, ZERO stripes!)
  // Extended cleanly to 1.88 length so adjacent road segments overlap seamlessly into Settlement/City courtyards!
  const ribbon = new THREE.Mesh(
    createGroundFlushSCurvedRoadGeo(1.88, 0.42, 20),
    mats.roadDecalMat
  );
  ribbon.name = `OutlandersRoadRibbon_${style}`;
  ribbon.position.y = groundY + 0.0025;
  ribbon.receiveShadow = true;
  ribbon.renderOrder = 2;
  group.add(ribbon);

  // 2. For Outlanders worn packed-earth dirt tracks (Stark/Greyjoy): 3 ultra-flush weathered timber duckboard planks
  //    tucked across a soft mud patch (h = 0.006 — ZERO scattered grey pebbles anywhere!)
  if (style === 'roadDirtTrack') {
    for (const [px, rot] of [
      [-0.22, 0.14],
      [-0.14, 0.08],
      [-0.06, 0.03],
    ] as const) {
      const plank = shadowMesh(
        new THREE.BoxGeometry(0.052, 0.006, 0.195),
        shared.weatheredOakMat,
        false,
        true
      );
      plank.position.set(px, groundY + 0.0032, roadSCurveZ(px));
      plank.rotation.y = rot;
      group.add(plank);
    }
  }

  return groundY;
}

export function createHouseRoad(house: HouseId): THREE.Group {
  const group = new THREE.Group();
  group.name = `Road_${house}`;
  const mats = getHouseMaterials(house);
  const shared = getSharedPieceTextures();

  const groundY = addGroundFlushCountryRoadBase(group, house, mats);

  // ONE graceful upright medieval heraldic House Banner Standard beside the bend (crisp 8P House ownership!)
  const bX = 0.04;
  const bZ = roadSCurveZ(bX) - 0.145;
  const postBase = shadowMesh(
    new THREE.CylinderGeometry(0.024, 0.036, 0.034, 7),
    shared.courtyardStoneMat
  );
  postBase.position.set(bX, groundY + 0.015, bZ);
  group.add(postBase);
  const mainStd = addBannerStandard(group, mats, bX, groundY + 0.024, bZ, 0.25, 0.092, 0.115);

  // Asymmetric Concept-Sheet-09 roadside storytelling (flanks ONE side of the S-curve, never double rails!)
  switch (house) {
    case 'stark':
    case 'greyjoy': {
      // Weathered split-rail timber fence section + mossy roadside boulders!
      const fenceXs = [-0.46, -0.26, -0.06];
      for (const fx of fenceXs) {
        const fz = roadSCurveZ(fx) + 0.148;
        const post = shadowMesh(
          new THREE.CylinderGeometry(0.01, 0.013, 0.088, 6),
          shared.weatheredOakMat
        );
        post.position.set(fx, groundY + 0.042, fz);
        post.rotation.z = (fx + 0.26) * 0.15;
        group.add(post);
      }
      for (const ry of [0.034, 0.066]) {
        const rail = shadowMesh(
          new THREE.BoxGeometry(0.42, 0.012, 0.014),
          shared.weatheredOakMat
        );
        rail.position.set(-0.26, groundY + ry, roadSCurveZ(-0.26) + 0.148);
        rail.rotation.y = 0.16;
        group.add(rail);
      }
      for (const [rx, side, s] of [
        [0.34, 1, 0.034],
        [0.44, 1, 0.022],
        [-0.36, -1, 0.026],
      ] as const) {
        const rock = shadowMesh(
          new THREE.DodecahedronGeometry(s, 0),
          shared.courtyardStoneMat
        );
        rock.scale.set(1.3, 0.65, 1.0);
        rock.position.set(rx, groundY + s * 0.45, roadSCurveZ(rx) + side * 0.15);
        group.add(rock);
      }
      if (house === 'stark') {
        const wolfSigil = shadowMesh(new THREE.OctahedronGeometry(0.015, 0), mats.secondary);
        wolfSigil.scale.set(1.2, 0.8, 0.4);
        wolfSigil.position.set(0.048, 0.185, 0.007);
        mainStd.add(wolfSigil);
      }
      break;
    }

    case 'lannister':
    case 'arryn': {
      // Low mossy dry-stone verge wall segment + tiny roadside wildflowers!
      for (let i = 0; i < 4; i++) {
        const wx = -0.44 + i * 0.12;
        const wz = roadSCurveZ(wx) + 0.148;
        const block = shadowMesh(
          createBeveledBlockGeo(0.115, 0.056 + (i % 2) * 0.01, 0.048, 0.008),
          i % 2 === 0 ? shared.courtyardStoneMat : mats.secondary
        );
        block.position.set(wx, groundY + 0.028, wz);
        block.rotation.y = 0.12 - i * 0.05;
        group.add(block);
      }
      for (const [tx, side] of [
        [0.32, 1],
        [0.44, -1],
        [-0.32, -1],
      ] as const) {
        const tuft = shadowMesh(new THREE.DodecahedronGeometry(0.024, 0), shared.mossTuftMat);
        tuft.scale.set(1.2, 0.65, 1.1);
        tuft.position.set(tx, groundY + 0.014, roadSCurveZ(tx) + side * 0.152);
        group.add(tuft);
        const blossom = shadowMesh(
          new THREE.DodecahedronGeometry(0.011, 0),
          house === 'lannister' ? mats.metal : mats.primary
        );
        blossom.position.set(tx + 0.008, groundY + 0.028, roadSCurveZ(tx) + side * 0.152);
        group.add(blossom);
      }
      break;
    }

    case 'targaryen':
    case 'baratheon': {
      // Twin cozy wrought-iron miniature glowing street lanterns + mossy roadside fieldstones!
      const ironMat = mats.specialAccent ?? mats.timber;
      for (const [lx, side] of [
        [-0.38, 1],
        [0.38, -1],
      ] as const) {
        const lz = roadSCurveZ(lx) + side * 0.145;
        const post = shadowMesh(new THREE.CylinderGeometry(0.009, 0.013, 0.13, 8), ironMat);
        post.position.set(lx, groundY + 0.065, lz);
        group.add(post);
        const lamp = shadowMesh(
          new THREE.OctahedronGeometry(0.022, 0),
          mats.glow,
          false,
          false
        );
        lamp.position.set(lx, groundY + 0.138, lz);
        group.add(lamp);
        const cap = shadowMesh(new THREE.ConeGeometry(0.024, 0.022, 6), ironMat);
        cap.position.set(lx, groundY + 0.158, lz);
        group.add(cap);
        const rock = shadowMesh(new THREE.DodecahedronGeometry(0.026, 0), shared.cobbleDarkMat);
        rock.scale.set(1.25, 0.6, 1.0);
        rock.position.set(lx + 0.05, groundY + 0.014, lz + side * 0.018);
        group.add(rock);
      }
      if (house === 'baratheon') {
        for (const aSide of [-1, 1] as const) {
          const antler = shadowMesh(new THREE.ConeGeometry(0.006, 0.052, 4), mats.metal);
          antler.position.set(aSide * 0.019, 0.28, 0);
          antler.rotation.z = -aSide * 0.56;
          mainStd.add(antler);
        }
      }
      break;
    }

    case 'tyrell':
    case 'martell': {
      // Flowering golden-rose / sunlit garden hedgerow + tiny slender cypress/olive shrub!
      for (let i = 0; i < 4; i++) {
        const hx = -0.44 + i * 0.12;
        const hz = roadSCurveZ(hx) + 0.148;
        const bush = shadowMesh(new THREE.DodecahedronGeometry(0.044, 0), shared.mossTuftMat);
        bush.scale.set(1.25, 0.78, 0.95);
        bush.position.set(hx, groundY + 0.028, hz);
        group.add(bush);
        const bloom = shadowMesh(
          new THREE.DodecahedronGeometry(0.013, 0),
          house === 'tyrell' ? mats.metal : mats.primary
        );
        bloom.position.set(hx + 0.01, groundY + 0.056, hz);
        group.add(bloom);
      }
      // Tiny slender garden cypress / olive sapling on opposite verge
      const sx = 0.38;
      const sz = roadSCurveZ(sx) - 0.155;
      const trunk = shadowMesh(
        new THREE.CylinderGeometry(0.008, 0.012, 0.055, 6),
        shared.weatheredOakMat
      );
      trunk.position.set(sx, groundY + 0.026, sz);
      group.add(trunk);
      const crown = shadowMesh(
        house === 'tyrell'
          ? new THREE.ConeGeometry(0.036, 0.14, 10)
          : new THREE.DodecahedronGeometry(0.045, 0),
        shared.mossTuftMat
      );
      crown.position.set(sx, groundY + (house === 'tyrell' ? 0.1 : 0.072), sz);
      group.add(crown);
      break;
    }
  }

  return group;
}

// ============================================================================
// STEP 3B: CONCEPT SHEET 09 COZY 2-COTTAGE STORYBOOK SETTLEMENT HAMLETS (#364)
// Warm lived-in Main Cottage + Flanking Annex Cottage angled organically around
// a cobbled farmyard with mossy stone/fence/hedge wall, warm glowing mullioned
// windows, stone chimney w/ tiny curling smoke puff & crisp House banner!
// ============================================================================
interface StorybookCottageOpts {
  w: number;
  h: number;
  d: number;
  x: number;
  z: number;
  rotY: number;
  wallMat: THREE.Material;
  roofMat: THREE.Material;
  trimMat: THREE.Material;
  glowMat: THREE.Material;
  chimney?: boolean;
  smoke?: boolean;
  hipRoof?: boolean;
  eavesStripeMat?: THREE.Material;
}

function addStorybookCottage(
  parent: THREE.Group,
  y0: number,
  opts: StorybookCottageOpts
): THREE.Group {
  const shared = getSharedPieceTextures();
  const c = new THREE.Group();
  c.position.set(opts.x, y0, opts.z);
  c.rotation.y = opts.rotY;
  parent.add(c);

  // Subtle dressed-stone foundation sill hugging the dirt yard cleanly
  const sill = shadowMesh(
    createBeveledBlockGeo(opts.w + 0.014, 0.024, opts.d + 0.014, 0.004),
    shared.cobbleDarkMat
  );
  sill.position.y = 0.01;
  c.add(sill);

  // Beveled warm masonry / plaster walls
  const walls = shadowMesh(
    createBeveledBlockGeo(opts.w, opts.h, opts.d, 0.01),
    opts.wallMat
  );
  walls.position.y = opts.h * 0.5 + 0.012;
  c.add(walls);

  // Timber eaves beam / decorative trim band
  const beam = shadowMesh(
    createBeveledBlockGeo(opts.w + 0.012, 0.016, opts.d + 0.012, 0.003),
    opts.eavesStripeMat ?? opts.trimMat
  );
  beam.position.y = opts.h + 0.004;
  c.add(beam);

  // Steep overhanging pitched storybook gable roof (or warm tiled hipped roof)
  const roofH = opts.d * 0.72;
  if (opts.hipRoof) {
    const hipGeo = new THREE.ConeGeometry(Math.max(opts.w, opts.d) * 0.78, roofH, 4);
    hipGeo.rotateY(Math.PI / 4);
    const hip = shadowMesh(hipGeo, opts.roofMat);
    hip.scale.set(opts.w / Math.max(opts.w, opts.d), 1.0, opts.d / Math.max(opts.w, opts.d));
    hip.position.y = opts.h + 0.012 + roofH * 0.5;
    c.add(hip);
  } else {
    const gable = shadowMesh(
      new THREE.CylinderGeometry(opts.d * 0.64, opts.d * 0.64, opts.w + 0.036, 3),
      opts.roofMat
    );
    gable.rotation.z = Math.PI / 2;
    gable.rotation.x = Math.PI / 2;
    gable.scale.set(1.0, 1.0, 0.92);
    gable.position.y = opts.h + 0.01 + opts.d * 0.34;
    c.add(gable);
  }

  // Warm glowing amber mullioned windows on front & back + recessed dark-timber doorway
  const winCount = opts.w > 0.16 ? 2 : 1;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < winCount; i++) {
      const wx = winCount === 2 ? (i === 0 ? -opts.w * 0.24 : opts.w * 0.24) : 0;
      const win = shadowMesh(
        new THREE.BoxGeometry(0.026, 0.034, 0.008),
        opts.glowMat,
        false,
        false
      );
      win.position.set(wx, opts.h * 0.54 + 0.01, side * (opts.d * 0.5 + 0.002));
      c.add(win);
    }
  }
  const door = shadowMesh(
    new THREE.BoxGeometry(0.032, 0.052, 0.01),
    opts.trimMat
  );
  door.position.set(0, 0.034, opts.d * 0.5 + 0.002);
  c.add(door);

  // Stone hearth chimney + tiny curling warm-ivory smoke puffs!
  if (opts.chimney) {
    const chimH = opts.h + roofH * 0.88 + 0.045;
    const chim = shadowMesh(
      new THREE.BoxGeometry(0.032, chimH, 0.032),
      shared.courtyardStoneMat
    );
    chim.position.set(-opts.w * 0.32, chimH * 0.5 + 0.01, -opts.d * 0.22);
    c.add(chim);

    if (opts.smoke) {
      for (const [ox, oy, oz, r] of [
        [0.01, chimH + 0.036, -0.005, 0.018],
        [0.034, chimH + 0.068, -0.014, 0.024],
      ] as const) {
        const puff = shadowMesh(
          new THREE.DodecahedronGeometry(r, 0),
          shared.courtyardStoneMat,
          false,
          false
        );
        puff.position.set(-opts.w * 0.32 + ox, oy, -opts.d * 0.22 + oz);
        c.add(puff);
      }
    }
  }

  return c;
}

function addHamletYardEnclosure(
  parent: THREE.Group,
  y0: number,
  radius: number,
  kind: 'fence' | 'stone' | 'hedge',
  wallMat: THREE.Material
): void {
  const shared = getSharedPieceTextures();
  // Partial cozy courtyard wall/fence/hedge around the back-to-front arc (leaving an open front gate!)
  const angles = [-2.4, -1.75, -1.1, 1.15, 1.85, 2.5];
  for (const a of angles) {
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    if (kind === 'fence') {
      const post = shadowMesh(
        new THREE.CylinderGeometry(0.009, 0.011, 0.068, 6),
        shared.weatheredOakMat
      );
      post.position.set(x, y0 + 0.032, z);
      parent.add(post);
      const rail = shadowMesh(
        new THREE.BoxGeometry(0.11, 0.011, 0.012),
        shared.weatheredOakMat
      );
      rail.position.set(x, y0 + 0.042, z);
      rail.rotation.y = -a + Math.PI / 2;
      parent.add(rail);
    } else if (kind === 'hedge') {
      const bush = shadowMesh(new THREE.DodecahedronGeometry(0.038, 0), shared.mossTuftMat);
      bush.scale.set(1.4, 0.8, 0.9);
      bush.position.set(x, y0 + 0.024, z);
      bush.rotation.y = -a;
      parent.add(bush);
    } else {
      const wallSeg = shadowMesh(
        createBeveledBlockGeo(0.115, 0.048, 0.034, 0.006),
        wallMat
      );
      wallSeg.position.set(x, y0 + 0.024, z);
      wallSeg.rotation.y = -a + Math.PI / 2;
      parent.add(wallSeg);
    }
  }
}

export function createHouseSettlement(house: HouseId): THREE.Group {
  const group = new THREE.Group();
  group.name = `Settlement_${house}`;
  const mats = getHouseMaterials(house);
  const shared = getSharedPieceTextures();

  // Buildings rise DIRECTLY out of the ground-flush alpha-feathered village clearing (y0 = 0.047)!
  addVertexPlinth(group, mats, 0.31, 0, false);
  const y0 = 0.047;

  // Stacked miniature firewood / supply barrel nestled cleanly by the hamlet yard
  for (let k = 0; k < 2; k++) {
    const log = shadowMesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.068, 6),
      shared.weatheredOakMat
    );
    log.rotation.z = Math.PI / 2;
    log.rotation.y = 0.6;
    log.position.set(-0.04, y0 + 0.012 + k * 0.015, 0.165);
    group.add(log);
  }

  switch (house) {
    case 'stark': {
      // Northern 2-Cottage Timber & Snow-Slate Hamlet + split-rail fence + crimson Weirwood sapling!
      addStorybookCottage(group, y0, {
        w: 0.2,
        h: 0.135,
        d: 0.145,
        x: -0.075,
        z: -0.055,
        rotY: -0.18,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.timber,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.145,
        h: 0.105,
        d: 0.118,
        x: 0.105,
        z: 0.03,
        rotY: 0.68,
        wallMat: mats.stone,
        roofMat: mats.primary,
        trimMat: mats.timber,
        glowMat: mats.glow,
        chimney: true,
      });
      addHamletYardEnclosure(group, y0, 0.255, 'fence', shared.courtyardStoneMat);
      // Tiny bone-white Weirwood sapling with crimson foliage
      const trunk = shadowMesh(new THREE.CylinderGeometry(0.012, 0.019, 0.095, 8), mats.primary);
      trunk.position.set(0.09, y0 + 0.048, -0.145);
      group.add(trunk);
      const canopy = shadowMesh(
        new THREE.DodecahedronGeometry(0.052, 0),
        mats.specialAccent ?? mats.banner
      );
      canopy.scale.set(1.18, 0.82, 1.18);
      canopy.position.set(0.09, y0 + 0.115, -0.145);
      group.add(canopy);
      break;
    }

    case 'lannister': {
      // Sunlit Westerlands Golden-Travertine & Crimson-Tiled 2-Cottage Hamlet + sandstone garden wall!
      addStorybookCottage(group, y0, {
        w: 0.205,
        h: 0.142,
        d: 0.15,
        x: -0.075,
        z: -0.05,
        rotY: -0.15,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.148,
        h: 0.11,
        d: 0.122,
        x: 0.105,
        z: 0.035,
        rotY: 0.62,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        hipRoof: true,
      });
      addHamletYardEnclosure(group, y0, 0.258, 'stone', mats.secondary);
      const finial = shadowMesh(new THREE.DodecahedronGeometry(0.022, 0), mats.metal);
      finial.position.set(-0.075, y0 + 0.275, -0.05);
      group.add(finial);
      break;
    }

    case 'targaryen': {
      // Concept Sheet 09 Bottom-Left: Crownlands Warm Cream Half-Timbered 2-Cottage Hamlet w/ Antique-Burgundy Roofs!
      addStorybookCottage(group, y0, {
        w: 0.2,
        h: 0.142,
        d: 0.145,
        x: -0.075,
        z: -0.055,
        rotY: -0.2,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.timber,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.145,
        h: 0.108,
        d: 0.118,
        x: 0.105,
        z: 0.035,
        rotY: 0.64,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.timber,
        glowMat: mats.glow,
        chimney: true,
      });
      addHamletYardEnclosure(group, y0, 0.252, 'stone', mats.stone);
      // Warm forged-iron courtyard lantern post
      const lanternPost = shadowMesh(
        new THREE.CylinderGeometry(0.011, 0.015, 0.095, 8),
        mats.specialAccent ?? mats.timber
      );
      lanternPost.position.set(0.09, y0 + 0.048, -0.145);
      group.add(lanternPost);
      const ember = shadowMesh(new THREE.OctahedronGeometry(0.022, 0), mats.glow, false, false);
      ember.position.set(0.09, y0 + 0.106, -0.145);
      group.add(ember);
      break;
    }

    case 'baratheon': {
      // Stormlands Heavy Timbered Stone 2-Cottage Hamlet w/ warm honey-gold pitched roofs & mossy hedgerow!
      addStorybookCottage(group, y0, {
        w: 0.205,
        h: 0.14,
        d: 0.15,
        x: -0.075,
        z: -0.05,
        rotY: -0.16,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.timber,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.148,
        h: 0.108,
        d: 0.122,
        x: 0.105,
        z: 0.035,
        rotY: 0.6,
        wallMat: mats.stone,
        roofMat: mats.primary,
        trimMat: mats.timber,
        glowMat: mats.glow,
        chimney: true,
      });
      addHamletYardEnclosure(group, y0, 0.258, 'hedge', mats.stone);
      const sconce = shadowMesh(new THREE.CylinderGeometry(0.011, 0.015, 0.1, 8), mats.timber);
      sconce.position.set(0.09, y0 + 0.05, -0.145);
      group.add(sconce);
      const flame = shadowMesh(new THREE.ConeGeometry(0.018, 0.042, 8), mats.glow, false, false);
      flame.position.set(0.09, y0 + 0.115, -0.145);
      group.add(flame);
      break;
    }

    case 'tyrell': {
      // Reach Sunlit Cream-Limestone 2-Cottage Villa Hamlet w/ emerald tiled roofs, vine pergola & cypress!
      addStorybookCottage(group, y0, {
        w: 0.2,
        h: 0.142,
        d: 0.145,
        x: -0.075,
        z: -0.055,
        rotY: -0.18,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.145,
        h: 0.11,
        d: 0.118,
        x: 0.105,
        z: 0.035,
        rotY: 0.65,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        hipRoof: true,
      });
      addHamletYardEnclosure(group, y0, 0.258, 'hedge', mats.secondary);
      // Slender emerald cypress + golden rose trellis finial
      const cypress = shadowMesh(
        new THREE.ConeGeometry(0.032, 0.145, 10),
        mats.specialAccent ?? mats.primary
      );
      cypress.position.set(0.095, y0 + 0.072, -0.145);
      group.add(cypress);
      const roseFinial = shadowMesh(new THREE.DodecahedronGeometry(0.022, 0), mats.metal);
      roseFinial.position.set(-0.075, y0 + 0.275, -0.055);
      group.add(roseFinial);
      break;
    }

    case 'greyjoy': {
      // Iron Islands Weathered Sea-Stone & Driftwood 2-Hall Hamlet w/ kraken-teal trim & bronze shields!
      addStorybookCottage(group, y0, {
        w: 0.205,
        h: 0.135,
        d: 0.145,
        x: -0.075,
        z: -0.05,
        rotY: -0.16,
        wallMat: mats.secondary,
        roofMat: mats.timber,
        trimMat: mats.metal,
        eavesStripeMat: mats.primary,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.145,
        h: 0.105,
        d: 0.118,
        x: 0.105,
        z: 0.035,
        rotY: 0.62,
        wallMat: mats.stone,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
      });
      addHamletYardEnclosure(group, y0, 0.255, 'fence', mats.stone);
      for (const sx of [-0.11, -0.04]) {
        const shield = shadowMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 12), mats.metal);
        shield.rotation.x = Math.PI / 2;
        shield.position.set(sx, y0 + 0.12, 0.032);
        group.add(shield);
      }
      break;
    }

    case 'martell': {
      // Sun-Baked Dornish Cream-Stucco 2-Cottage Terrace Hamlet w/ terracotta roofs, golden sun-dome & turquoise fountain!
      addStorybookCottage(group, y0, {
        w: 0.195,
        h: 0.138,
        d: 0.142,
        x: -0.075,
        z: -0.055,
        rotY: -0.18,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        hipRoof: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.142,
        h: 0.108,
        d: 0.118,
        x: 0.105,
        z: 0.03,
        rotY: 0.6,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        hipRoof: true,
      });
      addHamletYardEnclosure(group, y0, 0.255, 'stone', mats.secondary);
      // Gleaming miniature Rhoynish golden sun-dome + turquoise fountain basin in the courtyard!
      const sunDome = shadowMesh(new THREE.SphereGeometry(0.048, 14, 10), mats.metal);
      sunDome.position.set(-0.075, y0 + 0.255, -0.055);
      group.add(sunDome);
      const poolRim = shadowMesh(new THREE.CylinderGeometry(0.052, 0.058, 0.024, 14), mats.primary);
      poolRim.position.set(0.085, y0 + 0.012, -0.14);
      group.add(poolRim);
      const poolWater = shadowMesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.014, 14),
        mats.specialGlass ?? mats.glow
      );
      poolWater.position.set(0.085, y0 + 0.024, -0.14);
      group.add(poolWater);
      break;
    }

    case 'arryn': {
      // Vale White-Marble & Cobalt-Slate 2-Cottage Hamlet + slender annex watch-turret!
      addStorybookCottage(group, y0, {
        w: 0.195,
        h: 0.14,
        d: 0.142,
        x: -0.075,
        z: -0.05,
        rotY: -0.18,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
        chimney: true,
        smoke: true,
      });
      addStorybookCottage(group, y0, {
        w: 0.142,
        h: 0.108,
        d: 0.118,
        x: 0.105,
        z: 0.035,
        rotY: 0.62,
        wallMat: mats.secondary,
        roofMat: mats.primary,
        trimMat: mats.metal,
        glowMat: mats.glow,
      });
      addHamletYardEnclosure(group, y0, 0.255, 'stone', mats.secondary);
      // Slender Vale marble watch-turret beside the courtyard
      const turret = shadowMesh(new THREE.CylinderGeometry(0.044, 0.052, 0.21, 14), mats.secondary);
      turret.position.set(0.085, y0 + 0.105, -0.14);
      group.add(turret);
      const spire = shadowMesh(new THREE.ConeGeometry(0.056, 0.115, 14), mats.primary);
      spire.position.set(0.085, y0 + 0.265, -0.14);
      group.add(spire);
      break;
    }
  }

  return group;
}

/**
 * Concept Sheet 09 Fortified Westeros Castle-Town Ring (#364):
 * Surrounds every Great House's iconic central Citadel with 3 snug regional town-house cottages,
 * low crenellated town curtain walls, warm courtyard torches & fluttering House standard
 * (strictly within r <= 0.435 so Harbor minVDist = 0.506 stays collision-free!).
 */
function addCityTownhouseRing(
  parent: THREE.Group,
  mats: HouseMaterialSet,
  house: HouseId,
  y0: number
): void {
  // Concept Sheet 09: EVERY Castle-Town City's snug town-houses use warm sunlit plaster/limestone walls + muted House roofs!
  const wallMat = mats.secondary;
  const curtainMat = mats.stone;
  const roofMat = mats.primary;
  const trimMat =
    house === 'lannister' || house === 'tyrell' || house === 'martell' || house === 'arryn'
      ? mats.metal
      : mats.timber;
  const hipRoof = house === 'martell' || house === 'lannister';

  // 3 snug town-house cottages hugging the citadel's outer skirt (r = 0.30, well inside maxCityR <= 0.40!)
  const cottageSpecs: Array<[number, number, number]> = [
    [0.245, 0.175, -0.58],
    [-0.255, 0.165, 0.62],
    [0.02, 0.295, 0.08],
  ];
  for (let i = 0; i < cottageSpecs.length; i++) {
    const [cx, cz, ry] = cottageSpecs[i];
    addStorybookCottage(parent, y0, {
      w: i === 2 ? 0.135 : 0.125,
      h: i === 2 ? 0.102 : 0.095,
      d: 0.098,
      x: cx,
      z: cz,
      rotY: ry,
      wallMat,
      roofMat,
      trimMat,
      glowMat: mats.glow,
      chimney: i === 0,
      hipRoof,
    });
  }

  // Low crenellated medieval town curtain wall segments bridging around the flanks!
  for (const a of [-2.45, -1.55, -0.7, 2.55, 3.05]) {
    const wx = Math.cos(a) * 0.345;
    const wz = Math.sin(a) * 0.345;
    const seg = shadowMesh(createBeveledBlockGeo(0.14, 0.072, 0.036, 0.005), curtainMat);
    seg.position.set(wx, y0 + 0.036, wz);
    seg.rotation.y = -a + Math.PI / 2;
    parent.add(seg);
    for (const mo of [-0.042, 0, 0.042]) {
      const mx = wx - Math.sin(a) * mo;
      const mz = wz + Math.cos(a) * mo;
      const merlon = shadowMesh(new THREE.BoxGeometry(0.026, 0.024, 0.038), curtainMat);
      merlon.position.set(mx, y0 + 0.084, mz);
      merlon.rotation.y = -a + Math.PI / 2;
      parent.add(merlon);
    }
  }

  // Twin warm glowing castle-town courtyard torch sconces flanking the front entrance
  for (const side of [-1, 1] as const) {
    const torch = shadowMesh(new THREE.CylinderGeometry(0.008, 0.011, 0.085, 6), mats.timber);
    torch.position.set(side * 0.145, y0 + 0.042, 0.295);
    parent.add(torch);
    const flame = shadowMesh(new THREE.OctahedronGeometry(0.018, 0), mats.glow, false, false);
    flame.position.set(side * 0.145, y0 + 0.095, 0.295);
    parent.add(flame);
  }
}

// ============================================================================
// STEP 3C: 6 BESPOKE GREAT HOUSE CITIES (2 VP Monumental Fortresses & Citadels)
// ============================================================================
export function createHouseCity(house: HouseId): THREE.Group {
  const root = new THREE.Group();
  root.name = `City_${house}`;
  const mats = getHouseMaterials(house);

  // Citadels & surrounding Castle-Town Cottages rise DIRECTLY out of the ground-flush clearing (y0 = 0.050)!
  addVertexPlinth(root, mats, 0.4, 0, true);
  const y0 = 0.05;

  // Nestle the iconic Great House Citadel slightly compactly (0.76x) behind 3 snug Concept-Sheet-09 Townhouses!
  const group = new THREE.Group();
  group.position.set(0, 0.006, -0.055);
  group.scale.set(0.76, 0.88, 0.76);
  root.add(group);

  switch (house) {
    case 'stark': {
      // WINTERFELL: Double crenellated granite curtain walls enclosing Great Keep, steaming blue-glass garden dome & Stark standards
      // Outer circular granite curtain wall + 4 corner round watchtowers
      const outerWall = shadowMesh(
        new THREE.CylinderGeometry(0.335, 0.345, 0.14, 16, 1, true),
        mats.secondary
      );
      outerWall.position.y = y0 + 0.07;
      group.add(outerWall);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const tx = Math.cos(a) * 0.31;
        const tz = Math.sin(a) * 0.31;
        const cornerTurret = shadowMesh(
          new THREE.CylinderGeometry(0.055, 0.062, 0.24, 16),
          mats.stone
        );
        cornerTurret.position.set(tx, y0 + 0.12, tz);
        group.add(cornerTurret);

        const cornerCap = shadowMesh(new THREE.ConeGeometry(0.068, 0.1, 16), mats.primary);
        cornerCap.position.set(tx, y0 + 0.29, tz);
        group.add(cornerCap);
      }

      // Inner taller granite curtain wall
      const innerWall = shadowMesh(
        new THREE.CylinderGeometry(0.22, 0.23, 0.22, 16),
        mats.stone
      );
      innerWall.position.set(-0.03, y0 + 0.11, -0.02);
      group.add(innerWall);

      // Soaring Winterfell Great Keep Tower + bone-white steep keep roof
      const greatKeep = shadowMesh(
        new THREE.CylinderGeometry(0.115, 0.13, 0.48, 16),
        mats.secondary
      );
      greatKeep.position.set(-0.055, y0 + 0.28, -0.045);
      group.add(greatKeep);

      const keepRoof = shadowMesh(new THREE.ConeGeometry(0.145, 0.21, 16), mats.primary);
      keepRoof.position.set(-0.055, y0 + 0.625, -0.045);
      group.add(keepRoof);

      // Warm lit Great Keep windows
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const win = shadowMesh(
          new THREE.BoxGeometry(0.022, 0.075, 0.022),
          mats.glow,
          false,
          false
        );
        win.position.set(
          -0.055 + Math.cos(a) * 0.118,
          y0 + 0.39,
          -0.045 + Math.sin(a) * 0.118
        );
        group.add(win);
      }

      // Steaming translucent blue-glass garden dome with warm geothermal inner glow!
      const gardenBase = shadowMesh(
        new THREE.CylinderGeometry(0.105, 0.11, 0.055, 16),
        mats.primary
      );
      gardenBase.position.set(0.115, y0 + 0.23, 0.1);
      group.add(gardenBase);

      const innerWarmCore = shadowMesh(
        new THREE.SphereGeometry(0.052, 14, 10),
        mats.glow,
        false,
        false
      );
      innerWarmCore.position.set(0.115, y0 + 0.265, 0.1);
      group.add(innerWarmCore);

      const glassMat = mats.specialGlass ?? mats.primary;
      const glassDome = shadowMesh(
        new THREE.SphereGeometry(0.098, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        glassMat
      );
      glassDome.position.set(0.115, y0 + 0.255, 0.1);
      group.add(glassDome);

      // Silver muntin arch rib over glass dome
      const domeRib = shadowMesh(
        new THREE.TorusGeometry(0.099, 0.007, 8, 18, Math.PI),
        mats.metal
      );
      domeRib.position.set(0.115, y0 + 0.255, 0.1);
      group.add(domeRib);

      // Courtyard crimson Weirwood tree + flying Stark standards
      const weirMat = mats.specialAccent ?? mats.banner;
      const weirCrown = shadowMesh(new THREE.DodecahedronGeometry(0.052, 0), weirMat);
      weirCrown.position.set(-0.145, y0 + 0.255, 0.125);
      group.add(weirCrown);

      addBannerStandard(group, mats, -0.055, y0 + 0.71, -0.045, 0.15, 0.085, 0.095);
      addBannerStandard(group, mats, 0.18, y0 + 0.22, -0.14, 0.19, 0.075, 0.085);
      break;
    }

    case 'lannister': {
      // CASTERLY ROCK / RED KEEP: Tiered crimson-and-gold citadel on sculpted rock plinth with 4 corner lion-crested towers, grand central keep & golden spires
      const rockPlinth = shadowMesh(
        new THREE.CylinderGeometry(0.28, 0.36, 0.14, 12),
        mats.stone
      );
      rockPlinth.position.y = y0 + 0.07;
      group.add(rockPlinth);

      // Curved crenellated Red Keep curtain walls atop the rock promontory
      const citadelWalls = shadowMesh(
        new THREE.CylinderGeometry(0.235, 0.255, 0.195, 16),
        mats.secondary
      );
      citadelWalls.position.y = y0 + 0.21;
      group.add(citadelWalls);

      const goldWallBelt = shadowMesh(
        new THREE.CylinderGeometry(0.246, 0.248, 0.024, 16),
        mats.metal
      );
      goldWallBelt.position.y = y0 + 0.295;
      group.add(goldWallBelt);

      // 4 Corner Lion-Crested Limestone Towers with warm terracotta-crimson roofs & antique gold spires
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const tx = sx * 0.175;
          const tz = sz * 0.175;
          const tower = shadowMesh(
            new THREE.CylinderGeometry(0.058, 0.066, 0.34, 16),
            mats.secondary
          );
          tower.position.set(tx, y0 + 0.27, tz);
          group.add(tower);

          const goldCollar = shadowMesh(
            new THREE.CylinderGeometry(0.066, 0.066, 0.024, 16),
            mats.metal
          );
          goldCollar.position.set(tx, y0 + 0.435, tz);
          group.add(goldCollar);

          const spire = shadowMesh(new THREE.ConeGeometry(0.068, 0.16, 16), mats.primary);
          spire.position.set(tx, y0 + 0.525, tz);
          group.add(spire);
        }
      }

      // Soaring Tiered Grand Honey-Limestone Central Keep
      const centralKeep = shadowMesh(
        new THREE.CylinderGeometry(0.118, 0.138, 0.44, 16),
        mats.secondary
      );
      centralKeep.position.y = y0 + 0.42;
      group.add(centralKeep);

      // Golden vertical buttress ribs on Central Keep
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const rib = shadowMesh(new THREE.BoxGeometry(0.022, 0.42, 0.026), mats.metal);
        rib.position.set(Math.cos(a) * 0.125, y0 + 0.42, Math.sin(a) * 0.125);
        group.add(rib);

        const win = shadowMesh(
          new THREE.BoxGeometry(0.022, 0.085, 0.022),
          mats.glow,
          false,
          false
        );
        const wa = a + Math.PI / 4;
        win.position.set(Math.cos(wa) * 0.122, y0 + 0.49, Math.sin(wa) * 0.122);
        group.add(win);
      }

      const royalCrownRoof = shadowMesh(
        new THREE.ConeGeometry(0.145, 0.2, 16),
        mats.primary
      );
      royalCrownRoof.position.y = y0 + 0.73;
      group.add(royalCrownRoof);

      const goldenNeedleSpire = shadowMesh(
        new THREE.ConeGeometry(0.032, 0.16, 14),
        mats.metal
      );
      goldenNeedleSpire.position.y = y0 + 0.87;
      group.add(goldenNeedleSpire);

      addBannerStandard(group, mats, 0.12, y0 + 0.31, 0, 0.22, 0.085, 0.1);
      break;
    }

    case 'targaryen': {
      // CONCEPT SHEET 09 BOTTOM-LEFT DRAGONSTONE CITADEL:
      // Weathered warm ash-grey medieval stone keep towers + muted antique-burgundy slate spires + warm gold trim!
      // Sculpted weathered stone outer curtain battlements ring
      const wingCount = 10;
      for (let i = 0; i < wingCount; i++) {
        const a = (i / wingCount) * Math.PI * 2;
        const fang = shadowMesh(new THREE.ConeGeometry(0.042, 0.17, 4), mats.stone);
        fang.position.set(Math.cos(a) * 0.32, y0 + 0.085, Math.sin(a) * 0.32);
        fang.rotation.z = -Math.cos(a) * 0.18;
        fang.rotation.x = Math.sin(a) * 0.18;
        fang.rotation.y = a;
        group.add(fang);
      }

      // Central Weathered Ash-Stone Great Keep Tower + Muted Antique-Burgundy Spire
      const centralSpire = shadowMesh(
        new THREE.CylinderGeometry(0.082, 0.145, 0.54, 16),
        mats.stone
      );
      centralSpire.position.set(-0.03, y0 + 0.27, -0.05);
      group.add(centralSpire);

      const keepCollar = shadowMesh(
        new THREE.CylinderGeometry(0.095, 0.095, 0.024, 16),
        mats.metal
      );
      keepCollar.position.set(-0.03, y0 + 0.54, -0.05);
      group.add(keepCollar);

      const centralCrown = shadowMesh(
        new THREE.ConeGeometry(0.098, 0.24, 16),
        mats.primary
      );
      centralCrown.position.set(-0.03, y0 + 0.67, -0.05);
      group.add(centralCrown);

      // Warm lit arched keep windows + subtle stone buttress ribs
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const fin = shadowMesh(new THREE.BoxGeometry(0.022, 0.36, 0.095), mats.stone);
        fin.position.set(
          -0.03 + Math.cos(a) * 0.115,
          y0 + 0.27,
          -0.05 + Math.sin(a) * 0.115
        );
        fin.rotation.y = -a + Math.PI / 2;
        group.add(fin);

        const wa = a + Math.PI / 3;
        const win = shadowMesh(new THREE.BoxGeometry(0.022, 0.068, 0.018), mats.glow, false, false);
        win.position.set(
          -0.03 + Math.cos(wa) * 0.105,
          y0 + 0.38,
          -0.05 + Math.sin(wa) * 0.105
        );
        group.add(win);
      }

      // Two Flanking Weathered Ash-Stone Citadel Towers with Antique-Burgundy Spires
      const wingTowers = [
        { x: -0.2, z: 0.08, h: 0.4, tiltZ: 0.06 },
        { x: 0.18, z: -0.08, h: 0.43, tiltZ: -0.06 },
      ];
      for (const wt of wingTowers) {
        const tower = shadowMesh(
          new THREE.CylinderGeometry(0.056, 0.092, wt.h, 16),
          mats.stone
        );
        tower.position.set(wt.x, y0 + wt.h * 0.5, wt.z);
        tower.rotation.z = wt.tiltZ;
        group.add(tower);

        const hornCap = shadowMesh(new THREE.ConeGeometry(0.066, 0.16, 16), mats.primary);
        hornCap.position.set(wt.x - wt.tiltZ * 0.18, y0 + wt.h + 0.072, wt.z);
        hornCap.rotation.z = wt.tiltZ;
        group.add(hornCap);
      }

      // Ribbed Weathered-Stone & Antique-Burgundy Dragonpit Dome at forecourt with warm hearth oculus
      const pitBase = shadowMesh(
        new THREE.CylinderGeometry(0.125, 0.135, 0.08, 16),
        mats.secondary
      );
      pitBase.position.set(0.07, y0 + 0.04, 0.145);
      group.add(pitBase);

      const dragonpitDome = shadowMesh(
        new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        mats.stone
      );
      dragonpitDome.position.set(0.07, y0 + 0.08, 0.145);
      group.add(dragonpitDome);

      for (let r = 0; r < 3; r++) {
        const rib = shadowMesh(
          new THREE.TorusGeometry(0.124, 0.008, 8, 18, Math.PI),
          mats.metal
        );
        rib.position.set(0.07, y0 + 0.08, 0.145);
        rib.rotation.y = (r / 3) * Math.PI;
        group.add(rib);
      }

      const pitOculus = shadowMesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14),
        mats.glow,
        false,
        false
      );
      pitOculus.position.set(0.07, y0 + 0.202, 0.145);
      group.add(pitOculus);

      // Royal burgundy Targaryen banners with antique gold trim
      addBannerStandard(group, mats, -0.03, y0 + 0.77, -0.05, 0.14, 0.085, 0.1);
      addBannerStandard(group, mats, -0.18, y0 + 0.16, 0.21, 0.21, 0.075, 0.09);
      break;
    }

    case 'baratheon': {
      // STORM'S END: Colossal thick curved drum-keep surrounded by angled sea-wall bastions, antlered finial & blazing golden beacon fire
      // Angled sloped sea-wall bastions defying Shipbreaker Bay gales
      const seaWall = shadowMesh(
        new THREE.CylinderGeometry(0.295, 0.375, 0.19, 16),
        mats.stone
      );
      seaWall.position.y = y0 + 0.095;
      group.add(seaWall);

      const bastionRim = shadowMesh(
        new THREE.TorusGeometry(0.296, 0.016, 8, 24),
        mats.primary
      );
      bastionRim.rotation.x = Math.PI / 2;
      bastionRim.position.y = y0 + 0.19;
      group.add(bastionRim);

      // 6 Heavy angled breakwater buttresses around the sea-wall
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bastion = shadowMesh(new THREE.BoxGeometry(0.085, 0.18, 0.11), mats.secondary);
        bastion.position.set(Math.cos(a) * 0.31, y0 + 0.09, Math.sin(a) * 0.31);
        bastion.rotation.y = -a;
        bastion.rotation.x = 0.24;
        group.add(bastion);
      }

      // Colossal Thick Curved Drum-Keep (legendary hundred-foot-thick drum wall)
      const colossalDrum = shadowMesh(
        new THREE.CylinderGeometry(0.185, 0.225, 0.48, 22),
        mats.secondary
      );
      colossalDrum.position.y = y0 + 0.33;
      group.add(colossalDrum);

      // Storm-gold machicolation collar & lower band
      for (const bandY of [0.28, 0.54]) {
        const band = shadowMesh(
          new THREE.CylinderGeometry(0.205, 0.21, 0.032, 22),
          mats.primary
        );
        band.position.y = y0 + bandY;
        group.add(band);
      }

      // Crowned parapet merlons atop the great drum
      const merlonCount = 10;
      for (let i = 0; i < merlonCount; i++) {
        const a = (i / merlonCount) * Math.PI * 2;
        const merlon = shadowMesh(new THREE.BoxGeometry(0.042, 0.055, 0.034), mats.primary);
        merlon.position.set(Math.cos(a) * 0.188, y0 + 0.59, Math.sin(a) * 0.188);
        merlon.rotation.y = -a;
        group.add(merlon);
      }

      // Watchtower brazier platform + Blazing Golden Beacon Fire + Antlered Crown Finial!
      const brazierCup = shadowMesh(
        new THREE.CylinderGeometry(0.088, 0.058, 0.075, 16),
        mats.metal
      );
      brazierCup.position.y = y0 + 0.61;
      group.add(brazierCup);

      const beaconFire = shadowMesh(
        new THREE.ConeGeometry(0.072, 0.17, 14),
        mats.glow,
        false,
        false
      );
      beaconFire.position.y = y0 + 0.72;
      group.add(beaconFire);

      // 6 Crowned Golden Stag Antler tines framing the blazing beacon
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const antler = shadowMesh(new THREE.ConeGeometry(0.013, 0.145, 4), mats.metal);
        antler.position.set(Math.cos(a) * 0.085, y0 + 0.7, Math.sin(a) * 0.085);
        antler.rotation.z = -Math.cos(a) * 0.42;
        antler.rotation.x = Math.sin(a) * 0.42;
        group.add(antler);
      }

      addBannerStandard(group, mats, 0.21, y0 + 0.19, 0.12, 0.24, 0.085, 0.1);
      break;
    }

    case 'tyrell': {
      // HIGHGARDEN PALACE: Multi-tiered white marble palace with emerald domes, colonnaded courtyards, cypress gardens & golden rose spire
      // Lower garden hedge terrace + white-marble colonnaded courtyard ring
      const gardenTerrace = shadowMesh(
        new THREE.CylinderGeometry(0.335, 0.35, 0.09, 16),
        mats.secondary
      );
      gardenTerrace.position.y = y0 + 0.045;
      group.add(gardenTerrace);

      const hedgeRing = shadowMesh(
        new THREE.TorusGeometry(0.335, 0.024, 8, 28),
        mats.primary
      );
      hedgeRing.rotation.x = Math.PI / 2;
      hedgeRing.position.y = y0 + 0.092;
      group.add(hedgeRing);

      // Colonnaded marble rotunda (10 slender white-marble columns + upper marble tier)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const col = shadowMesh(
          new THREE.CylinderGeometry(0.013, 0.015, 0.18, 14),
          mats.secondary
        );
        col.position.set(Math.cos(a) * 0.245, y0 + 0.18, Math.sin(a) * 0.245);
        group.add(col);
      }

      const midPalace = shadowMesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.06, 16),
        mats.secondary
      );
      midPalace.position.y = y0 + 0.285;
      group.add(midPalace);

      const upperTower = shadowMesh(
        new THREE.CylinderGeometry(0.135, 0.15, 0.2, 16),
        mats.secondary
      );
      upperTower.position.y = y0 + 0.41;
      group.add(upperTower);

      // Warm lit arched palace windows
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const win = shadowMesh(
          new THREE.BoxGeometry(0.028, 0.075, 0.014),
          mats.glow,
          false,
          false
        );
        win.position.set(Math.cos(a) * 0.142, y0 + 0.41, Math.sin(a) * 0.142);
        win.rotation.y = -a + Math.PI / 2;
        group.add(win);
      }

      // Grand Central Emerald-Tiled Dome + Two Flanking Wing Pavilion Domes!
      const mainDome = shadowMesh(
        new THREE.SphereGeometry(0.138, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        mats.primary
      );
      mainDome.position.y = y0 + 0.51;
      group.add(mainDome);

      for (const side of [-1, 1] as const) {
        const wingPavilion = shadowMesh(
          new THREE.CylinderGeometry(0.068, 0.074, 0.14, 16),
          mats.secondary
        );
        wingPavilion.position.set(side * 0.195, y0 + 0.36, 0.08);
        group.add(wingPavilion);

        const wingDome = shadowMesh(
          new THREE.SphereGeometry(0.068, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
          mats.primary
        );
        wingDome.position.set(side * 0.195, y0 + 0.43, 0.08);
        group.add(wingDome);

        const wingFinial = shadowMesh(
          new THREE.OctahedronGeometry(0.016, 0),
          mats.metal
        );
        wingFinial.position.set(side * 0.195, y0 + 0.512, 0.08);
        group.add(wingFinial);
      }

      // Soaring Golden Rose Spire atop the grand dome
      const spireNeedle = shadowMesh(
        new THREE.ConeGeometry(0.024, 0.16, 14),
        mats.metal
      );
      spireNeedle.position.y = y0 + 0.71;
      group.add(spireNeedle);

      const roseBloom = shadowMesh(
        new THREE.DodecahedronGeometry(0.036, 0),
        mats.metal
      );
      roseBloom.scale.set(1.2, 0.85, 1.2);
      roseBloom.position.y = y0 + 0.8;
      group.add(roseBloom);

      // 6 Slender Emerald Cypress Garden Spires around the terrace
      const cypressMat = mats.specialAccent ?? mats.primary;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.35;
        const cypress = shadowMesh(
          new THREE.ConeGeometry(0.026, 0.15, 14),
          cypressMat
        );
        cypress.position.set(Math.cos(a) * 0.3, y0 + 0.16, Math.sin(a) * 0.3);
        group.add(cypress);
      }
      break;
    }

    case 'greyjoy': {
      // PYKE: Three dramatic craggy sea-stack towers connected by elevated arched stone/rope bridges with teal-and-gold kraken banners
      const stackSpecs = [
        // 1. Central Great Keep atop highest sea-stack
        { x: -0.02, z: -0.08, rockH: 0.25, rockR: 0.135, keepH: 0.33, keepR: 0.092, roofH: 0.16 },
        // 2. Sea Tower isolated out over the waves
        { x: -0.22, z: 0.14, rockH: 0.22, rockR: 0.098, keepH: 0.25, keepR: 0.068, roofH: 0.13 },
        // 3. Kitchen / Bloody Keep stack on opposite crag
        { x: 0.21, z: 0.11, rockH: 0.19, rockR: 0.102, keepH: 0.23, keepR: 0.072, roofH: 0.12 },
      ];

      for (const st of stackSpecs) {
        // Jagged eroded sea-stack rock pillar
        const seaStack = shadowMesh(
          new THREE.CylinderGeometry(st.rockR * 0.78, st.rockR, st.rockH, 9),
          mats.stone
        );
        seaStack.position.set(st.x, y0 + st.rockH * 0.5, st.z);
        group.add(seaStack);

        // Weathered Ironborn fortress tower perched atop the sea-stack
        const tower = shadowMesh(
          new THREE.CylinderGeometry(st.keepR * 0.9, st.keepR, st.keepH, 16),
          mats.secondary
        );
        tower.position.set(st.x, y0 + st.rockH + st.keepH * 0.5, st.z);
        group.add(tower);

        // Bronze shield/collar ring
        const bronzeRing = shadowMesh(
          new THREE.CylinderGeometry(st.keepR * 0.98, st.keepR * 0.98, 0.024, 16),
          mats.metal
        );
        bronzeRing.position.set(st.x, y0 + st.rockH + st.keepH - 0.02, st.z);
        group.add(bronzeRing);

        //Glowing storm-lantern slit
        const lantern = shadowMesh(
          new THREE.BoxGeometry(0.022, 0.055, 0.022),
          mats.glow,
          false,
          false
        );
        lantern.position.set(
          st.x,
          y0 + st.rockH + st.keepH * 0.58,
          st.z + st.keepR * 0.92
        );
        group.add(lantern);

        // Kraken-teal steeped spire roof + bronze prow finial
        const cap = shadowMesh(
          new THREE.ConeGeometry(st.keepR * 1.12, st.roofH, 16),
          mats.primary
        );
        cap.position.set(st.x, y0 + st.rockH + st.keepH + st.roofH * 0.5, st.z);
        group.add(cap);
      }

      // Elevated swaying rope & arched stone bridges spanning the chasms between the 3 sea-stacks!
      const bridgePairs = [
        {
          p0: new THREE.Vector3(-0.02, y0 + 0.37, -0.08),
          p1: new THREE.Vector3(-0.22, y0 + 0.34, 0.14),
          sag: -0.032, // Swaying rope/chain bridge
          mat: mats.metal,
          radius: 0.014,
        },
        {
          p0: new THREE.Vector3(-0.02, y0 + 0.33, -0.08),
          p1: new THREE.Vector3(0.21, y0 + 0.3, 0.11),
          sag: 0.036, // Elevated arched stone bridge
          mat: mats.secondary,
          radius: 0.018,
        },
      ];

      for (const bp of bridgePairs) {
        const mid = bp.p0.clone().add(bp.p1).multiplyScalar(0.5);
        mid.y += bp.sag;
        const curve = new THREE.CatmullRomCurve3([bp.p0, mid, bp.p1]);
        const bridge = shadowMesh(
          new THREE.TubeGeometry(curve, 14, bp.radius, 10, false),
          bp.mat
        );
        group.add(bridge);

        // Handrail cables above each bridge
        const railMid = mid.clone();
        railMid.y += 0.028;
        const p0Top = bp.p0.clone();
        p0Top.y += 0.032;
        const p1Top = bp.p1.clone();
        p1Top.y += 0.032;
        const railCurve = new THREE.CatmullRomCurve3([p0Top, railMid, p1Top]);
        const rail = shadowMesh(
          new THREE.TubeGeometry(railCurve, 12, 0.0055, 8, false),
          mats.metal
        );
        group.add(rail);
      }

      // Flying Kraken-Teal & Bronze-Gold banners atop Great Keep & Sea Tower
      addBannerStandard(group, mats, -0.02, y0 + 0.72, -0.08, 0.15, 0.085, 0.1);
      addBannerStandard(group, mats, -0.22, y0 + 0.58, 0.14, 0.13, 0.072, 0.085);
      break;
    }

    case 'martell': {
      // SUNSPEAR: The Old Palace featuring the Golden-Domed "Tower of the Sun", the needle-tall "Spear Tower", Sandship walls & Water Gardens!
      // Winding Triple-Walled Sandship Prow Bastion
      const sandshipWall = shadowMesh(
        new THREE.CylinderGeometry(0.32, 0.355, 0.15, 16),
        mats.secondary
      );
      sandshipWall.position.y = y0 + 0.075;
      group.add(sandshipWall);

      const sunstoneRim = shadowMesh(
        new THREE.TorusGeometry(0.322, 0.018, 8, 24),
        mats.primary
      );
      sunstoneRim.rotation.x = Math.PI / 2;
      sunstoneRim.position.y = y0 + 0.152;
      group.add(sunstoneRim);

      // 1. Canonical "Tower of the Sun" — massive drum structure capped with a great gleaming golden dome!
      const sunTowerDrum = shadowMesh(
        new THREE.CylinderGeometry(0.148, 0.165, 0.32, 18),
        mats.primary
      );
      sunTowerDrum.position.set(-0.085, y0 + 0.24, 0.02);
      group.add(sunTowerDrum);

      const goldSunDome = shadowMesh(
        new THREE.SphereGeometry(0.155, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        mats.metal
      );
      goldSunDome.position.set(-0.085, y0 + 0.395, 0.02);
      group.add(goldSunDome);

      const sunApex = shadowMesh(new THREE.OctahedronGeometry(0.028, 0), mats.metal);
      sunApex.position.set(-0.085, y0 + 0.57, 0.02);
      group.add(sunApex);

      // 8 Blazing Rhoynish Sun-Ray Finials & glowing palace arches encircling the Tower of the Sun
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const ray = shadowMesh(new THREE.ConeGeometry(0.014, 0.072, 4), mats.metal);
        ray.position.set(
          -0.085 + Math.cos(a) * 0.162,
          y0 + 0.39,
          0.02 + Math.sin(a) * 0.162
        );
        ray.rotation.z = -Math.cos(a) * 0.65;
        ray.rotation.x = Math.sin(a) * 0.65;
        group.add(ray);

        if (i % 2 === 0) {
          const palaceWin = shadowMesh(
            new THREE.BoxGeometry(0.028, 0.072, 0.014),
            mats.glow,
            false,
            false
          );
          palaceWin.position.set(
            -0.085 + Math.cos(a) * 0.154,
            y0 + 0.25,
            0.02 + Math.sin(a) * 0.154
          );
          palaceWin.rotation.y = -a + Math.PI / 2;
          group.add(palaceWin);
        }
      }

      // 2. Canonical "Spear Tower" — tall, slender 150-foot needle spire rising beside the Tower of the Sun!
      const spearTowerShaft = shadowMesh(
        new THREE.CylinderGeometry(0.052, 0.082, 0.56, 16),
        mats.secondary
      );
      spearTowerShaft.position.set(0.135, y0 + 0.36, -0.075);
      group.add(spearTowerShaft);

      const spearBladeSpire = shadowMesh(
        new THREE.ConeGeometry(0.056, 0.27, 16),
        mats.metal
      );
      spearBladeSpire.position.set(0.135, y0 + 0.77, -0.075);
      group.add(spearBladeSpire);

      // Golden blazing Sun-Halo pierced around the Spear Tower pinnacle!
      const sunHalo = shadowMesh(
        new THREE.TorusGeometry(0.068, 0.011, 10, 22),
        mats.metal
      );
      sunHalo.position.set(0.135, y0 + 0.69, -0.075);
      group.add(sunHalo);

      // Turquoise Water-Garden Courtyard Reflection Pool
      const gardenPool = shadowMesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.024, 16),
        mats.specialGlass ?? mats.glow
      );
      gardenPool.position.set(0.11, y0 + 0.16, 0.135);
      group.add(gardenPool);

      addBannerStandard(group, mats, -0.22, y0 + 0.15, -0.14, 0.22, 0.085, 0.1);
      break;
    }

    case 'arryn': {
      // THE EYRIE: "Seven Slim White Marble Towers Thrust into the Belly of the Sky" atop Giant's Lance crag + Moon Door & Sky-Bridges!
      // Craggy Giant's Lance mountain-peak stone pedestal
      const lancePeak = shadowMesh(
        new THREE.CylinderGeometry(0.27, 0.36, 0.17, 12),
        mats.stone
      );
      lancePeak.position.y = y0 + 0.085;
      group.add(lancePeak);

      // Glowing sapphire Moon Door oculus set into the central marble courtyard!
      const courtyardMarble = shadowMesh(
        new THREE.CylinderGeometry(0.255, 0.265, 0.035, 16),
        mats.secondary
      );
      courtyardMarble.position.y = y0 + 0.18;
      group.add(courtyardMarble);

      const moonDoor = shadowMesh(
        new THREE.CylinderGeometry(0.065, 0.065, 0.022, 16),
        mats.glow,
        false,
        false
      );
      moonDoor.position.set(0.03, y0 + 0.195, 0.04);
      group.add(moonDoor);

      // Canonical 7 Slim White Marble Towers (1 tall central Moon Tower + ring of 6 slender white spires!)
      const towerRingSpecs = [
        { x: -0.02, z: -0.03, r: 0.064, h: 0.54, spireH: 0.22 }, // Central Moon Tower
        { x: 0.18, z: 0.0, r: 0.044, h: 0.41, spireH: 0.17 }, // Maiden's Tower (East)
        { x: 0.09, z: 0.16, r: 0.042, h: 0.36, spireH: 0.15 },
        { x: -0.1, z: 0.155, r: 0.044, h: 0.39, spireH: 0.16 },
        { x: -0.185, z: -0.01, r: 0.045, h: 0.43, spireH: 0.17 },
        { x: -0.09, z: -0.165, r: 0.043, h: 0.38, spireH: 0.16 },
        { x: 0.095, z: -0.155, r: 0.045, h: 0.44, spireH: 0.18 },
      ];

      for (const ts of towerRingSpecs) {
        const marbleShaft = shadowMesh(
          new THREE.CylinderGeometry(ts.r * 0.88, ts.r, ts.h, 16),
          mats.secondary
        );
        marbleShaft.position.set(ts.x, y0 + 0.19 + ts.h * 0.5, ts.z);
        group.add(marbleShaft);

        const platinumRing = shadowMesh(
          new THREE.CylinderGeometry(ts.r * 0.96, ts.r * 0.96, 0.02, 16),
          mats.metal
        );
        platinumRing.position.set(ts.x, y0 + 0.19 + ts.h - 0.01, ts.z);
        group.add(platinumRing);

        const lapisSpire = shadowMesh(
          new THREE.ConeGeometry(ts.r * 1.06, ts.spireH, 16),
          mats.primary
        );
        lapisSpire.position.set(ts.x, y0 + 0.19 + ts.h + ts.spireH * 0.5, ts.z);
        group.add(lapisSpire);
      }

      // Delicate Elevated Arched Marble Sky-Bridges linking the outer spires to the central Moon Tower
      for (const idx of [1, 3, 5]) {
        const outer = towerRingSpecs[idx];
        const center = towerRingSpecs[0];
        const p0 = new THREE.Vector3(center.x, y0 + 0.44, center.z);
        const p1 = new THREE.Vector3(outer.x, y0 + 0.42, outer.z);
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        mid.y += 0.032;
        const skyBridge = shadowMesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, p1]), 12, 0.014, 10, false),
          mats.secondary
        );
        group.add(skyBridge);
      }

      addBannerStandard(group, mats, -0.02, y0 + 0.93, -0.03, 0.13, 0.08, 0.095);
      break;
    }
  }

  // Surround every Great House's iconic Citadel with 3 snug storybook town-houses & low crenellated town walls!
  addCityTownhouseRing(root, mats, house, y0);

  return root;
}
