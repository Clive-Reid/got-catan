import Foundation

// ============================================================================
// Pure Swift Official Catan 5th Edition & 4-8 Player Westeros Rules Engine
// - Foundation-only, Swift 6 strict concurrency (`Sendable`)
// - Supports 2-8 players across `standard_19`, `extended_30`, and `grand_37`
// - 100% parity with verified TypeScript engine + `BlockedPlacementReason` diagnostics
// ============================================================================

// MARK: - Deterministic Seeded PRNG (SplitMix64)

public struct SeededRNG: RandomNumberGenerator, Sendable {
    private var state: UInt64

    public init(seed: UInt64) {
        self.state = seed == 0 ? 0x9E37_79B9_7F4A_7C15 : seed
    }

    public mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }

    /// Returns a deterministic Double in `[0.0, 1.0)`.
    public mutating func nextUnitDouble() -> Double {
        let top53 = next() >> 11
        return Double(top53) / Double(1 << 53)
    }

    /// Returns a deterministic Int in `[0, upperBound)`.
    public mutating func nextInt(upperBound: Int) -> Int {
        precondition(upperBound > 0)
        return Int(next() % UInt64(upperBound))
    }

    public mutating func shuffled<T>(_ items: [T]) -> [T] {
        var copy = items
        if copy.count <= 1 { return copy }
        for i in stride(from: copy.count - 1, through: 1, by: -1) {
            let j = nextInt(upperBound: i + 1)
            if i != j {
                copy.swapAt(i, j)
            }
        }
        return copy
    }
}

// MARK: - Rule Error & Result Contracts

public struct EngineRuleError: Error, LocalizedError, Equatable, Sendable {
    public let code: String
    public let message: String
    public let blockedEvent: BlockedPlacementEvent?

    public init(code: String, message: String, blockedEvent: BlockedPlacementEvent? = nil) {
        self.code = code
        self.message = message
        self.blockedEvent = blockedEvent
    }

    public var errorDescription: String? { message }
}

public struct CreateGamePlayerInput: Hashable, Sendable {
    public let id: String
    public let name: String
    public let house: HouseId?
    public let isAi: Bool
    public let connected: Bool
    public let seatIndex: Int?

    public init(
        id: String,
        name: String,
        house: HouseId? = nil,
        isAi: Bool = false,
        connected: Bool = true,
        seatIndex: Int? = nil
    ) {
        self.id = id
        self.name = name
        self.house = house
        self.isAi = isAi
        self.connected = connected
        self.seatIndex = seatIndex
    }
}

public struct ApplyActionResult: Sendable {
    public let ok: Bool
    public let state: GameState
    public let diceRoll: DiceRollEvent?
    public let producingHexIds: [String]
    public let errorCode: String?
    public let errorMessage: String?
    public let blockedEvent: BlockedPlacementEvent?

    public init(
        ok: Bool,
        state: GameState,
        diceRoll: DiceRollEvent? = nil,
        producingHexIds: [String] = [],
        errorCode: String? = nil,
        errorMessage: String? = nil,
        blockedEvent: BlockedPlacementEvent? = nil
    ) {
        self.ok = ok
        self.state = state
        self.diceRoll = diceRoll
        self.producingHexIds = producingHexIds
        self.errorCode = errorCode
        self.errorMessage = errorMessage
        self.blockedEvent = blockedEvent
    }
}

public struct GeneratedBoard: Sendable {
    public let mapPreset: MapPresetId
    public let topology: BoardTopology
    public let hexes: [String: HexTile]
    public let hexOrder: [String]
    public let vertices: [String: VertexState]
    public let edges: [String: EdgeState]
    public let harbors: [HarborSite]
    public let robberHexId: String
    public let bank: ResourceCountMap
    public let devDeck: [DevCardInstance]
}

public struct LongestRoadResult: Equatable, Sendable {
    public let length: Int
    public let bestEdgePath: [String]

    public init(length: Int, bestEdgePath: [String]) {
        self.length = length
        self.bestEdgePath = bestEdgePath
    }
}

// MARK: - Longest Road & Largest Army Solver (Bitmask DFS + Opponent Vertex Splitting)

public enum LongestRoadSolver {
    /// Hard safety cap on recursive DFS steps per player evaluation.
    /// Every legal 15-road Catan hex-grid subgraph completes exhaustively in < 2,500 steps.
    public static let maxDfsSteps: Int = 50_000

    private struct ComponentData {
        let nodeIds: [Int]
        let edgeCount: Int
        let allDegTwo: Bool
    }

    public static func computePlayerLongestRoad(
        playerId: String,
        vertices: [String: VertexState],
        edges: [String: EdgeState],
        topology: BoardTopology = .standard19,
        extraEdgeId: String? = nil
    ) -> LongestRoadResult {
        solveInternal(
            playerId: playerId,
            vertices: vertices,
            edges: edges,
            topology: topology,
            recordPath: true,
            extraEdgeId: extraEdgeId
        )
    }

    public static func computeLongestRoadLength(
        playerId: String,
        vertices: [String: VertexState],
        edges: [String: EdgeState],
        topology: BoardTopology = .standard19,
        extraEdgeId: String? = nil
    ) -> Int {
        solveInternal(
            playerId: playerId,
            vertices: vertices,
            edges: edges,
            topology: topology,
            recordPath: false,
            extraEdgeId: extraEdgeId
        ).length
    }

    private static func solveInternal(
        playerId: String,
        vertices: [String: VertexState],
        edges: [String: EdgeState],
        topology: BoardTopology,
        recordPath: Bool,
        extraEdgeId: String?
    ) -> LongestRoadResult {
        var ownedEdgeIds: [String] = []
        ownedEdgeIds.reserveCapacity(16)
        var edgeEndpointA: [Int] = []
        edgeEndpointA.reserveCapacity(16)
        var edgeEndpointB: [Int] = []
        edgeEndpointB.reserveCapacity(16)

        var unblockedVertexToNode: [String: Int] = [:]
        unblockedVertexToNode.reserveCapacity(24)
        var nextNodeId = 0

        func getNodeForEndpoint(_ vertexId: String) -> Int {
            if let building = vertices[vertexId]?.building, building.ownerId != playerId {
                // Split opponent-blocked vertex into isolated degree-1 leaf so trails can start/end but never cross it
                let leaf = nextNodeId
                nextNodeId += 1
                return leaf
            }
            if let existing = unblockedVertexToNode[vertexId] {
                return existing
            }
            let idx = nextNodeId
            nextNodeId += 1
            unblockedVertexToNode[vertexId] = idx
            return idx
        }

        for edgeNode in topology.edges {
            let eid = edgeNode.id
            let isExtra = (extraEdgeId != nil && eid == extraEdgeId)
            if !isExtra {
                guard let road = edges[eid]?.road, road.ownerId == playerId else { continue }
            } else {
                if let road = edges[eid]?.road, road.ownerId != playerId { continue }
            }
            ownedEdgeIds.append(eid)
            edgeEndpointA.append(getNodeForEndpoint(edgeNode.vertexIds[0]))
            edgeEndpointB.append(getNodeForEndpoint(edgeNode.vertexIds[1]))
        }

        let totalEdges = ownedEdgeIds.count
        if totalEdges == 0 {
            return LongestRoadResult(length: 0, bestEdgePath: [])
        }
        if totalEdges == 1 {
            return LongestRoadResult(length: 1, bestEdgePath: recordPath ? [ownedEdgeIds[0]] : [])
        }

        let nodeCount = nextNodeId
        var adjEdges = Array(repeating: [Int](), count: nodeCount)
        var adjNext = Array(repeating: [Int](), count: nodeCount)
        for e in 0..<totalEdges {
            let u = edgeEndpointA[e]
            let v = edgeEndpointB[e]
            adjEdges[u].append(e)
            adjNext[u].append(v)
            adjEdges[v].append(e)
            adjNext[v].append(u)
        }

        // Decompose into connected components sorted largest-first for upper-bound pruning
        var visitedNode = Array(repeating: false, count: nodeCount)
        var components: [ComponentData] = []
        var bfsQueue: [Int] = []
        bfsQueue.reserveCapacity(nodeCount)

        for start in 0..<nodeCount {
            if visitedNode[start] || adjEdges[start].isEmpty { continue }
            visitedNode[start] = true
            bfsQueue.removeAll(keepingCapacity: true)
            bfsQueue.append(start)

            var compNodes: [Int] = []
            var degreeSum = 0
            var allDegTwo = true
            var head = 0
            while head < bfsQueue.count {
                let u = bfsQueue[head]
                head += 1
                compNodes.append(u)
                let deg = adjEdges[u].count
                degreeSum += deg
                if deg != 2 { allDegTwo = false }
                for nxt in adjNext[u] where !visitedNode[nxt] {
                    visitedNode[nxt] = true
                    bfsQueue.append(nxt)
                }
            }
            components.append(
                ComponentData(nodeIds: compNodes, edgeCount: degreeSum >> 1, allDegTwo: allDegTwo)
            )
        }

        components.sort { $0.edgeCount > $1.edgeCount }

        var bestLength = 0
        var bestLocalEdgePath: [Int] = []
        var stepsRemaining = maxDfsSteps
        let useBitmask = totalEdges <= 62
        var visitedEdgeArr = useBitmask ? [] : Array(repeating: false, count: totalEdges)
        var currentPath = Array(repeating: 0, count: totalEdges)

        for comp in components {
            if comp.edgeCount <= bestLength {
                break
            }

            // O(m) fast path for pure simple cycles (every vertex has degree 2)
            if comp.allDegTwo {
                bestLength = comp.edgeCount
                if recordPath {
                    var cyclePath: [Int] = []
                    cyclePath.reserveCapacity(comp.edgeCount)
                    var curr = comp.nodeIds[0]
                    var prevEdge = -1
                    for _ in 0..<comp.edgeCount {
                        let eList = adjEdges[curr]
                        let nList = adjNext[curr]
                        let pick = eList[0] == prevEdge ? 1 : 0
                        let e = eList[pick]
                        cyclePath.append(e)
                        prevEdge = e
                        curr = nList[pick]
                    }
                    bestLocalEdgePath = cyclePath
                }
                continue
            }

            // Theorem: Every non-2-regular component has a max-length edge-trail starting at a degree != 2 vertex
            var startCandidates: [Int] = []
            startCandidates.reserveCapacity(comp.nodeIds.count)
            for v in comp.nodeIds where adjEdges[v].count == 1 {
                startCandidates.append(v)
            }
            for v in comp.nodeIds where adjEdges[v].count >= 3 {
                startCandidates.append(v)
            }

            let compMaxEdges = comp.edgeCount
            var compBestReached = false

            if useBitmask {
                func dfsBitmask(_ currNode: Int, _ visitedMask: UInt64, _ depth: Int) {
                    if depth > bestLength {
                        bestLength = depth
                        if recordPath {
                            bestLocalEdgePath = Array(currentPath[0..<depth])
                        }
                        if bestLength >= compMaxEdges {
                            compBestReached = true
                            return
                        }
                    }
                    if stepsRemaining <= 0 || compBestReached { return }
                    stepsRemaining -= 1

                    let eList = adjEdges[currNode]
                    let nList = adjNext[currNode]
                    for i in 0..<eList.count {
                        let edgeIdx = eList[i]
                        let bit: UInt64 = 1 &<< UInt64(edgeIdx)
                        if (visitedMask & bit) != 0 { continue }
                        if recordPath { currentPath[depth] = edgeIdx }
                        dfsBitmask(nList[i], visitedMask | bit, depth + 1)
                        if compBestReached || stepsRemaining <= 0 { return }
                    }
                }

                for startV in startCandidates {
                    if compBestReached || stepsRemaining <= 0 { break }
                    dfsBitmask(startV, 0, 0)
                }
            } else {
                func dfsArray(_ currNode: Int, _ depth: Int) {
                    if depth > bestLength {
                        bestLength = depth
                        if recordPath {
                            bestLocalEdgePath = Array(currentPath[0..<depth])
                        }
                        if bestLength >= compMaxEdges {
                            compBestReached = true
                            return
                        }
                    }
                    if stepsRemaining <= 0 || compBestReached { return }
                    stepsRemaining -= 1

                    let eList = adjEdges[currNode]
                    let nList = adjNext[currNode]
                    for i in 0..<eList.count {
                        let edgeIdx = eList[i]
                        if visitedEdgeArr[edgeIdx] { continue }
                        visitedEdgeArr[edgeIdx] = true
                        if recordPath { currentPath[depth] = edgeIdx }
                        dfsArray(nList[i], depth + 1)
                        visitedEdgeArr[edgeIdx] = false
                        if compBestReached || stepsRemaining <= 0 { return }
                    }
                }

                for startV in startCandidates {
                    if compBestReached || stepsRemaining <= 0 { break }
                    dfsArray(startV, 0)
                }
            }

            if stepsRemaining <= 0 { break }
        }

        return LongestRoadResult(
            length: bestLength,
            bestEdgePath: recordPath ? bestLocalEdgePath.map { ownedEdgeIds[$0] } : []
        )
    }

    /// Official Catan 5th Edition Almanac (p. 9) Longest Road tie & interruption rules:
    /// - Minimum 5 segments. If all < 5, returns `nil`.
    /// - Current holder keeps badge on tie (even after interruption down to tie).
    /// - If broken below a tie among 2+ non-holders, returns `nil` until a sole leader emerges.
    public static func evaluateLongestRoadHolder(
        lengthsByPlayerId: [String: Int],
        currentHolderId: String?,
        orderedPlayerIds: [String]? = nil
    ) -> String? {
        let playerIds = orderedPlayerIds ?? Array(lengthsByPlayerId.keys)
        var maxLength = 0
        for pid in playerIds {
            let len = lengthsByPlayerId[pid] ?? 0
            if len > maxLength { maxLength = len }
        }
        if maxLength < CatanRules.minLongestRoad { return nil }

        let leaders = playerIds.filter { (lengthsByPlayerId[$0] ?? 0) == maxLength }
        if let holder = currentHolderId, leaders.contains(holder) {
            return holder
        }
        return leaders.count == 1 ? leaders[0] : nil
    }

