import AppKit
import Metal
import SceneKit
import SwiftUI
import simd

// ============================================================================
// Pure Native Apple Metal / SceneKit 3D Westeros Catan Tabletop Renderer
// - 120Hz Metal-backed SCNView (4x MSAA, on-demand + animated ProMotion pacing)
// - Smooth 360-deg orbit / pan / zoom camera controller + presets
// - All 37 unique GoT Hex Dioramas, 24 House Miniatures, Ice-Jade Night King,
//   9 Concept Sheet 07 Harbor Quays & Ships, Watercolor Mainland Coastlines,
//   Wet-on-Wet Narrow Sea + 8-Point Compass Roses, Per-Hex GPU Micro-Weather,
//   Front-Rim Engraved Bronze Plaques w/ smooth zoom/inspect/Pure-Mode fade,
//   Emerald/Sapphire/Crimson-X placement beacons, Trade & Harvest VFX!
// ============================================================================

public struct WesterosBoardView: NSViewRepresentable {
    public let topology: BoardTopology
    public let game: ClientGameView?
    public let lightingTheme: LightingTheme
    public let cameraPreset: BoardCameraPreset
    public let numberDisplayMode: NumberDisplayMode
    public let selectedHexId: String?
    public let hoveredBuildMode: HoveredBuildMode?
    public let producingHexIds: [String]
    public let tradeFx: TradeFxTrigger?
    public let productionBurst: ProductionBurstEvent?

    public let onSelectHex: ((String?) -> Void)?
    public let onClickVertex: ((String) -> Void)?
    public let onClickBlockedVertex: ((BlockedPlacementEvent) -> Void)?
    public let onClickEdge: ((String) -> Void)?
    public let onClickHarbor: ((HarborSite) -> Void)?

    public init(
        topology: BoardTopology = .standard19,
        game: ClientGameView? = nil,
        lightingTheme: LightingTheme = .citadelDay,
        cameraPreset: BoardCameraPreset = .diorama,
        numberDisplayMode: NumberDisplayMode = .rim,
        selectedHexId: String? = nil,
        hoveredBuildMode: HoveredBuildMode? = nil,
        producingHexIds: [String] = [],
        tradeFx: TradeFxTrigger? = nil,
        productionBurst: ProductionBurstEvent? = nil,
        onSelectHex: ((String?) -> Void)? = nil,
        onClickVertex: ((String) -> Void)? = nil,
        onClickBlockedVertex: ((BlockedPlacementEvent) -> Void)? = nil,
        onClickEdge: ((String) -> Void)? = nil,
        onClickHarbor: ((HarborSite) -> Void)? = nil
    ) {
        self.topology = topology
        self.game = game
        self.lightingTheme = lightingTheme
        self.cameraPreset = cameraPreset
        self.numberDisplayMode = numberDisplayMode
        self.selectedHexId = selectedHexId
        self.hoveredBuildMode = hoveredBuildMode
        self.producingHexIds = producingHexIds
        self.tradeFx = tradeFx
        self.productionBurst = productionBurst
        self.onSelectHex = onSelectHex
        self.onClickVertex = onClickVertex
        self.onClickBlockedVertex = onClickBlockedVertex
        self.onClickEdge = onClickEdge
        self.onClickHarbor = onClickHarbor
    }

    public func makeCoordinator() -> WesterosBoardCoordinator {
        WesterosBoardCoordinator()
    }

    public func makeNSView(context: Context) -> WesterosMetalSCNView {
        let view = WesterosMetalSCNView(frame: NSRect(x: 0, y: 0, width: 1280, height: 800))
        context.coordinator.attach(to: view)
        context.coordinator.sync(with: self)
        return view
    }

    public func updateNSView(_ nsView: WesterosMetalSCNView, context: Context) {
        context.coordinator.sync(with: self)
    }
}

// MARK: - Custom Interactive Metal SCNView (Trackpad/Mouse Orbit, Pan, Zoom, Space Peek)

public final class WesterosMetalSCNView: SCNView {
    weak var boardCoordinator: WesterosBoardCoordinator?

    private var dragStartPoint: NSPoint = .zero
    private var lastDragPoint: NSPoint = .zero
    private var isDragging = false
    private var isPanning = false
    private var trackingAreaRef: NSTrackingArea?

    public override init(frame: NSRect) {
        super.init(frame: frame, options: [
            SCNView.Option.preferredRenderingAPI.rawValue: SCNRenderingAPI.metal.rawValue,
        ])
        self.antialiasingMode = .multisampling4X
        self.rendersContinuously = true
        self.preferredFramesPerSecond = 60
        self.allowsCameraControl = false
        self.autoenablesDefaultLighting = false
        self.backgroundColor = NSColor(srgbRed: 0.239, green: 0.408, blue: 0.502, alpha: 1.0)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) not supported")
    }

    public override var acceptsFirstResponder: Bool { true }

    public override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        syncRetinaBackingScale()
    }

    public override func viewDidChangeBackingProperties() {
        super.viewDidChangeBackingProperties()
        syncRetinaBackingScale()
    }

    private func syncRetinaBackingScale() {
        let scale = max(2.0, window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 2.0)
        layer?.contentsScale = scale
    }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = trackingAreaRef {
            removeTrackingArea(existing)
        }
        let area = NSTrackingArea(
            rect: bounds,
            options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingAreaRef = area
    }

    public override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        let pt = convert(event.locationInWindow, from: nil)
        dragStartPoint = pt
        lastDragPoint = pt
        isDragging = false
        isPanning = event.modifierFlags.contains(.shift) || event.modifierFlags.contains(.option)
    }

    public override func rightMouseDown(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        dragStartPoint = pt
        lastDragPoint = pt
        isDragging = false
        isPanning = true
    }

    public override func mouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let dx = Float(pt.x - lastDragPoint.x)
        let dy = Float(pt.y - lastDragPoint.y)
        lastDragPoint = pt

        if hypot(pt.x - dragStartPoint.x, pt.y - dragStartPoint.y) > 4.5 {
            isDragging = true
        }
        if isPanning {
            boardCoordinator?.panCamera(dx: dx, dy: dy)
        } else {
            boardCoordinator?.orbitCamera(dx: dx, dy: dy)
        }
    }

    public override func rightMouseDragged(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        let dx = Float(pt.x - lastDragPoint.x)
        let dy = Float(pt.y - lastDragPoint.y)
        lastDragPoint = pt
        isDragging = true
        boardCoordinator?.panCamera(dx: dx, dy: dy)
    }

    public override func mouseUp(with event: NSEvent) {
        if !isDragging {
            let pt = convert(event.locationInWindow, from: nil)
            boardCoordinator?.handleClick(at: pt, in: self)
        }
        isDragging = false
        isPanning = false
    }

    public override func mouseMoved(with event: NSEvent) {
        let pt = convert(event.locationInWindow, from: nil)
        boardCoordinator?.handleHover(at: pt, in: self)
    }

    public override func mouseExited(with event: NSEvent) {
        boardCoordinator?.clearHover()
    }

    public override func scrollWheel(with event: NSEvent) {
        if event.modifierFlags.contains(.option) {
            boardCoordinator?.panCamera(dx: Float(event.scrollingDeltaX), dy: Float(-event.scrollingDeltaY))
        } else {
            let delta = event.hasPreciseScrollingDeltas
                ? Float(event.scrollingDeltaY) * 0.045
                : Float(event.scrollingDeltaY) * 0.45
            boardCoordinator?.zoomCamera(delta: delta)
        }
    }

    public override func magnify(with event: NSEvent) {
        boardCoordinator?.zoomCamera(delta: Float(event.magnification) * 14.0)
    }

    public override func keyDown(with event: NSEvent) {
        if event.keyCode == 49 { // Spacebar plaque peek
            boardCoordinator?.setSpacePeek(true)
            return
        }
        super.keyDown(with: event)
    }

    public override func keyUp(with event: NSEvent) {
        if event.keyCode == 49 {
            boardCoordinator?.setSpacePeek(false)
            return
        }
        super.keyUp(with: event)
    }
}

// MARK: - Scene Graph & Frame Loop Coordinator

@MainActor
public final class WesterosBoardCoordinator: NSObject, SCNSceneRendererDelegate {
    private static let hitMaskInteractive: Int = 1 << 2
    private static let hitMaskHex: Int = 1 << 3

    private weak var scnView: WesterosMetalSCNView?
    private let scene = SCNScene()

    // Core Scene Layers
    private let cameraNode = SCNNode()
    private let oceanNode = SCNNode()
    private let skyDomeNode = SCNNode()
    private let coastlineGroup = SCNNode()
    private let hexGroup = SCNNode()
    private let worldConnectionsGroup = SCNNode()
    private let harborsGroup = SCNNode()
    private let piecesGroup = SCNNode()
    private let buildGridGroup = SCNNode()
    private let indicatorsGroup = SCNNode()
    private let vfxGroup = SCNNode()

    // Lights
    private let keyLightNode = SCNNode()
    private let fillLightNode = SCNNode()
    private let rimLightNode = SCNNode()
    private let ambientLightNode = SCNNode()

    // Custom Metal Materials
    private var oceanMaterial: SCNMaterial?
    private var skyMaterial: SCNMaterial?
    private var oceanUniforms = NarrowSeaUniforms()
    private var skyUniforms = SkyDomeUniforms()
    private let weatherSystem = HexWeatherSystem()

    // Tracked Sub-Assemblies
    private struct HexEntry {
        let hexId: String
        let sceneId: SceneId
        let rootNode: SCNNode
        let animatedNodes: [(SCNNode, WCAnimatedPartMeta)]
        let plaque: PlaqueTextureGenerator.PlaqueNodeHandle?
        let selectRing: SCNNode
        let producingRing: SCNNode
        let robbedRing: SCNNode
    }

    private struct PieceEntry {
        let node: SCNNode
        var spawnProgress: Float
        let isRoad: Bool
        let targetY: Float
    }

    private struct HarborEntry {
        let harbor: HarborSite
        let rootNode: SCNNode
        let badgeHolder: SCNNode
        let rotY: Float
        let animatedNodes: [(SCNNode, WCAnimatedPartMeta)]
    }

    private struct IndicatorEntry {
        let kind: String // "vertex", "city", "edge", "blocked_vertex", "robber_hex"
        let id: String
        let reason: BlockedPlacementReason?
        let visualNode: SCNNode
        let revealableNode: SCNNode?
        let baseScale: Float
    }

    private struct ArcOrbVFX {
        let node: SCNNode
        let from: SIMD3<Float>
        let to: SIMD3<Float>
        let arcHeight: Float
        var age: Float
        let delay: Float
        let duration: Float
        let color: NSColor
    }

    private struct RippleVFX {
        let node: SCNNode
        let mat: SCNMaterial
        var age: Float
        let duration: Float
        let startScale: Float
        let endScale: Float
        let maxOpacity: Float
    }

    private var hexEntries: [String: HexEntry] = [:]
    private var perHexDynamicMaterials: [SCNMaterial] = []
    private var harborDynamicMaterials: [SCNMaterial] = []
    private var worldConnectionsDynamicMaterials: [SCNMaterial] = []
    private var currentHexFieldProp: SCNMaterialProperty?
    private var currentHexCount: Float = 0
    private var harborEntries: [HarborEntry] = []
    private var buildingEntries: [String: PieceEntry] = [:]
    private var roadEntries: [String: PieceEntry] = [:]
    private var indicatorEntries: [IndicatorEntry] = []
    private var arcOrbs: [ArcOrbVFX] = []
    private var ripples: [RippleVFX] = []

    // Night King Robber Statue
    private var nightKingNode: SCNNode?
    private var nightKingFrom = SIMD3<Float>(0, 0.25, 0)
    private var nightKingTo = SIMD3<Float>(0, 0.25, 0)
    private var nightKingGlide: Float = 1.0
    private var nightKingHexId: String?

    // Signatures preventing redundant scene rebuilds
    private var currentPresetSignature: MapPresetId?
    private var currentHexSignature: String = ""
    private var currentHarborsSignature: String = ""
    private var currentWorldConnectionsSignature: String = ""
    private var currentIndicatorsSignature: String = ""
    private var currentTheme: LightingTheme = .citadelDay
    private var lastCameraPreset: BoardCameraPreset = .diorama
    private var lastSelectedHexId: String?
    private var lastTradeFxSeq: Int = -1
    private var lastBurstSeq: Int = -1
    private var initialPiecesLoaded = false

    // Latest SwiftUI Props Snapshot
    private var props: WesterosBoardView?

