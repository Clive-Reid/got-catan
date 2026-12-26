import AppKit
import Foundation
import SceneKit
import simd

// ============================================================================
// Concept Sheet 08 — Seamless 6-Way World Connections for Pure Native Apple Metal
// Builds dynamic, board-level geographic continuity across ANY randomized
// 19 / 30 / 37-hex Westeros island (strictly clearing all hex vertices >= 0.45,
// edge road corridors >= 0.22, and Harbor sheltered basins):
//   1. Continuous Cross-Hex Flowing River Network + Sandy Estuarine Sea Deltas
//   2. Continuous Cross-Hex Country Roads (Vaes Dothrak Horse-Gate Godsway +
//      Regional Trails + Landward Trade Access Roads from EVERY Coastal Harbor!)
//   3. Watertight Non-Hexagonal Organic Island Headlands, Sheltered Golden
//      Crescent Cove Beaches below Stratified Coastal Cliffs, Translucent
//      Pale-Jade Shallow Cove Water w/ Animated Curling Wave Arcs & Sea-Stacks
//   4. Cross-Hex Woodland Canopy Bridges (forest <-> forest)
//   5. Cross-Hex Mountain Ridge Spurs (mountains <-> mountains / hills)
//   6. Cross-Hex Pastoral Hedgerows, Dry-Stone Farm Walls & Hay Bales
// ============================================================================

@MainActor
public final class BoardWorldConnectionsBuilder {
    public struct BuildResult {
        public let rootNode: SCNNode
        public let dynamicNightMaterials: [SCNMaterial]
    }

    private static let riverScenes: Set<SceneId> = [
        .valeAlyssasTears,
        .riverrunWatermills,
        .kingswoodHunt,
        .whisperingWood,
        .rainwoodStormlands,
        .tumbletonMarket,
        .lhazarLambValleys,
    ]

    private static let countryRoadScenes: Set<SceneId> = [
        .dothrakiSea,
        .reachGoldengrove,
        .arborTerraces,
        .blackwaterGranaries,
        .dornePrincesPass,
        .whisperingWood,
        .tumbletonMarket,
        .hornHillDowns,
        .hauntedForest,
        .deepwoodMotte,
    ]

    private static let winterScenes: Set<SceneId> = [
        .landsOfAlwaysWinter,
        .theWallCastleBlack,
        .hauntedForest,
        .eyrieGiantsLance,
    ]

    private static let volcanicScenes: Set<SceneId> = [
        .dragonstoneObsidian,
        .oldValyriaVolcanoes,
        .greatWykIronCrags,
    ]

    /// Builds the complete 6-way board-level seamless world connections group for the active board.
    public static func build(
        tiles: [HexTile],
        harbors: [HarborSite],
        topology: BoardTopology,
        isNight: Bool,
        groundColorProvider: (SceneId) -> SIMD3<Float>,
        cliffColorProvider: (SceneId) -> SIMD3<Float>
    ) -> BuildResult {
        let root = SCNNode()
        root.name = "BoardWorldConnections"
        root.categoryBitMask = 1
        var trackedMaterials: [SCNMaterial] = []

        var tileById: [String: HexTile] = [:]
        for t in tiles { tileById[t.id] = t }

        let harborEdgeIds = Set(harbors.map { $0.coastalEdgeId })
        let harborKeepouts: [SIMD2<Float>] = harbors.compactMap { h in
            guard let e = topology.edgeById[h.coastalEdgeId] else { return nil }
            let mx = Float((e.midpoint.x + h.oceanPos.x) * 0.5)
            let mz = Float((e.midpoint.z + h.oceanPos.z) * 0.5)
            return SIMD2(mx, mz)
        }

        // 1. Watertight Non-Hexagonal Organic Island Coastline + Crescent Cove Beaches +
        //    Stratified Cliffs + Translucent Pale-Jade Shallow Water + Offshore Sea-Stacks
        let coastRes = buildOrganicIslandCoastline(
            tiles: tiles,
            tileById: tileById,
            harborEdgeIds: harborEdgeIds,
            harborKeepouts: harborKeepouts,
            topology: topology,
            isNight: isNight,
            groundColorProvider: groundColorProvider,
            cliffColorProvider: cliffColorProvider
        )
        root.addChildNode(coastRes.node)
        trackedMaterials.append(contentsOf: coastRes.materials)

        // 2. Continuous Cross-Hex Flowing River Network & Harbor-Safe Sandy Estuarine Sea Deltas (#369!)
        let riverRes = buildRiverNetwork(
            tiles: tiles,
            tileById: tileById,
            harborEdgeIds: harborEdgeIds,
            harborKeepouts: harborKeepouts,
            topology: topology,
            isNight: isNight
        )
        root.addChildNode(riverRes.node)
        trackedMaterials.append(contentsOf: riverRes.materials)

        // 3. Continuous Cross-Hex Country Roads + Vaes Dothrak Horse-Gate + Harbor Landward Access Roads
        let roadRes = buildCountryRoadNetwork(
            tiles: tiles,
            tileById: tileById,
            harbors: harbors,
            harborEdgeIds: harborEdgeIds,
            topology: topology,
            isNight: isNight
        )
        root.addChildNode(roadRes.node)
        trackedMaterials.append(contentsOf: roadRes.materials)

        // 4. Cross-Hex Woodland Canopy Bridges (forest <-> forest)
        let forestRes = buildWoodlandCanopyBridges(
            tiles: tiles,
            tileById: tileById,
            topology: topology,
            isNight: isNight
        )
        root.addChildNode(forestRes.node)
        trackedMaterials.append(contentsOf: forestRes.materials)

        // 5. Cross-Hex Mountain Ridge Spurs (mountains <-> mountains/hills)
        let ridgeRes = buildMountainRidgeSpurs(
            tiles: tiles,
            tileById: tileById,
            topology: topology,
            isNight: isNight,
            cliffColorProvider: cliffColorProvider
        )
        root.addChildNode(ridgeRes.node)
        trackedMaterials.append(contentsOf: ridgeRes.materials)

        // 6. Cross-Hex Pastoral Hedgerows, Dry-Stone Farm Walls & Miniature Hay Bales
        let pastoralRes = buildPastoralHedgerows(
            tiles: tiles,
            tileById: tileById,
            topology: topology,
            isNight: isNight
        )
        root.addChildNode(pastoralRes.node)
        trackedMaterials.append(contentsOf: pastoralRes.materials)

        return BuildResult(rootNode: root, dynamicNightMaterials: trackedMaterials)
    }

    // MARK: - 1. Watertight Organic Island Coastline, Golden Crescent Cove Beaches, Jade Shoals & Sea-Stacks

