/**
 * Per-Hex Localized GPU Micro-Weather System (`hexWeather.ts`)
 * - Gives EVERY SINGLE ONE of the 37 Game of Thrones hex dioramas its own unmistakable,
 *   lore-accurate localized atmosphere (e.g. Rainwood curling forest fog + slanted silver rain,
 *   Wolfswood/Isle of Faces lake mist + drifting crimson Weirwood leaves, Haunted Forest/Wall/Eyrie/
 *   Lands of Always Winter falling snow & arctic shimmer, Dragonstone/Valyria/Lannisport rising
 *   volcanic embers & ash wisps, Alyssa's Tears waterfall spray, coastal sea-mist, sunlit golden
 *   harvest pollen, and Dorne/Essos wind-blown desert sand ribbons).
 * - Ultra-low VRAM architecture (strictly < 0.12 MB total GPU RAM across ALL 37 hexes!):
 *   - 2 globally cached micro-textures (64×64 watercolor mist puff + 32×32 soft sprite ≈ 20 KB total)
 *   - 2 globally cached pure-GPU `ShaderMaterial`s (`weather_mist_v1` & `weather_particles_v1`)
 *   - `InstancedBufferGeometry` (`48 B/instance`) with 0 per-frame CPU buffer uploads
 *   - Strict interior radial containment (`r <= 0.72 * hexRadius`) so hex weather never bleeds
 *   - Non-raycasting (`raycast = noop`) so mist & particles never block hex/harbor selection
 *   - Seamless Day/Night adaptation via `setHexWeatherTheme(theme)`
 */

import * as THREE from 'three';
import { LightingTheme, SceneId } from '../../../shared';
import { createSeededRng, DisposableTracker } from './materials';

const sharedWeatherTimeUniform = { value: 0 };
const sharedWeatherNightUniform = { value: 0 };

let cachedMistTex: THREE.CanvasTexture | null = null;
let cachedParticleTex: THREE.CanvasTexture | null = null;
let cachedMistMat: THREE.ShaderMaterial | null = null;
let cachedParticleMat: THREE.ShaderMaterial | null = null;

export function updateHexWeatherUniforms(elapsedSec: number): void {
  sharedWeatherTimeUniform.value = elapsedSec;
}

export function setHexWeatherTheme(theme: LightingTheme): void {
  sharedWeatherNightUniform.value = theme === 'obsidian-night' ? 1 : 0;
}

function getMistWispTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedMistTex) return cachedMistTex;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  // Multi-lobe painterly watercolor cloud brush (soft organic wisp, never a hard circle)
  const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
    [32, 33, 27, 0.56],
    [22, 31, 21, 0.44],
    [43, 32, 20, 0.42],
    [31, 25, 19, 0.36],
    [35, 39, 18, 0.3],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.52, `rgba(255,255,255,${(a * 0.48).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedMistTex = tex;
  return tex;
}

function getParticleSpriteTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedParticleTex) return cachedParticleTex;

  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 14);
  grad.addColorStop(0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedParticleTex = tex;
  return tex;
}

const MIST_VERT = /* glsl */ `
  attribute vec3 aAnchor;
  attribute vec4 aMotion;
  attribute vec4 aSizeSpeed;
  attribute vec4 aColor;

  uniform float uWeatherTime;

  varying vec2 vUv;
  varying vec4 vColor;
  varying float vStyleFlag;
  varying float vFade;

  void main() {
    vUv = uv;
    vColor = aColor;
    vStyleFlag = aSizeSpeed.w;

    float phase = fract( aMotion.w + uWeatherTime * aSizeSpeed.z );
    float bell = sin( phase * 3.14159265 );
    float lifeFade = smoothstep( 0.0, 0.30, bell );

    float travel = phase - 0.5;
    float wave = sin( uWeatherTime * 0.55 + aMotion.w * 12.56637 ) * 0.065;
    vec3 localCenter = aAnchor + aMotion.xyz * travel + vec3( wave, bell * 0.045, -wave * 0.65 );

    // Strict interior hex radial containment (r <= 0.72 * 2.2 = 1.584)
    float edgeFade = 1.0 - smoothstep( 1.24, 1.58, length( localCenter.xz ) );

    vec4 mvCenter = modelViewMatrix * vec4( localCenter, 1.0 );
    float camDist = length( mvCenter.xyz );
    float distFade = clamp( 1.22 - camDist * 0.006, 0.76, 1.0 );

    float sPulse = 0.88 + 0.22 * bell;
    mvCenter.xy += position.xy * vec2( aSizeSpeed.x, aSizeSpeed.y ) * sPulse;

    vFade = lifeFade * edgeFade * distFade;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const MIST_FRAG = /* glsl */ `
  uniform sampler2D uMistTex;
  uniform float uHasMistTex;
  uniform float uWeatherNight;

  varying vec2 vUv;
  varying vec4 vColor;
  varying float vStyleFlag;
  varying float vFade;

  void main() {
    vec2 centered = ( vUv - 0.5 ) * 2.0;
    float radialMask = smoothstep( 1.0, 0.14, length( centered ) );
    float texAlpha = uHasMistTex > 0.5 ? texture2D( uMistTex, vUv ).a : radialMask;
    float mask = texAlpha * radialMask;

    float alpha = vColor.a * mask * vFade;
    if ( alpha < 0.008 ) discard;

    vec3 col = vColor.rgb;
    if ( vStyleFlag < 0.5 ) {
      // Mist / Fog / Waterfall Spray: warm sunlit cream-aqua in Day -> cool moonlit silver-blue in Night
      vec3 nightMist = col * vec3( 0.74, 0.87, 1.18 );
      col = mix( col, nightMist, uWeatherNight );
    } else if ( vStyleFlag < 1.5 ) {
      // Volcanic Ash / Kiln Smoke: subtle warm ember underglow from beneath at Night
      float under = clamp( 1.0 - vUv.y, 0.0, 1.0 );
      col = mix( col, col * 0.78 + vec3( 0.18, 0.06, 0.02 ) * under, uWeatherNight );
    } else {
      // Desert Sand Ribbon / Warm Breeze Haze
      col = mix( col, col * vec3( 0.68, 0.78, 1.04 ), uWeatherNight );
    }

    gl_FragColor = vec4( col, alpha );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const PARTICLE_VERT = /* glsl */ `
  attribute vec3 aAnchor;
  attribute vec4 aMotion;
  attribute vec4 aSizeSpeed;
  attribute vec4 aColor;

  uniform float uWeatherTime;
  uniform float uWeatherNight;

  varying vec2 vUv;
  varying vec4 vColor;
  varying float vModeFlag;
  varying float vFade;
  varying float vPulse;

  void main() {
    vUv = uv;
    vColor = aColor;
    vModeFlag = aSizeSpeed.w;

    float phase = fract( aMotion.w + uWeatherTime * aSizeSpeed.z );
    float bell = sin( phase * 3.14159265 );
    float lifeFade = smoothstep( 0.0, 0.22, bell );

    float travel = phase - 0.5;
    vec3 swirl = vec3( 0.0 );
    if ( vModeFlag >= 0.5 ) {
      float f = uWeatherTime * ( vModeFlag > 2.5 ? 2.1 : 1.45 ) + aMotion.w * 18.8495;
      float amp = vModeFlag > 1.5 && vModeFlag < 2.5 ? 0.095 : 0.055;
      swirl = vec3( sin( f ) * amp, sin( f * 0.7 ) * 0.02, cos( f * 0.9 ) * amp );
    }

    vec3 localCenter = aAnchor + aMotion.xyz * travel + swirl;
    float edgeFade = 1.0 - smoothstep( 1.28, 1.58, length( localCenter.xz ) );

    vec4 mvCenter = modelViewMatrix * vec4( localCenter, 1.0 );
    vec2 sizeXY = vec2( aSizeSpeed.x, aSizeSpeed.y );

    if ( vModeFlag < 0.5 ) {
      // Slanted Rain Streak aligned along true 3D screen-projected fall velocity
      vec2 mvVel = ( mat3( modelViewMatrix ) * aMotion.xyz ).xy;
      float vLen = max( 0.0001, length( mvVel ) );
      vec2 upDir = mvVel / vLen;
      vec2 rightDir = vec2( -upDir.y, upDir.x );
      mvCenter.xy += rightDir * ( position.x * sizeXY.x ) + upDir * ( position.y * sizeXY.y );
    } else if ( vModeFlag > 1.5 && vModeFlag < 2.5 ) {
      // Tumbling Weirwood / Autumn Leaf flutter in 3D breeze
      float ang = uWeatherTime * 2.5 + aMotion.w * 25.1327;
      float c = cos( ang );
      float s = sin( ang );
      float flutter = 0.52 + 0.48 * abs( cos( ang * 0.75 ) );
      vec2 p = vec2( position.x * sizeXY.x * flutter, position.y * sizeXY.y );
      mvCenter.xy += vec2( p.x * c - p.y * s, p.x * s + p.y * c );
    } else {
      // Crisp Snow, Spray, Pollen, Embers & Fireflies
      float sc = vModeFlag > 2.5 ? ( 0.85 + 0.30 * sin( uWeatherTime * 4.5 + aMotion.w * 31.4 ) ) : 1.0;
      mvCenter.xy += position.xy * sizeXY * sc;
    }

    vFade = lifeFade * edgeFade;
    vPulse = vModeFlag > 2.5
      ? mix( 1.12, 1.85, uWeatherNight ) * ( 0.78 + 0.32 * sin( uWeatherTime * 5.0 + aMotion.w * 28.0 ) )
      : mix( 1.0, 0.84, uWeatherNight );

    gl_Position = projectionMatrix * mvCenter;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform sampler2D uParticleTex;
  uniform float uHasParticleTex;
  uniform float uWeatherNight;

  varying vec2 vUv;
  varying vec4 vColor;
  varying float vModeFlag;
  varying float vFade;
  varying float vPulse;

  void main() {
    float mask = 1.0;
    if ( vModeFlag < 0.5 ) {
      // Razor-crisp tapered silver rain streak
      float dx = abs( vUv.x - 0.5 ) * 2.0;
      float dy = abs( vUv.y - 0.5 ) * 2.0;
      mask = smoothstep( 1.0, 0.15, dx ) * smoothstep( 1.0, 0.08, dy );
    } else {
      vec2 centered = ( vUv - 0.5 ) * 2.0;
      float rMask = smoothstep( 1.0, 0.12, length( centered ) );
      float texA = uHasParticleTex > 0.5 ? texture2D( uParticleTex, vUv ).a : rMask;
      mask = texA * rMask;
    }

    float alphaBoost = vModeFlag > 2.5 ? mix( 1.0, 1.35, uWeatherNight ) : 1.0;
    float alpha = clamp( vColor.a * mask * vFade * alphaBoost, 0.0, 0.96 );
    if ( alpha < 0.012 ) discard;

    vec3 col = vColor.rgb * vPulse;
    if ( vModeFlag < 0.5 ) {
      col = mix( col, col * vec3( 0.80, 0.90, 1.15 ), uWeatherNight );
    }
    gl_FragColor = vec4( col, alpha );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function getSharedMistMaterial(): THREE.ShaderMaterial {
  if (cachedMistMat) return cachedMistMat;
  const tex = getMistWispTexture();
  cachedMistMat = new THREE.ShaderMaterial({
    vertexShader: MIST_VERT,
    fragmentShader: MIST_FRAG,
    uniforms: {
      uWeatherTime: sharedWeatherTimeUniform,
      uWeatherNight: sharedWeatherNightUniform,
      uMistTex: { value: tex },
      uHasMistTex: { value: tex ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  cachedMistMat.customProgramCacheKey = () => 'weather_mist_v1';
  return cachedMistMat;
}

function getSharedParticleMaterial(): THREE.ShaderMaterial {
  if (cachedParticleMat) return cachedParticleMat;
  const tex = getParticleSpriteTexture();
  cachedParticleMat = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VERT,
    fragmentShader: PARTICLE_FRAG,
    uniforms: {
      uWeatherTime: sharedWeatherTimeUniform,
      uWeatherNight: sharedWeatherNightUniform,
      uParticleTex: { value: tex },
      uHasParticleTex: { value: tex ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  cachedParticleMat.customProgramCacheKey = () => 'weather_particles_v1';
  return cachedParticleMat;
}

interface MistSpec {
  count: number;
  cx?: number;
  cz?: number;
  spreadR: number;
  yMin: number;
  yMax: number;
  wMin: number;
  wMax: number;
  hMin: number;
  hMax: number;
  driftX: number;
  driftY: number;
  driftZ: number;
  speedMin: number;
  speedMax: number;
  colors: ReadonlyArray<number>;
  alphaMin: number;
  alphaMax: number;
  styleFlag: 0 | 1 | 2;
}

interface ParticleSpec {
  count: number;
  cx?: number;
  cz?: number;
  spreadR: number;
  yMin: number;
  yMax: number;
  wMin: number;
  wMax: number;
  hMin: number;
  hMax: number;
  driftX: number;
  driftY: number;
  driftZ: number;
  speedMin: number;
  speedMax: number;
  colors: ReadonlyArray<number>;
  alphaMin: number;
  alphaMax: number;
  modeFlag: 0 | 1 | 2 | 3;
}

interface HexWeatherProfile {
  mist?: MistSpec;
  particles?: ParticleSpec;
}

const SCENE_WEATHER_PROFILES: Record<SceneId, HexWeatherProfile> = {
  // === 1. MISTY RAIN & DRIFTING FOREST FOG ===
  // HERO SHOWCASE matching Forest #5 concept plate: curling pale mist ribbons + slanted silver rain!
  rainwood_stormlands: {
    mist: {
      count: 28,
      spreadR: 1.18,
      yMin: 0.24,
      yMax: 0.78,
      wMin: 0.56,
      wMax: 0.96,
      hMin: 0.22,
      hMax: 0.38,
      driftX: 0.42,
      driftY: 0.06,
      driftZ: 0.14,
      speedMin: 0.055,
      speedMax: 0.1,
      colors: [0xe6f0ec, 0xd8e8e6, 0xf0f4ee],
      alphaMin: 0.24,
      alphaMax: 0.35,
      styleFlag: 0,
    },
    particles: {
      count: 46,
      spreadR: 1.24,
      yMin: 0.2,
      yMax: 1.32,
      wMin: 0.011,
      wMax: 0.016,
      hMin: 0.18,
      hMax: 0.27,
      driftX: -0.26,
      driftY: -1.18,
      driftZ: 0.08,
      speedMin: 0.82,
      speedMax: 1.35,
      colors: [0xdfeef5, 0xc9e2ee, 0xf2f8fa],
      alphaMin: 0.36,
      alphaMax: 0.54,
      modeFlag: 0,
    },
  },
  whispering_wood: {
    mist: {
      count: 14,
      spreadR: 1.12,
      yMin: 0.2,
      yMax: 0.62,
      wMin: 0.46,
      wMax: 0.78,
      hMin: 0.18,
      hMax: 0.3,
      driftX: 0.32,
      driftY: 0.05,
      driftZ: 0.12,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xe4efe8, 0xd6e6df],
      alphaMin: 0.18,
      alphaMax: 0.27,
      styleFlag: 0,
    },
    particles: {
      count: 28,
      spreadR: 1.18,
      yMin: 0.22,
      yMax: 1.22,
      wMin: 0.01,
      wMax: 0.014,
      hMin: 0.15,
      hMax: 0.22,
      driftX: -0.15,
      driftY: -1.04,
      driftZ: 0.06,
      speedMin: 0.72,
      speedMax: 1.18,
      colors: [0xdcebf2, 0xc8e0eb],
      alphaMin: 0.28,
      alphaMax: 0.42,
      modeFlag: 0,
    },
  },
  great_wyk_iron_crags: {
    mist: {
      count: 16,
      spreadR: 1.16,
      yMin: 0.22,
      yMax: 0.72,
      wMin: 0.5,
      wMax: 0.84,
      hMin: 0.2,
      hMax: 0.34,
      driftX: -0.44,
      driftY: 0.06,
      driftZ: 0.16,
      speedMin: 0.06,
      speedMax: 0.11,
      colors: [0xd8e4ea, 0xc4d4de],
      alphaMin: 0.22,
      alphaMax: 0.32,
      styleFlag: 0,
    },
    particles: {
      count: 32,
      spreadR: 1.22,
      yMin: 0.2,
      yMax: 1.25,
      wMin: 0.011,
      wMax: 0.015,
      hMin: 0.17,
      hMax: 0.24,
      driftX: -0.32,
      driftY: -1.12,
      driftZ: 0.1,
      speedMin: 0.85,
      speedMax: 1.32,
      colors: [0xd6e6ef, 0xbed6e3],
      alphaMin: 0.32,
      alphaMax: 0.46,
      modeFlag: 0,
    },
  },

  // === 2. SACRED MIST & DRIFTING LEAVES ===
  isle_of_faces: {
    mist: {
      count: 16,
      spreadR: 1.16,
      yMin: 0.14,
      yMax: 0.48,
      wMin: 0.48,
      wMax: 0.82,
      hMin: 0.16,
      hMax: 0.28,
      driftX: 0.28,
      driftY: 0.04,
      driftZ: -0.14,
      speedMin: 0.045,
      speedMax: 0.08,
      colors: [0xe6f2f0, 0xd8eae8],
      alphaMin: 0.22,
      alphaMax: 0.31,
      styleFlag: 0,
    },
    particles: {
      count: 28,
      spreadR: 1.02,
      yMin: 0.2,
      yMax: 0.98,
      wMin: 0.036,
      wMax: 0.052,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.24,
      driftY: -0.68,
      driftZ: 0.14,
      speedMin: 0.12,
      speedMax: 0.22,
      colors: [0xd9413b, 0xe85a4e, 0xc42d2d],
      alphaMin: 0.72,
      alphaMax: 0.92,
      modeFlag: 2,
    },
  },
  wolfswood_godswood: {
    mist: {
      count: 12,
      spreadR: 1.06,
      yMin: 0.16,
      yMax: 0.52,
      wMin: 0.44,
      wMax: 0.74,
      hMin: 0.16,
      hMax: 0.26,
      driftX: 0.26,
      driftY: 0.05,
      driftZ: 0.12,
      speedMin: 0.045,
      speedMax: 0.08,
      colors: [0xe6efec, 0xd8e5e6],
      alphaMin: 0.2,
      alphaMax: 0.28,
      styleFlag: 0,
    },
    particles: {
      count: 30,
      spreadR: 1.08,
      yMin: 0.22,
      yMax: 1.06,
      wMin: 0.038,
      wMax: 0.054,
      hMin: 0.026,
      hMax: 0.038,
      driftX: 0.26,
      driftY: -0.72,
      driftZ: 0.16,
      speedMin: 0.13,
      speedMax: 0.23,
      colors: [0xd63b36, 0xe8584c, 0xc22b2b],
      alphaMin: 0.74,
      alphaMax: 0.92,
      modeFlag: 2,
    },
  },
  kingswood_hunt: {
    mist: {
      count: 8,
      spreadR: 1.05,
      yMin: 0.2,
      yMax: 0.56,
      wMin: 0.44,
      wMax: 0.72,
      hMin: 0.16,
      hMax: 0.24,
      driftX: 0.28,
      driftY: 0.04,
      driftZ: 0.1,
      speedMin: 0.045,
      speedMax: 0.08,
      colors: [0xf7ebd2, 0xf2dfb8],
      alphaMin: 0.14,
      alphaMax: 0.21,
      styleFlag: 2,
    },
    particles: {
      count: 32,
      spreadR: 1.14,
      yMin: 0.2,
      yMax: 1.05,
      wMin: 0.038,
      wMax: 0.054,
      hMin: 0.025,
      hMax: 0.036,
      driftX: 0.3,
      driftY: -0.74,
      driftZ: 0.14,
      speedMin: 0.13,
      speedMax: 0.24,
      colors: [0xe8a73a, 0xd66b36, 0xf2c24e],
      alphaMin: 0.74,
      alphaMax: 0.92,
      modeFlag: 2,
    },
  },
  deepwood_motte: {
    mist: {
      count: 14,
      spreadR: 1.12,
      yMin: 0.2,
      yMax: 0.6,
      wMin: 0.46,
      wMax: 0.76,
      hMin: 0.18,
      hMax: 0.28,
      driftX: 0.3,
      driftY: 0.05,
      driftZ: 0.12,
      speedMin: 0.05,
      speedMax: 0.085,
      colors: [0xe2ece8, 0xd4e2dd],
      alphaMin: 0.2,
      alphaMax: 0.29,
      styleFlag: 0,
    },
    particles: {
      count: 24,
      spreadR: 1.1,
      yMin: 0.22,
      yMax: 1.0,
      wMin: 0.028,
      wMax: 0.042,
      hMin: 0.016,
      hMax: 0.024,
      driftX: 0.26,
      driftY: -0.68,
      driftZ: 0.12,
      speedMin: 0.14,
      speedMax: 0.24,
      colors: [0x6b945e, 0x90b376, 0x52784a],
      alphaMin: 0.62,
      alphaMax: 0.84,
      modeFlag: 2,
    },
  },

  // === 3. FALLING SNOW & GLACIAL FROST DRIFT ===
  haunted_forest: {
    mist: {
      count: 12,
      spreadR: 1.12,
      yMin: 0.14,
      yMax: 0.48,
      wMin: 0.48,
      wMax: 0.8,
      hMin: 0.16,
      hMax: 0.26,
      driftX: 0.32,
      driftY: 0.04,
      driftZ: 0.12,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xe4f1fa, 0xd4e6f5],
      alphaMin: 0.21,
      alphaMax: 0.3,
      styleFlag: 0,
    },
    particles: {
      count: 36,
      spreadR: 1.2,
      yMin: 0.16,
      yMax: 1.25,
      wMin: 0.028,
      wMax: 0.044,
      hMin: 0.028,
      hMax: 0.044,
      driftX: 0.22,
      driftY: -0.92,
      driftZ: 0.12,
      speedMin: 0.22,
      speedMax: 0.38,
      colors: [0xf4faff, 0xd8ecfc, 0xffffff],
      alphaMin: 0.66,
      alphaMax: 0.9,
      modeFlag: 1,
    },
  },
  the_wall_castle_black: {
    mist: {
      count: 14,
      spreadR: 1.14,
      yMin: 0.24,
      yMax: 0.9,
      wMin: 0.52,
      wMax: 0.88,
      hMin: 0.18,
      hMax: 0.3,
      driftX: 0.48,
      driftY: 0.06,
      driftZ: 0.14,
      speedMin: 0.065,
      speedMax: 0.11,
      colors: [0xe6f3fc, 0xcfe4f6],
      alphaMin: 0.22,
      alphaMax: 0.32,
      styleFlag: 0,
    },
    particles: {
      count: 40,
      spreadR: 1.22,
      yMin: 0.18,
      yMax: 1.38,
      wMin: 0.028,
      wMax: 0.044,
      hMin: 0.028,
      hMax: 0.044,
      driftX: 0.44,
      driftY: -0.98,
      driftZ: 0.14,
      speedMin: 0.28,
      speedMax: 0.48,
      colors: [0xf7fbff, 0xd4eafc, 0xffffff],
      alphaMin: 0.68,
      alphaMax: 0.92,
      modeFlag: 1,
    },
  },
  eyrie_giants_lance: {
    mist: {
      count: 14,
      spreadR: 1.08,
      yMin: 0.4,
      yMax: 1.06,
      wMin: 0.48,
      wMax: 0.82,
      hMin: 0.18,
      hMax: 0.3,
      driftX: 0.38,
      driftY: 0.05,
      driftZ: -0.1,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xedf4fa, 0xdbe8f4],
      alphaMin: 0.22,
      alphaMax: 0.31,
      styleFlag: 0,
    },
    particles: {
      count: 32,
      spreadR: 1.16,
      yMin: 0.24,
      yMax: 1.42,
      wMin: 0.026,
      wMax: 0.04,
      hMin: 0.026,
      hMax: 0.04,
      driftX: 0.28,
      driftY: -0.94,
      driftZ: 0.1,
      speedMin: 0.22,
      speedMax: 0.38,
      colors: [0xf6faff, 0xdcecfc],
      alphaMin: 0.64,
      alphaMax: 0.88,
      modeFlag: 1,
    },
  },
  lands_of_always_winter: {
    mist: {
      count: 16,
      spreadR: 1.16,
      yMin: 0.14,
      yMax: 0.56,
      wMin: 0.52,
      wMax: 0.88,
      hMin: 0.18,
      hMax: 0.3,
      driftX: 0.34,
      driftY: 0.05,
      driftZ: 0.18,
      speedMin: 0.055,
      speedMax: 0.095,
      colors: [0xcceeff, 0xdff5ff, 0xb2e2fc],
      alphaMin: 0.24,
      alphaMax: 0.34,
      styleFlag: 0,
    },
    particles: {
      count: 38,
      spreadR: 1.2,
      yMin: 0.16,
      yMax: 1.16,
      wMin: 0.028,
      wMax: 0.046,
      hMin: 0.028,
      hMax: 0.046,
      driftX: 0.26,
      driftY: -0.62,
      driftZ: 0.16,
      speedMin: 0.2,
      speedMax: 0.36,
      colors: [0x9ee6ff, 0xdaf6ff, 0xffffff],
      alphaMin: 0.66,
      alphaMax: 0.92,
      modeFlag: 3,
    },
  },

  // === 4. VOLCANIC EMBERS & RISING ASH WISPS ===
  dragonstone_obsidian: {
    mist: {
      count: 14,
      cx: 0.04,
      cz: -0.36,
      spreadR: 0.72,
      yMin: 0.46,
      yMax: 1.38,
      wMin: 0.42,
      wMax: 0.76,
      hMin: 0.2,
      hMax: 0.34,
      driftX: 0.28,
      driftY: 0.52,
      driftZ: -0.14,
      speedMin: 0.06,
      speedMax: 0.11,
      colors: [0x7e7874, 0x948c86, 0x6a6564],
      alphaMin: 0.22,
      alphaMax: 0.32,
      styleFlag: 1,
    },
    particles: {
      count: 36,
      cx: 0.04,
      cz: -0.22,
      spreadR: 0.95,
      yMin: 0.26,
      yMax: 1.46,
      wMin: 0.028,
      wMax: 0.044,
      hMin: 0.028,
      hMax: 0.044,
      driftX: 0.22,
      driftY: 0.88,
      driftZ: -0.1,
      speedMin: 0.22,
      speedMax: 0.4,
      colors: [0xff8c24, 0xffc64a, 0xff5a1a],
      alphaMin: 0.74,
      alphaMax: 0.95,
      modeFlag: 3,
    },
  },
  old_valyria_volcanoes: {
    mist: {
      count: 16,
      spreadR: 0.94,
      yMin: 0.34,
      yMax: 1.24,
      wMin: 0.44,
      wMax: 0.8,
      hMin: 0.2,
      hMax: 0.34,
      driftX: 0.3,
      driftY: 0.5,
      driftZ: -0.12,
      speedMin: 0.06,
      speedMax: 0.11,
      colors: [0x827872, 0x988c82, 0x6c6562],
      alphaMin: 0.24,
      alphaMax: 0.34,
      styleFlag: 1,
    },
    particles: {
      count: 40,
      spreadR: 1.06,
      yMin: 0.22,
      yMax: 1.38,
      wMin: 0.028,
      wMax: 0.046,
      hMin: 0.028,
      hMax: 0.046,
      driftX: 0.24,
      driftY: 0.9,
      driftZ: -0.1,
      speedMin: 0.24,
      speedMax: 0.42,
      colors: [0xff781c, 0xffbe3b, 0xff4e14],
      alphaMin: 0.76,
      alphaMax: 0.95,
      modeFlag: 3,
    },
  },
  lannisport_kilns: {
    mist: {
      count: 12,
      cx: -0.18,
      cz: -0.16,
      spreadR: 0.76,
      yMin: 0.32,
      yMax: 0.98,
      wMin: 0.36,
      wMax: 0.64,
      hMin: 0.18,
      hMax: 0.28,
      driftX: 0.28,
      driftY: 0.44,
      driftZ: -0.1,
      speedMin: 0.055,
      speedMax: 0.095,
      colors: [0xc4bab0, 0xb0a69c],
      alphaMin: 0.18,
      alphaMax: 0.27,
      styleFlag: 1,
    },
    particles: {
      count: 24,
      cx: -0.14,
      cz: -0.12,
      spreadR: 0.84,
      yMin: 0.24,
      yMax: 1.06,
      wMin: 0.024,
      wMax: 0.038,
      hMin: 0.024,
      hMax: 0.038,
      driftX: 0.2,
      driftY: 0.74,
      driftZ: -0.08,
      speedMin: 0.2,
      speedMax: 0.36,
      colors: [0xffa033, 0xffd166, 0xff6d24],
      alphaMin: 0.68,
      alphaMax: 0.9,
      modeFlag: 3,
    },
  },

  // === 5. WATERFALL SPRAY & COASTAL SEA-MIST ===
  vale_alyssas_tears: {
    mist: {
      count: 16,
      cx: -0.26,
      cz: -0.34,
      spreadR: 0.62,
      yMin: 0.16,
      yMax: 0.7,
      wMin: 0.36,
      wMax: 0.66,
      hMin: 0.18,
      hMax: 0.3,
      driftX: 0.18,
      driftY: 0.28,
      driftZ: 0.22,
      speedMin: 0.08,
      speedMax: 0.15,
      colors: [0xf0f8fc, 0xdcf0f8],
      alphaMin: 0.24,
      alphaMax: 0.35,
      styleFlag: 0,
    },
    particles: {
      count: 30,
      cx: -0.26,
      cz: -0.34,
      spreadR: 0.56,
      yMin: 0.16,
      yMax: 0.84,
      wMin: 0.022,
      wMax: 0.036,
      hMin: 0.022,
      hMax: 0.036,
      driftX: 0.14,
      driftY: 0.34,
      driftZ: 0.2,
      speedMin: 0.26,
      speedMax: 0.46,
      colors: [0xf4fbff, 0xd0eefc],
      alphaMin: 0.55,
      alphaMax: 0.82,
      modeFlag: 1,
    },
  },
  tarth_sapphire_downs: {
    mist: {
      count: 12,
      cx: 0.36,
      cz: 0.04,
      spreadR: 0.82,
      yMin: 0.14,
      yMax: 0.48,
      wMin: 0.44,
      wMax: 0.72,
      hMin: 0.16,
      hMax: 0.26,
      driftX: -0.28,
      driftY: 0.06,
      driftZ: 0.14,
      speedMin: 0.05,
      speedMax: 0.085,
      colors: [0xe6f6f6, 0xd2ecee],
      alphaMin: 0.19,
      alphaMax: 0.28,
      styleFlag: 0,
    },
    particles: {
      count: 20,
      spreadR: 1.1,
      yMin: 0.18,
      yMax: 0.78,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: -0.26,
      driftY: 0.14,
      driftZ: 0.14,
      speedMin: 0.16,
      speedMax: 0.28,
      colors: [0xf0fafa, 0xd0f0f5],
      alphaMin: 0.48,
      alphaMax: 0.72,
      modeFlag: 1,
    },
  },
  bear_island_moors: {
    mist: {
      count: 14,
      spreadR: 1.12,
      yMin: 0.18,
      yMax: 0.58,
      wMin: 0.48,
      wMax: 0.78,
      hMin: 0.18,
      hMax: 0.28,
      driftX: 0.34,
      driftY: 0.05,
      driftZ: 0.12,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xe2eef2, 0xd0e2ea],
      alphaMin: 0.22,
      alphaMax: 0.3,
      styleFlag: 0,
    },
    particles: {
      count: 22,
      spreadR: 1.12,
      yMin: 0.18,
      yMax: 0.86,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.32,
      driftY: -0.14,
      driftZ: 0.12,
      speedMin: 0.16,
      speedMax: 0.3,
      colors: [0xe6f2f6, 0xcce2ec],
      alphaMin: 0.46,
      alphaMax: 0.7,
      modeFlag: 1,
    },
  },
  casterly_rock_mines: {
    mist: {
      count: 12,
      cx: 0.12,
      cz: 0.36,
      spreadR: 0.86,
      yMin: 0.14,
      yMax: 0.52,
      wMin: 0.44,
      wMax: 0.72,
      hMin: 0.16,
      hMax: 0.26,
      driftX: 0.26,
      driftY: 0.1,
      driftZ: -0.16,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xeef6f8, 0xdcebf0],
      alphaMin: 0.19,
      alphaMax: 0.27,
      styleFlag: 0,
    },
    particles: {
      count: 22,
      spreadR: 1.06,
      yMin: 0.2,
      yMax: 1.05,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.22,
      driftY: 0.18,
      driftZ: -0.12,
      speedMin: 0.16,
      speedMax: 0.28,
      colors: [0xffe7a8, 0xf2f8fa],
      alphaMin: 0.5,
      alphaMax: 0.76,
      modeFlag: 3,
    },
  },
  red_keep_crimson_cliffs: {
    mist: {
      count: 12,
      cx: 0.22,
      cz: 0.28,
      spreadR: 0.88,
      yMin: 0.16,
      yMax: 0.56,
      wMin: 0.44,
      wMax: 0.74,
      hMin: 0.16,
      hMax: 0.26,
      driftX: -0.28,
      driftY: 0.08,
      driftZ: -0.12,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xf2eee4, 0xdfe9ec],
      alphaMin: 0.18,
      alphaMax: 0.27,
      styleFlag: 0,
    },
    particles: {
      count: 22,
      spreadR: 1.06,
      yMin: 0.22,
      yMax: 1.02,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: -0.22,
      driftY: 0.16,
      driftZ: -0.1,
      speedMin: 0.15,
      speedMax: 0.26,
      colors: [0xffe4a0, 0xf5f2e6],
      alphaMin: 0.52,
      alphaMax: 0.78,
      modeFlag: 3,
    },
  },
  harrenhal_godseye: {
    mist: {
      count: 16,
      spreadR: 1.12,
      yMin: 0.16,
      yMax: 0.68,
      wMin: 0.48,
      wMax: 0.82,
      hMin: 0.18,
      hMax: 0.3,
      driftX: -0.28,
      driftY: 0.08,
      driftZ: 0.12,
      speedMin: 0.045,
      speedMax: 0.085,
      colors: [0xd4dfe4, 0xc0cfd8],
      alphaMin: 0.23,
      alphaMax: 0.33,
      styleFlag: 0,
    },
    particles: {
      count: 24,
      spreadR: 1.08,
      yMin: 0.18,
      yMax: 0.96,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: -0.2,
      driftY: 0.24,
      driftZ: 0.1,
      speedMin: 0.14,
      speedMax: 0.26,
      colors: [0xdce6eb, 0xf2b58a],
      alphaMin: 0.5,
      alphaMax: 0.74,
      modeFlag: 1,
    },
  },
  golden_tooth_mines: {
    mist: {
      count: 12,
      spreadR: 1.06,
      yMin: 0.32,
      yMax: 0.86,
      wMin: 0.46,
      wMax: 0.76,
      hMin: 0.16,
      hMax: 0.26,
      driftX: 0.34,
      driftY: 0.06,
      driftZ: 0.1,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xecf0f2, 0xdce4ea],
      alphaMin: 0.19,
      alphaMax: 0.28,
      styleFlag: 0,
    },
    particles: {
      count: 24,
      spreadR: 1.04,
      yMin: 0.2,
      yMax: 0.94,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.26,
      driftY: 0.14,
      driftZ: 0.1,
      speedMin: 0.16,
      speedMax: 0.28,
      colors: [0xffe59e, 0xf4ecd6],
      alphaMin: 0.52,
      alphaMax: 0.76,
      modeFlag: 3,
    },
  },

  // === 6. SUNLIT GOLDEN POLLEN / HARVEST BREEZE ===
  highgarden_meadows: {
    mist: {
      count: 6,
      spreadR: 1.04,
      yMin: 0.22,
      yMax: 0.54,
      wMin: 0.44,
      wMax: 0.68,
      hMin: 0.15,
      hMax: 0.22,
      driftX: 0.24,
      driftY: 0.04,
      driftZ: 0.1,
      speedMin: 0.04,
      speedMax: 0.07,
      colors: [0xfaf2d8, 0xf2e9c8],
      alphaMin: 0.12,
      alphaMax: 0.18,
      styleFlag: 2,
    },
    particles: {
      count: 28,
      spreadR: 1.14,
      yMin: 0.16,
      yMax: 0.84,
      wMin: 0.024,
      wMax: 0.038,
      hMin: 0.024,
      hMax: 0.038,
      driftX: 0.26,
      driftY: 0.12,
      driftZ: 0.12,
      speedMin: 0.14,
      speedMax: 0.26,
      colors: [0xffe58c, 0xfff4c4, 0xf6c95e],
      alphaMin: 0.58,
      alphaMax: 0.86,
      modeFlag: 3,
    },
  },
  arbor_terraces: {
    mist: {
      count: 6,
      spreadR: 1.04,
      yMin: 0.24,
      yMax: 0.58,
      wMin: 0.42,
      wMax: 0.66,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.26,
      driftY: 0.04,
      driftZ: 0.08,
      speedMin: 0.04,
      speedMax: 0.075,
      colors: [0xfaf0d2, 0xf2e4bc],
      alphaMin: 0.12,
      alphaMax: 0.18,
      styleFlag: 2,
    },
    particles: {
      count: 26,
      spreadR: 1.12,
      yMin: 0.2,
      yMax: 0.9,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.28,
      driftY: 0.1,
      driftZ: 0.1,
      speedMin: 0.14,
      speedMax: 0.24,
      colors: [0xffe284, 0xf7cf60, 0xfff2c2],
      alphaMin: 0.56,
      alphaMax: 0.84,
      modeFlag: 3,
    },
  },
  reach_goldengrove: {
    mist: {
      count: 6,
      spreadR: 1.06,
      yMin: 0.22,
      yMax: 0.56,
      wMin: 0.44,
      wMax: 0.68,
      hMin: 0.15,
      hMax: 0.22,
      driftX: 0.3,
      driftY: 0.04,
      driftZ: 0.1,
      speedMin: 0.045,
      speedMax: 0.08,
      colors: [0xfaf0d0, 0xf3e2b4],
      alphaMin: 0.12,
      alphaMax: 0.19,
      styleFlag: 2,
    },
    particles: {
      count: 28,
      spreadR: 1.14,
      yMin: 0.16,
      yMax: 0.92,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.32,
      driftY: 0.1,
      driftZ: 0.12,
      speedMin: 0.15,
      speedMax: 0.27,
      colors: [0xffdf78, 0xf5c44d, 0xfff1ba],
      alphaMin: 0.58,
      alphaMax: 0.85,
      modeFlag: 3,
    },
  },
  blackwater_granaries: {
    mist: {
      count: 6,
      spreadR: 1.04,
      yMin: 0.2,
      yMax: 0.52,
      wMin: 0.42,
      wMax: 0.66,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.26,
      driftY: 0.04,
      driftZ: 0.1,
      speedMin: 0.04,
      speedMax: 0.075,
      colors: [0xf7ecd0, 0xeee0ba],
      alphaMin: 0.12,
      alphaMax: 0.18,
      styleFlag: 2,
    },
    particles: {
      count: 24,
      spreadR: 1.1,
      yMin: 0.16,
      yMax: 0.82,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.28,
      driftY: 0.1,
      driftZ: 0.1,
      speedMin: 0.14,
      speedMax: 0.25,
      colors: [0xffe080, 0xf2c554, 0xfff0be],
      alphaMin: 0.54,
      alphaMax: 0.82,
      modeFlag: 3,
    },
  },
  riverrun_watermills: {
    mist: {
      count: 10,
      spreadR: 1.06,
      yMin: 0.14,
      yMax: 0.46,
      wMin: 0.42,
      wMax: 0.7,
      hMin: 0.15,
      hMax: 0.24,
      driftX: 0.24,
      driftY: 0.06,
      driftZ: 0.18,
      speedMin: 0.05,
      speedMax: 0.085,
      colors: [0xeaf6f4, 0xd8ecec],
      alphaMin: 0.16,
      alphaMax: 0.24,
      styleFlag: 0,
    },
    particles: {
      count: 24,
      spreadR: 1.12,
      yMin: 0.16,
      yMax: 0.84,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.22,
      driftY: 0.12,
      driftZ: 0.16,
      speedMin: 0.15,
      speedMax: 0.26,
      colors: [0xffe794, 0xe8f8fa, 0xfff4c8],
      alphaMin: 0.54,
      alphaMax: 0.82,
      modeFlag: 3,
    },
  },
  tumbleton_market: {
    mist: {
      count: 8,
      spreadR: 1.06,
      yMin: 0.16,
      yMax: 0.48,
      wMin: 0.42,
      wMax: 0.68,
      hMin: 0.15,
      hMax: 0.23,
      driftX: 0.24,
      driftY: 0.05,
      driftZ: 0.12,
      speedMin: 0.045,
      speedMax: 0.08,
      colors: [0xf4f0e0, 0xe2eee8],
      alphaMin: 0.14,
      alphaMax: 0.21,
      styleFlag: 0,
    },
    particles: {
      count: 24,
      spreadR: 1.1,
      yMin: 0.16,
      yMax: 0.84,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.26,
      driftY: 0.12,
      driftZ: 0.1,
      speedMin: 0.14,
      speedMax: 0.25,
      colors: [0xffe388, 0xfff2c2],
      alphaMin: 0.54,
      alphaMax: 0.82,
      modeFlag: 3,
    },
  },
  castle_darry_plowlands: {
    mist: {
      count: 6,
      spreadR: 1.04,
      yMin: 0.2,
      yMax: 0.52,
      wMin: 0.42,
      wMax: 0.66,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.26,
      driftY: 0.04,
      driftZ: 0.1,
      speedMin: 0.04,
      speedMax: 0.075,
      colors: [0xf6ecd2, 0xede0be],
      alphaMin: 0.12,
      alphaMax: 0.18,
      styleFlag: 2,
    },
    particles: {
      count: 24,
      spreadR: 1.1,
      yMin: 0.16,
      yMax: 0.82,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.26,
      driftY: 0.1,
      driftZ: 0.12,
      speedMin: 0.14,
      speedMax: 0.25,
      colors: [0xffe284, 0xf2c858, 0xfff2c4],
      alphaMin: 0.54,
      alphaMax: 0.82,
      modeFlag: 3,
    },
  },
  horn_hill_downs: {
    mist: {
      count: 6,
      spreadR: 1.04,
      yMin: 0.2,
      yMax: 0.54,
      wMin: 0.42,
      wMax: 0.68,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.26,
      driftY: 0.05,
      driftZ: 0.1,
      speedMin: 0.045,
      speedMax: 0.075,
      colors: [0xf5f2dc, 0xe8eed8],
      alphaMin: 0.13,
      alphaMax: 0.19,
      styleFlag: 2,
    },
    particles: {
      count: 24,
      spreadR: 1.12,
      yMin: 0.16,
      yMax: 0.82,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.28,
      driftY: 0.12,
      driftZ: 0.1,
      speedMin: 0.14,
      speedMax: 0.25,
      colors: [0xffe692, 0xfff6cc, 0xd8f09c],
      alphaMin: 0.54,
      alphaMax: 0.82,
      modeFlag: 3,
    },
  },
  pentos_velvet_estates: {
    mist: {
      count: 6,
      spreadR: 1.04,
      yMin: 0.22,
      yMax: 0.56,
      wMin: 0.42,
      wMax: 0.68,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.24,
      driftY: 0.04,
      driftZ: 0.08,
      speedMin: 0.04,
      speedMax: 0.075,
      colors: [0xf8ebd0, 0xf2dfc0],
      alphaMin: 0.12,
      alphaMax: 0.19,
      styleFlag: 2,
    },
    particles: {
      count: 26,
      spreadR: 1.12,
      yMin: 0.18,
      yMax: 0.86,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.24,
      driftY: 0.12,
      driftZ: 0.1,
      speedMin: 0.14,
      speedMax: 0.25,
      colors: [0xffe084, 0xf7ba5c, 0xfff2c6],
      alphaMin: 0.56,
      alphaMax: 0.84,
      modeFlag: 3,
    },
  },

  // === 7. DESERT SAND WISPS & SUNLIT HEAT MOTES ===
  dorne_princes_pass: {
    mist: {
      count: 12,
      spreadR: 1.12,
      yMin: 0.14,
      yMax: 0.52,
      wMin: 0.52,
      wMax: 0.86,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.46,
      driftY: 0.05,
      driftZ: 0.14,
      speedMin: 0.06,
      speedMax: 0.11,
      colors: [0xebd0a4, 0xdfb984],
      alphaMin: 0.19,
      alphaMax: 0.27,
      styleFlag: 2,
    },
    particles: {
      count: 26,
      spreadR: 1.16,
      yMin: 0.14,
      yMax: 0.82,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.48,
      driftY: 0.08,
      driftZ: 0.14,
      speedMin: 0.22,
      speedMax: 0.38,
      colors: [0xf7dcab, 0xffe8ba, 0xe8bd7d],
      alphaMin: 0.52,
      alphaMax: 0.78,
      modeFlag: 1,
    },
  },
  red_waste_vaes_tolorro: {
    mist: {
      count: 14,
      spreadR: 1.16,
      yMin: 0.14,
      yMax: 0.54,
      wMin: 0.54,
      wMax: 0.9,
      hMin: 0.14,
      hMax: 0.24,
      driftX: 0.5,
      driftY: 0.05,
      driftZ: 0.16,
      speedMin: 0.065,
      speedMax: 0.115,
      colors: [0xe6c290, 0xd8a872],
      alphaMin: 0.21,
      alphaMax: 0.3,
      styleFlag: 2,
    },
    particles: {
      count: 30,
      spreadR: 1.18,
      yMin: 0.14,
      yMax: 0.84,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.52,
      driftY: 0.08,
      driftZ: 0.16,
      speedMin: 0.24,
      speedMax: 0.42,
      colors: [0xf4d29a, 0xe8b574, 0xffe4b4],
      alphaMin: 0.54,
      alphaMax: 0.8,
      modeFlag: 1,
    },
  },
  sunspear_water_gardens: {
    mist: {
      count: 10,
      spreadR: 1.06,
      yMin: 0.18,
      yMax: 0.54,
      wMin: 0.44,
      wMax: 0.72,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.3,
      driftY: 0.08,
      driftZ: 0.1,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xf2e4c4, 0xd8f0ee],
      alphaMin: 0.16,
      alphaMax: 0.24,
      styleFlag: 2,
    },
    particles: {
      count: 24,
      spreadR: 1.1,
      yMin: 0.18,
      yMax: 0.84,
      wMin: 0.024,
      wMax: 0.036,
      hMin: 0.024,
      hMax: 0.036,
      driftX: 0.28,
      driftY: 0.14,
      driftZ: 0.1,
      speedMin: 0.16,
      speedMax: 0.28,
      colors: [0xffe6a0, 0xdcf6f6, 0xfff3cc],
      alphaMin: 0.54,
      alphaMax: 0.8,
      modeFlag: 3,
    },
  },
  astapor_red_pyramids: {
    mist: {
      count: 12,
      spreadR: 1.12,
      yMin: 0.16,
      yMax: 0.56,
      wMin: 0.5,
      wMax: 0.84,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.44,
      driftY: 0.05,
      driftZ: 0.14,
      speedMin: 0.06,
      speedMax: 0.1,
      colors: [0xe8c696, 0xdcb480],
      alphaMin: 0.19,
      alphaMax: 0.27,
      styleFlag: 2,
    },
    particles: {
      count: 26,
      spreadR: 1.14,
      yMin: 0.16,
      yMax: 0.88,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.44,
      driftY: 0.08,
      driftZ: 0.14,
      speedMin: 0.2,
      speedMax: 0.36,
      colors: [0xf5d7a4, 0xffe4b6, 0xe6b97c],
      alphaMin: 0.52,
      alphaMax: 0.78,
      modeFlag: 1,
    },
  },
  meereen_great_pyramid: {
    mist: {
      count: 12,
      spreadR: 1.12,
      yMin: 0.18,
      yMax: 0.62,
      wMin: 0.5,
      wMax: 0.84,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.42,
      driftY: 0.06,
      driftZ: 0.12,
      speedMin: 0.055,
      speedMax: 0.1,
      colors: [0xead0a2, 0xdebe8c],
      alphaMin: 0.18,
      alphaMax: 0.26,
      styleFlag: 2,
    },
    particles: {
      count: 26,
      spreadR: 1.14,
      yMin: 0.18,
      yMax: 0.94,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.42,
      driftY: 0.1,
      driftZ: 0.12,
      speedMin: 0.2,
      speedMax: 0.34,
      colors: [0xf7dcb0, 0xffe7ba, 0xe8be82],
      alphaMin: 0.52,
      alphaMax: 0.78,
      modeFlag: 1,
    },
  },
  dothraki_sea: {
    mist: {
      count: 10,
      spreadR: 1.12,
      yMin: 0.14,
      yMax: 0.48,
      wMin: 0.5,
      wMax: 0.82,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.48,
      driftY: 0.04,
      driftZ: 0.12,
      speedMin: 0.06,
      speedMax: 0.105,
      colors: [0xe6d8ae, 0xd8c898],
      alphaMin: 0.17,
      alphaMax: 0.25,
      styleFlag: 2,
    },
    particles: {
      count: 28,
      spreadR: 1.16,
      yMin: 0.14,
      yMax: 0.78,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.5,
      driftY: 0.08,
      driftZ: 0.14,
      speedMin: 0.22,
      speedMax: 0.38,
      colors: [0xf4e0a4, 0xffecc0, 0xdcc47c],
      alphaMin: 0.52,
      alphaMax: 0.78,
      modeFlag: 1,
    },
  },
  lhazar_lamb_valleys: {
    mist: {
      count: 10,
      spreadR: 1.1,
      yMin: 0.16,
      yMax: 0.48,
      wMin: 0.46,
      wMax: 0.76,
      hMin: 0.14,
      hMax: 0.22,
      driftX: 0.38,
      driftY: 0.04,
      driftZ: 0.12,
      speedMin: 0.05,
      speedMax: 0.09,
      colors: [0xeadcb6, 0xdfcfa4],
      alphaMin: 0.16,
      alphaMax: 0.24,
      styleFlag: 2,
    },
    particles: {
      count: 24,
      spreadR: 1.12,
      yMin: 0.14,
      yMax: 0.76,
      wMin: 0.022,
      wMax: 0.034,
      hMin: 0.022,
      hMax: 0.034,
      driftX: 0.38,
      driftY: 0.08,
      driftZ: 0.12,
      speedMin: 0.18,
      speedMax: 0.32,
      colors: [0xf6e2ac, 0xffeec2, 0xe2c886],
      alphaMin: 0.52,
      alphaMax: 0.76,
      modeFlag: 1,
    },
  },
};

function buildInstancedWeatherLayer(
  count: number,
  seedKey: string,
  hexRadius: number,
  terrainTopY: number,
  spec: {
    cx?: number;
    cz?: number;
    spreadR: number;
    yMin: number;
    yMax: number;
    wMin: number;
    wMax: number;
    hMin: number;
    hMax: number;
    driftX: number;
    driftY: number;
    driftZ: number;
    speedMin: number;
    speedMax: number;
    colors: ReadonlyArray<number>;
    alphaMin: number;
    alphaMax: number;
    flag: number;
  },
  tracker: DisposableTracker
): THREE.InstancedBufferGeometry {
  const S = hexRadius / 2.2;
  const maxInteriorR = hexRadius * 0.68;
  const rng = createSeededRng(seedKey);

  const geo = new THREE.InstancedBufferGeometry();
  geo.instanceCount = count;

  // Compact 4-vertex unit billboard quad
  const quadPos = new Float32Array([
    -0.5, -0.5, 0,
     0.5, -0.5, 0,
     0.5,  0.5, 0,
    -0.5,  0.5, 0,
  ]);
  const quadUv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const quadIdx = new Uint16Array([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('position', new THREE.BufferAttribute(quadPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(quadUv, 2));
  geo.setIndex(new THREE.BufferAttribute(quadIdx, 1));

  // Compact per-instance buffers (48 bytes / instance total!)
  const anchors = new Float32Array(count * 3);
  const motions = new Float32Array(count * 4);
  const sizeSpeeds = new Float32Array(count * 4);
  const colors = new Uint8Array(count * 4);

  const cx = (spec.cx ?? 0) * S;
  const cz = (spec.cz ?? 0) * S;
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // Uniform disk sampling clamped strictly inside hex interior radius
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * spec.spreadR * S;
    let x = cx + Math.cos(a) * rad;
    let z = cz + Math.sin(a) * rad;
    const dist = Math.hypot(x, z);
    if (dist > maxInteriorR) {
      const k = maxInteriorR / dist;
      x *= k;
      z *= k;
    }
    const y = terrainTopY + (spec.yMin + rng() * (spec.yMax - spec.yMin)) * S;

    anchors[i * 3] = x;
    anchors[i * 3 + 1] = y;
    anchors[i * 3 + 2] = z;

    const jitter = 0.78 + rng() * 0.44;
    motions[i * 4] = spec.driftX * S * jitter;
    motions[i * 4 + 1] = spec.driftY * S * jitter;
    motions[i * 4 + 2] = spec.driftZ * S * jitter;
    motions[i * 4 + 3] = rng();

    const w = (spec.wMin + rng() * (spec.wMax - spec.wMin)) * S;
    const h = (spec.hMin + rng() * (spec.hMax - spec.hMin)) * S;
    const speed = spec.speedMin + rng() * (spec.speedMax - spec.speedMin);
    sizeSpeeds[i * 4] = w;
    sizeSpeeds[i * 4 + 1] = h;
    sizeSpeeds[i * 4 + 2] = speed;
    sizeSpeeds[i * 4 + 3] = spec.flag;

    const hexCol = spec.colors[Math.floor(rng() * spec.colors.length)];
    tmpColor.setHex(hexCol);
    const alpha = spec.alphaMin + rng() * (spec.alphaMax - spec.alphaMin);
    colors[i * 4] = Math.round(tmpColor.r * 255);
    colors[i * 4 + 1] = Math.round(tmpColor.g * 255);
    colors[i * 4 + 2] = Math.round(tmpColor.b * 255);
    colors[i * 4 + 3] = Math.round(THREE.MathUtils.clamp(alpha, 0, 1) * 255);
  }

  geo.setAttribute('aAnchor', new THREE.InstancedBufferAttribute(anchors, 3));
  geo.setAttribute('aMotion', new THREE.InstancedBufferAttribute(motions, 4));
  geo.setAttribute('aSizeSpeed', new THREE.InstancedBufferAttribute(sizeSpeeds, 4));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 4, true));

  // Generous bounding sphere inside hex so frustum culling works accurately without ever popping
  geo.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, terrainTopY + 0.75 * S, 0),
    hexRadius * 0.96
  );

  return tracker.trackGeo(geo);
}

