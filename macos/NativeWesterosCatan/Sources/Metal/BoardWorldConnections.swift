import AppKit
import Foundation
import SceneKit
import simd

// ============================================================================
// Concept Sheet 08 & Dorfromantik Living-Continent World Connections (Apple Metal)
// Builds dynamic, 100% seamless geographic continuity across ANY randomized
// 19 / 30 / 37-hex Westeros island (strictly honoring #369 clearances:
// vertices >= 0.48, Concept-09 road/banner clearance >= 0.19, Harbor delta
// clearance >= 2.35, and 0 Bronze Plaque hits):
//   1. Continuous 360° Harbor-Fused Organic Coastline (ZERO 120° hex corners,
//      ZERO water gap behind Harbors, golden crescent cove beaches #F0DDA4,
//      stratified coastal sea-cliffs, pale-jade lagoons w/ 3 curling surf arcs,
//      and rugged offshore sea-stacks!)
//   2. Continuous Cross-Hex Flowing Rivers, Harbor-Safe Bifurcated Estuarine
//      Deltas & Charming Arched Stone Footbridges!
//   3. Continuous Cross-Hex Country Roads (Vaes Dothrak Horse-Gate Godsway +
//      Regional Trails + Landward Cobble Access Roads from EVERY Harbor!)
//   4. Lush Dorfromantik Cross-Border Ecosystem Weaver (killing the empty hex
//      collar across EVERY interior edge: multi-height Woodland Canopy Copses,
//      Organic Golden Mini-Wheat Patches / Fences / Cypress Windbreaks,
//      Stepped Alpine Boulder Foothills, and Pastoral Dry-Stone Walls!)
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

    private static let autumnScenes: Set<SceneId> = [
        .kingswoodHunt,
        .whisperingWood,
    ]

    private static let volcanicScenes: Set<SceneId> = [
        .dragonstoneObsidian,
        .oldValyriaVolcanoes,
        .greatWykIronCrags,
    ]

    /// Precomputed hex sample record for exact CPU evaluation of the GPU Global Domain-Warped Voronoi field
    private struct VoronoiHexSample {
        let center: SIMD2<Float>
        let radius: Float
        let srgbColor: SIMD3<Float>
    }

    public static func build(
        tiles: [HexTile],
        harbors: [HarborSite],
        topology: BoardTopology,
        isNight: Bool,
        hexFieldProp: SCNMaterialProperty? = nil,
        hexCount: Float = 0,
        groundColorProvider: (SceneId) -> SIMD3<Float>,
        cliffColorProvider: (SceneId) -> SIMD3<Float>
    ) -> BuildResult {
        let root = SCNNode()
        root.name = "BoardWorldConnections"
        root.categoryBitMask = 1
        var trackedMaterials: [SCNMaterial] = []

        var tileById: [String: HexTile] = [:]
        var voronoiSamples: [VoronoiHexSample] = []
        voronoiSamples.reserveCapacity(tiles.count)
        for t in tiles {
            tileById[t.id] = t
            if let ht = topology.hexById[t.id] {
                voronoiSamples.append(VoronoiHexSample(
                    center: SIMD2(Float(ht.center.x), Float(ht.center.z)),
                    radius: Float(topology.hexRadius),
                    srgbColor: groundColorProvider(t.sceneId)
                ))
            }
        }

        let harborEdgeIds = Set(harbors.map { $0.coastalEdgeId })
        let harborKeepouts: [SIMD2<Float>] = harbors.compactMap { h in
            guard let e = topology.edgeById[h.coastalEdgeId] else { return nil }
            let mx = Float((e.midpoint.x + h.oceanPos.x) * 0.5)
            let mz = Float((e.midpoint.z + h.oceanPos.z) * 0.5)
            return SIMD2(mx, mz)
        }

        // 1. Continuous 360° Harbor-Fused Organic Coastline + Crescent Cove Beaches + Pale-Jade Shoals + Sea-Stacks
        let coastRes = buildOrganicIslandCoastline(
            tiles: tiles,
            tileById: tileById,
            voronoiSamples: voronoiSamples,
            harborEdgeIds: harborEdgeIds,
            harborKeepouts: harborKeepouts,
            topology: topology,
            isNight: isNight,
            hexFieldProp: hexFieldProp,
            hexCount: hexCount,
            groundColorProvider: groundColorProvider,
            cliffColorProvider: cliffColorProvider
        )
        root.addChildNode(coastRes.node)
        trackedMaterials.append(contentsOf: coastRes.materials)

        // 2. Continuous Cross-Hex Flowing Rivers + Harbor-Safe Estuarine Deltas + Arched Stone Footbridges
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

        // 4. Lush Dorfromantik Cross-Border Woodland Canopy Copses (forest <-> forest & forest <-> neighbor)
        let forestRes = buildWoodlandCanopyBridges(
            tiles: tiles,
            tileById: tileById,
            topology: topology,
            isNight: isNight
        )
        root.addChildNode(forestRes.node)
        trackedMaterials.append(contentsOf: forestRes.materials)

        // 5. Stepped Alpine Mountain & Hill Ridge Spurs + Mossy Boulder Foothills
        let ridgeRes = buildMountainRidgeSpurs(
            tiles: tiles,
            tileById: tileById,
            topology: topology,
            isNight: isNight,
            cliffColorProvider: cliffColorProvider
        )
        root.addChildNode(ridgeRes.node)
        trackedMaterials.append(contentsOf: ridgeRes.materials)

        // 6. Pastoral & Harvest Seam Weaver: Golden Mini-Wheat Patches, Timber Fences, Dry-Stone Walls, Hedgerows & Cypresses
        let pastoralRes = buildPastoralAndFieldWeaver(
            tiles: tiles,
            tileById: tileById,
            topology: topology,
            isNight: isNight
        )
        root.addChildNode(pastoralRes.node)
        trackedMaterials.append(contentsOf: pastoralRes.materials)

        return BuildResult(rootNode: root, dynamicNightMaterials: trackedMaterials)
    }

    // MARK: - Exact CPU Mirror of GPU 3-Octave Domain-Warped Voronoi Biome Color

    @inline(__always)
    private static func hash3(_ pIn: SIMD3<Float>) -> Float {
        var p = pIn * 0.3183099 + SIMD3<Float>(repeating: 0.1)
        p = p - floor(p)
        p *= 17.0
        let v = p.x * p.y * p.z * (p.x + p.y + p.z)
        return v - floor(v)
    }

    private static func noise3(_ x: SIMD3<Float>) -> Float {
        let i = floor(x)
        var f = x - i
        f = f * f * (SIMD3<Float>(repeating: 3.0) - 2.0 * f)
        let n000 = hash3(i + SIMD3(0, 0, 0))
        let n100 = hash3(i + SIMD3(1, 0, 0))
        let n010 = hash3(i + SIMD3(0, 1, 0))
        let n110 = hash3(i + SIMD3(1, 1, 0))
        let n001 = hash3(i + SIMD3(0, 0, 1))
        let n101 = hash3(i + SIMD3(1, 0, 1))
        let n011 = hash3(i + SIMD3(0, 1, 1))
        let n111 = hash3(i + SIMD3(1, 1, 1))
        let nx00 = n000 + (n100 - n000) * f.x
        let nx10 = n010 + (n110 - n010) * f.x
        let nx01 = n001 + (n101 - n001) * f.x
        let nx11 = n011 + (n111 - n011) * f.x
        let nxy0 = nx00 + (nx10 - nx00) * f.y
        let nxy1 = nx01 + (nx11 - nx01) * f.y
        return nxy0 + (nxy1 - nxy0) * f.z
    }

    @inline(__always)
    private static func smoothstep(_ e0: Float, _ e1: Float, _ x: Float) -> Float {
        let t = max(0, min(1, (x - e0) / (e1 - e0)))
        return t * t * (3.0 - 2.0 * t)
    }

    private static func sampleVoronoiBiomeSRGB(at wp2: SIMD2<Float>, samples: [VoronoiHexSample], fallback: SIMD3<Float>) -> SIMD3<Float> {
        guard !samples.isEmpty else { return fallback }
        let warp1 = SIMD2<Float>(
            noise3(SIMD3(wp2.x * 0.38, wp2.y * 0.38, 11.3)) - 0.5,
            noise3(SIMD3(wp2.x * 0.38, wp2.y * 0.38, 37.9)) - 0.5
        )
        let warp2 = SIMD2<Float>(
            noise3(SIMD3(wp2.x * 1.08, wp2.y * 1.08, 73.1)) - 0.5,
            noise3(SIMD3(wp2.x * 1.08, wp2.y * 1.08, 97.7)) - 0.5
        )
        let warp3 = SIMD2<Float>(
            noise3(SIMD3(wp2.x * 3.15, wp2.y * 3.15, 141.7)) - 0.5,
            noise3(SIMD3(wp2.x * 3.15, wp2.y * 3.15, 193.3)) - 0.5
        )
        let pWarp = wp2 + warp1 * 1.48 + warp2 * 0.48 + warp3 * 0.16

        var dMin: Float = 1e9
        for s in samples {
            let rTrue = simd_length(wp2 - s.center)
            let rWarp = simd_length(pWarp - s.center)
            let corePull = smoothstep(s.radius * 0.56, s.radius * 0.24, rTrue)
            let d = rWarp + (rTrue - rWarp) * (corePull * 0.88)
            if d < dMin { dMin = d }
        }

        var accum = SIMD3<Float>.zero
        var wSum: Float = 0
        for s in samples {
            let rTrue = simd_length(wp2 - s.center)
            let rWarp = simd_length(pWarp - s.center)
            let corePull = smoothstep(s.radius * 0.56, s.radius * 0.24, rTrue)
            let d = rWarp + (rTrue - rWarp) * (corePull * 0.88)
            let dd = d - dMin
            if dd > 0.72 { continue }
            let w = exp(-dd / 0.132)
            accum += s.srgbColor * w
            wSum += w
        }
        return wSum > 0.0001 ? (accum / wSum) : fallback
    }

    // MARK: - 1. Closed-Loop Chaikin-Smoothed 360° Harbor-Fused Coastline, Golden Cove Beaches, Jade Lagoons & Sea-Stacks

    private static func buildOrganicIslandCoastline(
        tiles: [HexTile],
        tileById: [String: HexTile],
        voronoiSamples: [VoronoiHexSample],
        harborEdgeIds: Set<String>,
        harborKeepouts: [SIMD2<Float>],
        topology: BoardTopology,
        isNight: Bool,
        hexFieldProp: SCNMaterialProperty?,
        hexCount: Float,
        groundColorProvider: (SceneId) -> SIMD3<Float>,
        cliffColorProvider: (SceneId) -> SIMD3<Float>
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "OrganicIslandCoastline"
        container.categoryBitMask = 1
        var materials: [SCNMaterial] = []

        let r = Float(topology.hexRadius)
        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))

        // 1A. Trace all coastal edges into ONE ordered cyclic 360° perimeter loop around the entire island!
        struct DirectedCoastEdge {
            let edgeId: String
            let vAId: String
            let vBId: String
            let pA: SIMD2<Float>
            let pB: SIMD2<Float>
            let outDir: SIMD2<Float>
            let tile: HexTile
            let hasHarbor: Bool
        }

        var directedByStart: [String: DirectedCoastEdge] = [:]
        var allDirected: [DirectedCoastEdge] = []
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
            // Orient consistently so (pB - pA) x outDir > 0 (CW in XZ -> upward +Y normals on right-handed quads!)
            if (edgeVec.x * outDir.y - edgeVec.y * outDir.x) < 0 {
                swap(&pA, &pB)
                swap(&vAId, &vBId)
            }
            let dEdge = DirectedCoastEdge(
                edgeId: edgeId,
                vAId: vAId,
                vBId: vBId,
                pA: pA,
                pB: pB,
                outDir: outDir,
                tile: tile,
                hasHarbor: harborEdgeIds.contains(edgeId)
            )
            directedByStart[vAId] = dEdge
            allDirected.append(dEdge)
        }

        var orderedEdges: [DirectedCoastEdge] = []
        if let first = allDirected.first {
            var cur = first
            var seen = Set<String>()
            while !seen.contains(cur.edgeId) {
                seen.insert(cur.edgeId)
                orderedEdges.append(cur)
                if let next = directedByStart[cur.vBId] {
                    cur = next
                } else {
                    break
                }
            }
        }
        guard orderedEdges.count >= 6 else { return (container, materials) }

        // 1B. Subdivide the closed perimeter into a dense 360° sample ring (7 subdivisions per coastal edge!)
        struct PerimeterSample {
            let basePt: SIMD2<Float>
            let rawOutDir: SIMD2<Float>
            let tile: HexTile
            let isHarborEdge: Bool
            let isHarborCore: Bool // True inside Harbor bay (t in 0.14..0.86) where coast stays tucked behind quay!
        }

        let subdiv = 7
        var samples: [PerimeterSample] = []
        samples.reserveCapacity(orderedEdges.count * subdiv)
        for edge in orderedEdges {
            for s in 0..<subdiv {
                let t = Float(s) / Float(subdiv)
                let pt = simd_mix(edge.pA, edge.pB, SIMD2<Float>(repeating: t))
                let isCore = edge.hasHarbor && (t >= 0.12 && t <= 0.88)
                samples.append(PerimeterSample(
                    basePt: pt,
                    rawOutDir: edge.outDir,
                    tile: edge.tile,
                    isHarborEdge: edge.hasHarbor,
                    isHarborCore: isCore
                ))
            }
        }
        let N = samples.count

        // 1C. Build smooth organic 360° shoreline curves strictly ENVELOPING every sharp 120° outer hex corner!
        //     Compute smooth outward normals first from the raw closed perimeter, then sculpt & smooth outer rings
        //     while enforcing a strict outward envelope so ZERO raw 120° hex corners can EVER poke through!
        var smoothOut = [SIMD2<Float>](repeating: .zero, count: N)
        for i in 0..<N {
            if samples[i].isHarborCore {
                smoothOut[i] = samples[i].rawOutDir
            } else {
                let prev = samples[(i - 2 + N) % N].basePt
                let nxt = samples[(i + 2) % N].basePt
                let tang = nxt - prev
                let perp = SIMD2<Float>(-tang.y, tang.x)
                let len = simd_length(perp)
                smoothOut[i] = len > 0.0001 ? (perp / len) : samples[i].rawOutDir
            }
        }
        // Smooth the outward normal vector field around the 360° loop
        for _ in 0..<3 {
            var nextOut = smoothOut
            for i in 0..<N {
                if samples[i].isHarborCore { continue }
                let sum = smoothOut[(i - 1 + N) % N] * 0.25 + smoothOut[i] * 0.50 + smoothOut[(i + 1) % N] * 0.25
                let len = simd_length(sum)
                if len > 0.0001 { nextOut[i] = sum / len }
            }
            smoothOut = nextOut
        }

        var browPts = [SIMD2<Float>](repeating: .zero, count: N)
        var ledgePts = [SIMD2<Float>](repeating: .zero, count: N)
        var beachPts = [SIMD2<Float>](repeating: .zero, count: N)
        var seaPts = [SIMD2<Float>](repeating: .zero, count: N)
        var shoalOuterPts = [SIMD2<Float>](repeating: .zero, count: N)
        var coveMaskArr = [Float](repeating: 0, count: N)
        var surfAmtArr = [Float](repeating: 0, count: N)

        for i in 0..<N {
            let smp = samples[i]
            let p = smp.basePt
            let d = smoothOut[i]
            let isWinter = winterScenes.contains(smp.tile.sceneId)

            // Smooth low-frequency organic coastal promontory vs golden crescent sandy bay wave
            let wave1 = sin(p.x * 0.34 + p.y * 0.29) * 0.5 + 0.5
            let wave2 = cos(p.x * 0.72 - p.y * 0.64) * 0.5 + 0.5
            let wave3 = sin(p.x * 1.45 + p.y * 1.18) * 0.5 + 0.5
            let promontory = (wave1 * 0.56 + wave2 * 0.30 + wave3 * 0.14) // 0..1

            if smp.isHarborCore {
                // Solidly tucked beneath @pieces's HarborLandwardTerrace (n = 0.42), plunging before open water basin (n >= 0.55)
                browPts[i] = p + d * 0.26
                ledgePts[i] = p + d * 0.43
                beachPts[i] = p + d * 0.49
                seaPts[i] = p + d * 0.60
                shoalOuterPts[i] = p + d * 1.24
                coveMaskArr[i] = 0.0
                surfAmtArr[i] = 0.14
            } else {
                let nearHarborDist = harborKeepouts.map { simd_length($0 - p) }.min() ?? 99.0
                let harborAtten = smoothstep(1.30, 2.50, nearHarborDist)

                // Wide sunlit golden crescent sandy cove beaches (#F2E0A8) cradled between rocky sandstone headlands!
                let isSandyBay = !isWinter && (promontory < 0.72 || smp.tile.terrain == .fields || smp.tile.terrain == .pasture)
                let coveWeight: Float = isSandyBay ? smoothstep(0.84, 0.24, promontory) * harborAtten : 0.0
                coveMaskArr[i] = coveWeight
                surfAmtArr[i] = 0.60 + 0.40 * coveWeight

                // Turf headland brow ALWAYS stays generously outside the hex rim (>= 0.16R) so 120° hex corners are 100% enveloped!
                let turfOut = (0.16 + promontory * 0.24 * harborAtten) * r
                // Crisp sunlit stratified warm-sandstone sea-cliff slope (clearly visible from diorama & close-up angles!)
                let cliffRun = (0.13 + (1.0 - coveWeight) * 0.11) * r * (0.65 + 0.35 * harborAtten)
                // Broad sunlit golden crescent sandy cove beach sloping gently ABOVE the -0.125 sea plane!
                let beachRun = (0.18 + coveWeight * 0.32) * r * (0.55 + 0.45 * harborAtten)

                browPts[i] = p + d * turfOut
                ledgePts[i] = p + d * (turfOut + cliffRun)
                beachPts[i] = p + d * (turfOut + cliffRun + beachRun)
                seaPts[i] = p + d * (turfOut + cliffRun + beachRun + 0.26 * r)
                let shoalSpan = (0.95 + coveWeight * 0.68) * r * (0.62 + 0.38 * harborAtten)
                shoalOuterPts[i] = beachPts[i] + d * shoalSpan
            }
        }

        // Outward-preserving closed-loop smoothing: rounds EVERY 120° corner into sweeping Ghibli curves
        // while guaranteeing browPts NEVER dips inside any hex edge (zero raw hex corners poking through!)
        func smoothClosedRing(_ arr: inout [SIMD2<Float>], minOutwardOffset: Float, passes: Int, lockHarborCore: Bool) {
            for _ in 0..<passes {
                var nxt = arr
                for i in 0..<N {
                    if lockHarborCore && samples[i].isHarborCore { continue }
                    var pt = arr[(i - 1 + N) % N] * 0.26 + arr[i] * 0.48 + arr[(i + 1) % N] * 0.26
                    if minOutwardOffset > 0 {
                        let rel = pt - samples[i].basePt
                        let proj = simd_dot(rel, samples[i].rawOutDir)
                        if proj < minOutwardOffset {
                            pt += samples[i].rawOutDir * (minOutwardOffset - proj)
                        }
                    }
                    nxt[i] = pt
                }
                arr = nxt
            }
        }
        smoothClosedRing(&browPts, minOutwardOffset: 0.24, passes: 8, lockHarborCore: true)
        smoothClosedRing(&ledgePts, minOutwardOffset: 0.46, passes: 8, lockHarborCore: true)
        smoothClosedRing(&beachPts, minOutwardOffset: 0.72, passes: 8, lockHarborCore: true)
        smoothClosedRing(&seaPts, minOutwardOffset: 1.05, passes: 8, lockHarborCore: true)
        smoothClosedRing(&shoalOuterPts, minOutwardOffset: 0.0, passes: 10, lockHarborCore: false)

        // Ensure strict monotonic outward ordering (brow -> ledge -> beach -> sea) after smoothing!
        for i in 0..<N where !samples[i].isHarborCore {
            let d = smoothOut[i]
            let p0 = samples[i].basePt
            let bDist = max(0.24, simd_dot(browPts[i] - p0, d))
            let lDist = simd_dot(ledgePts[i] - p0, d)
            if lDist < bDist + 0.22 {
                ledgePts[i] += d * (bDist + 0.22 - lDist)
            }
            let lFinal = simd_dot(ledgePts[i] - p0, d)
            let cDist = simd_dot(beachPts[i] - p0, d)
            if cDist < lFinal + 0.26 {
                beachPts[i] += d * (lFinal + 0.26 - cDist)
            }
            let cFinal = simd_dot(beachPts[i] - p0, d)
            let sDist = simd_dot(seaPts[i] - p0, d)
            if sDist < cFinal + 0.30 {
                seaPts[i] += d * (cFinal + 0.30 - sDist)
            }
        }

        // 1D. Emit ONE continuous watertight 360° 5-ring coastal mesh + 2-ring pale-jade lagoon shelf!
        var landPos: [SIMD3<Float>] = []
        var landNorm: [SIMD3<Float>] = []
        var landCol: [SIMD4<Float>] = []
        var landIdx: [UInt32] = []

        var shoalPos: [SIMD3<Float>] = []
        var shoalNorm: [SIMD3<Float>] = []
        var shoalUV: [SIMD2<Float>] = []
        var shoalIdx: [UInt32] = []

        let goldenSand = SIMD3<Float>(0.949, 0.878, 0.659) // #F2E0A8 sunlit Concept-08 cove sand
        let wetSand = SIMD3<Float>(0.805, 0.725, 0.535)
        let warmCliffRock = SIMD3<Float>(0.824, 0.753, 0.635) // #D2C0A2 warm sunlit sandstone/limestone cliff!

        for i in 0..<N {
            let smp = samples[i]
            let pIn = smp.basePt - smoothOut[i] * 0.14
            let pBr = browPts[i]
            let pLd = ledgePts[i]
            let pBc = beachPts[i]
            let pSb = seaPts[i]

            let localTop = sampleVoronoiBiomeSRGB(at: pIn, samples: voronoiSamples, fallback: groundColorProvider(smp.tile.sceneId))
            let rawCliff = cliffColorProvider(smp.tile.sceneId)
            let localCliff = simd_mix(rawCliff, warmCliffRock, SIMD3<Float>(repeating: 0.52))
            let coveM = coveMaskArr[i]
            let isH = smp.isHarborCore
            let isWinter = winterScenes.contains(smp.tile.sceneId)

            let bPrev = browPts[(i - 1 + N) % N]
            let bNext = browPts[(i + 1) % N]
            let bTang = bNext - bPrev
            let bOut = simd_length(bTang) > 0.0001 ? simd_normalize(SIMD2<Float>(-bTang.y, bTang.x)) : smoothOut[i]

            // Tilted cliff normal (wcN.y ≈ 0.56 < 0.74) cleanly switches from Voronoi turf crest to warm stratified sandstone rock!
            let cliffN = simd_normalize(SIMD3<Float>(bOut.x * 0.82, 0.57, bOut.y * 0.82))
            let beachN = simd_normalize(SIMD3<Float>(bOut.x * 0.30, 0.95, bOut.y * 0.30))

            // Keep golden crescent cove beach brightly sunlit ABOVE water (-0.125): ledge at +0.006 -> beach at -0.052!
            let yBrow: Float = isH ? 0.0415 : 0.0446
            let yLedge: Float = isH ? 0.0355 : (0.006 - 0.010 * coveM)
            let yBeach: Float = isH ? -0.145 : (-0.052 - 0.016 * (1.0 - coveM))
            let ySea: Float = -0.295

            let beachTone = isWinter ? SIMD3<Float>(0.76, 0.86, 0.93) : goldenSand
            let ledgeCol = isH ? localTop : simd_mix(localCliff, beachTone, SIMD3<Float>(repeating: coveM * 0.55))
            let beachCol = isH ? localCliff : simd_mix(localCliff * 0.95, beachTone, SIMD3<Float>(repeating: 0.45 + coveM * 0.52))
            let seaCol = simd_mix(localCliff * 0.82, isWinter ? SIMD3<Float>(0.55, 0.72, 0.82) : wetSand, SIMD3<Float>(repeating: 0.45 + coveM * 0.45))

            // Ring 0 & Ring 1: strictly upright (0, 1, 0) normals -> 100% coplanar, co-normal Voronoi turf join with HexTerrain!
            landPos.append(SIMD3(pIn.x, 0.0449, pIn.y))
            landNorm.append(SIMD3(0, 1, 0))
            landCol.append(SIMD4(localTop, 1))

            landPos.append(SIMD3(pBr.x, yBrow, pBr.y))
            landNorm.append(SIMD3(0, 1, 0))
            landCol.append(SIMD4(localTop, 1))

            // Ring 2: Sunlit stratified sandstone sea-cliff face
            landPos.append(SIMD3(pLd.x, yLedge, pLd.y))
            landNorm.append(isH ? SIMD3(0, 1, 0) : cliffN)
            landCol.append(SIMD4(ledgeCol, 1))

            // Ring 3: Wide sunlit golden crescent sandy cove beach ABOVE waterline!
            landPos.append(SIMD3(pBc.x, yBeach, pBc.y))
            landNorm.append(beachN)
            landCol.append(SIMD4(beachCol, 1))

            // Ring 4: Submerged seabed toe
            landPos.append(SIMD3(pSb.x, ySea, pSb.y))
            landNorm.append(beachN)
            landCol.append(SIMD4(seaCol, 1))

            let sInner = pBc - bOut * (isH ? 0.02 : 0.16)
            let sOuter = shoalOuterPts[i]
            shoalPos.append(SIMD3(sInner.x, -0.115, sInner.y))
            shoalNorm.append(SIMD3(0, 1, 0))
            shoalUV.append(SIMD2(0.06, surfAmtArr[i]))

            shoalPos.append(SIMD3(sOuter.x, -0.115, sOuter.y))
            shoalNorm.append(SIMD3(0, 1, 0))
            shoalUV.append(SIMD2(-1.20, surfAmtArr[i]))
        }

        // Stitch the closed 360° ring seamlessly (wrapping i = N - 1 -> 0!)
        for i in 0..<N {
            let nxt = (i + 1) % N
            let c0 = UInt32(i * 5)
            let c1 = UInt32(nxt * 5)
            for band in 0..<4 {
                let b = UInt32(band)
                landIdx.append(contentsOf: [c0 + b, c0 + b + 1, c1 + b + 1, c0 + b, c1 + b + 1, c1 + b])
            }
            let s0 = UInt32(i * 2)
            let s1 = UInt32(nxt * 2)
            shoalIdx.append(contentsOf: [s0 + 0, s0 + 1, s1 + 1, s0 + 0, s1 + 1, s1 + 0])
        }

        // 1E. Rugged Offshore Sea-Stacks & Cove Headland Boulders off Harbor-free stretches!
        var rockPos: [SIMD3<Float>] = []
        var rockNorm: [SIMD3<Float>] = []
        var rockCol: [SIMD4<Float>] = []
        var rockIdx: [UInt32] = []
        var placedRocks: [SIMD2<Float>] = []

        for edge in orderedEdges where !edge.hasHarbor {
            let mid = (edge.pA + edge.pB) * 0.5
            let outDir = edge.outDir
            let tangent = SIMD2<Float>(-outDir.y, outDir.x)
            let topFallback = groundColorProvider(edge.tile.sceneId)
            let cliffCol = simd_mix(cliffColorProvider(edge.tile.sceneId), warmCliffRock, SIMD3<Float>(repeating: 0.42))

            let hash = abs(sin(mid.x * 12.9898 + mid.y * 78.233) * 43758.5453).truncatingRemainder(dividingBy: 1.0)
            let hash2 = abs(cos(mid.x * 39.346 + mid.y * 11.135) * 24634.6345).truncatingRemainder(dividingBy: 1.0)

            if hash > 0.28 {
                let rockDist = r * (0.64 + hash * 0.34)
                let lateral = (hash - 0.64) * 1.15
                let rockXZ = mid + outDir * rockDist + tangent * lateral
                let clearOfHarbors = harborKeepouts.allSatisfy { simd_length($0 - rockXZ) > 2.40 }
                let clearOfRocks = placedRocks.allSatisfy { simd_length($0 - rockXZ) > 1.15 }
                if clearOfHarbors && clearOfRocks {
                    placedRocks.append(rockXZ)
                    let radius: Float = 0.24 + hash * 0.20
                    let height: Float = 0.30 + hash * 0.42
                    appendSeaStackMesh(
                        centerXZ: rockXZ,
                        radius: radius,
                        height: height,
                        topCol: simd_mix(cliffCol, topFallback, SIMD3<Float>(repeating: 0.42)),
                        baseCol: cliffCol * 0.85,
                        positions: &rockPos,
                        normals: &rockNorm,
                        colors: &rockCol,
                        indices: &rockIdx
                    )
                    let companionXZ = rockXZ + tangent * (radius * 1.35) - outDir * (radius * 0.55)
                    if harborKeepouts.allSatisfy({ simd_length($0 - companionXZ) > 2.30 }) {
                        appendSeaStackMesh(
                            centerXZ: companionXZ,
                            radius: radius * 0.54,
                            height: height * 0.44,
                            topCol: cliffCol * 0.96,
                            baseCol: cliffCol * 0.82,
                            positions: &rockPos,
                            normals: &rockNorm,
                            colors: &rockCol,
                            indices: &rockIdx
                        )
                    }
                }
            }

            if hash2 > 0.42 {
                let sideSign: Float = hash2 > 0.70 ? 1.0 : -1.0
                let boulderXZ = mid + tangent * (sideSign * r * 0.38) + outDir * (r * 0.48)
                if harborKeepouts.allSatisfy({ simd_length($0 - boulderXZ) > 2.30 }) {
                    appendSeaStackMesh(
                        centerXZ: boulderXZ,
                        radius: 0.16 + hash2 * 0.08,
                        height: 0.16 + hash2 * 0.12,
                        topCol: simd_mix(cliffCol, topFallback, SIMD3<Float>(repeating: 0.32)),
                        baseCol: cliffCol * 0.84,
                        positions: &rockPos,
                        normals: &rockNorm,
                        colors: &rockCol,
                        indices: &rockIdx
                    )
                }
            }
        }

        // 1F. Assemble SceneKit nodes with Slope-Blended Global Voronoi Turf Crest (`Mode 2`)!
        if !landIdx.isEmpty {
            let geo = makeGeometry(positions: landPos, normals: landNorm, uvs: nil, colors: landCol, indices: landIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = NSColor.white
            mat.roughness.contents = NSNumber(value: 0.90)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.isDoubleSided = true
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .terrain)
            mat.setValue(nightVal, forKey: "uPaintNight")
            mat.setValue(NSNumber(value: hexCount), forKey: "uHexCount")
            mat.setValue(NSValue(scnVector4: SCNVector4(0, 0, CGFloat(r), 2.0)), forKey: "uHexCenterRadius")
            mat.setValue(NSValue(scnVector4: SCNVector4(0.35, 0.42, 0.18, 1)), forKey: "uSelfGroundCol")
            if let prop = hexFieldProp ?? GlobalHexFieldTexture.shared.fallbackProperty() {
                mat.setValue(prop, forKey: "uHexFieldTex")
            }
            geo.materials = [mat]
            materials.append(mat)
            let n = SCNNode(geometry: geo)
            n.name = "OrganicHeadlandsAndBeaches"
            n.castsShadow = false
            n.categoryBitMask = 1
            container.addChildNode(n)
        }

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

    private static let coveShoalFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma transparent
    #pragma body
    {
        float3 wp = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float t = scn_frame.time;
        float d = _surface.diffuseTexcoord.x;
        float surfAmt = _surface.diffuseTexcoord.y;

        if (d < -1.18f || d > 0.08f) {
            discard_fragment();
        }

        float seaDist = max(0.0f, -d);
        float organic = sin(wp.x * 2.1f + wp.z * 1.7f) * 0.06f + cos(wp.x * 4.3f - wp.z * 3.8f) * 0.03f;
        float sd = max(0.0f, seaDist + organic);

        float shoalFade = smoothstep(1.16f, 0.04f, sd) * smoothstep(0.08f, -0.02f, d);
        float shallowInner = smoothstep(0.56f, 0.03f, sd);

        float waveWarp = sin(wp.x * 2.8f - wp.z * 2.4f + t * 0.55f) * 0.032f;
        float arc1 = smoothstep(0.036f, 0.0f, abs(sd - 0.10f + waveWarp * 0.6f)) * smoothstep(0.18f, 0.02f, sd);
        float arc2 = smoothstep(0.034f, 0.0f, abs(sd - 0.28f - waveWarp + sin(t * 0.9f) * 0.015f));
        float arc3 = smoothstep(0.032f, 0.0f, abs(sd - 0.49f + waveWarp * 0.8f - sin(t * 0.75f + 1.2f) * 0.018f));
        float breakGap = smoothstep(-0.32f, 0.35f, sin(wp.x * 3.6f + wp.z * 4.1f));
        float foam = clamp((arc1 * 0.85f + arc2 * 0.62f * (0.45f + 0.55f * breakGap) + arc3 * 0.38f * breakGap) * surfAmt, 0.0f, 1.0f);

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
            indices.append(contentsOf: [b0, m0, m1, b0, m1, b1])
            indices.append(contentsOf: [m0, apexIdx, m1])
        }
    }

    // MARK: - 2. Continuous Cross-Hex Flowing Rivers, Harbor-Safe Estuarine Deltas & Arched Stone Footbridges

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

        var bridgePos: [SIMD3<Float>] = []
        var bridgeNorm: [SIMD3<Float>] = []
        var bridgeCol: [SIMD4<Float>] = []
        var bridgeIdx: [UInt32] = []

        var visitedPairs = Set<String>()
        let riverCol = SIMD3<Float>(0.33, 0.58, 0.68)
        let deltaCol = SIMD3<Float>(0.44, 0.72, 0.76)
        let bridgeStone = SIMD3<Float>(0.80, 0.77, 0.69)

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
                let startPt = cA + dir * 0.88 + perp * 0.12
                let endPt = cB - dir * 0.88 - perp * 0.12
                let ctrl = mid + perp * 0.10

                let sampled = detourAroundPlaques(
                    sampleQuadratic(startPt, ctrl, endPt, steps: 14),
                    tiles: tiles,
                    topology: topology
                )
                appendCurvedRibbon(
                    points: sampled,
                    widthStart: 0.24,
                    widthEnd: 0.24,
                    y: 0.0518,
                    colorStart: riverCol,
                    colorEnd: riverCol,
                    positions: &rPos,
                    normals: &rNorm,
                    uvs: &rUV,
                    colors: &rCol,
                    indices: &rIdx
                )

                // Charming Arched Stone Footbridge spanning the river near the seam (Concept Sheet 08 center!)
                // Offset 0.36 from edge centerline so it NEVER collides with Concept-09 road banners!
                let bridgeCenter = sampled[sampled.count / 2] + dir * 0.34
                let rightX = SIMD2<Float>(dir.y, -dir.x)
                appendOrientedBox(
                    center: SIMD3(bridgeCenter.x, 0.088, bridgeCenter.y),
                    axisX: rightX,
                    axisZ: dir,
                    halfExtents: SIMD3(0.20, 0.022, 0.085),
                    color: bridgeStone,
                    positions: &bridgePos,
                    normals: &bridgeNorm,
                    colors: &bridgeCol,
                    indices: &bridgeIdx
                )
                for side in [-1.0 as Float, 1.0 as Float] {
                    let parapetPt = bridgeCenter + dir * (0.072 * side)
                    appendOrientedBox(
                        center: SIMD3(parapetPt.x, 0.116, parapetPt.y),
                        axisX: rightX,
                        axisZ: dir,
                        halfExtents: SIMD3(0.19, 0.024, 0.018),
                        color: bridgeStone * 0.92,
                        positions: &bridgePos,
                        normals: &bridgeNorm,
                        colors: &bridgeCol,
                        indices: &bridgeIdx
                    )
                }
            }

            // Harbor-safe bifurcated estuarine sea delta (#369: seaMouth >= 2.35 from ALL harbors!)
            let coastalEdges = hexTopo.edgeIds.compactMap { topology.edgeById[$0] }.filter { edge in
                guard edge.isCoastal && !harborEdgeIds.contains(edge.id) else { return false }
                let eMid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
                let outDir = simd_normalize(eMid - cA)
                let mouthPt = eMid + outDir * 0.72
                return harborKeepouts.allSatisfy { simd_length($0 - mouthPt) >= 2.35 }
            }
            if let exitEdge = coastalEdges.first {
                let eMid = SIMD2<Float>(Float(exitEdge.midpoint.x), Float(exitEdge.midpoint.z))
                let outDir = simd_normalize(eMid - cA)
                let perp = SIMD2<Float>(-outDir.y, outDir.x)
                let startPt = cA + outDir * (connectedToNeighbor ? 0.94 : 0.76)
                let forkPt = eMid + outDir * 0.14
                let mouthL = eMid + outDir * 0.72 - perp * 0.26
                let mouthR = eMid + outDir * 0.70 + perp * 0.26

                appendCurvedRibbon(
                    points: detourAroundPlaques(
                        sampleQuadratic(startPt, forkPt + perp * 0.06, eMid + outDir * 0.76, steps: 12),
                        tiles: tiles,
                        topology: topology
                    ),
                    widthStart: 0.23,
                    widthEnd: 0.46,
                    y: 0.0508,
                    colorStart: riverCol,
                    colorEnd: deltaCol,
                    positions: &rPos,
                    normals: &rNorm,
                    uvs: &rUV,
                    colors: &rCol,
                    indices: &rIdx
                )
                appendCurvedRibbon(
                    points: sampleQuadratic(forkPt, forkPt + outDir * 0.28 - perp * 0.18, mouthL, steps: 8),
                    widthStart: 0.15,
                    widthEnd: 0.28,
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
                    points: sampleQuadratic(forkPt, forkPt + outDir * 0.28 + perp * 0.18, mouthR, steps: 8),
                    widthStart: 0.15,
                    widthEnd: 0.28,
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
        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))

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
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "FlowingCrossHexRivers"
            node.castsShadow = false
            node.renderingOrder = 6
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        if !bridgeIdx.isEmpty {
            let geo = makeGeometry(positions: bridgePos, normals: bridgeNorm, uvs: nil, colors: bridgeCol, indices: bridgeIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .stone) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.88)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .stone)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "CrossHexRiverBridges"
            node.castsShadow = true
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

    // MARK: - 3. Continuous Cross-Hex Country Roads + Horse-Gate Godsway + Harbor Landward Access Roads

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
        let ochreRoad = SIMD3<Float>(0.85, 0.77, 0.59)
        let quayTradeRoad = SIMD3<Float>(0.84, 0.77, 0.63)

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
                let startPt = cA + dir * 0.84
                let endPt = cB - dir * 0.84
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
                    let startPt = cA + dir * 0.84
                    let endPt = eMid - dir * 0.10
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

        // Integrated Harbor Landward Cobble Courtyard Roads sweeping smoothly out of EVERY Harbor quay inland!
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

            let startPt = edgeMid - inDir * 0.18 // Reaches right into the Harbor's quay plaza!
            let endPt = edgeMid + inDir * min(1.10, dist * 0.58)
            let bendSign: Float = sin(edgeMid.x * 1.7 + edgeMid.y * 2.3) >= 0 ? 1.0 : -1.0
            let ctrl = (startPt + endPt) * 0.5 + perp * (0.11 * bendSign)

            appendCurvedRibbon(
                points: detourAroundPlaques(
                    sampleQuadratic(startPt, ctrl, endPt, steps: 12),
                    tiles: tiles,
                    topology: topology
                ),
                widthStart: 0.34,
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

    // MARK: - 4. Lush Dorfromantik Cross-Border Woodland Canopy Copses (Kills Empty Hex Collar!)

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
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if isBothForest && visitedPairs.contains(pairKey) { continue }
                visitedPairs.insert(pairKey)

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)      // forest -> neighbor
                let along = SIMD2<Float>(-dir.y, dir.x)

                let isSnowy = winterScenes.contains(tile.sceneId) || (isBothForest && winterScenes.contains(adjTile.sceneId))
                let isAutumn = autumnScenes.contains(tile.sceneId) || (isBothForest && autumnScenes.contains(adjTile.sceneId))

                // 6 multi-height trees on forest<->forest, 3 rich forest-shoulder trees + low shrubs on forest<->any!
                // Strictly #369 clearance: |edgeD| >= 0.36 (clears Concept-09 road banners >= 0.19) & |along| <= 0.44 (clears vertices >= 0.66)!
                let offsets: [(Float, Float, Float, Bool)] = isBothForest
                    ? [
                        (-0.37, -0.40, 1.06, false),
                        ( 0.37, -0.26, 0.96, false),
                        (-0.42, -0.04, 1.18, false),
                        ( 0.38,  0.10, 1.08, false),
                        (-0.37,  0.28, 0.90, false),
                        ( 0.40,  0.38, 0.84, true),
                    ]
                    : [
                        (-0.37, -0.34, 1.02, false),
                        (-0.44,  0.04, 1.14, false),
                        (-0.38,  0.32, 0.88, false),
                        ( 0.38, -0.18, 0.62, true), // Low mossy forest-edge bush spilling gently onto the neighbor's side!
                    ]

                for (i, off) in offsets.enumerated() {
                    let seed = abs(sin((mid.x + Float(i) * 1.7) * 19.3 + (mid.y - Float(i) * 0.9) * 31.7))
                    let pt = mid + dir * (off.0 + (seed - 0.5) * 0.04) + along * (off.1 + (seed - 0.5) * 0.04)
                    if isInsidePlaqueZone(pt, tiles: tiles, topology: topology) { continue }
                    let scale = off.2 * (0.90 + seed * 0.22)

                    let crown1: SIMD3<Float>
                    let crown2: SIMD3<Float>
                    if isSnowy {
                        crown1 = SIMD3(0.30, 0.45, 0.41)
                        crown2 = SIMD3(0.84, 0.90, 0.94)
                    } else if isAutumn && (i % 2 == 1) {
                        crown1 = SIMD3(0.76, 0.42, 0.18)
                        crown2 = SIMD3(0.88, 0.64, 0.22)
                    } else {
                        crown1 = SIMD3(0.24 + seed * 0.06, 0.47 + seed * 0.05, 0.21)
                        crown2 = SIMD3(0.38 + seed * 0.07, 0.62 + seed * 0.05, 0.25)
                    }

                    if off.3 {
                        // Soft rounded woodland bush tuft
                        appendConeFrustum(
                            centerXZ: pt,
                            yBottom: 0.040,
                            yTop: 0.045 + 0.15 * scale,
                            rBottom: 0.12 * scale,
                            rTop: 0.04 * scale,
                            sides: 7,
                            colorBottom: crown1,
                            colorTop: crown2,
                            positions: &leafPos,
                            normals: &leafNorm,
                            colors: &leafCol,
                            indices: &leafIdx
                        )
                    } else {
                        appendConeFrustum(
                            centerXZ: pt,
                            yBottom: 0.035,
                            yTop: 0.045 + 0.18 * scale,
                            rBottom: 0.036 * scale,
                            rTop: 0.018 * scale,
                            sides: 5,
                            colorBottom: barkCol * 0.85,
                            colorTop: barkCol,
                            positions: &trunkPos,
                            normals: &trunkNorm,
                            colors: &trunkCol,
                            indices: &trunkIdx
                        )
                        appendConeFrustum(
                            centerXZ: pt,
                            yBottom: 0.045 + 0.12 * scale,
                            yTop: 0.045 + 0.35 * scale,
                            rBottom: 0.165 * scale,
                            rTop: 0.045 * scale,
                            sides: 8,
                            colorBottom: crown1 * 0.88,
                            colorTop: crown1,
                            positions: &leafPos,
                            normals: &leafNorm,
                            colors: &leafCol,
                            indices: &leafIdx
                        )
                        appendConeFrustum(
                            centerXZ: pt,
                            yBottom: 0.045 + 0.26 * scale,
                            yTop: 0.045 + 0.49 * scale,
                            rBottom: 0.120 * scale,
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

    // MARK: - 5. Stepped Alpine Mountain & Hill Ridge Spurs + Mossy Boulder Foothills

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

        for tile in tiles where (tile.terrain == .mountains || tile.terrain == .hills) {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            for adjId in hexTopo.adjacentHexIds {
                guard let adjTile = tileById[adjId],
                      let adjTopo = topology.hexById[adjId] else { continue }
                let isBothRocky = (adjTile.terrain == .mountains || adjTile.terrain == .hills)
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if isBothRocky && visitedPairs.contains(pairKey) { continue }
                visitedPairs.insert(pairKey)

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)
                let along = SIMD2<Float>(-dir.y, dir.x)

                let c1 = cliffColorProvider(tile.sceneId)
                let c2 = isBothRocky ? cliffColorProvider(adjTile.sceneId) : c1
                let baseRock = simd_mix(c1, c2, SIMD3<Float>(repeating: 0.45))
                let isSnowy = winterScenes.contains(tile.sceneId) || (isBothRocky && winterScenes.contains(adjTile.sceneId))
                let isVolc = volcanicScenes.contains(tile.sceneId) || (isBothRocky && volcanicScenes.contains(adjTile.sceneId))
                let peakCol: SIMD3<Float> = isSnowy
                    ? SIMD3(0.88, 0.92, 0.96)
                    : (isVolc ? SIMD3(0.36, 0.38, 0.44) : simd_mix(baseRock, SIMD3(0.84, 0.80, 0.72), SIMD3<Float>(repeating: 0.35)))

                // Stepped foothills bridging mountains/hills seams, or soft rocky scree tapering into lowland neighbors!
                let spurs: [(Float, Float, Float, Float)] = isBothRocky
                    ? [
                        (-0.38, -0.32, 0.19, 0.28),
                        ( 0.38, -0.02, 0.20, 0.30),
                        (-0.40,  0.26, 0.16, 0.22),
                        ( 0.39,  0.34, 0.14, 0.17),
                    ]
                    : [
                        (-0.39, -0.22, 0.16, 0.21),
                        (-0.41,  0.24, 0.14, 0.16),
                    ]
                for (i, sp) in spurs.enumerated() {
                    let seed = abs(sin((mid.x + Float(i)) * 23.1 + mid.y * 17.9))
                    let pt = mid + dir * sp.0 + along * (sp.1 + (seed - 0.5) * 0.05)
                    if isInsidePlaqueZone(pt, tiles: tiles, topology: topology) { continue }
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
            indices.append(contentsOf: [b0, m0, m1, b0, m1, b1])
            indices.append(contentsOf: [m0, apexIdx, m1])
        }
    }

    // MARK: - 6. Pastoral & Harvest Seam Weaver: Golden Mini-Wheat Patches, Timber Fences, Dry-Stone Walls & Cypresses

    private static func buildPastoralAndFieldWeaver(
        tiles: [HexTile],
        tileById: [String: HexTile],
        topology: BoardTopology,
        isNight: Bool
    ) -> (node: SCNNode, materials: [SCNMaterial]) {
        let container = SCNNode()
        container.name = "CrossHexPastoralAndFieldWeaver"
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
        let dryStone = SIMD3<Float>(0.70, 0.67, 0.59)
        let timberFence = SIMD3<Float>(0.54, 0.40, 0.27)
        let hedgeGreen = SIMD3<Float>(0.36, 0.56, 0.28)
        let hedgeGold = SIMD3<Float>(0.62, 0.68, 0.34)
        let wheatGold = SIMD3<Float>(0.86, 0.74, 0.38)
        let wheatSun = SIMD3<Float>(0.93, 0.83, 0.48)
        let cypressDark = SIMD3<Float>(0.24, 0.44, 0.24)
        let cypressTip = SIMD3<Float>(0.35, 0.56, 0.28)

        for tile in tiles where (tile.terrain == .pasture || tile.terrain == .fields) {
            guard let hexTopo = topology.hexById[tile.id] else { continue }
            let cA = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))

            for adjId in hexTopo.adjacentHexIds {
                guard let adjTile = tileById[adjId],
                      let adjTopo = topology.hexById[adjId] else { continue }
                let isBothAgri = (adjTile.terrain == .pasture || adjTile.terrain == .fields)
                let pairKey = tile.id < adjId ? "\(tile.id)--\(adjId)" : "\(adjId)--\(tile.id)"
                if visitedPairs.contains(pairKey) { continue }
                if !isBothAgri && tile.terrain != .fields { continue }
                visitedPairs.insert(pairKey)

                let cB = SIMD2<Float>(Float(adjTopo.center.x), Float(adjTopo.center.z))
                let mid = (cA + cB) * 0.5
                let dir = simd_normalize(cB - cA)
                let along = SIMD2<Float>(-dir.y, dir.x)
                let rightAxisX = SIMD2<Float>(dir.y, -dir.x)

                // Dry-stone walls or timber post-and-rail farm fences + flowering hedgerows along pasture/field borders!
                if isBothAgri {
                    for side in [-1.0 as Float, 1.0 as Float] {
                        let wallCenter = mid + dir * (0.35 * side) + along * (0.18 * side)
                        if isInsidePlaqueZone(wallCenter, tiles: tiles, topology: topology) { continue }
                        let useTimber = (tile.terrain == .fields && adjTile.terrain == .fields)
                        appendOrientedBox(
                            center: SIMD3(wallCenter.x, useTimber ? 0.064 : 0.068, wallCenter.y),
                            axisX: rightAxisX,
                            axisZ: dir,
                            halfExtents: SIMD3(0.22, useTimber ? 0.026 : 0.036, useTimber ? 0.022 : 0.034),
                            color: useTimber ? timberFence : dryStone,
                            positions: &stonePos,
                            normals: &stoneNorm,
                            colors: &stoneCol,
                            indices: &stoneIdx
                        )
                        let bushCenter = wallCenter + along * (0.18 * side) + dir * (0.04 * side)
                        if !isInsidePlaqueZone(bushCenter, tiles: tiles, topology: topology) {
                            appendConeFrustum(
                                centerXZ: bushCenter,
                                yBottom: 0.042,
                                yTop: 0.145,
                                rBottom: 0.088,
                                rTop: 0.034,
                                sides: 7,
                                colorBottom: hedgeGreen,
                                colorTop: hedgeGold,
                                positions: &hedgePos,
                                normals: &hedgeNorm,
                                colors: &hedgeCol,
                                indices: &hedgeIdx
                            )
                        }
                    }
                }

                // Organic 3D Golden Mini-Wheat Patches, Hay Bales & Cypress Windbreaks spilling gently across Field borders!
                if tile.terrain == .fields || adjTile.terrain == .fields {
                    let patchSide: Float = (tile.terrain == .fields) ? -1.0 : 1.0
                    let patchCenter = mid + dir * (0.38 * patchSide) - along * 0.22
                    if !isInsidePlaqueZone(patchCenter, tiles: tiles, topology: topology) {
                        // Cluster of 3 low golden wheat crop pillows
                        for k in 0..<3 {
                            let kf = Float(k - 1)
                            let tuftPt = patchCenter + along * (kf * 0.10) + dir * (abs(kf) * 0.04 * patchSide)
                            appendConeFrustum(
                                centerXZ: tuftPt,
                                yBottom: 0.042,
                                yTop: 0.092 + (1.0 - abs(kf)) * 0.022,
                                rBottom: 0.095,
                                rTop: 0.072,
                                sides: 6,
                                colorBottom: wheatGold,
                                colorTop: wheatSun,
                                positions: &hedgePos,
                                normals: &hedgeNorm,
                                colors: &hedgeCol,
                                indices: &hedgeIdx
                            )
                        }
                    }
                    // Slender sunlit cypress windbreak sentinel beside the harvest patch!
                    let cypressPt = mid + dir * (0.40 * patchSide) + along * 0.34
                    if !isInsidePlaqueZone(cypressPt, tiles: tiles, topology: topology) {
                        appendConeFrustum(
                            centerXZ: cypressPt,
                            yBottom: 0.045,
                            yTop: 0.36,
                            rBottom: 0.068,
                            rTop: 0.014,
                            sides: 7,
                            colorBottom: cypressDark,
                            colorTop: cypressTip,
                            positions: &hedgePos,
                            normals: &hedgeNorm,
                            colors: &hedgeCol,
                            indices: &hedgeIdx
                        )
                    }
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
            node.name = "PastoralHedgerowsWheatAndCypress"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, materials)
    }

    // MARK: - Shared Curve, Plaque-Safety & Procedural Mesh Utilities

    private static func isInsidePlaqueZone(_ pt: SIMD2<Float>, tiles: [HexTile], topology: BoardTopology) -> Bool {
        for tile in tiles where tile.numberToken != nil {
            guard let h = topology.hexById[tile.id] else { continue }
            let lx = pt.x - Float(h.center.x)
            let lz = pt.y - Float(h.center.z)
            if abs(lx) < 0.52 && lz > 1.20 && lz < 1.92 {
                return true
            }
        }
        return false
    }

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
            center - ax - ay - az,
            center + ax - ay - az,
            center + ax - ay + az,
            center - ax - ay + az,
            center - ax + ay - az,
            center + ax + ay - az,
            center + ax + ay + az,
            center - ax + ay + az,
        ]

        let faces: [([Int], SIMD3<Float>, Float)] = [
            ([4, 7, 6, 5], SIMD3(0, 1, 0), 1.05),
            ([3, 2, 6, 7], SIMD3(axisZ.x, 0.15, axisZ.y), 0.94),
            ([1, 0, 4, 5], SIMD3(-axisZ.x, 0.15, -axisZ.y), 0.90),
            ([2, 1, 5, 6], SIMD3(axisX.x, 0.15, axisX.y), 0.92),
            ([0, 3, 7, 4], SIMD3(-axisX.x, 0.15, -axisX.y), 0.88),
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
        // Always emit a `.texcoord` source (world-space XZ fallback when `uvs == nil`) so SceneKit's Metal
        // PBR + `.fragment` shader modifier pipeline binds textures & `uHexFieldTex` on EVERY procedural mesh!
        let resolvedUVs = uvs ?? positions.map { SIMD2<Float>($0.x * 0.45, $0.z * 0.45) }
        sources.append(
            SCNGeometrySource(
                data: resolvedUVs.withUnsafeBufferPointer { Data(buffer: $0) },
                semantic: .texcoord,
                vectorCount: resolvedUVs.count,
                usesFloatComponents: true,
                componentsPerVector: 2,
                bytesPerComponent: MemoryLayout<Float>.size,
                dataOffset: 0,
                dataStride: MemoryLayout<SIMD2<Float>>.stride
            )
        )
        if let colors {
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