    private static func buildOrganicIslandCoastline(
        tiles: [HexTile],
        tileById: [String: HexTile],
        harborEdgeIds: Set<String>,
        harborKeepouts: [SIMD2<Float>],
        topology: BoardTopology,
        isNight: Bool,
        groundColorProvider: (SceneId) -> SIMD3<Float>,
        cliffColorProvider: (SceneId) -> SIMD3<Float>
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "OrganicIslandCoastline"
        container.categoryBitMask = 1
        var materials: [SCNMaterial] = []

        let r = Float(topology.hexRadius)
        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))

        // Precompute watertight shared outward normals & corner metadata at every coastal vertex
        var vertexOutSum: [String: SIMD2<Float>] = [:]
        var vertexHasHarbor: [String: Bool] = [:]
        var vertexTopColSum: [String: SIMD3<Float>] = [:]
        var vertexCliffColSum: [String: SIMD3<Float>] = [:]
        var vertexCount: [String: Float] = [:]

        for edgeId in topology.coastalEdgeIds {
            guard let edge = topology.edgeById[edgeId],
                  let adjHexId = edge.adjacentHexIds.first,
                  let hexTopo = topology.hexById[adjHexId],
                  let tile = tileById[adjHexId],
                  edge.vertexIds.count == 2,
                  let vA = topology.vertexById[edge.vertexIds[0]],
                  let vB = topology.vertexById[edge.vertexIds[1]] else { continue }
            let hexCenter = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))
            let mid = (SIMD2<Float>(Float(vA.pos.x), Float(vA.pos.z)) + SIMD2<Float>(Float(vB.pos.x), Float(vB.pos.z))) * 0.5
            let outDir = simd_normalize(mid - hexCenter)
            let isHarb = harborEdgeIds.contains(edgeId)
            let tc = groundColorProvider(tile.sceneId)
            let cc = cliffColorProvider(tile.sceneId)
            for vId in edge.vertexIds {
                vertexOutSum[vId, default: .zero] += outDir
                vertexHasHarbor[vId] = (vertexHasHarbor[vId] ?? false) || isHarb
                vertexTopColSum[vId, default: .zero] += tc
                vertexCliffColSum[vId, default: .zero] += cc
                vertexCount[vId, default: 0] += 1
            }
        }

        var vertexOutDir: [String: SIMD2<Float>] = [:]
        for (vId, sum) in vertexOutSum {
            let len = simd_length(sum)
            vertexOutDir[vId] = len > 0.001 ? (sum / len) : SIMD2<Float>(0, 1)
        }

        // Buffers
        var landPos: [SIMD3<Float>] = []
        var landNorm: [SIMD3<Float>] = []
        var landCol: [SIMD4<Float>] = []
        var landIdx: [UInt32] = []

        var shoalPos: [SIMD3<Float>] = []
        var shoalNorm: [SIMD3<Float>] = []
        var shoalUV: [SIMD2<Float>] = [] // x = signed shore dist (-1.20..0.06), y = calm-wave factor (0 = harbor calm, 1 = cove surf)
        var shoalIdx: [UInt32] = []

        var rockPos: [SIMD3<Float>] = []
        var rockNorm: [SIMD3<Float>] = []
        var rockCol: [SIMD4<Float>] = []
        var rockIdx: [UInt32] = []

        var placedRocks: [SIMD2<Float>] = []

        for edgeId in topology.coastalEdgeIds {
            guard let edge = topology.edgeById[edgeId],
                  let adjHexId = edge.adjacentHexIds.first,
                  let hexTopo = topology.hexById[adjHexId],
                  let tile = tileById[adjHexId],
                  edge.vertexIds.count == 2,
                  let vAObj = topology.vertexById[edge.vertexIds[0]],
                  let vBObj = topology.vertexById[edge.vertexIds[1]] else { continue }

            let hexCenter = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))
            var vAId = edge.vertexIds[0]
            var vBId = edge.vertexIds[1]
            var pA = SIMD2<Float>(Float(vAObj.pos.x), Float(vAObj.pos.z))
            var pB = SIMD2<Float>(Float(vBObj.pos.x), Float(vBObj.pos.z))

            let mid = (pA + pB) * 0.5
            let outDir = simd_normalize(mid - hexCenter)

            let edgeVec = pB - pA
            if (edgeVec.x * outDir.y - edgeVec.y * outDir.x) < 0 {
                swap(&pA, &pB)
                swap(&vAId, &vBId)
            }

            let outA = vertexOutDir[vAId] ?? outDir
            let outB = vertexOutDir[vBId] ?? outDir

            let hasHarbor = harborEdgeIds.contains(edgeId)
            let vAHarbor = vertexHasHarbor[vAId] ?? hasHarbor
            let vBHarbor = vertexHasHarbor[vBId] ?? hasHarbor

            let topCol = groundColorProvider(tile.sceneId)
            let cliffCol = cliffColorProvider(tile.sceneId)
            let topColA = (vertexTopColSum[vAId] ?? topCol) / max(1, vertexCount[vAId] ?? 1)
            let topColB = (vertexTopColSum[vBId] ?? topCol) / max(1, vertexCount[vBId] ?? 1)
            let cliffColA = (vertexCliffColSum[vAId] ?? cliffCol) / max(1, vertexCount[vAId] ?? 1)
            let cliffColB = (vertexCliffColSum[vBId] ?? cliffCol) / max(1, vertexCount[vBId] ?? 1)

            // Concept Sheet 08 Crop #2: Sheltered Golden Crescent Cove Beaches (#EAD39C) vs Stratified Headland Cliffs!
            let coveHash = sin(mid.x * 0.52 + mid.y * 0.47)
            let isWinter = winterScenes.contains(tile.sceneId)
            let isCoveBeach = !hasHarbor && !isWinter && (coveHash > -0.18 || tile.terrain == .fields || tile.terrain == .pasture)
            let goldenSand = SIMD3<Float>(0.918, 0.827, 0.612) // #EAD39C warm painted golden crescent cove sand!
            let wetSand = SIMD3<Float>(0.785, 0.706, 0.522)

            // 5 cross-section rows:
            //   0 = Inner meadow/biome blend | 1 = Stratified upper cliff brow | 2 = Lower cliff ledge / back-beach |
            //   3 = Golden crescent beach waterline / harbor quay wall | 4 = Submerged seabed toe
            let segments = 14
            let landBase = UInt32(landPos.count)
            let shoalBase = UInt32(shoalPos.count)

            for s in 0...segments {
                let t = Float(s) / Float(segments)
                let edgePt = simd_mix(pA, pB, SIMD2<Float>(repeating: t))
                let pin = sin(t * Float.pi)
                let pinSq = pin * pin

                // Watertight interpolated outward normal matching vertexOutDir strictly at t=0 and t=1
                let endWeight = pow(abs(2.0 * t - 1.0), 2.0)
                let endDir = simd_normalize(simd_mix(outA, outB, SIMD2<Float>(repeating: t)))
                let dir = simd_normalize(simd_mix(outDir, endDir, SIMD2<Float>(repeating: endWeight)))

                // Smoothly blend biome/cliff colors toward shared vertex averages at corners (zero hard seam!)
                let cornerTop = simd_mix(topColA, topColB, SIMD3<Float>(repeating: t))
                let cornerCliff = simd_mix(cliffColA, cliffColB, SIMD3<Float>(repeating: t))
                let localTop = simd_mix(topCol, cornerTop, SIMD3<Float>(repeating: endWeight))
                let localCliff = simd_mix(cliffCol, cornerCliff, SIMD3<Float>(repeating: endWeight))

                // Shared corner offsets ensure 100% watertight meeting at every outer island vertex!
                let baseCornerCrest: Float = ((t < 0.5 ? vAHarbor : vBHarbor) ? 0.01 : 0.03)
                let baseCornerBeach: Float = ((t < 0.5 ? vAHarbor : vBHarbor) ? 0.035 : 0.14)
                let baseCornerSea: Float = ((t < 0.5 ? vAHarbor : vBHarbor) ? 0.14 : 0.34)
                let baseCornerShoal: Float = ((t < 0.5 ? vAHarbor : vBHarbor) ? 0.52 : 1.18)

                // Organic headland vs sheltered crescent cove wave (strictly 0 at t=0 and t=1!)
                let wave =
                    sin(edgePt.x * 0.44 + edgePt.y * 0.38) * 0.20 +
                    cos(edgePt.x * 0.96 - edgePt.y * 0.82) * 0.12 +
                    sin(edgePt.x * 1.85 + edgePt.y * 1.48) * 0.05

                // Cove shape: twin subtle rocky shoulders (sin(3*pi*t) bump near t=0.18 & t=0.82) cradling a golden crescent sandy beach!
                let coveShoulder = isCoveBeach ? (0.14 * pow(sin(t * Float.pi * 2.0), 2.0) * sin(t * Float.pi)) : 0.0
                let coveRecess = isCoveBeach ? (-0.06 * pow(sin(t * Float.pi), 3.0)) : 0.0
                let headlandJut: Float = hasHarbor
                    ? 0.0
                    : max(0.04 * pinSq, (0.24 + wave + coveShoulder + coveRecess) * pinSq) * r

                let beachFlare: Float = isCoveBeach ? (0.22 * pow(sin(t * Float.pi), 1.6)) : (hasHarbor ? 0.0 : 0.08 * pinSq)
                let beachMask: Float = isCoveBeach ? pow(sin(t * Float.pi), 1.25) : 0.0

                let pInner = edgePt - dir * 0.055
                let pBrow = edgePt + dir * (baseCornerCrest + headlandJut * 0.46)
                let pLedge = edgePt + dir * (baseCornerCrest + headlandJut * 0.78 + (hasHarbor ? 0.01 : 0.04))
                let pBeach = edgePt + dir * (baseCornerBeach + headlandJut + beachFlare)
                let pSeaBed = edgePt + dir * (baseCornerSea + headlandJut + beachFlare + (hasHarbor ? 0.0 : 0.18 * pinSq))

                let cliffN = simd_normalize(SIMD3<Float>(dir.x * 0.76, 0.65, dir.y * 0.76))
                let beachN = simd_normalize(SIMD3<Float>(dir.x * 0.32, 0.94, dir.y * 0.32))

                // Stratified cliff color banding (upper warm weathered rock + lower shadow-ochre ledge)
                let upperCliff = simd_mix(localTop, localCliff, SIMD3<Float>(repeating: 0.62))
                let lowerStrata = localCliff * 0.86
                let beachCol = simd_mix(localCliff, goldenSand, SIMD3<Float>(repeating: beachMask * 0.92))
                let seaCol = simd_mix(localCliff * 0.78, wetSand, SIMD3<Float>(repeating: beachMask * 0.85))

                let yBrow: Float = hasHarbor ? 0.026 : (isCoveBeach ? (0.036 - 0.012 * beachMask) : 0.038)
                let yLedge: Float = hasHarbor ? -0.055 : (isCoveBeach ? (-0.016 - 0.028 * beachMask) : -0.028)
                let yBeach: Float = hasHarbor ? -0.145 : (isCoveBeach ? -0.072 : -0.095)
                let ySeaBed: Float = -0.285

                landPos.append(SIMD3(pInner.x, 0.0445, pInner.y))
                landNorm.append(SIMD3(0, 1, 0))
                landCol.append(SIMD4(localTop, 1))

                landPos.append(SIMD3(pBrow.x, yBrow, pBrow.y))
                landNorm.append(cliffN)
                landCol.append(SIMD4(upperCliff, 1))

                landPos.append(SIMD3(pLedge.x, yLedge, pLedge.y))
                landNorm.append(isCoveBeach ? beachN : cliffN)
                landCol.append(SIMD4(simd_mix(lowerStrata, goldenSand, SIMD3<Float>(repeating: beachMask * 0.52)), 1))

                landPos.append(SIMD3(pBeach.x, yBeach, pBeach.y))
                landNorm.append(beachN)
                landCol.append(SIMD4(beachCol, 1))

                landPos.append(SIMD3(pSeaBed.x, ySeaBed, pSeaBed.y))
                landNorm.append(beachN)
                landCol.append(SIMD4(seaCol, 1))

                // Translucent pale-jade shallow cove water shelf hugging the exact organic shore!
                let shoalWidth = baseCornerShoal + (hasHarbor ? (-0.12 * pinSq) : ((isCoveBeach ? 0.56 : 0.32) * pinSq))
                let sInner = pBeach - dir * (hasHarbor ? 0.02 : 0.10)
                let sOuter = pBeach + dir * shoalWidth
                let surfIntensity: Float = hasHarbor ? (0.14 * (1.0 - pinSq)) : (isCoveBeach ? 1.0 : 0.72)

                shoalPos.append(SIMD3(sInner.x, -0.115, sInner.y))
                shoalNorm.append(SIMD3(0, 1, 0))
                shoalUV.append(SIMD2(0.06, surfIntensity))

                shoalPos.append(SIMD3(sOuter.x, -0.115, sOuter.y))
                shoalNorm.append(SIMD3(0, 1, 0))
                shoalUV.append(SIMD2(-1.20, surfIntensity))
            }

            for s in 0..<segments {
                let c0 = landBase + UInt32(s * 5)
                let c1 = landBase + UInt32((s + 1) * 5)
                for band in 0..<4 {
                    let b = UInt32(band)
                    // Right-handed CCW upward-facing (+Y) quads: (c0+b, c0+b+1, c1+b+1) & (c0+b, c1+b+1, c1+b)
                    landIdx.append(contentsOf: [c0 + b, c0 + b + 1, c1 + b + 1, c0 + b, c1 + b + 1, c1 + b])
                }

                let s0 = shoalBase + UInt32(s * 2)
                let s1 = shoalBase + UInt32((s + 1) * 2)
                shoalIdx.append(contentsOf: [s0 + 0, s0 + 1, s1 + 1, s0 + 0, s1 + 1, s1 + 0])
            }

            // Rugged Offshore Sea-Stacks & Flanking Waterline Boulders on Harbor-free stretches!
            if !hasHarbor {
                let hash = abs(sin(mid.x * 12.9898 + mid.y * 78.233) * 43758.5453).truncatingRemainder(dividingBy: 1.0)
                let hash2 = abs(cos(mid.x * 39.346 + mid.y * 11.135) * 24634.6345).truncatingRemainder(dividingBy: 1.0)
                let tangent = SIMD2<Float>(-outDir.y, outDir.x)

                // Hero sea-stack off headlands & coves
                if hash > 0.30 {
                    let rockDist = r * (0.48 + hash * 0.34)
                    let lateral = (hash - 0.64) * 1.15
                    let rockXZ = mid + outDir * rockDist + tangent * lateral
                    let clearOfHarbors = harborKeepouts.allSatisfy { simd_length($0 - rockXZ) > 2.35 }
                    let clearOfRocks = placedRocks.allSatisfy { simd_length($0 - rockXZ) > 1.10 }
                    if clearOfHarbors && clearOfRocks {
                        placedRocks.append(rockXZ)
                        let radius: Float = 0.22 + hash * 0.20
                        let height: Float = 0.30 + hash * 0.44
                        appendSeaStackMesh(
                            centerXZ: rockXZ,
                            radius: radius,
                            height: height,
                            topCol: simd_mix(cliffCol, topCol, SIMD3<Float>(repeating: 0.42)),
                            baseCol: cliffCol * 0.84,
                            positions: &rockPos,
                            normals: &rockNorm,
                            colors: &rockCol,
                            indices: &rockIdx
                        )
                        // Small companion waterline boulder tucked beside the hero sea-stack
                        let companionXZ = rockXZ + tangent * (radius * 1.35) - outDir * (radius * 0.55)
                        if harborKeepouts.allSatisfy({ simd_length($0 - companionXZ) > 2.25 }) {
                            appendSeaStackMesh(
                                centerXZ: companionXZ,
                                radius: radius * 0.52,
                                height: height * 0.42,
                                topCol: cliffCol * 0.96,
                                baseCol: cliffCol * 0.80,
                                positions: &rockPos,
                                normals: &rockNorm,
                                colors: &rockCol,
                                indices: &rockIdx
                            )
                        }
                    }
                }

                // Waterline cove headland boulders framing sandy cove shoulders!
                if isCoveBeach && hash2 > 0.35 {
                    let sideSign: Float = hash2 > 0.66 ? 1.0 : -1.0
                    let boulderXZ = mid + tangent * (sideSign * r * 0.36) + outDir * (r * 0.34)
                    let clearOfHarbors = harborKeepouts.allSatisfy { simd_length($0 - boulderXZ) > 2.20 }
                    if clearOfHarbors {
                        appendSeaStackMesh(
                            centerXZ: boulderXZ,
                            radius: 0.16 + hash2 * 0.08,
                            height: 0.16 + hash2 * 0.14,
                            topCol: simd_mix(cliffCol, topCol, SIMD3<Float>(repeating: 0.35)),
                            baseCol: cliffCol * 0.82,
                            positions: &rockPos,
                            normals: &rockNorm,
                            colors: &rockCol,
                            indices: &rockIdx
                        )
                    }
                }
            }
        }

        // 1A. Stratified Headlands & Golden Crescent Cove Beaches
        if !landIdx.isEmpty {
            let geo = makeGeometry(positions: landPos, normals: landNorm, uvs: nil, colors: landCol, indices: landIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .coastline) ?? NSColor.white
            mat.diffuse.wrapS = .repeat
            mat.diffuse.wrapT = .repeat
            mat.roughness.contents = NSNumber(value: 0.90)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.isDoubleSided = true
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .terrain)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let n = SCNNode(geometry: geo)
            n.name = "OrganicHeadlandsAndBeaches"
            n.castsShadow = false
            n.categoryBitMask = 1
            container.addChildNode(n)
        }

        // 1B. Translucent Pale-Jade Shallow Cove Water (#68BEB8) + 2-3 Delicate White Curling Wave Arcs
        if !shoalIdx.isEmpty {
            let geo = makeGeometry(positions: shoalPos, normals: shoalNorm, uvs: shoalUV, colors: nil, indices: shoalIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .constant
            mat.diffuse.contents = NSColor.white
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.isDoubleSided = true
            mat.blendMode = .alpha
            mat.shaderModifiers = [.fragment: coveShoalFragmentModifier]
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let n = SCNNode(geometry: geo)
            n.name = "OrganicIslandShoalsAndFoam"
            n.castsShadow = false
            n.renderingOrder = 2
            n.categoryBitMask = 1
            container.addChildNode(n)
        }

        // 1C. Rugged Offshore Sea-Stacks & Cove Waterline Boulders
        if !rockIdx.isEmpty {
            let geo = makeGeometry(positions: rockPos, normals: rockNorm, uvs: nil, colors: rockCol, indices: rockIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .rock) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.88)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .stone)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let n = SCNNode(geometry: geo)
            n.name = "OffshoreSeaStacks"
            n.castsShadow = true
            n.categoryBitMask = 1
            container.addChildNode(n)
        }

        return (container, materials)
    }

    /// Concept Sheet 08 Crop #2: Translucent Pale-Jade Shallow Cove Water (#68BEB8)
    /// + 2-3 delicate warm-ivory watercolor curling wave arcs (strict premultiplied alpha!).
    private static let coveShoalFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma transparent
    #pragma body
    {
        float3 wp = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float t = scn_frame.time;
        float d = _surface.diffuseTexcoord.x;      // 0.06 near beach -> -1.20 outer deep cerulean
        float surfAmt = _surface.diffuseTexcoord.y; // 0.14 calm harbor basin, 0.72..1.0 open coves

        if (d < -1.18f || d > 0.08f) {
            discard_fragment();
        }

        float seaDist = max(0.0f, -d);
        float organic = sin(wp.x * 2.1f + wp.z * 1.7f) * 0.06f + cos(wp.x * 4.3f - wp.z * 3.8f) * 0.03f;
        float sd = max(0.0f, seaDist + organic);

        // Pale-jade translucent shallows (#68BEB8 -> #4BA8AA) fading softly to 0 into deep cerulean sea
        float shoalFade = smoothstep(1.16f, 0.04f, sd) * smoothstep(0.08f, -0.02f, d);
        float shallowInner = smoothstep(0.56f, 0.03f, sd);

        // 2-3 delicate undulating white curling watercolor wave arcs lapping toward the golden shore
        float waveWarp = sin(wp.x * 2.8f - wp.z * 2.4f + t * 0.55f) * 0.032f;
        float arc1 = smoothstep(0.036f, 0.0f, abs(sd - 0.10f + waveWarp * 0.6f)) * smoothstep(0.18f, 0.02f, sd);
        float arc2 = smoothstep(0.034f, 0.0f, abs(sd - 0.28f - waveWarp + sin(t * 0.9f) * 0.015f));
        float arc3 = smoothstep(0.032f, 0.0f, abs(sd - 0.49f + waveWarp * 0.8f - sin(t * 0.75f + 1.2f) * 0.018f));
        float breakGap = smoothstep(-0.32f, 0.35f, sin(wp.x * 3.6f + wp.z * 4.1f));
        float foam = clamp((arc1 * 0.85f + arc2 * 0.62f * (0.45f + 0.55f * breakGap) + arc3 * 0.38f * breakGap) * surfAmt, 0.0f, 1.0f);

        // Linearized pale-jade shallow water + warm-ivory painted wave crest
        float3 jadeDay = mix(float3(0.12f, 0.38f, 0.42f), float3(0.24f, 0.56f, 0.54f), shallowInner);
        float3 jadeNight = mix(float3(0.04f, 0.12f, 0.20f), float3(0.08f, 0.22f, 0.32f), shallowInner);
        float3 foamCol = mix(float3(0.86f, 0.85f, 0.78f), float3(0.36f, 0.52f, 0.68f), uPaintNight);

        float3 baseCol = mix(jadeDay, jadeNight, uPaintNight);
        float3 finalCol = mix(baseCol, foamCol, foam * 0.78f);
        float alpha = clamp(shoalFade * (0.48f * (0.65f + 0.35f * surfAmt)) + foam * 0.44f, 0.0f, 0.76f);
        if (alpha < 0.012f) {
            discard_fragment();
        }
        _output.color = float4(finalCol * alpha, alpha);
    }
    """

    private static func appendSeaStackMesh(
        centerXZ: SIMD2<Float>,
        radius: Float,
        height: Float,
        topCol: SIMD3<Float>,
        baseCol: SIMD3<Float>,
        positions: inout [SIMD3<Float>],
        normals: inout [SIMD3<Float>],
        colors: inout [SIMD4<Float>],
        indices: inout [UInt32]
    ) {
        let sides = 7
        let baseIdx = UInt32(positions.count)
        let yBot: Float = -0.28
        let yMid: Float = height * 0.52 - 0.08
        let yTop: Float = height - 0.08

        for ring in 0..<2 {
            let rScale: Float = ring == 0 ? 1.18 : 0.62
            let y: Float = ring == 0 ? yBot : yMid
            let c = ring == 0 ? baseCol : simd_mix(baseCol, topCol, SIMD3<Float>(repeating: 0.68))
            for i in 0..<sides {
                let ang = Float(i) * (2.0 * Float.pi / Float(sides))
                let wobble = 0.84 + 0.30 * abs(sin(ang * 2.5 + centerXZ.x))
                let px = centerXZ.x + cos(ang) * radius * rScale * wobble
                let pz = centerXZ.y + sin(ang) * radius * rScale * wobble
                positions.append(SIMD3(px, y, pz))
                normals.append(simd_normalize(SIMD3(cos(ang) * 0.8, 0.55, sin(ang) * 0.8)))
                colors.append(SIMD4(c, 1))
            }
        }
        let apexIdx = UInt32(positions.count)
        positions.append(SIMD3(centerXZ.x, yTop, centerXZ.y))
        normals.append(SIMD3(0, 1, 0))
        colors.append(SIMD4(topCol, 1))

        for i in 0..<sides {
            let n = (i + 1) % sides
            let b0 = baseIdx + UInt32(i)
            let b1 = baseIdx + UInt32(n)
            let m0 = baseIdx + UInt32(sides + i)
            let m1 = baseIdx + UInt32(sides + n)
            // Right-handed CCW outward-facing winding
            indices.append(contentsOf: [b0, m0, m1, b0, m1, b1])
            indices.append(contentsOf: [m0, apexIdx, m1])
        }
    }

    // MARK: - 2. Continuous Cross-Hex Flowing River Network & Sandy Estuarine Deltas

    private static func buildRiverNetwork(
        tiles: [HexTile],
        tileById: [String: HexTile],
        harborEdgeIds: Set<String>,
        harborKeepouts: [SIMD2<Float>],
        topology: BoardTopology,
        isNight: Bool
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "CrossHexRiverNetwork"
        container.categoryBitMask = 1

        var rPos: [SIMD3<Float>] = []
        var rNorm: [SIMD3<Float>] = []
        var rUV: [SIMD2<Float>] = []
        var rCol: [SIMD4<Float>] = []
        var rIdx: [UInt32] = []

        var visitedPairs = Set<String>()
        let riverCol = SIMD3<Float>(0.33, 0.58, 0.68)
        let deltaCol = SIMD3<Float>(0.44, 0.72, 0.76)

        for tile in tiles where riverScenes.contains(tile.sceneId) {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            var connectedToNeighbor = false
            for adjId in hexTopo.adjacentHexIds {
                guard let adjTile = tileById[adjId],
                      riverScenes.contains(adjTile.sceneId),
                      let adjTopo = topology.hexById[adjId] else { continue }
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if visitedPairs.contains(pairKey) {
                    connectedToNeighbor = true
                    continue
                }
                visitedPairs.insert(pairKey)
                connectedToNeighbor = true

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)
                let perp = SIMD2<Float>(-dir.y, dir.x)
                let startPt = cA + dir * 0.90 + perp * 0.12
                let endPt = cB - dir * 0.90 - perp * 0.12
                let ctrl = mid + perp * 0.10

                let sampled = detourAroundPlaques(
                    sampleQuadratic(startPt, ctrl, endPt, steps: 14),
                    tiles: tiles,
                    topology: topology
                )
                appendCurvedRibbon(
                    points: sampled,
                    widthStart: 0.23,
                    widthEnd: 0.23,
                    y: 0.0518,
                    colorStart: riverCol,
                    colorEnd: riverCol,
                    positions: &rPos,
                    normals: &rNorm,
                    uvs: &rUV,
                    colors: &rCol,
                    indices: &rIdx
                )
            }

            // Route coastal river hexes smoothly out to the Narrow Sea via a Harbor-safe bifurcated estuarine delta!
            // Strictly enforce #369 rule: delta seaMouth >= 2.35 from EVERY Harbor bay/breakwater!
            let coastalEdges = hexTopo.edgeIds.compactMap { topology.edgeById[$0] }.filter { edge in
                guard edge.isCoastal && !harborEdgeIds.contains(edge.id) else { return false }
                let eMid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
                let outDir = simd_normalize(eMid - cA)
                let mouthPt = eMid + outDir * 0.65
                return harborKeepouts.allSatisfy { simd_length($0 - mouthPt) >= 2.35 }
            }
            if let exitEdge = coastalEdges.first {
                let eMid = SIMD2<Float>(Float(exitEdge.midpoint.x), Float(exitEdge.midpoint.z))
                let outDir = simd_normalize(eMid - cA)
                let perp = SIMD2<Float>(-outDir.y, outDir.x)
                let startPt = cA + outDir * (connectedToNeighbor ? 0.96 : 0.78)
                let forkPt = eMid + outDir * 0.06
                let mouthL = eMid + outDir * 0.62 - perp * 0.24
                let mouthR = eMid + outDir * 0.60 + perp * 0.24

                // Main estuarine channel flaring into the sea
                appendCurvedRibbon(
                    points: detourAroundPlaques(
                        sampleQuadratic(startPt, forkPt + perp * 0.06, eMid + outDir * 0.64, steps: 12),
                        tiles: tiles,
                        topology: topology
                    ),
                    widthStart: 0.22,
                    widthEnd: 0.44,
                    y: 0.0508,
                    colorStart: riverCol,
                    colorEnd: deltaCol,
                    positions: &rPos,
                    normals: &rNorm,
                    uvs: &rUV,
                    colors: &rCol,
                    indices: &rIdx
                )
                // Twin distributary delta forks embracing a golden sandbar islet!
                appendCurvedRibbon(
                    points: sampleQuadratic(forkPt, forkPt + outDir * 0.24 - perp * 0.16, mouthL, steps: 8),
                    widthStart: 0.15,
                    widthEnd: 0.26,
                    y: 0.0502,
                    colorStart: riverCol,
                    colorEnd: deltaCol,
                    positions: &rPos,
                    normals: &rNorm,
                    uvs: &rUV,
                    colors: &rCol,
                    indices: &rIdx
                )
                appendCurvedRibbon(
                    points: sampleQuadratic(forkPt, forkPt + outDir * 0.24 + perp * 0.16, mouthR, steps: 8),
                    widthStart: 0.15,
                    widthEnd: 0.26,
                    y: 0.0502,
                    colorStart: riverCol,
                    colorEnd: deltaCol,
                    positions: &rPos,
                    normals: &rNorm,
                    uvs: &rUV,
                    colors: &rCol,
                    indices: &rIdx
                )
            }
        }

        var materials: [SCNMaterial] = []
        if !rIdx.isEmpty {
            let geo = makeGeometry(positions: rPos, normals: rNorm, uvs: rUV, colors: rCol, indices: rIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = NSColor.white
            mat.roughness.contents = NSNumber(value: 0.28)
            mat.metalness.contents = NSNumber(value: 0.04)
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.blendMode = .alpha
            mat.shaderModifiers = [.fragment: featheredRiverFragmentModifier]
            mat.setValue(NSNumber(value: isNight ? Float(1.0) : Float(0.0)), forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "FlowingCrossHexRivers"
            node.castsShadow = false
            node.renderingOrder = 6
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, materials)
    }

    private static let featheredRiverFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma transparent
    #pragma body
    {
        float3 wp = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float t = scn_frame.time;
        float2 uv = _surface.diffuseTexcoord;

        float bankDist = min(uv.x, 1.0f - uv.x);
        float tipDist = min(uv.y, 1.0f - uv.y);
        float edgeMask = smoothstep(0.0f, 0.24f, bankDist) * smoothstep(0.0f, 0.14f, tipDist);
        if (edgeMask < 0.02f) {
            discard_fragment();
        }

        float r1 = sin(wp.x * 5.8f + wp.z * 4.2f - t * 1.6f);
        float r2 = cos(wp.x * 4.1f - wp.z * 6.8f - t * 1.2f);
        float shimmer = smoothstep(0.68f, 0.96f, (r1 * r2) * 0.5f + 0.5f);

        float3 col = _output.color.rgb * mix(float3(0.90f, 0.96f, 0.99f), float3(0.55f, 0.72f, 0.94f), uPaintNight);
        float3 foam = mix(float3(0.88f, 0.90f, 0.82f), float3(0.56f, 0.76f, 0.95f), uPaintNight);
        col += foam * shimmer * 0.09f;

        float alpha = edgeMask * 0.86f;
        _output.color = float4(col * alpha, alpha);
    }
    """

    // MARK: - 3. Continuous Cross-Hex Country Roads + Vaes Dothrak Horse-Gate + Harbor Landward Access Roads

    private static func buildCountryRoadNetwork(
        tiles: [HexTile],
        tileById: [String: HexTile],
        harbors: [HarborSite],
        harborEdgeIds: Set<String>,
        topology: BoardTopology,
        isNight: Bool
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "CrossHexCountryRoads"
        container.categoryBitMask = 1

        var pPos: [SIMD3<Float>] = []
        var pNorm: [SIMD3<Float>] = []
        var pUV: [SIMD2<Float>] = []
        var pCol: [SIMD4<Float>] = []
        var pIdx: [UInt32] = []

        var visitedPairs = Set<String>()
        let ochreRoad = SIMD3<Float>(0.84, 0.76, 0.58)
        let quayTradeRoad = SIMD3<Float>(0.82, 0.75, 0.60)

        // 3A. Regional Country Roads & Vaes Dothrak Bronze Horse Gate Godsway
        for tile in tiles where countryRoadScenes.contains(tile.sceneId) {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            var linksMade = 0
            let isDothraki = (tile.sceneId == .dothrakiSea)
            let maxLinks = isDothraki ? 2 : 1

            for adjId in hexTopo.adjacentHexIds where linksMade < maxLinks {
                guard let adjTile = tileById[adjId],
                      let adjTopo = topology.hexById[adjId] else { continue }
                let eligible = countryRoadScenes.contains(adjTile.sceneId) ||
                    (isDothraki && (adjTile.terrain == .pasture || adjTile.terrain == .fields || adjTile.terrain == .hills || adjTile.terrain == .desert))
                if !eligible { continue }

                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if visitedPairs.contains(pairKey) { continue }
                visitedPairs.insert(pairKey)
                linksMade += 1

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)
                let perp = SIMD2<Float>(-dir.y, dir.x)
                let startPt = cA + dir * 0.86
                let endPt = cB - dir * 0.86
                let ctrl = mid + perp * 0.14

                appendCurvedRibbon(
                    points: detourAroundPlaques(
                        sampleQuadratic(startPt, ctrl, endPt, steps: 12),
                        tiles: tiles,
                        topology: topology
                    ),
                    widthStart: 0.28,
                    widthEnd: 0.28,
                    y: 0.0502,
                    colorStart: ochreRoad,
                    colorEnd: ochreRoad,
                    swapUV: true,
                    positions: &pPos,
                    normals: &pNorm,
                    uvs: &pUV,
                    colors: &pCol,
                    indices: &pIdx
                )
            }

            if linksMade == 0 {
                let coastalEdges = hexTopo.edgeIds.compactMap { topology.edgeById[$0] }.filter { $0.isCoastal && !harborEdgeIds.contains($0.id) }
                if let coastE = coastalEdges.first {
                    let eMid = SIMD2<Float>(Float(coastE.midpoint.x), Float(coastE.midpoint.z))
                    let dir = simd_normalize(eMid - cA)
                    let perp = SIMD2<Float>(-dir.y, dir.x)
                    let startPt = cA + dir * 0.86
                    let endPt = eMid - dir * 0.12
                    let ctrl = (startPt + endPt) * 0.5 + perp * 0.12
                    appendCurvedRibbon(
                        points: detourAroundPlaques(
                            sampleQuadratic(startPt, ctrl, endPt, steps: 10),
                            tiles: tiles,
                            topology: topology
                        ),
                        widthStart: 0.26,
                        widthEnd: 0.22,
                        y: 0.0502,
                        colorStart: ochreRoad,
                        colorEnd: ochreRoad,
                        swapUV: true,
                        positions: &pPos,
                        normals: &pNorm,
                        uvs: &pUV,
                        colors: &pCol,
                        indices: &pIdx
                    )
                }
            }
        }

        // 3B. Harbor Landward Access Roads (#360 item 2): Warm feathered dirt trade road leading
        //     cleanly inland from the back of EVERY coastal Harbor into its adjacent coastal hex!
        for harbor in harbors {
            guard let edge = topology.edgeById[harbor.coastalEdgeId],
                  let adjHexId = edge.adjacentHexIds.first,
                  let hexTopo = topology.hexById[adjHexId] else { continue }
            let hexCenter = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))
            let edgeMid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
            let toCenter = hexCenter - edgeMid
            let dist = simd_length(toCenter)
            guard dist > 0.2 else { continue }
            let inDir = toCenter / dist
            let perp = SIMD2<Float>(-inDir.y, inDir.x)

            // Starts right at the back of the Harbor quay wall & curves softly inland (100% clear of vertices, plaques & center landmark!)
            let startPt = edgeMid + inDir * 0.04
            let endPt = edgeMid + inDir * min(1.06, dist * 0.56)
            let bendSign: Float = sin(edgeMid.x * 1.7 + edgeMid.y * 2.3) >= 0 ? 1.0 : -1.0
            let ctrl = (startPt + endPt) * 0.5 + perp * (0.11 * bendSign)

            appendCurvedRibbon(
                points: detourAroundPlaques(
                    sampleQuadratic(startPt, ctrl, endPt, steps: 10),
                    tiles: tiles,
                    topology: topology
                ),
                widthStart: 0.30,
                widthEnd: 0.22,
                y: 0.0504,
                colorStart: quayTradeRoad,
                colorEnd: ochreRoad,
                swapUV: true,
                positions: &pPos,
                normals: &pNorm,
                uvs: &pUV,
                colors: &pCol,
                indices: &pIdx
            )
        }

        if !pIdx.isEmpty {
            let geo = makeGeometry(positions: pPos, normals: pNorm, uvs: pUV, colors: pCol, indices: pIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .roadDecal) ?? NSColor.white
            mat.diffuse.wrapS = .clamp
            mat.diffuse.wrapT = .clamp
            mat.roughness.contents = NSNumber(value: 0.94)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.writesToDepthBuffer = false
            mat.readsFromDepthBuffer = true
            mat.blendMode = .alpha
            geo.materials = [mat]
            let node = SCNNode(geometry: geo)
            node.name = "CrossHexCountryRoadsMesh"
            node.castsShadow = false
            node.renderingOrder = 4
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, [])
    }

    // MARK: - 4. Cross-Hex Woodland Canopy Bridges (forest <-> forest)

    private static func buildWoodlandCanopyBridges(
        tiles: [HexTile],
        tileById: [String: HexTile],
        topology: BoardTopology,
        isNight: Bool
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "CrossHexWoodlandBridges"
        container.categoryBitMask = 1

        var trunkPos: [SIMD3<Float>] = []
        var trunkNorm: [SIMD3<Float>] = []
        var trunkCol: [SIMD4<Float>] = []
        var trunkIdx: [UInt32] = []

        var leafPos: [SIMD3<Float>] = []
        var leafNorm: [SIMD3<Float>] = []
        var leafCol: [SIMD4<Float>] = []
        var leafIdx: [UInt32] = []

        var visitedPairs = Set<String>()
        let barkCol = SIMD3<Float>(0.36, 0.27, 0.20)

        for tile in tiles where tile.terrain == .forest {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            for adjId in hexTopo.adjacentHexIds {
                guard let adjTile = tileById[adjId],
                      let adjTopo = topology.hexById[adjId] else { continue }
                let isBothForest = adjTile.terrain == .forest
                let isMeadowFringe = (adjTile.terrain == .pasture || adjTile.terrain == .fields)
                guard isBothForest || isMeadowFringe else { continue }
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if visitedPairs.contains(pairKey) { continue }
                visitedPairs.insert(pairKey)

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)      // perpendicular to shared hex edge (points from forest -> neighbor)
                let along = SIMD2<Float>(-dir.y, dir.x) // parallel to shared hex edge!

                let isSnowy = winterScenes.contains(tile.sceneId) || winterScenes.contains(adjTile.sceneId)

                // 4 overlapping Ghibli pines bridging forest<->forest seams, or 2 soft forest-edge pines on forest<->meadow seams!
                // Strictly #369 rule: |edgeD| >= 0.35 (solid canopy vertices stay >= 0.18 clear of Road Banners!) & vertices >= 0.66!
                let offsets: [(Float, Float, Float)] = isBothForest
                    ? [
                        (-0.36, -0.34, 0.96),
                        (0.36, -0.10, 1.04),
                        (-0.38, 0.22, 0.92),
                        (0.36, 0.36, 0.86),
                    ]
                    : [
                        (-0.36, -0.26, 0.90),
                        (-0.38, 0.24, 0.82),
                    ]

                for (i, off) in offsets.enumerated() {
                    let seed = abs(sin((mid.x + Float(i) * 1.7) * 19.3 + (mid.y - Float(i) * 0.9) * 31.7))
                    let pt = mid + dir * (off.0 + (seed - 0.5) * 0.05) + along * (off.1 + (seed - 0.5) * 0.05)
                    let scale = off.2 * (0.90 + seed * 0.22)

                    let tCol = barkCol
                    let crown1: SIMD3<Float>
                    let crown2: SIMD3<Float>
                    if isSnowy {
                        crown1 = SIMD3(0.30, 0.45, 0.41)
                        crown2 = SIMD3(0.84, 0.90, 0.94)
                    } else {
                        crown1 = SIMD3(0.24 + seed * 0.06, 0.47 + seed * 0.05, 0.21)
                        crown2 = SIMD3(0.36 + seed * 0.07, 0.60 + seed * 0.05, 0.25)
                    }

                    // Tapered trunk
                    appendConeFrustum(
                        centerXZ: pt,
                        yBottom: 0.035,
                        yTop: 0.045 + 0.18 * scale,
                        rBottom: 0.036 * scale,
                        rTop: 0.018 * scale,
                        sides: 5,
                        colorBottom: tCol * 0.85,
                        colorTop: tCol,
                        positions: &trunkPos,
                        normals: &trunkNorm,
                        colors: &trunkCol,
                        indices: &trunkIdx
                    )
                    // Lower lush Ghibli canopy tier
                    appendConeFrustum(
                        centerXZ: pt,
                        yBottom: 0.045 + 0.12 * scale,
                        yTop: 0.045 + 0.34 * scale,
                        rBottom: 0.175 * scale,
                        rTop: 0.045 * scale,
                        sides: 8,
                        colorBottom: crown1 * 0.88,
                        colorTop: crown1,
                        positions: &leafPos,
                        normals: &leafNorm,
                        colors: &leafCol,
                        indices: &leafIdx
                    )
                    // Sunlit upper crown tier
                    appendConeFrustum(
                        centerXZ: pt,
                        yBottom: 0.045 + 0.26 * scale,
                        yTop: 0.045 + 0.48 * scale,
                        rBottom: 0.125 * scale,
                        rTop: 0.008 * scale,
                        sides: 8,
                        colorBottom: crown1,
                        colorTop: crown2,
                        positions: &leafPos,
                        normals: &leafNorm,
                        colors: &leafCol,
                        indices: &leafIdx
                    )
                }
            }
        }

        var materials: [SCNMaterial] = []
        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))

        if !trunkIdx.isEmpty {
            let geo = makeGeometry(positions: trunkPos, normals: trunkNorm, uvs: nil, colors: trunkCol, indices: trunkIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .bark) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.90)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .wood)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "WoodlandBridgeTrunks"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        if !leafIdx.isEmpty {
            let geo = makeGeometry(positions: leafPos, normals: leafNorm, uvs: nil, colors: leafCol, indices: leafIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .foliage) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.86)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .foliage)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "WoodlandBridgeCanopies"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, materials)
    }

    // MARK: - 5. Cross-Hex Mountain Ridge Spurs (mountains <-> mountains / hills)

    private static func buildMountainRidgeSpurs(
        tiles: [HexTile],
        tileById: [String: HexTile],
        topology: BoardTopology,
        isNight: Bool,
        cliffColorProvider: (SceneId) -> SIMD3<Float>
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "CrossHexMountainRidgeSpurs"
        container.categoryBitMask = 1

        var pos: [SIMD3<Float>] = []
        var norm: [SIMD3<Float>] = []
        var col: [SIMD4<Float>] = []
        var idx: [UInt32] = []

        var visitedPairs = Set<String>()

        for tile in tiles where tile.terrain == .mountains {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            for adjId in hexTopo.adjacentHexIds {
                guard let adjTile = tileById[adjId],
                      (adjTile.terrain == .mountains || adjTile.terrain == .hills),
                      let adjTopo = topology.hexById[adjId] else { continue }
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if visitedPairs.contains(pairKey) { continue }
                visitedPairs.insert(pairKey)

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)
                let along = SIMD2<Float>(-dir.y, dir.x)

                let c1 = cliffColorProvider(tile.sceneId)
                let c2 = cliffColorProvider(adjTile.sceneId)
                let baseRock = simd_mix(c1, c2, SIMD3<Float>(repeating: 0.5))
                let isSnowy = winterScenes.contains(tile.sceneId) || winterScenes.contains(adjTile.sceneId)
                let isVolc = volcanicScenes.contains(tile.sceneId) || volcanicScenes.contains(adjTile.sceneId)
                let peakCol: SIMD3<Float> = isSnowy
                    ? SIMD3(0.88, 0.92, 0.96)
                    : (isVolc ? SIMD3(0.36, 0.38, 0.44) : simd_mix(baseRock, SIMD3(0.84, 0.80, 0.72), SIMD3<Float>(repeating: 0.35)))

                // 3 low weathered foothill outcrops flanking both sides of the seam (#369: |edgeD| >= 0.38 -> solid clear >= 0.18!)
                let spurs: [(Float, Float, Float, Float)] = [
                    (-0.38, -0.26, 0.18, 0.25),
                    (0.38, 0.04, 0.19, 0.28),
                    (-0.38, 0.30, 0.15, 0.19),
                ]
                for (i, sp) in spurs.enumerated() {
                    let seed = abs(sin((mid.x + Float(i)) * 23.1 + mid.y * 17.9))
                    let pt = mid + dir * sp.0 + along * (sp.1 + (seed - 0.5) * 0.05)
                    appendFoothillCrag(
                        centerXZ: pt,
                        radius: sp.2 * (0.90 + seed * 0.18),
                        height: sp.3 * (0.88 + seed * 0.24),
                        baseCol: baseRock * 0.86,
                        peakCol: peakCol,
                        positions: &pos,
                        normals: &norm,
                        colors: &col,
                        indices: &idx
                    )
                }
            }
        }

        var materials: [SCNMaterial] = []
        if !idx.isEmpty {
            let geo = makeGeometry(positions: pos, normals: norm, uvs: nil, colors: col, indices: idx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .rock) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.89)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .stone)
            mat.setValue(NSNumber(value: isNight ? Float(1.0) : Float(0.0)), forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "MountainRidgeSpursMesh"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, materials)
    }

    private static func appendFoothillCrag(
        centerXZ: SIMD2<Float>,
        radius: Float,
        height: Float,
        baseCol: SIMD3<Float>,
        peakCol: SIMD3<Float>,
        positions: inout [SIMD3<Float>],
        normals: inout [SIMD3<Float>],
        colors: inout [SIMD4<Float>],
        indices: inout [UInt32]
    ) {
        let sides = 6
        let baseIdx = UInt32(positions.count)
        let yBase: Float = 0.025
        let yMid: Float = 0.045 + height * 0.55
        let yTop: Float = 0.045 + height

        for ring in 0..<2 {
            let rScale: Float = ring == 0 ? 1.0 : 0.56
            let y: Float = ring == 0 ? yBase : yMid
            let c = ring == 0 ? baseCol : simd_mix(baseCol, peakCol, SIMD3<Float>(repeating: 0.55))
            for i in 0..<sides {
                let ang = Float(i) * (2.0 * Float.pi / Float(sides)) + centerXZ.x * 0.7
                let wob = 0.82 + 0.34 * abs(sin(ang * 2.0 + centerXZ.y))
                let px = centerXZ.x + cos(ang) * radius * rScale * wob
                let pz = centerXZ.y + sin(ang) * radius * rScale * wob
                positions.append(SIMD3(px, y, pz))
                normals.append(simd_normalize(SIMD3(cos(ang) * 0.78, 0.62, sin(ang) * 0.78)))
                colors.append(SIMD4(c, 1))
            }
        }
        let apexIdx = UInt32(positions.count)
        positions.append(SIMD3(centerXZ.x, yTop, centerXZ.y))
        normals.append(SIMD3(0, 1, 0))
        colors.append(SIMD4(peakCol, 1))

        for i in 0..<sides {
            let n = (i + 1) % sides
            let b0 = baseIdx + UInt32(i)
            let b1 = baseIdx + UInt32(n)
            let m0 = baseIdx + UInt32(sides + i)
            let m1 = baseIdx + UInt32(sides + n)
            // Right-handed CCW outward-facing winding
            indices.append(contentsOf: [b0, m0, m1, b0, m1, b1])
            indices.append(contentsOf: [m0, apexIdx, m1])
        }
    }

    // MARK: - 6. Cross-Hex Pastoral Hedgerows, Dry-Stone Farm Walls & Miniature Hay Bales

    private static func buildPastoralHedgerows(
        tiles: [HexTile],
        tileById: [String: HexTile],
        topology: BoardTopology,
        isNight: Bool
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "CrossHexPastoralHedgerows"
        container.categoryBitMask = 1

        var stonePos: [SIMD3<Float>] = []
        var stoneNorm: [SIMD3<Float>] = []
        var stoneCol: [SIMD4<Float>] = []
        var stoneIdx: [UInt32] = []

        var hedgePos: [SIMD3<Float>] = []
        var hedgeNorm: [SIMD3<Float>] = []
        var hedgeCol: [SIMD4<Float>] = []
        var hedgeIdx: [UInt32] = []

        var visitedPairs = Set<String>()
        let dryStone = SIMD3<Float>(0.68, 0.66, 0.59)
        let hedgeGreen = SIMD3<Float>(0.45, 0.63, 0.34)
        let hedgeGold = SIMD3<Float>(0.72, 0.74, 0.42)
        let hayGold = SIMD3<Float>(0.85, 0.74, 0.42)

        for tile in tiles where (tile.terrain == .pasture || tile.terrain == .fields) {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            for adjId in hexTopo.adjacentHexIds {
                guard let adjTile = tileById[adjId],
                      (adjTile.terrain == .pasture || adjTile.terrain == .fields),
                      let adjTopo = topology.hexById[adjId] else { continue }
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if visitedPairs.contains(pairKey) { continue }
                visitedPairs.insert(pairKey)

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)
                let along = SIMD2<Float>(-dir.y, dir.x)

                // Low mossy dry-stone farm wall segments on opposite sides of the seam (#369: |edgeD| = 0.34 -> solid clear >= 0.22!)
                let rightAxisX = SIMD2<Float>(dir.y, -dir.x) // Strictly right-handed: dir(Z) x rightAxisX(X) = +Y!
                for side in [-1.0 as Float, 1.0 as Float] {
                    let wallCenter = mid + dir * (0.34 * side) + along * (0.16 * side)
                    appendOrientedBox(
                        center: SIMD3(wallCenter.x, 0.068, wallCenter.y),
                        axisX: rightAxisX,
                        axisZ: dir,
                        halfExtents: SIMD3(0.20, 0.038, 0.036),
                        color: dryStone,
                        positions: &stonePos,
                        normals: &stoneNorm,
                        colors: &stoneCol,
                        indices: &stoneIdx
                    )
                    // Companion hedgerow tuft tucked beside each dry-stone wall
                    let bushCenter = wallCenter + along * (0.17 * side) + dir * (0.04 * side)
                    appendConeFrustum(
                        centerXZ: bushCenter,
                        yBottom: 0.042,
                        yTop: 0.138,
                        rBottom: 0.082,
                        rTop: 0.032,
                        sides: 6,
                        colorBottom: hedgeGreen,
                        colorTop: hedgeGold,
                        positions: &hedgePos,
                        normals: &hedgeNorm,
                        colors: &hedgeCol,
                        indices: &hedgeIdx
                    )
                }

                // Miniature golden hay bale on fields seams!
                if tile.terrain == .fields || adjTile.terrain == .fields {
                    let balePt = mid - dir * 0.34 - along * 0.24
                    appendConeFrustum(
                        centerXZ: balePt,
                        yBottom: 0.042,
                        yTop: 0.105,
                        rBottom: 0.056,
                        rTop: 0.052,
                        sides: 6,
                        colorBottom: hayGold * 0.88,
                        colorTop: hayGold,
                        positions: &hedgePos,
                        normals: &hedgeNorm,
                        colors: &hedgeCol,
                        indices: &hedgeIdx
                    )
                }
            }
        }

        var materials: [SCNMaterial] = []
        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))

        if !stoneIdx.isEmpty {
            let geo = makeGeometry(positions: stonePos, normals: stoneNorm, uvs: nil, colors: stoneCol, indices: stoneIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .stone) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.90)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .stone)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "PastoralDryStoneWalls"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        if !hedgeIdx.isEmpty {
            let geo = makeGeometry(positions: hedgePos, normals: hedgeNorm, uvs: nil, colors: hedgeCol, indices: hedgeIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .foliage) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.88)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .foliage)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "PastoralHedgerowsAndHay"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, materials)
    }

    // MARK: - Shared Curve, Plaque-Detour & Procedural Mesh Utilities

    /// Guarantees ZERO cross-hex river or country-road segments ever graze a Front-Rim Bronze Plaque (#369 rule 2!).
    private static func detourAroundPlaques(
        _ points: [SIMD2<Float>],
        tiles: [HexTile],
        topology: BoardTopology
    ) -> [SIMD2<Float>] {
        let plaqueRects: [(cx: Float, cz: Float)] = tiles.compactMap { tile in
            guard tile.numberToken != nil, let h = topology.hexById[tile.id] else { return nil }
            return (Float(h.center.x), Float(h.center.z))
        }
        return points.map { pt in
            var p = pt
            for rect in plaqueRects {
                let lx = p.x - rect.cx
                let lz = p.y - rect.cz
                if abs(lx) < 0.46 && lz > 1.24 && lz < 1.88 {
                    let pushX = abs(lx) > 0.16
                    if pushX {
                        p.x = rect.cx + (lx >= 0 ? 0.48 : -0.48)
                    } else {
                        p.y = rect.cz + (lz < 1.56 ? 1.22 : 1.90)
                    }
                }
            }
            return p
        }
    }

    private static func sampleQuadratic(_ a: SIMD2<Float>, _ ctrl: SIMD2<Float>, _ b: SIMD2<Float>, steps: Int) -> [SIMD2<Float>] {
        var pts: [SIMD2<Float>] = []
        pts.reserveCapacity(steps + 1)
        for i in 0...steps {
            let t = Float(i) / Float(steps)
            let u = 1.0 - t
            pts.append(a * (u * u) + ctrl * (2.0 * u * t) + b * (t * t))
        }
        return pts
    }

    private static func appendCurvedRibbon(
        points: [SIMD2<Float>],
        widthStart: Float,
        widthEnd: Float,
        y: Float,
        colorStart: SIMD3<Float>,
        colorEnd: SIMD3<Float>,
        swapUV: Bool = false,
        positions: inout [SIMD3<Float>],
        normals: inout [SIMD3<Float>],
        uvs: inout [SIMD2<Float>],
        colors: inout [SIMD4<Float>],
        indices: inout [UInt32]
    ) {
        guard points.count >= 2 else { return }
        let baseIdx = UInt32(positions.count)
        let n = points.count

        for i in 0..<n {
            let t = Float(i) / Float(n - 1)
            let prev = points[max(0, i - 1)]
            let next = points[min(n - 1, i + 1)]
            let tang = simd_normalize(next - prev)
            let perp = SIMD2<Float>(-tang.y, tang.x)
            let halfW = (widthStart + (widthEnd - widthStart) * t) * 0.5
            let col = simd_mix(colorStart, colorEnd, SIMD3<Float>(repeating: t))

            let pL = points[i] - perp * halfW
            let pR = points[i] + perp * halfW

            positions.append(SIMD3(pL.x, y, pL.y))
            normals.append(SIMD3(0, 1, 0))
            uvs.append(swapUV ? SIMD2(t, 0.0) : SIMD2(0.0, t))
            colors.append(SIMD4(col, 1))

            positions.append(SIMD3(pR.x, y, pR.y))
            normals.append(SIMD3(0, 1, 0))
            uvs.append(swapUV ? SIMD2(t, 1.0) : SIMD2(1.0, t))
            colors.append(SIMD4(col, 1))
        }

        for i in 0..<(n - 1) {
            let r0 = baseIdx + UInt32(i * 2)
            let r1 = baseIdx + UInt32((i + 1) * 2)
            // Right-handed CCW upward-facing (+Y) ribbon quads
            indices.append(contentsOf: [r0 + 0, r0 + 1, r1 + 1, r0 + 0, r1 + 1, r1 + 0])
        }
    }

    private static func appendConeFrustum(
        centerXZ: SIMD2<Float>,
        yBottom: Float,
        yTop: Float,
        rBottom: Float,
        rTop: Float,
        sides: Int,
        colorBottom: SIMD3<Float>,
        colorTop: SIMD3<Float>,
        positions: inout [SIMD3<Float>],
        normals: inout [SIMD3<Float>],
        colors: inout [SIMD4<Float>],
        indices: inout [UInt32]
    ) {
        let baseIdx = UInt32(positions.count)
        let slopeY = (rBottom - rTop) / max(0.01, yTop - yBottom)

        for i in 0..<sides {
            let ang = Float(i) * (2.0 * Float.pi / Float(sides))
            let ca = cos(ang)
            let sa = sin(ang)
            let n = simd_normalize(SIMD3<Float>(ca, max(0.25, slopeY), sa))

            positions.append(SIMD3(centerXZ.x + ca * rBottom, yBottom, centerXZ.y + sa * rBottom))
            normals.append(n)
            colors.append(SIMD4(colorBottom, 1))

            positions.append(SIMD3(centerXZ.x + ca * rTop, yTop, centerXZ.y + sa * rTop))
            normals.append(n)
            colors.append(SIMD4(colorTop, 1))
        }

        let topCenterIdx = UInt32(positions.count)
        positions.append(SIMD3(centerXZ.x, yTop, centerXZ.y))
        normals.append(SIMD3(0, 1, 0))
        colors.append(SIMD4(colorTop, 1))

        for i in 0..<sides {
            let n = (i + 1) % sides
            let b0 = baseIdx + UInt32(i * 2)
            let t0 = baseIdx + UInt32(i * 2 + 1)
            let b1 = baseIdx + UInt32(n * 2)
            let t1 = baseIdx + UInt32(n * 2 + 1)
            // Right-handed CCW outward-facing side quads & upward top cap
            indices.append(contentsOf: [b0, t0, t1, b0, t1, b1])
            indices.append(contentsOf: [t0, topCenterIdx, t1])
        }
    }

    private static func appendOrientedBox(
        center: SIMD3<Float>,
        axisX: SIMD2<Float>,
        axisZ: SIMD2<Float>,
        halfExtents: SIMD3<Float>,
        color: SIMD3<Float>,
        positions: inout [SIMD3<Float>],
        normals: inout [SIMD3<Float>],
        colors: inout [SIMD4<Float>],
        indices: inout [UInt32]
    ) {
        let ax = SIMD3<Float>(axisX.x, 0, axisX.y) * halfExtents.x
        let ay = SIMD3<Float>(0, halfExtents.y, 0)
        let az = SIMD3<Float>(axisZ.x, 0, axisZ.y) * halfExtents.z

        let corners: [SIMD3<Float>] = [
            center - ax - ay - az, // 0
            center + ax - ay - az, // 1
            center + ax - ay + az, // 2
            center - ax - ay + az, // 3
            center - ax + ay - az, // 4
            center + ax + ay - az, // 5
            center + ax + ay + az, // 6
            center - ax + ay + az, // 7
        ]

        let faces: [([Int], SIMD3<Float>, Float)] = [
            ([4, 7, 6, 5], SIMD3(0, 1, 0), 1.05),                                  // Top
            ([3, 2, 6, 7], SIMD3(axisZ.x, 0.15, axisZ.y), 0.94),                   // +Z
            ([1, 0, 4, 5], SIMD3(-axisZ.x, 0.15, -axisZ.y), 0.90),                 // -Z
            ([2, 1, 5, 6], SIMD3(axisX.x, 0.15, axisX.y), 0.92),                   // +X
            ([0, 3, 7, 4], SIMD3(-axisX.x, 0.15, -axisX.y), 0.88),                 // -X
        ]

        for (quad, nVec, shade) in faces {
            let b = UInt32(positions.count)
            let n = simd_normalize(nVec)
            let c = SIMD4<Float>(color * shade, 1)
            for idxCorner in quad {
                positions.append(corners[idxCorner])
                normals.append(n)
                colors.append(c)
            }
            indices.append(contentsOf: [b + 0, b + 1, b + 2, b + 0, b + 2, b + 3])
        }
    }

    private static func makeGeometry(
        positions: [SIMD3<Float>],
        normals: [SIMD3<Float>],
        uvs: [SIMD2<Float>]?,
        colors: [SIMD4<Float>]?,
        indices: [UInt32]
    ) -> SCNGeometry {
        var sources: [SCNGeometrySource] = [
            SCNGeometrySource(
                data: positions.withUnsafeBufferPointer { Data(buffer: $0) },
                semantic: .vertex,
                vectorCount: positions.count,
                usesFloatComponents: true,
                componentsPerVector: 3,
                bytesPerComponent: MemoryLayout<Float>.size,
                dataOffset: 0,
                dataStride: MemoryLayout<SIMD3<Float>>.stride
            ),
            SCNGeometrySource(
                data: normals.withUnsafeBufferPointer { Data(buffer: $0) },
                semantic: .normal,
                vectorCount: normals.count,
                usesFloatComponents: true,
                componentsPerVector: 3,
                bytesPerComponent: MemoryLayout<Float>.size,
                dataOffset: 0,
                dataStride: MemoryLayout<SIMD3<Float>>.stride
            ),
        ]
        if let uvs {
            sources.append(
                SCNGeometrySource(
                    data: uvs.withUnsafeBufferPointer { Data(buffer: $0) },
                    semantic: .texcoord,
                    vectorCount: uvs.count,
                    usesFloatComponents: true,
                    componentsPerVector: 2,
                    bytesPerComponent: MemoryLayout<Float>.size,
                    dataOffset: 0,
                    dataStride: MemoryLayout<SIMD2<Float>>.stride
                )
            )
        }
        if let colors {
            // SceneKit treats Float32 `.color` geometry sources as LINEAR RGB, whereas our palette constants
            // are authored in sRGB — converting sRGB -> Linear guarantees 1:1 color harmony with exported hexes!
            @inline(__always)
            func srgbToLinear(_ c: Float) -> Float {
                let v = max(0, min(1, c))
                return v <= 0.04045 ? (v / 12.92) : pow((v + 0.055) / 1.055, 2.4)
            }
            let linearColors = colors.map { c in
                SIMD4<Float>(srgbToLinear(c.x), srgbToLinear(c.y), srgbToLinear(c.z), c.w)
            }
            sources.append(
                SCNGeometrySource(
                    data: linearColors.withUnsafeBufferPointer { Data(buffer: $0) },
                    semantic: .color,
                    vectorCount: linearColors.count,
                    usesFloatComponents: true,
                    componentsPerVector: 4,
                    bytesPerComponent: MemoryLayout<Float>.size,
                    dataOffset: 0,
                    dataStride: MemoryLayout<SIMD4<Float>>.stride
                )
            )
        }
        let elem = SCNGeometryElement(
            data: indices.withUnsafeBufferPointer { Data(buffer: $0) },
            primitiveType: .triangles,
            primitiveCount: indices.count / 3,
            bytesPerIndex: MemoryLayout<UInt32>.size
        )
        return SCNGeometry(sources: sources, elements: [elem])
    }
}
