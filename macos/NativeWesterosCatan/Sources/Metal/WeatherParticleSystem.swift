import Foundation
import Metal
import SceneKit
import simd

// ============================================================================
// Per-Hex Localized GPU Micro-Weather System (All 37 GoT Diorama Profiles)
// Zero CPU per-frame vertex uploads — pure Apple Metal GPU billboard quads!
// Strict interior hex containment (`r <= 1.584`), non-hit-testable (`cat = 0`)
// ============================================================================

@MainActor
public final class HexWeatherSystem {
    public struct LayerSpec {
        let count: Int
        let spreadR: Float
        let yMin: Float
        let yMax: Float
        let wMin: Float
        let wMax: Float
        let hMin: Float
        let hMax: Float
        let drift: SIMD3<Float>
        let speedMin: Float
        let speedMax: Float
        let colors: [UInt32]
        let alphaMin: Float
        let alphaMax: Float
        let flag: Float
    }

    public struct Profile {
        let mist: LayerSpec?
        let particles: LayerSpec?
    }

    private var mistMaterials: [SCNMaterial] = []
    private var particleMaterials: [SCNMaterial] = []
    private var isNight: Float = 0.0

    public init() {}

    public func setLightingTheme(_ theme: LightingTheme) {
        isNight = (theme == .obsidianNight) ? 1.0 : 0.0
    }

    public func update(elapsedSec: Float) {
        let mistData = WeatherUniforms(time: elapsedSec, isNight: isNight, isParticle: 0).toData()
        for mat in mistMaterials {
            mat.setValue(mistData, forKey: "uWeather")
        }
        let partData = WeatherUniforms(time: elapsedSec, isNight: isNight, isParticle: 1).toData()
        for mat in particleMaterials {
            mat.setValue(partData, forKey: "uWeather")
        }
    }

    public func resetTrackedMaterials() {
        mistMaterials.removeAll()
        particleMaterials.removeAll()
    }

    /// Creates a non-hit-testable GPU weather `SCNNode` seated on a hex diorama.
    public func makeWeatherNode(
        hexId: String,
        sceneId: SceneId,
        hexRadius: Double = HEX_RADIUS,
        device: MTLDevice? = MTLCreateSystemDefaultDevice()
    ) -> SCNNode? {
        let profile = Self.profile(for: sceneId)
        let scale = Float(hexRadius / 2.2)
        let container = SCNNode()
        container.name = "HexWeather_\(hexId)"
        container.categoryBitMask = 1 // Visual-only layer (excluded from hitMaskInteractive/hitMaskHex)

        var seed: UInt64 = 14_695_981_039_346_656_037
        for b in (hexId + sceneId.rawValue).utf8 {
            seed ^= UInt64(b)
            seed &*= 1_099_511_628_211
        }

        if let mist = profile.mist,
           let program = WatercolorMetalPrograms.shared.makeWeatherMistProgram(device: device) {
            let geo = buildBillboardBatch(spec: mist, scale: scale, seed: &seed)
            let mat = SCNMaterial()
            mat.program = program
            mat.isDoubleSided = true
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.blendMode = .alpha
            mat.setValue(WeatherUniforms(time: 0, isNight: isNight, isParticle: 0).toData(), forKey: "uWeather")
            geo.materials = [mat]
            mistMaterials.append(mat)

            let node = SCNNode(geometry: geo)
            node.categoryBitMask = 1
            node.castsShadow = false
            node.renderingOrder = 60
            container.addChildNode(node)
        }

        if let part = profile.particles,
           let program = WatercolorMetalPrograms.shared.makeWeatherParticleProgram(device: device) {
            let geo = buildBillboardBatch(spec: part, scale: scale, seed: &seed)
            let mat = SCNMaterial()
            mat.program = program
            mat.isDoubleSided = true
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.blendMode = .alpha
            mat.setValue(WeatherUniforms(time: 0, isNight: isNight, isParticle: 1).toData(), forKey: "uWeather")
            geo.materials = [mat]
            particleMaterials.append(mat)

            let node = SCNNode(geometry: geo)
            node.categoryBitMask = 1
            node.castsShadow = false
            node.renderingOrder = 65
            container.addChildNode(node)
        }

        return container.childNodes.isEmpty ? nil : container
    }

    // MARK: - Batched Billboard Quad Geometry Builder