    /// Official Catan 5th Edition Largest Army rule: min 3 Knights, transfers only on strict exceed.
    public static func evaluateLargestArmyHolder(
        knightsByPlayerId: [String: Int],
        currentHolderId: String?,
        orderedPlayerIds: [String]? = nil
    ) -> String? {
        let playerIds = orderedPlayerIds ?? Array(knightsByPlayerId.keys)
        var maxKnights = 0
        for pid in playerIds {
            let count = knightsByPlayerId[pid] ?? 0
            if count > maxKnights { maxKnights = count }
        }
        if maxKnights < CatanRules.minLargestArmy { return nil }

        let leaders = playerIds.filter { (knightsByPlayerId[$0] ?? 0) == maxKnights }
        if let holder = currentHolderId, leaders.contains(holder) {
            return holder
        }
        return leaders.count == 1 ? leaders[0] : nil
    }
}

// MARK: - Main Authoritative Pure Swift Catan Engine

public enum CatanEngine {
    public static let maxGameLogEntries: Int = CatanRules.maxLogEntries

    // MARK: Topology & Helper Accessors

    public static func topology(for state: GameState) -> BoardTopology {
        BoardTopology.forPreset(state.mapPreset)
    }

    public static func currentTurnActorId(in state: GameState) -> String {
        if state.phase == .playing,
           state.subPhase == .specialBuild,
           let sbId = state.specialBuildPlayerId {
            return sbId
        }
        return state.activePlayerId
    }

    public static func lastLogSeq(in state: GameState) -> Int {
        state.log.last?.seq ?? 0
    }

    public static func isRedNumber(_ token: Int?) -> Bool {
        token == 6 || token == 8
    }

    public static func hasAdjacentRedNumbers(
        hexes: [String: HexTile],
        topology: BoardTopology
    ) -> Bool {
        for hexNode in topology.hexes {
            guard let tile = hexes[hexNode.id], isRedNumber(tile.numberToken) else { continue }
            for neighborId in hexNode.adjacentHexIds {
                if let neighbor = hexes[neighborId], isRedNumber(neighbor.numberToken) {
                    return true
                }
            }
        }
        return false
    }

    private static func hasAdjacentRedInTokenMap(
        _ tokensByHexId: [String: Int],
        topology: BoardTopology
    ) -> Bool {
        for hexNode in topology.hexes {
            guard isRedNumber(tokensByHexId[hexNode.id]) else { continue }
            for neighborId in hexNode.adjacentHexIds {
                if isRedNumber(tokensByHexId[neighborId]) {
                    return true
                }
            }
        }
        return false
    }

    // MARK: Board & Development Deck Generation

    private static func standard19CornerSpirals() -> [[String]] {
        var spirals: [[String]] = []
        spirals.reserveCapacity(12)
        for corner in 0..<6 {
            var cw: [String] = []
            cw.reserveCapacity(19)
            for j in 0..<12 { cw.append("hex_\((2 * corner + j) % 12)") }
            for j in 0..<6 { cw.append("hex_\(12 + ((corner + j) % 6))") }
            cw.append("hex_18")
            spirals.append(cw)

            var ccw: [String] = []
            ccw.reserveCapacity(19)
            for j in 0..<12 { ccw.append("hex_\((2 * corner - j + 12) % 12)") }
            for j in 0..<6 { ccw.append("hex_\(12 + ((corner - j + 6) % 6))") }
            ccw.append("hex_18")
            spirals.append(ccw)
        }
        return spirals
    }

    private static func assignBalancedTokens(
        nonDesertHexIds: [String],
        numberTokens: [Int],
        topology: BoardTopology,
        rng: inout SeededRNG
    ) -> (tokens: [String: Int], letters: [String: String]) {
        let redTokens = rng.shuffled(numberTokens.filter { isRedNumber($0) })
        let otherTokens = rng.shuffled(numberTokens.filter { !isRedNumber($0) })
        let nonDesertSet = Set(nonDesertHexIds)
        let candidateHexes = rng.shuffled(nonDesertHexIds)

        var chosenRedHexIds: [String] = []
        chosenRedHexIds.reserveCapacity(redTokens.count)
        var blockedForRed: Set<String> = []

        func placeRedRecursive(_ redIdx: Int, _ startCursor: Int) -> Bool {
            if redIdx >= redTokens.count { return true }
            let remainingNeeded = redTokens.count - redIdx
            if startCursor > candidateHexes.count - remainingNeeded { return false }

            for i in startCursor...(candidateHexes.count - remainingNeeded) {
                let hexId = candidateHexes[i]
                if blockedForRed.contains(hexId) { continue }

                guard let adj = topology.hexById[hexId]?.adjacentHexIds else { continue }
                var conflict = false
                for nId in adj where chosenRedHexIds.contains(nId) {
                    conflict = true
                    break
                }
                if conflict { continue }

                var newlyBlocked: [String] = [hexId]
                blockedForRed.insert(hexId)
                for nId in adj where nonDesertSet.contains(nId) && !blockedForRed.contains(nId) {
                    blockedForRed.insert(nId)
                    newlyBlocked.append(nId)
                }
                chosenRedHexIds.append(hexId)

                if placeRedRecursive(redIdx + 1, i + 1) {
                    return true
                }

                chosenRedHexIds.removeLast()
                for bId in newlyBlocked {
                    blockedForRed.remove(bId)
                }
            }
            return false
        }

        let placed = placeRedRecursive(0, 0)
        precondition(placed, "Failed to place non-adjacent 6/8 tokens on \(topology.mapPreset.rawValue)")

        let redHexSet = Set(chosenRedHexIds)
        let remainingHexIds = nonDesertHexIds.filter { !redHexSet.contains($0) }

        var bestMap: [String: Int] = [:]
        var bestPenalty = Int.max

        for attempt in 0..<12 {
            let trialOthers = attempt == 0 ? otherTokens : rng.shuffled(otherTokens)
            var trialMap: [String: Int] = [:]
            trialMap.reserveCapacity(nonDesertHexIds.count)
            for i in 0..<chosenRedHexIds.count {
                trialMap[chosenRedHexIds[i]] = redTokens[i]
            }
            for i in 0..<remainingHexIds.count {
                trialMap[remainingHexIds[i]] = trialOthers[i]
            }

            var penalty = 0
            for h in topology.hexes {
                guard let tA = trialMap[h.id] else { continue }
                for nId in h.adjacentHexIds where nId > h.id && trialMap[nId] == tA {
                    penalty += 8
                }
            }
            for v in topology.vertices {
                var pipSum = 0
                for hId in v.adjacentHexIds {
                    pipSum += CatanRules.pips(for: trialMap[hId])
                }
                if pipSum >= 14 { penalty += (pipSum - 13) * 20 }
                else if pipSum == 13 { penalty += 6 }
                else if v.adjacentHexIds.count == 3 && pipSum <= 4 { penalty += 4 }
            }

            if penalty < bestPenalty {
                bestPenalty = penalty
                bestMap = trialMap
                if penalty == 0 { break }
            }
        }

        var letters: [String: String] = [:]
        var cursor = 0
        for h in topology.hexes {
            guard bestMap[h.id] != nil else { continue }
            let base = CatanRules.tokenLetters[cursor % CatanRules.tokenLetters.count]
            let cycle = cursor / CatanRules.tokenLetters.count
            letters[h.id] = cycle == 0 ? base : "\(base)\(cycle + 1)"
            cursor += 1
        }
        return (bestMap, letters)
    }

    private static func assignClassicTokens(
        nonDesertHexIds: [String],
        numberTokens: [Int],
        topology: BoardTopology,
        rng: inout SeededRNG
    ) -> (tokens: [String: Int], letters: [String: String]) {
        if topology.mapPreset == .standard19 && numberTokens.count == CatanRules.spiralNumberTokens.count {
            let nonDesertSet = Set(nonDesertHexIds)
            let spirals = rng.shuffled(standard19CornerSpirals())
            for spiralOrder in spirals {
                var trialMap: [String: Int] = [:]
                var letterMap: [String: String] = [:]
                var cursor = 0
                for hexId in spiralOrder where nonDesertSet.contains(hexId) {
                    trialMap[hexId] = CatanRules.spiralNumberTokens[cursor]
                    letterMap[hexId] = CatanRules.tokenLetters[cursor]
                    cursor += 1
                }
                if !hasAdjacentRedInTokenMap(trialMap, topology: topology) {
                    return (trialMap, letterMap)
                }
            }
        }
        return assignBalancedTokens(
            nonDesertHexIds: nonDesertHexIds,
            numberTokens: numberTokens,
            topology: topology,
            rng: &rng
        )
    }

    public static func buildDevelopmentDeck(
        mapPreset: MapPresetId = .standard19,
        rng: inout SeededRNG
    ) -> [DevCardInstance] {
        let counts = mapPreset.config.devDeckCounts
        let orderedTypes: [DevCardType] = [.knight, .victoryPoint, .roadBuilding, .yearOfPlenty, .monopoly]
        var raw: [(DevCardType, Int?)] = []
        var vpCounter = 0

        for type in orderedTypes {
            let count = counts[type] ?? 0
            for _ in 0..<count {
                if type == .victoryPoint {
                    raw.append((type, vpCounter))
                    vpCounter += 1
                } else {
                    raw.append((type, nil))
                }
            }
        }

        let shuffled = rng.shuffled(raw)
        return shuffled.enumerated().map { idx, entry in
            let vpId: VpCardId? = entry.1.map { VpCardId.allCases[$0 % VpCardId.allCases.count] }
            return DevCardInstance(
                id: "dev_\(idx + 1)",
                type: entry.0,
                vpCardId: vpId,
                boughtOnTurn: -1,
                played: false
            )
        }
    }

    public static func generateBoard(
        mapPreset: MapPresetId = .standard19,
        setupMode: BoardSetupMode = .balanced,
        seed: UInt64 = 42,
        topology customTopology: BoardTopology? = nil
    ) -> GeneratedBoard {
        var rng = SeededRNG(seed: seed)
        return generateBoard(
            mapPreset: mapPreset,
            setupMode: setupMode,
            rng: &rng,
            topology: customTopology
        )
    }

    public static func generateBoard(
        mapPreset: MapPresetId = .standard19,
        setupMode: BoardSetupMode = .balanced,
        rng: inout SeededRNG,
        topology customTopology: BoardTopology? = nil
    ) -> GeneratedBoard {
        let topology = customTopology ?? BoardTopology.forPreset(mapPreset)
        let config = mapPreset.config

        var terrainPool: [TerrainType] = []
        terrainPool.reserveCapacity(topology.hexes.count)
        for terrain in TerrainType.allCases {
            let count = config.terrainCounts[terrain] ?? 0
            for _ in 0..<count {
                terrainPool.append(terrain)
            }
        }
        precondition(terrainPool.count == topology.hexes.count, "Terrain pool mismatch")
        let shuffledTerrains = rng.shuffled(terrainPool)

        // Build non-repeating SceneId queues per terrain (ZERO duplicate SceneIds across board!)
        var sceneQueues: [TerrainType: [SceneId]] = [:]
        for terrain in TerrainType.allCases {
            let needed = config.terrainCounts[terrain] ?? 0
            let corePool = SceneId.coreByTerrain[terrain] ?? []
            let fullPool = SceneId.byTerrain[terrain] ?? []
            precondition(needed <= fullPool.count, "Insufficient unique scenes for \(terrain)")

            if terrain == .desert {
                // Always include landsOfAlwaysWinter first before shuffling
                sceneQueues[terrain] = rng.shuffled(Array(fullPool.prefix(needed)))
            } else if needed <= corePool.count {
                sceneQueues[terrain] = Array(rng.shuffled(corePool).prefix(needed))
            } else {
                sceneQueues[terrain] = Array(rng.shuffled(fullPool).prefix(needed))
            }
        }

        struct RawHexMeta {
            let id: String
            let q: Int
            let r: Int
            let terrain: TerrainType
            let resource: ResourceType?
            let sceneId: SceneId
        }

        var rawMeta: [RawHexMeta] = []
        rawMeta.reserveCapacity(topology.hexes.count)
        var nonDesertHexIds: [String] = []
        nonDesertHexIds.reserveCapacity(topology.hexes.count)

        for (idx, hexNode) in topology.hexes.enumerated() {
            let terrain = shuffledTerrains[idx]
            let sceneId = sceneQueues[terrain]!.removeLast()
            if terrain != .desert {
                nonDesertHexIds.append(hexNode.id)
            }
            rawMeta.append(
                RawHexMeta(
                    id: hexNode.id,
                    q: hexNode.q,
                    r: hexNode.r,
                    terrain: terrain,
                    resource: terrain.resource,
                    sceneId: sceneId
                )
            )
        }

        let assigned = setupMode == .classic
            ? assignClassicTokens(nonDesertHexIds: nonDesertHexIds, numberTokens: config.numberTokens, topology: topology, rng: &rng)
            : assignBalancedTokens(nonDesertHexIds: nonDesertHexIds, numberTokens: config.numberTokens, topology: topology, rng: &rng)

        let nightKingStart =
            rawMeta.first(where: { $0.sceneId == .landsOfAlwaysWinter }) ??
            rawMeta.first(where: { $0.terrain == .desert }) ??
            rawMeta[0]
        let robberHexId = nightKingStart.id

        var hexes: [String: HexTile] = [:]
        hexes.reserveCapacity(rawMeta.count)
        var hexOrder: [String] = []
        hexOrder.reserveCapacity(rawMeta.count)

        for meta in rawMeta {
            let token = assigned.tokens[meta.id]
            let letter = assigned.letters[meta.id]
            hexOrder.append(meta.id)
            hexes[meta.id] = HexTile(
                id: meta.id,
                q: meta.q,
                r: meta.r,
                terrain: meta.terrain,
                resource: meta.resource,
                sceneId: meta.sceneId,
                numberToken: token,
                tokenLetter: letter,
                pips: CatanRules.pips(for: token),
                hasRobber: meta.id == robberHexId
            )
        }

        precondition(!hasAdjacentRedNumbers(hexes: hexes, topology: topology), "Red Number Rule violated")

        let harborTypes = setupMode == .classic ? config.harborTypes : rng.shuffled(config.harborTypes)
        var genericOrdinal = 0
        let harbors: [HarborSite] = topology.harborSlots.enumerated().map { idx, slot in
            let type = harborTypes[idx % harborTypes.count]
            let ordinal = type == .generic ? genericOrdinal : 0
            if type == .generic { genericOrdinal += 1 }
            let portId = GotLore.portId(for: type, genericOrdinal: ordinal)
            return HarborSite(
                id: slot.id,
                portId: portId,
                type: type,
                ratio: type.ratio,
                coastalEdgeId: slot.coastalEdgeId,
                vertexIds: slot.vertexIds,
                oceanPos: slot.oceanPos,
                angleY: slot.angleY
            )
        }

        var vertices: [String: VertexState] = [:]
        vertices.reserveCapacity(topology.vertices.count)
        for vNode in topology.vertices {
            vertices[vNode.id] = VertexState(id: vNode.id, building: nil, harborId: vNode.harborId)
        }

        var edges: [String: EdgeState] = [:]
        edges.reserveCapacity(topology.edges.count)
        for eNode in topology.edges {
            edges[eNode.id] = EdgeState(id: eNode.id, road: nil)
        }

        let bank = ResourceCountMap.bank(cap: config.bankResourceCap)
        let devDeck = buildDevelopmentDeck(mapPreset: mapPreset, rng: &rng)

        return GeneratedBoard(
            mapPreset: mapPreset,
            topology: topology,
            hexes: hexes,
            hexOrder: hexOrder,
            vertices: vertices,
            edges: edges,
            harbors: harbors,
            robberHexId: robberHexId,
            bank: bank,
            devDeck: devDeck
        )
    }