    // Smooth Damped Spherical Orbit Camera State
    private var camTarget = SIMD3<Float>(0, 0, 1.2)
    private var camDesiredTarget = SIMD3<Float>(0, 0, 1.2)
    private var camYaw: Float = 0.0
    private var camDesiredYaw: Float = 0.0
    private var camPitch: Float = 0.88 // ~50 deg above horizon
    private var camDesiredPitch: Float = 0.88
    private var camDistance: Float = 24.5
    private var camDesiredDistance: Float = 24.5
    private var userHasOrbited = false

    private final class FrameGate: @unchecked Sendable {
        private let lock = NSLock()
        private var pending = false

        func tryAcquire() -> Bool {
            lock.lock()
            defer { lock.unlock() }
            if pending { return false }
            pending = true
            return true
        }

        func release() {
            lock.lock()
            pending = false
            lock.unlock()
        }
    }

    // Hover & Spacebar Peek
    private var hoveredHexId: String?
    private var hoveredBlockedVertexId: String?
    private var spacePeekActive = false
    private var harborBadgeOpacity: Float = 1.0
    private var lastFrameTime: TimeInterval = 0
    private var elapsedSec: Float = 0
    private let frameGate = FrameGate()

    public override init() {
        super.init()
        setupSceneGraph()
    }

    public func attach(to view: WesterosMetalSCNView) {
        scnView = view
        view.boardCoordinator = self
        view.scene = scene
        view.pointOfView = cameraNode
        view.delegate = self
    }

    // MARK: - Initial Scene Graph & Studio Lighting

    private func setupSceneGraph() {
        scene.rootNode.addChildNode(skyDomeNode)
        scene.rootNode.addChildNode(oceanNode)
        scene.rootNode.addChildNode(coastlineGroup)
        scene.rootNode.addChildNode(hexGroup)
        scene.rootNode.addChildNode(worldConnectionsGroup)
        scene.rootNode.addChildNode(harborsGroup)
        scene.rootNode.addChildNode(piecesGroup)
        scene.rootNode.addChildNode(buildGridGroup)
        scene.rootNode.addChildNode(indicatorsGroup)
        scene.rootNode.addChildNode(vfxGroup)

        // Camera (40 deg FOV + Silky v16 AgX Watercolor Calibration + Gentle Apple Silicon Metal SSAO!)
        let camera = SCNCamera()
        camera.fieldOfView = 40.0
        camera.zNear = 0.25
        camera.zFar = 360.0
        camera.wantsHDR = true
        camera.wantsExposureAdaptation = false
        camera.exposureOffset = -0.10
        camera.saturation = 0.94
        camera.contrast = -0.04
        camera.bloomIntensity = 0.04
        camera.bloomThreshold = 1.12
        camera.bloomBlurRadius = 5.0
        // Gentle Hardware Metal SSAO (0.22): soft storybook crevice depth with ZERO muddy dark rings!
        camera.screenSpaceAmbientOcclusionIntensity = 0.22
        camera.screenSpaceAmbientOcclusionRadius = 0.30
        camera.screenSpaceAmbientOcclusionBias = 0.045
        camera.screenSpaceAmbientOcclusionDepthThreshold = 0.20
        camera.screenSpaceAmbientOcclusionNormalThreshold = 0.40
        cameraNode.camera = camera
        scene.rootNode.addChildNode(cameraNode)

        // 1. Key Sun / Moon Directional Light with Apple Silicon 4096x4096 Airy Dorfromantik Soft Shadows
        let keyLight = SCNLight()
        keyLight.type = .directional
        keyLight.color = NSColor(srgbRed: 1.0, green: 0.96, blue: 0.87, alpha: 1.0)
        keyLight.intensity = 1360
        keyLight.castsShadow = true
        keyLight.shadowMode = .deferred
        keyLight.shadowMapSize = CGSize(width: 4096, height: 4096)
        keyLight.shadowSampleCount = 16
        keyLight.shadowRadius = 2.8
        keyLight.shadowBias = 0.0014
        keyLight.shadowColor = NSColor(srgbRed: 0.22, green: 0.33, blue: 0.48, alpha: 0.38)
        keyLight.orthographicScale = 12.2
        keyLight.zNear = 2
        keyLight.zFar = 74
        keyLightNode.light = keyLight
        keyLightNode.position = SCNVector3(22, 21.5, 13.5)
        keyLightNode.look(at: SCNVector3(0, 0, 0))
        scene.rootNode.addChildNode(keyLightNode)

        // 2. Cool Cerulean Sky Fill Light (keeps shaded sides airy pastel slate-blue, never black!)
        let fillLight = SCNLight()
        fillLight.type = .directional
        fillLight.color = NSColor(srgbRed: 0.72, green: 0.85, blue: 0.98, alpha: 1.0)
        fillLight.intensity = 450
        fillLightNode.light = fillLight
        fillLightNode.position = SCNVector3(-18, 16, -12)
        fillLightNode.look(at: SCNVector3(0, 0, 0))
        scene.rootNode.addChildNode(fillLightNode)

        // 3. Soft Warm Rim Bounce Light
        let rimLight = SCNLight()
        rimLight.type = .directional
        rimLight.color = NSColor(srgbRed: 0.98, green: 0.93, blue: 0.84, alpha: 1.0)
        rimLight.intensity = 220
        rimLightNode.light = rimLight
        rimLightNode.position = SCNVector3(0, 12, -24)
        rimLightNode.look(at: SCNVector3(0, 0, 0))
        scene.rootNode.addChildNode(rimLightNode)

        // 4. Airy Sunlit Sky Ambient Light (matches v16 silky pastel watercolor clarity)
        let ambLight = SCNLight()
        ambLight.type = .ambient
        ambLight.color = NSColor(srgbRed: 0.78, green: 0.87, blue: 0.96, alpha: 1.0)
        ambLight.intensity = 560
        ambientLightNode.light = ambLight
        scene.rootNode.addChildNode(ambientLightNode)

        // 5. Narrow Sea Watercolor Cartographic Ocean Plane (Native SceneKit Metal Fragment Modifier)
        let oceanPlane = SCNPlane(width: 280, height: 280)
        oceanPlane.widthSegmentCount = 16
        oceanPlane.heightSegmentCount = 16
        let oceanMat = SCNMaterial()
        oceanMat.lightingModel = .constant
        oceanMat.diffuse.contents = NSColor(srgbRed: 0.333, green: 0.525, blue: 0.624, alpha: 1.0)
        oceanMat.shaderModifiers = [.fragment: WatercolorShaderModifiers.oceanFragmentModifier]
        oceanMat.setValue(NSNumber(value: Float(9.6)), forKey: "uCoastRadius")
        oceanMat.setValue(NSNumber(value: Float(11.45)), forKey: "uBoardOuterRadius")
        oceanMat.setValue(NSNumber(value: Float(0.0)), forKey: "uPaintNight")
        oceanMat.writesToDepthBuffer = true
        oceanMat.isDoubleSided = true
        oceanPlane.materials = [oceanMat]
        oceanMaterial = oceanMat
        oceanNode.geometry = oceanPlane
        oceanNode.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
        oceanNode.position = SCNVector3(0, -0.125, 0)
        oceanNode.castsShadow = false
        oceanNode.categoryBitMask = 1

        // 6. Atmospheric Coastal Horizon Sky Dome (Native SceneKit Metal Fragment Modifier)
        let skySphere = SCNSphere(radius: 156)
        skySphere.segmentCount = 24
        let skyMat = SCNMaterial()
        skyMat.lightingModel = .constant
        skyMat.diffuse.contents = NSColor(srgbRed: 0.239, green: 0.408, blue: 0.502, alpha: 1.0)
        skyMat.shaderModifiers = [.fragment: WatercolorShaderModifiers.skyDomeFragmentModifier]
        skyMat.setValue(NSNumber(value: Float(0.0)), forKey: "uPaintNight")
        skyMat.cullMode = .front
        skyMat.writesToDepthBuffer = false
        skySphere.materials = [skyMat]
        skyMaterial = skyMat
        skyDomeNode.geometry = skySphere
        skyDomeNode.castsShadow = false
        skyDomeNode.renderingOrder = -10
        skyDomeNode.categoryBitMask = 1

        // 7. Load Ice-Jade Night King Statue (initially hidden until placed on robber hex)
        if let nkAsset = try? WCMeshLoader.shared.loadNightKing() {
            let nk = nkAsset.rootNode
            nk.name = "NightKingRobber"
            nk.isHidden = true
            nk.categoryBitMask = 1
            piecesGroup.addChildNode(nk)
            nightKingNode = nk
        }

        applyTheme(.citadelDay)
        updateCameraTransform()
    }

    // MARK: - Sync From SwiftUI Props

    public func sync(with newProps: WesterosBoardView) {
        let oldProps = props
        props = newProps

        if newProps.lightingTheme != currentTheme {
            applyTheme(newProps.lightingTheme)
        }

        let topology = newProps.topology
        let outerR = computeOuterRadius(topology)

        // 1. Coastline & Ocean Scale per Map Preset
        if currentPresetSignature != topology.mapPreset {
            currentPresetSignature = topology.mapPreset
            syncCoastlines(preset: topology.mapPreset, topology: topology, outerR: outerR)
            // Tightly-fitted Dorfromantik 4096x4096 soft shadow frustum per map scale (12.2 / 15.2 / 17.5)!
            let tightOrtho: CGFloat = {
                switch topology.mapPreset {
                case .standard19: return 12.2
                case .extended30: return 15.2
                case .grand37: return 17.5
                }
            }()
            keyLightNode.light?.orthographicScale = tightOrtho
            keyLightNode.light?.shadowMapSize = CGSize(width: 4096, height: 4096)
            if !userHasOrbited {
                applyCameraPreset(newProps.cameraPreset, topology: topology, selectedHexId: newProps.selectedHexId, immediate: oldProps == nil)
            }
        }

        // 2. Hex Dioramas (either live game tiles OR scenic Lobby Showcase tiles when game == nil)
        let resolvedTiles = resolveHexTiles(topology: topology, game: newProps.game)
        let hexSig = resolvedTiles.map { "\($0.id):\($0.sceneId.rawValue):\($0.numberToken ?? 0)" }.joined(separator: "|")
        if hexSig != currentHexSignature {
            currentHexSignature = hexSig
            rebuildHexDioramas(tiles: resolvedTiles, topology: topology)
        }

        // 3. Harbors (rebuilt whenever harbors OR host coastal hex biomes change so HarborLandwardTerrace binds the live Global Voronoi Field!)
        let resolvedHarbors = resolveHarbors(topology: topology, game: newProps.game)
        let harborSig = "\(hexSig)#" + resolvedHarbors.map { "\($0.id):\($0.type.rawValue):\($0.portId.rawValue)" }.joined(separator: "|")
        if harborSig != currentHarborsSignature {
            currentHarborsSignature = harborSig
            rebuildHarbors(harbors: resolvedHarbors, tiles: resolvedTiles, topology: topology)
        }

        // 3B. Concept Sheet 08 6-Way Seamless World Connections (Watertight Organic Coastlines, Golden Crescent Cove Beaches,
        //     Translucent Jade Shoals, Offshore Sea-Stacks, Continuous Cross-Hex Rivers/Deltas, Horse-Gate & Harbor Access Roads,
        //     Woodland Canopy Bridges, Mountain Ridge Spurs & Pastoral Hedgerows!)
        let worldConnSig = "\(topology.mapPreset.rawValue)#\(hexSig)#\(harborSig)"
        if worldConnSig != currentWorldConnectionsSignature {
            currentWorldConnectionsSignature = worldConnSig
            rebuildWorldConnections(tiles: resolvedTiles, harbors: resolvedHarbors, topology: topology)
        }

        // 4. Placed Pieces (Roads, Settlements, Cities) & Night King Robber
        syncPiecesAndRobber(game: newProps.game, topology: topology)

        // 5. Interactive Placement Beacons (Valid Settlements / Cities / Roads / Blocked Distance-Rule X)
        syncPlacementIndicators(
            game: newProps.game,
            topology: topology,
            hoveredBuildMode: newProps.hoveredBuildMode
        )

        // 6. Camera Preset & Selected Hex Transitions
        if newProps.cameraPreset != lastCameraPreset ||
            (newProps.cameraPreset == .inspect && newProps.selectedHexId != lastSelectedHexId) {
            lastCameraPreset = newProps.cameraPreset
            lastSelectedHexId = newProps.selectedHexId
            userHasOrbited = false
            applyCameraPreset(newProps.cameraPreset, topology: topology, selectedHexId: newProps.selectedHexId, immediate: false)
        }

        // 7. One-Shot VFX Events (Trade Caravan Arcs & Resource Production Orbs)
        if let tfx = newProps.tradeFx, tfx.seq != lastTradeFxSeq {
            lastTradeFxSeq = tfx.seq
            triggerTradeVFX(tfx, topology: topology, game: newProps.game)
        }
        if let burst = newProps.productionBurst, burst.seq != lastBurstSeq {
            lastBurstSeq = burst.seq
            triggerProductionBurstVFX(burst, topology: topology, game: newProps.game)
        }
    }