    private func nextFloat(_ seed: inout UInt64) -> Float {
        seed &+= 0x9E37_79B9_7F4A_7C15
        var z = seed
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        z = z ^ (z >> 31)
        return Float(z & 0x00FF_FFFF) / Float(0x0100_0000)
    }

    private func buildBillboardBatch(
        spec: LayerSpec,
        scale: Float,
        seed: inout UInt64
    ) -> SCNGeometry {
        let count = spec.count
        let vCount = count * 4
        let iCount = count * 6

        var anchors = [SIMD3<Float>]()
        anchors.reserveCapacity(vCount)
        var motions = [SIMD3<Float>]()
        motions.reserveCapacity(vCount)
        var colors = [SIMD4<Float>]()
        colors.reserveCapacity(vCount)
        var uv0 = [SIMD2<Float>]()
        uv0.reserveCapacity(vCount)
        var uv1 = [SIMD2<Float>]()
        uv1.reserveCapacity(vCount)
        var uv2 = [SIMD2<Float>]()
        uv2.reserveCapacity(vCount)
        var uv3 = [SIMD2<Float>]()
        uv3.reserveCapacity(vCount)
        var indices = [UInt16]()
        indices.reserveCapacity(iCount)

        let corners: [SIMD2<Float>] = [
            SIMD2(0, 0),
            SIMD2(1, 0),
            SIMD2(1, 1),
            SIMD2(0, 1),
        ]

        for i in 0..<count {
            let angle = nextFloat(&seed) * Float.pi * 2.0
            let rad = sqrt(nextFloat(&seed)) * spec.spreadR * scale
            let ax = cos(angle) * rad
            let az = sin(angle) * rad
            let ay = (spec.yMin + (spec.yMax - spec.yMin) * nextFloat(&seed)) * scale
            let anchor = SIMD3<Float>(ax, ay, az)

            let drift = spec.drift * scale
            let w = (spec.wMin + (spec.wMax - spec.wMin) * nextFloat(&seed)) * scale
            let h = (spec.hMin + (spec.hMax - spec.hMin) * nextFloat(&seed)) * scale
            let speed = spec.speedMin + (spec.speedMax - spec.speedMin) * nextFloat(&seed)
            let phaseOffset = nextFloat(&seed)

            let hexCol = spec.colors[Int(nextFloat(&seed) * Float(spec.colors.count)) % spec.colors.count]
            let r = Float((hexCol >> 16) & 0xFF) / 255.0
            let g = Float((hexCol >> 8) & 0xFF) / 255.0
            let b = Float(hexCol & 0xFF) / 255.0
            let a = spec.alphaMin + (spec.alphaMax - spec.alphaMin) * nextFloat(&seed)
            let rgba = SIMD4<Float>(r, g, b, a)

            let baseVertex = UInt16(i * 4)
            for c in corners {
                anchors.append(anchor)
                motions.append(drift)
                colors.append(rgba)
                uv0.append(c)
                uv1.append(SIMD2(w, h))
                uv2.append(SIMD2(speed, phaseOffset))
                uv3.append(SIMD2(spec.flag, 0))
            }

            indices.append(baseVertex + 0)
            indices.append(baseVertex + 1)
            indices.append(baseVertex + 2)
            indices.append(baseVertex + 0)
            indices.append(baseVertex + 2)
            indices.append(baseVertex + 3)
        }

        func makeVec3Source(_ arr: [SIMD3<Float>], semantic: SCNGeometrySource.Semantic) -> SCNGeometrySource {
            let data = arr.withUnsafeBufferPointer { Data(buffer: $0) }
            return SCNGeometrySource(
                data: data,
                semantic: semantic,
                vectorCount: vCount,
                usesFloatComponents: true,
                componentsPerVector: 3,
                bytesPerComponent: MemoryLayout<Float>.size,
                dataOffset: 0,
                dataStride: MemoryLayout<SIMD3<Float>>.stride
            )
        }

        func makeVec2Source(_ arr: [SIMD2<Float>]) -> SCNGeometrySource {
            let data = arr.withUnsafeBufferPointer { Data(buffer: $0) }
            return SCNGeometrySource(
                data: data,
                semantic: .texcoord,
                vectorCount: vCount,
                usesFloatComponents: true,
                componentsPerVector: 2,
                bytesPerComponent: MemoryLayout<Float>.size,
                dataOffset: 0,
                dataStride: MemoryLayout<SIMD2<Float>>.stride
            )
        }

        let colData = colors.withUnsafeBufferPointer { Data(buffer: $0) }
        let colorSource = SCNGeometrySource(
            data: colData,
            semantic: .color,
            vectorCount: vCount,
            usesFloatComponents: true,
            componentsPerVector: 4,
            bytesPerComponent: MemoryLayout<Float>.size,
            dataOffset: 0,
            dataStride: MemoryLayout<SIMD4<Float>>.stride
        )

        let idxData = indices.withUnsafeBufferPointer { Data(buffer: $0) }
        let element = SCNGeometryElement(
            data: idxData,
            primitiveType: .triangles,
            primitiveCount: count * 2,
            bytesPerIndex: MemoryLayout<UInt16>.size
        )

        let geo = SCNGeometry(
            sources: [
                makeVec3Source(anchors, semantic: .vertex),
                makeVec3Source(motions, semantic: .normal),
                colorSource,
                makeVec2Source(uv0),
                makeVec2Source(uv1),
                makeVec2Source(uv2),
                makeVec2Source(uv3),
            ],
            elements: [element]
        )
        // Explicit generous bounding box covering animated particle travel
        let bound = 1.85 * scale
        geo.boundingBox = (
            min: SCNVector3(-bound, 0, -bound),
            max: SCNVector3(bound, 1.8 * scale, bound)
        )
        return geo
    }