    // MARK: Distance Rule, Placement Diagnostics & Valid Moves

    /// Official Catan Distance Rule: intersection must be empty AND every adjacent intersection (1 edge away) empty.
    public static func isVertexRespectingDistanceRule(
        _ vertexId: String,
        vertices: [String: VertexState],
        topology: BoardTopology
    ) -> Bool {
        guard let vNode = topology.vertexById[vertexId] else { return false }
        if vertices[vertexId]?.building != nil { return false }
        for adjVid in vNode.adjacentVertexIds {
            if vertices[adjVid]?.building != nil { return false }
        }
        return true
    }

    /// Diagnoses why a Settlement placement on `vertexId` is blocked (`.occupied`, `.distanceRule`, `.noRoad`),
    /// or returns `nil` if geometrically legal for `playerId` in the current phase!
    public static func diagnoseSettlementVertex(
        _ state: GameState,
        playerId: String,
        vertexId: String,
        topology customTopology: BoardTopology? = nil
    ) -> BlockedPlacementReason? {
        let topology = customTopology ?? self.topology(for: state)
        guard let vNode = topology.vertexById[vertexId] else { return .occupied }

        if state.vertices[vertexId]?.building != nil {
            return .occupied
        }
        for adjVid in vNode.adjacentVertexIds {
            if state.vertices[adjVid]?.building != nil {
                return .distanceRule
            }
        }
        if state.phase == .setupRound1 || state.phase == .setupRound2 {
            return nil
        }
        let connected = vNode.incidentEdgeIds.contains { state.edges[$0]?.road?.ownerId == playerId }
        return connected ? nil : .noRoad
    }

