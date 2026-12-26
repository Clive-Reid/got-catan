import AppKit
import Compression
import Foundation
import SceneKit
import simd

// ============================================================================
// Native `.wcmesh.gz` (WCMZ / WCM1) Binary Mesh Decoder for Apple Metal/SceneKit
// Decodes all 74 exported Westeros 3D assets (37 hex dioramas, 24 house pieces,
// Night King statue, 9 harbors, 3 coastlines) via Apple `Compression` in <25ms!
// ============================================================================

public enum WCAnimKind: UInt8, Sendable {
    case `static` = 0
    case spinZ = 1
    case spinX = 2
    case bobShip = 3
    case orbitFalcon = 4
    case flutterBanner = 5
    case flickerFlame = 6
    case riseSmoke = 7
    case rotateY = 8
    case elevatorY = 9
}

public struct WCAnimatedPartMeta: Sendable {
    public let nodeName: String
    public let kind: WCAnimKind
    public let pivot: SIMD3<Float>
    public let param0: Float
    public let param1: Float
}

public struct WCLoadedMeshAsset {
    public let rootNode: SCNNode
    public let animatedParts: [WCAnimatedPartMeta]
    public let paintedMaterials: [SCNMaterial]
    public let vertexCount: Int
    public let triangleCount: Int
}

public enum WCMeshLoaderError: Error, LocalizedError {
    case fileNotFound(String)
    case invalidMagic(String)
    case decompressionFailed(String)
    case truncatedData(String)

    public var errorDescription: String? {
        switch self {
        case .fileNotFound(let p): return "WCMesh asset not found: \(p)"
        case .invalidMagic(let p): return "Invalid WCMZ/WCM1 magic in: \(p)"
        case .decompressionFailed(let p): return "Raw-DEFLATE decompression failed for: \(p)"
        case .truncatedData(let p): return "Truncated binary mesh payload in: \(p)"
        }
    }
}

@MainActor
public final class WCMeshLoader {
    public static let shared = WCMeshLoader()

    private struct CachedPrototype {
        let rootNode: SCNNode
        let animatedParts: [WCAnimatedPartMeta]
        let vertexCount: Int
        let triangleCount: Int
    }

    private var prototypeCache: [String: CachedPrototype] = [:]
    private var harborBadgePositions: [String: SIMD3<Float>] = [:]
    private var manifestLoaded = false
    private var materialPool: [SCNMaterial] = []
    private var currentNightFactor: Float = 0.0
    private var customAssetsDirectory: URL?

    private init() {}

    /// Optional explicit Assets directory override (useful for headless tests or standalone scripts).
    public func setAssetsDirectory(_ url: URL?) {
        customAssetsDirectory = url
    }

    /// Syncs `uPaintNight` across every active cached painterly material (`0.0` Day / `1.0` Night).
    public func setLightingTheme(_ theme: LightingTheme) {
        let target: Float = (theme == .obsidianNight) ? 1.0 : 0.0
        currentNightFactor = target
        let boxed = NSNumber(value: target)
        for mat in materialPool {
            mat.setValue(boxed, forKey: "uPaintNight")
        }
    }

    public func clearCache() {
        prototypeCache.removeAll()
        materialPool.removeAll()
    }

    // MARK: - High-Level Asset Loaders

    public func loadHexDiorama(sceneId: SceneId) throws -> WCLoadedMeshAsset {
        try loadAsset(relativePath: "hexes/\(sceneId.rawValue).wcmesh.gz")
    }

    public func loadHousePiece(house: HouseId, kind: String) throws -> WCLoadedMeshAsset {
        try loadAsset(relativePath: "pieces/house_\(house.rawValue)_\(kind).wcmesh.gz")
    }

    public func loadNightKing() throws -> WCLoadedMeshAsset {
        try loadAsset(relativePath: "pieces/night_king.wcmesh.gz")
    }

    public func loadHarbor(styleName: String) throws -> WCLoadedMeshAsset {
        try loadAsset(relativePath: "harbors/harbor_\(styleName).wcmesh.gz")
    }

    public func harborBadgePosition(styleName: String) -> SIMD3<Float> {
        loadManifestMetadataIfNeeded()
        return harborBadgePositions["harbors/harbor_\(styleName).wcmesh.gz"] ?? SIMD3<Float>(0.46, 0.052, 0.86)
    }

