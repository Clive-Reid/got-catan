import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  BlockedPlacementEvent,
  BlockedPlacementReason,
  BoardCameraPreset,
  BoardStageProps,
  BoardTopology,
  BuildingType,
  HexDioramaHandle,
  HouseId,
  LightingTheme,
  ResourceType,
} from '../../shared/types';
import { createHexDiorama, setHexDioramaTheme } from './hexes/hexFactory';
import {
  computeTopologyOuterRadius,
  createHarborsLayer,
  createOceanAndAstrolabe,
  HarborsLayerHandle,
  OceanAndAstrolabeHandle,
} from './pieces/harborsAndOcean';
import {
  createHouseCity,
  createHouseRoad,
  createHouseSettlement,
  disposeHousePiece,
  disposeHousePieceMaterials,
  setHousePiecesTheme,
} from './pieces/housePieces';
import { createNightKingStatue, NightKingHandle } from './pieces/nightKingRobber';

interface ActiveBuildingEntry {
  key: string;
  house: HouseId;
  type: BuildingType;
  group: THREE.Group;
  spawnProgress: number; // 0..1 spring drop-in
}

interface ActiveRoadEntry {
  key: string;
  house: HouseId;
  group: THREE.Group;
  spawnProgress: number; // 0..1 spring drop-in
}

interface PlacementIndicatorEntry {
  id: string;
  kind: 'vertex' | 'edge' | 'robber_hex' | 'blocked_vertex';
  reason?: BlockedPlacementReason;
  visualGroup: THREE.Group;
  hitMesh: THREE.Mesh;
  baseY: number;
  baseOpacity: number;
}

interface PooledIndicatorResources {
  geoVertexRing: THREE.BufferGeometry;
  geoVertexBezel: THREE.BufferGeometry;
  geoVertexBead: THREE.BufferGeometry;
  geoCityRing: THREE.BufferGeometry;
  geoCityBead: THREE.BufferGeometry;
  geoVertexHit: THREE.BufferGeometry;
  geoCityHit: THREE.BufferGeometry;
  geoBlockedDisc: THREE.BufferGeometry;
  geoBlockedRing: THREE.BufferGeometry;
  geoBlockedCrossBar: THREE.BufferGeometry;
  geoBlockedHit: THREE.BufferGeometry;
  geoEdgeSlot: THREE.BufferGeometry;
  geoEdgeCore: THREE.BufferGeometry;
  geoEdgeHit: THREE.BufferGeometry;
  geoRobberHit: THREE.BufferGeometry;
  matHitInvisible: THREE.MeshBasicMaterial;
  matVertexRing: THREE.MeshBasicMaterial;
  matVertexBead: THREE.MeshBasicMaterial;
  matCityRing: THREE.MeshBasicMaterial;
  matCityBead: THREE.MeshBasicMaterial;
  matBlockedDisc: THREE.MeshBasicMaterial;
  matBlockedRing: THREE.MeshBasicMaterial;
  matBlockedCross: THREE.MeshBasicMaterial;
  matEdgeSlot: THREE.MeshBasicMaterial;
  matEdgeCore: THREE.MeshBasicMaterial;
  dispose: () => void;
}

interface ActiveVfxOrb {
  mesh: THREE.Mesh;
  halo: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
  age: number;
  delay: number;
  duration: number;
  baseScale: number;
  colorHex: number;
  spawnArrivalRipple: boolean;
}

interface ActiveGroundRipple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  delay: number;
  duration: number;
  startR: number;
  endR: number;
  maxOpacity: number;
}

const RESOURCE_ORB_COLORS: Record<ResourceType, number> = {
  lumber: 0x6ee7b7, // Mineral emerald-sage
  wool: 0xf5f0e1, // Warm cashmere ivory
  grain: 0xfcd34d, // Harvest champagne gold
  brick: 0xfb923c, // Sunlit terracotta amber
  ore: 0x93c5fd, // Valyrian silver-sapphire
};

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function computeCameraFraming(
  preset: BoardCameraPreset,
  topology: BoardTopology,
  selectedHexId: string | null,
  aspect: number
): { position: THREE.Vector3; target: THREE.Vector3 } {
  const safeAspect = Math.max(0.65, aspect || 1.5);
  const outerR = computeTopologyOuterRadius(topology) + 1.05;
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(40 * 0.5));

  // Framed cleanly so all hexes, harbors, and full Brass Astrolabe rim clear TopHUD & Bottom ActionDock symmetrically
  const distVert = (outerR * 0.99) / tanHalfFov;
  const distHoriz = (outerR * 1.02) / (safeAspect * tanHalfFov);
  const dist = Math.max(distVert, distHoriz);

  if (preset === 'inspect') {
    const targetHex =
      (selectedHexId && topology.hexById[selectedHexId]) ||
      topology.hexes[topology.hexes.length - 1] ||
      topology.hexes[0];
    const hx = targetHex ? targetHex.center.x : 0;
    const hz = targetHex ? targetHex.center.z : 0;
    // Slight rightward lookAt offset shifts the inspected diorama slightly left, clearing right-side Inspector drawer
    return {
      target: new THREE.Vector3(hx + 0.35, 0.24, hz + 0.12),
      position: new THREE.Vector3(hx + 0.75, 3.65, hz + 4.35),
    };
  }

  if (preset === 'tactical') {
    const target = new THREE.Vector3(0, 0, outerR * 0.085);
    return {
      target,
      position: new THREE.Vector3(0, dist * 0.99, target.z + dist * 0.19),
    };
  }

  if (preset === 'cinematic') {
    const target = new THREE.Vector3(0, 0.15, outerR * 0.03);
    return {
      target,
      position: new THREE.Vector3(dist * 0.42, dist * 0.58, dist * 0.68),
    };
  }

  // Default 'diorama': proportionally framed so 19-hex, 30-hex, and 37-hex Astrolabe rims clear TopHUD & ActionDock symmetrically
  const target = new THREE.Vector3(0, 0, outerR * 0.115);
  return {
    target,
    position: new THREE.Vector3(0, dist * 0.78, target.z + dist * 0.62),
  };
}

function computeEffectiveDpr(w: number, h: number): number {
  // Always render >=2.0x backing buffer: true 2x2 hardware SSAA on 1x QHD monitors + native 1:1 on 2x Retina!
  const desired = Math.max(2, Math.min(window.devicePixelRatio || 1, 2));
  const area = Math.max(1, w * h);
  // Gracefully cap ONLY if backing buffer would exceed 16M physical pixels (covers maximized 2560x1440 at full 2.0x!)
  const maxDprForBudget = Math.sqrt(16_000_000 / area);
  return Math.min(desired, maxDprForBudget);
}

function upgradeTexturesAnisotropy(
  root: THREE.Object3D,
  maxAnisotropy: number
): void {
  const seen = new Set<THREE.Texture>();
  const apply = (tex: THREE.Texture | null | undefined) => {
    if (!tex || seen.has(tex)) return;
    seen.add(tex);
    // Preserve sharp mipmap-nearest filtering on oblique text/cartography textures (tokens, harbors, Astrolabe)
    const preserveSharp =
      Boolean(tex.userData?.sharpText) ||
      tex.minFilter === THREE.LinearMipmapNearestFilter;
    const targetMinFilter = preserveSharp
      ? THREE.LinearMipmapNearestFilter
      : THREE.LinearMipmapLinearFilter;
    if (tex.anisotropy !== maxAnisotropy || tex.minFilter !== targetMinFilter) {
      tex.anisotropy = maxAnisotropy;
      tex.minFilter = targetMinFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
    }
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      const m = mat as THREE.MeshStandardMaterial;
      apply(m.map);
      apply(m.bumpMap);
      apply(m.normalMap);
      apply(m.roughnessMap);
      apply(m.metalnessMap);
      apply(m.emissiveMap);
    }
  });
}

