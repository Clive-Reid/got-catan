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
}

const materialCache = new Map<HouseId, HouseMaterialSet>();
let activeTheme: 'citadel-day' | 'obsidian-night' = 'citadel-day';

// Cached Procedural Micro-Bump/Roughness PBR Textures & Ground Contact-AO Shadow for all 8 Houses!
interface SharedPieceTextures {
  stoneBump: THREE.CanvasTexture;
  jadeVein: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  contactAo: THREE.CanvasTexture;
  contactAoMat: THREE.MeshBasicMaterial;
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
    opacity: 0.68,
    depthWrite: false,
  });
  sharedTextures = { stoneBump, jadeVein, brushedMetal, contactAo, contactAoMat };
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

function getHouseMaterials(house: HouseId): HouseMaterialSet {
  const existing = materialCache.get(house);
  if (existing) return existing;

  let set: HouseMaterialSet;

  switch (house) {
    case 'stark': {
      // Heirloom Carved Mutton-Fat White Jade / Alabaster + Brushed Pewter + Ruby Weirwood Leaves
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0xf4f6f9,
          roughness: 0.2,
          metalness: 0.02,
          ior: 1.61,
          clearcoat: 0.92,
          clearcoatRoughness: 0.14,
          sheen: 0.35,
          sheenColor: new THREE.Color(0xe2e8f0),
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0x475569,
          roughness: 0.38,
          metalness: 0.16,
          clearcoat: 0.42,
          clearcoatRoughness: 0.22,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xcbd5e1,
          metalness: 0.88,
          roughness: 0.24,
          clearcoat: 0.68,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x64748b,
          roughness: 0.48,
          metalness: 0.1,
          clearcoat: 0.28,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x3b2a1e,
          roughness: 0.72,
          metalness: 0.05,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.38,
          metalness: 0.08,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xfde68a,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.85,
          roughness: 0.2,
        }),
        // Winterfell geothermal blue-crystal glass garden dome (zero-transmission single-pass optical crystal!)
        specialGlass: new THREE.MeshPhysicalMaterial({
          color: 0x9be7ff,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.32,
          metalness: 0.05,
          roughness: 0.08,
          transparent: true,
          opacity: 0.78,
          depthWrite: true,
          transmission: 0,
          ior: 1.54,
          sheen: 0.88,
          sheenColor: new THREE.Color(0xbae6fd),
          sheenRoughness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        }),
        // Carved pigeon-blood Ruby lacquer Weirwood foliage
        specialAccent: new THREE.MeshPhysicalMaterial({
          color: 0xdc2626,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.25,
          roughness: 0.18,
          metalness: 0.04,
          ior: 1.76,
          clearcoat: 0.94,
          clearcoatRoughness: 0.1,
        }),
      };
      break;
    }

    case 'lannister': {
      // Heirloom Carnelian / Cinnabar Red Lacquer + 24K Burnished Gold + Warm Honey Travertine
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0xdc2626,
          roughness: 0.16,
          metalness: 0.04,
          ior: 1.54,
          clearcoat: 0.96,
          clearcoatRoughness: 0.09,
          sheen: 0.3,
          sheenColor: new THREE.Color(0xfca5a5),
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xf1dec0,
          roughness: 0.34,
          metalness: 0.04,
          clearcoat: 0.48,
          clearcoatRoughness: 0.2,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xfbbf24,
          metalness: 0.94,
          roughness: 0.16,
          clearcoat: 0.82,
          clearcoatRoughness: 0.1,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xd4a96a,
          roughness: 0.46,
          metalness: 0.1,
          clearcoat: 0.3,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x5c2d16,
          roughness: 0.6,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          roughness: 0.36,
          metalness: 0.12,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.9,
          roughness: 0.18,
        }),
      };
      break;
    }

    case 'targaryen': {
      // Heirloom Glossy Smoked Volcanic Obsidian Glass + Garnet-Ruby Dragon Spires + Molten Amber Veins
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x1e192b,
          roughness: 0.12,
          metalness: 0.24,
          ior: 1.52,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xdc2626,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.22,
          roughness: 0.16,
          metalness: 0.08,
          ior: 1.74,
          clearcoat: 0.95,
          clearcoatRoughness: 0.08,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xb91c1c,
          metalness: 0.85,
          roughness: 0.2,
          clearcoat: 0.78,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x2b253a,
          roughness: 0.28,
          metalness: 0.22,
          clearcoat: 0.65,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x14111a,
          roughness: 0.55,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.22,
          roughness: 0.36,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xffedd5,
          emissive: 0xf97316,
          emissiveIntensity: 1.45,
          roughness: 0.15,
        }),
      };
      break;
    }

    case 'baratheon': {
      // Heirloom Warm Honey-Amber Glaze + Forged Antique Brass + Blackened Storm-Iron
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0xf59e0b,
          emissive: 0x78350f,
          emissiveIntensity: 0.14,
          roughness: 0.16,
          metalness: 0.12,
          ior: 1.55,
          clearcoat: 0.94,
          clearcoatRoughness: 0.1,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0x1f2937,
          roughness: 0.36,
          metalness: 0.42,
          clearcoat: 0.48,
          clearcoatRoughness: 0.22,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xfacc15,
          metalness: 0.9,
          roughness: 0.2,
          clearcoat: 0.72,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x374151,
          roughness: 0.48,
          metalness: 0.22,
          clearcoat: 0.3,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x422a17,
          roughness: 0.7,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          roughness: 0.38,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.15,
          roughness: 0.16,
        }),
        specialAccent: new THREE.MeshStandardMaterial({
          color: 0x111827,
          metalness: 0.82,
          roughness: 0.32,
        }),
      };
      break;
    }

    case 'tyrell': {
      // Heirloom Translucent Imperial Emerald Jadeite (帝王綠翡翠) + Veined White Marble + 24K Gold Roses
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x10b981,
          emissive: 0x047857,
          emissiveIntensity: 0.22,
          roughness: 0.12,
          metalness: 0.06,
          transparent: true,
          opacity: 0.9,
          depthWrite: true,
          transmission: 0,
          ior: 1.66,
          sheen: 0.86,
          sheenColor: new THREE.Color(0x6ee7b7),
          sheenRoughness: 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.07,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xf8fafc,
          roughness: 0.22,
          metalness: 0.0,
          clearcoat: 0.78,
          clearcoatRoughness: 0.14,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xfde047,
          metalness: 0.92,
          roughness: 0.17,
          clearcoat: 0.76,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xe2e8f0,
          roughness: 0.3,
          metalness: 0.04,
          clearcoat: 0.5,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x065f46,
          roughness: 0.62,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x10b981,
          roughness: 0.36,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xfde047,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        }),
        specialAccent: new THREE.MeshPhysicalMaterial({
          color: 0x10b981,
          roughness: 0.24,
          clearcoat: 0.82,
        }),
      };
      break;
    }

    case 'greyjoy': {
      // Heirloom Deep-Sea Aquamarine Beryl + Patinated Antique Sea-Bronze + Weathered Ironstone
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x0ea5e9,
          emissive: 0x0369a1,
          emissiveIntensity: 0.22,
          roughness: 0.12,
          metalness: 0.08,
          transparent: true,
          opacity: 0.88,
          depthWrite: true,
          transmission: 0,
          ior: 1.58,
          sheen: 0.86,
          sheenColor: new THREE.Color(0x7dd3fc),
          sheenRoughness: 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0x475569,
          roughness: 0.42,
          metalness: 0.32,
          clearcoat: 0.4,
          clearcoatRoughness: 0.22,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xcd7f32,
          metalness: 0.88,
          roughness: 0.25,
          clearcoat: 0.62,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x334155,
          roughness: 0.54,
          metalness: 0.16,
          clearcoat: 0.25,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x292524,
          roughness: 0.66,
          metalness: 0.12,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          roughness: 0.38,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          emissive: 0x38bdf8,
          emissiveIntensity: 1.0,
          roughness: 0.18,
        }),
        specialAccent: new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.78,
          roughness: 0.34,
        }),
      };
      break;
    }

    case 'martell': {
      // Heirloom Sunstone Terracotta Glaze (#EA580C) & Rhoynish Burnished Gold (#FACC15) + Turquoise Glaze
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0xea580c,
          emissive: 0x7c2d12,
          emissiveIntensity: 0.14,
          roughness: 0.18,
          metalness: 0.06,
          ior: 1.56,
          clearcoat: 0.94,
          clearcoatRoughness: 0.1,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xf5deb3,
          roughness: 0.34,
          metalness: 0.04,
          clearcoat: 0.48,
          clearcoatRoughness: 0.2,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xfacc15,
          metalness: 0.93,
          roughness: 0.16,
          clearcoat: 0.85,
          clearcoatRoughness: 0.1,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0xd9a066,
          roughness: 0.48,
          metalness: 0.08,
          clearcoat: 0.28,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x7c2d12,
          roughness: 0.62,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0xea580c,
          roughness: 0.36,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf97316,
          emissiveIntensity: 1.05,
          roughness: 0.16,
        }),
        specialGlass: new THREE.MeshPhysicalMaterial({
          color: 0x2dd4bf,
          emissive: 0x0d9488,
          emissiveIntensity: 0.32,
          roughness: 0.1,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        }),
      };
      break;
    }

    case 'arryn': {
      // Heirloom Celestial Lapis-Sapphire (#2563EB) & Pure Moon-Ivory Marble (#F8FAFC) + Sterling Platinum
      set = {
        primary: new THREE.MeshPhysicalMaterial({
          color: 0x2563eb,
          emissive: 0x1e3a8a,
          emissiveIntensity: 0.16,
          roughness: 0.14,
          metalness: 0.06,
          ior: 1.76,
          clearcoat: 0.96,
          clearcoatRoughness: 0.08,
        }),
        secondary: new THREE.MeshPhysicalMaterial({
          color: 0xf8fafc,
          roughness: 0.2,
          metalness: 0.0,
          clearcoat: 0.84,
          clearcoatRoughness: 0.12,
        }),
        metal: new THREE.MeshPhysicalMaterial({
          color: 0xe2e8f0,
          metalness: 0.92,
          roughness: 0.18,
          clearcoat: 0.76,
        }),
        stone: new THREE.MeshPhysicalMaterial({
          color: 0x94a3b8,
          roughness: 0.48,
          metalness: 0.12,
          clearcoat: 0.26,
        }),
        timber: new THREE.MeshStandardMaterial({
          color: 0x1e3a8a,
          roughness: 0.58,
        }),
        banner: new THREE.MeshStandardMaterial({
          color: 0x2563eb,
          roughness: 0.36,
          side: THREE.DoubleSide,
        }),
        glow: new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x60a5fa,
          emissiveIntensity: 0.95,
          roughness: 0.18,
        }),
      };
      break;
    }
  }

  const tex = getSharedPieceTextures();
  // Apply silky carved ashlar stone, subtle jade cloud-veining & satin metal patina (zero 3D-print striations!)
  set.primary.bumpMap = tex.jadeVein;
  set.primary.bumpScale = 0.003;
  set.secondary.bumpMap = tex.stoneBump;
  set.secondary.bumpScale = 0.008;
  set.stone.bumpMap = tex.stoneBump;
  set.stone.bumpScale = 0.011;
  set.metal.bumpMap = tex.brushedMetal;
  set.metal.bumpScale = 0.0025;
  set.metal.roughnessMap = tex.brushedMetal;

  applyThemeToMaterialSet(house, set, activeTheme);
  materialCache.set(house, set);
  return set;
}

