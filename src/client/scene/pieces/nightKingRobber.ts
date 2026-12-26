import * as THREE from 'three';
import { applyPainterlyPieceShader } from './housePieces';

export interface NightKingHandle {
  group: THREE.Group;
  /**
   * Move the Night King statue to a new world position.
   * When `immediate` is false (default), glides along a smooth parabolic winter arc.
   */
  moveTo(target: THREE.Vector3, immediate?: boolean): void;
  /**
   * Per-frame animation tick for frost rune halo, floating ice motes, spear glow, and parabolic glide.
   */
  update(elapsedSec: number, dtSec?: number): void;
  /**
   * Adjust emissive & specular balance between warm museum daylight and dramatic obsidian evening.
   */
  setTheme(theme: 'citadel-day' | 'obsidian-night'): void;
  /**
   * True while gliding between hexes.
   */
  isMoving(): boolean;
  /**
   * Release all GPU geometries, materials, and procedural textures.
   */
  dispose(): void;
}

interface IceMote {
  mesh: THREE.Mesh;
  angleOffset: number;
  radius: number;
  speed: number;
  riseSpeed: number;
  phase: number;
  baseScale: number;
}

/**
 * Procedural 512x512 natural nephrite jade fibrous micro-veining & carved frost bump map.
 * Gives macro close-ups authentic hand-carved glacier jade (冰種寒玉) surface texture.
 */