    /// Returns a dictionary of all geometrically blocked vertices and their exact `BlockedPlacementReason`.
    public static func blockedSettlementVertices(
        _ state: GameState,
        playerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> [String: BlockedPlacementReason] {
        let topology = customTopology ?? self.topology(for: state)
        var result: [String: BlockedPlacementReason] = [:]
        for vNode in topology.vertices {
            if let reason = diagnoseSettlementVertex(state, playerId: playerId, vertexId: vNode.id, topology: topology) {
                result[vNode.id] = reason
            }
        }
        return result
    }

    /// Diagnoses why a Road placement on `edgeId` is blocked (`.occupied` or `.noRoad`), or `nil` if legal.
    public static func diagnoseRoadEdge(
        _ state: GameState,
        playerId: String,
        edgeId: String,
        topology customTopology: BoardTopology? = nil
    ) -> BlockedPlacementReason? {
        let topology = customTopology ?? self.topology(for: state)
        guard let edgeNode = topology.edgeById[edgeId] else { return .occupied }
        if state.edges[edgeId]?.road != nil {
            return .occupied
        }
        if state.phase == .setupRound1 || state.phase == .setupRound2 {
            guard let anchorVid = state.lastPlacedSettlementVertexId,
                  edgeNode.vertexIds.contains(anchorVid) else {
                return .noRoad
            }
            return nil
        }
        return canConnectRoadOnNetwork(state, playerId: playerId, edgeNode: edgeNode, topology: topology)
            ? nil
            : .noRoad
    }

    private static func canConnectRoadOnNetwork(
        _ state: GameState,
        playerId: String,
        edgeNode: EdgeTopologyNode,
        topology: BoardTopology
    ) -> Bool {
        for vid in edgeNode.vertexIds {
            if let building = state.vertices[vid]?.building {
                if building.ownerId == playerId { return true }
                // Opponent stronghold blocks road pass-through
                continue
            }
            if let vNode = topology.vertexById[vid] {
                for incEdgeId in vNode.incidentEdgeIds where incEdgeId != edgeNode.id {
                    if state.edges[incEdgeId]?.road?.ownerId == playerId {
                        return true
                    }
                }
            }
        }
        return false
    }

    public static func validSetupSettlementVertices(
        _ state: GameState,
        topology customTopology: BoardTopology? = nil
    ) -> [String] {
        let topology = customTopology ?? self.topology(for: state)
        return topology.vertices.compactMap { vNode in
            isVertexRespectingDistanceRule(vNode.id, vertices: state.vertices, topology: topology)
                ? vNode.id
                : nil
        }
    }

    public static func validSetupRoadEdges(
        _ state: GameState,
        topology customTopology: BoardTopology? = nil
    ) -> [String] {
        let topology = customTopology ?? self.topology(for: state)
        guard let anchorVid = state.lastPlacedSettlementVertexId,
              let vNode = topology.vertexById[anchorVid] else {
            return []
        }
        return vNode.incidentEdgeIds.filter { state.edges[$0]?.road == nil }
    }

    public static func validNetworkRoadEdges(
        _ state: GameState,
        playerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> [String] {
        let topology = customTopology ?? self.topology(for: state)
        var valid: [String] = []
        for edgeNode in topology.edges {
            if state.edges[edgeNode.id]?.road != nil { continue }
            if canConnectRoadOnNetwork(state, playerId: playerId, edgeNode: edgeNode, topology: topology) {
                valid.append(edgeNode.id)
            }
        }
        return valid
    }

    public static func validNetworkSettlementVertices(
        _ state: GameState,
        playerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> [String] {
        let topology = customTopology ?? self.topology(for: state)
        var valid: [String] = []
        for vNode in topology.vertices {
            guard isVertexRespectingDistanceRule(vNode.id, vertices: state.vertices, topology: topology) else {
                continue
            }
            if vNode.incidentEdgeIds.contains(where: { state.edges[$0]?.road?.ownerId == playerId }) {
                valid.append(vNode.id)
            }
        }
        return valid
    }

    public static func validCityVertices(_ state: GameState, playerId: String) -> [String] {
        var valid: [String] = []
        let topo = topology(for: state)
        for vNode in topo.vertices {
            if let b = state.vertices[vNode.id]?.building, b.ownerId == playerId, b.type == .settlement {
                valid.append(vNode.id)
            }
        }
        return valid
    }

    public static func validRobberHexIds(_ state: GameState) -> [String] {
        state.hexOrder.filter { $0 != state.robberHexId }
    }

    public static func playerMaritimeRates(
        _ state: GameState,
        playerId: String?
    ) -> [ResourceType: Int] {
        var rates: [ResourceType: Int] = [
            .lumber: 4, .wool: 4, .grain: 4, .brick: 4, .ore: 4,
        ]
        guard let playerId else { return rates }
        for harbor in state.harbors {
            let owns = harbor.vertexIds.contains { state.vertices[$0]?.building?.ownerId == playerId }
            guard owns else { continue }
            if harbor.type == .generic {
                for r in ResourceType.allCases where (rates[r] ?? 4) > 3 {
                    rates[r] = 3
                }
            } else if let specific = harbor.type.specificResource {
                rates[specific] = 2
            }
        }
        return rates
    }

    public static func playableDevCards(
        _ state: GameState,
        playerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> [DevCardType] {
        guard state.phase == .playing,
              state.activePlayerId == playerId,
              state.subPhase == .preRoll || state.subPhase == .mainActions,
              let player = state.players.first(where: { $0.id == playerId }),
              !player.hasPlayedDevCardThisTurn else {
            return []
        }

        let topology = customTopology ?? self.topology(for: state)
        let totalBank = state.bank.total
        var seen: Set<DevCardType> = []
        var result: [DevCardType] = []

        for card in player.devCards {
            if card.played == true || !card.type.isPlayableActionCard { continue }
            if card.boughtOnTurn >= state.turnNumber { continue }
            if seen.contains(card.type) { continue }

            if card.type == .roadBuilding {
                if player.remainingPieces.roads <= 0 { continue }
                if validNetworkRoadEdges(state, playerId: playerId, topology: topology).isEmpty { continue }
            } else if card.type == .yearOfPlenty {
                if totalBank <= 0 { continue }
            }

            seen.insert(card.type)
            result.append(card.type)
        }
        return result
    }

    public static func canPlayerDoAnySpecialBuild(
        _ state: GameState,
        playerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> Bool {
        guard let player = state.players.first(where: { $0.id == playerId }) else { return false }
        let topology = customTopology ?? self.topology(for: state)

        if !state.devDeck.isEmpty,
           player.resources.canAfford(CatanRules.buildingCosts[.devCard]!) {
            return true
        }
        if player.remainingPieces.cities > 0,
           player.resources.canAfford(CatanRules.buildingCosts[.city]!),
           !validCityVertices(state, playerId: playerId).isEmpty {
            return true
        }
        if player.remainingPieces.settlements > 0,
           player.resources.canAfford(CatanRules.buildingCosts[.settlement]!),
           !validNetworkSettlementVertices(state, playerId: playerId, topology: topology).isEmpty {
            return true
        }
        if player.remainingPieces.roads > 0,
           player.resources.canAfford(CatanRules.buildingCosts[.road]!),
           !validNetworkRoadEdges(state, playerId: playerId, topology: topology).isEmpty {
            return true
        }
        return false
    }

    public static func computeValidPlacements(
        _ state: GameState,
        forPlayerId: String? = nil,
        isSpectator: Bool = false,
        topology customTopology: BoardTopology? = nil
    ) -> ValidPlacements {
        let topology = customTopology ?? self.topology(for: state)
        let targetPlayerId: String? = isSpectator ? nil : (forPlayerId ?? currentTurnActorId(in: state))

        var out = ValidPlacements(
            maritimeRates: playerMaritimeRates(state, playerId: targetPlayerId ?? state.activePlayerId)
        )
        guard let targetPlayerId, state.phase != .lobby, state.phase != .finished else {
            return out
        }

        if state.phase == .playing && state.subPhase == .discardOnSeven {
            out.mustDiscardCount = state.pendingDiscardByPlayerId[targetPlayerId] ?? 0
            return out
        }

        guard let player = state.players.first(where: { $0.id == targetPlayerId }) else {
            return out
        }

        if state.phase == .setupRound1 || state.phase == .setupRound2 {
            guard targetPlayerId == state.activePlayerId else { return out }
            if state.setupStep == .settlement {
                out.settlementVertexIds = validSetupSettlementVertices(state, topology: topology)
            } else if state.setupStep == .road {
                out.roadEdgeIds = validSetupRoadEdges(state, topology: topology)
            }
            return out
        }

        if state.subPhase == .specialBuild {
            guard targetPlayerId == state.specialBuildPlayerId else { return out }
            out.canEndSpecialBuild = true
            out.canBuyDevCard = !state.devDeck.isEmpty &&
                player.resources.canAfford(CatanRules.buildingCosts[.devCard]!)
            if player.remainingPieces.settlements > 0 &&
               player.resources.canAfford(CatanRules.buildingCosts[.settlement]!) {
                out.settlementVertexIds = validNetworkSettlementVertices(state, playerId: targetPlayerId, topology: topology)
            }
            if player.remainingPieces.cities > 0 &&
               player.resources.canAfford(CatanRules.buildingCosts[.city]!) {
                out.cityVertexIds = validCityVertices(state, playerId: targetPlayerId)
            }
            if player.remainingPieces.roads > 0 &&
               player.resources.canAfford(CatanRules.buildingCosts[.road]!) {
                out.roadEdgeIds = validNetworkRoadEdges(state, playerId: targetPlayerId, topology: topology)
            }
            return out
        }

        guard targetPlayerId == state.activePlayerId else { return out }

        switch state.subPhase {
        case .preRoll:
            out.canRollDice = true
            out.playableDevCards = playableDevCards(state, playerId: targetPlayerId, topology: topology)
        case .moveRobber:
            out.robberHexIds = validRobberHexIds(state)
        case .stealResource:
            out.stealVictimIds = state.stealCandidates
        case .roadBuilding1, .roadBuilding2:
            if player.remainingPieces.roads > 0 && state.freeRoadsRemaining > 0 {
                out.roadEdgeIds = validNetworkRoadEdges(state, playerId: targetPlayerId, topology: topology)
            }
        case .mainActions:
            out.canEndTurn = true
            out.canTrade = true
            out.playableDevCards = playableDevCards(state, playerId: targetPlayerId, topology: topology)
            out.canBuyDevCard = !state.devDeck.isEmpty &&
                player.resources.canAfford(CatanRules.buildingCosts[.devCard]!)
            if player.remainingPieces.settlements > 0 &&
               player.resources.canAfford(CatanRules.buildingCosts[.settlement]!) {
                out.settlementVertexIds = validNetworkSettlementVertices(state, playerId: targetPlayerId, topology: topology)
            }
            if player.remainingPieces.cities > 0 &&
               player.resources.canAfford(CatanRules.buildingCosts[.city]!) {
                out.cityVertexIds = validCityVertices(state, playerId: targetPlayerId)
            }
            if player.remainingPieces.roads > 0 &&
               player.resources.canAfford(CatanRules.buildingCosts[.road]!) {
                out.roadEdgeIds = validNetworkRoadEdges(state, playerId: targetPlayerId, topology: topology)
            }
        case .discardOnSeven, .specialBuild:
            break
        }
        return out
    }

    // MARK: Logging & Award Helpers

    private static func nowEpochMs() -> Int64 {
        Int64((Date().timeIntervalSince1970 * 1000.0).rounded())
    }

    private static func formatResourcesZh(_ map: ResourceCountMap) -> String {
        let parts = ResourceType.allCases.compactMap { r -> String? in
            let c = map[r]
            return c > 0 ? "\(GotLore.resource(r).shortNameZh)×\(c)" : nil
        }
        return parts.isEmpty ? "無" : parts.joined(separator: "、")
    }

    private static func formatResourcesEn(_ map: ResourceCountMap) -> String {
        let parts = ResourceType.allCases.compactMap { r -> String? in
            let c = map[r]
            return c > 0 ? "\(c) \(GotLore.resource(r).catanNameEn)" : nil
        }
        return parts.isEmpty ? "none" : parts.joined(separator: ", ")
    }

    private static func appendLog(
        _ state: inout GameState,
        category: GameLogCategory,
        player: PlayerState?,
        key: String,
        params: [String: LogParamValue],
        message: String,
        messageEn: String,
        now: Int64
    ) {
        let seq = lastLogSeq(in: state) + 1
        state.log.append(
            LogEntry(
                id: "log_\(seq)",
                seq: seq,
                timestamp: now,
                turnNumber: state.turnNumber,
                playerId: player?.id,
                playerName: player?.name,
                house: player?.house,
                category: category,
                key: key,
                params: params,
                message: message,
                messageEn: messageEn
            )
        )
        if state.log.count > maxGameLogEntries {
            state.log.removeFirst(state.log.count - maxGameLogEntries)
        }
    }

    private static func returnSubPhaseAfterDevEffect(in state: GameState) -> TurnSubPhase {
        for entry in state.log.reversed() {
            if entry.turnNumber != state.turnNumber { break }
            if entry.key == "playedKnight" || entry.key == "playedRoadBuilding",
               case let .string(raw)? = entry.params?["returnSubPhase"],
               let parsed = TurnSubPhase(rawValue: raw),
               parsed == .preRoll || parsed == .mainActions {
                return parsed
            }
        }
        return (state.rollHistory.count >= state.turnNumber && state.turnNumber > 0)
            ? .mainActions
            : .preRoll
    }

    private static func pickRandomResourceFromHand(
        _ resources: ResourceCountMap,
        rng: inout SeededRNG
    ) -> ResourceType? {
        let total = resources.total
        guard total > 0 else { return nil }
        var pick = rng.nextInt(upperBound: total)
        for r in ResourceType.allCases {
            let count = resources[r]
            if pick < count { return r }
            pick -= count
        }
        return ResourceType.allCases.first { resources[$0] > 0 }
    }

    private static func payCostToBank(
        playerResources: inout ResourceCountMap,
        bank: inout ResourceCountMap,
        cost: ResourceCountMap
    ) throws {
        guard playerResources.canAfford(cost) else {
            throw EngineRuleError(
                code: "insufficientResources",
                message: "Insufficient resources for this action."
            )
        }
        for r in ResourceType.allCases {
            let amt = cost[r]
            if amt > 0 {
                playerResources[r] -= amt
                bank[r] += amt
            }
        }
    }

    private static func validateNonNegativeBundle(_ map: ResourceCountMap) throws {
        for r in ResourceType.allCases where map[r] < 0 {
            throw EngineRuleError(
                code: "genericError",
                message: "Invalid negative resource quantity for \(r.rawValue)."
            )
        }
    }

    public static func recalculateAwardsAndVictoryPoints(
        _ state: inout GameState,
        now customNow: Int64? = nil,
        recomputeRoads: Bool = true,
        roadPlayerIds: [String]? = nil
    ) {
        let now = customNow ?? state.updatedAt
        let topo = topology(for: state)
        let orderedIds = state.players.map(\.id)
        let roadTargets = roadPlayerIds.map { Set($0) }

        var roadLengths: [String: Int] = [:]
        var knightCounts: [String: Int] = [:]
        roadLengths.reserveCapacity(state.players.count)
        knightCounts.reserveCapacity(state.players.count)

        for idx in state.players.indices {
            let pid = state.players[idx].id
            if recomputeRoads && (roadTargets == nil || roadTargets!.contains(pid)) {
                state.players[idx].longestRoadLength = LongestRoadSolver.computeLongestRoadLength(
                    playerId: pid,
                    vertices: state.vertices,
                    edges: state.edges,
                    topology: topo
                )
            }
            roadLengths[pid] = state.players[idx].longestRoadLength
            knightCounts[pid] = state.players[idx].playedKnights
        }

        let prevRoadHolder = state.longestRoadHolderId
        let nextRoadHolder = LongestRoadSolver.evaluateLongestRoadHolder(
            lengthsByPlayerId: roadLengths,
            currentHolderId: prevRoadHolder,
            orderedPlayerIds: orderedIds
        )
        state.longestRoadHolderId = nextRoadHolder

        if nextRoadHolder != prevRoadHolder {
            if let holderId = nextRoadHolder,
               let holder = state.players.first(where: { $0.id == holderId }) {
                let lore = GotLore.house(holder.house)
                appendLog(
                    &state,
                    category: .award,
                    player: holder,
                    key: "claimedLongestRoad",
                    params: [
                        "player": .string(holder.name),
                        "house": .string(holder.house.rawValue),
                        "length": .int(holder.longestRoadLength),
                    ],
                    message: "\(holder.name)（\(lore.nameZh)）以連續 \(holder.longestRoadLength) 段道路奪下「最長王道」（+2 VP）！",
                    messageEn: "\(holder.name) (\(lore.nameEn)) claimed Longest Road (\(holder.longestRoadLength) segments, +2 VP)!",
                    now: now
                )
            } else if prevRoadHolder != nil {
                appendLog(
                    &state,
                    category: .award,
                    player: nil,
                    key: "lostLongestRoad",
                    params: [:],
                    message: "王道遭截斷，目前無人持有「最長王道」稱號。",
                    messageEn: "Longest Road was interrupted; no House currently holds Longest Road.",
                    now: now
                )
            }
        }

        let prevArmyHolder = state.largestArmyHolderId
        let nextArmyHolder = LongestRoadSolver.evaluateLargestArmyHolder(
            knightsByPlayerId: knightCounts,
            currentHolderId: prevArmyHolder,
            orderedPlayerIds: orderedIds
        )
        state.largestArmyHolderId = nextArmyHolder

        if nextArmyHolder != prevArmyHolder,
           let holderId = nextArmyHolder,
           let holder = state.players.first(where: { $0.id == holderId }) {
            let lore = GotLore.house(holder.house)
            appendLog(
                &state,
                category: .award,
                player: holder,
                key: "claimedLargestArmy",
                params: [
                    "player": .string(holder.name),
                    "house": .string(holder.house.rawValue),
                    "knights": .int(holder.playedKnights),
                ],
                message: "\(holder.name)（\(lore.nameZh)）憑藉 \(holder.playedKnights) 名騎士奪下「最強軍團」（+2 VP）！",
                messageEn: "\(holder.name) (\(lore.nameEn)) claimed Largest Army (\(holder.playedKnights) Knights, +2 VP)!",
                now: now
            )
        }

        var settlementsByPlayer: [String: Int] = [:]
        var citiesByPlayer: [String: Int] = [:]
        for vState in state.vertices.values {
            guard let b = vState.building else { continue }
            if b.type == .city {
                citiesByPlayer[b.ownerId, default: 0] += 1
            } else {
                settlementsByPlayer[b.ownerId, default: 0] += 1
            }
        }

        for idx in state.players.indices {
            let pid = state.players[idx].id
            let hasRoad = state.longestRoadHolderId == pid
            let hasArmy = state.largestArmyHolderId == pid
            state.players[idx].hasLongestRoad = hasRoad
            state.players[idx].hasLargestArmy = hasArmy

            let buildingVP = (settlementsByPlayer[pid] ?? 0) + 2 * (citiesByPlayer[pid] ?? 0)
            let awardVP = (hasRoad ? 2 : 0) + (hasArmy ? 2 : 0)
            let hiddenVP = state.players[idx].devCards.reduce(0) { $0 + ($1.type == .victoryPoint ? 1 : 0) }

            state.players[idx].publicVP = buildingVP + awardVP
            state.players[idx].hiddenVP = hiddenVP
            state.players[idx].totalVP = buildingVP + awardVP + hiddenVP
        }
    }

    /// Official Catan 5e rule: A player wins immediately upon reaching >= 10 total VP
    /// ONLY during their own regular turn (never during someone else's Special Building Phase!).
    @discardableResult
    private static func checkActivePlayerVictory(_ state: inout GameState, now: Int64) -> Bool {
        guard state.phase == .playing, state.subPhase != .specialBuild else { return false }
        guard let active = state.players.first(where: { $0.id == state.activePlayerId }),
              active.totalVP >= CatanRules.winningVP else {
            return false
        }

        state.phase = .finished
        state.winnerId = active.id
        state.activeTrade = nil
        state.freeRoadsRemaining = 0
        state.stealCandidates = []
        state.pendingDiscardByPlayerId = [:]
        state.specialBuildPlayerId = nil
        state.specialBuildQueue = []

        let lore = GotLore.house(active.house)
        appendLog(
            &state,
            category: .victory,
            player: active,
            key: "victoryClaimed",
            params: [
                "player": .string(active.name),
                "house": .string(active.house.rawValue),
                "vp": .int(active.totalVP),
            ],
            message: "號角響徹七國！\(active.name)（\(lore.nameZh)）累積達 \(active.totalVP) 點勝利點，正式登基鐵王座！",
            messageEn: "\(active.name) (\(lore.nameEn)) reached \(active.totalVP) Victory Points and claimed the Iron Throne!",
            now: now
        )
        return true
    }

    private static func startNextMainTurn(_ state: inout GameState, now: Int64) {
        state.specialBuildPlayerId = nil
        state.specialBuildQueue = []
        state.activeTrade = nil
        state.producingHexIds = []
        state.stealCandidates = []
        state.freeRoadsRemaining = 0
        state.robberMovedFromKnight = false

        for idx in state.players.indices {
            state.players[idx].hasPlayedDevCardThisTurn = false
        }

        state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.count
        let nextActive = state.players[state.activePlayerIndex]
        state.activePlayerId = nextActive.id
        state.turnNumber += 1
        state.subPhase = .preRoll

        let lore = GotLore.house(nextActive.house)
        appendLog(
            &state,
            category: .system,
            player: nextActive,
            key: "turnStarted",
            params: [
                "turn": .int(state.turnNumber),
                "player": .string(nextActive.name),
                "house": .string(nextActive.house.rawValue),
            ],
            message: "第 \(state.turnNumber) 回合 — 輪到 \(nextActive.name)（\(lore.nameZh)）執政。",
            messageEn: "Turn \(state.turnNumber) — \(nextActive.name) (\(lore.nameEn)) takes command.",
            now: now
        )

        // Check immediately if newly active player already has >= 10 VP (e.g. from Special Build or Road transfer)
        checkActivePlayerVictory(&state, now: now)
    }

    private static func executeRandomSteal(
        _ state: inout GameState,
        thiefIndex: Int,
        victimIndex: Int,
        rng: inout SeededRNG,
        now: Int64
    ) {
        guard let stolen = pickRandomResourceFromHand(state.players[victimIndex].resources, rng: &rng) else {
            appendLog(
                &state,
                category: .robber,
                player: state.players[thiefIndex],
                key: "noStealTarget",
                params: [:],
                message: "夜王所在領地周圍無可掠奪手牌的敵方據點。",
                messageEn: "No rival with resource cards sits adjacent to the Night King.",
                now: now
            )
            return
        }

        state.players[victimIndex].resources[stolen] -= 1
        state.players[thiefIndex].resources[stolen] += 1

        let thief = state.players[thiefIndex]
        let victim = state.players[victimIndex]
        appendLog(
            &state,
            category: .robber,
            player: thief,
            key: "stoleResourcePublic",
            params: [
                "player": .string(thief.name),
                "target": .string(victim.name),
                "targetId": .string(victim.id),
            ],
            message: "\(thief.name) 從 \(victim.name) 手中隨機掠奪了 1 張資源牌。",
            messageEn: "\(thief.name) stole 1 random resource card from \(victim.name).",
            now: now
        )
    }

    // MARK: Create Initial Game State

    public static func createInitialGameState(
        id: String? = nil,
        roomCode: String = "LOCAL",
        players rawPlayers: [CreateGamePlayerInput],
        setupMode: BoardSetupMode = .balanced,
        mapPreset: MapPresetId? = nil,
        maxPlayers: Int? = nil,
        seed: UInt64? = nil,
        now customNow: Int64? = nil
    ) throws -> GameState {
        guard rawPlayers.count >= 2 && rawPlayers.count <= 8 else {
            throw EngineRuleError(
                code: "genericError",
                message: "Invalid player count (\(rawPlayers.count)); expected 2 to 8 players."
            )
        }

        let now = customNow ?? nowEpochMs()
        let resolvedSeed = seed ?? UInt64.random(in: 1...UInt64(Int32.max))
        var rng = SeededRNG(seed: resolvedSeed)

        let resolvedPreset = mapPreset ?? MapPresetId.defaultPreset(forPlayerCount: rawPlayers.count)
        let resolvedMaxPlayers = maxPlayers ?? min(8, max(3, rawPlayers.count))
        let board = generateBoard(mapPreset: resolvedPreset, setupMode: setupMode, rng: &rng)

        var usedHouses: Set<HouseId> = []
        let players: [PlayerState] = rawPlayers.enumerated().map { idx, input in
            var house = input.house
            if house == nil || usedHouses.contains(house!) {
                house = HouseId.allCases.first { !usedHouses.contains($0) }
                    ?? HouseId.allCases[idx % HouseId.allCases.count]
            }
            let assignedHouse = house!
            usedHouses.insert(assignedHouse)

            return PlayerState(
                id: input.id,
                name: input.name.isEmpty ? GotLore.house(assignedHouse).aiLordNameZh : input.name,
                house: assignedHouse,
                seatIndex: input.seatIndex ?? idx,
                isAi: input.isAi,
                connected: input.connected,
                resources: .zero,
                devCards: [],
                playedDevCards: [],
                playedKnights: 0,
                hasPlayedDevCardThisTurn: false,
                remainingPieces: .standard
            )
        }

        let forwardIds = players.map(\.id)
        let setupOrder = forwardIds + forwardIds.reversed()

        var state = GameState(
            id: id ?? "game_\(resolvedSeed)",
            roomCode: roomCode,
            mapPreset: resolvedPreset,
            maxPlayers: resolvedMaxPlayers,
            setupMode: setupMode,
            seed: resolvedSeed,
            phase: .setupRound1,
            subPhase: .mainActions,
            setupStep: .settlement,
            turnNumber: 0,
            activePlayerIndex: 0,
            activePlayerId: setupOrder[0],
            specialBuildPlayerId: nil,
            specialBuildQueue: [],
            setupOrder: setupOrder,
            setupCursor: 0,
            hexes: board.hexes,
            hexOrder: board.hexOrder,
            vertices: board.vertices,
            edges: board.edges,
            harbors: board.harbors,
            robberHexId: board.robberHexId,
            players: players,
            bank: board.bank,
            devDeck: board.devDeck,
            createdAt: now,
            updatedAt: now
        )

        appendLog(
            &state,
            category: .system,
            player: nil,
            key: "gameStarted",
            params: [
                "count": .int(players.count),
                "mapPreset": .string(resolvedPreset.rawValue),
            ],
            message: "七大王國群雄爭霸揭幕！共 \(players.count) 大名門競逐鐵王座 10 點霸業。",
            messageEn: "The War for the Iron Throne begins! \(players.count) Great Houses vie for 10 Victory Points.",
            now: now
        )

        return state
    }

    // MARK: Authoritative Pure Reducer (`applyAction`)

    public static func applyAction(
        _ prevState: GameState,
        actorPlayerId: String,
        action: ClientAction,
        fixedDice: (Int, Int)? = nil,
        seedOverride: UInt64? = nil,
        now customNow: Int64? = nil
    ) throws -> GameState {
        guard prevState.phase != .finished && prevState.phase != .lobby else {
            throw EngineRuleError(
                code: "genericError",
                message: "Cannot perform actions while game phase is '\(prevState.phase.rawValue)'."
            )
        }

        // Value-type Swift struct copy (copy-on-write, zero structuredClone overhead!)
        var state = prevState
        let now = customNow ?? nowEpochMs()
        let topo = topology(for: state)

        guard let actorIdx = state.players.firstIndex(where: { $0.id == actorPlayerId }) else {
            throw EngineRuleError(code: "notYourTurn", message: "Unknown player '\(actorPlayerId)'.")
        }

        // Monotonic deterministic RNG seed immune to 160-entry log cap
        let rngSeedStep = UInt64(lastLogSeq(in: state) + 1)
        let derivedSeed = seedOverride ?? (
            state.seed
            ^ (rngSeedStep &* 0x9E37_79B9_7F4A_7C15)
            ^ (UInt64(state.turnNumber + state.rollHistory.count + 1) &* 0xBF58_476D_1CE4_E5B9)
        )
        var rng = SeededRNG(seed: derivedSeed)

        state.updatedAt = now

        // ====================================================================
        // A. SETUP PHASE (Snake Draft Round 1 & Round 2)
        // ====================================================================
        if state.phase == .setupRound1 || state.phase == .setupRound2 {
            guard actorPlayerId == state.activePlayerId else {
                throw EngineRuleError(code: "notYourTurn", message: "It is not your setup turn.")
            }

            switch action {
            case .buildSettlement(let vertexId):
                guard state.setupStep == .settlement else {
                    throw EngineRuleError(
                        code: "invalidPlacement",
                        message: "You must place your starting road before another settlement."
                    )
                }
                if let blocked = diagnoseSettlementVertex(state, playerId: actorPlayerId, vertexId: vertexId, topology: topo) {
                    throw EngineRuleError(
                        code: "invalidPlacement",
                        message: "Invalid starting settlement vertex (\(blocked.rawValue)).",
                        blockedEvent: BlockedPlacementEvent(kind: .vertex, id: vertexId, reason: blocked)
                    )
                }

                let actorHouse = state.players[actorIdx].house
                let actorName = state.players[actorIdx].name
                state.vertices[vertexId]?.building = VertexBuilding(
                    ownerId: actorPlayerId,
                    house: actorHouse,
                    type: .settlement
                )
                state.players[actorIdx].remainingPieces.settlements -= 1
                state.lastPlacedSettlementVertexId = vertexId
                state.setupStep = .road

                let lore = GotLore.house(actorHouse)
                appendLog(
                    &state,
                    category: .setup,
                    player: state.players[actorIdx],
                    key: "setupSettlement",
                    params: [
                        "player": .string(actorName),
                        "house": .string(actorHouse.rawValue),
                        "vertexId": .string(vertexId),
                    ],
                    message: "\(actorName)（\(lore.nameZh)）建立了起始封地。",
                    messageEn: "\(actorName) (\(lore.nameEn)) placed a starting settlement.",
                    now: now
                )

                // Round 2 2nd settlement immediately yields 1 starting resource per adjacent non-desert hex
                if state.phase == .setupRound2, let vNode = topo.vertexById[vertexId] {
                    var gained = ResourceCountMap.zero
                    for hexId in vNode.adjacentHexIds {
                        if let tile = state.hexes[hexId],
                           let res = tile.resource,
                           state.bank[res] > 0 {
                            state.bank[res] -= 1
                            state.players[actorIdx].resources[res] += 1
                            gained[res] += 1
                        }
                    }
                    if !gained.isEmpty {
                        appendLog(
                            &state,
                            category: .setup,
                            player: state.players[actorIdx],
                            key: "startingResources",
                            params: [
                                "player": .string(actorName),
                                "resources": .resources(gained),
                            ],
                            message: "\(actorName) 從第二座起始封地周圍領取了起始資源：\(formatResourcesZh(gained))。",
                            messageEn: "\(actorName) collected starting resources: \(formatResourcesEn(gained)).",
                            now: now
                        )
                    }
                }

                recalculateAwardsAndVictoryPoints(&state, now: now, recomputeRoads: false)
                return state

            case .buildRoad(let edgeId):
                guard state.setupStep == .road else {
                    throw EngineRuleError(
                        code: "invalidPlacement",
                        message: "You must place your starting settlement first."
                    )
                }
                if let blocked = diagnoseRoadEdge(state, playerId: actorPlayerId, edgeId: edgeId, topology: topo) {
                    throw EngineRuleError(
                        code: "invalidPlacement",
                        message: "Starting road must connect directly to the settlement you just placed.",
                        blockedEvent: BlockedPlacementEvent(kind: .edge, id: edgeId, reason: blocked)
                    )
                }

                let actorHouse = state.players[actorIdx].house
                let actorName = state.players[actorIdx].name
                state.edges[edgeId]?.road = EdgeRoad(ownerId: actorPlayerId, house: actorHouse)
                state.players[actorIdx].remainingPieces.roads -= 1

                let lore = GotLore.house(actorHouse)
                appendLog(
                    &state,
                    category: .setup,
                    player: state.players[actorIdx],
                    key: "setupRoad",
                    params: [
                        "player": .string(actorName),
                        "house": .string(actorHouse.rawValue),
                        "edgeId": .string(edgeId),
                    ],
                    message: "\(actorName)（\(lore.nameZh)）鋪設了起始王道。",
                    messageEn: "\(actorName) (\(lore.nameEn)) placed a starting road.",
                    now: now
                )

                recalculateAwardsAndVictoryPoints(&state, now: now, roadPlayerIds: [actorPlayerId])

                let nPlayers = state.players.count
                state.setupCursor += 1
                state.lastPlacedSettlementVertexId = nil

                if state.setupCursor < nPlayers {
                    state.phase = .setupRound1
                    state.setupStep = .settlement
                    let nextId = state.setupOrder[state.setupCursor]
                    state.activePlayerId = nextId
                    state.activePlayerIndex = state.players.firstIndex(where: { $0.id == nextId }) ?? 0
                } else if state.setupCursor < 2 * nPlayers {
                    state.phase = .setupRound2
                    state.setupStep = .settlement
                    let nextId = state.setupOrder[state.setupCursor]
                    state.activePlayerId = nextId
                    state.activePlayerIndex = state.players.firstIndex(where: { $0.id == nextId }) ?? 0
                } else {
                    state.phase = .playing
                    state.subPhase = .preRoll
                    state.setupStep = nil
                    state.turnNumber = 1
                    state.activePlayerIndex = 0
                    state.activePlayerId = state.players[0].id

                    let firstPlayer = state.players[0]
                    let firstLore = GotLore.house(firstPlayer.house)
                    appendLog(
                        &state,
                        category: .system,
                        player: firstPlayer,
                        key: "turnStarted",
                        params: [
                            "turn": .int(1),
                            "player": .string(firstPlayer.name),
                            "house": .string(firstPlayer.house.rawValue),
                        ],
                        message: "第 1 回合 — 輪到 \(firstPlayer.name)（\(firstLore.nameZh)）執政。",
                        messageEn: "Turn 1 — \(firstPlayer.name) (\(firstLore.nameEn)) takes command.",
                        now: now
                    )
                }
                return state

            default:
                throw EngineRuleError(
                    code: "invalidPlacement",
                    message: "Action is not valid during initial setup."
                )
            }
        }

        // ====================================================================
        // B. NON-ACTIVE MULTI-PLAYER ACTIONS (7-DISCARD & TRADE REPLY)
        // ====================================================================
        if case .discardResources(let discardMap) = action {
            guard state.subPhase == .discardOnSeven else {
                throw EngineRuleError(code: "genericError", message: "No 7-roll discard is currently pending.")
            }
            let mustDiscard = state.pendingDiscardByPlayerId[actorPlayerId] ?? 0
            guard mustDiscard > 0 else {
                throw EngineRuleError(code: "notYourTurn", message: "You do not have any pending cards to discard.")
            }
            try validateNonNegativeBundle(discardMap)
            guard discardMap.total == mustDiscard else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "You must discard exactly \(mustDiscard) resource cards (submitted \(discardMap.total))."
                )
            }

            try payCostToBank(
                playerResources: &state.players[actorIdx].resources,
                bank: &state.bank,
                cost: discardMap
            )
            state.pendingDiscardByPlayerId.removeValue(forKey: actorPlayerId)

            let actor = state.players[actorIdx]
            appendLog(
                &state,
                category: .robber,
                player: actor,
                key: "discardedOnSeven",
                params: [
                    "player": .string(actor.name),
                    "count": .int(mustDiscard),
                    "resources": .resources(discardMap),
                ],
                message: "\(actor.name) 因寒冬稅賦棄置了 \(mustDiscard) 張資源（\(formatResourcesZh(discardMap))）。",
                messageEn: "\(actor.name) discarded \(mustDiscard) cards on a 7 (\(formatResourcesEn(discardMap))).",
                now: now
            )

            if state.pendingDiscardByPlayerId.isEmpty {
                state.subPhase = .moveRobber
            }
            return state
        }

        if case .respondTrade(let accept, let tradeId) = action {
            guard state.subPhase == .mainActions,
                  var trade = state.activeTrade,
                  trade.status == .open else {
                throw EngineRuleError(code: "genericError", message: "There is no open trade offer to respond to.")
            }
            if let tradeId, tradeId != trade.id {
                throw EngineRuleError(code: "genericError", message: "Trade offer ID mismatch.")
            }
            guard actorPlayerId != trade.fromPlayerId else {
                throw EngineRuleError(code: "genericError", message: "You cannot respond to your own trade offer.")
            }
            if let target = trade.targetPlayerId, target != actorPlayerId {
                throw EngineRuleError(code: "notYourTurn", message: "This trade offer was directed to a different House.")
            }

            let actor = state.players[actorIdx]
            if accept {
                guard actor.resources.canAfford(trade.want) else {
                    throw EngineRuleError(
                        code: "insufficientResources",
                        message: "You do not hold the requested resources to accept this trade."
                    )
                }
                trade.declinedBy.removeAll { $0 == actorPlayerId }
                if !trade.acceptedBy.contains(actorPlayerId) {
                    trade.acceptedBy.append(actorPlayerId)
                }
                state.activeTrade = trade
                appendLog(
                    &state,
                    category: .trade,
                    player: actor,
                    key: "acceptedTrade",
                    params: ["player": .string(actor.name)],
                    message: "\(actor.name) 同意了此項貿易提案。",
                    messageEn: "\(actor.name) agreed to the trade offer.",
                    now: now
                )
            } else {
                trade.acceptedBy.removeAll { $0 == actorPlayerId }
                if !trade.declinedBy.contains(actorPlayerId) {
                    trade.declinedBy.append(actorPlayerId)
                }
                state.activeTrade = trade
                appendLog(
                    &state,
                    category: .trade,
                    player: actor,
                    key: "declinedTrade",
                    params: ["player": .string(actor.name)],
                    message: "\(actor.name) 婉拒了此項貿易提案。",
                    messageEn: "\(actor.name) declined the trade offer.",
                    now: now
                )
            }
            return state
        }

        // ====================================================================
        // C. 5-8 PLAYER SPECIAL BUILDING PHASE ('special_build')
        // ====================================================================
        if state.subPhase == .specialBuild {
            guard actorPlayerId == state.specialBuildPlayerId else {
                throw EngineRuleError(code: "notYourTurn", message: "It is another House's Special Building Phase.")
            }
            if case .endSpecialBuild = action {
                while !state.specialBuildQueue.isEmpty {
                    let nextCandidate = state.specialBuildQueue.removeFirst()
                    if canPlayerDoAnySpecialBuild(state, playerId: nextCandidate, topology: topo) {
                        state.specialBuildPlayerId = nextCandidate
                        return state
                    }
                }
                startNextMainTurn(&state, now: now)
                return state
            }
            switch action {
            case .buildRoad, .buildSettlement, .buildCity, .buyDevCard:
                break
            default:
                throw EngineRuleError(
                    code: "genericError",
                    message: "Trading and playing Development Cards are forbidden during the Special Building Phase."
                )
            }
        } else {
            guard actorPlayerId == state.activePlayerId else {
                throw EngineRuleError(code: "notYourTurn", message: "It is not your turn.")
            }
        }

        // ====================================================================
        // D. REGULAR TURN & SHARED BUILD ACTIONS
        // ====================================================================
        switch action {
        case .rollDice:
            guard state.subPhase == .preRoll else {
                throw EngineRuleError(code: "genericError", message: "Dice have already been rolled this turn.")
            }
            let die1: Int
            let die2: Int
            if let fixedDice {
                die1 = fixedDice.0
                die2 = fixedDice.1
            } else {
                die1 = rng.nextInt(upperBound: 6) + 1
                die2 = rng.nextInt(upperBound: 6) + 1
            }
            let total = die1 + die2
            let seq = (state.lastDiceRoll?.seq ?? 0) + 1
            let actor = state.players[actorIdx]

            state.lastDiceRoll = DiceRollEvent(die1: die1, die2: die2, total: total, rollerId: actor.id, seq: seq)
            state.rollHistory.append(total)
            state.activeTrade = nil

            if total == 7 {
                state.producingHexIds = []
                state.robberMovedFromKnight = false
                appendLog(
                    &state,
                    category: .roll,
                    player: actor,
                    key: "diceRolledSeven",
                    params: [
                        "player": .string(actor.name),
                        "die1": .int(die1),
                        "die2": .int(die2),
                        "total": .int(7),
                    ],
                    message: "\(actor.name) 擲出了 \(die1) + \(die2) = 7 點！凜冬寒霧籠罩，夜王即將出動！",
                    messageEn: "\(actor.name) rolled \(die1) + \(die2) = 7! Winter descends — the Night King stirs!",
                    now: now
                )

                var pending: [String: Int] = [:]
                for p in state.players {
                    let count = p.resources.total
                    if count > CatanRules.maxHandBeforeDiscard {
                        pending[p.id] = count / 2
                    }
                }
                state.pendingDiscardByPlayerId = pending
                state.subPhase = pending.isEmpty ? .moveRobber : .discardOnSeven
                return state
            }

            appendLog(
                &state,
                category: .roll,
                player: actor,
                key: "diceRolled",
                params: [
                    "player": .string(actor.name),
                    "die1": .int(die1),
                    "die2": .int(die2),
                    "total": .int(total),
                ],
                message: "\(actor.name) 擲出了 \(die1) + \(die2) = \(total) 點。",
                messageEn: "\(actor.name) rolled \(die1) + \(die2) = \(total).",
                now: now
            )

            let producingHexIds = state.hexOrder.filter { hexId in
                guard let tile = state.hexes[hexId] else { return false }
                return tile.numberToken == total && !tile.hasRobber && tile.resource != nil
            }
            state.producingHexIds = producingHexIds

            var owedByResource: [ResourceType: [String: Int]] = [:]
            for hexId in producingHexIds {
                guard let tile = state.hexes[hexId],
                      let resource = tile.resource,
                      let hexNode = topo.hexById[hexId] else { continue }
                for vid in hexNode.vertexIds {
                    guard let b = state.vertices[vid]?.building else { continue }
                    let yieldAmt = b.type == .city ? 2 : 1
                    owedByResource[resource, default: [:]][b.ownerId, default: 0] += yieldAmt
                }
            }

            var gainedByPlayer: [String: ResourceCountMap] = [:]
            var anyPaid = false

            for resource in ResourceType.allCases {
                let owedMap = owedByResource[resource] ?? [:]
                let owedPlayers = owedMap.keys.filter { (owedMap[$0] ?? 0) > 0 }
                if owedPlayers.isEmpty { continue }

                let totalOwed = owedPlayers.reduce(0) { $0 + (owedMap[$1] ?? 0) }
                let bankAvail = state.bank[resource]

                if bankAvail >= totalOwed {
                    for pid in owedPlayers {
                        let amt = owedMap[pid] ?? 0
                        if let pIdx = state.players.firstIndex(where: { $0.id == pid }) {
                            state.players[pIdx].resources[resource] += amt
                            state.bank[resource] -= amt
                            gainedByPlayer[pid, default: .zero][resource] += amt
                            anyPaid = true
                        }
                    }
                } else if owedPlayers.count == 1 {
                    // Single-player bank shortage exception: sole owed player takes remaining bank cards
                    let pid = owedPlayers[0]
                    if bankAvail > 0, let pIdx = state.players.firstIndex(where: { $0.id == pid }) {
                        state.players[pIdx].resources[resource] += bankAvail
                        state.bank[resource] = 0
                        gainedByPlayer[pid, default: .zero][resource] += bankAvail
                        anyPaid = true
                    } else {
                        let resLore = GotLore.resource(resource)
                        appendLog(
                            &state,
                            category: .roll,
                            player: nil,
                            key: "bankShortage",
                            params: ["resource": .string(resource.rawValue)],
                            message: "王國國庫\(resLore.shortNameZh)存量不足，本輪無法發放該項資源。",
                            messageEn: "Bank shortage of \(resLore.catanNameEn) — none distributed this roll.",
                            now: now
                        )
                    }
                } else {
                    // Multi-player bank shortage rule: nobody gets any of this resource
                    let resLore = GotLore.resource(resource)
                    appendLog(
                        &state,
                        category: .roll,
                        player: nil,
                        key: "bankShortage",
                        params: ["resource": .string(resource.rawValue)],
                        message: "王國國庫\(resLore.shortNameZh)存量不足，本輪無法發放該項資源。",
                        messageEn: "Bank shortage of \(resLore.catanNameEn) across multiple Houses — none distributed!",
                        now: now
                    )
                }
            }

            if anyPaid {
                for p in state.players {
                    if let gained = gainedByPlayer[p.id], !gained.isEmpty {
                        appendLog(
                            &state,
                            category: .roll,
                            player: p,
                            key: "resourceYield",
                            params: [
                                "player": .string(p.name),
                                "resources": .resources(gained),
                            ],
                            message: "\(p.name) 徵收了 \(formatResourcesZh(gained))。",
                            messageEn: "\(p.name) collected \(formatResourcesEn(gained)).",
                            now: now
                        )
                    }
                }
            } else {
                appendLog(
                    &state,
                    category: .roll,
                    player: nil,
                    key: "noResourceYield",
                    params: ["total": .int(total)],
                    message: "點數 \(total) 本輪無任何領地產出資源。",
                    messageEn: "Roll of \(total) produced no resources.",
                    now: now
                )
            }

            state.subPhase = .mainActions
            return state

        case .moveRobber(let hexId):
            guard state.subPhase == .moveRobber else {
                throw EngineRuleError(code: "genericError", message: "Night King cannot be moved right now.")
            }
            guard hexId != state.robberHexId, state.hexes[hexId] != nil else {
                throw EngineRuleError(
                    code: "invalidPlacement",
                    message: "Night King must be moved to a different hex tile."
                )
            }

            state.hexes[state.robberHexId]?.hasRobber = false
            state.hexes[hexId]?.hasRobber = true
            state.robberHexId = hexId

            let targetHex = state.hexes[hexId]!
            let sceneLore = GotLore.scene(targetHex.sceneId)
            let tokenLabel = targetHex.numberToken.map(String.init) ?? "—"
            let actor = state.players[actorIdx]

            appendLog(
                &state,
                category: .robber,
                player: actor,
                key: "movedNightKingScene",
                params: [
                    "player": .string(actor.name),
                    "hexId": .string(hexId),
                    "sceneId": .string(targetHex.sceneId.rawValue),
                    "scene": .string(sceneLore.titleZh),
                    "token": .string(tokenLabel),
                ],
                message: "\(actor.name) 將夜王雕像調遣至「\(sceneLore.titleZh)」（點數 \(tokenLabel)），冰封該地資源！",
                messageEn: "\(actor.name) moved the Night King to \(sceneLore.subtitleEn) (\(tokenLabel)), freezing its yield!",
                now: now
            )

            var candidateSet: Set<String> = []
            if let hexNode = topo.hexById[hexId] {
                for vid in hexNode.vertexIds {
                    guard let b = state.vertices[vid]?.building, b.ownerId != actor.id else { continue }
                    if let rival = state.players.first(where: { $0.id == b.ownerId }),
                       rival.resources.total > 0 {
                        candidateSet.insert(rival.id)
                    }
                }
            }
            let victims = state.players.filter { candidateSet.contains($0.id) }.map(\.id)
            let postSubPhase: TurnSubPhase = state.robberMovedFromKnight
                ? returnSubPhaseAfterDevEffect(in: state)
                : .mainActions

            if victims.isEmpty {
                state.stealCandidates = []
                state.robberMovedFromKnight = false
                state.subPhase = postSubPhase
                appendLog(
                    &state,
                    category: .robber,
                    player: actor,
                    key: "noStealTarget",
                    params: [:],
                    message: "夜王所在領地周圍無可掠奪手牌的敵方據點。",
                    messageEn: "No rival with resource cards sits adjacent to the Night King.",
                    now: now
                )
            } else if victims.count == 1,
                      let vIdx = state.players.firstIndex(where: { $0.id == victims[0] }) {
                executeRandomSteal(&state, thiefIndex: actorIdx, victimIndex: vIdx, rng: &rng, now: now)
                state.stealCandidates = []
                state.robberMovedFromKnight = false
                state.subPhase = postSubPhase
            } else {
                state.stealCandidates = victims
                state.subPhase = .stealResource
            }
            return state

        case .stealFromPlayer(let targetPlayerId):
            guard state.subPhase == .stealResource else {
                throw EngineRuleError(code: "genericError", message: "No resource steal selection is currently active.")
            }
            guard state.stealCandidates.contains(targetPlayerId),
                  let vIdx = state.players.firstIndex(where: { $0.id == targetPlayerId }) else {
                throw EngineRuleError(
                    code: "invalidPlacement",
                    message: "Selected House is not an eligible steal target on the Night King's hex."
                )
            }
            executeRandomSteal(&state, thiefIndex: actorIdx, victimIndex: vIdx, rng: &rng, now: now)
            let postSubPhase: TurnSubPhase = state.robberMovedFromKnight
                ? returnSubPhaseAfterDevEffect(in: state)
                : .mainActions
            state.stealCandidates = []
            state.robberMovedFromKnight = false
            state.subPhase = postSubPhase
            return state

        case .buildRoad(let edgeId):
            let isFree = state.subPhase == .roadBuilding1 || state.subPhase == .roadBuilding2
            guard isFree || state.subPhase == .mainActions || state.subPhase == .specialBuild else {
                throw EngineRuleError(code: "genericError", message: "Cannot build a road during this sub-phase.")
            }
            guard state.players[actorIdx].remainingPieces.roads > 0 else {
                throw EngineRuleError(code: "invalidPlacement", message: "No road pieces remaining (max 15).")
            }
            if let blocked = diagnoseRoadEdge(state, playerId: actorPlayerId, edgeId: edgeId, topology: topo) {
                throw EngineRuleError(
                    code: "invalidPlacement",
                    message: "Invalid road edge (\(blocked.rawValue)).",
                    blockedEvent: BlockedPlacementEvent(kind: .edge, id: edgeId, reason: blocked)
                )
            }

            if !isFree {
                try payCostToBank(
                    playerResources: &state.players[actorIdx].resources,
                    bank: &state.bank,
                    cost: CatanRules.buildingCosts[.road]!
                )
                state.activeTrade = nil
            }

            let actorHouse = state.players[actorIdx].house
            let actorName = state.players[actorIdx].name
            state.edges[edgeId]?.road = EdgeRoad(ownerId: actorPlayerId, house: actorHouse)
            state.players[actorIdx].remainingPieces.roads -= 1

            if isFree {
                state.freeRoadsRemaining = max(0, state.freeRoadsRemaining - 1)
                appendLog(
                    &state,
                    category: .build,
                    player: state.players[actorIdx],
                    key: "builtFreeRoad",
                    params: ["player": .string(actorName), "edgeId": .string(edgeId)],
                    message: "\(actorName) 依國王大道詔令免費鋪設了一段王道。",
                    messageEn: "\(actorName) placed a free road via Road Building.",
                    now: now
                )
            } else {
                appendLog(
                    &state,
                    category: .build,
                    player: state.players[actorIdx],
                    key: "builtRoad",
                    params: ["player": .string(actorName), "edgeId": .string(edgeId)],
                    message: "\(actorName) 修築了一段家族王道。",
                    messageEn: "\(actorName) built a road.",
                    now: now
                )
            }

            recalculateAwardsAndVictoryPoints(&state, now: now, roadPlayerIds: [actorPlayerId])
            if checkActivePlayerVictory(&state, now: now) {
                return state
            }

            if isFree {
                let moreValid = validNetworkRoadEdges(state, playerId: actorPlayerId, topology: topo)
                if state.freeRoadsRemaining > 0 &&
                   state.players[actorIdx].remainingPieces.roads > 0 &&
                   !moreValid.isEmpty {
                    state.subPhase = .roadBuilding2
                } else {
                    state.freeRoadsRemaining = 0
                    state.subPhase = returnSubPhaseAfterDevEffect(in: state)
                }
            }
            return state

        case .buildSettlement(let vertexId):
            guard state.subPhase == .mainActions || state.subPhase == .specialBuild else {
                throw EngineRuleError(code: "genericError", message: "Cannot build a settlement right now.")
            }
            guard state.players[actorIdx].remainingPieces.settlements > 0 else {
                throw EngineRuleError(code: "invalidPlacement", message: "No settlement pieces remaining (max 5).")
            }
            if let blocked = diagnoseSettlementVertex(state, playerId: actorPlayerId, vertexId: vertexId, topology: topo) {
                throw EngineRuleError(
                    code: "invalidPlacement",
                    message: "Invalid settlement vertex (\(blocked.rawValue)).",
                    blockedEvent: BlockedPlacementEvent(kind: .vertex, id: vertexId, reason: blocked)
                )
            }

            try payCostToBank(
                playerResources: &state.players[actorIdx].resources,
                bank: &state.bank,
                cost: CatanRules.buildingCosts[.settlement]!
            )
            state.activeTrade = nil

            let actorHouse = state.players[actorIdx].house
            let actorName = state.players[actorIdx].name
            state.vertices[vertexId]?.building = VertexBuilding(
                ownerId: actorPlayerId,
                house: actorHouse,
                type: .settlement
            )
            state.players[actorIdx].remainingPieces.settlements -= 1
            state.lastPlacedSettlementVertexId = vertexId

            appendLog(
                &state,
                category: .build,
                player: state.players[actorIdx],
                key: "builtSettlement",
                params: ["player": .string(actorName), "vertexId": .string(vertexId)],
                message: "\(actorName) 建立了一座新的家族封地（+1 VP）。",
                messageEn: "\(actorName) built a settlement (+1 VP).",
                now: now
            )

            // Recompute ALL players' roads because a new settlement can break a rival's continuous road!
            recalculateAwardsAndVictoryPoints(&state, now: now, recomputeRoads: true)
            checkActivePlayerVictory(&state, now: now)
            return state

        case .buildCity(let vertexId):
            guard state.subPhase == .mainActions || state.subPhase == .specialBuild else {
                throw EngineRuleError(code: "genericError", message: "Cannot upgrade a city right now.")
            }
            guard state.players[actorIdx].remainingPieces.cities > 0 else {
                throw EngineRuleError(code: "invalidPlacement", message: "No city pieces remaining (max 4).")
            }
            guard let existing = state.vertices[vertexId]?.building,
                  existing.ownerId == actorPlayerId,
                  existing.type == .settlement else {
                throw EngineRuleError(
                    code: "invalidPlacement",
                    message: "You can only upgrade one of your own existing settlements to a city.",
                    blockedEvent: BlockedPlacementEvent(kind: .vertex, id: vertexId, reason: .occupied)
                )
            }

            try payCostToBank(
                playerResources: &state.players[actorIdx].resources,
                bank: &state.bank,
                cost: CatanRules.buildingCosts[.city]!
            )
            state.activeTrade = nil

            state.vertices[vertexId]?.building = VertexBuilding(
                ownerId: actorPlayerId,
                house: state.players[actorIdx].house,
                type: .city
            )
            // Official Catan supply rule: upgrading consumes 1 City AND returns 1 Settlement to supply!
            state.players[actorIdx].remainingPieces.cities -= 1
            state.players[actorIdx].remainingPieces.settlements += 1

            let actorName = state.players[actorIdx].name
            appendLog(
                &state,
                category: .build,
                player: state.players[actorIdx],
                key: "upgradedCity",
                params: ["player": .string(actorName), "vertexId": .string(vertexId)],
                message: "\(actorName) 將封地升級為宏偉家族主城（+2 VP）。",
                messageEn: "\(actorName) upgraded a settlement to a city (+2 VP).",
                now: now
            )

            recalculateAwardsAndVictoryPoints(&state, now: now, recomputeRoads: false)
            checkActivePlayerVictory(&state, now: now)
            return state

        case .buyDevCard:
            guard state.subPhase == .mainActions || state.subPhase == .specialBuild else {
                throw EngineRuleError(code: "genericError", message: "Cannot buy a Development Card right now.")
            }
            guard !state.devDeck.isEmpty else {
                throw EngineRuleError(code: "devDeckEmpty", message: "The Development Card deck is empty.")
            }

            try payCostToBank(
                playerResources: &state.players[actorIdx].resources,
                bank: &state.bank,
                cost: CatanRules.buildingCosts[.devCard]!
            )
            state.activeTrade = nil

            let rawDrawn = state.devDeck.removeFirst()
            let drawn = DevCardInstance(
                id: rawDrawn.id,
                type: rawDrawn.type,
                vpCardId: rawDrawn.vpCardId,
                boughtOnTurn: state.turnNumber,
                played: false
            )
            state.players[actorIdx].devCards.append(drawn)

            let actorName = state.players[actorIdx].name
            appendLog(
                &state,
                category: .devCard,
                player: state.players[actorIdx],
                key: "boughtDevCard",
                params: ["player": .string(actorName)],
                message: "\(actorName) 從學城招募了 1 張發展卡。",
                messageEn: "\(actorName) bought a Development Card.",
                now: now
            )

            recalculateAwardsAndVictoryPoints(&state, now: now, recomputeRoads: false)
            checkActivePlayerVictory(&state, now: now)
            return state

        case .playKnight(let cardId),
             .playRoadBuilding(let cardId),
             .playYearOfPlenty(_, let cardId),
             .playMonopoly(_, let cardId):
            guard state.subPhase == .preRoll || state.subPhase == .mainActions else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "Development Cards can only be played before rolling or during main actions on your turn."
                )
            }
            guard !state.players[actorIdx].hasPlayedDevCardThisTurn else {
                throw EngineRuleError(
                    code: "alreadyPlayedDevCard",
                    message: "You may only play 1 Development Card per turn."
                )
            }

            let targetType: DevCardType
            switch action {
            case .playKnight: targetType = .knight
            case .playRoadBuilding: targetType = .roadBuilding
            case .playYearOfPlenty: targetType = .yearOfPlenty
            case .playMonopoly: targetType = .monopoly
            default: targetType = .knight
            }

            let foundIndex = state.players[actorIdx].devCards.firstIndex { card in
                if card.played == true || card.type != targetType { return false }
                if let cardId, card.id != cardId { return false }
                return card.boughtOnTurn < state.turnNumber
            }

            guard let cardIndex = foundIndex else {
                let hasSameTurn = state.players[actorIdx].devCards.contains {
                    $0.played != true && $0.type == targetType && $0.boughtOnTurn >= state.turnNumber
                }
                if hasSameTurn {
                    throw EngineRuleError(
                        code: "cannotPlayBoughtSameTurn",
                        message: "You cannot play a Development Card on the exact same turn it was bought."
                    )
                }
                throw EngineRuleError(
                    code: "genericError",
                    message: "You do not hold a playable '\(targetType.rawValue)' card."
                )
            }

            guard playableDevCards(state, playerId: actorPlayerId, topology: topo).contains(targetType) else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "Card '\(targetType.rawValue)' cannot be played in the current board/supply state."
                )
            }

            if case .playYearOfPlenty(let chosenResources, _) = action {
                guard chosenResources.count == 2 else {
                    throw EngineRuleError(code: "genericError", message: "Year of Plenty requires exactly 2 resources.")
                }
                let r1 = chosenResources[0]
                let r2 = chosenResources[1]
                if state.bank.total >= 2 {
                    if r1 == r2 && state.bank[r1] < 2 {
                        throw EngineRuleError(code: "bankShortage", message: "Bank has fewer than 2 \(r1.rawValue) cards.")
                    }
                    if r1 != r2 && (state.bank[r1] < 1 || state.bank[r2] < 1) {
                        throw EngineRuleError(code: "bankShortage", message: "Selected resource is depleted in the bank.")
                    }
                }
            }

            let returnSubPhase = state.subPhase
            var playedCard = state.players[actorIdx].devCards.remove(at: cardIndex)
            playedCard.played = true
            playedCard.playedOnTurn = state.turnNumber
            state.players[actorIdx].playedDevCards.append(playedCard)
            state.players[actorIdx].hasPlayedDevCardThisTurn = true
            state.activeTrade = nil

            let actorName = state.players[actorIdx].name

            switch action {
            case .playKnight:
                state.players[actorIdx].playedKnights += 1
                let knights = state.players[actorIdx].playedKnights
                appendLog(
                    &state,
                    category: .devCard,
                    player: state.players[actorIdx],
                    key: "playedKnight",
                    params: [
                        "player": .string(actorName),
                        "knights": .int(knights),
                        "returnSubPhase": .string(returnSubPhase.rawValue),
                    ],
                    message: "\(actorName) 出動了「守夜人與鐵衛騎士」（累計 \(knights) 名騎士）！",
                    messageEn: "\(actorName) played a Knight (\(knights) total Knights)!",
                    now: now
                )
                recalculateAwardsAndVictoryPoints(&state, now: now, recomputeRoads: false)
                if checkActivePlayerVictory(&state, now: now) { return state }
                state.robberMovedFromKnight = true
                state.subPhase = .moveRobber
                return state

            case .playRoadBuilding:
                let freeCount = min(2, state.players[actorIdx].remainingPieces.roads)
                state.freeRoadsRemaining = freeCount
                state.subPhase = .roadBuilding1
                appendLog(
                    &state,
                    category: .devCard,
                    player: state.players[actorIdx],
                    key: "playedRoadBuilding",
                    params: [
                        "player": .string(actorName),
                        "returnSubPhase": .string(returnSubPhase.rawValue),
                    ],
                    message: "\(actorName) 頒布了「國王大道詔令」，可免費鋪設 \(freeCount) 段王道！",
                    messageEn: "\(actorName) played Road Building (place up to \(freeCount) free roads)!",
                    now: now
                )
                return state

            case .playYearOfPlenty(let chosenResources, _):
                var gained = ResourceCountMap.zero
                for r in chosenResources {
                    if state.bank[r] > 0 {
                        state.bank[r] -= 1
                        state.players[actorIdx].resources[r] += 1
                        gained[r] += 1
                    } else if let fallback = ResourceType.allCases.first(where: { state.bank[$0] > 0 }) {
                        state.bank[fallback] -= 1
                        state.players[actorIdx].resources[fallback] += 1
                        gained[fallback] += 1
                    }
                }
                appendLog(
                    &state,
                    category: .devCard,
                    player: state.players[actorIdx],
                    key: "playedYearOfPlenty",
                    params: [
                        "player": .string(actorName),
                        "resources": .resources(gained),
                    ],
                    message: "\(actorName) 發動「高庭豐饒之年」，從國庫領取了 \(formatResourcesZh(gained))。",
                    messageEn: "\(actorName) played Year of Plenty and took \(formatResourcesEn(gained)).",
                    now: now
                )
                return state

            case .playMonopoly(let targetResource, _):
                var totalClaimed = 0
                for idx in state.players.indices where idx != actorIdx {
                    let count = state.players[idx].resources[targetResource]
                    if count > 0 {
                        state.players[idx].resources[targetResource] = 0
                        state.players[actorIdx].resources[targetResource] += count
                        totalClaimed += count
                    }
                }
                let resLore = GotLore.resource(targetResource)
                appendLog(
                    &state,
                    category: .devCard,
                    player: state.players[actorIdx],
                    key: "playedMonopoly",
                    params: [
                        "player": .string(actorName),
                        "resource": .string(targetResource.rawValue),
                        "count": .int(totalClaimed),
                    ],
                    message: "\(actorName) 頒布「鐵金庫徵收令」，從各家族徵收了共 \(totalClaimed) 張\(resLore.shortNameZh)！",
                    messageEn: "\(actorName) played Monopoly and claimed \(totalClaimed) \(resLore.catanNameEn)!",
                    now: now
                )
                return state

            default:
                return state
            }

        case .proposeTrade(let give, let want, let targetPlayerId):
            guard state.subPhase == .mainActions else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "Domestic trades can only be proposed during your main actions phase."
                )
            }
            try validateNonNegativeBundle(give)
            try validateNonNegativeBundle(want)

            guard give.total > 0 && want.total > 0 else {
                throw EngineRuleError(
                    code: "invalidTradeGift",
                    message: "Domestic trades cannot be 0-for-X gifts; both sides must exchange at least 1 resource."
                )
            }
            for r in ResourceType.allCases where give[r] > 0 && want[r] > 0 {
                throw EngineRuleError(
                    code: "invalidTradeSameResource",
                    message: "Illegal trade: cannot offer and request '\(r.rawValue)' in the same trade."
                )
            }
            guard state.players[actorIdx].resources.canAfford(give) else {
                throw EngineRuleError(
                    code: "insufficientResources",
                    message: "You do not hold the offered resources in your hand."
                )
            }
            if let target = targetPlayerId {
                guard target != actorPlayerId && state.players.contains(where: { $0.id == target }) else {
                    throw EngineRuleError(code: "genericError", message: "Invalid target trade partner.")
                }
            }

            state.activeTrade = TradeOffer(
                id: "trade_\(state.turnNumber)_\(lastLogSeq(in: state) + 1)",
                fromPlayerId: actorPlayerId,
                targetPlayerId: targetPlayerId,
                give: give,
                want: want,
                status: .open,
                acceptedBy: [],
                declinedBy: [],
                createdAtTurn: state.turnNumber
            )

            let actor = state.players[actorIdx]
            appendLog(
                &state,
                category: .trade,
                player: actor,
                key: "proposedTrade",
                params: [
                    "player": .string(actor.name),
                    "give": .resources(give),
                    "want": .resources(want),
                ],
                message: "\(actor.name) 提出貿易：以 \(formatResourcesZh(give)) 交換 \(formatResourcesZh(want))。",
                messageEn: "\(actor.name) proposed trading \(formatResourcesEn(give)) for \(formatResourcesEn(want)).",
                now: now
            )
            return state

        case .acceptTradePartner(let partnerPlayerId, let tradeId):
            guard state.subPhase == .mainActions,
                  let trade = state.activeTrade,
                  trade.status == .open else {
                throw EngineRuleError(code: "genericError", message: "No open domestic trade to finalize.")
            }
            if let tradeId, tradeId != trade.id {
                throw EngineRuleError(code: "genericError", message: "Trade offer ID mismatch.")
            }
            guard trade.acceptedBy.contains(partnerPlayerId),
                  let partnerIdx = state.players.firstIndex(where: { $0.id == partnerPlayerId }) else {
                throw EngineRuleError(code: "genericError", message: "Selected partner has not accepted this trade offer.")
            }
            guard state.players[actorIdx].resources.canAfford(trade.give) else {
                throw EngineRuleError(code: "insufficientResources", message: "You no longer hold the offered resources.")
            }
            guard state.players[partnerIdx].resources.canAfford(trade.want) else {
                throw EngineRuleError(code: "insufficientResources", message: "Partner no longer holds the requested resources.")
            }

            for r in ResourceType.allCases {
                state.players[actorIdx].resources[r] = state.players[actorIdx].resources[r] - trade.give[r] + trade.want[r]
                state.players[partnerIdx].resources[r] = state.players[partnerIdx].resources[r] - trade.want[r] + trade.give[r]
            }
            state.activeTrade = nil

            let actor = state.players[actorIdx]
            let partner = state.players[partnerIdx]
            appendLog(
                &state,
                category: .trade,
                player: actor,
                key: "completedTrade",
                params: [
                    "player": .string(actor.name),
                    "partner": .string(partner.name),
                    "give": .resources(trade.give),
                    "want": .resources(trade.want),
                ],
                message: "\(actor.name) 與 \(partner.name) 完成交易：以 \(formatResourcesZh(trade.give)) 換取 \(formatResourcesZh(trade.want))。",
                messageEn: "\(actor.name) traded \(formatResourcesEn(trade.give)) with \(partner.name) for \(formatResourcesEn(trade.want)).",
                now: now
            )
            return state

        case .cancelTrade(let tradeId):
            guard let trade = state.activeTrade else {
                throw EngineRuleError(code: "genericError", message: "No active trade to cancel.")
            }
            if let tradeId, tradeId != trade.id {
                throw EngineRuleError(code: "genericError", message: "Trade offer ID mismatch.")
            }
            state.activeTrade = nil
            let actor = state.players[actorIdx]
            appendLog(
                &state,
                category: .trade,
                player: actor,
                key: "cancelledTrade",
                params: ["player": .string(actor.name)],
                message: "\(actor.name) 撤回了貿易提案。",
                messageEn: "\(actor.name) cancelled the trade offer.",
                now: now
            )
            return state

        case .maritimeTrade(let giveResource, let wantResource, let customGiveAmount):
            guard state.subPhase == .mainActions else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "Maritime trade is only allowed during your main actions phase."
                )
            }
            guard giveResource != wantResource else {
                throw EngineRuleError(
                    code: "invalidTradeSameResource",
                    message: "Cannot trade a resource for the exact same resource."
                )
            }
            let rate = playerMaritimeRates(state, playerId: actorPlayerId)[giveResource] ?? 4
            let giveAmount = customGiveAmount ?? rate
            guard giveAmount >= rate && giveAmount % rate == 0 else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "Maritime trade for \(giveResource.rawValue) requires multiples of \(rate):1."
                )
            }
            let wantAmount = giveAmount / rate

            guard state.players[actorIdx].resources[giveResource] >= giveAmount else {
                throw EngineRuleError(
                    code: "insufficientResources",
                    message: "Need \(giveAmount) \(giveResource.rawValue) for this \(rate):1 maritime trade."
                )
            }
            guard state.bank[wantResource] >= wantAmount else {
                throw EngineRuleError(
                    code: "bankShortage",
                    message: "Bank does not have \(wantAmount) \(wantResource.rawValue) remaining."
                )
            }

            state.players[actorIdx].resources[giveResource] -= giveAmount
            state.bank[giveResource] += giveAmount
            state.bank[wantResource] -= wantAmount
            state.players[actorIdx].resources[wantResource] += wantAmount

            let actor = state.players[actorIdx]
            let giveLore = GotLore.resource(giveResource)
            let wantLore = GotLore.resource(wantResource)
            appendLog(
                &state,
                category: .trade,
                player: actor,
                key: "maritimeTrade",
                params: [
                    "player": .string(actor.name),
                    "give": .string(giveResource.rawValue),
                    "giveCount": .int(giveAmount),
                    "want": .string(wantResource.rawValue),
                    "wantCount": .int(wantAmount),
                ],
                message: "\(actor.name) 透過海港／國庫以 \(giveAmount) 張\(giveLore.shortNameZh) 兌換了 \(wantAmount) 張\(wantLore.shortNameZh)。",
                messageEn: "\(actor.name) traded \(giveAmount) \(giveLore.catanNameEn) for \(wantAmount) \(wantLore.catanNameEn) (\(rate):1).",
                now: now
            )
            return state

        case .endTurn:
            guard state.subPhase == .mainActions else {
                throw EngineRuleError(
                    code: "genericError",
                    message: "You cannot end your turn before resolving mandatory actions."
                )
            }
            state.activeTrade = nil
            let actor = state.players[actorIdx]
            appendLog(
                &state,
                category: .system,
                player: actor,
                key: "turnEnded",
                params: ["player": .string(actor.name)],
                message: "\(actor.name) 結束了本回合行動。",
                messageEn: "\(actor.name) ended their turn.",
                now: now
            )

            // Official 5-8 Player Catan Special Building Phase:
            // Auto-skip seats with no legal build/dev-card affordable!
            if state.players.count >= 5 {
                var eligible: [String] = []
                for offset in 1..<state.players.count {
                    let idx = (state.activePlayerIndex + offset) % state.players.count
                    let candidateId = state.players[idx].id
                    if canPlayerDoAnySpecialBuild(state, playerId: candidateId, topology: topo) {
                        eligible.append(candidateId)
                    }
                }
                if !eligible.isEmpty {
                    state.subPhase = .specialBuild
                    state.specialBuildPlayerId = eligible.removeFirst()
                    state.specialBuildQueue = eligible
                    return state
                }
            }

            startNextMainTurn(&state, now: now)
            return state

        case .endSpecialBuild:
            throw EngineRuleError(code: "genericError", message: "Not currently in Special Building Phase.")

        case .discardResources, .respondTrade:
            throw EngineRuleError(code: "genericError", message: "Action is not valid in this phase.")
        }
    }

    public static func validateAndApplyAction(
        _ state: GameState,
        actorPlayerId: String,
        action: ClientAction,
        fixedDice: (Int, Int)? = nil,
        now: Int64? = nil
    ) -> ApplyActionResult {
        do {
            let next = try applyAction(
                state,
                actorPlayerId: actorPlayerId,
                action: action,
                fixedDice: fixedDice,
                now: now
            )
            let roll: DiceRollEvent? = if case .rollDice = action { next.lastDiceRoll } else { nil }
            return ApplyActionResult(
                ok: true,
                state: next,
                diceRoll: roll,
                producingHexIds: next.producingHexIds
            )
        } catch let ruleErr as EngineRuleError {
            return ApplyActionResult(
                ok: false,
                state: state,
                errorCode: ruleErr.code,
                errorMessage: ruleErr.message,
                blockedEvent: ruleErr.blockedEvent
            )
        } catch {
            return ApplyActionResult(
                ok: false,
                state: state,
                errorCode: "genericError",
                errorMessage: error.localizedDescription
            )
        }
    }

    // MARK: Strict State Sanitization (`ClientGameView`)

    public static func sanitizeGameForPlayer(
        _ state: GameState,
        viewerPlayerId: String?,
        revealAll: Bool = false
    ) -> ClientGameView {
        let topo = topology(for: state)
        let isFinished = state.phase == .finished
        let exposePrivate = revealAll || isFinished

        let publicPlayers: [PublicPlayerView] = state.players.map { p in
            let isSelf = viewerPlayerId != nil && p.id == viewerPlayerId
            let showPrivate = isSelf || exposePrivate
            let revealedVp: [VpCardId]? = isFinished
                ? p.devCards.compactMap { $0.type == .victoryPoint ? $0.vpCardId : nil }
                : nil

            return PublicPlayerView(
                id: p.id,
                name: p.name,
                house: p.house,
                seatIndex: p.seatIndex,
                isAi: p.isAi,
                connected: p.connected,
                isSelf: isSelf,
                resourceCount: p.resources.total,
                devCardCount: p.devCards.count,
                playedKnights: p.playedKnights,
                playedDevCards: p.playedDevCards,
                hasPlayedDevCardThisTurn: p.hasPlayedDevCardThisTurn,
                remainingPieces: p.remainingPieces,
                longestRoadLength: p.longestRoadLength,
                hasLongestRoad: p.hasLongestRoad,
                hasLargestArmy: p.hasLargestArmy,
                publicVP: p.publicVP,
                hand: showPrivate ? p.resources : nil,
                devCards: showPrivate ? p.devCards : nil,
                totalVP: showPrivate ? p.totalVP : nil,
                revealedVpCards: revealedVp
            )
        }

        let validMoves = computeValidPlacements(
            state,
            forPlayerId: viewerPlayerId,
            isSpectator: viewerPlayerId == nil,
            topology: topo
        )

        return ClientGameView(
            id: state.id,
            roomCode: state.roomCode,
            mapPreset: state.mapPreset,
            maxPlayers: state.maxPlayers,
            setupMode: state.setupMode,
            phase: state.phase,
            subPhase: state.subPhase,
            setupStep: state.setupStep,
            turnNumber: state.turnNumber,
            activePlayerIndex: state.activePlayerIndex,
            activePlayerId: state.activePlayerId,
            specialBuildPlayerId: state.specialBuildPlayerId,
            selfPlayerId: viewerPlayerId,
            hexes: state.hexes,
            hexOrder: state.hexOrder,
            vertices: state.vertices,
            edges: state.edges,
            harbors: state.harbors,
            robberHexId: state.robberHexId,
            players: publicPlayers,
            bank: state.bank,
            devDeckCount: state.devDeck.count,
            longestRoadHolderId: state.longestRoadHolderId,
            largestArmyHolderId: state.largestArmyHolderId,
            pendingDiscardByPlayerId: state.pendingDiscardByPlayerId,
            stealCandidates: state.stealCandidates,
            freeRoadsRemaining: state.freeRoadsRemaining,
            activeTrade: state.activeTrade,
            lastPlacedSettlementVertexId: state.lastPlacedSettlementVertexId,
            lastDiceRoll: state.lastDiceRoll,
            producingHexIds: state.producingHexIds,
            rollHistory: state.rollHistory,
            winnerId: state.winnerId,
            validMoves: validMoves,
            log: state.log,
            updatedAt: state.updatedAt
        )
    }
}