export function setHousePiecesTheme(theme: 'citadel-day' | 'obsidian-night'): void {
  activeTheme = theme;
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
  }
  materialCache.clear();
  if (sharedTextures) {
    sharedTextures.stoneBump.dispose();
    sharedTextures.jadeVein.dispose();
    sharedTextures.brushedMetal.dispose();
    sharedTextures.contactAo.dispose();
    sharedTextures.contactAoMat.dispose();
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
 * Shared helper: builds a crisp faction-identifiable beveled plinth with foundation skirt
 * so Catan veterans can read ownership & piece tier (Settlement vs City) instantaneously.
 */
function addVertexPlinth(
  group: THREE.Group,
  mats: HouseMaterialSet,
  radius: number,
  height: number,
  isCity: boolean
): void {
  // Grounded contact ambient occlusion shadow beneath Settlement / City plinth
  addContactAoBase(group, radius * 2.55, radius * 2.55, 0.004);

  // Foundation skirt below y=0 prevents any gap on beveled hex corners
  const skirt = shadowMesh(
    new THREE.CylinderGeometry(radius * 1.02, radius * 1.05, 0.08, 16),
    mats.secondary,
    false,
    true
  );
  skirt.position.y = -0.04;
  group.add(skirt);

  // Main faction-colored beveled base (20-seg smooth cylinder matching metallic bezel rings)
  const base = shadowMesh(
    new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, height, 20),
    mats.primary
  );
  base.position.y = height * 0.5;
  group.add(base);

  // Metallic outer bezel ring
  const metalRing = shadowMesh(
    new THREE.TorusGeometry(radius * 0.95, isCity ? 0.018 : 0.014, 10, 28),
    mats.metal,
    false,
    true
  );
  metalRing.rotation.x = Math.PI / 2;
  metalRing.position.y = height;
  group.add(metalRing);

  // Inner courtyard terrace top
  const courtyard = shadowMesh(
    new THREE.CylinderGeometry(radius * 0.87, radius * 0.91, 0.024, 20),
    mats.stone,
    false,
    true
  );
  courtyard.position.y = height + 0.01;
  group.add(courtyard);

  if (isCity) {
    // Second lower metallic tier ring to visually signify 2-VP City grandeur
    const lowerRing = shadowMesh(
      new THREE.TorusGeometry(radius * 1.03, 0.013, 10, 28),
      mats.metal,
      false,
      true
    );
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = 0.016;
    group.add(lowerRing);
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
// STEP 3A: 6 BESPOKE GREAT HOUSE ROADS (Local X = length 1.22, Local Z = width)
// ============================================================================
export function createHouseRoad(house: HouseId): THREE.Group {
  const group = new THREE.Group();
  group.name = `Road_${house}`;
  const mats = getHouseMaterials(house);

  // Grounded contact ambient occlusion shadow beneath Road causeway
  addContactAoBase(group, 1.38, 0.42, 0.004);

  // Common sub-grade skirt below y=0 so road hugs hex edge seam cleanly
  const subSkirt = shadowMesh(
    new THREE.BoxGeometry(1.18, 0.07, 0.24),
    mats.secondary,
    false,
    true
  );
  subSkirt.position.y = -0.035;
  group.add(subSkirt);

  switch (house) {
    case 'stark': {
      // Paved northern granite causeway edged with timber palisade stakes & Stark direwolf banner post
      const bed = shadowMesh(new THREE.BoxGeometry(1.22, 0.065, 0.26), mats.secondary);
      bed.position.y = 0.032;
      group.add(bed);

      // Crisp bone-white snow-frosted curbs along flanks for unmistakable Stark readability
      for (const side of [-1, 1] as const) {
        const curb = shadowMesh(new THREE.BoxGeometry(1.22, 0.078, 0.036), mats.primary);
        curb.position.set(0, 0.04, side * 0.115);
        group.add(curb);
      }

      // 6 sculpted northern granite ashlar paving stones
      for (let i = 0; i < 6; i++) {
        const x = -0.475 + i * 0.19;
        const paver = shadowMesh(
          new THREE.BoxGeometry(0.165, 0.022, 0.165),
          i % 2 === 0 ? mats.primary : mats.stone
        );
        paver.position.set(x, 0.072, 0);
        group.add(paver);
      }

      // Sharpened dark-timber palisade stakes tilted outward along both flanks
      for (const side of [-1, 1] as const) {
        for (let i = 0; i < 5; i++) {
          const x = -0.44 + i * 0.22;
          const stake = shadowMesh(
            new THREE.CylinderGeometry(0.006, 0.017, 0.145, 10),
            mats.timber
          );
          stake.position.set(x, 0.115, side * 0.122);
          stake.rotation.x = side * 0.22;
          group.add(stake);
        }
      }

      // Miniature Stark Direwolf Banner Post at center flank
      const banner = addBannerStandard(group, mats, 0.05, 0.075, -0.11, 0.23, 0.085, 0.1);
      const wolfSigil = shadowMesh(
        new THREE.OctahedronGeometry(0.016, 0),
        mats.secondary
      );
      wolfSigil.scale.set(1.2, 0.8, 0.4);
      wolfSigil.position.set(0.048, 0.175, 0.007);
      banner.add(wolfSigil);
      break;
    }

    case 'lannister': {
      // Imperial red-sandstone Goldroad lined with gilded lion-topped bollards & crimson pennants
      const bed = shadowMesh(new THREE.BoxGeometry(1.22, 0.068, 0.265), mats.primary);
      bed.position.y = 0.034;
      group.add(bed);

      // Warm Goldroad sandstone roadway crown
      const roadway = shadowMesh(new THREE.BoxGeometry(1.18, 0.022, 0.175), mats.secondary);
      roadway.position.y = 0.076;
      group.add(roadway);

      // Twin burnished gold imperial wheel inlays
      for (const side of [-1, 1] as const) {
        const goldTrack = shadowMesh(new THREE.BoxGeometry(1.2, 0.012, 0.02), mats.metal);
        goldTrack.position.set(0, 0.086, side * 0.098);
        group.add(goldTrack);
      }

      // 6 gilded lion-topped bollards
      for (const side of [-1, 1] as const) {
        for (const x of [-0.42, 0, 0.42]) {
          const post = shadowMesh(
            new THREE.CylinderGeometry(0.016, 0.021, 0.105, 14),
            mats.metal
          );
          post.position.set(x, 0.115, side * 0.112);
          group.add(post);

          const lionCrest = shadowMesh(
            new THREE.DodecahedronGeometry(0.023, 0),
            mats.metal
          );
          lionCrest.scale.set(1.15, 1.0, 0.85);
          lionCrest.position.set(x, 0.18, side * 0.112);
          group.add(lionCrest);
        }
      }

      // Twin fluttering crimson & gold pennants
      addBannerStandard(group, mats, -0.21, 0.075, -0.11, 0.24, 0.08, 0.095);
      addBannerStandard(group, mats, 0.21, 0.075, 0.11, 0.24, 0.08, 0.095);
      break;
    }

    case 'targaryen': {
      // Seamless fused-black Valyrian stone dragonroad with glowing ember veins & winged dragon-head obelisks
      const fusedRoad = shadowMesh(new THREE.BoxGeometry(1.22, 0.074, 0.255), mats.primary);
      fusedRoad.position.y = 0.037;
      group.add(fusedRoad);

      // Crimson obsidian flank bevels
      for (const side of [-1, 1] as const) {
        const bevel = shadowMesh(new THREE.BoxGeometry(1.22, 0.042, 0.028), mats.secondary);
        bevel.position.set(0, 0.056, side * 0.122);
        group.add(bevel);
      }

      // Glowing molten dragonfire spine vein + transverse Valyrian runes
      const spineVein = shadowMesh(
        new THREE.BoxGeometry(1.14, 0.012, 0.026),
        mats.glow,
        false,
        false
      );
      spineVein.position.y = 0.076;
      group.add(spineVein);

      for (let i = 0; i < 5; i++) {
        const x = -0.42 + i * 0.21;
        const runeCross = shadowMesh(
          new THREE.BoxGeometry(0.024, 0.011, 0.15),
          mats.glow,
          false,
          false
        );
        runeCross.position.set(x, 0.076, 0);
        runeCross.rotation.y = 0.35 * (i % 2 === 0 ? 1 : -1);
        group.add(runeCross);
      }

      // 4 sculpted winged dragon-head obelisks
      for (const side of [-1, 1] as const) {
        for (const x of [-0.32, 0.32]) {
          const obelisk = shadowMesh(
            new THREE.ConeGeometry(0.026, 0.19, 4),
            mats.primary
          );
          obelisk.position.set(x, 0.16, side * 0.112);
          obelisk.rotation.y = Math.PI / 4;
          group.add(obelisk);

          // Swept dragon wings on obelisk
          for (const wSide of [-1, 1] as const) {
            const wing = shadowMesh(
              new THREE.ConeGeometry(0.014, 0.085, 3),
              mats.secondary
            );
            wing.position.set(x + wSide * 0.026, 0.18, side * 0.112);
            wing.rotation.z = -wSide * 0.72;
            group.add(wing);
          }

          const emberEye = shadowMesh(
            new THREE.OctahedronGeometry(0.012, 0),
            mats.glow,
            false,
            false
          );
          emberEye.position.set(x, 0.21, side * 0.112);
          group.add(emberEye);
        }
      }
      break;
    }

    case 'baratheon': {
      // Heavy cyclopean stormland masonry causeway with wrought-iron torches & crowned-stag standards
      const masonry = shadowMesh(new THREE.BoxGeometry(1.22, 0.082, 0.27), mats.secondary);
      masonry.position.y = 0.041;
      group.add(masonry);

      // Bold storm-gold curb bands
      for (const side of [-1, 1] as const) {
        const goldCurb = shadowMesh(new THREE.BoxGeometry(1.22, 0.032, 0.034), mats.primary);
        goldCurb.position.set(0, 0.072, side * 0.12);
        group.add(goldCurb);
      }

      // Interlocking cyclopean stone blocks
      for (let i = 0; i < 5; i++) {
        const block = shadowMesh(
          new THREE.BoxGeometry(0.21, 0.02, 0.168),
          mats.stone
        );
        block.position.set(-0.44 + i * 0.22, 0.086, (i % 2 === 0 ? 1 : -1) * 0.008);
        group.add(block);
      }

      // 4 Wrought-iron torches with blazing flames
      const ironMat = mats.specialAccent ?? mats.secondary;
      for (const side of [-1, 1] as const) {
        for (const x of [-0.38, 0.38]) {
          const sconce = shadowMesh(
            new THREE.CylinderGeometry(0.016, 0.01, 0.135, 12),
            ironMat
          );
          sconce.position.set(x, 0.145, side * 0.116);
          group.add(sconce);

          const flame = shadowMesh(
            new THREE.ConeGeometry(0.018, 0.052, 12),
            mats.glow,
            false,
            false
          );
          flame.position.set(x, 0.23, side * 0.116);
          group.add(flame);
        }
      }

      // Central Crowned-Stag Standard with V-antler finial
      const stagStd = addBannerStandard(group, mats, 0, 0.082, -0.114, 0.25, 0.085, 0.105);
      for (const aSide of [-1, 1] as const) {
        const antler = shadowMesh(
          new THREE.ConeGeometry(0.007, 0.065, 4),
          mats.metal
        );
        antler.position.set(aSide * 0.022, 0.285, 0);
        antler.rotation.z = -aSide * 0.58;
        stagStd.add(antler);
      }
      break;
    }

    case 'tyrell': {
      // White-marble garden causeway with golden rose-trellis arches & manicured hedges
      const marbleWalk = shadowMesh(new THREE.BoxGeometry(1.22, 0.066, 0.255), mats.secondary);
      marbleWalk.position.y = 0.033;
      group.add(marbleWalk);

      // Ivory-gold center promenade inlay
      const goldRunner = shadowMesh(new THREE.BoxGeometry(1.18, 0.012, 0.048), mats.metal);
      goldRunner.position.y = 0.068;
      group.add(goldRunner);

      // Manicured emerald boxwood hedges along both flanks
      for (const side of [-1, 1] as const) {
        const hedge = shadowMesh(new THREE.BoxGeometry(1.18, 0.068, 0.046), mats.primary);
        hedge.position.set(0, 0.088, side * 0.108);
        group.add(hedge);
      }

      // 3 Golden rose-trellis arches spanning across the white-marble walk
      for (const x of [-0.38, 0, 0.38]) {
        const arch = shadowMesh(
          new THREE.TorusGeometry(0.112, 0.011, 8, 20, Math.PI),
          mats.metal
        );
        arch.rotation.y = Math.PI / 2;
        arch.position.set(x, 0.115, 0);
        group.add(arch);

        // Golden & emerald rose clusters blooming atop each trellis arch
        const roseTop = shadowMesh(new THREE.DodecahedronGeometry(0.021, 0), mats.metal);
        roseTop.position.set(x, 0.232, 0);
        group.add(roseTop);

        for (const side of [-1, 1] as const) {
          const leafCluster = shadowMesh(
            new THREE.DodecahedronGeometry(0.018, 0),
            mats.primary
          );
          leafCluster.position.set(x, 0.185, side * 0.095);
          group.add(leafCluster);
        }
      }
      break;
    }

    case 'greyjoy': {
      // Sea-cliff stone-and-chain bridge causeway with iron kraken braziers
      for (const x of [-0.46, -0.15, 0.15, 0.46]) {
        const pier = shadowMesh(new THREE.BoxGeometry(0.15, 0.08, 0.24), mats.stone);
        pier.position.set(x, 0.04, 0);
        group.add(pier);
      }

      // Weathered stone & dark-plank causeway deck with Kraken-teal side trim
      const deck = shadowMesh(new THREE.BoxGeometry(1.22, 0.036, 0.22), mats.secondary);
      deck.position.y = 0.084;
      group.add(deck);

      for (const side of [-1, 1] as const) {
        const tealTrim = shadowMesh(new THREE.BoxGeometry(1.22, 0.026, 0.026), mats.primary);
        tealTrim.position.set(0, 0.094, side * 0.115);
        group.add(tealTrim);

        // Iron stanchions & draped catenary bronze chains
        const stanchionXs = [-0.48, -0.16, 0.16, 0.48];
        for (const sx of stanchionXs) {
          const post = shadowMesh(
            new THREE.CylinderGeometry(0.011, 0.014, 0.1, 12),
            mats.metal
          );
          post.position.set(sx, 0.145, side * 0.106);
          group.add(post);
        }

        for (let seg = 0; seg < 3; seg++) {
          const x0 = stanchionXs[seg];
          const x1 = stanchionXs[seg + 1];
          const xm = (x0 + x1) * 0.5;
          const chainCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(x0, 0.185, side * 0.106),
            new THREE.Vector3(xm, 0.138, side * 0.106),
            new THREE.Vector3(x1, 0.185, side * 0.106),
          ]);
          const chain = shadowMesh(
            new THREE.TubeGeometry(chainCurve, 12, 0.0065, 8, false),
            mats.metal
          );
          group.add(chain);
        }
      }

      // Twin iron kraken braziers glowing with cold sea-fire
      const ironMat = mats.specialAccent ?? mats.timber;
      for (const side of [-1, 1] as const) {
        const x = side * 0.22;
        const bowl = shadowMesh(
          new THREE.CylinderGeometry(0.032, 0.016, 0.055, 14),
          ironMat
        );
        bowl.position.set(x, 0.13, -side * 0.108);
        group.add(bowl);

        const seaFire = shadowMesh(
          new THREE.OctahedronGeometry(0.02, 0),
          mats.glow,
          false,
          false
        );
        seaFire.position.set(x, 0.172, -side * 0.108);
        group.add(seaFire);
      }
      break;
    }

    case 'martell': {
      // Dornish Sun-Road & Water-Garden Arcade with sunstone terracotta mosaic, turquoise rill & Sun-Spear standards
      const bed = shadowMesh(new THREE.BoxGeometry(1.22, 0.068, 0.26), mats.primary);
      bed.position.y = 0.034;
      group.add(bed);

      // Warm sandstone promenade + central turquoise Water-Garden rill channel
      const sandWalk = shadowMesh(new THREE.BoxGeometry(1.18, 0.018, 0.18), mats.secondary);
      sandWalk.position.y = 0.074;
      group.add(sandWalk);

      const waterRill = shadowMesh(
        new THREE.BoxGeometry(1.14, 0.014, 0.042),
        mats.specialGlass ?? mats.glow
      );
      waterRill.position.y = 0.084;
      group.add(waterRill);

      // 4 Rhoynish horseshoe-arched golden colonnade portals along flanks
      for (const side of [-1, 1] as const) {
        for (const x of [-0.3, 0.3]) {
          const arch = shadowMesh(
            new THREE.TorusGeometry(0.065, 0.01, 8, 16, Math.PI * 1.15),
            mats.metal
          );
          arch.position.set(x, 0.125, side * 0.11);
          arch.rotation.z = -0.22;
          group.add(arch);

          const miniDome = shadowMesh(
            new THREE.SphereGeometry(0.022, 14, 10),
            mats.metal
          );
          miniDome.position.set(x, 0.205, side * 0.11);
          group.add(miniDome);
        }
      }

      // Central Golden Sun-Pierced-By-Spear Standard
      const sunStd = addBannerStandard(group, mats, 0, 0.078, -0.112, 0.25, 0.085, 0.1);
      const sunRing = shadowMesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16), mats.metal);
      sunRing.position.set(0, 0.28, 0);
      sunStd.add(sunRing);
      break;
    }

    case 'arryn': {
      // Vale Marble Sky-Viaduct: elevated arched white-marble causeway with lapis-sapphire parapet & falcon standards
      // 4 marble viaduct piers framing 3 graceful open mountain arches
      const pierXs = [-0.52, -0.175, 0.175, 0.52];
      for (const px of pierXs) {
        const pier = shadowMesh(new THREE.BoxGeometry(0.11, 0.095, 0.24), mats.secondary);
        pier.position.set(px, 0.048, 0);
        group.add(pier);
      }

      for (let i = 0; i < 3; i++) {
        const ax = (pierXs[i] + pierXs[i + 1]) * 0.5;
        for (const side of [-1, 1] as const) {
          const arch = shadowMesh(
            new THREE.TorusGeometry(0.115, 0.014, 10, 18, Math.PI),
            mats.secondary
          );
          arch.position.set(ax, 0.012, side * 0.105);
          group.add(arch);
        }
      }

      // Pure white-marble upper viaduct roadway + celestial lapis-sapphire balustrades
      const upperDeck = shadowMesh(new THREE.BoxGeometry(1.22, 0.03, 0.245), mats.secondary);
      upperDeck.position.y = 0.106;
      group.add(upperDeck);

      for (const side of [-1, 1] as const) {
        const lapisRail = shadowMesh(new THREE.BoxGeometry(1.22, 0.032, 0.03), mats.primary);
        lapisRail.position.set(0, 0.128, side * 0.112);
        group.add(lapisRail);
      }

      // Silver Moon-and-Falcon standard
      const arrynStd = addBannerStandard(group, mats, 0, 0.115, -0.11, 0.23, 0.082, 0.095);
      const crescent = shadowMesh(
        new THREE.TorusGeometry(0.022, 0.0055, 8, 16, Math.PI * 1.35),
        mats.metal
      );
      crescent.position.set(0, 0.262, 0);
      crescent.rotation.z = 0.45;
      arrynStd.add(crescent);
      break;
    }
  }

  return group;
}