export const BoardStage: React.FC<BoardStageProps> = (props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Keep latest callbacks & reactive state accessible inside the 60fps rAF loop without re-creating WebGLRenderer
  const latestPropsRef = useRef<BoardStageProps>(props);
  latestPropsRef.current = props;

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    oceanAstrolabe: OceanAndAstrolabeHandle;
    harborsLayer: HarborsLayerHandle;
    nightKing: NightKingHandle;
    hexGroup: THREE.Group;
    hexHitGroup: THREE.Group;
    piecesGroup: THREE.Group;
    indicatorsGroup: THREE.Group;
    hoverPreviewGroup: THREE.Group;
    vfxGroup: THREE.Group;
    hitTargetsGroup: THREE.Group;
    hexHandles: Map<string, HexDioramaHandle<THREE.Group>>;
    topologySignature: string;
    harborsSignature: string;
    hexSignature: string;
    indicatorSignature: string;
    activeBuildings: Map<string, ActiveBuildingEntry>;
    activeRoads: Map<string, ActiveRoadEntry>;
    indicators: PlacementIndicatorEntry[];
    indicatorPool: PooledIndicatorResources;
    activeOrbs: ActiveVfxOrb[];
    activeRipples: ActiveGroundRipple[];
    lastTradeFxSeq: number;
    lastProductionBurstSeq: number;
    hoveredHitKey: string | null;
    renderedGhostKey: string | null;
    activeGhostPiece: THREE.Group | null;
    ghostMaterial: THREE.MeshPhysicalMaterial;
    ghostHaloMat: THREE.MeshBasicMaterial;
    ghostRobberMat: THREE.MeshBasicMaterial;
    initialPiecesLoaded: boolean;
    desiredCamPos: THREE.Vector3;
    desiredCamTarget: THREE.Vector3;
    cameraAnimating: boolean;
    cinematicOrbitActive: boolean;
    cinematicAngle: number;
    maxAnisotropy: number;
    lastPreset: BoardCameraPreset;
    lastTopology: BoardTopology;
    markShadowsDirty: () => void;
    clearBlockedHover: () => void;
    applyGpuBudgetForTopology: (topology: BoardTopology) => void;
    spawnArcOrb: (
      from: THREE.Vector3,
      to: THREE.Vector3,
      colorHex: number,
      arcHeight: number,
      duration: number,
      delay?: number,
      scale?: number,
      spawnArrivalRipple?: boolean
    ) => void;
    spawnGroundRipple: (
      x: number,
      y: number,
      z: number,
      colorHex: number,
      startR: number,
      endR: number,
      duration: number,
      delay?: number,
      maxOpacity?: number
    ) => void;
    applyTheme: (theme: LightingTheme) => void;
    updateShadowBounds: (outerR: number) => void;
    triggerCameraPreset: (
      preset: BoardCameraPreset,
      topology: BoardTopology,
      selectedHexId: string | null,
      immediate?: boolean
    ) => void;
  } | null>(null);

  // =========================================================================
  // 1. INITIALIZE THREE.JS RENDERER, STUDIO PMREM ENVIRONMENT & SCENE GRAPH
  // =========================================================================
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialProps = latestPropsRef.current;
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    // Always-crisp 2.0x backing buffer: true 2x2 SSAA on 1x QHD monitors + native 1:1 on 2x Retina (<=16M px cap)
    const initialHeavyMap = initialProps.topology.hexes.length >= 30;
    renderer.setPixelRatio(computeEffectiveDpr(width, height));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // On-demand shadow updates avoid re-rendering shadow maps 60x/sec when pieces are static!
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.outline = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Serene deep coastal slate-cerulean horizon (#2E4D66 Day) vs Royal Midnight Sapphire (#0D1B2E Night)
    // ZERO scene.fog veil over the Westeros island, dioramas, tokens, harbors, or Astrolabe!
    const bgDay = new THREE.Color(0x2e4d66);
    const bgNight = new THREE.Color(0x0d1b2e);
    scene.background = bgDay.clone();
    scene.fog = null;

    // Mandatory Studio PMREM Environment calibrated for zero glare on porcelain tokens & rich metallic bevels
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.44;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Extended far plane (360) encloses the 148-radius atmospheric sky dome cleanly across 19/30/37-hex maps!
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.25, 360);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.78;
    controls.panSpeed = 0.75;
    controls.zoomSpeed = 0.88;
    controls.minDistance = 3.2;
    controls.maxDistance = 62;
    controls.maxPolarAngle = Math.PI * 0.465; // Never clip beneath Narrow Sea plane
    controls.minPolarAngle = 0.08;

    // --- Refined Hand-Painted Museum-Vitrine Lighting Rig ('citadel-day' vs 'obsidian-night') ---
    const hemiLight = new THREE.HemisphereLight(0xfff6e8, 0x4d6280, 0.44);
    scene.add(hemiLight);

    // Primary sculpted key light at ~42 deg casting crisp chiseled tabletop relief shadows (on-demand 2048 / 1536 map)
    let activeShadowSize = initialHeavyMap ? 1536 : 2048;
    const keyLight = new THREE.DirectionalLight(0xffeed4, 1.48);
    keyLight.position.set(18, 22, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(activeShadowSize, activeShadowSize);
    keyLight.shadow.bias = -0.0008;
    keyLight.shadow.normalBias = 0.045;
    keyLight.shadow.radius = 1.25;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    scene.add(keyLight);

    const applyGpuBudgetForTopology = (topology: BoardTopology) => {
      const isHeavyMap = topology.hexes.length >= 30;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const targetDpr = computeEffectiveDpr(w, h);
      if (Math.abs(renderer.getPixelRatio() - targetDpr) > 0.01) {
        renderer.setPixelRatio(targetDpr);
        renderer.setSize(w, h);
      }
      const targetShadowSize = isHeavyMap ? 1536 : 2048;
      if (targetShadowSize !== activeShadowSize) {
        activeShadowSize = targetShadowSize;
        keyLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        if (keyLight.shadow.map) {
          keyLight.shadow.map.dispose();
          keyLight.shadow.map = null;
        }
        renderer.shadowMap.needsUpdate = true;
      }
    };

    // Focused overhead Museum Vitrine Spotlight — makes Westeros glow softly while distant sea falls into tranquil dark vignette!
    const gallerySpot = new THREE.SpotLight(
      0xffe4b8,
      2.2,
      68,
      Math.PI / 3.3,
      0.75,
      1.05
    );
    gallerySpot.position.set(3, 28, 11);
    gallerySpot.target.position.set(0, 0, 0);
    scene.add(gallerySpot);
    scene.add(gallerySpot.target);

    // Luminous cool-azure painterly back-rim light — gives shaded trees & silhouettes crisp cool-blue bounce!
    const rimLight = new THREE.DirectionalLight(0x9bc4f0, 0.44);
    rimLight.position.set(-16, 12, -16);
    scene.add(rimLight);

    // Subtle warm hearth fill
    const hearthLight = new THREE.PointLight(0xf59e0b, 0.55, 44, 1.5);
    hearthLight.position.set(-5, 7, 8);
    scene.add(hearthLight);

    const updateShadowBounds = (boardRadius: number) => {
      // Fit 2048x2048 shadow frustum tightly around island hexes for razor-crisp miniature terrain shadows!
      const bound = Math.max(10.8, boardRadius + 1.45);
      keyLight.shadow.camera.left = -bound;
      keyLight.shadow.camera.right = bound;
      keyLight.shadow.camera.top = bound;
      keyLight.shadow.camera.bottom = -bound;
      keyLight.shadow.camera.updateProjectionMatrix();
    };

    // --- Scene Layers ---
    const oceanAstrolabe = createOceanAndAstrolabe(initialProps.topology.hexRadius);
    oceanAstrolabe.syncTopology(initialProps.topology);
    scene.add(oceanAstrolabe.group);

    const harborsLayer = createHarborsLayer();
    scene.add(harborsLayer.group);
    scene.add(harborsLayer.hitTargetsGroup);

    const hexGroup = new THREE.Group();
    hexGroup.name = 'HexDioramasLayer';
    scene.add(hexGroup);

    // Lightweight 19-37 hex invisible colliders for O(1) hover/click raycasting (never recursively scans 4,400+ sub-meshes!)
    const hexHitGroup = new THREE.Group();
    hexHitGroup.name = 'HexHitCollidersLayer';
    scene.add(hexHitGroup);

    const piecesGroup = new THREE.Group();
    piecesGroup.name = 'GreatHousePiecesLayer';
    scene.add(piecesGroup);

    const indicatorsGroup = new THREE.Group();
    indicatorsGroup.name = 'ValidPlacementPinsLayer';
    scene.add(indicatorsGroup);

    // Dedicated Apple-magic Hover Preview Layer (single frosted-glass halo + translucent 3D Great House ghost piece!)
    const hoverPreviewGroup = new THREE.Group();
    hoverPreviewGroup.name = 'HoverGhostPreviewLayer';
    scene.add(hoverPreviewGroup);

    // Pooled 3D Gameplay VFX Layer (Harbor Trade Arcs, Dice Harvest Orbs & Build Placement Ground Ripples)
    const vfxGroup = new THREE.Group();
    vfxGroup.name = 'GameplayVfxLayer';
    scene.add(vfxGroup);
    const sharedVfxOrbGeo = new THREE.SphereGeometry(0.085, 12, 10);
    const sharedVfxHaloGeo = new THREE.SphereGeometry(0.165, 12, 10);
    const sharedVfxRingGeo = new THREE.RingGeometry(0.76, 1.0, 32);
    sharedVfxRingGeo.rotateX(-Math.PI / 2);

    // Pooled & Shared Placement Beacon + Blocked Prohibition Geometries & Materials (ZERO per-turn WebGL buffer churn!)
    const indGeoVertexRing = new THREE.RingGeometry(0.145, 0.215, 28);
    indGeoVertexRing.rotateX(-Math.PI / 2);
    const indGeoVertexBezel = new THREE.TorusGeometry(0.18, 0.018, 8, 28);
    indGeoVertexBezel.rotateX(Math.PI / 2);
    const indGeoVertexBead = new THREE.SphereGeometry(
      0.115,
      14,
      8,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.65
    );
    const indGeoCityRing = new THREE.RingGeometry(0.35, 0.44, 28);
    indGeoCityRing.rotateX(-Math.PI / 2);
    const indGeoCityBead = new THREE.TorusGeometry(0.395, 0.02, 8, 28);
    indGeoCityBead.rotateX(Math.PI / 2);
    const indGeoVertexHit = new THREE.CylinderGeometry(0.52, 0.52, 0.6, 10);
    const indGeoCityHit = new THREE.CylinderGeometry(0.56, 0.56, 0.82, 10);
    const indGeoBlockedDisc = new THREE.CircleGeometry(0.185, 24);
    indGeoBlockedDisc.rotateX(-Math.PI / 2);
    const indGeoBlockedRing = new THREE.RingGeometry(0.155, 0.198, 28);
    indGeoBlockedRing.rotateX(-Math.PI / 2);
    const indGeoBlockedCrossBar = new THREE.BoxGeometry(0.22, 0.014, 0.036);
    const indGeoBlockedHit = new THREE.CylinderGeometry(0.46, 0.46, 0.55, 10);
    const indGeoEdgeSlot = new THREE.BoxGeometry(1, 0.024, 0.108);
    const indGeoEdgeCore = new THREE.BoxGeometry(1, 0.013, 0.044);
    const indGeoEdgeHit = new THREE.BoxGeometry(1, 0.4, 0.5);
    const indGeoRobberHit = new THREE.CylinderGeometry(1, 1, 0.55, 6);

    const indMatHitInvisible = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    // High-Contrast Valid Settlement Emerald-Jade Jewel Beacon (#10B981 / #34D399 + #ECFDF5 pearl core!)
    const indMatVertexRing = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const indMatVertexBead = new THREE.MeshBasicMaterial({
      color: 0xecfdf5,
      transparent: true,
      opacity: 0.95,
    });
    // High-Contrast Valid City Upgrade Royal Sapphire-Cyan Double Halo (#38BDF8 + #E0F2FE!)
    const indMatCityRing = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const indMatCityBead = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
    });
    // Refined Crimson-Rose Prohibition Glyph for Catan Distance-Rule Blocked Intersections
    const indMatBlockedDisc = new THREE.MeshBasicMaterial({
      color: 0x881337,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const indMatBlockedRing = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const indMatBlockedCross = new THREE.MeshBasicMaterial({
      color: 0xfda4af,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    // High-Contrast Valid Road Emerald-Gold Track Bar (#34D399 + #ECFDF5 core!)
    const indMatEdgeSlot = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const indMatEdgeCore = new THREE.MeshBasicMaterial({
      color: 0xecfdf5,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });

    const indicatorPool: PooledIndicatorResources = {
      geoVertexRing: indGeoVertexRing,
      geoVertexBezel: indGeoVertexBezel,
      geoVertexBead: indGeoVertexBead,
      geoCityRing: indGeoCityRing,
      geoCityBead: indGeoCityBead,
      geoVertexHit: indGeoVertexHit,
      geoCityHit: indGeoCityHit,
      geoBlockedDisc: indGeoBlockedDisc,
      geoBlockedRing: indGeoBlockedRing,
      geoBlockedCrossBar: indGeoBlockedCrossBar,
      geoBlockedHit: indGeoBlockedHit,
      geoEdgeSlot: indGeoEdgeSlot,
      geoEdgeCore: indGeoEdgeCore,
      geoEdgeHit: indGeoEdgeHit,
      geoRobberHit: indGeoRobberHit,
      matHitInvisible: indMatHitInvisible,
      matVertexRing: indMatVertexRing,
      matVertexBead: indMatVertexBead,
      matCityRing: indMatCityRing,
      matCityBead: indMatCityBead,
      matBlockedDisc: indMatBlockedDisc,
      matBlockedRing: indMatBlockedRing,
      matBlockedCross: indMatBlockedCross,
      matEdgeSlot: indMatEdgeSlot,
      matEdgeCore: indMatEdgeCore,
      dispose: () => {
        indGeoVertexRing.dispose();
        indGeoVertexBezel.dispose();
        indGeoVertexBead.dispose();
        indGeoCityRing.dispose();
        indGeoCityBead.dispose();
        indGeoVertexHit.dispose();
        indGeoCityHit.dispose();
        indGeoBlockedDisc.dispose();
        indGeoBlockedRing.dispose();
        indGeoBlockedCrossBar.dispose();
        indGeoBlockedHit.dispose();
        indGeoEdgeSlot.dispose();
        indGeoEdgeCore.dispose();
        indGeoEdgeHit.dispose();
        indGeoRobberHit.dispose();
        indMatHitInvisible.dispose();
        indMatVertexRing.dispose();
        indMatVertexBead.dispose();
        indMatCityRing.dispose();
        indMatCityBead.dispose();
        indMatBlockedDisc.dispose();
        indMatBlockedRing.dispose();
        indMatBlockedCross.dispose();
        indMatEdgeSlot.dispose();
        indMatEdgeCore.dispose();
      },
    };

    const ghostMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf6f1e6,
      emissive: 0xd8c39a,
      emissiveIntensity: 0.36,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });

    const ghostHaloMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const ghostBlockedMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const ghostRobberMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const hitTargetsGroup = new THREE.Group();
    hitTargetsGroup.name = 'InteractiveHitTargetsLayer';
    scene.add(hitTargetsGroup);

    const nightKing = createNightKingStatue();
    scene.add(nightKing.group);

    const applyTheme = (theme: LightingTheme) => {
      const isNight = theme === 'obsidian-night';
      scene.background = (isNight ? bgNight : bgDay).clone();
      // Keep scene.fog strictly null so 0% haze ever clouds the island, dioramas, tokens, or Astrolabe!
      scene.fog = null;

      // Crisp museum key-to-fill contrast (zero haze, zero white specular blowout, 1:1 Retina optical clarity!)
      renderer.toneMappingExposure = isNight ? 0.94 : 0.96;
      scene.environmentIntensity = isNight ? 0.4 : 0.44;

      if (isNight) {
        // Painterly Royal Candlelit Sapphire Map Room — warm golden key vs luminous cool-indigo shadow bounce, zero haze
        hemiLight.color.setHex(0x8ab8eb);
        hemiLight.groundColor.setHex(0x1e3252);
        hemiLight.intensity = 0.34;

        keyLight.color.setHex(0xffdca6);
        keyLight.intensity = 1.38;
        keyLight.position.set(16, 22, 16);

        gallerySpot.color.setHex(0xffe2b8);
        gallerySpot.intensity = 0.42;

        rimLight.color.setHex(0x88bef5);
        rimLight.intensity = 0.56;
        rimLight.position.set(-16, 12, -16);

        hearthLight.color.setHex(0xf59e0b);
        hearthLight.intensity = 0.3;

        ghostMaterial.color.setHex(0xf6f1e6);
        ghostMaterial.emissive.setHex(0x10b981);
        ghostHaloMat.color.setHex(0x34d399);
      } else {
        // Painterly Hand-Crafted Tabletop Daylight (Tiny Glade warm-ivory sun + luminous cool blue-violet shadow bounce, zero glare!)
        hemiLight.color.setHex(0xfff6e8);
        hemiLight.groundColor.setHex(0x4d6280);
        hemiLight.intensity = 0.44;

        keyLight.color.setHex(0xffeed4);
        keyLight.intensity = 1.48;
        keyLight.position.set(18, 22, 14);

        gallerySpot.color.setHex(0xfffaf0);
        gallerySpot.intensity = 0.0;

        rimLight.color.setHex(0x9bc4f0);
        rimLight.intensity = 0.44;
        rimLight.position.set(-16, 13, -16);

        hearthLight.color.setHex(0xfef3c7);
        hearthLight.intensity = 0.0;

        ghostMaterial.color.setHex(0xfffdf8);
        ghostMaterial.emissive.setHex(0x10b981);
        ghostHaloMat.color.setHex(0x10b981);
      }

      setHexDioramaTheme(theme);
      setHousePiecesTheme(theme);
      nightKing.setTheme(theme);
      oceanAstrolabe.setTheme(theme);
      harborsLayer.setTheme(theme);
      renderer.shadowMap.needsUpdate = true;
    };

    const initialFraming = computeCameraFraming(
      initialProps.cameraPreset,
      initialProps.topology,
      initialProps.selectedHexId,
      width / height
    );
    camera.position.copy(initialFraming.position);
    controls.target.copy(initialFraming.target);
    controls.update();

    const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());

    const activeOrbs: ActiveVfxOrb[] = [];
    const activeRipples: ActiveGroundRipple[] = [];

    const spawnGroundRipple = (
      x: number,
      y: number,
      z: number,
      colorHex: number,
      startR: number,
      endR: number,
      duration: number,
      delay = 0,
      maxOpacity = 0.82
    ) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sharedVfxRingGeo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(startR);
      mesh.renderOrder = 4;
      vfxGroup.add(mesh);
      activeRipples.push({
        mesh,
        mat,
        age: 0,
        delay,
        duration,
        startR,
        endR,
        maxOpacity,
      });
    };

    const spawnArcOrb = (
      from: THREE.Vector3,
      to: THREE.Vector3,
      colorHex: number,
      arcHeight: number,
      duration: number,
      delay = 0,
      scale = 1.0,
      spawnArrivalRipple = true
    ) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfffcf2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sharedVfxOrbGeo, mat);
      const halo = new THREE.Mesh(sharedVfxHaloGeo, haloMat);
      mesh.position.copy(from);
      halo.position.copy(from);
      mesh.visible = false;
      halo.visible = false;
      mesh.renderOrder = 5;
      halo.renderOrder = 4;
      vfxGroup.add(mesh);
      vfxGroup.add(halo);
      activeOrbs.push({
        mesh,
        halo,
        mat,
        haloMat,
        from: from.clone(),
        to: to.clone(),
        arcHeight,
        age: 0,
        delay,
        duration,
        baseScale: scale,
        colorHex,
        spawnArrivalRipple,
      });
    };

    const state = {
      renderer,
      scene,
      camera,
      controls,
      oceanAstrolabe,
      harborsLayer,
      nightKing,
      hexGroup,
      hexHitGroup,
      piecesGroup,
      indicatorsGroup,
      hoverPreviewGroup,
      vfxGroup,
      hitTargetsGroup,
      hexHandles: new Map<string, HexDioramaHandle<THREE.Group>>(),
      topologySignature: '',
      harborsSignature: '',
      hexSignature: '',
      indicatorSignature: '',
      activeBuildings: new Map<string, ActiveBuildingEntry>(),
      activeRoads: new Map<string, ActiveRoadEntry>(),
      indicators: [] as PlacementIndicatorEntry[],
      indicatorPool,
      activeOrbs,
      activeRipples,
      lastTradeFxSeq: -1,
      lastProductionBurstSeq: -1,
      hoveredHitKey: null as string | null,
      renderedGhostKey: null as string | null,
      activeGhostPiece: null as THREE.Group | null,
      ghostMaterial,
      ghostHaloMat,
      ghostRobberMat,
      initialPiecesLoaded: false,
      desiredCamPos: initialFraming.position.clone(),
      desiredCamTarget: initialFraming.target.clone(),
      cameraAnimating: false,
      cinematicOrbitActive: initialProps.cameraPreset === 'cinematic',
      cinematicAngle: Math.atan2(
        initialFraming.position.x,
        initialFraming.position.z
      ),
      maxAnisotropy,
      lastPreset: initialProps.cameraPreset,
      lastTopology: initialProps.topology,
      markShadowsDirty() {
        renderer.shadowMap.needsUpdate = true;
      },
      clearBlockedHover() {
        setBlockedHover(null);
      },
      applyGpuBudgetForTopology,
      spawnArcOrb,
      spawnGroundRipple,
      applyTheme,
      updateShadowBounds,
      triggerCameraPreset(
        preset: BoardCameraPreset,
        topology: BoardTopology,
        selectedHexId: string | null,
        immediate = false
      ) {
        const currentAspect =
          (container.clientWidth || window.innerWidth) /
          Math.max(1, container.clientHeight || window.innerHeight);
        const framing = computeCameraFraming(
          preset,
          topology,
          selectedHexId,
          currentAspect
        );
        this.desiredCamPos.copy(framing.position);
        this.desiredCamTarget.copy(framing.target);
        this.cinematicOrbitActive = preset === 'cinematic';
        if (preset === 'cinematic') {
          this.cinematicAngle = Math.atan2(
            framing.position.x,
            framing.position.z
          );
        }
        if (immediate) {
          this.camera.position.copy(framing.position);
          this.controls.target.copy(framing.target);
          this.controls.update();
          this.cameraAnimating = false;
        } else {
          this.cameraAnimating = true;
        }
      },
    };

    engineRef.current = state;
    updateShadowBounds(initialProps.topology.boardRadius);
    applyTheme(initialProps.lightingTheme);
    upgradeTexturesAnisotropy(scene, maxAnisotropy);

    // Track active user camera orbit/zoom so ProMotion 120Hz stays capped at <=60fps active / ~28fps idle
    let orbitActiveUntilMs = performance.now() + 800;
    const bumpInteractionWindow = (ms = 650) => {
      const until = performance.now() + ms;
      if (until > orbitActiveUntilMs) orbitActiveUntilMs = until;
    };

    // Stop automatic camera glide & turntable inertia as soon as user manually grabs OrbitControls
    const onControlStart = () => {
      state.cameraAnimating = false;
      state.cinematicOrbitActive = false;
      bezelVelocity = 0;
      bumpInteractionWindow(900);
    };
    const onControlChange = () => {
      bumpInteractionWindow(450);
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // --- Precision Raycasting for Vertex / Edge / Harbor / Astrolabe Turntable / Hex ---
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const Y_UP = new THREE.Vector3(0, 1, 0);
    const ZERO_ORIGIN = new THREE.Vector3(0, 0, 0);
    const turntableProjVec = new THREE.Vector3();
    const turntablePivot = new THREE.Vector3();
    const turntableOffset = new THREE.Vector3();
    let pointerDownX = 0;
    let pointerDownY = 0;

    // Physical 1:1 Full-Board Astrolabe Turntable Grab & Inertia State (#126)
    let isGrabbingBezel = false;
    let isHoveringBezel = false;
    let bezelAngle = 0;
    let bezelVelocity = 0;
    let bezelCenterScreenX = 0;
    let bezelCenterScreenY = 0;
    let bezelLastScreenAngle = 0;
    let bezelLastMoveMs = 0;
    let bezelDetentIndex = 0;
    let grabbedPointerId: number | null = null;
    const BEZEL_DETENT_RAD = Math.PI / 12; // 15° (24 mechanical watch-bezel clicks per revolution)

    const emitBezelTickIfCrossed = (angle: number) => {
      const nextDetent = Math.floor(angle / BEZEL_DETENT_RAD);
      if (nextDetent !== bezelDetentIndex) {
        bezelDetentIndex = nextDetent;
        window.dispatchEvent(new CustomEvent('westeros-bezel-tick'));
      }
    };

    const rotateBoardTurntable = (deltaRad: number) => {
      if (Math.abs(deltaRad) < 1e-7) return;
      // Rotate camera (and small framing offset of controls.target) cleanly around vertical Y axis
      // keeping exact pitch, zoom distance, and centered board silhouette with ZERO eccentric wobble!
      if (turntablePivot.lengthSq() < 1e-4) {
        camera.position.applyAxisAngle(Y_UP, deltaRad);
        controls.target.applyAxisAngle(Y_UP, deltaRad);
      } else {
        turntableOffset.copy(camera.position).sub(turntablePivot);
        turntableOffset.applyAxisAngle(Y_UP, deltaRad);
        camera.position.copy(turntablePivot).add(turntableOffset);
      }
      camera.lookAt(controls.target);

      bezelAngle += deltaRad;
      oceanAstrolabe.setManualRotation(bezelAngle);
      renderer.domElement.dataset.bezelAngle = bezelAngle.toFixed(4);
      renderer.domElement.dataset.cameraAzimuth = Math.atan2(
        camera.position.x - controls.target.x,
        camera.position.z - controls.target.z
      ).toFixed(4);
      emitBezelTickIfCrossed(bezelAngle);
    };
    renderer.domElement.dataset.bezelAngle = '0.0000';
    renderer.domElement.dataset.cameraAzimuth = Math.atan2(
      camera.position.x - controls.target.x,
      camera.position.z - controls.target.z
    ).toFixed(4);

    const updatePointerNdc = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    let lastBlockedHoverKey: string | null = null;
    const setBlockedHover = (next: BlockedPlacementEvent | null) => {
      const nextKey = next ? `${next.kind}:${next.id}:${next.reason}` : null;
      if (nextKey === lastBlockedHoverKey) return;
      lastBlockedHoverKey = nextKey;
      latestPropsRef.current.onBlockedPlacementHover?.(next);
    };

    const pickInteractiveTarget = ():
      | { kind: 'vertex' | 'edge' | 'harbor' | 'astrolabe' | 'hex'; id: string }
      | { kind: 'blocked_vertex'; id: string; reason: BlockedPlacementReason }
      | null => {
      raycaster.setFromCamera(pointerNdc, camera);

      // Priority 1: Valid Vertex > Valid Edge > Blocked Vertex > Robber-Hex interactive hit targets
      if (hitTargetsGroup.children.length > 0) {
        const hits = raycaster.intersectObjects(hitTargetsGroup.children, false);
        if (hits.length > 0) {
          const rankKind = (k: unknown): number => {
            if (k === 'vertex') return 4;
            if (k === 'edge') return 3;
            if (k === 'blocked_vertex') return 2;
            return 1;
          };
          let best = hits[0].object;
          let bestRank = rankKind(best.userData.kind);
          for (let i = 1; i < hits.length; i++) {
            const r = rankKind(hits[i].object.userData.kind);
            if (r > bestRank) {
              best = hits[i].object;
              bestRank = r;
              if (bestRank === 4) break;
            }
          }
          const { kind, id, reason } = best.userData as {
            kind: 'vertex' | 'edge' | 'robber_hex' | 'blocked_vertex';
            id: string;
            reason?: BlockedPlacementReason;
          };
          if (kind === 'blocked_vertex') {
            return {
              kind: 'blocked_vertex',
              id,
              reason: reason ?? 'distance_rule',
            };
          }
          return {
            kind: kind === 'robber_hex' ? 'hex' : kind,
            id,
          };
        }
      }

      // Priority 2: Direct 3D Harbors (medallion + moored Trade Galley)
      if (harborsLayer.hitTargetsGroup.children.length > 0) {
        const harborHits = raycaster.intersectObjects(
          harborsLayer.hitTargetsGroup.children,
          false
        );
        if (
          harborHits.length > 0 &&
          typeof harborHits[0].object.userData?.harborId === 'string'
        ) {
          return { kind: 'harbor', id: harborHits[0].object.userData.harborId };
        }
      }

      // Priority 3: Grabbable Mechanical Astrolabe Bezel Ring (#119)
      const bezelHits = raycaster.intersectObject(
        oceanAstrolabe.astrolabeGrabTarget,
        false
      );
      if (bezelHits.length > 0) {
        return { kind: 'astrolabe', id: 'bezel' };
      }

      // Priority 4: Lightweight 19-37 Hex Colliders (O(1) hover raycast instead of traversing 4,400+ meshes!)
      const hexHits = raycaster.intersectObjects(hexHitGroup.children, false);
      if (hexHits.length > 0 && typeof hexHits[0].object.userData?.hexId === 'string') {
        return { kind: 'hex', id: hexHits[0].object.userData.hexId };
      }

      return null;
    };

    const finishBezelGrab = () => {
      if (!isGrabbingBezel) return;
      isGrabbingBezel = false;
      if (performance.now() - bezelLastMoveMs > 90) {
        bezelVelocity = 0;
      }
      if (grabbedPointerId !== null) {
        try {
          if (renderer.domElement.hasPointerCapture(grabbedPointerId)) {
            renderer.domElement.releasePointerCapture(grabbedPointerId);
          }
        } catch {
          // Ignore synthetic pointer event release errors
        }
        grabbedPointerId = null;
      }
      controls.enabled = true;
      oceanAstrolabe.setBezelHover(isHoveringBezel, false);
      renderer.domElement.style.cursor = state.hoveredHitKey
        ? 'pointer'
        : isHoveringBezel
          ? 'grab'
          : 'grab';
    };

    const onWindowPointerMove = (ev: PointerEvent) => {
      if (!isGrabbingBezel) return;

      // Feedback-free screen-space polar tracking around projected board center (zero camera-raycast jitter!)
      const currScreenAngle = Math.atan2(
        ev.clientY - bezelCenterScreenY,
        ev.clientX - bezelCenterScreenX
      );
      const dScreenAngle = Math.atan2(
        Math.sin(currScreenAngle - bezelLastScreenAngle),
        Math.cos(currScreenAngle - bezelLastScreenAngle)
      );
      bezelLastScreenAngle = currScreenAngle;

      const now = performance.now();
      const dtMove = Math.max(0.008, (now - bezelLastMoveMs) * 0.001);
      bezelLastMoveMs = now;

      // Rotating camera azimuth by +dScreenAngle locks the entire board + Astrolabe 1:1 directly under cursor!
      const instVel = THREE.MathUtils.clamp(dScreenAngle / dtMove, -12, 12);
      bezelVelocity = bezelVelocity * 0.42 + instVel * 0.58;

      rotateBoardTurntable(dScreenAngle);
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isGrabbingBezel) return;
      updatePointerNdc(ev);
      const hit = pickInteractiveTarget();
      if (hit && hit.kind === 'astrolabe') {
        state.hoveredHitKey = null;
        setBlockedHover(null);
        isHoveringBezel = true;
        oceanAstrolabe.setBezelHover(true, false);
        renderer.domElement.style.cursor = 'grab';
      } else if (hit && hit.kind === 'blocked_vertex') {
        isHoveringBezel = false;
        oceanAstrolabe.setBezelHover(false, false);
        state.hoveredHitKey = `blocked_vertex:${hit.id}`;
        setBlockedHover({ kind: 'vertex', id: hit.id, reason: hit.reason });
        renderer.domElement.style.cursor = 'not-allowed';
      } else if (hit) {
        isHoveringBezel = false;
        oceanAstrolabe.setBezelHover(false, false);
        setBlockedHover(null);
        state.hoveredHitKey = `${hit.kind}:${hit.id}`;
        renderer.domElement.style.cursor = 'pointer';
      } else {
        isHoveringBezel = false;
        oceanAstrolabe.setBezelHover(false, false);
        setBlockedHover(null);
        state.hoveredHitKey = null;
        renderer.domElement.style.cursor = 'grab';
      }
    };

    // Registered in CAPTURE phase so grabbing the Astrolabe locks out OrbitControls cleanly BEFORE it sees pointerdown!
    const onPointerDown = (ev: PointerEvent) => {
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;

      if (ev.button === 0) {
        updatePointerNdc(ev);
        const hit = pickInteractiveTarget();
        if (hit && hit.kind === 'astrolabe') {
          // Project board turntable pivot (0,0,0 when viewing whole island, or target if zoomed off-center) to screen space
          turntablePivot.copy(
            controls.target.length() < 3.0 ? ZERO_ORIGIN : controls.target
          );
          const rect = renderer.domElement.getBoundingClientRect();
          turntableProjVec.copy(turntablePivot).project(camera);
          bezelCenterScreenX = rect.left + (turntableProjVec.x * 0.5 + 0.5) * rect.width;
          bezelCenterScreenY = rect.top + (-turntableProjVec.y * 0.5 + 0.5) * rect.height;

          isGrabbingBezel = true;
          isHoveringBezel = true;
          bezelLastScreenAngle = Math.atan2(
            ev.clientY - bezelCenterScreenY,
            ev.clientX - bezelCenterScreenX
          );
          bezelVelocity = 0;
          bezelLastMoveMs = performance.now();
          state.cameraAnimating = false;
          state.cinematicOrbitActive = false;
          controls.enabled = false;
          oceanAstrolabe.setBezelHover(true, true);
          renderer.domElement.style.cursor = 'grabbing';
          try {
            renderer.domElement.setPointerCapture(ev.pointerId);
            grabbedPointerId = ev.pointerId;
          } catch {
            grabbedPointerId = null;
          }
          ev.stopImmediatePropagation();
          return;
        }
      }

      if (!state.hoveredHitKey) {
        renderer.domElement.style.cursor = 'grabbing';
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (isGrabbingBezel) {
        finishBezelGrab();
        return;
      }

      const moved = Math.hypot(
        ev.clientX - pointerDownX,
        ev.clientY - pointerDownY
      );
      if (moved > 6) {
        renderer.domElement.style.cursor = state.hoveredHitKey ? 'pointer' : 'grab';
        return;
      }

      updatePointerNdc(ev);
      const hit = pickInteractiveTarget();
      if (!hit || hit.kind === 'astrolabe') return;

      const curProps = latestPropsRef.current;
      if (hit.kind === 'blocked_vertex') {
        const vNode = curProps.topology.vertexById[hit.id];
        if (vNode) {
          spawnGroundRipple(
            vNode.pos.x,
            0.052,
            vNode.pos.z,
            0xf43f5e,
            0.16,
            0.62,
            0.42,
            0,
            0.88
          );
        }
        curProps.onBlockedPlacementClick?.({
          kind: 'vertex',
          id: hit.id,
          reason: hit.reason,
        });
      } else if (hit.kind === 'vertex') {
        setBlockedHover(null);
        curProps.onSelectVertex(hit.id);
      } else if (hit.kind === 'edge') {
        setBlockedHover(null);
        curProps.onSelectEdge(hit.id);
      } else if (hit.kind === 'harbor') {
        curProps.onSelectHarbor?.(hit.id);
      } else if (hit.kind === 'hex') {
        curProps.onSelectHex(hit.id);
      }
    };

    const onPointerLeave = () => {
      if (!isGrabbingBezel) {
        state.hoveredHitKey = null;
        setBlockedHover(null);
        isHoveringBezel = false;
        oceanAstrolabe.setBezelHover(false, false);
        renderer.domElement.style.cursor = 'default';
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', finishBezelGrab);
    window.addEventListener('pointercancel', finishBezelGrab);
    window.addEventListener('blur', finishBezelGrab);

    // --- Responsive ResizeObserver + Reactive Dual-Display DPR Sync (1x QHD <-> 2x Retina) ---
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const targetDpr = computeEffectiveDpr(w, h);
      if (Math.abs(renderer.getPixelRatio() - targetDpr) > 0.01) {
        renderer.setPixelRatio(targetDpr);
      }
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);
    window.addEventListener('westeros-dpr-change', handleResize);

    // Watch OS display resolution changes via matchMedia so dragging across 1x/2x monitors always resyncs DPR
    let dprMediaQuery: MediaQueryList | null = null;
    const onDprMediaChange = () => {
      handleResize();
      attachDprMediaWatcher();
    };
    const detachDprMediaWatcher = () => {
      if (!dprMediaQuery) return;
      if (typeof dprMediaQuery.removeEventListener === 'function') {
        dprMediaQuery.removeEventListener('change', onDprMediaChange);
      } else {
        dprMediaQuery.removeListener(onDprMediaChange);
      }
      dprMediaQuery = null;
    };
    const attachDprMediaWatcher = () => {
      detachDprMediaWatcher();
      if (typeof window.matchMedia !== 'function') return;
      const curDpr = window.devicePixelRatio || 1;
      dprMediaQuery = window.matchMedia(`(resolution: ${curDpr}dppx)`);
      if (typeof dprMediaQuery.addEventListener === 'function') {
        dprMediaQuery.addEventListener('change', onDprMediaChange);
      } else {
        dprMediaQuery.addListener(onDprMediaChange);
      }
    };
    attachDprMediaWatcher();

    // --- Responsive Adaptive 60/28 FPS Frame-Paced Loop with WebGL Context Recovery ---
    let rafId = 0;
    const startTimeMs = performance.now();
    let prevTimeMs = startTimeMs;
    let lastRenderMs = 0;
    let lastShadowRefreshMs = 0;
    let isPageHidden = typeof document !== 'undefined' && document.hidden;
    let isContextLost = false;
    const reusableOwnedHarborIds = new Set<string>();
    const reusableProducingSet = new Set<string>();

    const onVisibilityChange = () => {
      isPageHidden = document.hidden;
      if (!isPageHidden) {
        prevTimeMs = performance.now();
        lastRenderMs = 0;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onWebGLContextLost = (ev: Event) => {
      ev.preventDefault();
      isContextLost = true;
    };
    const onWebGLContextRestored = () => {
      isContextLost = false;
      prevTimeMs = performance.now();
      lastRenderMs = 0;
      upgradeTexturesAnisotropy(scene, maxAnisotropy);
      renderer.shadowMap.needsUpdate = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', onWebGLContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onWebGLContextRestored);

    const clearHoverGhost = () => {
      while (hoverPreviewGroup.children.length > 0) {
        const child = hoverPreviewGroup.children[0];
        hoverPreviewGroup.remove(child);
        if (child === state.activeGhostPiece) {
          disposeHousePiece(child);
        } else {
          child.traverse((obj) => {
            if (obj instanceof THREE.Mesh) obj.geometry.dispose();
          });
        }
      }
      state.activeGhostPiece = null;
      state.renderedGhostKey = null;
    };

    const syncHoverGhost = () => {
      const curProps = latestPropsRef.current;
      const hitKey = state.hoveredHitKey;

      const actorId =
        curProps.game.subPhase === 'special_build' && curProps.game.specialBuildPlayerId
          ? curProps.game.specialBuildPlayerId
          : curProps.game.activePlayerId;
      const actorHouse: HouseId =
        curProps.game.players.find((p) => p.id === actorId)?.house ??
        curProps.game.players[0]?.house ??
        'stark';

      const desiredKey = hitKey
        ? `${hitKey}:${actorHouse}:${curProps.hoveredBuildMode ?? 'auto'}`
        : null;

      if (desiredKey === state.renderedGhostKey) return;
      clearHoverGhost();
      state.renderedGhostKey = desiredKey;
      if (!hitKey) return;

      const [kind, id] = hitKey.split(':');

      if (kind === 'vertex' && curProps.validVertexIds.includes(id)) {
        const vNode = curProps.topology.vertexById[id];
        if (!vNode) return;
        const isCityUpgrade =
          curProps.hoveredBuildMode === 'city' ||
          curProps.game.vertices[id]?.building?.type === 'settlement';

        // Crisp frosted-glass radial halo ring ONLY on the hovered vertex
        const haloMesh = new THREE.Mesh(
          new THREE.RingGeometry(
            isCityUpgrade ? 0.39 : 0.21,
            isCityUpgrade ? 0.48 : 0.28,
            32
          ),
          ghostHaloMat
        );
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.set(vNode.pos.x, 0.036, vNode.pos.z);
        hoverPreviewGroup.add(haloMesh);

        // Translucent frosted-crystal 3D Ghost Preview of the player's actual Great House piece!
        const ghostPiece = isCityUpgrade
          ? createHouseCity(actorHouse)
          : createHouseSettlement(actorHouse);
        ghostPiece.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.material = ghostMaterial;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
        ghostPiece.position.set(vNode.pos.x, 0.04, vNode.pos.z);
        ghostPiece.rotation.y = (vNode.index * 1.0472) % (Math.PI * 2);
        hoverPreviewGroup.add(ghostPiece);
        state.activeGhostPiece = ghostPiece;
      } else if (kind === 'edge' && curProps.validEdgeIds.includes(id)) {
        const eNode = curProps.topology.edgeById[id];
        if (!eNode) return;

        const haloBar = new THREE.Mesh(
          new THREE.PlaneGeometry(1.18, 0.26),
          ghostHaloMat
        );
        haloBar.rotation.x = -Math.PI / 2;
        haloBar.rotation.z = -eNode.angleY;
        haloBar.position.set(eNode.midpoint.x, 0.032, eNode.midpoint.z);
        hoverPreviewGroup.add(haloBar);

        const ghostRoad = createHouseRoad(actorHouse);
        ghostRoad.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.material = ghostMaterial;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
        ghostRoad.position.set(eNode.midpoint.x, 0.035, eNode.midpoint.z);
        ghostRoad.rotation.y = eNode.angleY;
        hoverPreviewGroup.add(ghostRoad);
        state.activeGhostPiece = ghostRoad;
      } else if (kind === 'blocked_vertex') {
        const vNode = curProps.topology.vertexById[id];
        if (!vNode) return;

        // Crisp Venetian rose-red prohibition hover ring clearly signaling CANNOT BUILD HERE
        const blockedHalo = new THREE.Mesh(
          new THREE.RingGeometry(0.22, 0.295, 32),
          ghostBlockedMat
        );
        blockedHalo.rotation.x = -Math.PI / 2;
        blockedHalo.position.set(vNode.pos.x, 0.052, vNode.pos.z);
        hoverPreviewGroup.add(blockedHalo);
      } else if (kind === 'hex' && curProps.validRobberHexIds.includes(id)) {
        const hNode = curProps.topology.hexById[id];
        if (!hNode) return;

        // Quiet frosted glacier-ice perimeter sheen ONLY on the single hovered robber destination hex
        const robberRing = new THREE.Mesh(
          new THREE.RingGeometry(
            curProps.topology.hexRadius * 0.84,
            curProps.topology.hexRadius * 0.94,
            6
          ),
          ghostRobberMat
        );
        robberRing.rotation.x = -Math.PI / 2;
        robberRing.rotation.z = Math.PI / 6;
        robberRing.position.set(hNode.center.x, 0.055, hNode.center.z);
        hoverPreviewGroup.add(robberRing);
      }
    };

    const animate = (nowMs: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (isPageHidden || isContextLost) return;

      const curProps = latestPropsRef.current;

      // Smart Frame Pacing: cap active interaction at <=60fps (15.5ms, guarding 120Hz ProMotion)
      // and pace resting idle board at ~28fps (35ms) so 8-player 37-hex WKWebView GPU stays whisper-cool!
      const bezelSpinning = isGrabbingBezel || Math.abs(bezelVelocity) > 0.002;
      let anyPieceStillSpawning = false;
      for (const b of state.activeBuildings.values()) {
        if (b.spawnProgress < 1) {
          anyPieceStillSpawning = true;
          break;
        }
      }
      if (!anyPieceStillSpawning) {
        for (const r of state.activeRoads.values()) {
          if (r.spawnProgress < 1) {
            anyPieceStillSpawning = true;
            break;
          }
        }
      }
      const hasInteractiveMotion =
        state.cameraAnimating ||
        nightKing.isMoving() ||
        anyPieceStillSpawning ||
        activeOrbs.length > 0 ||
        activeRipples.length > 0 ||
        harborsLayer.hasActiveVfx() ||
        bezelSpinning ||
        nowMs < orbitActiveUntilMs ||
        state.hoveredHitKey !== null;

      const minFrameMs = hasInteractiveMotion ? 15.5 : 35;
      if (lastRenderMs > 0 && nowMs - lastRenderMs < minFrameMs) {
        return;
      }
      lastRenderMs = nowMs;

      const elapsedSec = (nowMs - startTimeMs) * 0.001;
      const dt = Math.min(0.1, Math.max(0.0005, (nowMs - prevTimeMs) * 0.001));
      prevTimeMs = nowMs;

      // 1. Smooth Camera Preset Glide, Turntable Inertia & Cinematic GoT Title-Sequence Orbit
      if (state.cameraAnimating) {
        bezelVelocity = 0;
        const lerpAlpha = 1 - Math.exp(-dt * 5.2);
        camera.position.lerp(state.desiredCamPos, lerpAlpha);
        controls.target.lerp(state.desiredCamTarget, lerpAlpha);
        if (
          camera.position.distanceTo(state.desiredCamPos) < 0.025 &&
          controls.target.distanceTo(state.desiredCamTarget) < 0.02
        ) {
          camera.position.copy(state.desiredCamPos);
          controls.target.copy(state.desiredCamTarget);
          state.cameraAnimating = false;
        }
      } else if (!isGrabbingBezel && Math.abs(bezelVelocity) > 0.002) {
        rotateBoardTurntable(bezelVelocity * dt);
        bezelVelocity *= Math.exp(-3.6 * dt);
        if (Math.abs(bezelVelocity) <= 0.002) {
          bezelVelocity = 0;
        }
      } else if (state.cinematicOrbitActive) {
        state.cinematicAngle += dt * 0.14;
        const radiusXZ = Math.hypot(
          camera.position.x - controls.target.x,
          camera.position.z - controls.target.z
        );
        camera.position.x =
          controls.target.x + Math.sin(state.cinematicAngle) * radiusXZ;
        camera.position.z =
          controls.target.z + Math.cos(state.cinematicAngle) * radiusXZ;
      }

      if (!isGrabbingBezel) {
        controls.update();
      }

      // 2. Narrow Sea Waves, Astrolabe Clockwork & Interactive Westeros Harbors
      const hoveredHarborId = state.hoveredHitKey?.startsWith('harbor:')
        ? state.hoveredHitKey.slice(7)
        : null;
      const viewerId = curProps.game.selfPlayerId ?? curProps.game.activePlayerId;
      reusableOwnedHarborIds.clear();
      for (const h of curProps.game.harbors) {
        if (
          curProps.game.vertices[h.vertexIds[0]]?.building?.ownerId === viewerId ||
          curProps.game.vertices[h.vertexIds[1]]?.building?.ownerId === viewerId
        ) {
          reusableOwnedHarborIds.add(h.id);
        }
      }
      harborsLayer.setInteractionState(hoveredHarborId, reusableOwnedHarborIds);
      oceanAstrolabe.update(elapsedSec);
      harborsLayer.update(elapsedSec, camera, dt);

      // 3. All 19 / 30 / 37 Unique GoT Hex Dioramas
      reusableProducingSet.clear();
      for (let i = 0; i < curProps.producingHexIds.length; i++) {
        reusableProducingSet.add(curProps.producingHexIds[i]);
      }
      for (const [hexId, handle] of state.hexHandles.entries()) {
        handle.update(elapsedSec, {
          isRobbed: curProps.game.robberHexId === hexId,
          isSelected: curProps.selectedHexId === hexId,
          isProducing: reusableProducingSet.has(hexId),
        });
      }

      // 4. Translucent Ice-Jade Night King Statue (Winter Aura + Parabolic Glide)
      const nkWasMoving = nightKing.isMoving();
      nightKing.update(elapsedSec, dt);

      // 5. Smooth Spring Scale-In & Drop Animation on Newly Built Roads / Settlements / Cities
      let anyPieceSpawning = false;
      for (const b of state.activeBuildings.values()) {
        if (b.spawnProgress < 1) {
          anyPieceSpawning = true;
          b.spawnProgress = Math.min(1, b.spawnProgress + dt / 0.44);
          const s = Math.max(0.01, easeOutBack(b.spawnProgress));
          const dropY = (1 - Math.min(1, b.spawnProgress * 1.25)) * 0.52;
          b.group.scale.setScalar(s);
          b.group.position.y = dropY;
        }
      }

      for (const r of state.activeRoads.values()) {
        if (r.spawnProgress < 1) {
          anyPieceSpawning = true;
          r.spawnProgress = Math.min(1, r.spawnProgress + dt / 0.38);
          const s = Math.max(0.01, easeOutBack(r.spawnProgress));
          const dropY = (1 - Math.min(1, r.spawnProgress * 1.3)) * 0.36;
          r.group.scale.setScalar(s);
          r.group.position.y = dropY;
        }
      }

      // Throttled shadow-map refresh only while Night King glides or pieces drop in (~12 Hz)
      if (nkWasMoving || nightKing.isMoving() || anyPieceSpawning) {
        if (nowMs - lastShadowRefreshMs >= 80) {
          renderer.shadowMap.needsUpdate = true;
          lastShadowRefreshMs = nowMs;
        }
      }

      // 6. Quiet Pearl Pins & Frosted-Crystal 3D Hover Ghost Preview
      syncHoverGhost();

      if (state.activeGhostPiece) {
        state.activeGhostPiece.position.y = 0.045 + Math.sin(elapsedSec * 3.4) * 0.018;
      }

      const sharedBreathe = 0.5 + 0.5 * Math.sin(elapsedSec * 2.6);
      const pooled = state.indicatorPool;
      pooled.matVertexRing.opacity = 0.9 * (0.86 + sharedBreathe * 0.14);
      pooled.matVertexBead.opacity = Math.min(1, 0.94 * (0.9 + sharedBreathe * 0.1));
      pooled.matCityRing.opacity = 0.9 * (0.86 + sharedBreathe * 0.14);
      pooled.matCityBead.opacity = Math.min(1, 0.94 * (0.9 + sharedBreathe * 0.1));
      pooled.matEdgeSlot.opacity = 0.88 * (0.86 + sharedBreathe * 0.14);
      pooled.matEdgeCore.opacity = Math.min(1, 0.94 * (0.9 + sharedBreathe * 0.1));

      for (let i = 0; i < state.indicators.length; i++) {
        const ind = state.indicators[i];
        const hitKey =
          ind.kind === 'robber_hex'
            ? `hex:${ind.id}`
            : `${ind.kind}:${ind.id}`;
        const isHovered = state.hoveredHitKey === hitKey;

        if (ind.kind === 'blocked_vertex') {
          // Keep distance-rule crimson ✕ glyphs rock-steady (scale slightly on hover; only valid emerald beacons breathe!)
          ind.visualGroup.visible = ind.baseOpacity > 0.01;
          if (ind.visualGroup.visible) {
            ind.visualGroup.scale.setScalar(isHovered ? 1.14 : 1.0);
          }
        } else {
          // Hide the valid resting beacon underneath the materialized 3D Ghost Preview when hovered
          ind.visualGroup.visible = !isHovered && ind.baseOpacity > 0.01;
          if (ind.visualGroup.visible) {
            const breathe = 0.5 + 0.5 * Math.sin(elapsedSec * 2.6 + i * 0.35);
            ind.visualGroup.scale.setScalar(1 + breathe * 0.075);
          }
        }
      }

      // 7. 3D Gameplay VFX Update (Harbor Trade-Caravan Arcs, Harvest Production Orbs & Ground Ripples)
      for (let i = activeOrbs.length - 1; i >= 0; i--) {
        const orb = activeOrbs[i];
        orb.age += dt;
        if (orb.age < orb.delay) continue;
        const p = (orb.age - orb.delay) / orb.duration;
        if (p >= 1) {
          vfxGroup.remove(orb.mesh);
          vfxGroup.remove(orb.halo);
          orb.mat.dispose();
          orb.haloMat.dispose();
          if (orb.spawnArrivalRipple) {
            spawnGroundRipple(
              orb.to.x,
              0.052,
              orb.to.z,
              orb.colorHex,
              0.16,
              0.68,
              0.46,
              0,
              0.72
            );
          }
          activeOrbs.splice(i, 1);
          continue;
        }
        // Smooth ease-in-out cubic along graceful elevated parabolic arc
        const t = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        const arc = 4 * t * (1 - t) * orb.arcHeight;
        orb.mesh.visible = true;
        orb.halo.visible = true;
        orb.mesh.position.lerpVectors(orb.from, orb.to, t);
        orb.mesh.position.y += arc;
        orb.halo.position.copy(orb.mesh.position);

        const env = Math.sin(p * Math.PI);
        const s = orb.baseScale * (0.55 + 0.65 * env);
        orb.mesh.scale.setScalar(s);
        orb.halo.scale.setScalar(s * (1.2 + 0.25 * Math.sin(elapsedSec * 14)));
        orb.mat.opacity = Math.min(1, env * 1.45);
        orb.haloMat.opacity = Math.min(0.85, env * 0.9);
      }

      for (let i = activeRipples.length - 1; i >= 0; i--) {
        const r = activeRipples[i];
        r.age += dt;
        if (r.age < r.delay) continue;
        const p = (r.age - r.delay) / r.duration;
        if (p >= 1) {
          vfxGroup.remove(r.mesh);
          r.mat.dispose();
          activeRipples.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - p, 2.2);
        r.mesh.scale.setScalar(r.startR + (r.endR - r.startR) * eased);
        const fadeIn = Math.min(1, p * 5);
        r.mat.opacity = fadeIn * (1 - p) * r.maxOpacity;
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('westeros-dpr-change', handleResize);
      detachDprMediaWatcher();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onWebGLContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onWebGLContextRestored);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, true);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', finishBezelGrab);
      window.removeEventListener('pointercancel', finishBezelGrab);
      window.removeEventListener('blur', finishBezelGrab);

      for (const h of state.hexHandles.values()) h.dispose();
      state.hexHandles.clear();

      while (hexHitGroup.children.length > 0) {
        const m = hexHitGroup.children[0] as THREE.Mesh;
        hexHitGroup.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }

      for (const b of state.activeBuildings.values()) disposeHousePiece(b.group);
      state.activeBuildings.clear();

      for (const r of state.activeRoads.values()) disposeHousePiece(r.group);
      state.activeRoads.clear();

      for (const ind of state.indicators) {
        indicatorsGroup.remove(ind.visualGroup);
        hitTargetsGroup.remove(ind.hitMesh);
      }
      state.indicators = [];
      indicatorPool.dispose();

      clearHoverGhost();
      ghostMaterial.dispose();
      ghostHaloMat.dispose();
      ghostBlockedMat.dispose();
      ghostRobberMat.dispose();

      for (const orb of activeOrbs) {
        vfxGroup.remove(orb.mesh);
        vfxGroup.remove(orb.halo);
        orb.mat.dispose();
        orb.haloMat.dispose();
      }
      activeOrbs.length = 0;
      for (const r of activeRipples) {
        vfxGroup.remove(r.mesh);
        r.mat.dispose();
      }
      activeRipples.length = 0;
      sharedVfxOrbGeo.dispose();
      sharedVfxHaloGeo.dispose();
      sharedVfxRingGeo.dispose();

      disposeHousePieceMaterials();
      nightKing.dispose();
      harborsLayer.dispose();
      oceanAstrolabe.dispose();
      controls.dispose();
      envRT.dispose();
      renderer.dispose();

      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, []);

  // =========================================================================
  // 2. SYNC LIGHTING THEME ('citadel-day' vs 'obsidian-night')
  // =========================================================================
  useEffect(() => {
    engineRef.current?.applyTheme(props.lightingTheme);
  }, [props.lightingTheme]);

  // =========================================================================
  // 3. SYNC CAMERA PRESET & INSPECTED HEX TRANSITIONS
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const presetChanged = engine.lastPreset !== props.cameraPreset;
    const topologyChanged = engine.lastTopology !== props.topology;
    engine.lastPreset = props.cameraPreset;
    engine.lastTopology = props.topology;

    // Only glide when preset/topology changes, or when inspecting a new hex in 'inspect' mode
    if (presetChanged || topologyChanged || props.cameraPreset === 'inspect') {
      engine.triggerCameraPreset(
        props.cameraPreset,
        props.topology,
        props.selectedHexId,
        false
      );
    }
  }, [props.cameraPreset, props.selectedHexId, props.topology]);

  // =========================================================================
  // 4. SYNC TOPOLOGY, 19/30/37 HEX DIORAMAS & WESTEROS HARBORS
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const { game, topology } = props;

    // 1. Only update Astrolabe, DPR/Shadow GPU Budget & Shadow Frustum when topology ACTUALLY changes!
    const nextTopologySig = `${topology.mapPreset}:${topology.hexes.length}:${topology.hexRadius.toFixed(3)}:${topology.boardRadius.toFixed(3)}`;
    if (nextTopologySig !== engine.topologySignature) {
      engine.topologySignature = nextTopologySig;
      engine.applyGpuBudgetForTopology(topology);
      engine.oceanAstrolabe.syncTopology(topology);
      engine.updateShadowBounds(topology.boardRadius);
      engine.markShadowsDirty();
    }

    // 2. Only sync Harbors, upgrade harbor anisotropy & refresh shadows when harbor layout ACTUALLY changes!
    const nextHarborsSig =
      `${nextTopologySig}|` +
      game.harbors
        .map((h) => `${h.id}:${h.type}:${h.coastalEdgeId}:${h.vertexIds[0]}:${h.vertexIds[1]}`)
        .join(';');
    if (nextHarborsSig !== engine.harborsSignature) {
      engine.harborsSignature = nextHarborsSig;
      engine.harborsLayer.syncHarbors(game.harbors, topology, 0.0);
      upgradeTexturesAnisotropy(engine.harborsLayer.group, engine.maxAnisotropy);
      engine.markShadowsDirty();
    }

    // 3. Rebuild 3D hex dioramas only when board layout / sceneIds / tokens change (e.g. new game or rematch)
    const nextSig = topology.hexes
      .map((hNode) => {
        const tile = game.hexes[hNode.id];
        return tile
          ? `${tile.id}:${tile.sceneId}:${tile.numberToken ?? 'X'}:${hNode.center.x}:${hNode.center.z}`
          : hNode.id;
      })
      .join('|');

    if (nextSig !== engine.hexSignature) {
      for (const h of engine.hexHandles.values()) {
        engine.hexGroup.remove(h.group);
        h.dispose();
      }
      engine.hexHandles.clear();

      // Rebuild lightweight 19-37 hex invisible hit colliders for O(1) pointer raycasting
      while (engine.hexHitGroup.children.length > 0) {
        const old = engine.hexHitGroup.children[0] as THREE.Mesh;
        engine.hexHitGroup.remove(old);
        old.geometry.dispose();
        (old.material as THREE.Material).dispose();
      }

      engine.hexSignature = nextSig;
      engine.initialPiecesLoaded = false;

      for (const hNode of topology.hexes) {
        const tile = game.hexes[hNode.id];
        if (!tile) continue;
        const handle = createHexDiorama(tile, hNode.center, topology.hexRadius);
        engine.hexGroup.add(handle.group);
        engine.hexHandles.set(tile.id, handle);

        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(
            topology.hexRadius * 0.94,
            topology.hexRadius * 0.94,
            0.35,
            6
          ),
          new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        );
        hitMesh.position.set(hNode.center.x, 0.12, hNode.center.z);
        hitMesh.userData = { hexId: tile.id };
        engine.hexHitGroup.add(hitMesh);
      }

      // Snap Night King immediately to initial robber hex on fresh board creation
      const robberNode = topology.hexById[game.robberHexId];
      if (robberNode) {
        const robberTile = game.hexes[game.robberHexId];
        const zOffset = robberTile?.numberToken ? -0.14 : 0.08;
        engine.nightKing.moveTo(
          new THREE.Vector3(robberNode.center.x, 0.057, robberNode.center.z + zOffset),
          true
        );
      }

      // Apply max hardware anisotropic filtering across all newly created 19/30/37 hex diorama textures
      upgradeTexturesAnisotropy(engine.hexGroup, engine.maxAnisotropy);
      engine.markShadowsDirty();
    }
  }, [props.game.id, props.game.hexes, props.game.harbors, props.topology]);

  // =========================================================================
  // 5. SYNC NIGHT KING ROBBER PARABOLIC GLIDE ON ROBBER MOVE
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const robberNode = props.topology.hexById[props.game.robberHexId];
    if (!robberNode) return;
    const robberTile = props.game.hexes[props.game.robberHexId];
    // Stand cleanly at center-north pocket so foreground Number Token Medallion (+0.455*R) is never occluded
    const zOffset = robberTile?.numberToken ? -0.14 : 0.08;
    engine.nightKing.moveTo(
      new THREE.Vector3(robberNode.center.x, 0.057, robberNode.center.z + zOffset),
      false
    );
    engine.markShadowsDirty();
  }, [props.game.robberHexId, props.topology]);

  // =========================================================================
  // 6. SYNC 8 GREAT HOUSES' ROADS, SETTLEMENTS & CITIES WITH DROP ANIMATION
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const { game, topology } = props;
    const animateDrop = engine.initialPiecesLoaded;
    let piecesChanged = false;

    // --- Sync Vertex Settlements & Cities ---
    const seenVertexIds = new Set<string>();
    for (const vNode of topology.vertices) {
      const vState = game.vertices[vNode.id];
      const b = vState?.building;
      if (!b) continue;

      seenVertexIds.add(vNode.id);
      const nextKey = `${b.house}:${b.type}`;
      const existing = engine.activeBuildings.get(vNode.id);

      if (existing && existing.key === nextKey) {
        continue;
      }

      piecesChanged = true;
      if (existing) {
        engine.piecesGroup.remove(existing.group);
        disposeHousePiece(existing.group);
        engine.activeBuildings.delete(vNode.id);
      }

      const pieceGroup =
        b.type === 'city'
          ? createHouseCity(b.house)
          : createHouseSettlement(b.house);

      pieceGroup.position.set(vNode.pos.x, animateDrop ? 0.52 : 0, vNode.pos.z);
      //Deterministic subtle architectural orientation facing inward/outward cleanly
      pieceGroup.rotation.y = ((vNode.index * 1.0472) % (Math.PI * 2));
      if (animateDrop) {
        pieceGroup.scale.setScalar(0.01);
      }

      engine.piecesGroup.add(pieceGroup);
      engine.activeBuildings.set(vNode.id, {
        key: nextKey,
        house: b.house,
        type: b.type,
        group: pieceGroup,
        spawnProgress: animateDrop ? 0 : 1,
      });

      // Subtle expanding champagne-gold ground ripple when a new Settlement or City drops in!
      if (animateDrop) {
        engine.spawnGroundRipple(
          vNode.pos.x,
          0.045,
          vNode.pos.z,
          b.type === 'city' ? 0xf5dfb0 : 0xddd0b8,
          b.type === 'city' ? 0.3 : 0.2,
          b.type === 'city' ? 1.25 : 0.88,
          0.62,
          0.08,
          0.78
        );
      }
    }

    for (const [vId, existing] of engine.activeBuildings.entries()) {
      if (!seenVertexIds.has(vId)) {
        piecesChanged = true;
        engine.piecesGroup.remove(existing.group);
        disposeHousePiece(existing.group);
        engine.activeBuildings.delete(vId);
      }
    }

    // --- Sync Edge Roads ---
    const seenEdgeIds = new Set<string>();
    for (const eNode of topology.edges) {
      const eState = game.edges[eNode.id];
      const r = eState?.road;
      if (!r) continue;

      seenEdgeIds.add(eNode.id);
      const nextKey = r.house;
      const existing = engine.activeRoads.get(eNode.id);

      if (existing && existing.key === nextKey) {
        continue;
      }

      piecesChanged = true;
      if (existing) {
        engine.piecesGroup.remove(existing.group);
        disposeHousePiece(existing.group);
        engine.activeRoads.delete(eNode.id);
      }

      const roadGroup = createHouseRoad(r.house);
      roadGroup.position.set(
        eNode.midpoint.x,
        animateDrop ? 0.36 : 0,
        eNode.midpoint.z
      );
      roadGroup.rotation.y = eNode.angleY;
      if (animateDrop) {
        roadGroup.scale.setScalar(0.01);
      }

      engine.piecesGroup.add(roadGroup);
      engine.activeRoads.set(eNode.id, {
        key: nextKey,
        house: r.house,
        group: roadGroup,
        spawnProgress: animateDrop ? 0 : 1,
      });

      // Expanding champagne-gold ground ripple when a new Great House Road lands!
      if (animateDrop) {
        engine.spawnGroundRipple(
          eNode.midpoint.x,
          0.042,
          eNode.midpoint.z,
          0xddd0b8,
          0.18,
          0.78,
          0.54,
          0.06,
          0.66
        );
      }
    }

    for (const [eId, existing] of engine.activeRoads.entries()) {
      if (!seenEdgeIds.has(eId)) {
        piecesChanged = true;
        engine.piecesGroup.remove(existing.group);
        disposeHousePiece(existing.group);
        engine.activeRoads.delete(eId);
      }
    }

    engine.initialPiecesLoaded = true;
    if (piecesChanged) {
      upgradeTexturesAnisotropy(engine.piecesGroup, engine.maxAnisotropy);
      engine.markShadowsDirty();
    }
  }, [props.game.vertices, props.game.edges, props.topology]);

  // =========================================================================
  // 8. 3D HARBOR / MARITIME TRADE VFX (SEA RIPPLES + GALLEY SURGE + CARAVAN ARC!)
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    const fx = props.tradeFxTrigger;
    if (!engine || !fx || fx.seq === engine.lastTradeFxSeq) return;
    engine.lastTradeFxSeq = fx.seq;

    const { game, topology } = props;

    // Resolve the trading Harbor (explicit harborId -> player's matching 2:1 -> player's 3:1; otherwise 4:1 inland caravan)
    const ownedHarbors = game.harbors.filter(
      (h) =>
        game.vertices[h.vertexIds[0]]?.building?.ownerId === fx.playerId ||
        game.vertices[h.vertexIds[1]]?.building?.ownerId === fx.playerId
    );
    const chosenHarbor =
      (fx.harborId ? game.harbors.find((h) => h.id === fx.harborId) : null) ??
      ownedHarbors.find((h) => h.type === fx.give) ??
      ownedHarbors.find((h) => h.type === 'generic') ??
      null;

    // Resolve receiving player's Settlement/City (prefer coastal vertex connected to chosenHarbor!)
    let targetVertexId: string | null = null;
    if (chosenHarbor) {
      for (const vid of chosenHarbor.vertexIds) {
        if (game.vertices[vid]?.building?.ownerId === fx.playerId) {
          targetVertexId = vid;
          break;
        }
      }
    }
    if (!targetVertexId) {
      // Inland 4:1 caravan fallback: pick player's grandest City or first Settlement
      for (const v of Object.values(game.vertices)) {
        if (v.building?.ownerId === fx.playerId) {
          targetVertexId = v.id;
          if (v.building.type === 'city') break;
        }
      }
    }

    const targetNode = targetVertexId ? topology.vertexById[targetVertexId] : null;
    const receiveColor = RESOURCE_ORB_COLORS[fx.receive] ?? 0xf5dfb0;

    if (chosenHarbor) {
      engine.harborsLayer.triggerTradeSurge(chosenHarbor.id);
      const fromPos =
        engine.harborsLayer.getHarborAnchorPos(chosenHarbor.id) ??
        new THREE.Vector3(chosenHarbor.oceanPos.x, 0.56, chosenHarbor.oceanPos.z);

      if (targetNode) {
        const toPos = new THREE.Vector3(targetNode.pos.x, 0.42, targetNode.pos.z);
        // Launch 4 trailing champagne-gold & receive-mineral trade-caravan orbs arching from Harbor -> Settlement!
        for (let k = 0; k < 4; k++) {
          const orbColor = k === 3 ? receiveColor : 0xf5dfb0;
          engine.spawnArcOrb(
            fromPos,
            toPos,
            orbColor,
            1.55 + k * 0.12,
            0.84,
            k * 0.09,
            1.05 - k * 0.08,
            k === 0 || k === 3
          );
        }
      }
    } else if (targetNode) {
      // 4:1 Inland Royal Caravan burst around player's stronghold
      engine.spawnGroundRipple(
        targetNode.pos.x,
        0.055,
        targetNode.pos.z,
        0xf5dfb0,
        0.24,
        1.35,
        0.78,
        0,
        0.84
      );
      const skyOrigin = new THREE.Vector3(targetNode.pos.x, 2.2, targetNode.pos.z);
      const toPos = new THREE.Vector3(targetNode.pos.x, 0.42, targetNode.pos.z);
      for (let k = 0; k < 3; k++) {
        engine.spawnArcOrb(
          skyOrigin,
          toPos,
          k === 2 ? receiveColor : 0xf5dfb0,
          0.35,
          0.62,
          k * 0.08,
          0.95,
          k === 2
        );
      }
    }
  }, [props.tradeFxTrigger, props.game.harbors, props.game.vertices, props.topology]);

  // =========================================================================
  // 9. 3D DICE-ROLL HARVEST PRODUCTION ORBS (MINERAL-TINTED ORBS -> STRONGHOLDS!)
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    const burst = props.productionBurst;
    if (!engine || !burst || burst.seq === engine.lastProductionBurstSeq) return;
    engine.lastProductionBurstSeq = burst.seq;

    const { game, topology } = props;
    for (const hexId of burst.hexIds) {
      if (game.robberHexId === hexId) continue;
      const tile = game.hexes[hexId];
      const hNode = topology.hexById[hexId];
      if (!tile || !hNode || !tile.resource) continue;

      const colorHex = RESOURCE_ORB_COLORS[tile.resource];
      const origin = new THREE.Vector3(hNode.center.x, 0.36, hNode.center.z);

      // Subtle mineral shimmer ring rising from the producing hex
      engine.spawnGroundRipple(
        hNode.center.x,
        0.11,
        hNode.center.z,
        colorHex,
        0.32,
        1.48,
        0.72,
        0,
        0.58
      );

      // Emit 1 harvest orb per adjacent Settlement, 2 staggered harvest orbs per adjacent City!
      let stagger = 0;
      for (const vid of hNode.vertexIds) {
        const building = game.vertices[vid]?.building;
        const vNode = topology.vertexById[vid];
        if (!building || !vNode) continue;

        const yieldCount = building.type === 'city' ? 2 : 1;
        const dest = new THREE.Vector3(vNode.pos.x, 0.44, vNode.pos.z);
        for (let c = 0; c < yieldCount; c++) {
          engine.spawnArcOrb(
            origin,
            dest,
            colorHex,
            1.15 + c * 0.25,
            0.76,
            stagger * 0.07 + c * 0.12,
            0.92,
            c === yieldCount - 1
          );
        }
        stagger++;
      }
    }
  }, [props.productionBurst, props.game.hexes, props.game.vertices, props.game.robberHexId, props.topology]);

  // =========================================================================
  // 7. SYNC POOLED HIGH-CONTRAST EMERALD VALID BEACONS & CRIMSON BLOCKED MARKERS (0 BUFFER CHURN!)
  // =========================================================================
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const {
      validVertexIds,
      validEdgeIds,
      validRobberHexIds,
      hoveredBuildMode,
      topology,
      game,
    } = props;

    // Only show placement beacons when actively placing (our Setup turn, Road Building, Night King move, or selected build tool)
    const isActivelyPlacing =
      ((game.phase === 'setup_round_1' || game.phase === 'setup_round_2') &&
        (validVertexIds.length > 0 || validEdgeIds.length > 0)) ||
      game.subPhase === 'road_building_1' ||
      game.subPhase === 'road_building_2' ||
      game.subPhase === 'move_robber' ||
      hoveredBuildMode !== null;

    // Show Catan Distance-Rule crimson ✕ markers ONLY when actively placing a Settlement!
    const isPlacingSettlement =
      hoveredBuildMode === 'settlement' ||
      ((game.phase === 'setup_round_1' || game.phase === 'setup_round_2') &&
        game.setupStep !== 'road' &&
        validVertexIds.length > 0);

    const validVertexSet = new Set(validVertexIds);
    const blockedVertices: Array<{ id: string; reason: BlockedPlacementReason; showGlyph: boolean }> = [];

    if (isPlacingSettlement) {
      const isPlayingSettlementMode =
        game.phase === 'playing' && hoveredBuildMode === 'settlement';

      for (const vNode of topology.vertices) {
        if (validVertexSet.has(vNode.id)) continue;

        if (game.vertices[vNode.id]?.building) {
          // Invisible hit target prevents misclicking an existing settlement from opening the hex inspector
          blockedVertices.push({ id: vNode.id, reason: 'occupied', showGlyph: false });
          continue;
        }

        // Check Catan Distance Rule: 1-edge adjacent to ANY existing Settlement or City
        let adjacentBuilding = false;
        for (let a = 0; a < vNode.adjacentVertexIds.length; a++) {
          if (game.vertices[vNode.adjacentVertexIds[a]]?.building) {
            adjacentBuilding = true;
            break;
          }
        }

        if (adjacentBuilding) {
          blockedVertices.push({ id: vNode.id, reason: 'distance_rule', showGlyph: true });
        } else if (isPlayingSettlementMode) {
          // Unconnected intersection during playing settlement mode: invisible hit target gives 'no_road' feedback!
          blockedVertices.push({ id: vNode.id, reason: 'no_road', showGlyph: false });
        }
      }
    }

    const isDay = props.lightingTheme === 'citadel-day';
    const vertexSig = isActivelyPlacing
      ? validVertexIds
          .map((vId) =>
            hoveredBuildMode === 'city' ||
            game.vertices[vId]?.building?.type === 'settlement'
              ? `${vId}:C`
              : vId
          )
          .join(',')
      : '';
    const blockedSig = isPlacingSettlement
      ? blockedVertices.map((b) => `${b.id}:${b.reason[0]}`).join(',')
      : '';
    const nextIndSig = isActivelyPlacing
      ? `${topology.mapPreset}|${isDay ? 'D' : 'N'}|${hoveredBuildMode ?? 'none'}|V:${vertexSig}|B:${blockedSig}|E:${validEdgeIds.join(',')}|R:${validRobberHexIds.join(',')}`
      : 'OFF';

    if (nextIndSig === engine.indicatorSignature) {
      return;
    }
    engine.indicatorSignature = nextIndSig;

    // Detach previous pooled indicator meshes (geometries & materials stay pooled — ZERO GPU buffer churn!)
    for (const ind of engine.indicators) {
      engine.indicatorsGroup.remove(ind.visualGroup);
      engine.hitTargetsGroup.remove(ind.hitMesh);
    }
    engine.indicators = [];
    // Reset cached hover preview & stale blocked hover tooltip cleanly
    engine.renderedGhostKey = null;
    engine.clearBlockedHover();

    if (!isActivelyPlacing) {
      return;
    }

    const pool = engine.indicatorPool;
    // High-contrast jewel tones clearly legible over BOTH warm beige travertine AND dark sapphire ocean!
    pool.matVertexRing.color.setHex(isDay ? 0x10b981 : 0x34d399);
    pool.matVertexBead.color.setHex(0xecfdf5);
    pool.matCityRing.color.setHex(0x38bdf8);
    pool.matCityBead.color.setHex(0xe0f2fe);
    pool.matEdgeSlot.color.setHex(isDay ? 0x10b981 : 0x34d399);
    pool.matEdgeCore.color.setHex(0xecfdf5);
    pool.matBlockedDisc.color.setHex(0x881337);
    pool.matBlockedRing.color.setHex(0xf43f5e);
    pool.matBlockedCross.color.setHex(isDay ? 0xffe4e6 : 0xfda4af);

    // 1. Valid Vertices: Luminous Emerald-Jade Jewel Beacon (Settlement) or Royal Sapphire Double Halo (City)
    for (const vId of validVertexIds) {
      const vNode = topology.vertexById[vId];
      if (!vNode) continue;

      const isCityUpgrade =
        hoveredBuildMode === 'city' ||
        game.vertices[vId]?.building?.type === 'settlement';

      const visualGroup = new THREE.Group();
      const baseY = isCityUpgrade ? 0.048 : 0.046;
      visualGroup.position.set(vNode.pos.x, baseY, vNode.pos.z);

      if (isCityUpgrade) {
        const cityRing = new THREE.Mesh(pool.geoCityRing, pool.matCityRing);
        visualGroup.add(cityRing);

        const cityBead = new THREE.Mesh(pool.geoCityBead, pool.matCityBead);
        cityBead.position.y = 0.014;
        visualGroup.add(cityBead);
      } else {
        const socketRing = new THREE.Mesh(pool.geoVertexRing, pool.matVertexRing);
        visualGroup.add(socketRing);

        const socketBezel = new THREE.Mesh(pool.geoVertexBezel, pool.matVertexRing);
        socketBezel.position.y = 0.009;
        visualGroup.add(socketBezel);

        const pearlBead = new THREE.Mesh(pool.geoVertexBead, pool.matVertexBead);
        pearlBead.scale.set(1.0, 0.65, 1.0);
        pearlBead.position.y = 0.006;
        visualGroup.add(pearlBead);
      }

      engine.indicatorsGroup.add(visualGroup);

      const hitMesh = new THREE.Mesh(
        isCityUpgrade ? pool.geoCityHit : pool.geoVertexHit,
        pool.matHitInvisible
      );
      hitMesh.position.set(vNode.pos.x, isCityUpgrade ? 0.34 : 0.22, vNode.pos.z);
      hitMesh.userData = { kind: 'vertex', id: vId };
      engine.hitTargetsGroup.add(hitMesh);

      engine.indicators.push({
        id: vId,
        kind: 'vertex',
        visualGroup,
        hitMesh,
        baseY,
        baseOpacity: 0.9,
      });
    }

    // 2. Blocked Settlement Vertices: Pooled Crimson-Rose ✕ Prohibition Glyphs (Distance Rule) + Misclick Guard Colliders
    for (const blk of blockedVertices) {
      const vNode = topology.vertexById[blk.id];
      if (!vNode) continue;

      const visualGroup = new THREE.Group();
      const baseY = 0.045;
      visualGroup.position.set(vNode.pos.x, baseY, vNode.pos.z);

      if (blk.showGlyph) {
        const disc = new THREE.Mesh(pool.geoBlockedDisc, pool.matBlockedDisc);
        visualGroup.add(disc);

        const ring = new THREE.Mesh(pool.geoBlockedRing, pool.matBlockedRing);
        ring.position.y = 0.004;
        visualGroup.add(ring);

        const barA = new THREE.Mesh(pool.geoBlockedCrossBar, pool.matBlockedCross);
        barA.rotation.y = Math.PI / 4;
        barA.position.y = 0.01;
        visualGroup.add(barA);

        const barB = new THREE.Mesh(pool.geoBlockedCrossBar, pool.matBlockedCross);
        barB.rotation.y = -Math.PI / 4;
        barB.position.y = 0.01;
        visualGroup.add(barB);
      } else {
        visualGroup.visible = false;
      }

      engine.indicatorsGroup.add(visualGroup);

      const hitMesh = new THREE.Mesh(pool.geoBlockedHit, pool.matHitInvisible);
      hitMesh.position.set(vNode.pos.x, 0.22, vNode.pos.z);
      hitMesh.userData = { kind: 'blocked_vertex', id: blk.id, reason: blk.reason };
      engine.hitTargetsGroup.add(hitMesh);

      engine.indicators.push({
        id: blk.id,
        kind: 'blocked_vertex',
        reason: blk.reason,
        visualGroup,
        hitMesh,
        baseY,
        baseOpacity: blk.showGlyph ? 0.86 : 0,
      });
    }

    // 3. Valid Edges: Pooled Luminous Emerald-Gold Road-Slot Track Bars
    for (const eId of validEdgeIds) {
      const eNode = topology.edgeById[eId];
      if (!eNode) continue;

      const baseY = 0.038;
      const slotLength = eNode.length * 0.64;

      const visualGroup = new THREE.Group();
      visualGroup.position.set(eNode.midpoint.x, baseY, eNode.midpoint.z);
      visualGroup.rotation.y = eNode.angleY;

      const slotBar = new THREE.Mesh(pool.geoEdgeSlot, pool.matEdgeSlot);
      slotBar.scale.x = slotLength;
      visualGroup.add(slotBar);

      const coreHighlight = new THREE.Mesh(pool.geoEdgeCore, pool.matEdgeCore);
      coreHighlight.scale.x = slotLength * 0.88;
      coreHighlight.position.y = 0.015;
      visualGroup.add(coreHighlight);

      engine.indicatorsGroup.add(visualGroup);

      const hitMesh = new THREE.Mesh(pool.geoEdgeHit, pool.matHitInvisible);
      hitMesh.scale.x = eNode.length * 0.68;
      hitMesh.position.set(eNode.midpoint.x, 0.14, eNode.midpoint.z);
      hitMesh.rotation.y = eNode.angleY;
      hitMesh.userData = { kind: 'edge', id: eId };
      engine.hitTargetsGroup.add(hitMesh);

      engine.indicators.push({
        id: eId,
        kind: 'edge',
        visualGroup,
        hitMesh,
        baseY,
        baseOpacity: 0.88,
      });
    }

    // 4. Valid Night King Robber Hexes: Pooled invisible hex colliders (frosted ice perimeter appears ONLY on hover!)
    const robberScaleXZ = topology.hexRadius * 0.85;
    for (const hId of validRobberHexIds) {
      const hNode = topology.hexById[hId];
      if (!hNode) continue;

      const visualGroup = new THREE.Group();
      visualGroup.visible = false;
      engine.indicatorsGroup.add(visualGroup);

      const hitMesh = new THREE.Mesh(pool.geoRobberHit, pool.matHitInvisible);
      hitMesh.scale.set(robberScaleXZ, 1, robberScaleXZ);
      hitMesh.position.set(hNode.center.x, 0.22, hNode.center.z);
      hitMesh.userData = { kind: 'robber_hex', id: hId };
      engine.hitTargetsGroup.add(hitMesh);

      engine.indicators.push({
        id: hId,
        kind: 'robber_hex',
        visualGroup,
        hitMesh,
        baseY: 0.055,
        baseOpacity: 0,
      });
    }
  }, [
    props.validVertexIds,
    props.validEdgeIds,
    props.validRobberHexIds,
    props.hoveredBuildMode,
    props.topology,
    props.game.phase,
    props.game.subPhase,
    props.game.setupStep,
    props.game.vertices,
    props.lightingTheme,
  ]);

  return (
    <div
      ref={containerRef}
      className="westeros-board-stage"
      data-testid="board-stage"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
      }}
    />
  );
};

export default BoardStage;