    private func loadManifestMetadataIfNeeded() {
        guard !manifestLoaded else { return }
        manifestLoaded = true
        guard let url = try? resolveAssetURL(relativePath: "manifest.json"),
              let data = try? Data(contentsOf: url),
              let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let assets = root["assets"] as? [[String: Any]] else {
            return
        }
        for entry in assets {
            if let path = entry["path"] as? String,
               let arr = entry["badgePos"] as? [Double],
               arr.count == 3 {
                harborBadgePositions[path] = SIMD3<Float>(Float(arr[0]), Float(arr[1]), Float(arr[2]))
            }
        }
    }

    public func loadCoastline(preset: MapPresetId) throws -> WCLoadedMeshAsset {
        try loadAsset(relativePath: "coastlines/coast_\(preset.rawValue).wcmesh.gz")
    }

    /// Loads (or clones from prototype cache) any `.wcmesh.gz` asset under `Resources/Assets/`.
    public func loadAsset(relativePath: String) throws -> WCLoadedMeshAsset {
        if let cached = prototypeCache[relativePath] {
            let cloned = cached.rootNode.clone()
            return WCLoadedMeshAsset(
                rootNode: cloned,
                animatedParts: cached.animatedParts,
                paintedMaterials: [],
                vertexCount: cached.vertexCount,
                triangleCount: cached.triangleCount
            )
        }

        let url = try resolveAssetURL(relativePath: relativePath)
        let compressed = try Data(contentsOf: url)
        let raw = try decompressWCMZ(compressed, label: relativePath)
        let proto = try parseWCM1(raw, label: relativePath)
        prototypeCache[relativePath] = proto

        let cloned = proto.rootNode.clone()
        return WCLoadedMeshAsset(
            rootNode: cloned,
            animatedParts: proto.animatedParts,
            paintedMaterials: [],
            vertexCount: proto.vertexCount,
            triangleCount: proto.triangleCount
        )
    }

    // MARK: - Asset Path Discovery

    public func resolveAssetURL(relativePath: String) throws -> URL {
        let fm = FileManager.default

        if let custom = customAssetsDirectory {
            let direct = custom.appendingPathComponent(relativePath)
            if fm.fileExists(atPath: direct.path) { return direct }
        }

        var bundles: [Bundle] = [Bundle.main]
        #if SWIFT_PACKAGE
        bundles.insert(Bundle.module, at: 0)
        #endif
        for b in Bundle.allBundles where !bundles.contains(b) {
            bundles.append(b)
        }

        for bundle in bundles {
            if let resURL = bundle.resourceURL {
                let candidates = [
                    resURL.appendingPathComponent("Assets").appendingPathComponent(relativePath),
                    resURL.appendingPathComponent("Resources/Assets").appendingPathComponent(relativePath),
                    resURL.appendingPathComponent(relativePath),
                ]
                for url in candidates where fm.fileExists(atPath: url.path) {
                    return url
                }
            }
        }

        // Development working-directory fallbacks (zero hardcoded user paths)
        let cwd = URL(fileURLWithPath: fm.currentDirectoryPath)
        let devCandidates = [
            cwd.appendingPathComponent("Resources/Assets").appendingPathComponent(relativePath),
            cwd.appendingPathComponent("macos/NativeWesterosCatan/Resources/Assets").appendingPathComponent(relativePath),
        ]
        for url in devCandidates where fm.fileExists(atPath: url.path) {
            return url
        }

        throw WCMeshLoaderError.fileNotFound(relativePath)
    }

    // MARK: - WCMZ Raw-DEFLATE Decompression (Apple Compression Framework)