const noopRaycast = (): void => {};

/**
 * Builds the GPU-animated per-hex localized micro-weather group for any of the 37 GoT scenes.
 */
export function createHexWeather(
  hexId: string,
  sceneId: SceneId,
  hexRadius: number,
  terrainTopY: number,
  tracker: DisposableTracker
): THREE.Group {
  const group = new THREE.Group();
  group.name = `HexWeather_${hexId}_${sceneId}`;
  group.userData.animated = true;

  const profile = SCENE_WEATHER_PROFILES[sceneId];
  if (!profile) return group;

  if (profile.mist && profile.mist.count > 0) {
    const m = profile.mist;
    const mistGeo = buildInstancedWeatherLayer(
      m.count,
      `weather_mist_${sceneId}`,
      hexRadius,
      terrainTopY,
      { ...m, flag: m.styleFlag },
      tracker
    );
    const mistMesh = new THREE.Mesh(mistGeo, getSharedMistMaterial());
    mistMesh.name = `WeatherMist_${sceneId}`;
    mistMesh.userData.animated = true;
    mistMesh.renderOrder = 4;
    mistMesh.castShadow = false;
    mistMesh.receiveShadow = false;
    mistMesh.raycast = noopRaycast;
    group.add(mistMesh);
  }

  if (profile.particles && profile.particles.count > 0) {
    const p = profile.particles;
    const partGeo = buildInstancedWeatherLayer(
      p.count,
      `weather_part_${sceneId}`,
      hexRadius,
      terrainTopY,
      { ...p, flag: p.modeFlag },
      tracker
    );
    const partMesh = new THREE.Mesh(partGeo, getSharedParticleMaterial());
    partMesh.name = `WeatherParticles_${sceneId}`;
    partMesh.userData.animated = true;
    partMesh.renderOrder = 5;
    partMesh.castShadow = false;
    partMesh.receiveShadow = false;
    partMesh.raycast = noopRaycast;
    group.add(partMesh);
  }

  return group;
}