    // MARK: - Day / Night Lighting Theme

    private func applyTheme(_ theme: LightingTheme) {
        currentTheme = theme
        let isNight = (theme == .obsidianNight)
        WCMeshLoader.shared.setLightingTheme(theme)
        weatherSystem.setLightingTheme(theme)

        if isNight {
            let nightBg = NSColor(srgbRed: 0.063, green: 0.125, blue: 0.212, alpha: 1.0)
            scnView?.backgroundColor = nightBg
            scene.background.contents = nightBg
            cameraNode.camera?.bloomIntensity = 0.12
            cameraNode.camera?.exposureOffset = -0.06
            keyLightNode.light?.color = NSColor(srgbRed: 0.72, green: 0.84, blue: 1.0, alpha: 1.0)
            keyLightNode.light?.intensity = 960
            keyLightNode.light?.shadowColor = NSColor(srgbRed: 0.05, green: 0.10, blue: 0.20, alpha: 0.48)
            keyLightNode.position = SCNVector3(-18, 22, 16)
            keyLightNode.look(at: SCNVector3(0, 0, 0))
            fillLightNode.light?.color = NSColor(srgbRed: 0.44, green: 0.58, blue: 0.82, alpha: 1.0)
            fillLightNode.light?.intensity = 360
            ambientLightNode.light?.color = NSColor(srgbRed: 0.32, green: 0.44, blue: 0.64, alpha: 1.0)
            ambientLightNode.light?.intensity = 380
        } else {
            let dayBg = NSColor(srgbRed: 0.30, green: 0.48, blue: 0.58, alpha: 1.0)
            scnView?.backgroundColor = dayBg
            scene.background.contents = dayBg
            cameraNode.camera?.bloomIntensity = 0.04
            cameraNode.camera?.exposureOffset = -0.10
            keyLightNode.light?.color = NSColor(srgbRed: 1.0, green: 0.96, blue: 0.87, alpha: 1.0)
            keyLightNode.light?.intensity = 1360
            keyLightNode.light?.shadowColor = NSColor(srgbRed: 0.22, green: 0.33, blue: 0.48, alpha: 0.38)
            keyLightNode.position = SCNVector3(22, 21.5, 13.5)
            keyLightNode.look(at: SCNVector3(0, 0, 0))
            fillLightNode.light?.color = NSColor(srgbRed: 0.72, green: 0.85, blue: 0.98, alpha: 1.0)
            fillLightNode.light?.intensity = 450
            ambientLightNode.light?.color = NSColor(srgbRed: 0.78, green: 0.87, blue: 0.96, alpha: 1.0)
            ambientLightNode.light?.intensity = 560
        }

        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))
        oceanMaterial?.setValue(nightVal, forKey: "uPaintNight")
        skyMaterial?.setValue(nightVal, forKey: "uPaintNight")
        for mat in perHexDynamicMaterials {
            mat.setValue(nightVal, forKey: "uPaintNight")
        }
        for mat in harborDynamicMaterials {
            mat.setValue(nightVal, forKey: "uPaintNight")
        }
        for mat in worldConnectionsDynamicMaterials {
            mat.setValue(nightVal, forKey: "uPaintNight")
        }
    }

    // MARK: - Coastlines, Hex Dioramas & Harbors Builders

    private func computeOuterRadius(_ topology: BoardTopology) -> Float {
        var maxR: Double = topology.boardRadius
        for h in topology.harborSlots {
            let d = hypot(h.oceanPos.x, h.oceanPos.z) + 1.3
            if d > maxR { maxR = d }
        }
        return Float(maxR)
    }

    private func syncCoastlines(preset: MapPresetId, topology: BoardTopology, outerR: Float) {
        coastlineGroup.childNodes.forEach { $0.removeFromParentNode() }
        if let coastAsset = try? WCMeshLoader.shared.loadCoastline(preset: preset) {
            coastAsset.rootNode.categoryBitMask = 1
            coastlineGroup.addChildNode(coastAsset.rootNode)
        }
        oceanMaterial?.setValue(NSNumber(value: Float(topology.boardRadius)), forKey: "uCoastRadius")
        oceanMaterial?.setValue(NSNumber(value: outerR), forKey: "uBoardOuterRadius")
    }

    private func resolveHexTiles(topology: BoardTopology, game: ClientGameView?) -> [HexTile] {
        if let game {
            return game.hexOrder.compactMap { game.hexes[$0] }
        }
        // Scenic Lobby Showcase: populate all unique GoT dioramas deterministically!
        let allScenes = SceneId.core19 + SceneId.expansion18
        let tokens = topology.mapPreset.config.numberTokens
        var tokenIdx = 0
        return topology.hexes.enumerated().map { idx, node in
            let sceneId = allScenes[idx % allScenes.count]
            let terrain = sceneId.terrain
            let num: Int? = terrain == .desert ? nil : tokens[tokenIdx % max(1, tokens.count)]
            if terrain != .desert { tokenIdx += 1 }
            return HexTile(
                id: node.id,
                q: node.q,
                r: node.r,
                terrain: terrain,
                resource: terrain.resource,
                sceneId: sceneId,
                numberToken: num,
                tokenLetter: idx < CatanRules.tokenLetters.count ? CatanRules.tokenLetters[idx] : nil,
                pips: CatanRules.pips(for: num),
                hasRobber: terrain == .desert
            )
        }
    }

    private func rebuildHexDioramas(tiles: [HexTile], topology: BoardTopology) {
        hexGroup.childNodes.forEach { $0.removeFromParentNode() }
        hexEntries.removeAll()
        perHexDynamicMaterials.removeAll()
        weatherSystem.resetTrackedMaterials()
        rebuildBuildGridOverlay(topology: topology)

        let device = scnView?.device ?? MTLCreateSystemDefaultDevice()

        // Encode ALL active hexes (<= 37) into a single global 64x2 RGBA32Float Metal texture for the
        // Dorfromantik World-Space Domain-Warped Voronoi Biome Field (0.000% visible 60° hex borders!)
        var fieldPos: [SIMD4<Float>] = []
        var fieldCol: [SIMD4<Float>] = []
        fieldPos.reserveCapacity(tiles.count)
        fieldCol.reserveCapacity(tiles.count)
        for t in tiles {
            guard let ht = topology.hexById[t.id] else { continue }
            let srgb = Self.groundColorRGB(for: t.sceneId)
            let lin = Self.srgbToLinearRGB(srgb)
            let bCode = Self.biomeShaderCode(terrain: t.terrain, sceneId: t.sceneId)
            fieldPos.append(SIMD4(Float(ht.center.x), Float(ht.center.z), bCode, Float(topology.hexRadius)))
            fieldCol.append(SIMD4(lin.x, lin.y, lin.z, 1.0))
        }
        let hexFieldProp = GlobalHexFieldTexture.shared.makeProperty(
            positions: fieldPos,
            linearColors: fieldCol,
            device: device
        ) ?? GlobalHexFieldTexture.shared.fallbackProperty(device: device)
        currentHexFieldProp = hexFieldProp
        currentHexCount = Float(fieldPos.count)
        let hexCountVal = NSNumber(value: currentHexCount)

        for tile in tiles {
            guard let topoHex = topology.hexById[tile.id] else { continue }
            let holder = SCNNode()
            holder.name = "HexHolder_\(tile.id)"
            holder.position = SCNVector3(Float(topoHex.center.x), 0, Float(topoHex.center.z))

            let selfGroundLin = Self.srgbToLinearRGB(Self.groundColorRGB(for: tile.sceneId))

            var animBindings: [(SCNNode, WCAnimatedPartMeta)] = []
            if let asset = try? WCMeshLoader.shared.loadHexDiorama(sceneId: tile.sceneId) {
                asset.rootNode.categoryBitMask = Self.hitMaskHex
                asset.rootNode.enumerateChildNodes { child, _ in
                    child.categoryBitMask = Self.hitMaskHex
                    // Bind global 37-hex domain-warped Voronoi biome field onto terrain submeshes
                    if let geo = child.geometry,
                       let origMat = geo.firstMaterial,
                       let frag = origMat.shaderModifiers?[.fragment],
                       frag.contains("uHexFieldTex") {
                        let instMat = origMat.copy() as! SCNMaterial
                        instMat.setValue(hexCountVal, forKey: "uHexCount")
                        instMat.setValue(
                            NSValue(scnVector4: SCNVector4(
                                CGFloat(topoHex.center.x),
                                CGFloat(topoHex.center.z),
                                CGFloat(topology.hexRadius),
                                1.0
                            )),
                            forKey: "uHexCenterRadius"
                        )
                        instMat.setValue(
                            NSValue(scnVector4: SCNVector4(
                                CGFloat(selfGroundLin.x),
                                CGFloat(selfGroundLin.y),
                                CGFloat(selfGroundLin.z),
                                1.0
                            )),
                            forKey: "uSelfGroundCol"
                        )
                        if let hexFieldProp {
                            instMat.setValue(hexFieldProp, forKey: "uHexFieldTex")
                        }
                        instMat.setValue(NSNumber(value: currentTheme == .obsidianNight ? Float(1.0) : Float(0.0)), forKey: "uPaintNight")
                        perHexDynamicMaterials.append(instMat)
                        geo.materials = [instMat]
                        // Tiny 0.35% XZ overlap eliminates 1-ULP MSAA subpixel hairlines along shared interior hex edges!
                        child.scale = SCNVector3(1.0035, 1.0, 1.0035)
                    }
                }
                holder.addChildNode(asset.rootNode)
                for meta in asset.animatedParts {
                    if let sub = asset.rootNode.childNode(withName: meta.nodeName, recursively: true) {
                        animBindings.append((sub, meta))
                    }
                }
            }

            // Invisible Hex Hit Cylinder for crisp instant hex picking
            let hitCyl = SCNCylinder(radius: CGFloat(topology.hexRadius * 0.86), height: 0.14)
            let hitMat = SCNMaterial()
            hitMat.diffuse.contents = NSColor.clear
            hitMat.writesToDepthBuffer = false
            hitCyl.materials = [hitMat]
            let hitNode = SCNNode(geometry: hitCyl)
            hitNode.name = "hit:hex:\(tile.id)"
            hitNode.position = SCNVector3(0, 0.08, 0)
            hitNode.categoryBitMask = Self.hitMaskHex
            hitNode.castsShadow = false
            holder.addChildNode(hitNode)

            // Front-Rim Engraved Antique-Bronze Number Plaque
            var plaqueHandle: PlaqueTextureGenerator.PlaqueNodeHandle?
            if let num = tile.numberToken {
                let p = PlaqueTextureGenerator.shared.makeFrontRimPlaque(
                    hexId: tile.id,
                    numberToken: num,
                    pips: tile.pips,
                    resource: tile.resource,
                    tokenLetter: tile.tokenLetter,
                    hexRadius: topology.hexRadius
                )
                p.rootNode.categoryBitMask = 1
                holder.addChildNode(p.rootNode)
                plaqueHandle = p
            }

            // Per-Hex Localized GPU Micro-Weather
            if let weatherNode = weatherSystem.makeWeatherNode(
                hexId: tile.id,
                sceneId: tile.sceneId,
                hexRadius: topology.hexRadius,
                device: device
            ) {
                holder.addChildNode(weatherNode)
            }

            // Soft elevated Selection, Producing, and Robbed Rim Halo Rings (ultra-subtle golden aura, zero rigid hex border!)
            let selectRing = makeHexHaloRing(radius: Float(topology.hexRadius * 0.92), pipeRadius: 0.011, color: NSColor(srgbRed: 0.92, green: 0.80, blue: 0.46, alpha: 1.0), opacity: 0.32, y: 0.094)
            let producingRing = makeHexHaloRing(radius: Float(topology.hexRadius * 0.90), pipeRadius: 0.011, color: NSColor(srgbRed: 0.96, green: 0.84, blue: 0.48, alpha: 1.0), opacity: 0.34, y: 0.096)
            let robbedRing = makeHexHaloRing(radius: Float(topology.hexRadius * 0.90), pipeRadius: 0.014, color: NSColor(srgbRed: 0.56, green: 0.80, blue: 0.94, alpha: 1.0), opacity: 0.38, y: 0.098)
            holder.addChildNode(selectRing)
            holder.addChildNode(producingRing)
            holder.addChildNode(robbedRing)

            hexGroup.addChildNode(holder)
            hexEntries[tile.id] = HexEntry(
                hexId: tile.id,
                sceneId: tile.sceneId,
                rootNode: holder,
                animatedNodes: animBindings,
                plaque: plaqueHandle,
                selectRing: selectRing,
                producingRing: producingRing,
                robbedRing: robbedRing
            )
        }
    }

    private func makeHexHaloRing(radius: Float, pipeRadius: CGFloat = 0.018, color: NSColor, opacity: CGFloat = 0.65, y: Float = 0.094) -> SCNNode {
        let torus = SCNTorus(ringRadius: CGFloat(radius), pipeRadius: pipeRadius)
        torus.ringSegmentCount = 96
        torus.pipeSegmentCount = 12
        let mat = SCNMaterial()
        mat.lightingModel = .constant
        mat.diffuse.contents = color
        mat.transparency = opacity
        mat.blendMode = .alpha
        mat.writesToDepthBuffer = false
        mat.readsFromDepthBuffer = true
        torus.materials = [mat]
        let node = SCNNode(geometry: torus)
        node.position = SCNVector3(0, y, 0)
        node.isHidden = true
        node.castsShadow = false
        node.renderingOrder = 14
        node.categoryBitMask = 1
        return node
    }

    // MARK: - Dorfromantik Harmonized Continent Ground Colors, Biome Codes & Build Guidelines

    private static func srgbToLinear(_ c: Float) -> Float {
        let v = max(0, min(1, c))
        return v <= 0.04045 ? (v / 12.92) : pow((v + 0.055) / 1.055, 2.4)
    }

    private static func srgbToLinearRGB(_ v: SIMD3<Float>) -> SIMD3<Float> {
        SIMD3(srgbToLinear(v.x), srgbToLinear(v.y), srgbToLinear(v.z))
    }

    private static func biomeShaderCode(terrain: TerrainType, sceneId: SceneId) -> Float {
        switch sceneId {
        case .landsOfAlwaysWinter, .hauntedForest, .theWallCastleBlack:
            return 6.0
        case .redWasteVaesTolorro:
            return 7.0
        case .kingswoodHunt:
            return 1.0
        default:
            break
        }
        switch terrain {
        case .forest: return 0.0
        case .pasture: return 2.0
        case .fields: return 3.0
        case .hills: return 4.0
        case .mountains: return 5.0
        case .desert: return 6.0
        }
    }

    /// Concept Sheet 08 Unified Sunlit Olive-Sage Continental Meadow Fabric (#420/#423):
    /// Kills "19 separate colored sticker blobs"! ~85% of the entire island ground flows as ONE cohesive
    /// sunlit olive-sage / warm meadow-gold continent (#8FA65E <-> #A3B86A <-> #B5B96F <-> #B8AC79 <-> #9EA97E),
    /// while localized clay/frost/moss earth emerges gently ONLY directly beneath core 3D landmarks (r < 0.56 R)!
    private static func groundColorRGB(for sceneId: SceneId) -> SIMD3<Float> {
        func rgb(_ hex: UInt32) -> SIMD3<Float> {
            SIMD3(
                Float((hex >> 16) & 0xFF) / 255.0,
                Float((hex >> 8) & 0xFF) / 255.0,
                Float(hex & 0xFF) / 255.0
            )
        }
        switch sceneId {
        // Forests -> Rich mossy olive-sage (#8FA65E)
        case .wolfswoodGodswood, .deepwoodMotte, .rainwoodStormlands, .isleOfFaces:
            return rgb(0x8FA65E)
        case .kingswoodHunt, .whisperingWood:
            return rgb(0x9BAA5E) // Warm sunlit autumn-olive meadow
        case .hauntedForest:
            return rgb(0xA6B89E) // Soft cool-sage northern forest (snow localized to trees & ringfort!)

        // Pastures -> Sunlit clover olive-meadow (#A3B86A)
        case .highgardenMeadows, .valeAlyssasTears, .tarthSapphireDowns, .bearIslandMoors, .hornHillDowns:
            return rgb(0xA3B86A)
        case .dothrakiSea, .lhazarLambValleys:
            return rgb(0xB6B574) // Warm golden-olive meadow steppe

        // Fields -> Warm olive-gold meadow (#B5B96F — ZERO canary-yellow coaster! Golden wheat plots sit on top!)
        case .reachGoldengrove, .arborTerraces, .blackwaterGranaries, .tumbletonMarket, .castleDarryPlowlands, .pentosVelvetEstates:
            return rgb(0xB5B96F)
        case .riverrunWatermills:
            return rgb(0x9CB264)

        // Hills -> Warm sunlit sage-ochre meadow (#B8AC79 — ZERO pumpkin-orange sticker! Clay localized under kilns!)
        case .dornePrincesPass, .sunspearWaterGardens, .astaporRedPyramids, .meereenGreatPyramid:
            return rgb(0xBEB07C)
        case .lannisportKilns, .harrenhalGodseye, .redKeepCrimsonCliffs:
            return rgb(0xB6AA77)

        // Mountains -> Alpine olive-slate foothills (#9EA97E — ZERO grey/white coaster! Peaks rise out of alpine grass!)
        case .casterlyRockMines, .goldenToothMines:
            return rgb(0xA9AE7E)
        case .dragonstoneObsidian, .greatWykIronCrags, .oldValyriaVolcanoes:
            return rgb(0x96A17C)
        case .eyrieGiantsLance:
            return rgb(0xA4B396)
        case .theWallCastleBlack:
            return rgb(0xB0C0A8)

        // Winter / Desert -> Harmonized cool pale-sage frost meadow / warm golden-ochre steppe (core drifts inside r < 0.56 R!)
        case .landsOfAlwaysWinter:
            return rgb(0xB4C3AC)
        case .redWasteVaesTolorro:
            return rgb(0xC2B47C)
        }
    }

    private static func coastalCliffColorRGB(for sceneId: SceneId) -> SIMD3<Float> {
        func rgb(_ hex: UInt32) -> SIMD3<Float> {
            SIMD3(
                Float((hex >> 16) & 0xFF) / 255.0,
                Float((hex >> 8) & 0xFF) / 255.0,
                Float(hex & 0xFF) / 255.0
            )
        }
        switch sceneId {
        case .landsOfAlwaysWinter, .theWallCastleBlack, .hauntedForest, .eyrieGiantsLance:
            return rgb(0xB4D6EA) // Pale-cyan glacier sea cliff
        case .dragonstoneObsidian, .oldValyriaVolcanoes, .greatWykIronCrags:
            return rgb(0x5A616E) // Smoky volcanic basalt bluff
        case .dornePrincesPass, .lannisportKilns, .sunspearWaterGardens, .astaporRedPyramids, .meereenGreatPyramid, .redKeepCrimsonCliffs, .harrenhalGodseye:
            return rgb(0xBA7E53) // Red sandstone sea bluff
        case .reachGoldengrove, .arborTerraces, .blackwaterGranaries, .tumbletonMarket, .pentosVelvetEstates, .redWasteVaesTolorro, .dothrakiSea, .casterlyRockMines:
            return rgb(0xDFC78F) // Warm golden sandy coastal beach
        default:
            return rgb(0x9FA38A) // Mossy coastal limestone headland
        }
    }

    /// Rebuilds the unified Concept Sheet 08 6-way board-level world connections (organic island coastline,
    /// golden crescent cove beaches, translucent jade shoals, sea-stacks, continuous rivers/deltas, Horse-Gate &
    /// Harbor access roads, forest canopy bridges, mountain ridge spurs & pastoral hedgerows).
    private func rebuildWorldConnections(tiles: [HexTile], harbors: [HarborSite], topology: BoardTopology) {
        worldConnectionsGroup.childNodes.forEach { $0.removeFromParentNode() }
        worldConnectionsDynamicMaterials.removeAll()
        let result = BoardWorldConnectionsBuilder.build(
            tiles: tiles,
            harbors: harbors,
            topology: topology,
            isNight: currentTheme == .obsidianNight,
            hexFieldProp: currentHexFieldProp,
            hexCount: currentHexCount,
            groundColorProvider: Self.groundColorRGB(for:),
            cliffColorProvider: Self.coastalCliffColorRGB(for:)
        )
        worldConnectionsGroup.addChildNode(result.rootNode)
        worldConnectionsDynamicMaterials = result.dynamicNightMaterials
    }

    /// Whisper-faint champagne-gold cartographic edge guidelines visible ONLY during active placement (0 lines at rest!).
    private func rebuildBuildGridOverlay(topology: BoardTopology) {
        buildGridGroup.childNodes.forEach { $0.removeFromParentNode() }
        var verts: [SIMD3<Float>] = []
        verts.reserveCapacity(topology.edges.count * 2)
        for edge in topology.edges {
            guard edge.vertexIds.count == 2,
                  let vA = topology.vertexById[edge.vertexIds[0]],
                  let vB = topology.vertexById[edge.vertexIds[1]] else { continue }
            verts.append(SIMD3(Float(vA.pos.x), 0.068, Float(vA.pos.z)))
            verts.append(SIMD3(Float(vB.pos.x), 0.068, Float(vB.pos.z)))
        }
        guard !verts.isEmpty else { return }

        var idxs = [UInt16]()
        idxs.reserveCapacity(verts.count)
        for i in 0..<verts.count { idxs.append(UInt16(i)) }

        let src = SCNGeometrySource(
            data: verts.withUnsafeBufferPointer { Data(buffer: $0) },
            semantic: .vertex,
            vectorCount: verts.count,
            usesFloatComponents: true,
            componentsPerVector: 3,
            bytesPerComponent: MemoryLayout<Float>.size,
            dataOffset: 0,
            dataStride: MemoryLayout<SIMD3<Float>>.stride
        )
        let elem = SCNGeometryElement(
            data: idxs.withUnsafeBufferPointer { Data(buffer: $0) },
            primitiveType: .line,
            primitiveCount: verts.count / 2,
            bytesPerIndex: MemoryLayout<UInt16>.size
        )
        let geo = SCNGeometry(sources: [src], elements: [elem])
        let mat = SCNMaterial()
        mat.lightingModel = .constant
        mat.diffuse.contents = NSColor(srgbRed: 0.94, green: 0.82, blue: 0.52, alpha: 0.24)
        mat.writesToDepthBuffer = false
        geo.materials = [mat]

        let lineNode = SCNNode(geometry: geo)
        lineNode.castsShadow = false
        lineNode.categoryBitMask = 1
        buildGridGroup.addChildNode(lineNode)
        buildGridGroup.isHidden = true
    }

    private func resolveHarbors(topology: BoardTopology, game: ClientGameView?) -> [HarborSite] {
        if let game {
            return game.harbors
        }
        return topology.harborSlots.map { slot in
            HarborSite(
                id: slot.id,
                portId: slot.defaultPortId,
                type: slot.defaultType,
                ratio: slot.defaultType.ratio,
                coastalEdgeId: slot.coastalEdgeId,
                vertexIds: slot.vertexIds,
                oceanPos: slot.oceanPos,
                angleY: slot.angleY
            )
        }
    }

    private func harborStyleName(for harbor: HarborSite, index: Int) -> String {
        switch harbor.type {
        case .lumber: return "lumber_white_harbor"
        case .brick: return "brick_dorne_lannisport"
        case .wool: return "wool_highgarden"
        case .grain: return "grain_oldtown_arbor"
        case .ore: return "ore_pyke_ironborn"
        case .generic:
            switch harbor.portId {
            case .braavosIronBank: return "generic_braavos"
            case .kingsLandingBlackwater: return "generic_kings_landing"
            case .sunspearPlankytown: return "generic_pentos"
            case .gulltownNarrowSea: return "generic_driftmark"
            default:
                let styles = ["generic_braavos", "generic_kings_landing", "generic_pentos", "generic_driftmark"]
                return styles[index % styles.count]
            }
        }
    }

    private func rebuildHarbors(harbors: [HarborSite], tiles: [HexTile], topology: BoardTopology) {
        harborsGroup.childNodes.forEach { $0.removeFromParentNode() }
        harborEntries.removeAll()
        harborDynamicMaterials.removeAll()

        var tileById: [String: HexTile] = [:]
        for t in tiles { tileById[t.id] = t }
        let nightVal = NSNumber(value: currentTheme == .obsidianNight ? Float(1.0) : Float(0.0))

        for (idx, harbor) in harbors.enumerated() {
            guard let edge = topology.edgeById[harbor.coastalEdgeId] else { continue }
            let outDx = harbor.oceanPos.x - edge.midpoint.x
            let outDz = harbor.oceanPos.z - edge.midpoint.z
            let rotY = Float(atan2(outDx, outDz))

            let hostTile = edge.adjacentHexIds.first.flatMap { tileById[$0] }
            let hostLin = hostTile.map { Self.srgbToLinearRGB(Self.groundColorRGB(for: $0.sceneId)) } ?? SIMD3<Float>(0.36, 0.42, 0.18)

            let holder = SCNNode()
            holder.name = "Harbor_\(harbor.id)"
            holder.position = SCNVector3(Float(edge.midpoint.x), 0, Float(edge.midpoint.z))
            holder.eulerAngles = SCNVector3(0, rotY, 0)

            let style = harborStyleName(for: harbor, index: idx)
            var animBindings: [(SCNNode, WCAnimatedPartMeta)] = []
            if let asset = try? WCMeshLoader.shared.loadHarbor(styleName: style) {
                // Bind our Global 37-Hex Domain-Warped Voronoi Biome Shader (Mode 2) onto HarborLandwardTerrace
                // so the coastal hex's swirling biome flows 100% seamlessly onto the Harbor terrace & cliff flanks!
                asset.rootNode.enumerateChildNodes { child, _ in
                    if let geo = child.geometry,
                       let origMat = geo.firstMaterial,
                       let frag = origMat.shaderModifiers?[.fragment],
                       frag.contains("uHexFieldTex") {
                        let instMat = origMat.copy() as! SCNMaterial
                        instMat.setValue(NSNumber(value: currentHexCount), forKey: "uHexCount")
                        instMat.setValue(
                            NSValue(scnVector4: SCNVector4(0, 0, CGFloat(topology.hexRadius), 2.0)),
                            forKey: "uHexCenterRadius"
                        )
                        instMat.setValue(
                            NSValue(scnVector4: SCNVector4(CGFloat(hostLin.x), CGFloat(hostLin.y), CGFloat(hostLin.z), 1.0)),
                            forKey: "uSelfGroundCol"
                        )
                        if let prop = currentHexFieldProp ?? GlobalHexFieldTexture.shared.fallbackProperty() {
                            instMat.setValue(prop, forKey: "uHexFieldTex")
                        }
                        instMat.setValue(nightVal, forKey: "uPaintNight")
                        harborDynamicMaterials.append(instMat)
                        geo.materials = [instMat]
                    }
                }
                holder.addChildNode(asset.rootNode)
                for meta in asset.animatedParts {
                    if let sub = asset.rootNode.childNode(withName: meta.nodeName, recursively: true) {
                        animBindings.append((sub, meta))
                    }
                }
            }

            // Petite Upright Carved Oak-and-Bronze Harbor Trade Signpost (#421/#433 — ZERO giant round ground coin sticker!)
            let bp = WCMeshLoader.shared.harborBadgePosition(styleName: style)
            let badgeHolder = SCNNode()
            badgeHolder.position = SCNVector3(bp.x, max(0.036, bp.y), bp.z)
            badgeHolder.eulerAngles = SCNVector3(0, -rotY, 0)

            let oakMat = SCNMaterial()
            oakMat.lightingModel = .physicallyBased
            oakMat.diffuse.contents = NSColor(srgbRed: 0.34, green: 0.25, blue: 0.17, alpha: 1.0)
            oakMat.roughness.contents = NSNumber(value: 0.88)
            oakMat.metalness.contents = NSNumber(value: 0.0)

            let bronzeMat = SCNMaterial()
            bronzeMat.lightingModel = .physicallyBased
            bronzeMat.diffuse.contents = NSColor(srgbRed: 0.48, green: 0.38, blue: 0.23, alpha: 1.0)
            bronzeMat.roughness.contents = NSNumber(value: 0.46)
            bronzeMat.metalness.contents = NSNumber(value: 0.62)

            // Grounded weathered oak signpost timber & cross-beam
            let postGeo = SCNCylinder(radius: 0.018, height: 0.22)
            postGeo.materials = [oakMat]
            let postNode = SCNNode(geometry: postGeo)
            postNode.position = SCNVector3(0, 0.11, 0)
            postNode.castsShadow = true
            badgeHolder.addChildNode(postNode)

            let finialGeo = SCNSphere(radius: 0.024)
            finialGeo.materials = [bronzeMat]
            let finialNode = SCNNode(geometry: finialGeo)
            finialNode.position = SCNVector3(0, 0.355, 0)
            finialNode.castsShadow = false
            badgeHolder.addChildNode(finialNode)

            // Carved oak-and-bronze signpost board tilted subtly toward the camera (`-0.22 rad`) for effortless readability!
            let signPivot = SCNNode()
            signPivot.position = SCNVector3(0, 0.235, 0)
            signPivot.eulerAngles = SCNVector3(-0.22, 0, 0)

            let boardBack = SCNBox(width: 0.292, height: 0.238, length: 0.022, chamferRadius: 0.008)
            boardBack.materials = [oakMat]
            let backNode = SCNNode(geometry: boardBack)
            backNode.castsShadow = true
            signPivot.addChildNode(backNode)

            let signImg = PlaqueTextureGenerator.shared.harborSignpostImage(type: harbor.type)
            let faceMat = SCNMaterial()
            faceMat.lightingModel = .physicallyBased
            faceMat.diffuse.contents = signImg
            faceMat.roughness.contents = NSNumber(value: 0.94)
            faceMat.metalness.contents = NSNumber(value: 0.0)
            faceMat.diffuse.maxAnisotropy = 16

            let frontPlane = SCNPlane(width: 0.264, height: 0.214)
            frontPlane.cornerRadius = 0.012
            frontPlane.materials = [faceMat]
            let frontNode = SCNNode(geometry: frontPlane)
            frontNode.position = SCNVector3(0, 0, 0.0125)
            frontNode.castsShadow = false
            signPivot.addChildNode(frontNode)

            let backPlane = SCNPlane(width: 0.264, height: 0.214)
            backPlane.cornerRadius = 0.012
            backPlane.materials = [faceMat]
            let rearFaceNode = SCNNode(geometry: backPlane)
            rearFaceNode.eulerAngles = SCNVector3(0, Float.pi, 0)
            rearFaceNode.position = SCNVector3(0, 0, -0.0125)
            rearFaceNode.castsShadow = false
            signPivot.addChildNode(rearFaceNode)

            badgeHolder.addChildNode(signPivot)
            holder.addChildNode(badgeHolder)

            // Clickable Harbor Hit Cylinder
            let hitCyl = SCNCylinder(radius: 0.95, height: 0.55)
            let hitMat = SCNMaterial()
            hitMat.diffuse.contents = NSColor.clear
            hitMat.writesToDepthBuffer = false
            hitCyl.materials = [hitMat]
            let hitNode = SCNNode(geometry: hitCyl)
            hitNode.name = "hit:harbor:\(harbor.id)"
            hitNode.position = SCNVector3(0, 0.25, 0.85)
            hitNode.categoryBitMask = Self.hitMaskInteractive
            hitNode.castsShadow = false
            holder.addChildNode(hitNode)

            harborsGroup.addChildNode(holder)
            harborEntries.append(HarborEntry(harbor: harbor, rootNode: holder, badgeHolder: badgeHolder, rotY: rotY, animatedNodes: animBindings))
        }
    }

    // MARK: - Sync Great House Miniatures & Night King Statue

    private func syncPiecesAndRobber(game: ClientGameView?, topology: BoardTopology) {
        guard let game else {
            buildingEntries.values.forEach { $0.node.removeFromParentNode() }
            buildingEntries.removeAll()
            roadEntries.values.forEach { $0.node.removeFromParentNode() }
            roadEntries.removeAll()
            initialPiecesLoaded = false

            // Place Night King gracefully on the Desert hex in Lobby showcase
            if let desertHex = topology.hexes.first(where: { hexEntries[$0.id]?.sceneId.terrain == .desert }) {
                placeNightKing(hexId: desertHex.id, topology: topology, immediate: true)
            }
            return
        }

        // 1. Buildings (Settlements & Cities)
        var seenBuildings = Set<String>()
        for (vId, vState) in game.vertices {
            guard let b = vState.building, let topoV = topology.vertexById[vId] else { continue }
            let key = "\(vId):\(b.house.rawValue):\(b.type.rawValue)"
            seenBuildings.insert(key)
            if buildingEntries[key] == nil {
                let kind = (b.type == .city) ? "city" : "settlement"
                if let asset = try? WCMeshLoader.shared.loadHousePiece(house: b.house, kind: kind) {
                    let node = asset.rootNode
                    let baseY: Float = 0.003 // housePieces already grounds cottages & clearings at y=0.0495!
                    node.position = SCNVector3(Float(topoV.pos.x), initialPiecesLoaded ? baseY + 0.52 : baseY, Float(topoV.pos.z))
                    node.scale = initialPiecesLoaded ? SCNVector3(0.01, 0.01, 0.01) : SCNVector3(1, 1, 1)
                    node.categoryBitMask = 1
                    piecesGroup.addChildNode(node)
                    buildingEntries[key] = PieceEntry(
                        node: node,
                        spawnProgress: initialPiecesLoaded ? 0.0 : 1.0,
                        isRoad: false,
                        targetY: baseY
                    )
                }
            }
        }
        for (k, entry) in buildingEntries where !seenBuildings.contains(k) {
            entry.node.removeFromParentNode()
            buildingEntries.removeValue(forKey: k)
        }

        // 2. Roads
        var seenRoads = Set<String>()
        for (eId, eState) in game.edges {
            guard let r = eState.road, let topoE = topology.edgeById[eId] else { continue }
            let key = "\(eId):\(r.house.rawValue)"
            seenRoads.insert(key)
            if roadEntries[key] == nil {
                if let asset = try? WCMeshLoader.shared.loadHousePiece(house: r.house, kind: "road") {
                    let node = asset.rootNode
                    let baseY: Float = 0.004 // housePieces already grounds S-curved road ribbons at y=0.0495!
                    node.position = SCNVector3(Float(topoE.midpoint.x), initialPiecesLoaded ? baseY + 0.36 : baseY, Float(topoE.midpoint.z))
                    node.eulerAngles = SCNVector3(0, Float(topoE.angleY), 0)
                    node.scale = initialPiecesLoaded ? SCNVector3(0.01, 0.01, 0.01) : SCNVector3(1, 1, 1)
                    node.categoryBitMask = 1
                    piecesGroup.addChildNode(node)
                    roadEntries[key] = PieceEntry(
                        node: node,
                        spawnProgress: initialPiecesLoaded ? 0.0 : 1.0,
                        isRoad: true,
                        targetY: baseY
                    )
                }
            }
        }
        for (k, entry) in roadEntries where !seenRoads.contains(k) {
            entry.node.removeFromParentNode()
            roadEntries.removeValue(forKey: k)
        }

        initialPiecesLoaded = true

        // 3. Night King Robber Parabolic Glide
        if !game.robberHexId.isEmpty {
            placeNightKing(hexId: game.robberHexId, topology: topology, immediate: nightKingHexId == nil)
        }
    }

    private func placeNightKing(hexId: String, topology: BoardTopology, immediate: Bool) {
        guard let nk = nightKingNode, let topoHex = topology.hexById[hexId] else { return }
        nk.isHidden = false
        let dest = SIMD3<Float>(Float(topoHex.center.x), 0.22, Float(topoHex.center.z) - 0.12)
        if immediate || nightKingHexId == nil {
            nightKingFrom = dest
            nightKingTo = dest
            nightKingGlide = 1.0
            nk.position = SCNVector3(dest.x, dest.y, dest.z)
        } else if nightKingHexId != hexId {
            nightKingFrom = SIMD3<Float>(Float(nk.position.x), Float(nk.position.y), Float(nk.position.z))
            nightKingTo = dest
            nightKingGlide = 0.0
        }
        nightKingHexId = hexId
    }

    // MARK: - Placement Indicators (Emerald Settlements, Sapphire Cities, Gold Roads, Crimson Distance-Rule X)

    private func syncPlacementIndicators(
        game: ClientGameView?,
        topology: BoardTopology,
        hoveredBuildMode: HoveredBuildMode?
    ) {
        guard let game else {
            buildGridGroup.isHidden = true
            if !indicatorEntries.isEmpty {
                indicatorsGroup.childNodes.forEach { $0.removeFromParentNode() }
                indicatorEntries.removeAll()
                currentIndicatorsSignature = ""
            }
            return
        }

        let valid = game.validMoves
        let showSettlements = hoveredBuildMode == .settlement ||
            (game.phase == .setupRound1 || game.phase == .setupRound2) && game.setupStep == .settlement
        let showCities = hoveredBuildMode == .city
        let showRoads = hoveredBuildMode == .road ||
            ((game.phase == .setupRound1 || game.phase == .setupRound2) && game.setupStep == .road) ||
            game.subPhase == .roadBuilding1 || game.subPhase == .roadBuilding2
        let showRobber = game.subPhase == .moveRobber

        // Show whisper-faint cartographic grid ONLY during active Road/Settlement/City placement (0 grid lines at rest!)
        // Keep 60° wireframe grid strictly hidden so Dorfromantik living continent stays 100% seamless;
        // organic Tiny Glade wooden surveyor-stake building plots & stepping-stone footpaths already mark every site!
        buildGridGroup.isHidden = true

        // Compute Distance-Rule Blocked Vertices when placing Settlements!
        var blockedVertices: [(String, BlockedPlacementReason)] = []
        if showSettlements {
            let validSet = Set(valid.settlementVertexIds)
            for v in topology.vertices where !validSet.contains(v.id) {
                if game.vertices[v.id]?.building != nil { continue }
                let hasAdjBuilding = v.adjacentVertexIds.contains { adjId in
                    game.vertices[adjId]?.building != nil
                }
                if hasAdjBuilding {
                    blockedVertices.append((v.id, .distanceRule))
                }
            }
        }

        let sig = [
            showSettlements ? valid.settlementVertexIds.joined(separator: ",") : "",
            showCities ? valid.cityVertexIds.joined(separator: ",") : "",
            showRoads ? valid.roadEdgeIds.joined(separator: ",") : "",
            showRobber ? valid.robberHexIds.joined(separator: ",") : "",
            blockedVertices.map { $0.0 }.joined(separator: ","),
        ].joined(separator: "#")

        guard sig != currentIndicatorsSignature else { return }
        currentIndicatorsSignature = sig

        indicatorsGroup.childNodes.forEach { $0.removeFromParentNode() }
        indicatorEntries.removeAll()

        // 1. Valid Settlements (Tiny Glade Sunlit Cleared-Earth Plot + 4 Wooden Surveyor Stakes!)
        if showSettlements {
            for vId in valid.settlementVertexIds {
                guard let v = topology.vertexById[vId] else { continue }
                let node = makeSettlementPlotNode(pos: v.pos, hitName: "hit:vertex:\(vId)")
                indicatorsGroup.addChildNode(node)
                indicatorEntries.append(IndicatorEntry(kind: "vertex", id: vId, reason: nil, visualNode: node, revealableNode: nil, baseScale: 1.0))
            }
            // Distance-Rule Blocked Vertices: 100% INVISIBLE AT REST, softly reveals muted terracotta boundary stone on hover/click!
            for (vId, reason) in blockedVertices {
                guard let v = topology.vertexById[vId] else { continue }
                let (root, marker) = makeBlockedBoundaryStoneNode(pos: v.pos, hitName: "hit:blocked:\(vId):\(reason.rawValue)")
                indicatorsGroup.addChildNode(root)
                indicatorEntries.append(IndicatorEntry(kind: "blocked_vertex", id: vId, reason: reason, visualNode: root, revealableNode: marker, baseScale: 1.0))
            }
        }

        // 2. Valid Cities (Warm Sunlit Golden-Amber Royal Flagstone Foundation Halo!)
        if showCities {
            for vId in valid.cityVertexIds {
                guard let v = topology.vertexById[vId] else { continue }
                let node = makeCityFoundationHaloNode(pos: v.pos, hitName: "hit:vertex:\(vId)")
                indicatorsGroup.addChildNode(node)
                indicatorEntries.append(IndicatorEntry(kind: "city", id: vId, reason: nil, visualNode: node, revealableNode: nil, baseScale: 1.0))
            }
        }

        // 3. Valid Roads (Organic Warm-Ochre Dirt & Pebble Stepping-Stone Footpath Trail!)
        if showRoads {
            for eId in valid.roadEdgeIds {
                guard let e = topology.edgeById[eId] else { continue }
                let node = makeRoadFootpathNode(edge: e, hitName: "hit:edge:\(eId)")
                indicatorsGroup.addChildNode(node)
                indicatorEntries.append(IndicatorEntry(kind: "edge", id: eId, reason: nil, visualNode: node, revealableNode: nil, baseScale: 1.0))
            }
        }

        // 4. Robber Target Hexes (Subtle Frost-Blue Target Ring)
        if showRobber {
            for hId in valid.robberHexIds {
                guard let h = topology.hexById[hId] else { continue }
                let node = makeRobberTargetNode(pos: h.center, hitName: "hit:robber:\(hId)")
                indicatorsGroup.addChildNode(node)
                indicatorEntries.append(IndicatorEntry(kind: "robber_hex", id: hId, reason: nil, visualNode: node, revealableNode: nil, baseScale: 1.0))
            }
        }
    }

    /// Tiny Glade terrain-integrated Settlement plot: sunlit cleared earth + delicate honey-gold ring + 4 timber surveyor stakes.
    private func makeSettlementPlotNode(pos: Vec2XZ, hitName: String) -> SCNNode {
        let root = SCNNode()
        root.position = SCNVector3(Float(pos.x), 0.052, Float(pos.z))

        let earthDisc = SCNCylinder(radius: 0.24, height: 0.012)
        let earthMat = SCNMaterial()
        earthMat.lightingModel = .physicallyBased
        earthMat.diffuse.contents = NSColor(srgbRed: 0.85, green: 0.78, blue: 0.62, alpha: 0.82)
        earthMat.roughness.contents = NSNumber(value: 0.94)
        earthDisc.materials = [earthMat]
        let discNode = SCNNode(geometry: earthDisc)
        discNode.castsShadow = false
        root.addChildNode(discNode)

        let ring = SCNTorus(ringRadius: 0.245, pipeRadius: 0.016)
        let ringMat = SCNMaterial()
        ringMat.lightingModel = .constant
        ringMat.diffuse.contents = NSColor(srgbRed: 0.91, green: 0.79, blue: 0.48, alpha: 0.88)
        ring.materials = [ringMat]
        let ringNode = SCNNode(geometry: ring)
        ringNode.position = SCNVector3(0, 0.008, 0)
        ringNode.castsShadow = false
        root.addChildNode(ringNode)

        // 4 tiny weathered timber surveyor corner stakes
        let stakeMat = SCNMaterial()
        stakeMat.lightingModel = .physicallyBased
        stakeMat.diffuse.contents = NSColor(srgbRed: 0.46, green: 0.34, blue: 0.22, alpha: 1.0)
        stakeMat.roughness.contents = NSNumber(value: 0.88)
        let stakeGeo = SCNCylinder(radius: 0.018, height: 0.13)
        stakeGeo.materials = [stakeMat]
        for k in 0..<4 {
            let a = Float(k) * (.pi / 2.0) + (.pi / 4.0)
            let stake = SCNNode(geometry: stakeGeo)
            stake.position = SCNVector3(cos(a) * 0.215, 0.058, sin(a) * 0.215)
            stake.castsShadow = true
            root.addChildNode(stake)
        }

        let hitSphere = SCNSphere(radius: 0.36)
        let hitMat = SCNMaterial()
        hitMat.diffuse.contents = NSColor.clear
        hitMat.writesToDepthBuffer = false
        hitSphere.materials = [hitMat]
        let hitNode = SCNNode(geometry: hitSphere)
        hitNode.name = hitName
        hitNode.categoryBitMask = Self.hitMaskInteractive
        hitNode.castsShadow = false
        root.addChildNode(hitNode)

        return root
    }

    /// Warm sunlit golden-amber royal flagstone foundation halo flush around an upgradable Settlement courtyard.
    private func makeCityFoundationHaloNode(pos: Vec2XZ, hitName: String) -> SCNNode {
        let root = SCNNode()
        root.position = SCNVector3(Float(pos.x), 0.056, Float(pos.z))

        let halo = SCNTorus(ringRadius: 0.36, pipeRadius: 0.024)
        let haloMat = SCNMaterial()
        haloMat.lightingModel = .constant
        haloMat.diffuse.contents = NSColor(srgbRed: 0.93, green: 0.76, blue: 0.40, alpha: 0.88)
        halo.materials = [haloMat]
        let haloNode = SCNNode(geometry: halo)
        haloNode.castsShadow = false
        root.addChildNode(haloNode)

        let hitSphere = SCNSphere(radius: 0.42)
        let hitMat = SCNMaterial()
        hitMat.diffuse.contents = NSColor.clear
        hitMat.writesToDepthBuffer = false
        hitSphere.materials = [hitMat]
        let hitNode = SCNNode(geometry: hitSphere)
        hitNode.name = hitName
        hitNode.categoryBitMask = Self.hitMaskInteractive
        hitNode.castsShadow = false
        root.addChildNode(hitNode)

        return root
    }

    /// Distance-Rule Blocked Vertex: 100% invisible at rest; reveals muted terracotta carved boundary stone ONLY on hover/click!
    private func makeBlockedBoundaryStoneNode(pos: Vec2XZ, hitName: String) -> (SCNNode, SCNNode) {
        let root = SCNNode()
        root.position = SCNVector3(Float(pos.x), 0.052, Float(pos.z))

        let marker = SCNNode()
        marker.opacity = 0.0 // Strictly 0 clutter at rest!

        let stoneMat = SCNMaterial()
        stoneMat.lightingModel = .physicallyBased
        stoneMat.diffuse.contents = NSColor(srgbRed: 0.72, green: 0.36, blue: 0.30, alpha: 0.92)
        stoneMat.roughness.contents = NSNumber(value: 0.88)
        let stone = SCNCylinder(radius: 0.14, height: 0.04)
        stone.materials = [stoneMat]
        let stoneNode = SCNNode(geometry: stone)
        stoneNode.position = SCNVector3(0, 0.015, 0)
        stoneNode.castsShadow = false
        marker.addChildNode(stoneNode)

        let ring = SCNTorus(ringRadius: 0.21, pipeRadius: 0.015)
        let ringMat = SCNMaterial()
        ringMat.lightingModel = .constant
        ringMat.diffuse.contents = NSColor(srgbRed: 0.78, green: 0.34, blue: 0.28, alpha: 0.78)
        ring.materials = [ringMat]
        let ringNode = SCNNode(geometry: ring)
        ringNode.position = SCNVector3(0, 0.012, 0)
        ringNode.castsShadow = false
        marker.addChildNode(ringNode)
        root.addChildNode(marker)

        let hitSphere = SCNSphere(radius: 0.30)
        let hitMat = SCNMaterial()
        hitMat.diffuse.contents = NSColor.clear
        hitMat.writesToDepthBuffer = false
        hitSphere.materials = [hitMat]
        let hitNode = SCNNode(geometry: hitSphere)
        hitNode.name = hitName
        hitNode.categoryBitMask = Self.hitMaskInteractive
        hitNode.castsShadow = false
        root.addChildNode(hitNode)

        return (root, marker)
    }

    /// Tiny Glade warm sunlit dirt-and-pebble footpath trail (`4` flush warm-ochre stepping stones + subtle golden earthen track).
    private func makeRoadFootpathNode(edge: EdgeTopologyNode, hitName: String) -> SCNNode {
        let root = SCNNode()
        root.position = SCNVector3(Float(edge.midpoint.x), 0.052, Float(edge.midpoint.z))
        root.eulerAngles = SCNVector3(0, Float(edge.angleY), 0)

        let trail = SCNBox(width: CGFloat(edge.length * 0.62), height: 0.012, length: 0.14, chamferRadius: 0.006)
        let trailMat = SCNMaterial()
        trailMat.lightingModel = .physicallyBased
        trailMat.diffuse.contents = NSColor(srgbRed: 0.85, green: 0.76, blue: 0.56, alpha: 0.78)
        trailMat.roughness.contents = NSNumber(value: 0.94)
        trail.materials = [trailMat]
        let trailNode = SCNNode(geometry: trail)
        trailNode.castsShadow = false
        root.addChildNode(trailNode)

        let stoneMat = SCNMaterial()
        stoneMat.lightingModel = .physicallyBased
        stoneMat.diffuse.contents = NSColor(srgbRed: 0.92, green: 0.86, blue: 0.72, alpha: 0.92)
        stoneMat.roughness.contents = NSNumber(value: 0.90)
        for i in 0..<4 {
            let t = -0.34 + Float(i) * 0.225
            let pebble = SCNCylinder(radius: 0.052, height: 0.018)
            pebble.materials = [stoneMat]
            let pNode = SCNNode(geometry: pebble)
            pNode.position = SCNVector3(t * Float(edge.length), 0.008, (i % 2 == 0 ? 0.018 : -0.018))
            pNode.castsShadow = false
            root.addChildNode(pNode)
        }

        let hitBox = SCNBox(width: CGFloat(edge.length * 0.82), height: 0.34, length: 0.42, chamferRadius: 0)
        let hitMat = SCNMaterial()
        hitMat.diffuse.contents = NSColor.clear
        hitMat.writesToDepthBuffer = false
        hitBox.materials = [hitMat]
        let hitNode = SCNNode(geometry: hitBox)
        hitNode.name = hitName
        hitNode.categoryBitMask = Self.hitMaskInteractive
        hitNode.castsShadow = false
        root.addChildNode(hitNode)

        return root
    }

    private func makeRobberTargetNode(pos: Vec2XZ, hitName: String) -> SCNNode {
        let root = SCNNode()
        root.position = SCNVector3(Float(pos.x), 0.24, Float(pos.z))

        let ring = SCNTorus(ringRadius: 0.68, pipeRadius: 0.048)
        let mat = SCNMaterial()
        mat.lightingModel = .constant
        mat.diffuse.contents = NSColor(srgbRed: 0.42, green: 0.82, blue: 0.99, alpha: 0.92)
        ring.materials = [mat]
        let ringNode = SCNNode(geometry: ring)
        ringNode.castsShadow = false
        root.addChildNode(ringNode)

        let hitCyl = SCNCylinder(radius: 1.55, height: 0.50)
        let hitMat = SCNMaterial()
        hitMat.diffuse.contents = NSColor.clear
        hitMat.writesToDepthBuffer = false
        hitCyl.materials = [hitMat]
        let hitNode = SCNNode(geometry: hitCyl)
        hitNode.name = hitName
        hitNode.categoryBitMask = Self.hitMaskInteractive
        hitNode.castsShadow = false
        root.addChildNode(hitNode)

        return root
    }

    // MARK: - VFX (Trade Caravan Arcs, Production Orbs, Rejection Ripples)

    private func resourceOrbColor(_ resource: ResourceType) -> NSColor {
        switch resource {
        case .lumber: return NSColor(srgbRed: 0.43, green: 0.91, blue: 0.72, alpha: 1.0)
        case .wool: return NSColor(srgbRed: 0.96, green: 0.94, blue: 0.88, alpha: 1.0)
        case .grain: return NSColor(srgbRed: 0.99, green: 0.83, blue: 0.30, alpha: 1.0)
        case .brick: return NSColor(srgbRed: 0.98, green: 0.57, blue: 0.24, alpha: 1.0)
        case .ore: return NSColor(srgbRed: 0.58, green: 0.77, blue: 0.99, alpha: 1.0)
        }
    }

    private func spawnArcOrb(
        from: SIMD3<Float>,
        to: SIMD3<Float>,
        color: NSColor,
        arcHeight: Float,
        duration: Float,
        delay: Float = 0
    ) {
        let sphere = SCNSphere(radius: 0.14)
        let mat = SCNMaterial()
        mat.lightingModel = .constant
        mat.diffuse.contents = color
        sphere.materials = [mat]
        let node = SCNNode(geometry: sphere)
        node.position = SCNVector3(from.x, from.y, from.z)
        node.isHidden = delay > 0
        node.castsShadow = false
        node.categoryBitMask = 1
        vfxGroup.addChildNode(node)
        arcOrbs.append(ArcOrbVFX(node: node, from: from, to: to, arcHeight: arcHeight, age: 0, delay: delay, duration: duration, color: color))
    }

    private func spawnGroundRipple(
        at pos: SIMD3<Float>,
        color: NSColor,
        startScale: Float = 0.2,
        endScale: Float = 1.0,
        duration: Float = 0.48
    ) {
        let ring = SCNTorus(ringRadius: 0.65, pipeRadius: 0.04)
        let mat = SCNMaterial()
        mat.lightingModel = .constant
        mat.diffuse.contents = color
        mat.writesToDepthBuffer = false
        ring.materials = [mat]
        let node = SCNNode(geometry: ring)
        node.position = SCNVector3(pos.x, pos.y, pos.z)
        node.scale = SCNVector3(startScale, startScale, startScale)
        node.castsShadow = false
        node.categoryBitMask = 1
        vfxGroup.addChildNode(node)
        ripples.append(RippleVFX(node: node, mat: mat, age: 0, duration: duration, startScale: startScale, endScale: endScale, maxOpacity: 0.85))
    }

    private func triggerTradeVFX(_ fx: TradeFxTrigger, topology: BoardTopology, game: ClientGameView?) {
        let origin: SIMD3<Float> = {
            if let hId = fx.harborId, let slot = topology.harborSlotById[hId] {
                return SIMD3(Float(slot.oceanPos.x), 0.35, Float(slot.oceanPos.z))
            }
            return SIMD3(0, 0.45, 0)
        }()
        let dest: SIMD3<Float> = {
            if let game {
                for (vId, vState) in game.vertices where vState.building?.ownerId == fx.playerId {
                    if let tv = topology.vertexById[vId] {
                        return SIMD3(Float(tv.pos.x), 0.35, Float(tv.pos.z))
                    }
                }
            }
            return SIMD3(0, 0.35, 0)
        }()
        spawnArcOrb(from: dest, to: origin, color: resourceOrbColor(fx.give), arcHeight: 2.0, duration: 0.65, delay: 0)
        spawnArcOrb(from: origin, to: dest, color: resourceOrbColor(fx.receive), arcHeight: 2.4, duration: 0.72, delay: 0.22)
    }

    private func triggerProductionBurstVFX(_ burst: ProductionBurstEvent, topology: BoardTopology, game: ClientGameView?) {
        guard let game else { return }
        for (idx, hId) in burst.hexIds.enumerated() {
            guard let tile = game.hexes[hId], let res = tile.resource, let topoHex = topology.hexById[hId] else { continue }
            let col = resourceOrbColor(res)
            let from = SIMD3<Float>(Float(topoHex.center.x), 0.42, Float(topoHex.center.z))
            for vId in topoHex.vertexIds {
                guard game.vertices[vId]?.building != nil, let tv = topology.vertexById[vId] else { continue }
                let to = SIMD3<Float>(Float(tv.pos.x), 0.35, Float(tv.pos.z))
                spawnArcOrb(from: from, to: to, color: col, arcHeight: 1.65, duration: 0.68, delay: Float(idx) * 0.06)
            }
        }
    }

    // MARK: - Camera Controls & Presets

    private func applyCameraPreset(
        _ preset: BoardCameraPreset,
        topology: BoardTopology,
        selectedHexId: String?,
        immediate: Bool
    ) {
        let outerR = computeOuterRadius(topology) + 1.05
        let aspect: Float = {
            guard let v = scnView, v.bounds.height > 1 else { return 1.55 }
            return max(0.65, Float(v.bounds.width / v.bounds.height))
        }()
        let tanHalfFov = tan(20.0 * Float.pi / 180.0)
        let distVert = (outerR * 0.98) / tanHalfFov
        let distHoriz = (outerR * 1.01) / (aspect * tanHalfFov)
        let dist = max(distVert, distHoriz)

        switch preset {
        case .inspect:
            let hex = (selectedHexId.flatMap { topology.hexById[$0] }) ?? topology.hexes.last ?? topology.hexes.first
            let hx = Float(hex?.center.x ?? 0)
            let hz = Float(hex?.center.z ?? 0)
            camDesiredTarget = SIMD3(hx + 0.35, 0.24, hz + 0.12)
            camDesiredDistance = 5.65
            camDesiredPitch = 0.68
            camDesiredYaw = 0.16

        case .tactical:
            camDesiredTarget = SIMD3(0, 0, outerR * 0.085)
            camDesiredDistance = dist * 1.02
            camDesiredPitch = 1.38
            camDesiredYaw = 0.0

        case .cinematic:
            camDesiredTarget = SIMD3(0, 0.15, outerR * 0.03)
            camDesiredDistance = dist * 0.96
            camDesiredPitch = 0.62
            camDesiredYaw = 0.56

        case .diorama:
            camDesiredTarget = SIMD3(0, 0, outerR * 0.115)
            camDesiredDistance = dist * 0.99
            camDesiredPitch = 0.90
            camDesiredYaw = 0.0
        }

        if immediate {
            camTarget = camDesiredTarget
            camDistance = camDesiredDistance
            camPitch = camDesiredPitch
            camYaw = camDesiredYaw
            updateCameraTransform()
        }
    }

    public func orbitCamera(dx: Float, dy: Float) {
        userHasOrbited = true
        camDesiredYaw -= dx * 0.0068
        camDesiredPitch = max(0.20, min(1.48, camDesiredPitch + dy * 0.0058))
    }

    public func panCamera(dx: Float, dy: Float) {
        userHasOrbited = true
        let scale = camDistance * 0.0014
        let cosY = cos(camYaw)
        let sinY = sin(camYaw)
        let right = SIMD3<Float>(cosY, 0, -sinY)
        let forward = SIMD3<Float>(-sinY, 0, -cosY)
        camDesiredTarget += right * (-dx * scale) + forward * (dy * scale)
        // Clamp pan within reasonable island radius
        let maxPan: Float = 18.0
        camDesiredTarget.x = max(-maxPan, min(maxPan, camDesiredTarget.x))
        camDesiredTarget.z = max(-maxPan, min(maxPan, camDesiredTarget.z))
    }

    public func zoomCamera(delta: Float) {
        camDesiredDistance = max(3.6, min(62.0, camDesiredDistance - delta))
    }

    public func setSpacePeek(_ active: Bool) {
        spacePeekActive = active
    }

    private func updateCameraTransform() {
        let cosP = cos(camPitch)
        let sinP = sin(camPitch)
        let x = camTarget.x + camDistance * cosP * sin(camYaw)
        let y = camTarget.y + camDistance * sinP
        let z = camTarget.z + camDistance * cosP * cos(camYaw)
        cameraNode.position = SCNVector3(x, y, z)
        cameraNode.look(at: SCNVector3(camTarget.x, camTarget.y, camTarget.z))
        oceanUniforms.cameraPos = SIMD4(x, y, z, 1)
    }

    // MARK: - Pointer Hit Testing (Vertices, Edges, Blocked Vertices, Harbors, Hexes)

    public func handleClick(at point: CGPoint, in view: SCNView) {
        guard let props else { return }

        // 1. Prioritize interactive indicators & harbors
        let interactiveHits = view.hitTest(point, options: [
            .categoryBitMask: Self.hitMaskInteractive,
            .searchMode: SCNHitTestSearchMode.closest.rawValue,
        ])
        if let first = interactiveHits.first, let name = first.node.name {
            if name.hasPrefix("hit:vertex:") {
                let vId = String(name.dropFirst("hit:vertex:".count))
                props.onClickVertex?(vId)
                return
            }
            if name.hasPrefix("hit:blocked:") {
                let parts = name.dropFirst("hit:blocked:".count).split(separator: ":")
                if parts.count >= 2, let reason = BlockedPlacementReason(rawValue: String(parts[1])) {
                    let vId = String(parts[0])
                    if let tv = props.topology.vertexById[vId] {
                        spawnGroundRipple(
                            at: SIMD3(Float(tv.pos.x), 0.14, Float(tv.pos.z)),
                            color: NSColor(srgbRed: 0.90, green: 0.24, blue: 0.26, alpha: 0.92),
                            startScale: 0.22,
                            endScale: 0.92,
                            duration: 0.42
                        )
                    }
                    props.onClickBlockedVertex?(BlockedPlacementEvent(kind: .vertex, id: vId, reason: reason))
                    return
                }
            }
            if name.hasPrefix("hit:edge:") {
                let eId = String(name.dropFirst("hit:edge:".count))
                props.onClickEdge?(eId)
                return
            }
            if name.hasPrefix("hit:robber:") {
                let hId = String(name.dropFirst("hit:robber:".count))
                props.onSelectHex?(hId)
                return
            }
            if name.hasPrefix("hit:harbor:") {
                let hId = String(name.dropFirst("hit:harbor:".count))
                if let entry = harborEntries.first(where: { $0.harbor.id == hId }) {
                    props.onClickHarbor?(entry.harbor)
                    return
                }
            }
        }

        // 2. Fallback to Hex Diorama selection
        let hexHits = view.hitTest(point, options: [
            .categoryBitMask: Self.hitMaskHex,
            .searchMode: SCNHitTestSearchMode.closest.rawValue,
        ])
        if let hit = hexHits.first {
            if let hexId = resolveHexId(from: hit.node) {
                props.onSelectHex?(hexId)
                return
            }
        }

        // Clicked open ocean -> deselect hex
        props.onSelectHex?(nil)
    }

    public func handleHover(at point: CGPoint, in view: SCNView) {
        let interactiveHits = view.hitTest(point, options: [
            .categoryBitMask: Self.hitMaskInteractive,
            .searchMode: SCNHitTestSearchMode.closest.rawValue,
        ])
        if let first = interactiveHits.first, let name = first.node.name, name.hasPrefix("hit:blocked:") {
            let parts = name.dropFirst("hit:blocked:".count).split(separator: ":")
            hoveredBlockedVertexId = parts.first.map(String.init)
        } else {
            hoveredBlockedVertexId = nil
        }

        let hexHits = view.hitTest(point, options: [
            .categoryBitMask: Self.hitMaskHex,
            .searchMode: SCNHitTestSearchMode.closest.rawValue,
        ])
        hoveredHexId = hexHits.first.flatMap { resolveHexId(from: $0.node) }
    }

    public func clearHover() {
        hoveredHexId = nil
        hoveredBlockedVertexId = nil
    }

    private func resolveHexId(from node: SCNNode) -> String? {
        var cur: SCNNode? = node
        while let c = cur {
            if let name = c.name {
                if name.hasPrefix("hit:hex:") {
                    return String(name.dropFirst("hit:hex:".count))
                }
                if name.hasPrefix("HexHolder_") {
                    return String(name.dropFirst("HexHolder_".count))
                }
            }
            cur = c.parent
        }
        return nil
    }

    // MARK: - 60/120Hz Metal Render Delegate Loop (Invoked on SceneKit Render Thread!)

    nonisolated public func renderer(_ renderer: SCNSceneRenderer, updateAtTime time: TimeInterval) {
        guard frameGate.tryAcquire() else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.frameGate.release()
            self.stepFrame(time: time)
        }
    }

    private func stepFrame(time: TimeInterval) {
        SCNTransaction.begin()
        SCNTransaction.disableActions = true
        defer { SCNTransaction.commit() }
        let dt: Float = (lastFrameTime == 0) ? (1.0 / 60.0) : Float(min(0.05, max(0.001, time - lastFrameTime)))
        lastFrameTime = time
        elapsedSec += dt

        // 1. Gentle Lobby Showcase Orbit (when game == nil and user hasn't dragged)
        if props?.game == nil && !userHasOrbited {
            camDesiredYaw += dt * 0.055
        } else if props?.cameraPreset == .cinematic && !userHasOrbited {
            camDesiredYaw += dt * 0.14
        }

        // Smooth camera damping
        let damp = 1.0 - exp(-dt * 8.2)
        camTarget += (camDesiredTarget - camTarget) * damp
        camDistance += (camDesiredDistance - camDistance) * damp
        camPitch += (camDesiredPitch - camPitch) * damp
        camYaw += (camDesiredYaw - camYaw) * damp
        updateCameraTransform()

        // 2. Per-Hex GPU Micro-Weather Uniforms (Narrow Sea uses scn_frame.time automatically)
        weatherSystem.update(elapsedSec: elapsedSec)

        // 3. Per-Hex Animated Landmarks, Halos & Front-Rim Bronze Plaque Auto-Fade
        let producingSet = Set(props?.producingHexIds ?? [])
        let selectedHex = props?.selectedHexId
        let robberHex = props?.game?.robberHexId
        let mode = props?.numberDisplayMode ?? .rim
        let zoomFade: Float = camDistance < 11.2
            ? max(0.14, min(1.0, (camDistance - 6.8) / 4.4))
            : 1.0

        let isInspectMode = (props?.cameraPreset == .inspect)
        for (hexId, entry) in hexEntries {
            let isProducing = producingSet.contains(hexId)
            let isSelected = (selectedHex == hexId)
            let isRobbed = (robberHex == hexId)

            // Hide circular rim halo in close-up Inspect mode so seamless dioramas, hamlets & roads shine unobstructed!
            entry.selectRing.isHidden = !isSelected || isInspectMode
            entry.producingRing.isHidden = !isProducing
            entry.robbedRing.isHidden = !isRobbed || isInspectMode

            let targetOpacity: Float
            if isProducing {
                targetOpacity = 1.0
            } else if isSelected {
                targetOpacity = 0.0
            } else if mode == .pure {
                targetOpacity = (spacePeekActive || hoveredHexId == hexId) ? 1.0 : 0.0
            } else {
                targetOpacity = (spacePeekActive || hoveredHexId == hexId) ? 1.0 : zoomFade
            }
            entry.plaque?.update(
                elapsedSec: elapsedSec,
                dt: dt,
                isRobbed: isRobbed,
                isProducing: isProducing,
                targetOpacity: targetOpacity
            )

            animateSubparts(entry.animatedNodes, elapsed: elapsedSec)
        }

        // 4. Harbor Ships Bobbing + Camera-Azimuth Upright Medallion Tracking + Smooth Pure-Mode Fade
        let targetBadgeOpacity: Float = (mode == .pure && !spacePeekActive) ? 0.0 : 1.0
        harborBadgeOpacity += (targetBadgeOpacity - harborBadgeOpacity) * (1.0 - exp(-dt * 8.5))
        for harbor in harborEntries {
            harbor.badgeHolder.eulerAngles = SCNVector3(0, -harbor.rotY + camYaw, 0)
            harbor.badgeHolder.isHidden = harborBadgeOpacity <= 0.015
            harbor.badgeHolder.opacity = CGFloat(harborBadgeOpacity)
            animateSubparts(harbor.animatedNodes, elapsed: elapsedSec)
        }

        // 5. Night King Parabolic Glide
        if let nk = nightKingNode, !nk.isHidden {
            if nightKingGlide < 1.0 {
                nightKingGlide = min(1.0, nightKingGlide + dt / 0.72)
                let t = nightKingGlide
                let smooth = t * t * (3.0 - 2.0 * t)
                let pos = simd_mix(nightKingFrom, nightKingTo, SIMD3<Float>(repeating: smooth))
                let arcY = 4.0 * t * (1.0 - t) * 2.15
                nk.position = SCNVector3(pos.x, pos.y + arcY, pos.z)
            } else {
                let hoverY = 0.035 * sin(elapsedSec * 2.2)
                nk.position = SCNVector3(nightKingTo.x, nightKingTo.y + hoverY, nightKingTo.z)
            }
            nk.eulerAngles.y = CGFloat(sin(elapsedSec * 0.65) * 0.22)
        }

        // 6. Newly Placed House Piece Spring Drop-In (`easeOutBack`)
        for key in buildingEntries.keys {
            guard var entry = buildingEntries[key], entry.spawnProgress < 1.0 else { continue }
            entry.spawnProgress = min(1.0, entry.spawnProgress + dt / 0.44)
            let s = max(0.01, easeOutBack(entry.spawnProgress))
            let dropY = (1.0 - min(1.0, entry.spawnProgress * 1.25)) * 0.52
            entry.node.scale = SCNVector3(s, s, s)
            entry.node.position.y = CGFloat(entry.targetY + dropY)
            buildingEntries[key] = entry
        }
        for key in roadEntries.keys {
            guard var entry = roadEntries[key], entry.spawnProgress < 1.0 else { continue }
            entry.spawnProgress = min(1.0, entry.spawnProgress + dt / 0.38)
            let s = max(0.01, easeOutBack(entry.spawnProgress))
            let dropY = (1.0 - min(1.0, entry.spawnProgress * 1.30)) * 0.36
            entry.node.scale = SCNVector3(s, s, s)
            entry.node.position.y = CGFloat(entry.targetY + dropY)
            roadEntries[key] = entry
        }

        // 7. Gentle Breathing Tiny-Glade Ground Plots + Hover-Only Blocked Boundary Stone
        for (i, ind) in indicatorEntries.enumerated() {
            if ind.kind == "blocked_vertex" {
                let targetAlpha: CGFloat = (hoveredBlockedVertexId == ind.id) ? 0.92 : 0.0
                if let marker = ind.revealableNode {
                    let cur = marker.opacity
                    marker.opacity = cur + (targetAlpha - cur) * CGFloat(1.0 - exp(-dt * 12.0))
                }
            } else {
                let breathe = 0.5 + 0.5 * sin(elapsedSec * 2.2 + Float(i) * 0.35)
                let s = ind.baseScale * (1.0 + breathe * 0.05)
                ind.visualNode.scale = SCNVector3(s, s, s)
            }
        }

        // 8. VFX Orbs & Ripples
        for i in stride(from: arcOrbs.count - 1, through: 0, by: -1) {
            arcOrbs[i].age += dt
            if arcOrbs[i].age < arcOrbs[i].delay { continue }
            let p = (arcOrbs[i].age - arcOrbs[i].delay) / arcOrbs[i].duration
            if p >= 1.0 {
                let finished = arcOrbs.remove(at: i)
                finished.node.removeFromParentNode()
                spawnGroundRipple(at: finished.to, color: finished.color, startScale: 0.16, endScale: 0.72, duration: 0.42)
                continue
            }
            let orb = arcOrbs[i]
            orb.node.isHidden = false
            let t = p < 0.5 ? 4 * p * p * p : 1 - pow(-2 * p + 2, 3) / 2
            var pos = simd_mix(orb.from, orb.to, SIMD3<Float>(repeating: t))
            pos.y += 4.0 * t * (1.0 - t) * orb.arcHeight
            orb.node.position = SCNVector3(pos.x, pos.y, pos.z)
            let env = sin(p * Float.pi)
            let sc = 0.55 + 0.65 * env
            orb.node.scale = SCNVector3(sc, sc, sc)
        }

        for i in stride(from: ripples.count - 1, through: 0, by: -1) {
            ripples[i].age += dt
            let p = ripples[i].age / ripples[i].duration
            if p >= 1.0 {
                let done = ripples.remove(at: i)
                done.node.removeFromParentNode()
                continue
            }
            let r = ripples[i]
            let eased = 1.0 - pow(1.0 - p, 2.2)
            let sc = r.startScale + (r.endScale - r.startScale) * eased
            r.node.scale = SCNVector3(sc, sc, sc)
            let fadeIn = min(1.0, p * 5.0)
            r.mat.transparency = CGFloat(fadeIn * (1.0 - p) * r.maxOpacity)
        }
    }

    private func animateSubparts(_ list: [(SCNNode, WCAnimatedPartMeta)], elapsed: Float) {
        for (node, meta) in list {
            let phase = meta.param1
            let speed = meta.param0 != 0 ? meta.param0 : 1.0
            switch meta.kind {
            case .static:
                break
            case .spinZ:
                node.eulerAngles.z = CGFloat(elapsed * speed + phase)
            case .spinX:
                node.eulerAngles.x = CGFloat(elapsed * speed + phase)
            case .bobShip:
                node.position.y = CGFloat(meta.pivot.y + sin(elapsed * 1.7 + phase) * 0.028)
                node.eulerAngles.z = CGFloat(sin(elapsed * 1.3 + phase) * 0.045)
                node.eulerAngles.x = CGFloat(cos(elapsed * 1.1 + phase) * 0.030)
            case .orbitFalcon:
                node.eulerAngles.y = CGFloat(elapsed * 0.55 * speed + phase)
                node.position.y = CGFloat(meta.pivot.y + sin(elapsed * 1.6 + phase) * 0.045)
            case .flutterBanner:
                node.eulerAngles.y = CGFloat(sin(elapsed * 3.8 + phase) * 0.14)
            case .flickerFlame:
                let f = 0.88 + 0.18 * sin(elapsed * 11.5 + phase) + 0.08 * cos(elapsed * 19.0 + phase)
                node.scale = SCNVector3(1.0, f, 1.0)
            case .riseSmoke:
                let cyc = (elapsed * 0.35 + phase).truncatingRemainder(dividingBy: 1.0)
                node.position.y = CGFloat(meta.pivot.y + cyc * 0.24)
                node.opacity = CGFloat(sin(cyc * Float.pi) * 0.65)
            case .rotateY:
                node.eulerAngles.y = CGFloat(elapsed * speed + phase)
            case .elevatorY:
                let lift = 0.5 + 0.5 * sin(elapsed * 0.45 + phase)
                node.position.y = CGFloat(meta.pivot.y + lift * 0.42)
            }
        }
    }

    private func easeOutBack(_ t: Float) -> Float {
        let c1: Float = 1.70158
        let c3 = c1 + 1.0
        return 1.0 + c3 * pow(t - 1.0, 3.0) + c1 * pow(t - 1.0, 2.0)
    }
}
