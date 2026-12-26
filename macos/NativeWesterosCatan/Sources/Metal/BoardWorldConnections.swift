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

    private struct SceneDirectedAnchor {
        let inside: SIMD2<Float>
        let exit: SIMD2<Float>
        let width: Float
        let waterY: Float?

        init(inside: SIMD2<Float>, exit: SIMD2<Float>, width: Float = 0.22, waterY: Float? = nil) {
            self.inside = inside
            self.exit = exit
            self.width = width
            self.waterY = waterY
        }
    }

    private struct SceneWorldAnchorEntry {
        let water: [SceneDirectedAnchor]
        let roads: [SceneDirectedAnchor]

        init(water: [SceneDirectedAnchor] = [], roads: [SceneDirectedAnchor] = []) {
            self.water = water
            self.roads = roads
        }
    }

    /// Exact 1:1 mirror of `SCENE_WORLD_ANCHORS` (`worldConnections.ts:420-615`, `maxAnchorGap = 0.0000`).
    /// Every `inside` point sits >= 0.25 S physically INSIDE the diorama's actual water or packed-earth road mesh!
    private static let sceneWorldAnchors: [SceneId: SceneWorldAnchorEntry] = [
        .riverrunWatermills: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(0.0, -1.26), exit: SIMD2(0.0, -1.51), width: 0.30, waterY: 0.049),
                SceneDirectedAnchor(inside: SIMD2(-0.86, 0.50), exit: SIMD2(-0.95, 0.74), width: 0.26, waterY: 0.049),
                SceneDirectedAnchor(inside: SIMD2(0.86, 0.50), exit: SIMD2(0.95, 0.74), width: 0.26, waterY: 0.049),
            ],
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.22, 0.70), exit: SIMD2(-0.42, 0.86), width: 0.22),
            ]
        ),
        .valeAlyssasTears: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(-0.02, 0.34), exit: SIMD2(-0.02, 0.58), width: 0.20),
            ],
            roads: [
                SceneDirectedAnchor(inside: SIMD2(0.64, 0.48), exit: SIMD2(0.86, 0.56), width: 0.21),
            ]
        ),
        .tarthSapphireDowns: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(1.12, 0.08), exit: SIMD2(1.44, 0.08), width: 0.26, waterY: 0.056),
                SceneDirectedAnchor(inside: SIMD2(0.84, 0.64), exit: SIMD2(1.06, 0.84), width: 0.24, waterY: 0.056),
                SceneDirectedAnchor(inside: SIMD2(0.96, -0.34), exit: SIMD2(1.18, -0.52), width: 0.24, waterY: 0.056),
            ]
        ),
        .kingswoodHunt: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(-1.26, -0.15), exit: SIMD2(-1.52, -0.19), width: 0.24, waterY: 0.046),
                SceneDirectedAnchor(inside: SIMD2(1.24, 0.26), exit: SIMD2(1.48, 0.30), width: 0.24, waterY: 0.046),
            ],
            roads: [
                SceneDirectedAnchor(inside: SIMD2(0.16, -0.44), exit: SIMD2(0.06, -0.84), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(0.28, 0.56), exit: SIMD2(0.38, 0.90), width: 0.21),
            ]
        ),
        .harrenhalGodseye: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(1.20, 0.0), exit: SIMD2(1.48, 0.02), width: 0.28, waterY: 0.053),
                SceneDirectedAnchor(inside: SIMD2(0.96, -0.58), exit: SIMD2(1.22, -0.72), width: 0.25, waterY: 0.053),
                SceneDirectedAnchor(inside: SIMD2(0.96, 0.58), exit: SIMD2(1.22, 0.72), width: 0.25, waterY: 0.053),
            ],
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.30, 0.64), exit: SIMD2(-0.42, 0.98), width: 0.21),
            ]
        ),
        .rainwoodStormlands: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(0.36, -0.54), exit: SIMD2(0.28, -0.76), width: 0.24),
                SceneDirectedAnchor(inside: SIMD2(0.62, 0.36), exit: SIMD2(0.76, 0.58), width: 0.24),
            ]
        ),
        .whisperingWood: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(-0.28, -1.16), exit: SIMD2(-0.36, -1.46), width: 0.25),
                SceneDirectedAnchor(inside: SIMD2(0.88, 0.66), exit: SIMD2(1.12, 0.90), width: 0.25),
            ],
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.52, -0.18), exit: SIMD2(-0.82, -0.24), width: 0.20),
                SceneDirectedAnchor(inside: SIMD2(0.58, 0.12), exit: SIMD2(0.88, 0.16), width: 0.20),
            ]
        ),
        .isleOfFaces: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(-1.14, -0.34), exit: SIMD2(-1.40, -0.34), width: 0.26),
                SceneDirectedAnchor(inside: SIMD2(1.14, -0.34), exit: SIMD2(1.40, -0.34), width: 0.26),
                SceneDirectedAnchor(inside: SIMD2(0.0, -1.04), exit: SIMD2(0.0, -1.28), width: 0.26),
            ]
        ),
        .lhazarLambValleys: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(-0.96, -0.48), exit: SIMD2(-1.16, -0.70), width: 0.18),
                SceneDirectedAnchor(inside: SIMD2(-0.62, 0.72), exit: SIMD2(-0.70, 0.96), width: 0.18),
            ]
        ),
        .tumbletonMarket: SceneWorldAnchorEntry(
            water: [
                SceneDirectedAnchor(inside: SIMD2(0.94, -0.86), exit: SIMD2(0.84, -1.18), width: 0.30),
                SceneDirectedAnchor(inside: SIMD2(0.86, 0.88), exit: SIMD2(0.74, 1.14), width: 0.30),
            ],
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.46, 0.48), exit: SIMD2(-0.74, 0.68), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(-0.42, -0.48), exit: SIMD2(-0.68, -0.70), width: 0.21),
            ]
        ),
        .dothrakiSea: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.46, -0.90), exit: SIMD2(-0.68, -1.14), width: 0.29),
                SceneDirectedAnchor(inside: SIMD2(0.22, 0.84), exit: SIMD2(0.36, 1.14), width: 0.29),
            ]
        ),
        .reachGoldengrove: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.26, 0.76), exit: SIMD2(-0.42, 0.96), width: 0.22),
                SceneDirectedAnchor(inside: SIMD2(0.22, -0.02), exit: SIMD2(0.46, -0.22), width: 0.21),
            ]
        ),
        .arborTerraces: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(0.34, 0.66), exit: SIMD2(0.46, 0.94), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(-0.54, -0.34), exit: SIMD2(-0.80, -0.52), width: 0.20),
            ]
        ),
        .blackwaterGranaries: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.12, 0.64), exit: SIMD2(-0.14, 0.88), width: 0.22),
                SceneDirectedAnchor(inside: SIMD2(0.14, -0.18), exit: SIMD2(0.48, -0.48), width: 0.21),
            ]
        ),
        .highgardenMeadows: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(0.0, -0.92), exit: SIMD2(0.0, -1.16), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(0.0, 0.68), exit: SIMD2(0.0, 0.90), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(-0.84, -0.14), exit: SIMD2(-1.08, -0.14), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(0.84, -0.14), exit: SIMD2(1.08, -0.14), width: 0.21),
            ]
        ),
        .dornePrincesPass: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.14, 0.74), exit: SIMD2(-0.20, 1.02), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(0.18, -0.68), exit: SIMD2(0.28, -0.96), width: 0.21),
            ]
        ),
        .lannisportKilns: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.20, 0.66), exit: SIMD2(-0.24, 0.98), width: 0.21),
            ]
        ),
        .deepwoodMotte: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.54, 0.62), exit: SIMD2(-0.42, 0.98), width: 0.20),
                SceneDirectedAnchor(inside: SIMD2(0.36, 0.68), exit: SIMD2(0.56, 0.96), width: 0.20),
            ]
        ),
        .hauntedForest: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.34, 0.78), exit: SIMD2(-0.22, 1.02), width: 0.20),
            ]
        ),
        .wolfswoodGodswood: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.56, 0.56), exit: SIMD2(-0.74, 0.88), width: 0.19),
            ]
        ),
        .hornHillDowns: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(0.50, 0.42), exit: SIMD2(0.76, 0.66), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(-0.50, -0.40), exit: SIMD2(-0.76, -0.64), width: 0.21),
            ]
        ),
        .castleDarryPlowlands: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.46, 0.52), exit: SIMD2(-0.72, 0.76), width: 0.21),
                SceneDirectedAnchor(inside: SIMD2(0.48, -0.44), exit: SIMD2(0.74, -0.68), width: 0.21),
            ]
        ),
        .casterlyRockMines: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(0.02, 0.74), exit: SIMD2(0.02, 0.92), width: 0.22),
                SceneDirectedAnchor(inside: SIMD2(0.44, 0.72), exit: SIMD2(0.58, 0.86), width: 0.20),
            ]
        ),
        .dragonstoneObsidian: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.36, 0.86), exit: SIMD2(-0.60, 0.96), width: 0.20),
            ]
        ),
        .eyrieGiantsLance: SceneWorldAnchorEntry(
            roads: [
                SceneDirectedAnchor(inside: SIMD2(-0.08, 0.68), exit: SIMD2(-0.08, 0.86), width: 0.20),
            ]
        ),
    ]

    private static let harborCourtyardGateLocalN: Float = 0.02

    private enum TerrainTopoKind {
        case rolling, valleyRiver, tridentFork, kingswoodBrook, coastalEast, steppedTerrace, canyonPass, mountainRise, glacialBasin, duneWaves, islandRing
    }

    private static let sceneTopography: [SceneId: TerrainTopoKind] = [
        .wolfswoodGodswood: .rolling,
        .hauntedForest: .mountainRise,
        .kingswoodHunt: .kingswoodBrook,
        .deepwoodMotte: .rolling,
        .dothrakiSea: .rolling,
        .highgardenMeadows: .rolling,
        .valeAlyssasTears: .mountainRise,
        .tarthSapphireDowns: .coastalEast,
        .reachGoldengrove: .rolling,
        .riverrunWatermills: .tridentFork,
        .arborTerraces: .steppedTerrace,
        .blackwaterGranaries: .rolling,
        .dornePrincesPass: .canyonPass,
        .lannisportKilns: .steppedTerrace,
        .harrenhalGodseye: .coastalEast,
        .casterlyRockMines: .mountainRise,
        .dragonstoneObsidian: .mountainRise,
        .eyrieGiantsLance: .mountainRise,
        .landsOfAlwaysWinter: .glacialBasin,
        .rainwoodStormlands: .rolling,
        .whisperingWood: .valleyRiver,
        .isleOfFaces: .islandRing,
        .bearIslandMoors: .rolling,
        .hornHillDowns: .steppedTerrace,
        .lhazarLambValleys: .rolling,
        .tumbletonMarket: .valleyRiver,
        .castleDarryPlowlands: .rolling,
        .pentosVelvetEstates: .steppedTerrace,
        .sunspearWaterGardens: .steppedTerrace,
        .astaporRedPyramids: .rolling,
        .meereenGreatPyramid: .steppedTerrace,
        .redKeepCrimsonCliffs: .coastalEast,
        .theWallCastleBlack: .mountainRise,
        .goldenToothMines: .canyonPass,
        .greatWykIronCrags: .coastalEast,
        .oldValyriaVolcanoes: .mountainRise,
        .redWasteVaesTolorro: .duneWaves,
    ]

    private static let hexOutwardNormals: [SIMD2<Float>] = [
        SIMD2(cos(Float.pi / 3.0), sin(Float.pi / 3.0)),
        SIMD2(cos(2.0 * Float.pi / 3.0), sin(2.0 * Float.pi / 3.0)),
        SIMD2(-1.0, 0.0),
        SIMD2(cos(4.0 * Float.pi / 3.0), sin(4.0 * Float.pi / 3.0)),
        SIMD2(cos(5.0 * Float.pi / 3.0), sin(5.0 * Float.pi / 3.0)),
        SIMD2(1.0, 0.0),
    ]

    private static func hashSeed(_ text: String) -> Float {
        var h: UInt32 = 2166136261
        for b in text.utf8 {
            h ^= UInt32(b)
            h = h &* 16777619
        }
        return Float(h % 10000) * 0.0173
    }

    private static func fbm2D(_ x: Float, _ z: Float, seed: Float) -> Float {
        let s = seed * 1.37
        let n1 = sin(x * 1.45 + s) * cos(z * 1.35 - s * 0.7) + 0.5 * sin((x + z) * 1.15 + s * 1.9)
        let n2 = sin(x * 3.1 - z * 2.4 + s * 2.3) * 0.45 + cos(x * 2.7 + z * 3.3 - s * 1.1) * 0.35
        let n3 = sin(x * 6.2 + z * 5.7 + s * 0.5) * 0.22
        return (n1 * 0.52 + n2 * 0.32 + n3 * 0.16) / 1.15
    }

    private static func sampleSingleHexTerrainY(
        localX x: Float,
        localZ z: Float,
        tile: HexTile,
        hexRadius: Float
    ) -> Float {
        let S = hexRadius / 2.2
        let apothem = hexRadius * (sqrt(3.0) * 0.5)
        let seed = hashSeed(tile.sceneId.rawValue)
        let topo = sceneTopography[tile.sceneId] ?? .rolling
        let baseElevation: Float = 0.052
        let rimHeight: Float = 0.045

        var hexD: Float = 0
        for n in hexOutwardNormals {
            let d = (x * n.x + z * n.y) / apothem
            if d > hexD { hexD = d }
        }
        let normR = min(1.0, hexD)
        let edgeMask: Float = hexD >= 0.84 ? 0.0 : (hexD <= 0.62 ? 1.0 : pow(1.0 - (hexD - 0.62) / 0.22, 1.8))

        let plaqueNormDist = hypot(x / (0.38 * S), (z - hexRadius * 0.715) / (0.26 * S))
        let tokenFlatten: Float = tile.terrain == .desert ? 1.0 : min(1.0, max(0.0, (plaqueNormDist - 0.92) / 0.75))
        let centerDist = hypot(x, z)
        let centerSoft = min(1.0, max(0.35, centerDist / (0.55 * S)))
        let fbm = fbm2D(x * 1.15, z * 1.15, seed: seed)

        var relief: Float = 0
        var carveDepth: Float = 0
        switch topo {
        case .rolling:
            relief = (0.045 + fbm * 0.042) * S
        case .valleyRiver:
            let bank = min(1.0, abs(x) / (0.68 * S))
            relief = (0.01 + bank * 0.058 + fbm * 0.026) * S
        case .tridentFork:
            let forkTargetX: Float = z < -1.1 * S ? 0.08 * S : min(1.12 * S, 0.08 * S + (z + 1.1 * S) * 0.52)
            let distToChannel = abs(abs(x) - forkTargetX)
            let distToSluice: Float = abs(x) < 0.72 * S ? abs(z - 0.08 * S) : 9.0
            let channelProximity = min(distToChannel, distToSluice)
            let inChannel: Float = (channelProximity < 0.38 * S && z < 0.94 * S) ? pow(1.0 - channelProximity / (0.38 * S), 0.72) : 0.0
            carveDepth = inChannel * 0.058 * S
            let bankFactor = max(0.0, 1.0 - inChannel * 1.5)
            let inIsland = abs(x) < forkTargetX - 0.28 * S && z > -0.82 * S && z < -0.06 * S
            relief = (inIsland ? 0.054 : (0.048 + fbm * 0.026) * bankFactor) * S
        case .kingswoodBrook:
            let brookZ = 0.06 * S + x * 0.165
            let distBrook = abs(z - brookZ)
            let inBrook: Float = distBrook < 0.32 * S ? pow(1.0 - distBrook / (0.32 * S), 0.75) : 0.0
            carveDepth = inBrook * 0.054 * S
            let bankFactor = max(0.0, 1.0 - inBrook * 1.45)
            relief = (0.05 + fbm * 0.034) * bankFactor * S
        case .coastalEast:
            let inCove: Float = (x > 0.14 * S && abs(z) < 1.15 * S) ? min(1.0, (x - 0.14 * S) / (0.36 * S)) : 0.0
            carveDepth = inCove * 0.054 * S
            let westRaise = max(0.0, (-x + 0.16 * S) / (1.15 * S))
            let bankFactor = max(0.0, 1.0 - inCove * 1.35)
            relief = (0.01 + westRaise * 0.075 + fbm * 0.028) * bankFactor * S
        case .steppedTerrace:
            let northT = max(0.0, (-z + 0.55 * S) / (1.8 * S))
            let smoothWave = northT * 0.085 + sin(northT * Float.pi * 3.0) * 0.008
            relief = (0.014 + smoothWave + fbm * 0.022) * S
        case .canyonPass:
            let flank = min(1.0, abs(x) / (0.58 * S))
            relief = (0.012 + flank * 0.085 + fbm * 0.032) * S
        case .mountainRise:
            let northBoost = max(0.0, (-z + 0.35 * S) / (1.6 * S))
            relief = (0.022 + northBoost * 0.095 + fbm * 0.042) * S
        case .glacialBasin:
            let basinT = max(0.0, min(1.0, (centerDist - 0.88 * S) / (0.45 * S)))
            carveDepth = (1.0 - basinT) * 0.026 * S
            relief = basinT * (0.068 + cos(atan2(z, x) * 5.0 + 0.6) * 0.024 + fbm * 0.032) * S
        case .duneWaves:
            let dune = sin(x * 2.5 + z * 1.4 + seed) * 0.048
            relief = (0.038 + dune + fbm * 0.026) * S
        case .islandRing:
            let islandCenter = max(0.0, 1.0 - normR * 1.65) * 0.075
            let moatDip: Float = (normR > 0.38 && normR < 0.72) ? sin(((normR - 0.38) / 0.34) * Float.pi) * 0.055 * S : 0.0
            carveDepth = moatDip * tokenFlatten
            relief = (0.014 + islandCenter + fbm * 0.02) * S
        }

        let carveEdge: Float = hexD >= 0.9 ? 0.0 : min(1.0, (0.9 - hexD) / 0.14)
        let sculptedOffset = max(-0.02, relief * edgeMask * tokenFlatten * centerSoft) - carveDepth * carveEdge
        let baseBlend = rimHeight + (baseElevation - rimHeight) * min(1.0, edgeMask * 1.3)
        return max(0.004, baseBlend + sculptedOffset)
    }

    @MainActor
    private struct TerrainHeightField {
        let entries: [(center: SIMD2<Float>, tile: HexTile)]
        let edgeSegs: [(a: SIMD2<Float>, b: SIMD2<Float>)]
        let hexRadius: Float

        var scaleS: Float { hexRadius / 2.2 }

        func terrainY(at p: SIMD2<Float>) -> Float {
            var bestIdx = 0
            var bestD2: Float = .greatestFiniteMagnitude
            for (i, e) in entries.enumerated() {
                let d = p - e.center
                let d2 = d.x * d.x + d.y * d.y
                if d2 < bestD2 {
                    bestD2 = d2
                    bestIdx = i
                }
            }
            guard !entries.isEmpty else { return 0.045 }
            let e = entries[bestIdx]
            return BoardWorldConnectionsBuilder.sampleSingleHexTerrainY(
                localX: p.x - e.center.x,
                localZ: p.y - e.center.y,
                tile: e.tile,
                hexRadius: hexRadius
            )
        }

        func distToNearestEdge(_ p: SIMD2<Float>) -> Float {
            var best: Float = .greatestFiniteMagnitude
            for seg in edgeSegs {
                let ab = seg.b - seg.a
                let len2 = simd_dot(ab, ab)
                let t: Float = len2 > 1e-6 ? max(0.0, min(1.0, simd_dot(p - seg.a, ab) / len2)) : 0.0
                let proj = seg.a + ab * t
                let d = simd_length(p - proj)
                if d < best { best = d }
            }
            return best
        }

        /// Country roads lift +0.015 S over hex interior rolling hills (matching dothraki_sea Godsway!)
        /// and kiss y = 0.0472 along shared hex seams so player Kingsroads (y = 0.0495) sit crisply on top!
        func worldPathY(at p: SIMD2<Float>) -> Float {
            let S = scaleS
            let baseY = terrainY(at: p)
            let edgeDist = distToNearestEdge(p)
            let interiorFactor = BoardWorldConnectionsBuilder.smoothstep(0.08 * S, 0.36 * S, edgeDist)
            return baseY + (0.0024 + interiorFactor * 0.0142) * S
        }

        func worldRiverY(at p: SIMD2<Float>) -> Float {
            let S = scaleS
            let baseY = terrainY(at: p)
            let edgeDist = distToNearestEdge(p)
            let interiorFactor = BoardWorldConnectionsBuilder.smoothstep(0.06 * S, 0.30 * S, edgeDist)
            return baseY + (0.0038 + interiorFactor * 0.0130) * S
        }
    }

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

        let terrainEntries: [(center: SIMD2<Float>, tile: HexTile)] = tiles.compactMap { t in
            guard let ht = topology.hexById[t.id] else { return nil }
            return (SIMD2(Float(ht.center.x), Float(ht.center.z)), t)
        }
        let edgeSegs: [(a: SIMD2<Float>, b: SIMD2<Float>)] = topology.edges.compactMap { e in
            guard e.vertexIds.count == 2,
                  let v0 = topology.vertexById[e.vertexIds[0]],
                  let v1 = topology.vertexById[e.vertexIds[1]] else { return nil }
            return (SIMD2(Float(v0.pos.x), Float(v0.pos.z)), SIMD2(Float(v1.pos.x), Float(v1.pos.z)))
        }
        let heightField = TerrainHeightField(
            entries: terrainEntries,
            edgeSegs: edgeSegs,
            hexRadius: Float(topology.hexRadius)
        )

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

        // 2. Exact `SCENE_WORLD_ANCHORS` Landmark-Welded Rivers + Harbor-Safe Estuarine Deltas + Arched Stone Footbridges
        let riverRes = buildRiverNetwork(
            tiles: tiles,
            tileById: tileById,
            harborEdgeIds: harborEdgeIds,
            harborKeepouts: harborKeepouts,
            topology: topology,
            heightField: heightField,
            isNight: isNight
        )
        root.addChildNode(riverRes.node)
        trackedMaterials.append(contentsOf: riverRes.materials)

        // 3. Exact `SCENE_WORLD_ANCHORS` *Outlanders* Country Roads + Horse-Gate Godsway + Harbor Courtyard Roads + Crossing Bridges
        let roadRes = buildCountryRoadNetwork(
            tiles: tiles,
            tileById: tileById,
            harbors: harbors,
            harborEdgeIds: harborEdgeIds,
            harborKeepouts: harborKeepouts,
            riverSegments: riverRes.riverSegments,
            topology: topology,
            heightField: heightField,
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

    // MARK: - 2. Exact `SCENE_WORLD_ANCHORS` Landmark-Welded Rivers, Harbor-Safe Estuarine Deltas & Arched Stone Footbridges

    private static func buildRiverNetwork(
        tiles: [HexTile],
        tileById: [String: HexTile],
        harborEdgeIds: Set<String>,
        harborKeepouts: [SIMD2<Float>],
        topology: BoardTopology,
        heightField: TerrainHeightField,
        isNight: Bool
    ) -> (node: SCNNode, materials: [SCNMaterial], riverSegments: [(SIMD2<Float>, SIMD2<Float>)]) {
        let container = SCNNode()
        container.name = "CrossHexRiverNetwork"
        container.categoryBitMask = 1

        var rPos: [SIMD3<Float>] = []
        var rNorm: [SIMD3<Float>] = []
        var rUV: [SIMD2<Float>] = []
        var rCol: [SIMD4<Float>] = []
        var rIdx: [UInt32] = []

        var sandPos: [SIMD3<Float>] = []
        var sandNorm: [SIMD3<Float>] = []
        var sandCol: [SIMD4<Float>] = []
        var sandIdx: [UInt32] = []

        var bridgePos: [SIMD3<Float>] = []
        var bridgeNorm: [SIMD3<Float>] = []
        var bridgeCol: [SIMD4<Float>] = []
        var bridgeIdx: [UInt32] = []

        var riverSegments: [(SIMD2<Float>, SIMD2<Float>)] = []

        let S = heightField.scaleS
        let riverCol = SIMD3<Float>(0.31, 0.56, 0.65)
        let deltaCol = SIMD3<Float>(0.42, 0.70, 0.74)
        let sandbarCol = SIMD3<Float>(0.92, 0.85, 0.64)
        let bridgeStone = SIMD3<Float>(0.80, 0.77, 0.69)

        let riverHexIds = Set(tiles.compactMap { tile -> String? in
            guard let entry = sceneWorldAnchors[tile.sceneId], !entry.water.isEmpty else { return nil }
            return tile.id
        })

        func closestWaterAnchorWorld(hexId: String, toward target: SIMD2<Float>) -> (inside: SIMD2<Float>, exit: SIMD2<Float>, width: Float, waterY: Float?) {
            guard let hTopo = topology.hexById[hexId],
                  let tile = tileById[hexId],
                  let anchors = sceneWorldAnchors[tile.sceneId]?.water,
                  !anchors.isEmpty else {
                let c = topology.hexById[hexId].map { SIMD2<Float>(Float($0.center.x), Float($0.center.z)) } ?? .zero
                return (c, c, 0.24 * S, nil)
            }
            let c = SIMD2<Float>(Float(hTopo.center.x), Float(hTopo.center.z))
            var best = anchors[0]
            var bestD: Float = .greatestFiniteMagnitude
            for a in anchors {
                let wx = c + a.exit * S
                let d = simd_length(wx - target)
                if d < bestD {
                    bestD = d
                    best = a
                }
            }
            return (
                inside: c + best.inside * S,
                exit: c + best.exit * S,
                width: best.width * S,
                waterY: best.waterY.map { $0 * S }
            )
        }

        func isClearOfHarbors(_ pt: SIMD2<Float>, margin: Float) -> Bool {
            harborKeepouts.allSatisfy { simd_length($0 - pt) >= margin }
        }

        var usedDeltaEdges = Set<String>()
        func isCoastalEdgeSafeForDelta(hexId: String, edge: EdgeTopologyNode) -> Bool {
            guard edge.isCoastal && !harborEdgeIds.contains(edge.id) && !usedDeltaEdges.contains(edge.id),
                  let hTopo = topology.hexById[hexId] else { return false }
            let c = SIMD2<Float>(Float(hTopo.center.x), Float(hTopo.center.z))
            let mid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
            let outDir = simd_normalize(mid - c)
            let tang = SIMD2<Float>(-outDir.y, outDir.x)
            let checks: [(SIMD2<Float>, Float)] = [
                (mid + outDir * 0.28 * S, 2.30),
                (mid + outDir * 0.56 * S, 2.48),
                (mid + outDir * 0.82 * S + tang * 0.26 * S, 2.52),
                (mid + outDir * 0.82 * S - tang * 0.30 * S, 2.52),
                (mid + outDir * 1.24 * S + tang * 0.50 * S, 2.35),
                (mid + outDir * 1.24 * S - tang * 0.50 * S, 2.35),
            ]
            return checks.allSatisfy { isClearOfHarbors($0.0, margin: $0.1) }
        }

        func emitRiverChannel(
            control3D: [SIMD3<Float>],
            widthStart: Float,
            widthEnd: Float,
            steps: Int,
            colorEnd: SIMD3<Float> = riverCol,
            followInlandTerrain: Bool = true
        ) {
            let raw3D = sampleCatmullRom3D(control3D, steps: steps)
            var adjusted: [SIMD3<Float>] = []
            adjusted.reserveCapacity(raw3D.count)
            for p in raw3D {
                let d2 = detourSinglePointAroundPlaques(SIMD2(p.x, p.z), pad: max(widthStart, widthEnd) * 0.52, tiles: tiles, topology: topology)
                let yVal: Float
                if followInlandTerrain && p.y >= 0.0445 * S {
                    yVal = max(p.y, heightField.worldRiverY(at: d2))
                } else {
                    yVal = p.y
                }
                adjusted.append(SIMD3(d2.x, yVal, d2.y))
            }
            for i in 0..<(adjusted.count - 1) {
                riverSegments.append((SIMD2(adjusted[i].x, adjusted[i].z), SIMD2(adjusted[i + 1].x, adjusted[i + 1].z)))
            }
            appendCurvedRibbon3D(
                points: adjusted,
                widthStart: widthStart,
                widthEnd: widthEnd,
                colorStart: riverCol,
                colorEnd: colorEnd,
                positions: &rPos,
                normals: &rNorm,
                uvs: &rUV,
                colors: &rCol,
                indices: &rIdx
            )
        }

        var riverAdj: [String: Set<String>] = [:]
        for id in riverHexIds { riverAdj[id] = [] }
        var drainedRiverHexes = Set<String>()
        var totalRiverCount = 0

        // 1A. Link adjacent river hexes directly across shared edge midpoints (0.000-gap weld >= 0.25 S inside BOTH pools!)
        for edge in topology.edges where !edge.isCoastal && edge.adjacentHexIds.count == 2 {
            let idA = edge.adjacentHexIds[0]
            let idB = edge.adjacentHexIds[1]
            guard riverHexIds.contains(idA) && riverHexIds.contains(idB) else { continue }
            let mid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
            let ancA = closestWaterAnchorWorld(hexId: idA, toward: mid)
            let ancB = closestWaterAnchorWorld(hexId: idB, toward: mid)
            let exA = detourSinglePointAroundPlaques(ancA.exit, pad: 0.14, tiles: tiles, topology: topology)
            let exB = detourSinglePointAroundPlaques(ancB.exit, pad: 0.14, tiles: tiles, topology: topology)
            let yRivA = max(0.0485 * S, ancA.waterY ?? 0.0485 * S)
            let yRivB = max(0.0485 * S, ancB.waterY ?? 0.0485 * S)
            let yMid: Float = 0.0490 * S
            let w = min(ancA.width, ancB.width)

            emitRiverChannel(
                control3D: [
                    SIMD3(ancA.inside.x, yRivA, ancA.inside.y),
                    SIMD3(exA.x, yRivA, exA.y),
                    SIMD3(mid.x, yMid, mid.y),
                    SIMD3(exB.x, yRivB, exB.y),
                    SIMD3(ancB.inside.x, yRivB, ancB.inside.y),
                ],
                widthStart: w,
                widthEnd: w,
                steps: 20,
                colorEnd: riverCol,
                followInlandTerrain: true
            )
            riverAdj[idA, default: []].insert(idB)
            riverAdj[idB, default: []].insert(idA)
            totalRiverCount += 1

            // Charming Arched Stone Footbridge near the seam (offset 0.42 so it clears Concept-09 road banners!)
            if let hA = topology.hexById[idA], let hB = topology.hexById[idB] {
                let cA = SIMD2<Float>(Float(hA.center.x), Float(hA.center.z))
                let cB = SIMD2<Float>(Float(hB.center.x), Float(hB.center.z))
                let dir = simd_normalize(cB - cA)
                let bridgeCenter = mid + dir * 0.42 * S
                if !isInsidePlaqueZone(bridgeCenter, tiles: tiles, topology: topology) {
                    let bY = heightField.worldRiverY(at: bridgeCenter)
                    appendArchedBridgeMesh(
                        centerXZ: bridgeCenter,
                        waterY: bY,
                        riverDir: dir,
                        color: bridgeStone,
                        positions: &bridgePos,
                        normals: &bridgeNorm,
                        colors: &bridgeCol,
                        indices: &bridgeIdx
                    )
                }
            }
        }

        // 1B. Route coastal river hexes cleanly out through Harbor-safe coastal edges into bifurcated estuarine deltas!
        func addEstuarineDeltaAtEdge(
            hexId: String,
            coastalEdge: EdgeTopologyNode,
            anchorInside: SIMD2<Float>,
            anchorExit: SIMD2<Float>,
            channelW: Float,
            anchorWaterY: Float?
        ) {
            guard let hTopo = topology.hexById[hexId] else { return }
            let c = SIMD2<Float>(Float(hTopo.center.x), Float(hTopo.center.z))
            let mid = SIMD2<Float>(Float(coastalEdge.midpoint.x), Float(coastalEdge.midpoint.z))
            let outDir = simd_normalize(mid - c)
            let tang = SIMD2<Float>(-outDir.y, outDir.x)

            let exPt = detourSinglePointAroundPlaques(anchorExit, pad: 0.14, tiles: tiles, topology: topology)
            let midInland = detourSinglePointAroundPlaques((exPt + mid) * 0.5 + tang * 0.08 * S, pad: 0.14, tiles: tiles, topology: topology)
            let yStart = max(0.0490 * S, anchorWaterY ?? 0.0490 * S)

            // Main river channel stepping cleanly from source water down to Narrow Sea (-0.106)!
            emitRiverChannel(
                control3D: [
                    SIMD3(anchorInside.x, yStart, anchorInside.y),
                    SIMD3(exPt.x, yStart, exPt.y),
                    SIMD3(midInland.x, 0.0485 * S, midInland.y),
                    SIMD3(mid.x, 0.0445 * S, mid.y),
                    SIMD3((mid + outDir * 0.34 * S + tang * 0.06 * S).x, -0.022 * S, (mid + outDir * 0.34 * S + tang * 0.06 * S).y),
                    SIMD3((mid + outDir * 0.78 * S + tang * 0.18 * S).x, -0.106 * S, (mid + outDir * 0.78 * S + tang * 0.18 * S).y),
                ],
                widthStart: channelW,
                widthEnd: channelW * 1.58,
                steps: 20,
                colorEnd: deltaCol,
                followInlandTerrain: true
            )

            // Secondary bifurcated distributary fork fanning around a golden sandy delta sandbar islet!
            let f0 = mid + outDir * 0.14 * S
            let f1 = mid + outDir * 0.44 * S - tang * 0.16 * S
            let f2 = mid + outDir * 0.80 * S - tang * 0.28 * S
            emitRiverChannel(
                control3D: [
                    SIMD3(f0.x, 0.024 * S, f0.y),
                    SIMD3(f1.x, -0.052 * S, f1.y),
                    SIMD3(f2.x, -0.108 * S, f2.y),
                ],
                widthStart: max(0.15 * S, channelW * 0.62),
                widthEnd: max(0.24 * S, channelW * 1.05),
                steps: 12,
                colorEnd: deltaCol,
                followInlandTerrain: false
            )

            // Golden sandy estuarine sandbar islet nestled between the bifurcated river mouths
            let sbPt = mid + outDir * 0.54 * S - tang * 0.04 * S
            appendConeFrustum(
                centerXZ: sbPt,
                yBottom: -0.13 * S,
                yTop: -0.042 * S,
                rBottom: 0.22 * S,
                rTop: 0.12 * S,
                sides: 7,
                colorBottom: sandbarCol * 0.86,
                colorTop: sandbarCol,
                positions: &sandPos,
                normals: &sandNorm,
                colors: &sandCol,
                indices: &sandIdx
            )

            usedDeltaEdges.insert(coastalEdge.id)
            totalRiverCount += 1
        }

        for hexId in riverHexIds.sorted() {
            if totalRiverCount >= 14 { break }
            guard let hTopo = topology.hexById[hexId] else { continue }
            var bestCoastal: EdgeTopologyNode?
            var bestDist: Float = .greatestFiniteMagnitude
            for eid in hTopo.edgeIds {
                guard let eNode = topology.edgeById[eid],
                      isCoastalEdgeSafeForDelta(hexId: hexId, edge: eNode) else { continue }
                let eMid = SIMD2<Float>(Float(eNode.midpoint.x), Float(eNode.midpoint.z))
                let anc = closestWaterAnchorWorld(hexId: hexId, toward: eMid)
                let d = simd_length(anc.exit - eMid)
                if d < bestDist {
                    bestDist = d
                    bestCoastal = eNode
                }
            }
            if let coastEdge = bestCoastal {
                let eMid = SIMD2<Float>(Float(coastEdge.midpoint.x), Float(coastEdge.midpoint.z))
                let anc = closestWaterAnchorWorld(hexId: hexId, toward: eMid)
                addEstuarineDeltaAtEdge(
                    hexId: hexId,
                    coastalEdge: coastEdge,
                    anchorInside: anc.inside,
                    anchorExit: anc.exit,
                    channelW: anc.width,
                    anchorWaterY: anc.waterY
                )
                drainedRiverHexes.insert(hexId)
            }
        }

        // Flood-fill drained status across connected river components
        func markComponentDrained() {
            var queue = Array(drainedRiverHexes)
            while let cur = queue.first {
                queue.removeFirst()
                for nb in riverAdj[cur] ?? [] {
                    if !drainedRiverHexes.contains(nb) {
                        drainedRiverHexes.insert(nb)
                        queue.append(nb)
                    }
                }
            }
        }
        markComponentDrained()

        // 1C. For ANY inland river component not yet drained to sea, route 1 clean tributary strictly around
        //     an ADJACENT 60° outer flank corner of a neighboring coastal hex (ZERO non-river courtyard cuts!)
        for hexId in riverHexIds.sorted() {
            if drainedRiverHexes.contains(hexId) || totalRiverCount >= 14 { continue }
            guard let hTopo = topology.hexById[hexId] else { continue }
            var routed = false
            for nId in hTopo.adjacentHexIds where !routed {
                guard let nTopo = topology.hexById[nId] else { continue }
                guard let sharedEdge = topology.edges.first(where: {
                    !$0.isCoastal && $0.adjacentHexIds.contains(hexId) && $0.adjacentHexIds.contains(nId)
                }) else { continue }
                guard let coastEdge = nTopo.edgeIds.compactMap({ topology.edgeById[$0] }).first(where: { e in
                    isCoastalEdgeSafeForDelta(hexId: nId, edge: e) &&
                    e.vertexIds.contains(where: { sharedEdge.vertexIds.contains($0) })
                }) else { continue }

                let nCenter = SIMD2<Float>(Float(nTopo.center.x), Float(nTopo.center.z))
                let sMid = SIMD2<Float>(Float(sharedEdge.midpoint.x), Float(sharedEdge.midpoint.z))
                let cMid = SIMD2<Float>(Float(coastEdge.midpoint.x), Float(coastEdge.midpoint.z))
                let flankVec = (sMid + cMid) * 0.5 - nCenter
                let flankLen = simd_length(flankVec)
                if flankLen < 0.45 * S { continue }
                let flankApex = nCenter + (flankVec / flankLen) * 1.54 * S
                if isInsidePlaqueZone(flankApex, tiles: tiles, topology: topology) { continue }

                let anc = closestWaterAnchorWorld(hexId: hexId, toward: sMid)
                let yRiv = max(0.0490 * S, anc.waterY ?? 0.0490 * S)
                let w = min(0.24 * S, anc.width)
                emitRiverChannel(
                    control3D: [
                        SIMD3(anc.inside.x, yRiv, anc.inside.y),
                        SIMD3(anc.exit.x, yRiv, anc.exit.y),
                        SIMD3(sMid.x, 0.0490 * S, sMid.y),
                        SIMD3(flankApex.x, 0.0490 * S, flankApex.y),
                    ],
                    widthStart: w,
                    widthEnd: w,
                    steps: 18,
                    colorEnd: riverCol,
                    followInlandTerrain: true
                )
                addEstuarineDeltaAtEdge(
                    hexId: nId,
                    coastalEdge: coastEdge,
                    anchorInside: sMid,
                    anchorExit: flankApex,
                    channelW: w,
                    anchorWaterY: 0.0490 * S
                )
                drainedRiverHexes.insert(hexId)
                markComponentDrained()
                routed = true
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

        if !sandIdx.isEmpty {
            let geo = makeGeometry(positions: sandPos, normals: sandNorm, uvs: nil, colors: sandCol, indices: sandIdx)
            let mat = SCNMaterial()
            mat.lightingModel = .physicallyBased
            mat.diffuse.contents = ProceduralTextureLibrary.shared.texture(for: .sand) ?? NSColor.white
            mat.roughness.contents = NSNumber(value: 0.92)
            mat.metalness.contents = NSNumber(value: 0.0)
            mat.shaderModifiers = WatercolorShaderModifiers.modifiers(for: .stone)
            mat.setValue(nightVal, forKey: "uPaintNight")
            geo.materials = [mat]
            materials.append(mat)
            let node = SCNNode(geometry: geo)
            node.name = "DeltaSandbarIslets"
            node.castsShadow = false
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

        return (container, materials, riverSegments)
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
        float edgeMask = smoothstep(0.0f, 0.22f, bankDist) * smoothstep(0.0f, 0.06f, tipDist);
        if (edgeMask < 0.02f) {
            discard_fragment();
        }

        float r1 = sin(wp.x * 5.8f + wp.z * 4.2f - t * 1.6f);
        float r2 = cos(wp.x * 4.1f - wp.z * 6.8f - t * 1.2f);
        float shimmer = smoothstep(0.68f, 0.96f, (r1 * r2) * 0.5f + 0.5f);

        float3 col = _output.color.rgb * mix(float3(0.90f, 0.96f, 0.99f), float3(0.55f, 0.72f, 0.94f), uPaintNight);
        float3 foam = mix(float3(0.88f, 0.90f, 0.82f), float3(0.56f, 0.76f, 0.95f), uPaintNight);
        col += foam * shimmer * 0.09f;

        float alpha = edgeMask * 0.90f;
        _output.color = float4(col * alpha, alpha);
    }
    """

    // MARK: - 3. Exact `SCENE_WORLD_ANCHORS` *Outlanders* Country Roads + Horse-Gate Godsway + Harbor Courtyard Roads

    private static func buildCountryRoadNetwork(
        tiles: [HexTile],
        tileById: [String: HexTile],
        harbors: [HarborSite],
        harborEdgeIds: Set<String>,
        harborKeepouts: [SIMD2<Float>],
        riverSegments: [(SIMD2<Float>, SIMD2<Float>)],
        topology: BoardTopology,
        heightField: TerrainHeightField,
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

        var bridgePos: [SIMD3<Float>] = []
        var bridgeNorm: [SIMD3<Float>] = []
        var bridgeCol: [SIMD4<Float>] = []
        var bridgeIdx: [UInt32] = []

        var pathSegments: [(SIMD2<Float>, SIMD2<Float>)] = []
        var connectedPathEdgeIds = Set<String>()

        let S = heightField.scaleS
        // Warm Outlanders packed-earth tint multiplying our smooth polka-dot-free `.roadDecal` texture!
        let outlandersEarth = SIMD3<Float>(0.97, 0.94, 0.89)
        let godswayWarm = SIMD3<Float>(0.95, 0.90, 0.83)
        let harborCourtyardTint = SIMD3<Float>(0.96, 0.94, 0.90)
        let bridgeStone = SIMD3<Float>(0.80, 0.77, 0.69)

        func pickNearestRoadAnchorWorld(hexId: String, toward target: SIMD2<Float>) -> (inside: SIMD2<Float>, exit: SIMD2<Float>, width: Float)? {
            guard let hTopo = topology.hexById[hexId],
                  let tile = tileById[hexId],
                  let anchors = sceneWorldAnchors[tile.sceneId]?.roads,
                  !anchors.isEmpty else { return nil }
            let c = SIMD2<Float>(Float(hTopo.center.x), Float(hTopo.center.z))
            var best = anchors[0]
            var bestD: Float = .greatestFiniteMagnitude
            for a in anchors {
                let wx = c + a.exit * S
                let d = simd_length(wx - target)
                if d < bestD {
                    bestD = d
                    best = a
                }
            }
            return (inside: c + best.inside * S, exit: c + best.exit * S, width: best.width * S)
        }

        func emitCountryRoad(
            control2D: [SIMD2<Float>],
            widthStart: Float,
            widthEnd: Float,
            steps: Int,
            colorStart: SIMD3<Float> = outlandersEarth,
            colorEnd: SIMD3<Float> = outlandersEarth
        ) {
            let raw2D = sampleCatmullRom2D(control2D, steps: steps)
            let pad = max(widthStart, widthEnd) * 0.54
            var pts3D: [SIMD3<Float>] = []
            pts3D.reserveCapacity(raw2D.count)
            for p in raw2D {
                let d2 = detourSinglePointAroundPlaques(p, pad: pad, tiles: tiles, topology: topology)
                let y = heightField.worldPathY(at: d2)
                pts3D.append(SIMD3(d2.x, y, d2.y))
            }
            for i in 0..<(pts3D.count - 1) {
                pathSegments.append((SIMD2(pts3D[i].x, pts3D[i].z), SIMD2(pts3D[i + 1].x, pts3D[i + 1].z)))
            }
            appendCurvedRibbon3D(
                points: pts3D,
                widthStart: widthStart,
                widthEnd: widthEnd,
                colorStart: colorStart,
                colorEnd: colorEnd,
                swapUV: true,
                positions: &pPos,
                normals: &pNorm,
                uvs: &pUV,
                colors: &pCol,
                indices: &pIdx
            )
        }

        // 2A. Connect adjacent road-bearing hexes directly across shared edge midpoints (welding inside BOTH lanes!)
        for edge in topology.edges where !edge.isCoastal && edge.adjacentHexIds.count == 2 {
            let idA = edge.adjacentHexIds[0]
            let idB = edge.adjacentHexIds[1]
            let mid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
            guard let ancA = pickNearestRoadAnchorWorld(hexId: idA, toward: mid),
                  let ancB = pickNearestRoadAnchorWorld(hexId: idB, toward: mid) else { continue }
            let exA = detourSinglePointAroundPlaques(ancA.exit, pad: 0.14, tiles: tiles, topology: topology)
            let exB = detourSinglePointAroundPlaques(ancB.exit, pad: 0.14, tiles: tiles, topology: topology)
            let w = max(ancA.width, ancB.width)
            let isDoth = (tileById[idA]?.sceneId == .dothrakiSea || tileById[idB]?.sceneId == .dothrakiSea)
            emitCountryRoad(
                control2D: [ancA.inside, exA, mid, exB, ancB.inside],
                widthStart: w,
                widthEnd: w,
                steps: 20,
                colorStart: isDoth ? godswayWarm : outlandersEarth,
                colorEnd: outlandersEarth
            )
            connectedPathEdgeIds.insert(edge.id)
        }

        // 2B. HERO GUARANTEE: Always weld BOTH NW (`[-0.46,-0.90]->[-0.68,-1.14]`) & SE (`[0.22,0.84]->[0.36,1.14]`)
        //     exits of Vaes Dothrak's Bronze Horse Gate Godsway continuously across neighboring hexes (`0.000` gap!)
        for tile in tiles where tile.sceneId == .dothrakiSea {
            guard let hTopo = topology.hexById[tile.id],
                  let godswayAnchors = sceneWorldAnchors[.dothrakiSea]?.roads else { continue }
            let c = SIMD2<Float>(Float(hTopo.center.x), Float(hTopo.center.z))
            for anc in godswayAnchors {
                let inPt = c + anc.inside * S
                let exPt = c + anc.exit * S
                var bestEdge: EdgeTopologyNode?
                var bestD: Float = .greatestFiniteMagnitude
                for eid in hTopo.edgeIds {
                    guard let eNode = topology.edgeById[eid] else { continue }
                    let eMid = SIMD2<Float>(Float(eNode.midpoint.x), Float(eNode.midpoint.z))
                    let d = simd_length(eMid - exPt)
                    if d < bestD {
                        bestD = d
                        bestEdge = eNode
                    }
                }
                guard let targetEdge = bestEdge, !connectedPathEdgeIds.contains(targetEdge.id) else { continue }
                let mid = SIMD2<Float>(Float(targetEdge.midpoint.x), Float(targetEdge.midpoint.z))
                let detEx = detourSinglePointAroundPlaques(exPt, pad: 0.14, tiles: tiles, topology: topology)
                if targetEdge.isCoastal {
                    let outDir = simd_normalize(mid - c)
                    let endPt = harborEdgeIds.contains(targetEdge.id)
                        ? (mid + outDir * harborCourtyardGateLocalN * S)
                        : mid
                    emitCountryRoad(
                        control2D: [inPt, detEx, endPt],
                        widthStart: anc.width * S,
                        widthEnd: 0.25 * S,
                        steps: 16,
                        colorStart: godswayWarm,
                        colorEnd: outlandersEarth
                    )
                } else if let otherId = targetEdge.adjacentHexIds.first(where: { $0 != tile.id }),
                          let otherTopo = topology.hexById[otherId] {
                    if let otherRoad = pickNearestRoadAnchorWorld(hexId: otherId, toward: mid) {
                        let oEx = detourSinglePointAroundPlaques(otherRoad.exit, pad: 0.14, tiles: tiles, topology: topology)
                        emitCountryRoad(
                            control2D: [inPt, detEx, mid, oEx, otherRoad.inside],
                            widthStart: anc.width * S,
                            widthEnd: otherRoad.width,
                            steps: 20,
                            colorStart: godswayWarm,
                            colorEnd: outlandersEarth
                        )
                    } else {
                        let otherC = SIMD2<Float>(Float(otherTopo.center.x), Float(otherTopo.center.z))
                        let dir = simd_normalize(otherC - mid)
                        let endPt = detourSinglePointAroundPlaques(mid + dir * 0.88 * S, pad: 0.14, tiles: tiles, topology: topology)
                        emitCountryRoad(
                            control2D: [inPt, detEx, mid, endPt],
                            widthStart: anc.width * S,
                            widthEnd: 0.23 * S,
                            steps: 18,
                            colorStart: godswayWarm,
                            colorEnd: outlandersEarth
                        )
                    }
                }
                connectedPathEdgeIds.insert(targetEdge.id)
            }
        }

        // 2C. Exact Harbor Courtyard Gate Access Roads (`0.000` gap weld at `n = +0.02, t = 0.0` into EVERY Harbor plaza!):
        //     Welds straight into host coastal hex's nearest road anchor when within `1.65 S`, or sweeps warmly inland!
        for (hIdx, harbor) in harbors.enumerated() {
            guard let edge = topology.edgeById[harbor.coastalEdgeId],
                  let adjHexId = edge.adjacentHexIds.first,
                  let hexTopo = topology.hexById[adjHexId] else { continue }
            let hexCenter = SIMD2<Float>(Float(hexTopo.center.x), Float(hexTopo.center.z))
            let edgeMid = SIMD2<Float>(Float(edge.midpoint.x), Float(edge.midpoint.z))
            let toCenter = hexCenter - edgeMid
            let dist = simd_length(toCenter)
            guard dist > 0.2 else { continue }
            let inDir = toCenter / dist
            let outDir = -inDir
            let tang = SIMD2<Float>(-inDir.y, inDir.x)

            // Overlap `0.04` past Harbor Courtyard Gate `(n = +0.02)` so stairs & road share a 0.000-gap join!
            let gatePt = edgeMid + outDir * (harborCourtyardGateLocalN + 0.04) * S
            if let hostRoad = pickNearestRoadAnchorWorld(hexId: adjHexId, toward: edgeMid),
               simd_length(hostRoad.exit - edgeMid) < 1.65 * S {
                let midPt = detourSinglePointAroundPlaques(
                    (edgeMid + hostRoad.exit) * 0.5 + inDir * 0.12 * S,
                    pad: 0.14,
                    tiles: tiles,
                    topology: topology
                )
                emitCountryRoad(
                    control2D: [gatePt, edgeMid + inDir * 0.14 * S, midPt, hostRoad.exit, hostRoad.inside],
                    widthStart: 0.26 * S,
                    widthEnd: hostRoad.width,
                    steps: 18,
                    colorStart: harborCourtyardTint,
                    colorEnd: outlandersEarth
                )
            } else {
                let curveDir: Float = (hIdx % 2 == 0 ? 1.0 : -1.0) * 0.16 * S
                let p1 = detourSinglePointAroundPlaques(edgeMid + inDir * 0.44 * S + tang * (curveDir * 0.5), pad: 0.14, tiles: tiles, topology: topology)
                let p2 = detourSinglePointAroundPlaques(edgeMid + inDir * 0.94 * S + tang * curveDir, pad: 0.14, tiles: tiles, topology: topology)
                emitCountryRoad(
                    control2D: [gatePt, p1, p2],
                    widthStart: 0.26 * S,
                    widthEnd: 0.21 * S,
                    steps: 14,
                    colorStart: harborCourtyardTint,
                    colorEnd: outlandersEarth
                )
            }
        }

        // 2D. Arched Stone Footbridges wherever a cross-hex *Outlanders* country road crosses a cross-hex river!
        var placedBridges: [SIMD2<Float>] = []
        for (ra, rb) in riverSegments {
            if placedBridges.count >= 6 { break }
            let rd = rb - ra
            for (pa, pb) in pathSegments {
                if placedBridges.count >= 6 { break }
                let pd = pb - pa
                let denom = rd.x * pd.y - rd.y * pd.x
                if abs(denom) < 1e-4 { continue }
                let diff = pa - ra
                let u = (diff.x * pd.y - diff.y * pd.x) / denom
                let v = (diff.x * rd.y - diff.y * rd.x) / denom
                if u < 0.08 || u > 0.92 || v < 0.08 || v > 0.92 { continue }
                let ix = ra + rd * u
                let vClear = topology.vertices.allSatisfy {
                    simd_length(ix - SIMD2(Float($0.pos.x), Float($0.pos.z))) >= 0.56 * S
                }
                let hClear = harborKeepouts.allSatisfy { simd_length(ix - $0) >= 1.85 }
                if !vClear || !hClear || isInsidePlaqueZone(ix, tiles: tiles, topology: topology) { continue }
                if heightField.distToNearestEdge(ix) < 0.40 * S { continue }
                if placedBridges.contains(where: { simd_length(ix - $0) < 1.15 * S }) { continue }
                let riverDir = simd_length(rd) > 1e-4 ? simd_normalize(rd) : SIMD2<Float>(1, 0)
                let bY = heightField.worldRiverY(at: ix)
                appendArchedBridgeMesh(
                    centerXZ: ix,
                    waterY: bY,
                    riverDir: riverDir,
                    color: bridgeStone,
                    positions: &bridgePos,
                    normals: &bridgeNorm,
                    colors: &bridgeCol,
                    indices: &bridgeIdx
                )
                placedBridges.append(ix)
            }
        }

        var materials: [SCNMaterial] = []
        let nightVal = NSNumber(value: isNight ? Float(1.0) : Float(0.0))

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
            node.name = "RoadRiverCrossingBridges"
            node.castsShadow = true
            node.categoryBitMask = 1
            container.addChildNode(node)
        }

        return (container, materials)
    }

    private static func appendArchedBridgeMesh(
        centerXZ: SIMD2<Float>,
        waterY: Float,
        riverDir: SIMD2<Float>,
        color: SIMD3<Float>,
        positions: inout [SIMD3<Float>],
        normals: inout [SIMD3<Float>],
        colors: inout [SIMD4<Float>],
        indices: inout [UInt32]
    ) {
        let dir = simd_length(riverDir) > 1e-4 ? simd_normalize(riverDir) : SIMD2<Float>(0, 1)
        let rightX = SIMD2<Float>(dir.y, -dir.x)
        appendOrientedBox(
            center: SIMD3(centerXZ.x, waterY + 0.036, centerXZ.y),
            axisX: rightX,
            axisZ: dir,
            halfExtents: SIMD3(0.21, 0.022, 0.088),
            color: color,
            positions: &positions,
            normals: &normals,
            colors: &colors,
            indices: &indices
        )
        for side in [-1.0 as Float, 1.0 as Float] {
            let parapetPt = centerXZ + dir * (0.074 * side)
            appendOrientedBox(
                center: SIMD3(parapetPt.x, waterY + 0.064, parapetPt.y),
                axisX: rightX,
                axisZ: dir,
                halfExtents: SIMD3(0.20, 0.024, 0.018),
                color: color * 0.92,
                positions: &positions,
                normals: &normals,
                colors: &colors,
                indices: &indices
            )
        }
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

    private static func detourSinglePointAroundPlaques(
        _ pt: SIMD2<Float>,
        pad: Float,
        tiles: [HexTile],
        topology: BoardTopology
    ) -> SIMD2<Float> {
        var p = pt
        let halfW: Float = 0.44 + pad
        let zMin: Float = 1.24 - pad * 0.5
        let zMax: Float = 1.88 + pad * 0.5
        let zMid: Float = (zMin + zMax) * 0.5
        for tile in tiles where tile.numberToken != nil {
            guard let h = topology.hexById[tile.id] else { continue }
            let cx = Float(h.center.x)
            let cz = Float(h.center.z)
            let lx = p.x - cx
            let lz = p.y - cz
            if abs(lx) < halfW && lz > zMin && lz < zMax {
                let pushX = abs(lx) > 0.16
                if pushX {
                    p.x = cx + (lx >= 0 ? halfW + 0.02 : -(halfW + 0.02))
                } else {
                    p.y = cz + (lz < zMid ? zMin - 0.02 : zMax + 0.02)
                }
            }
        }
        return p
    }

    private static func sampleCatmullRom2D(_ ctrl: [SIMD2<Float>], steps: Int) -> [SIMD2<Float>] {
        guard ctrl.count >= 2 else { return ctrl }
        if ctrl.count == 2 {
            return (0...steps).map { i in
                let t = Float(i) / Float(max(1, steps))
                return simd_mix(ctrl[0], ctrl[1], SIMD2<Float>(repeating: t))
            }
        }
        let segs = ctrl.count - 1
        var out: [SIMD2<Float>] = []
        out.reserveCapacity(steps + 1)
        for i in 0...steps {
            let u = Float(i) / Float(max(1, steps)) * Float(segs)
            let idx = min(segs - 1, Int(floor(u)))
            let t = u - Float(idx)
            let p0 = ctrl[max(0, idx - 1)]
            let p1 = ctrl[idx]
            let p2 = ctrl[min(ctrl.count - 1, idx + 1)]
            let p3 = ctrl[min(ctrl.count - 1, idx + 2)]
            let t2 = t * t
            let t3 = t2 * t
            let pt = 0.5 * (
                (2.0 * p1) +
                (-p0 + p2) * t +
                (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
                (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pt)
        }
        return out
    }

    private static func sampleCatmullRom3D(_ ctrl: [SIMD3<Float>], steps: Int) -> [SIMD3<Float>] {
        guard ctrl.count >= 2 else { return ctrl }
        if ctrl.count == 2 {
            return (0...steps).map { i in
                let t = Float(i) / Float(max(1, steps))
                return simd_mix(ctrl[0], ctrl[1], SIMD3<Float>(repeating: t))
            }
        }
        let segs = ctrl.count - 1
        var out: [SIMD3<Float>] = []
        out.reserveCapacity(steps + 1)
        for i in 0...steps {
            let u = Float(i) / Float(max(1, steps)) * Float(segs)
            let idx = min(segs - 1, Int(floor(u)))
            let t = u - Float(idx)
            let p0 = ctrl[max(0, idx - 1)]
            let p1 = ctrl[idx]
            let p2 = ctrl[min(ctrl.count - 1, idx + 1)]
            let p3 = ctrl[min(ctrl.count - 1, idx + 2)]
            let t2 = t * t
            let t3 = t2 * t
            let pt = 0.5 * (
                (2.0 * p1) +
                (-p0 + p2) * t +
                (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
                (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pt)
        }
        return out
    }

    private static func appendCurvedRibbon3D(
        points: [SIMD3<Float>],
        widthStart: Float,
        widthEnd: Float,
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
            let tang2D = SIMD2<Float>(next.x - prev.x, next.z - prev.z)
            let tLen = simd_length(tang2D)
            let dir2D = tLen > 1e-5 ? (tang2D / tLen) : SIMD2<Float>(1, 0)
            let perp = SIMD2<Float>(-dir2D.y, dir2D.x)
            let halfW = (widthStart + (widthEnd - widthStart) * t) * 0.5
            let col = simd_mix(colorStart, colorEnd, SIMD3<Float>(repeating: t))
            let pt = points[i]

            positions.append(SIMD3(pt.x - perp.x * halfW, pt.y, pt.z - perp.y * halfW))
            normals.append(SIMD3(0, 1, 0))
            uvs.append(swapUV ? SIMD2(t, 0.0) : SIMD2(0.0, t))
            colors.append(SIMD4(col, 1))

            positions.append(SIMD3(pt.x + perp.x * halfW, pt.y, pt.z + perp.y * halfW))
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