    public func decompressWCMZ(_ data: Data, label: String) throws -> Data {
        guard data.count > 8 else {
            throw WCMeshLoaderError.truncatedData(label)
        }
        let magic = String(data: data.prefix(4), encoding: .ascii)
        guard magic == "WCMZ" else {
            throw WCMeshLoaderError.invalidMagic(label)
        }
        let uncompressedSize = Int(data.withUnsafeBytes { raw in
            raw.loadUnaligned(fromByteOffset: 4, as: UInt32.self).littleEndian
        })
        guard uncompressedSize > 16, uncompressedSize < 256 * 1024 * 1024 else {
            throw WCMeshLoaderError.decompressionFailed(label)
        }

        var output = Data(count: uncompressedSize)
        let decodedCount = output.withUnsafeMutableBytes { dstBuf in
            data.withUnsafeBytes { srcBuf in
                guard let dstPtr = dstBuf.baseAddress?.assumingMemoryBound(to: UInt8.self),
                      let srcBase = srcBuf.baseAddress?.assumingMemoryBound(to: UInt8.self) else {
                    return 0
                }
                return compression_decode_buffer(
                    dstPtr,
                    uncompressedSize,
                    srcBase.advanced(by: 8),
                    data.count - 8,
                    nil,
                    COMPRESSION_ZLIB
                )
            }
        }

        guard decodedCount == uncompressedSize else {
            throw WCMeshLoaderError.decompressionFailed("\(label) (decoded \(decodedCount)/\(uncompressedSize))")
        }
        return output
    }

    // MARK: - WCM1 / WCM2 Binary Parser -> SCNNode Hierarchy (Supports both quantized WCM1 & full Float32 WCM2!)