function createJadeFrostBumpTexture(): THREE.CanvasTexture {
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
        // Silky cloudy mineral nephrite jade veins (zero high-frequency noisy striations!)
        const vein =
          0.42 * Math.sin(u * 2 + Math.sin(v * 2) * 1.2) +
          0.34 * Math.cos(v * 3 - Math.sin(u * 2) * 1.1) +
          0.24 * Math.sin(u * 4 + v * 3);
        const val = Math.max(0, Math.min(255, Math.round(128 + vein * 60)));
        const idx = (y * size + x) * 4;
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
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

function createContactAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.49);
    grad.addColorStop(0.0, 'rgba(3, 10, 20, 0.72)');
    grad.addColorStop(0.58, 'rgba(3, 10, 20, 0.44)');
    grad.addColorStop(0.84, 'rgba(3, 10, 20, 0.12)');
    grad.addColorStop(1.0, 'rgba(3, 10, 20, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSpiralRuneTexture(): THREE.CanvasTexture {
  const size = 512;
  const outSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.scale(outSize / size, outSize / size);
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Soft radial winter mist base
    const radial = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.48);
    radial.addColorStop(0, 'rgba(125, 211, 252, 0.42)');
    radial.addColorStop(0.45, 'rgba(56, 189, 248, 0.20)');
    radial.addColorStop(0.78, 'rgba(14, 165, 233, 0.10)');
    radial.addColorStop(1, 'rgba(14, 165, 233, 0.0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Outer & inner runic frost circles
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.41, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.355, 0, Math.PI * 2);
    ctx.stroke();

    // Runic frost notches around perimeter
    const notchCount = 28;
    for (let i = 0; i < notchCount; i++) {
      const a = (i / notchCount) * Math.PI * 2;
      const r0 = size * (i % 4 === 0 ? 0.345 : 0.365);
      const r1 = size * (i % 4 === 0 ? 0.43 : 0.405);
      ctx.strokeStyle =
        i % 4 === 0 ? 'rgba(224, 242, 254, 0.88)' : 'rgba(125, 211, 252, 0.5)';
      ctx.lineWidth = i % 4 === 0 ? 3 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Canonical 7-arm White Walker / Children of the Forest spiral rune
    const arms = 7;
    for (let arm = 0; arm < arms; arm++) {
      const baseAngle = (arm / arms) * Math.PI * 2;

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let step = 0; step <= 44; step++) {
        const t = step / 44;
        const r = 24 + t * (size * 0.31);
        const theta = baseAngle + t * 1.65;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let step = 0; step <= 44; step++) {
        const t = step / 44;
        const r = 24 + t * (size * 0.31);
        const theta = baseAngle + t * 1.65;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.95)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper: builds an organically tapered curved horn or claw along a 3D Bezier curve.
 */
function createTaperedCurvedHornGeo(
  points: THREE.Vector3[],
  baseRadius: number,
  tipRadius: number,
  tubularSegs = 14,
  radialSegs = 5
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    // Smooth tapered diamond-facet profile down to razor point
    const r = baseRadius * Math.pow(1 - t, 0.85) + tipRadius * t;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      vertex.fromBufferAttribute(pos, idx);
      vertex.sub(center).multiplyScalar(r).add(center);
      pos.setXYZ(idx, vertex.x, vertex.y, vertex.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function createNightKingStatue(): NightKingHandle {
  const group = new THREE.Group();
  group.name = 'NightKingRobberStatue';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Procedural Carved Jade Micro-Frost Bump & Ground Contact AO ---
  const jadeBumpTex = createJadeFrostBumpTexture();
  textures.push(jadeBumpTex);

  const contactAoTex = createContactAoTexture();
  textures.push(contactAoTex);

  const spiralTex = createSpiralRuneTexture();
  textures.push(spiralTex);

  // --- Museum-grade PBR Materials (Carved Imperial Glacier Jade 冰種寒玉 & Black Obsidian) ---
  const pedestalBasaltMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e131b,
      metalness: 0.26,
      roughness: 0.24,
      bumpMap: jadeBumpTex,
      bumpScale: 0.0025,
      clearcoat: 0.86,
      clearcoatRoughness: 0.16,
    })
  );

  const frostRimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8e2ec,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.18,
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    })
  );

  // Deep smoked celadon-glacier jade for sculpted royal armor plates & pauldrons (zero-transmission single-pass optical jade!)
  const obsidianArmorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6ec3e3,
      emissive: 0x075985,
      emissiveIntensity: 0.24,
      metalness: 0.06,
      roughness: 0.14,
      bumpMap: jadeBumpTex,
      bumpScale: 0.0035,
      transparent: true,
      opacity: 0.88,
      depthWrite: true,
      transmission: 0,
      ior: 1.62,
      sheen: 0.9,
      sheenColor: new THREE.Color(0xa5f3fc),
      sheenRoughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  // Sterling cold-forged silver cross-straps, buckle & filigree inlays
  const weatheredSilverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd1dce8,
      metalness: 0.92,
      roughness: 0.22,
      bumpMap: jadeBumpTex,
      bumpScale: 0.004,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    })
  );

  // Translucent deep nephrite jade flowing royal battle-skirt & sweeping cloak (zero extra render pass!)
  const darkTunicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4aa8d1,
      emissive: 0x083344,
      emissiveIntensity: 0.22,
      metalness: 0.05,
      roughness: 0.18,
      bumpMap: jadeBumpTex,
      bumpScale: 0.004,
      transparent: true,
      opacity: 0.88,
      depthWrite: true,
      transmission: 0,
      ior: 1.62,
      sheen: 0.88,
      sheenColor: new THREE.Color(0x7dd3fc),
      sheenRoughness: 0.28,
      clearcoat: 0.96,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
    })
  );

  // Signature Translucent Ice-Celadon / Glacier Nephrite Jade (冰種寒玉) for sculpted face, neck & gauntlets
  const glacialSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcbeeff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.26,
      metalness: 0.04,
      roughness: 0.12,
      bumpMap: jadeBumpTex,
      bumpScale: 0.0025,
      transparent: true,
      opacity: 0.84,
      depthWrite: true,
      transmission: 0,
      ior: 1.62,
      sheen: 0.92,
      sheenColor: new THREE.Color(0xa5f3fc),
      sheenRoughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  // Higher-clarity Glassy Ice-Jade (玻璃種寒玉) for swept Crown Horns, Ice Spear & Pedestal Shards
  const trueIceCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2f6ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.34,
      metalness: 0.06,
      roughness: 0.08,
      bumpMap: jadeBumpTex,
      bumpScale: 0.005,
      transparent: true,
      opacity: 0.8,
      depthWrite: true,
      transmission: 0,
      ior: 1.64,
      sheen: 0.95,
      sheenColor: new THREE.Color(0xe0f2fe),
      sheenRoughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    })
  );

  // Cohesive Tiny Glade gouache miniature shading — reuses exact 3 cached piece shader keys (0 extra compiles, 0 transmission!)
  applyPainterlyPieceShader(pedestalBasaltMat, 'stone');
  applyPainterlyPieceShader(frostRimMat, 'metal');
  applyPainterlyPieceShader(weatheredSilverMat, 'metal');
  applyPainterlyPieceShader(obsidianArmorMat, 'enamel');
  applyPainterlyPieceShader(darkTunicMat, 'enamel');
  applyPainterlyPieceShader(glacialSkinMat, 'enamel');
  applyPainterlyPieceShader(trueIceCrystalMat, 'enamel');

  // Soft internal glacial-jade subsurface core glow (gives authentic translucent depth with 0 transmission pass!)
  const innerFrostCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const glowingEyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x00e5ff,
      emissiveIntensity: 2.8,
      roughness: 0.1,
      metalness: 0.0,
    })
  );

  const moteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xbaf0ff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const runeHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: spiralTex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const contactAoMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactAoTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );

  const shockwaveMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const enableShadow = (mesh: THREE.Mesh, cast = true, receive = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  };

  // =========================================================================
  // 1. CARVED OBSIDIAN & STERLING-SILVER TIERED SPIRAL PEDESTAL + CONTACT AO
  // =========================================================================
  const pedestalGroup = new THREE.Group();
  group.add(pedestalGroup);

  // Soft ground contact ambient-occlusion shadow disc
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.08, 1.08)),
    contactAoMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.005;
  contactShadow.renderOrder = 1;
  pedestalGroup.add(contactShadow);

  // Sculpted LatheGeometry stepped museum obsidian plinth (seamless curved molding profile!)
  const plinthProfile = [
    new THREE.Vector2(0.45, -0.055),
    new THREE.Vector2(0.465, 0.0),
    new THREE.Vector2(0.455, 0.035),
    new THREE.Vector2(0.42, 0.072),
    new THREE.Vector2(0.405, 0.092),
    new THREE.Vector2(0.382, 0.098),
    new THREE.Vector2(0.365, 0.132),
    new THREE.Vector2(0.34, 0.162),
    new THREE.Vector2(0.315, 0.168),
    new THREE.Vector2(0.0, 0.168),
  ];
  const sculptedPlinth = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.LatheGeometry(plinthProfile, 36)), pedestalBasaltMat)
  );
  pedestalGroup.add(sculptedPlinth);

  // Sterling-silver inlay channel & upper bezel ring
  const lowerFrostRing = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.405, 0.015, 10, 40)), frostRimMat),
    false,
    true
  );
  lowerFrostRing.rotation.x = Math.PI / 2;
  lowerFrostRing.position.y = 0.092;
  pedestalGroup.add(lowerFrostRing);

  const upperFrostRim = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.335, 0.011, 10, 40)), frostRimMat),
    false,
    true
  );
  upperFrostRim.rotation.x = Math.PI / 2;
  upperFrostRim.position.y = 0.165;
  pedestalGroup.add(upperFrostRim);

  // Continuous sculpted 3D White Walker 7-arm spiral sterling-silver inlay curves (zero boxy segments!)
  for (let arm = 0; arm < 7; arm++) {
    const baseAngle = (arm / 7) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let seg = 0; seg <= 6; seg++) {
      const t = seg / 6;
      const r = 0.068 + t * 0.22;
      const theta = baseAngle + t * 1.42;
      pts.push(new THREE.Vector3(Math.cos(theta) * r, 0.171, Math.sin(theta) * r));
    }
    const spiralCurve = new THREE.CatmullRomCurve3(pts);
    const spiralRib = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.TubeGeometry(spiralCurve, 14, 0.0075, 5, false)), frostRimMat),
      false,
      true
    );
    pedestalGroup.add(spiralRib);
  }

  // Sculpted crystalline ice shards curving upward around rear hem of pedestal
  const crystalConfigs = [
    { angle: Math.PI * 0.72, r: 0.28, h: 0.28, rad: 0.038, lean: 0.08 },
    { angle: Math.PI * 0.92, r: 0.295, h: 0.39, rad: 0.048, lean: 0.07 },
    { angle: Math.PI * 1.08, r: 0.295, h: 0.43, rad: 0.05, lean: 0.06 },
    { angle: Math.PI * 1.28, r: 0.28, h: 0.27, rad: 0.036, lean: 0.08 },
  ];
  for (const cfg of crystalConfigs) {
    const ca = Math.cos(cfg.angle);
    const sa = Math.sin(cfg.angle);
    const shardGeo = trackGeo(
      createTaperedCurvedHornGeo(
        [
          new THREE.Vector3(ca * cfg.r, 0.155, sa * cfg.r),
          new THREE.Vector3(ca * (cfg.r + cfg.lean * 0.5), 0.155 + cfg.h * 0.52, sa * (cfg.r + cfg.lean * 0.5)),
          new THREE.Vector3(ca * (cfg.r + cfg.lean), 0.155 + cfg.h, sa * (cfg.r + cfg.lean)),
        ],
        cfg.rad,
        0.002,
        10,
        4
      )
    );
    pedestalGroup.add(enableShadow(new THREE.Mesh(shardGeo, trueIceCrystalMat)));
  }

  // Animated rotating winter rune halo plane around base
  const runeHaloMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.14, 1.14)),
    runeHaloMat
  );
  runeHaloMesh.rotation.x = -Math.PI / 2;
  runeHaloMesh.position.y = 0.018;
  runeHaloMesh.renderOrder = 2;
  group.add(runeHaloMesh);

  const shockwaveMesh = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.32, 0.48, 36)),
    shockwaveMat
  );
  shockwaveMesh.rotation.x = -Math.PI / 2;
  shockwaveMesh.position.y = 0.028;
  shockwaveMesh.renderOrder = 3;
  group.add(shockwaveMesh);

  // Subtle subsurface cold-jade uplight anchored above the obsidian plinth
  const jadeSubsurfaceLight = new THREE.PointLight(0x7dd3fc, 0.65, 2.4, 1.6);
  jadeSubsurfaceLight.position.set(0, 0.44, 0.16);
  group.add(jadeSubsurfaceLight);

  // =========================================================================
  // 2. MUSEUM-SCULPTED IMPERIAL JADE NIGHT KING FIGURE (Lathe & Curved Limbs!)
  // =========================================================================
  const figureGroup = new THREE.Group();
  figureGroup.position.y = 0.165;
  group.add(figureGroup);

  // Inner luminous frost core giving sculpted translucent jade subsurface glow at zero extra render pass!
  const innerFrostCore = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.068, 0.36, 6, 12)),
    innerFrostCoreMat
  );
  innerFrostCore.position.set(0, 0.62, 0.005);
  figureGroup.add(innerFrostCore);

  // --- Sculpted Boots & Tapered Armored Greaves (organic lathe calves) ---
  const legProfile = [
    new THREE.Vector2(0.038, 0.0),
    new THREE.Vector2(0.036, 0.05),
    new THREE.Vector2(0.033, 0.11),
    new THREE.Vector2(0.044, 0.21),
    new THREE.Vector2(0.047, 0.29),
    new THREE.Vector2(0.055, 0.39),
  ];
  const legGeo = trackGeo(new THREE.LatheGeometry(legProfile, 14));
  const bootGeo = trackGeo(new THREE.SphereGeometry(0.044, 12, 10));
  const kneeGuardGeo = trackGeo(new THREE.ConeGeometry(0.038, 0.068, 4));

  for (const side of [-1, 1] as const) {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.075, 0, side === 1 ? 0.018 : -0.012);
    legGroup.rotation.y = side * 0.12;
    figureGroup.add(legGroup);

    const boot = enableShadow(new THREE.Mesh(bootGeo, obsidianArmorMat));
    boot.scale.set(0.85, 0.58, 1.48);
    boot.position.set(0, 0.024, 0.026);
    legGroup.add(boot);

    const legMesh = enableShadow(new THREE.Mesh(legGeo, obsidianArmorMat));
    legMesh.rotation.z = -side * 0.04;
    legGroup.add(legMesh);

    const knee = enableShadow(new THREE.Mesh(kneeGuardGeo, weatheredSilverMat));
    knee.position.set(0, 0.27, 0.038);
    knee.rotation.x = 0.32;
    knee.rotation.y = Math.PI / 4;
    legGroup.add(knee);
  }

  // --- Flowing Flared Royal Battle-Tunic Skirt (true +Z front split opening cleanly over armored boots, zero clipping!) ---
  const skirtPoints = [
    new THREE.Vector2(0.092, 0.46),
    new THREE.Vector2(0.098, 0.41),
    new THREE.Vector2(0.12, 0.33),
    new THREE.Vector2(0.152, 0.22),
    new THREE.Vector2(0.188, 0.11),
    new THREE.Vector2(0.212, 0.045),
  ];
  // In Three.js LatheGeometry, phi=0 is +Z (front); split symmetrically around front (-0.26..+0.26)
  const flaredSkirt = enableShadow(
    new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(skirtPoints, 28, 0.26, Math.PI * 2 - 0.52)),
      darkTunicMat
    )
  );
  flaredSkirt.scale.set(1.03, 1.0, 0.88);
  figureGroup.add(flaredSkirt);

  // Curved armored hip tassets flaring cleanly just outside the upper tunic waist
  const tassetProfile = [
    new THREE.Vector2(0.102, 0.45),
    new THREE.Vector2(0.128, 0.36),
    new THREE.Vector2(0.156, 0.24),
    new THREE.Vector2(0.168, 0.18),
  ];
  const tassetMesh = enableShadow(
    new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(tassetProfile, 24, 0.42, Math.PI * 2 - 0.84)),
      obsidianArmorMat
    )
  );
  tassetMesh.scale.set(1.06, 1.0, 0.86);
  figureGroup.add(tassetMesh);

  // Sculpted silver royal waist belt & frost-crystal clasp
  const belt = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.102, 0.022, 10, 28)), weatheredSilverMat)
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.78, 1.12);
  belt.position.y = 0.448;
  figureGroup.add(belt);

  const beltBuckle = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.032, 0)), trueIceCrystalMat)
  );
  beltBuckle.scale.set(1.05, 1.35, 0.48);
  beltBuckle.position.set(0, 0.448, 0.092);
  figureGroup.add(beltBuckle);

  // --- Upper Body Group (Anatomical Sculpted Lathe Torso + Flowing Swept Royal Mantle) ---
  const upperBody = new THREE.Group();
  upperBody.position.y = 0.455;
  figureGroup.add(upperBody);

  // Smooth anatomical royal cuirass (tapered waist -> ribbed abdomen -> broad sculpted chest -> armored gorget)
  const cuirassProfile = [
    new THREE.Vector2(0.092, 0.0),
    new THREE.Vector2(0.098, 0.06),
    new THREE.Vector2(0.116, 0.13),
    new THREE.Vector2(0.145, 0.215),
    new THREE.Vector2(0.152, 0.265),
    new THREE.Vector2(0.128, 0.305),
    new THREE.Vector2(0.088, 0.328),
    new THREE.Vector2(0.064, 0.352),
  ];
  const cuirass = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.LatheGeometry(cuirassProfile, 24)), obsidianArmorMat)
  );
  cuirass.scale.set(1.12, 1.0, 0.74);
  upperBody.add(cuirass);

  // Contoured lamellar rib plates wrapping the abdomen (HBO Night King's organic frozen-scale armor!)
  for (let r = 0; r < 3; r++) {
    const rib = enableShadow(
      new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.102 + r * 0.011, 0.012, 8, 22, Math.PI * 1.15)),
        weatheredSilverMat
      )
    );
    rib.rotation.x = Math.PI / 2 + 0.12;
    rib.rotation.z = -Math.PI * 0.075;
    rib.scale.set(1.08, 0.75, 1.0);
    rib.position.set(0, 0.065 + r * 0.044, 0.014);
    upperBody.add(rib);
  }

  // Sweeping Cross-Strapped Breastplate (curved TubeGeometry straps hugging the contoured chest!)
  for (const side of [-1, 1] as const) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-side * 0.11, 0.295, 0.04),
      new THREE.Vector3(-side * 0.05, 0.23, 0.112),
      new THREE.Vector3(0, 0.175, 0.12),
      new THREE.Vector3(side * 0.065, 0.105, 0.102),
      new THREE.Vector3(side * 0.095, 0.03, 0.055),
    ]);
    const strap = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.TubeGeometry(strapCurve, 18, 0.014, 7, false)), weatheredSilverMat)
    );
    upperBody.add(strap);
  }

  // Central sternum diamond crystal frost brooch
  const chestClasp = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.03, 0)), trueIceCrystalMat)
  );
  chestClasp.scale.set(1.0, 1.4, 0.45);
  chestClasp.position.set(0, 0.18, 0.126);
  upperBody.add(chestClasp);

  // Flowing Swept Royal Back Cloak draped cleanly behind back (-Z, phi centered at PI, outer clearance > skirt!)
  const cloakProfile = [
    new THREE.Vector2(0.132, 0.31),
    new THREE.Vector2(0.165, 0.2),
    new THREE.Vector2(0.205, 0.04),
    new THREE.Vector2(0.248, -0.17),
    new THREE.Vector2(0.285, -0.36),
  ];
  const royalCloak = enableShadow(
    new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(cloakProfile, 20, Math.PI - 0.62, 1.24)),
      darkTunicMat
    )
  );
  upperBody.add(royalCloak);

  // High sculpted flared gorget armor collar opening cleanly forward (+Z) under chin
  const gorgetProfile = [
    new THREE.Vector2(0.088, 0.305),
    new THREE.Vector2(0.084, 0.345),
    new THREE.Vector2(0.096, 0.382),
  ];
  const gorget = enableShadow(
    new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(gorgetProfile, 18, 0.42, Math.PI * 2 - 0.84)),
      weatheredSilverMat
    )
  );
  upperBody.add(gorget);

  // --- Perfectly Symmetrical Curved Layered Shoulder Pauldrons (zero left/right inversion!) ---
  const pauldronShellGeo = trackGeo(
    new THREE.SphereGeometry(0.092, 16, 12, 0, Math.PI * 1.05, 0.14, Math.PI * 0.46)
  );
  const pauldronRimGeo = trackGeo(new THREE.TorusGeometry(0.086, 0.0085, 8, 18, Math.PI));

  for (const side of [-1, 1] as const) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * 0.155, 0.282, 0);
    // Rotate left side 180 deg around Y so local +X ALWAYS points outward away from the torso on both shoulders
    pGroup.rotation.y = side === 1 ? 0 : Math.PI;
    pGroup.rotation.z = -0.24;
    upperBody.add(pGroup);

    for (let tier = 0; tier < 3; tier++) {
      const s = 1 - tier * 0.1;
      const plate = enableShadow(new THREE.Mesh(pauldronShellGeo, obsidianArmorMat));
      plate.scale.set(s * 1.12, s * 0.86, s * 1.04);
      plate.position.set(tier * 0.015, -tier * 0.034, 0);
      plate.rotation.y = -Math.PI / 2;
      pGroup.add(plate);

      const rim = enableShadow(new THREE.Mesh(pauldronRimGeo, weatheredSilverMat));
      rim.scale.setScalar(s);
      rim.position.set(tier * 0.015 + 0.016, -tier * 0.034 - 0.012, 0);
      rim.rotation.y = Math.PI / 2;
      rim.rotation.x = 0.32;
      pGroup.add(rim);
    }
  }

  // --- Contoured Sculpted Head, Jawline, Piercing Glowing Eyes & Curved Ice-Crystal Crown ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.342, 0.014);
  upperBody.add(headGroup);

  // Smooth continuous anatomical neck -> chin -> cheeks -> cranium LatheGeometry profile
  const headProfile = [
    new THREE.Vector2(0.048, 0.0),
    new THREE.Vector2(0.042, 0.048),
    new THREE.Vector2(0.048, 0.068), // Chin base
    new THREE.Vector2(0.066, 0.098), // Sculpted jawline
    new THREE.Vector2(0.075, 0.132), // High cheekbones
    new THREE.Vector2(0.076, 0.164), // Forehead / brow
    new THREE.Vector2(0.066, 0.195), // Crown dome
    new THREE.Vector2(0.028, 0.214),
    new THREE.Vector2(0.0, 0.218),
  ];
  const sculptedHead = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.LatheGeometry(headProfile, 22)), glacialSkinMat)
  );
  sculptedHead.scale.set(0.9, 1.0, 1.02);
  headGroup.add(sculptedHead);

  // Sculpted stern brow ridge & aquiline nose
  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.048, 0.148, 0.058),
    new THREE.Vector3(0, 0.144, 0.078),
    new THREE.Vector3(0.048, 0.148, 0.058),
  ]);
  const browMesh = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(browCurve, 12, 0.011, 6, false)), glacialSkinMat)
  );
  headGroup.add(browMesh);

  const nose = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.013, 0.044, 4)), glacialSkinMat)
  );
  nose.position.set(0, 0.122, 0.078);
  nose.rotation.x = -0.22;
  headGroup.add(nose);

  // Piercing glowing ice-blue eyes tucked crisply beneath the brow ridge
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.0115, 10, 8));
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, glowingEyeMat);
    eye.scale.set(1.38, 0.68, 0.72);
    eye.position.set(side * 0.026, 0.133, 0.068);
    eye.rotation.z = -side * 0.16;
    headGroup.add(eye);
  }

  // Crown of 9 Organically Curved Swept-Back Glassy Ice-Jade Horns!
  const hornSpecs = [
    { angle: 0, h: 0.135, r: 0.016, radPos: 0.062, sweepBack: 0.045, flairOut: 0.015 },
    { angle: 0.42, h: 0.16, r: 0.017, radPos: 0.064, sweepBack: 0.052, flairOut: 0.032 },
    { angle: -0.42, h: 0.16, r: 0.017, radPos: 0.064, sweepBack: 0.052, flairOut: 0.032 },
    { angle: 0.92, h: 0.145, r: 0.016, radPos: 0.066, sweepBack: 0.048, flairOut: 0.042 },
    { angle: -0.92, h: 0.145, r: 0.016, radPos: 0.066, sweepBack: 0.048, flairOut: 0.042 },
    { angle: 1.52, h: 0.118, r: 0.014, radPos: 0.065, sweepBack: 0.036, flairOut: 0.04 },
    { angle: -1.52, h: 0.118, r: 0.014, radPos: 0.065, sweepBack: 0.036, flairOut: 0.04 },
    { angle: 2.25, h: 0.1, r: 0.013, radPos: 0.063, sweepBack: 0.025, flairOut: 0.032 },
    { angle: -2.25, h: 0.1, r: 0.013, radPos: 0.063, sweepBack: 0.025, flairOut: 0.032 },
  ];

  for (const hs of hornSpecs) {
    const sx = Math.sin(hs.angle);
    const cz = Math.cos(hs.angle);
    const baseP = new THREE.Vector3(sx * hs.radPos, 0.172, cz * hs.radPos);
    const midP = new THREE.Vector3(
      sx * (hs.radPos + hs.flairOut * 0.5),
      0.172 + hs.h * 0.56,
      cz * (hs.radPos + hs.flairOut * 0.3) - hs.sweepBack * 0.45
    );
    const tipP = new THREE.Vector3(
      sx * (hs.radPos + hs.flairOut),
      0.172 + hs.h,
      cz * (hs.radPos + hs.flairOut * 0.4) - hs.sweepBack
    );
    const hornGeo = trackGeo(createTaperedCurvedHornGeo([baseP, midP, tipP], hs.r, 0.0018, 12, 4));
    headGroup.add(enableShadow(new THREE.Mesh(hornGeo, trueIceCrystalMat)));
  }

  // --- Smooth Curved Organic Arms & Sculpted Gauntlets (TubeGeometry — zero blocky joints!) ---
  // Left Arm: Graceful commanding gesture poised outward
  const leftArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, 0.26, 0.005),
    new THREE.Vector3(-0.215, 0.165, 0.03),
    new THREE.Vector3(-0.245, 0.095, 0.095),
    new THREE.Vector3(-0.235, 0.065, 0.165),
  ]);
  const leftArmMesh = enableShadow(
    new THREE.Mesh(
      trackGeo(createTaperedCurvedHornGeo(leftArmCurve.getPoints(6), 0.04, 0.028, 18, 10)),
      obsidianArmorMat
    )
  );
  upperBody.add(leftArmMesh);

  // Left sterling gauntlet cuff & pale glacial hand
  const leftCuff = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.09, 12)), weatheredSilverMat)
  );
  leftCuff.position.set(-0.24, 0.08, 0.125);
  leftCuff.rotation.x = 1.25;
  leftCuff.rotation.z = -0.15;
  upperBody.add(leftCuff);

  const leftHand = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 10, 8)), glacialSkinMat)
  );
  leftHand.scale.set(0.82, 0.72, 1.45);
  leftHand.position.set(-0.235, 0.062, 0.182);
  upperBody.add(leftHand);

  // Right Arm: Sweeping cleanly outward & forward so his right gauntlet grips the Ice Spear completely clear of chest, pauldron & skirt!
  const rightArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.152, 0.255, 0.008),
    new THREE.Vector3(0.228, 0.175, 0.048),
    new THREE.Vector3(0.256, 0.172, 0.128),
    new THREE.Vector3(0.248, 0.225, 0.188),
  ]);
  const rightArmMesh = enableShadow(
    new THREE.Mesh(
      trackGeo(createTaperedCurvedHornGeo(rightArmCurve.getPoints(6), 0.038, 0.027, 18, 10)),
      obsidianArmorMat
    )
  );
  upperBody.add(rightArmMesh);

  const rightCuff = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.036, 0.085, 12)), weatheredSilverMat)
  );
  rightCuff.position.set(0.252, 0.195, 0.156);
  rightCuff.rotation.x = 0.88;
  rightCuff.rotation.z = 0.12;
  upperBody.add(rightCuff);

  const rightHand = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.03, 10, 8)), glacialSkinMat)
  );
  rightHand.scale.set(0.95, 0.9, 1.15);
  rightHand.position.set(0.248, 0.228, 0.192);
  upperBody.add(rightHand);

  // =========================================================================
  // 3. TWISTED GLASSY ICE-JADE SPEAR / JAVELIN (POISED CLEANLY OUTSIDE RIGHT FLANK — ZERO CLIPPING!)
  // =========================================================================
  const spearGroup = new THREE.Group();
  // Anchored precisely at right hand palm (0.248, 0.228, 0.192), leaning proudly outward-right (-0.17 rad)
  // so shaft, barbs, tip & butt spike stay 100% clear of face, crown, pauldron, arm & battle-skirt!
  spearGroup.position.set(0.248, 0.228, 0.192);
  spearGroup.rotation.z = -0.17;
  spearGroup.rotation.x = 0.06;
  upperBody.add(spearGroup);

  const spearShaft = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.012, 1.38, 6)), trueIceCrystalMat)
  );
  spearShaft.position.y = 0.14;
  spearGroup.add(spearShaft);

  // Helical twisted crystalline ice rib spiraling along the javelin shaft
  const helixPoints: THREE.Vector3[] = [];
  const helixSteps = 44;
  for (let i = 0; i <= helixSteps; i++) {
    const t = i / helixSteps;
    const y = -0.45 + t * 1.18;
    const angle = t * Math.PI * 7.5;
    const radius = 0.017 + Math.sin(t * Math.PI) * 0.005;
    helixPoints.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  const helixCurve = new THREE.CatmullRomCurve3(helixPoints);
  const helixRib = enableShadow(
    new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(helixCurve, 50, 0.0055, 5, false)),
      frostRimMat
    )
  );
  spearGroup.add(helixRib);

  const spearHeadTip = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.044, 0.35, 4)), trueIceCrystalMat)
  );
  spearHeadTip.scale.set(1.0, 1.0, 0.52);
  spearHeadTip.position.y = 0.985;
  spearGroup.add(spearHeadTip);

  const spearHeadBase = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.036, 0.11, 4)), trueIceCrystalMat)
  );
  spearHeadBase.scale.set(1.0, 1.0, 0.52);
  spearHeadBase.rotation.x = Math.PI;
  spearHeadBase.position.y = 0.77;
  spearGroup.add(spearHeadBase);

  const barbGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.125, 4));
  for (const side of [-1, 1] as const) {
    const barb = enableShadow(new THREE.Mesh(barbGeo, trueIceCrystalMat));
    barb.position.set(side * 0.034, 0.79, 0);
    barb.rotation.z = side * 2.45;
    spearGroup.add(barb);
  }

  const spearCore = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.022, 0)),
    glowingEyeMat
  );
  spearCore.scale.set(0.85, 2.6, 0.45);
  spearCore.position.y = 0.88;
  spearGroup.add(spearCore);

  const buttSpike = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.13, 4)), trueIceCrystalMat)
  );
  buttSpike.rotation.x = Math.PI;
  buttSpike.position.y = -0.59;
  spearGroup.add(buttSpike);

  // =========================================================================
  // 4. FLOATING WINTER ICE MOTES
  // =========================================================================
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.016, 0));
  const motes: IceMote[] = [];
  const moteCount = 14;
  for (let i = 0; i < moteCount; i++) {
    const mesh = new THREE.Mesh(moteGeo, moteMat);
    mesh.renderOrder = 3;
    group.add(mesh);
    motes.push({
      mesh,
      angleOffset: (i / moteCount) * Math.PI * 2,
      radius: 0.28 + (i % 4) * 0.075,
      speed: 0.55 + (i % 3) * 0.22,
      riseSpeed: 0.22 + (i % 5) * 0.045,
      phase: (i * 0.37) % 1,
      baseScale: 0.65 + (i % 3) * 0.25,
    });
  }

  // =========================================================================
  // 5. PARABOLIC GLIDE & WINTER AURA ANIMATION STATE
  // =========================================================================
  let initializedPos = false;
  const startPos = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  let moveProgress = 1;
  let moveDuration = 0.75;
  let moveArcHeight = 0.85;
  let landingPulse = 0;
  let lastElapsedSec = 0;
  let currentTheme: 'citadel-day' | 'obsidian-night' = 'citadel-day';

  const setTheme = (theme: 'citadel-day' | 'obsidian-night') => {
    currentTheme = theme;
    const isNight = theme === 'obsidian-night';
    glacialSkinMat.emissiveIntensity = isNight ? 0.26 : 0.13;
    obsidianArmorMat.emissiveIntensity = isNight ? 0.24 : 0.12;
    darkTunicMat.emissiveIntensity = isNight ? 0.2 : 0.1;
    trueIceCrystalMat.emissiveIntensity = isNight ? 0.34 : 0.18;
    frostRimMat.emissiveIntensity = isNight ? 0.34 : 0.16;
    glowingEyeMat.emissiveIntensity = isNight ? 3.4 : 2.5;
    jadeSubsurfaceLight.intensity = isNight ? 1.15 : 0.55;
    runeHaloMat.opacity = isNight ? 0.92 : 0.74;
    contactAoMat.opacity = isNight ? 0.82 : 0.62;
  };

  const moveTo = (target: THREE.Vector3, immediate = false) => {
    if (!initializedPos || immediate) {
      group.position.copy(target);
      startPos.copy(target);
      targetPos.copy(target);
      moveProgress = 1;
      initializedPos = true;
      figureGroup.rotation.set(0, figureGroup.rotation.y, 0);
      return;
    }

    const dist = group.position.distanceTo(target);
    if (dist < 0.02) {
      group.position.copy(target);
      targetPos.copy(target);
      moveProgress = 1;
      return;
    }

    startPos.copy(group.position);
    targetPos.copy(target);
    moveProgress = 0;
    moveDuration = Math.min(1.05, Math.max(0.58, 0.45 + dist * 0.055));
    moveArcHeight = Math.min(1.45, Math.max(0.65, 0.45 + dist * 0.14));
  };

  const update = (elapsedSec: number, dtSec?: number) => {
    const dt =
      dtSec !== undefined
        ? Math.min(0.1, Math.max(0.0001, dtSec))
        : lastElapsedSec > 0
          ? Math.min(0.1, Math.max(0.0001, elapsedSec - lastElapsedSec))
          : 1 / 60;
    lastElapsedSec = elapsedSec;

    if (moveProgress < 1) {
      moveProgress = Math.min(1, moveProgress + dt / moveDuration);
      const t =
        moveProgress < 0.5
          ? 4 * moveProgress * moveProgress * moveProgress
          : 1 - Math.pow(-2 * moveProgress + 2, 3) / 2;

      group.position.lerpVectors(startPos, targetPos, t);
      const parabola = 4 * t * (1 - t);
      group.position.y += parabola * moveArcHeight;

      const dx = targetPos.x - startPos.x;
      const dz = targetPos.z - startPos.z;
      if (dx * dx + dz * dz > 0.001) {
        const heading = Math.atan2(dx, dz);
        figureGroup.rotation.y = heading * 0.25;
      }
      figureGroup.rotation.x = Math.sin(moveProgress * Math.PI) * 0.14;

      if (moveProgress >= 1) {
        group.position.copy(targetPos);
        figureGroup.rotation.x = 0;
        figureGroup.rotation.y = 0;
        landingPulse = 1.0;
      }
    } else {
      upperBody.position.y = 0.455 + Math.sin(elapsedSec * 1.9) * 0.0045;
      spearGroup.rotation.z = -0.17 + Math.sin(elapsedSec * 1.9 + 0.6) * 0.012;
    }

    const flightBoost = moveProgress < 1 ? 1.8 : 1.0;
    runeHaloMesh.rotation.z = -elapsedSec * 0.36 * flightBoost;
    const haloPulse = 1 + Math.sin(elapsedSec * 2.4) * 0.045;
    runeHaloMesh.scale.set(haloPulse, haloPulse, 1);

    const baseHaloOpacity = currentTheme === 'obsidian-night' ? 0.9 : 0.72;
    runeHaloMat.opacity = baseHaloOpacity * (0.88 + 0.12 * Math.sin(elapsedSec * 2.8));

    if (landingPulse > 0) {
      landingPulse = Math.max(0, landingPulse - dt * 1.65);
      const waveT = 1 - landingPulse;
      const waveScale = 1 + waveT * 1.85;
      shockwaveMesh.scale.set(waveScale, waveScale, 1);
      shockwaveMat.opacity = landingPulse * 0.75;
    } else {
      shockwaveMat.opacity = 0;
    }

    for (const mote of motes) {
      const life = (elapsedSec * mote.riseSpeed + mote.phase) % 1;
      const angle = mote.angleOffset + elapsedSec * mote.speed;
      const swirlR =
        mote.radius * (1 - life * 0.22) +
        Math.sin(elapsedSec * 2.2 + mote.phase * 6) * 0.025;
      mote.mesh.position.set(
        Math.cos(angle) * swirlR,
        0.12 + life * 1.18,
        Math.sin(angle) * swirlR
      );
      mote.mesh.rotation.x = elapsedSec * 1.8 + mote.angleOffset;
      mote.mesh.rotation.y = elapsedSec * 2.3;
      const envelope = Math.sin(life * Math.PI);
      mote.mesh.scale.setScalar(Math.max(0.001, mote.baseScale * envelope));
    }
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    group,
    moveTo,
    update,
    setTheme,
    isMoving: () => moveProgress < 1,
    dispose,
  };
}