// ============================================================================
// STEP 3B: 6 BESPOKE GREAT HOUSE SETTLEMENTS (1 VP Holdfasts / Manors)
// ============================================================================
export function createHouseSettlement(house: HouseId): THREE.Group {
  const group = new THREE.Group();
  group.name = `Settlement_${house}`;
  const mats = getHouseMaterials(house);

  const plinthH = 0.065;
  addVertexPlinth(group, mats, 0.29, plinthH, false);
  const y0 = plinthH + 0.018;

  switch (house) {
    case 'stark': {
      // Steep-gabled northern stone-and-timber hall with beveled stonework, stone chimney, warm arched windows, round watch-turret & crimson Weirwood tree
      const hallWalls = shadowMesh(createBeveledBlockGeo(0.24, 0.165, 0.185, 0.014), mats.secondary);
      hallWalls.position.set(-0.02, y0 + 0.082, 0.01);
      group.add(hallWalls);

      // Stone hearth chimney rising beside the gable
      const chimney = shadowMesh(
        new THREE.CylinderGeometry(0.022, 0.028, 0.28, 14),
        mats.stone
      );
      chimney.position.set(-0.125, y0 + 0.16, -0.055);
      group.add(chimney);

      // Timber framing bands
      const beam = shadowMesh(createBeveledBlockGeo(0.252, 0.022, 0.194, 0.005), mats.timber);
      beam.position.set(-0.02, y0 + 0.145, 0.01);
      group.add(beam);

      // Steep bone-white snow-frosted gable roof (overhanging eaves)
      const roof = shadowMesh(
        new THREE.CylinderGeometry(0.142, 0.142, 0.285, 3),
        mats.primary
      );
      roof.rotation.z = Math.PI / 2;
      roof.rotation.x = Math.PI / 2;
      roof.scale.set(1.0, 1.0, 0.94);
      roof.position.set(-0.02, y0 + 0.218, 0.01);
      group.add(roof);

      // Warm amber glowing arched hall windows
      for (const side of [-1, 1] as const) {
        for (const wx of [-0.07, 0.03]) {
          const win = shadowMesh(
            new THREE.CapsuleGeometry(0.016, 0.024, 4, 8),
            mats.glow,
            false,
            false
          );
          win.scale.set(1.0, 1.0, 0.4);
          win.position.set(wx, y0 + 0.088, 0.01 + side * 0.092);
          group.add(win);
        }
      }

      // Attached round northern watch-turret
      const turret = shadowMesh(
        new THREE.CylinderGeometry(0.064, 0.072, 0.28, 16),
        mats.stone
      );
      turret.position.set(0.115, y0 + 0.14, -0.065);
      group.add(turret);

      const turretRoof = shadowMesh(
        new THREE.ConeGeometry(0.082, 0.14, 16),
        mats.primary
      );
      turretRoof.position.set(0.115, y0 + 0.345, -0.065);
      group.add(turretRoof);

      const finial = shadowMesh(new THREE.OctahedronGeometry(0.016, 0), mats.metal);
      finial.position.set(0.115, y0 + 0.422, -0.065);
      group.add(finial);

      // Miniature bone-white Weirwood tree with vivid crimson foliage
      const trunk = shadowMesh(
        new THREE.CylinderGeometry(0.014, 0.024, 0.11, 12),
        mats.primary
      );
      trunk.position.set(0.125, y0 + 0.055, 0.105);
      group.add(trunk);

      const weirwoodMat = mats.specialAccent ?? mats.banner;
      const crownOffsets = [
        [0, 0.13, 0, 0.055],
        [-0.03, 0.115, 0.025, 0.04],
        [0.028, 0.118, -0.02, 0.042],
      ];
      for (const [ox, oy, oz, r] of crownOffsets) {
        const canopy = shadowMesh(new THREE.DodecahedronGeometry(r, 0), weirwoodMat);
        canopy.scale.set(1.15, 0.82, 1.15);
        canopy.position.set(0.125 + ox, y0 + oy, 0.105 + oz);
        group.add(canopy);
      }
      break;
    }

    case 'lannister': {
      // Rich Lannisport colonnaded villa with beveled masonry, crimson hipped roof, gold cornice & lantern cupola
      const villaBody = shadowMesh(createBeveledBlockGeo(0.27, 0.168, 0.22, 0.014), mats.secondary);
      villaBody.position.set(0, y0 + 0.084, -0.015);
      group.add(villaBody);

      // Burnished gold cornice band under the eaves
      const cornice = shadowMesh(createBeveledBlockGeo(0.296, 0.024, 0.246, 0.006), mats.metal);
      cornice.position.set(0, y0 + 0.172, -0.015);
      group.add(cornice);

      // Gilded classical colonnade portico along front veranda
      const porchFloor = shadowMesh(createBeveledBlockGeo(0.25, 0.024, 0.078, 0.005), mats.stone);
      porchFloor.position.set(0, y0 + 0.012, 0.125);
      group.add(porchFloor);

      for (const cx of [-0.095, -0.032, 0.032, 0.095]) {
        const col = shadowMesh(
          new THREE.CylinderGeometry(0.012, 0.014, 0.14, 14),
          mats.metal
        );
        col.position.set(cx, y0 + 0.088, 0.145);
        group.add(col);
      }

      const porticoRoof = shadowMesh(createBeveledBlockGeo(0.264, 0.024, 0.084, 0.006), mats.primary);
      porticoRoof.position.set(0, y0 + 0.164, 0.13);
      group.add(porticoRoof);

      // Crimson hipped roof (bake 45 deg rotation before non-uniform XZ scale to avoid rhombus shear!)
      const hipRoofGeo = new THREE.ConeGeometry(0.215, 0.14, 4);
      hipRoofGeo.rotateY(Math.PI / 4);
      const hipRoof = shadowMesh(hipRoofGeo, mats.primary);
      hipRoof.scale.set(1.06, 1.0, 0.88);
      hipRoof.position.set(0, y0 + 0.252, -0.015);
      group.add(hipRoof);

      // Glowing arched villa windows
      for (const side of [-1, 1] as const) {
        const win = shadowMesh(
          new THREE.BoxGeometry(0.01, 0.062, 0.042),
          mats.glow,
          false,
          false
        );
        win.position.set(side * 0.138, y0 + 0.09, -0.015);
        group.add(win);
      }

      // Smooth golden lantern cupola crowning the crimson roof
      const cupolaGlow = shadowMesh(
        new THREE.CylinderGeometry(0.036, 0.038, 0.065, 16),
        mats.glow
      );
      cupolaGlow.position.set(0, y0 + 0.325, -0.015);
      group.add(cupolaGlow);

      const cupolaDome = shadowMesh(new THREE.ConeGeometry(0.052, 0.075, 16), mats.metal);
      cupolaDome.position.set(0, y0 + 0.39, -0.015);
      group.add(cupolaDome);
      break;
    }

    case 'targaryen': {
      // Gothic black-basalt Dragonstone spire-tower with flying dragon-wing buttresses & glowing brazier
      const baseOct = shadowMesh(
        new THREE.CylinderGeometry(0.115, 0.145, 0.15, 16),
        mats.primary
      );
      baseOct.position.set(-0.015, y0 + 0.075, -0.01);
      group.add(baseOct);

      const spireBody = shadowMesh(
        new THREE.CylinderGeometry(0.058, 0.112, 0.27, 16),
        mats.primary
      );
      spireBody.position.set(-0.015, y0 + 0.275, -0.01);
      group.add(spireBody);

      const spirePeak = shadowMesh(new THREE.ConeGeometry(0.066, 0.17, 16), mats.secondary);
      spirePeak.position.set(-0.015, y0 + 0.485, -0.01);
      group.add(spirePeak);

      // 3 Swept flying dragon-wing buttresses at 120-degree intervals
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2 + 0.4;
        const buttressGroup = new THREE.Group();
        buttressGroup.position.set(-0.015, y0, -0.01);
        buttressGroup.rotation.y = angle;
        group.add(buttressGroup);

        const outerWing = shadowMesh(
          new THREE.BoxGeometry(0.024, 0.29, 0.11),
          mats.primary
        );
        outerWing.position.set(0, 0.16, 0.13);
        outerWing.rotation.x = -0.34;
        buttressGroup.add(outerWing);

        const crimsonSpine = shadowMesh(
          new THREE.ConeGeometry(0.018, 0.18, 4),
          mats.secondary
        );
        crimsonSpine.position.set(0, 0.27, 0.145);
        crimsonSpine.rotation.x = 0.28;
        buttressGroup.add(crimsonSpine);
      }

      // Glowing dragonfire slit windows
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const slit = shadowMesh(
          new THREE.BoxGeometry(0.014, 0.085, 0.014),
          mats.glow,
          false,
          false
        );
        slit.position.set(
          -0.015 + Math.cos(a) * 0.088,
          y0 + 0.26,
          -0.01 + Math.sin(a) * 0.088
        );
        group.add(slit);
      }

      // Forecourt blazing dragonfire brazier
      const brazierPedestal = shadowMesh(
        new THREE.CylinderGeometry(0.042, 0.026, 0.075, 14),
        mats.stone
      );
      brazierPedestal.position.set(0.125, y0 + 0.038, 0.115);
      group.add(brazierPedestal);

      const emberFlame = shadowMesh(
        new THREE.OctahedronGeometry(0.032, 0),
        mats.glow,
        false,
        false
      );
      emberFlame.scale.set(1.0, 1.45, 1.0);
      emberFlame.position.set(0.125, y0 + 0.098, 0.115);
      group.add(emberFlame);
      break;
    }

    case 'baratheon': {
      // Squat fortified stone drum-holdfast with timber hoardings & storm-gold conical roof
      const batteredDrum = shadowMesh(
        new THREE.CylinderGeometry(0.135, 0.172, 0.22, 18),
        mats.secondary
      );
      batteredDrum.position.set(0, y0 + 0.11, 0);
      group.add(batteredDrum);

      // Storm-gold masonry band
      const goldBand = shadowMesh(
        new THREE.CylinderGeometry(0.155, 0.162, 0.028, 18),
        mats.primary
      );
      goldBand.position.set(0, y0 + 0.095, 0);
      group.add(goldBand);

      // Cantilevered dark-timber hoardings ringing upper wall + support corbels
      const hoarding = shadowMesh(
        new THREE.CylinderGeometry(0.166, 0.162, 0.058, 16),
        mats.timber
      );
      hoarding.position.set(0, y0 + 0.23, 0);
      group.add(hoarding);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const corbel = shadowMesh(
          new THREE.BoxGeometry(0.018, 0.042, 0.038),
          mats.timber
        );
        corbel.position.set(Math.cos(a) * 0.148, y0 + 0.19, Math.sin(a) * 0.148);
        corbel.rotation.y = -a;
        group.add(corbel);
      }

      // Warm lit arrow-slit windows
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const slit = shadowMesh(
          new THREE.BoxGeometry(0.018, 0.055, 0.018),
          mats.glow,
          false,
          false
        );
        slit.position.set(Math.cos(a) * 0.152, y0 + 0.145, Math.sin(a) * 0.152);
        group.add(slit);
      }

      // Bold Storm-Gold conical roof + golden stag-antler finial
      const coneRoof = shadowMesh(
        new THREE.ConeGeometry(0.182, 0.175, 18),
        mats.primary
      );
      coneRoof.position.set(0, y0 + 0.345, 0);
      group.add(coneRoof);

      for (const side of [-1, 1] as const) {
        const antler = shadowMesh(new THREE.ConeGeometry(0.01, 0.085, 4), mats.metal);
        antler.position.set(side * 0.025, y0 + 0.455, 0);
        antler.rotation.z = -side * 0.55;
        group.add(antler);
      }
      break;
    }

    case 'tyrell': {
      // Elegant Highgarden white-marble pavilion manor with emerald tiled dome & golden rose finial
      const marbleManor = shadowMesh(
        new THREE.CylinderGeometry(0.148, 0.158, 0.185, 16),
        mats.secondary
      );
      marbleManor.position.set(0, y0 + 0.092, 0);
      group.add(marbleManor);

      // Gold pilaster columns at the 8 bays + arched golden windows
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const pilaster = shadowMesh(
          new THREE.CylinderGeometry(0.011, 0.012, 0.188, 14),
          mats.metal
        );
        pilaster.position.set(Math.cos(a) * 0.152, y0 + 0.094, Math.sin(a) * 0.152);
        group.add(pilaster);

        if (i % 2 === 0) {
          const winAngle = (i / 8) * Math.PI * 2;
          const win = shadowMesh(
            new THREE.BoxGeometry(0.036, 0.072, 0.012),
            mats.glow,
            false,
            false
          );
          win.position.set(
            Math.cos(winAngle) * 0.146,
            y0 + 0.095,
            Math.sin(winAngle) * 0.146
          );
          win.rotation.y = -winAngle + Math.PI / 2;
          group.add(win);
        }
      }

      // Ivory-gold cornice collar
      const collar = shadowMesh(
        new THREE.CylinderGeometry(0.164, 0.16, 0.024, 16),
        mats.metal
      );
      collar.position.set(0, y0 + 0.194, 0);
      group.add(collar);

      // Ribbed Emerald-Tiled Dome
      const dome = shadowMesh(
        new THREE.SphereGeometry(0.142, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
        mats.primary
      );
      dome.position.set(0, y0 + 0.198, 0);
      group.add(dome);

      // Sculpted Golden Rose Finial
      const roseStem = shadowMesh(
        new THREE.CylinderGeometry(0.01, 0.016, 0.055, 14),
        mats.metal
      );
      roseStem.position.set(0, y0 + 0.355, 0);
      group.add(roseStem);

      const goldenRose = shadowMesh(
        new THREE.DodecahedronGeometry(0.032, 0),
        mats.metal
      );
      goldenRose.scale.set(1.15, 0.85, 1.15);
      goldenRose.position.set(0, y0 + 0.392, 0);
      group.add(goldenRose);

      // 3 manicured emerald cypress shrubs at base
      const cypressMat = mats.specialAccent ?? mats.primary;
      for (const a of [0.6, 2.7, 4.7]) {
        const cypress = shadowMesh(
          new THREE.ConeGeometry(0.028, 0.125, 14),
          cypressMat
        );
        cypress.position.set(Math.cos(a) * 0.205, y0 + 0.062, Math.sin(a) * 0.205);
        group.add(cypress);
      }
      break;
    }

    case 'greyjoy': {
      // Inverted-longship-roofed Ironborn stone hall with beveled flared hull-walls & bronze shield-wall trim
      const stoneHall = shadowMesh(createBeveledBlockGeo(0.28, 0.148, 0.184, 0.016), mats.secondary);
      stoneHall.position.set(0, y0 + 0.074, 0);
      group.add(stoneHall);

      // Kraken-teal painted hull gunwale stripe under eaves
      const tealBand = shadowMesh(createBeveledBlockGeo(0.294, 0.026, 0.194, 0.006), mats.primary);
      tealBand.position.set(0, y0 + 0.142, 0);
      group.add(tealBand);

      // Inverted clinker longship hull roof (curved arched hull + raised spine keel)
      const hullRoof = shadowMesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.32, 16, 1, false, 0, Math.PI),
        mats.timber
      );
      hullRoof.rotation.z = Math.PI / 2;
      hullRoof.rotation.y = Math.PI / 2;
      hullRoof.scale.set(1.0, 1.25, 1.0);
      hullRoof.position.set(0, y0 + 0.148, 0);
      group.add(hullRoof);

      // Upturned longship keel spine & carved dragon/kraken prows at both gable peaks!
      const keel = shadowMesh(new THREE.BoxGeometry(0.33, 0.022, 0.018), mats.metal);
      keel.position.set(0, y0 + 0.282, 0);
      group.add(keel);

      for (const side of [-1, 1] as const) {
        const prow = shadowMesh(new THREE.ConeGeometry(0.02, 0.12, 4), mats.metal);
        prow.position.set(side * 0.175, y0 + 0.32, 0);
        prow.rotation.z = -side * 0.42;
        group.add(prow);
      }

      // Bronze Shield-Wall Trim: 4 round bronze shields mounted along each flank eave!
      for (const side of [-1, 1] as const) {
        for (const sx of [-0.095, -0.032, 0.032, 0.095]) {
          const shield = shadowMesh(
            new THREE.CylinderGeometry(0.024, 0.024, 0.01, 16),
            mats.metal
          );
          shield.rotation.x = Math.PI / 2;
          shield.position.set(sx, y0 + 0.14, side * 0.098);
          group.add(shield);
        }
      }

      // Glowing sea-lantern doorway
      const doorGlow = shadowMesh(
        new THREE.BoxGeometry(0.012, 0.068, 0.042),
        mats.glow,
        false,
        false
      );
      doorGlow.position.set(0.142, y0 + 0.055, 0);
      group.add(doorGlow);
      break;
    }

    case 'martell': {
      // Water Gardens Dornish Pavilion with sunstone terracotta arcade, gleaming golden onion dome, turquoise pool & spear spire
      const pavilion = shadowMesh(
        new THREE.CylinderGeometry(0.145, 0.155, 0.17, 16),
        mats.secondary
      );
      pavilion.position.set(-0.02, y0 + 0.085, -0.02);
      group.add(pavilion);

      const sunstoneBelt = shadowMesh(
        new THREE.CylinderGeometry(0.158, 0.158, 0.03, 16),
        mats.primary
      );
      sunstoneBelt.position.set(-0.02, y0 + 0.165, -0.02);
      group.add(sunstoneBelt);

      // Gleaming Rhoynish Golden Onion Dome + Slender Sun-Spear Finial
      const onionLower = shadowMesh(
        new THREE.SphereGeometry(0.132, 16, 12),
        mats.metal
      );
      onionLower.scale.set(1.0, 0.78, 1.0);
      onionLower.position.set(-0.02, y0 + 0.24, -0.02);
      group.add(onionLower);

      const spearTip = shadowMesh(new THREE.ConeGeometry(0.035, 0.16, 16), mats.metal);
      spearTip.position.set(-0.02, y0 + 0.39, -0.02);
      group.add(spearTip);

      // 4 Dornish horseshoe golden arches & glowing amber windows framing the pavilion
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.35;
        const arch = shadowMesh(
          new THREE.TorusGeometry(0.036, 0.008, 8, 16, Math.PI),
          mats.metal
        );
        arch.position.set(
          -0.02 + Math.cos(a) * 0.148,
          y0 + 0.085,
          -0.02 + Math.sin(a) * 0.148
        );
        arch.rotation.y = -a + Math.PI / 2;
        group.add(arch);

        const win = shadowMesh(
          new THREE.BoxGeometry(0.032, 0.06, 0.012),
          mats.glow,
          false,
          false
        );
        win.position.set(
          -0.02 + Math.cos(a) * 0.144,
          y0 + 0.075,
          -0.02 + Math.sin(a) * 0.144
        );
        win.rotation.y = -a + Math.PI / 2;
        group.add(win);
      }

      // Miniature Smooth Turquoise Water-Garden Fountain Basin
      const poolRim = shadowMesh(
        new THREE.CylinderGeometry(0.078, 0.086, 0.032, 16),
        mats.primary
      );
      poolRim.position.set(0.095, y0 + 0.016, 0.125);
      group.add(poolRim);

      const poolWater = shadowMesh(
        new THREE.CylinderGeometry(0.064, 0.064, 0.018, 16),
        mats.specialGlass ?? mats.glow
      );
      poolWater.position.set(0.095, y0 + 0.029, 0.125);
      group.add(poolWater);
      break;
    }

    case 'arryn': {
      // Bloody Gate / Moon-Gate Twin Marble Watchtowers joined by an arched lapis-sapphire sky-bridge
      for (const side of [-1, 1] as const) {
        const tx = side * 0.105;
        const tower = shadowMesh(
          new THREE.CylinderGeometry(0.056, 0.068, 0.29, 16),
          mats.secondary
        );
        tower.position.set(tx, y0 + 0.145, 0);
        group.add(tower);

        const silverCollar = shadowMesh(
          new THREE.CylinderGeometry(0.064, 0.064, 0.022, 16),
          mats.metal
        );
        silverCollar.position.set(tx, y0 + 0.285, 0);
        group.add(silverCollar);

        const lapisSpire = shadowMesh(
          new THREE.ConeGeometry(0.068, 0.165, 16),
          mats.primary
        );
        lapisSpire.position.set(tx, y0 + 0.375, 0);
        group.add(lapisSpire);
      }

      // Elevated arched white-marble sky-bridge spanning between the twin towers
      const bridgeArch = shadowMesh(
        new THREE.TorusGeometry(0.095, 0.022, 10, 18, Math.PI),
        mats.secondary
      );
      bridgeArch.position.set(0, y0 + 0.12, 0);
      group.add(bridgeArch);

      const bridgeGallery = shadowMesh(
        new THREE.BoxGeometry(0.18, 0.048, 0.065),
        mats.primary
      );
      bridgeGallery.position.set(0, y0 + 0.225, 0);
      group.add(bridgeGallery);

      // Glowing Moon-Gate archway window
      const moonWin = shadowMesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.07, 16),
        mats.glow,
        false,
        false
      );
      moonWin.rotation.x = Math.PI / 2;
      moonWin.position.set(0, y0 + 0.225, 0);
      group.add(moonWin);
      break;
    }
  }

  return group;
}