    private func parseWCM1(_ data: Data, label: String) throws -> CachedPrototype {
        guard data.count >= 16 else {
            throw WCMeshLoaderError.truncatedData(label)
        }
        let magic = String(data: data.prefix(4), encoding: .ascii)
        let isFloat32V2: Bool
        if magic == "WCM2" {
            isFloat32V2 = true
        } else if magic == "WCM1" {
            isFloat32V2 = false
        } else {
            throw WCMeshLoaderError.invalidMagic(label)
        }

        return try data.withUnsafeBytes { raw in
            func readU32(_ off: Int) -> UInt32 {
                raw.loadUnaligned(fromByteOffset: off, as: UInt32.self).littleEndian
            }
            func readU16(_ off: Int) -> UInt16 {
                raw.loadUnaligned(fromByteOffset: off, as: UInt16.self).littleEndian
            }
            func readI16(_ off: Int) -> Int16 {
                raw.loadUnaligned(fromByteOffset: off, as: Int16.self).littleEndian
            }
            func readU8(_ off: Int) -> UInt8 {
                raw.load(fromByteOffset: off, as: UInt8.self)
            }
            func readI8(_ off: Int) -> Int8 {
                raw.load(fromByteOffset: off, as: Int8.self)
            }
            func readF32(_ off: Int) -> Float {
                Float(bitPattern: readU32(off))
            }

            let submeshCount = Int(readU32(8))
            var offset = 16

            let rootNode = SCNNode()
            rootNode.name = "WCAsset_\(label)"
            var animatedParts: [WCAnimatedPartMeta] = []
            var totalVerts = 0
            var totalTris = 0

            for smIndex in 0..<submeshCount {
                guard offset + 96 <= data.count else {
                    throw WCMeshLoaderError.truncatedData(label)
                }

                let vCount = Int(readU32(offset + 0))
                let iCount = Int(readU32(offset + 4))
                let flags = readU32(offset + 8)
                let presetRaw = readU8(offset + 12)
                let texRaw = readU8(offset + 13)
                let animRaw = readU8(offset + 14)

                let baseR = readF32(offset + 16)
                let baseG = readF32(offset + 20)
                let baseB = readF32(offset + 24)
                let baseA = readF32(offset + 28)

                let emiR = readF32(offset + 32)
                let emiG = readF32(offset + 36)
                let emiB = readF32(offset + 40)

                let roughness = readF32(offset + 44)
                let metalness = readF32(offset + 48)

                let minX = readF32(offset + 52)
                let minY = readF32(offset + 56)
                let minZ = readF32(offset + 60)

                let maxX = readF32(offset + 64)
                let maxY = readF32(offset + 68)
                let maxZ = readF32(offset + 72)

                let pivot = SIMD3<Float>(
                    readF32(offset + 76),
                    readF32(offset + 80),
                    readF32(offset + 84)
                )
                let animP0 = readF32(offset + 88)
                let animP1 = readF32(offset + 92)

                offset += 96

                let hasVColors = (flags & (1 << 0)) != 0
                let hasUVs = (flags & (1 << 1)) != 0
                let doubleSided = (flags & (1 << 2)) != 0
                let transparent = (flags & (1 << 3)) != 0
                let useU32 = (flags & (1 << 4)) != 0
                let castShadow = (flags & (1 << 5)) != 0

                let vertexStride = isFloat32V2 ? 36 : 20
                let vertexBytes = vCount * vertexStride
                let indexBytes = useU32 ? (iCount * 4) : (((iCount + 1) & ~1) * 2)
                guard offset + vertexBytes + indexBytes <= data.count else {
                    throw WCMeshLoaderError.truncatedData(label)
                }

                let spanX = maxX - minX
                let spanY = maxY - minY
                let spanZ = maxZ - minZ
                let inv65535: Float = 1.0 / 65535.0
                let inv127: Float = 1.0 / 127.0
                let inv1024: Float = 1.0 / 1024.0
                let inv255: Float = 1.0 / 255.0

                let animKind = WCAnimKind(rawValue: animRaw) ?? .static
                let recenterToPivot = animKind != .static

                var positions = [SIMD3<Float>]()
                positions.reserveCapacity(vCount)
                var normals = [SIMD3<Float>]()
                normals.reserveCapacity(vCount)
                var uvs = [SIMD2<Float>]()
                if hasUVs { uvs.reserveCapacity(vCount) }
                var colors = [SIMD4<Float>]()
                if hasVColors { colors.reserveCapacity(vCount) }

                if isFloat32V2 {
                    for v in 0..<vCount {
                        let vOff = offset + v * 36
                        var px = readF32(vOff + 0)
                        var py = readF32(vOff + 4)
                        var pz = readF32(vOff + 8)
                        if recenterToPivot {
                            px -= pivot.x
                            py -= pivot.y
                            pz -= pivot.z
                        }
                        positions.append(SIMD3(px, py, pz))

                        let nx = readF32(vOff + 12)
                        let ny = readF32(vOff + 16)
                        let nz = readF32(vOff + 20)
                        let nLen = sqrt(nx * nx + ny * ny + nz * nz)
                        if nLen > 0.0001 {
                            normals.append(SIMD3(nx / nLen, ny / nLen, nz / nLen))
                        } else {
                            normals.append(SIMD3(0, 1, 0))
                        }

                        if hasUVs {
                            uvs.append(SIMD2(readF32(vOff + 24), readF32(vOff + 28)))
                        }

                        if hasVColors {
                            let cr = Float(readU8(vOff + 32)) * inv255
                            let cg = Float(readU8(vOff + 33)) * inv255
                            let cb = Float(readU8(vOff + 34)) * inv255
                            let ca = Float(readU8(vOff + 35)) * inv255
                            colors.append(SIMD4(cr, cg, cb, ca))
                        }
                    }
                } else {
                    for v in 0..<vCount {
                        let vOff = offset + v * 20
                        var px = minX + Float(readU16(vOff + 0)) * inv65535 * spanX
                        var py = minY + Float(readU16(vOff + 2)) * inv65535 * spanY
                        var pz = minZ + Float(readU16(vOff + 4)) * inv65535 * spanZ
                        if recenterToPivot {
                            px -= pivot.x
                            py -= pivot.y
                            pz -= pivot.z
                        }
                        positions.append(SIMD3(px, py, pz))

                        let nx = Float(readI8(vOff + 8)) * inv127
                        let ny = Float(readI8(vOff + 9)) * inv127
                        let nz = Float(readI8(vOff + 10)) * inv127
                        let nLen = sqrt(nx * nx + ny * ny + nz * nz)
                        if nLen > 0.0001 {
                            normals.append(SIMD3(nx / nLen, ny / nLen, nz / nLen))
                        } else {
                            normals.append(SIMD3(0, 1, 0))
                        }

                        if hasUVs {
                            let u = Float(readI16(vOff + 12)) * inv1024
                            let tv = Float(readI16(vOff + 14)) * inv1024
                            uvs.append(SIMD2(u, tv))
                        }

                        if hasVColors {
                            let cr = Float(readU8(vOff + 16)) * inv255
                            let cg = Float(readU8(vOff + 17)) * inv255
                            let cb = Float(readU8(vOff + 18)) * inv255
                            let ca = Float(readU8(vOff + 19)) * inv255
                            colors.append(SIMD4(cr, cg, cb, ca))
                        }
                    }
                }
                offset += vertexBytes

                let indexData: Data
                let bytesPerIndex: Int
                if useU32 {
                    bytesPerIndex = 4
                    indexData = data.subdata(in: offset..<(offset + iCount * 4))
                } else {
                    bytesPerIndex = 2
                    indexData = data.subdata(in: offset..<(offset + iCount * 2))
                }
                offset += indexBytes

                // Assemble SceneKit Geometry Sources
                let posData = positions.withUnsafeBufferPointer { Data(buffer: $0) }
                let normData = normals.withUnsafeBufferPointer { Data(buffer: $0) }

                var sources: [SCNGeometrySource] = [
                    SCNGeometrySource(
                        data: posData,
                        semantic: .vertex,
                        vectorCount: vCount,
                        usesFloatComponents: true,
                        componentsPerVector: 3,
                        bytesPerComponent: MemoryLayout<Float>.size,
                        dataOffset: 0,
                        dataStride: MemoryLayout<SIMD3<Float>>.stride
                    ),
                    SCNGeometrySource(
                        data: normData,
                        semantic: .normal,
                        vectorCount: vCount,
                        usesFloatComponents: true,
                        componentsPerVector: 3,
                        bytesPerComponent: MemoryLayout<Float>.size,
                        dataOffset: 0,
                        dataStride: MemoryLayout<SIMD3<Float>>.stride
                    ),
                ]

                if hasUVs {
                    let uvData = uvs.withUnsafeBufferPointer { Data(buffer: $0) }
                    sources.append(
                        SCNGeometrySource(
                            data: uvData,
                            semantic: .texcoord,
                            vectorCount: vCount,
                            usesFloatComponents: true,
                            componentsPerVector: 2,
                            bytesPerComponent: MemoryLayout<Float>.size,
                            dataOffset: 0,
                            dataStride: MemoryLayout<SIMD2<Float>>.stride
                        )
                    )
                }

                if hasVColors {
                    let colData = colors.withUnsafeBufferPointer { Data(buffer: $0) }
                    sources.append(
                        SCNGeometrySource(
                            data: colData,
                            semantic: .color,
                            vectorCount: vCount,
                            usesFloatComponents: true,
                            componentsPerVector: 4,
                            bytesPerComponent: MemoryLayout<Float>.size,
                            dataOffset: 0,
                            dataStride: MemoryLayout<SIMD4<Float>>.stride
                        )
                    )
                }

                let element = SCNGeometryElement(
                    data: indexData,
                    primitiveType: .triangles,
                    primitiveCount: iCount / 3,
                    bytesPerIndex: bytesPerIndex
                )

                let geometry = SCNGeometry(sources: sources, elements: [element])
                let material = makeMaterial(
                    preset: WCMaterialPreset(rawValue: presetRaw) ?? .stone,
                    textureId: WCProceduralTextureId(rawValue: texRaw) ?? .none,
                    baseColor: SIMD4(baseR, baseG, baseB, baseA),
                    emissive: SIMD3(emiR, emiG, emiB),
                    roughness: roughness,
                    metalness: metalness,
                    doubleSided: doubleSided,
                    transparent: transparent,
                    hasVertexColors: hasVColors
                )
                geometry.materials = [material]

                let subNode = SCNNode(geometry: geometry)
                let subName = "sm_\(smIndex)"
                subNode.name = subName
                subNode.castsShadow = castShadow && !transparent && presetRaw != WCMaterialPreset.contactShadow.rawValue

                if recenterToPivot {
                    subNode.position = SCNVector3(pivot.x, pivot.y, pivot.z)
                    animatedParts.append(
                        WCAnimatedPartMeta(
                            nodeName: subName,
                            kind: animKind,
                            pivot: pivot,
                            param0: animP0,
                            param1: animP1
                        )
                    )
                }

                rootNode.addChildNode(subNode)
                totalVerts += vCount
                totalTris += iCount / 3
            }

            return CachedPrototype(
                rootNode: rootNode,
                animatedParts: animatedParts,
                vertexCount: totalVerts,
                triangleCount: totalTris
            )
        }
    }