    // MARK: - All 37 Lore-Accurate GoT Weather Profiles

    public static func profile(for sceneId: SceneId) -> Profile {
        switch sceneId {
        // 1. Misty Rain & Stormlands Fog
        case .rainwoodStormlands:
            return Profile(
                mist: LayerSpec(
                    count: 26, spreadR: 1.18, yMin: 0.24, yMax: 0.78,
                    wMin: 0.56, wMax: 0.96, hMin: 0.22, hMax: 0.38,
                    drift: SIMD3(0.42, 0.06, 0.14), speedMin: 0.055, speedMax: 0.10,
                    colors: [0xE6F0EC, 0xD8E8E6, 0xF0F4EE], alphaMin: 0.24, alphaMax: 0.35, flag: 0
                ),
                particles: LayerSpec(
                    count: 46, spreadR: 1.24, yMin: 0.20, yMax: 1.32,
                    wMin: 0.011, wMax: 0.016, hMin: 0.18, hMax: 0.27,
                    drift: SIMD3(-0.26, -1.18, 0.08), speedMin: 0.82, speedMax: 1.35,
                    colors: [0xDFEEF5, 0xC9E2EE, 0xF2F8FA], alphaMin: 0.36, alphaMax: 0.54, flag: 0
                )
            )
        case .whisperingWood:
            return Profile(
                mist: LayerSpec(
                    count: 14, spreadR: 1.12, yMin: 0.20, yMax: 0.62,
                    wMin: 0.46, wMax: 0.78, hMin: 0.18, hMax: 0.30,
                    drift: SIMD3(0.32, 0.05, 0.12), speedMin: 0.05, speedMax: 0.09,
                    colors: [0xE4EFE8, 0xD6E6DF], alphaMin: 0.18, alphaMax: 0.27, flag: 0
                ),
                particles: LayerSpec(
                    count: 28, spreadR: 1.18, yMin: 0.22, yMax: 1.22,
                    wMin: 0.010, wMax: 0.014, hMin: 0.15, hMax: 0.22,
                    drift: SIMD3(-0.15, -1.04, 0.06), speedMin: 0.72, speedMax: 1.18,
                    colors: [0xDCEBF2, 0xC8E0EB], alphaMin: 0.28, alphaMax: 0.42, flag: 0
                )
            )
        case .greatWykIronCrags:
            return Profile(
                mist: LayerSpec(
                    count: 16, spreadR: 1.16, yMin: 0.22, yMax: 0.72,
                    wMin: 0.50, wMax: 0.84, hMin: 0.20, hMax: 0.34,
                    drift: SIMD3(-0.44, 0.06, 0.16), speedMin: 0.06, speedMax: 0.11,
                    colors: [0xD8E4EA, 0xC4D4DE], alphaMin: 0.22, alphaMax: 0.32, flag: 0
                ),
                particles: LayerSpec(
                    count: 32, spreadR: 1.22, yMin: 0.20, yMax: 1.25,
                    wMin: 0.011, wMax: 0.015, hMin: 0.17, hMax: 0.24,
                    drift: SIMD3(-0.32, -1.12, 0.10), speedMin: 0.85, speedMax: 1.32,
                    colors: [0xD6E6EF, 0xBED6E3], alphaMin: 0.32, alphaMax: 0.46, flag: 0
                )
            )

        // 2. Sacred Weirwood Mist & Tumbling Crimson / Autumn Leaves
        case .wolfswoodGodswood, .isleOfFaces:
            return Profile(
                mist: LayerSpec(
                    count: 14, spreadR: 1.10, yMin: 0.15, yMax: 0.50,
                    wMin: 0.44, wMax: 0.78, hMin: 0.16, hMax: 0.27,
                    drift: SIMD3(0.26, 0.04, 0.12), speedMin: 0.045, speedMax: 0.08,
                    colors: [0xE6F2F0, 0xD8EAE8], alphaMin: 0.20, alphaMax: 0.30, flag: 0
                ),
                particles: LayerSpec(
                    count: 28, spreadR: 1.06, yMin: 0.20, yMax: 1.04,
                    wMin: 0.036, wMax: 0.054, hMin: 0.025, hMax: 0.038,
                    drift: SIMD3(0.25, -0.70, 0.15), speedMin: 0.12, speedMax: 0.22,
                    colors: [0xD63B36, 0xE8584C, 0xC22B2B], alphaMin: 0.72, alphaMax: 0.92, flag: 2
                )
            )
        case .kingswoodHunt, .deepwoodMotte:
            return Profile(
                mist: LayerSpec(
                    count: 8, spreadR: 1.05, yMin: 0.18, yMax: 0.54,
                    wMin: 0.42, wMax: 0.70, hMin: 0.16, hMax: 0.26,
                    drift: SIMD3(0.24, 0.04, 0.10), speedMin: 0.04, speedMax: 0.075,
                    colors: [0xEEF0E4, 0xE2E9DC], alphaMin: 0.14, alphaMax: 0.22, flag: 0
                ),
                particles: LayerSpec(
                    count: 22, spreadR: 1.08, yMin: 0.22, yMax: 1.05,
                    wMin: 0.034, wMax: 0.048, hMin: 0.022, hMax: 0.034,
                    drift: SIMD3(0.26, -0.64, 0.12), speedMin: 0.11, speedMax: 0.20,
                    colors: sceneId == .kingswoodHunt ? [0xD9822B, 0xE8A838, 0xC25629] : [0x88A878, 0xD4B062],
                    alphaMin: 0.65, alphaMax: 0.85, flag: 2
                )
            )

        // 3. Northern Snowfall & Arctic Shimmer
        case .hauntedForest, .theWallCastleBlack, .landsOfAlwaysWinter, .eyrieGiantsLance:
            let heavy = (sceneId == .landsOfAlwaysWinter || sceneId == .theWallCastleBlack)
            return Profile(
                mist: LayerSpec(
                    count: heavy ? 16 : 10, spreadR: 1.15, yMin: 0.18, yMax: 0.72,
                    wMin: 0.48, wMax: 0.82, hMin: 0.18, hMax: 0.30,
                    drift: SIMD3(0.36, 0.03, -0.14), speedMin: 0.055, speedMax: 0.095,
                    colors: [0xE4F2FC, 0xCFE6F8], alphaMin: 0.18, alphaMax: 0.28, flag: 0
                ),
                particles: LayerSpec(
                    count: heavy ? 40 : 28, spreadR: 1.22, yMin: 0.20, yMax: 1.35,
                    wMin: 0.026, wMax: 0.042, hMin: 0.026, hMax: 0.042,
                    drift: SIMD3(0.24, -0.82, 0.10), speedMin: 0.20, speedMax: 0.38,
                    colors: [0xF6FBFF, 0xDCF0FF, 0xFFFFFF], alphaMin: 0.65, alphaMax: 0.90, flag: 1
                )
            )

        // 4. Volcanic Embers, Hearth Sparks & Ash Plumes
        case .dragonstoneObsidian, .oldValyriaVolcanoes, .lannisportKilns, .harrenhalGodseye:
            let volcano = (sceneId == .oldValyriaVolcanoes || sceneId == .dragonstoneObsidian)
            return Profile(
                mist: LayerSpec(
                    count: volcano ? 16 : 10, spreadR: 0.92, yMin: 0.36, yMax: 1.10,
                    wMin: 0.42, wMax: 0.76, hMin: 0.22, hMax: 0.36,
                    drift: SIMD3(0.22, 0.46, 0.12), speedMin: 0.06, speedMax: 0.11,
                    colors: volcano ? [0x4A4448, 0x625654] : [0x6E645C, 0x84766A],
                    alphaMin: 0.18, alphaMax: 0.30, flag: 1
                ),
                particles: LayerSpec(
                    count: volcano ? 34 : 20, spreadR: 0.96, yMin: 0.24, yMax: 1.28,
                    wMin: 0.022, wMax: 0.036, hMin: 0.022, hMax: 0.036,
                    drift: SIMD3(0.18, 0.78, 0.10), speedMin: 0.22, speedMax: 0.42,
                    colors: [0xFF8C32, 0xFFD068, 0xFF4D1A], alphaMin: 0.72, alphaMax: 0.95, flag: 3
                )
            )

        // 5. Waterfall Spray & Coastal Sea Mist
        case .valeAlyssasTears, .tarthSapphireDowns, .bearIslandMoors, .sunspearWaterGardens, .redKeepCrimsonCliffs:
            return Profile(
                mist: LayerSpec(
                    count: 14, spreadR: 1.12, yMin: 0.16, yMax: 0.62,
                    wMin: 0.44, wMax: 0.76, hMin: 0.18, hMax: 0.30,
                    drift: SIMD3(0.28, 0.06, 0.14), speedMin: 0.048, speedMax: 0.088,
                    colors: [0xEAF5FA, 0xD8ECF5], alphaMin: 0.18, alphaMax: 0.28, flag: 0
                ),
                particles: LayerSpec(
                    count: 20, spreadR: 0.95, yMin: 0.18, yMax: 0.95,
                    wMin: 0.022, wMax: 0.034, hMin: 0.022, hMax: 0.034,
                    drift: SIMD3(0.14, 0.26, 0.10), speedMin: 0.18, speedMax: 0.34,
                    colors: [0xF0FAFF, 0xD4EEFA], alphaMin: 0.45, alphaMax: 0.70, flag: 1
                )
            )

        // 6. Desert Sand Wisps & Warm Essos Breeze
        case .dornePrincesPass, .redWasteVaesTolorro, .astaporRedPyramids, .meereenGreatPyramid, .dothrakiSea:
            return Profile(
                mist: LayerSpec(
                    count: 12, spreadR: 1.16, yMin: 0.14, yMax: 0.46,
                    wMin: 0.52, wMax: 0.86, hMin: 0.15, hMax: 0.24,
                    drift: SIMD3(0.56, 0.04, 0.16), speedMin: 0.075, speedMax: 0.13,
                    colors: [0xEED8B4, 0xE2C498], alphaMin: 0.14, alphaMax: 0.23, flag: 2
                ),
                particles: LayerSpec(
                    count: 18, spreadR: 1.12, yMin: 0.16, yMax: 0.72,
                    wMin: 0.020, wMax: 0.030, hMin: 0.020, hMax: 0.030,
                    drift: SIMD3(0.48, 0.08, 0.12), speedMin: 0.22, speedMax: 0.40,
                    colors: [0xF6DFA8, 0xE8C888], alphaMin: 0.38, alphaMax: 0.58, flag: 1
                )
            )

        // 7. Sunlit Golden Harvest Pollen & Soft Meadow Fireflies
        default:
            return Profile(
                mist: LayerSpec(
                    count: 7, spreadR: 1.04, yMin: 0.18, yMax: 0.48,
                    wMin: 0.42, wMax: 0.68, hMin: 0.14, hMax: 0.22,
                    drift: SIMD3(0.22, 0.04, 0.10), speedMin: 0.04, speedMax: 0.07,
                    colors: [0xF6F2E0, 0xECE8D4], alphaMin: 0.10, alphaMax: 0.18, flag: 0
                ),
                particles: LayerSpec(
                    count: 20, spreadR: 1.10, yMin: 0.20, yMax: 0.96,
                    wMin: 0.022, wMax: 0.034, hMin: 0.022, hMax: 0.034,
                    drift: SIMD3(0.16, 0.18, 0.10), speedMin: 0.12, speedMax: 0.24,
                    colors: [0xFFE68A, 0xFFF2B8, 0xF2C85B], alphaMin: 0.48, alphaMax: 0.74, flag: 3
                )
            )
        }
    }
}