// ============================================================================
// STEP 3C: 6 BESPOKE GREAT HOUSE CITIES (2 VP Monumental Fortresses & Citadels)
// ============================================================================
export function createHouseCity(house: HouseId): THREE.Group {
  const group = new THREE.Group();
  group.name = `City_${house}`;
  const mats = getHouseMaterials(house);

  const plinthH = 0.092;
  addVertexPlinth(group, mats, 0.42, plinthH, true);
  const y0 = plinthH + 0.02;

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

      // 4 Corner Lion-Crested Towers with crimson roofs & golden spires
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const tx = sx * 0.175;
          const tz = sz * 0.175;
          const tower = shadowMesh(
            new THREE.CylinderGeometry(0.058, 0.066, 0.34, 16),
            mats.primary
          );
          tower.position.set(tx, y0 + 0.27, tz);
          group.add(tower);

          const goldCollar = shadowMesh(
            new THREE.CylinderGeometry(0.066, 0.066, 0.024, 16),
            mats.metal
          );
          goldCollar.position.set(tx, y0 + 0.435, tz);
          group.add(goldCollar);

          const spire = shadowMesh(new THREE.ConeGeometry(0.068, 0.16, 16), mats.metal);
          spire.position.set(tx, y0 + 0.525, tz);
          group.add(spire);
        }
      }

      // Soaring Tiered Grand Central Keep
      const centralKeep = shadowMesh(
        new THREE.CylinderGeometry(0.118, 0.138, 0.44, 16),
        mats.primary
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
      // DRAGONSTONE CITADEL: Tri-towered black obsidian fortress with dragon-wing battlements, ribbed Dragonpit dome & crimson banners
      // Jagged dragon-wing outer battlements ring
      const wingCount = 10;
      for (let i = 0; i < wingCount; i++) {
        const a = (i / wingCount) * Math.PI * 2;
        const fang = shadowMesh(new THREE.ConeGeometry(0.042, 0.19, 4), mats.primary);
        fang.position.set(Math.cos(a) * 0.33, y0 + 0.095, Math.sin(a) * 0.33);
        fang.rotation.z = -Math.cos(a) * 0.22;
        fang.rotation.x = Math.sin(a) * 0.22;
        fang.rotation.y = a;
        group.add(fang);
      }

      // Central Colossal Stone Drum / Windwyrm Obsidian Spire
      const centralSpire = shadowMesh(
        new THREE.CylinderGeometry(0.075, 0.15, 0.56, 16),
        mats.primary
      );
      centralSpire.position.set(-0.03, y0 + 0.28, -0.05);
      group.add(centralSpire);

      const centralCrown = shadowMesh(
        new THREE.ConeGeometry(0.092, 0.25, 16),
        mats.secondary
      );
      centralCrown.position.set(-0.03, y0 + 0.68, -0.05);
      group.add(centralCrown);

      // Swept dragon-wing fins along central spire
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const fin = shadowMesh(new THREE.BoxGeometry(0.022, 0.38, 0.11), mats.primary);
        fin.position.set(
          -0.03 + Math.cos(a) * 0.12,
          y0 + 0.28,
          -0.05 + Math.sin(a) * 0.12
        );
        fin.rotation.y = -a + Math.PI / 2;
        group.add(fin);
      }

      // Two Flanking Wing-Towers (Sea Dragon & Vhagar Towers)
      const wingTowers = [
        { x: -0.2, z: 0.08, h: 0.42, tiltZ: 0.1 },
        { x: 0.18, z: -0.08, h: 0.45, tiltZ: -0.1 },
      ];
      for (const wt of wingTowers) {
        const tower = shadowMesh(
          new THREE.CylinderGeometry(0.052, 0.095, wt.h, 16),
          mats.primary
        );
        tower.position.set(wt.x, y0 + wt.h * 0.5, wt.z);
        tower.rotation.z = wt.tiltZ;
        group.add(tower);

        const hornCap = shadowMesh(new THREE.ConeGeometry(0.062, 0.17, 16), mats.secondary);
        hornCap.position.set(wt.x - wt.tiltZ * 0.22, y0 + wt.h + 0.075, wt.z);
        hornCap.rotation.z = wt.tiltZ;
        group.add(hornCap);
      }

      // Ribbed Black-and-Crimson Dragonpit Dome at forecourt with glowing magma oculus
      const pitBase = shadowMesh(
        new THREE.CylinderGeometry(0.125, 0.135, 0.08, 16),
        mats.stone
      );
      pitBase.position.set(0.07, y0 + 0.04, 0.145);
      group.add(pitBase);

      const dragonpitDome = shadowMesh(
        new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        mats.primary
      );
      dragonpitDome.position.set(0.07, y0 + 0.08, 0.145);
      group.add(dragonpitDome);

      for (let r = 0; r < 3; r++) {
        const rib = shadowMesh(
          new THREE.TorusGeometry(0.124, 0.008, 8, 18, Math.PI),
          mats.secondary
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

      // Crimson Targaryen banners
      addBannerStandard(group, mats, -0.03, y0 + 0.78, -0.05, 0.14, 0.085, 0.1);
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

  return group;
}