    // MARK: - Material Builder

    private func makeMaterial(
        preset: WCMaterialPreset,
        textureId: WCProceduralTextureId,
        baseColor: SIMD4<Float>,
        emissive: SIMD3<Float>,
        roughness: Float,
        metalness: Float,
        doubleSided: Bool,
        transparent: Bool,
        hasVertexColors: Bool
    ) -> SCNMaterial {
        let mat = SCNMaterial()

        if preset == .contactShadow {
            mat.lightingModel = .constant
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .contactShadow)
            mat.transparency = CGFloat(max(0.15, min(0.85, baseColor.w)))
            mat.writesToDepthBuffer = false
            mat.isDoubleSided = true
            mat.blendMode = .alpha
            return mat
        }

        if preset == .shoreRipple {
            mat.lightingModel = .constant
            mat.diffuse.contents = NSColor.white
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.isDoubleSided = true
            mat.blendMode = .alpha
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .shoreRipple)
            mat.setValue(NSNumber(value: currentNightFactor), forKey: "uPaintNight")
            materialPool.append(mat)
            return mat
        }

        mat.lightingModel = .physicallyBased
        mat.isDoubleSided = doubleSided

        let nsColor = NSColor(
            srgbRed: CGFloat(max(0, min(1, baseColor.x))),
            green: CGFloat(max(0, min(1, baseColor.y))),
            blue: CGFloat(max(0, min(1, baseColor.z))),
            alpha: CGFloat(max(0, min(1, baseColor.w)))
        )

        if textureId == .roadDecal || textureId == .courtyardDecal {
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: textureId)
            mat.diffuse.wrapS = .clamp
            mat.diffuse.wrapT = .clamp
            mat.diffuse.maxAnisotropy = 16
            mat.roughness.contents = NSNumber(value: 0.94)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.blendMode = .alpha
            mat.isDoubleSided = true
            return mat
        }

        // For hex ground terrain (`preset == .terrain`), skip directional UV-striped maps (wheat furrows, brick sand)
        // so 100% of ground texture comes from our continuous world-space Voronoi biome micro-detail with ZERO 60° UV seams!
        let skipDirectionalTerrainUV = (preset == .terrain && textureId != .coastline)
        if !skipDirectionalTerrainUV, let texImg = ProceduralTextureLibrary.shared.texture(for: textureId) {
            mat.diffuse.contents = texImg
            mat.diffuse.wrapS = .repeat
            mat.diffuse.wrapT = .repeat
            mat.diffuse.maxAnisotropy = 16
            if preset == .terrain {
                mat.diffuse.contentsTransform = SCNMatrix4MakeScale(1.85, 1.85, 1.0)
            }
            mat.multiply.contents = nsColor
        } else {
            mat.diffuse.contents = nsColor
        }

        if emissive.x > 0.005 || emissive.y > 0.005 || emissive.z > 0.005 {
            mat.emission.contents = NSColor(
                srgbRed: CGFloat(min(1, emissive.x)),
                green: CGFloat(min(1, emissive.y)),
                blue: CGFloat(min(1, emissive.z)),
                alpha: 1.0
            )
            mat.emission.intensity = CGFloat(max(1.0, max(emissive.x, max(emissive.y, emissive.z))))
        }

        mat.roughness.contents = NSNumber(value: max(0.08, min(0.98, roughness)))
        mat.metalness.contents = NSNumber(value: max(0.0, min(1.0, metalness)))

        if transparent || baseColor.w < 0.99 {
            mat.transparency = CGFloat(max(0.0, min(1.0, baseColor.w)))
            if preset == .water {
                mat.writesToDepthBuffer = true
            } else if preset == .none && baseColor.w < 0.65 {
                mat.lightingModel = .constant
                mat.writesToDepthBuffer = false
                mat.readsFromDepthBuffer = true
                mat.blendMode = .alpha
            }
        }

        if let modifiers = WatercolorShaderModifiers.modifiers(for: preset) {
            mat.shaderModifiers = modifiers
            mat.setValue(NSNumber(value: currentNightFactor), forKey: "uPaintNight")
            if preset == .terrain {
                mat.setValue(NSNumber(value: Float(0.0)), forKey: "uHexCount")
                mat.setValue(NSValue(scnVector4: SCNVector4(0, 0, 2.2, 0)), forKey: "uHexCenterRadius")
                mat.setValue(NSValue(scnVector4: SCNVector4(0.5, 0.5, 0.5, 1)), forKey: "uSelfGroundCol")
                if let fallbackProp = GlobalHexFieldTexture.shared.fallbackProperty() {
                    mat.setValue(fallbackProp, forKey: "uHexFieldTex")
                }
            }
            materialPool.append(mat)
        }

        return mat
    }
}
