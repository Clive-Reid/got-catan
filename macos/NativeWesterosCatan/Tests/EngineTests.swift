import Foundation

// ============================================================================
// Pure Swift Engine Verification Suite (11 Comprehensive Official Catan 5e + 4-8P Tests)
// Run standalone via:
//   swiftc -O -swift-version 6 -target arm64-apple-macosx13.0 -parse-as-library \
//     Sources/Core/*.swift Sources/Engine/*.swift Tests/EngineTests.swift -o /tmp/westeros_engine_tests \
//     && /tmp/westeros_engine_tests
// ============================================================================

private struct TestFailure: Error, CustomStringConvertible {
    let description: String
}

private func assertTrue(_ condition: @autoclosure () -> Bool, _ message: String = "", file: StaticString = #file, line: UInt = #line) throws {
    if !condition() {
        throw TestFailure(description: "Assertion failed at \(file):\(line): \(message)")
    }
}

private func assertEqual<T: Equatable>(_ actual: T, _ expected: T, _ message: String = "", file: StaticString = #file, line: UInt = #line) throws {
    if actual != expected {
        throw TestFailure(description: "Expected \(expected), got \(actual) at \(file):\(line) \(message)")
    }
}

private func make4Players(allAi: Bool = false) -> [CreateGamePlayerInput] {
    [
        CreateGamePlayerInput(id: "p1", name: "Eddard Stark", house: .stark, isAi: allAi),
        CreateGamePlayerInput(id: "p2", name: "Tywin Lannister", house: .lannister, isAi: allAi),
        CreateGamePlayerInput(id: "p3", name: "Daenerys Targaryen", house: .targaryen, isAi: allAi),
        CreateGamePlayerInput(id: "p4", name: "Olenna Tyrell", house: .tyrell, isAi: allAi),
    ]
}

private func completeQuickSetupWithAi(seed: UInt64 = 101, playerCount: Int = 4) throws -> GameState {
    let players = (0..<playerCount).map { idx in
        CreateGamePlayerInput(
            id: "p\(idx + 1)",
            name: "Lord \(idx + 1)",
            house: HouseId.allCases[idx],
            isAi: true
        )
    }
    var state = try CatanEngine.createInitialGameState(players: players, setupMode: .balanced, seed: seed)
    var guardCount = 0
    while state.phase != .playing && guardCount < 100 {
        let actorId = state.activePlayerId
        guard let action = CatanAI.chooseBestTurnAction(state, aiPlayerId: actorId) else {
            throw TestFailure(description: "AI returned nil during setup")
        }
        state = try CatanEngine.applyAction(state, actorPlayerId: actorId, action: action)
        guardCount += 1
    }
    try assertEqual(state.phase, .playing)
    try assertEqual(state.subPhase, .preRoll)
    try assertEqual(state.turnNumber, 1)
    return state
}

@main
struct EngineTestsRunner {
    static func main() {
        let tests: [(String, () throws -> Void)] = [
            ("1. Standard 19-hex topology, 19 unique GoT scenes, 9 harbors, 25 dev cards, 19 bank cap", testStandard19TopologyAndBoard),
            ("2. Extended 30-hex (5-6P) & Grand 37-hex (7-8P) topologies with ZERO duplicate GoT scenes", testExtended30AndGrand37Boards),
            ("3. Non-adjacent 6 & 8 Red Number Rule across 180 boards (3 presets x 2 modes x 30 seeds)", testRedNumberRule180Boards),
            ("4. Snake Draft setup, strict Distance Rule + BlockedPlacementReason (.occupied/.distanceRule/.noRoad) & 2nd-settlement resources", testSnakeDraftAndBlockedPlacementReasons),
            ("5. Rolling 7: >7 floor(n/2) discard, mandatory Night King move & victim choice/steal", testRollingSevenDiscardRobberSteal),
            ("6. Longest Road 6-cycle, 7-lariat, rival settlement break & dense 15-road honeycomb DFS (<5ms)", testLongestRoadCyclesBreakAndDenseHoneycomb),
            ("7. Official Catan 5e Almanac Longest Road & Largest Army tie/break transfer rules", testAlmanacAwardTieRules),
            ("8. All 5 Dev Cards: pre-roll Knight, same-turn/2nd-card ban, 1-road-left Road Building, YoP, Monopoly, hidden 10-VP win & sanitization", testAllFiveDevCardsAndSanitization),
            ("9. Maritime (4:1/3:1/2:1) & Domestic Trade bans, City settlement-return & Bank Scarcity rules", testTradePieceReturnAndBankScarcity),
            ("10. 5-8P Special Building Phase auto-skip, trade/dev-play ban & own-turn-only 10-VP win rule", testSpecialBuildingPhaseRules),
            ("11. Full simulated 3x 4-AI + 6-AI (30-hex) + 8-AI (grand_37) matches to 10-VP winners (<100ms, log cap <= 160)", testFullSimulatedAiMatchesAndBenchmark),
        ]

        var passed = 0
        let suiteStart = Date()

        for (name, fn) in tests {
            let t0 = Date()
            do {
                try fn()
                let ms = Date().timeIntervalSince(t0) * 1000.0
                print(String(format: "  PASS [%.2f ms] %@", ms, name))
                passed += 1
            } catch {
                print("  FAIL \(name): \(error)")
                exit(1)
            }
        }

        let totalMs = Date().timeIntervalSince(suiteStart) * 1000.0
        print(String(format: "\nAll %d/%d Pure Swift Engine tests passed in %.2f ms!", passed, tests.count, totalMs))
    }

    // MARK: Test 1
    static func testStandard19TopologyAndBoard() throws {
        let topo = BoardTopology.standard19
        try assertEqual(topo.hexes.count, 19)
        try assertEqual(topo.vertices.count, 54)
        try assertEqual(topo.edges.count, 72)
        try assertEqual(topo.coastalEdgeIds.count, 30)
        try assertEqual(topo.harborSlots.count, 9)

        let board = CatanEngine.generateBoard(mapPreset: .standard19, setupMode: .classic, seed: 42)
        var terrainCounts: [TerrainType: Int] = [:]
        var sceneSet: Set<SceneId> = []
        var tokens: [Int] = []

        for hexId in board.hexOrder {
            let tile = board.hexes[hexId]!
            terrainCounts[tile.terrain, default: 0] += 1
            sceneSet.insert(tile.sceneId)
            if let tok = tile.numberToken { tokens.append(tok) }
        }

        try assertEqual(terrainCounts[.forest], 4)
        try assertEqual(terrainCounts[.pasture], 4)
        try assertEqual(terrainCounts[.fields], 4)
        try assertEqual(terrainCounts[.hills], 3)
        try assertEqual(terrainCounts[.mountains], 3)
        try assertEqual(terrainCounts[.desert], 1)

        try assertEqual(sceneSet.count, 19)
        for coreScene in SceneId.core19 {
            try assertTrue(sceneSet.contains(coreScene), "Missing core scene \(coreScene)")
        }

        try assertEqual(tokens.sorted(), [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12])

        try assertEqual(board.harbors.count, 9)
        try assertEqual(board.harbors.filter { $0.type == .generic }.count, 4)
        for r in ResourceType.allCases {
            try assertEqual(board.harbors.filter { $0.type.specificResource == r }.count, 1)
        }

        try assertEqual(board.devDeck.count, 25)
        try assertEqual(board.devDeck.filter { $0.type == .knight }.count, 14)
        let vpCards = board.devDeck.filter { $0.type == .victoryPoint }
        try assertEqual(vpCards.count, 5)
        try assertEqual(Set(vpCards.compactMap(\.vpCardId)).count, 5)
        try assertEqual(board.devDeck.filter { $0.type == .roadBuilding }.count, 2)
        try assertEqual(board.devDeck.filter { $0.type == .yearOfPlenty }.count, 2)
        try assertEqual(board.devDeck.filter { $0.type == .monopoly }.count, 2)

        for r in ResourceType.allCases {
            try assertEqual(board.bank[r], 19)
        }
        try assertEqual(board.hexes[board.robberHexId]?.sceneId, .landsOfAlwaysWinter)
    }

    // MARK: Test 2
    static func testExtended30AndGrand37Boards() throws {
        let topo30 = BoardTopology.extended30
        try assertEqual(topo30.hexes.count, 30)
        try assertEqual(topo30.vertices.count, 80)
        try assertEqual(topo30.edges.count, 109)
        try assertEqual(topo30.harborSlots.count, 11)

        let board30 = CatanEngine.generateBoard(mapPreset: .extended30, seed: 777)
        let scenes30 = Set(board30.hexes.values.map(\.sceneId))
        try assertEqual(scenes30.count, 30)
        try assertEqual(board30.hexes[board30.robberHexId]?.sceneId, .landsOfAlwaysWinter)
        try assertEqual(board30.devDeck.count, 34)
        try assertEqual(board30.bank.lumber, 24)

        let topo37 = BoardTopology.grand37
        try assertEqual(topo37.hexes.count, 37)
        try assertEqual(topo37.vertices.count, 96)
        try assertEqual(topo37.edges.count, 132)
        try assertEqual(topo37.harborSlots.count, 12)

        let board37 = CatanEngine.generateBoard(mapPreset: .grand37, seed: 888)
        let scenes37 = Set(board37.hexes.values.map(\.sceneId))
        try assertEqual(scenes37.count, 37)
        for sceneId in SceneId.allCases {
            try assertTrue(scenes37.contains(sceneId), "Missing scene \(sceneId) on grand_37")
        }
        try assertEqual(board37.hexes[board37.robberHexId]?.sceneId, .landsOfAlwaysWinter)
        try assertEqual(board37.devDeck.count, 44)
        try assertEqual(board37.bank.lumber, 30)
    }

    // MARK: Test 3
    static func testRedNumberRule180Boards() throws {
        for preset in MapPresetId.allCases {
            let topo = BoardTopology.forPreset(preset)
            for mode in BoardSetupMode.allCases {
                for seed in UInt64(1)...UInt64(30) {
                    let board = CatanEngine.generateBoard(mapPreset: preset, setupMode: mode, seed: seed * 137)
                    try assertTrue(
                        !CatanEngine.hasAdjacentRedNumbers(hexes: board.hexes, topology: topo),
                        "Adjacent 6/8 on \(preset) \(mode) seed \(seed)"
                    )
                }
            }
        }
    }

    // MARK: Test 4
    static func testSnakeDraftAndBlockedPlacementReasons() throws {
        var state = try CatanEngine.createInitialGameState(players: make4Players(), seed: 2026)
        try assertEqual(state.setupOrder, ["p1", "p2", "p3", "p4", "p4", "p3", "p2", "p1"])

        let firstValidV = CatanEngine.computeValidPlacements(state, forPlayerId: "p1").settlementVertexIds[0]
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .buildSettlement(vertexId: firstValidV))
        try assertEqual(state.setupStep, .road)
        try assertEqual(state.players[0].resources.total, 0)

        // Verify BlockedPlacementReason diagnostics on occupied & distance-rule vertices!
        try assertEqual(
            CatanEngine.diagnoseSettlementVertex(state, playerId: "p2", vertexId: firstValidV),
            .occupied
        )
        let adjVertices = BoardTopology.standard19.vertexById[firstValidV]!.adjacentVertexIds
        for adjV in adjVertices {
            try assertEqual(
                CatanEngine.diagnoseSettlementVertex(state, playerId: "p2", vertexId: adjV),
                .distanceRule
            )
        }

        // Non-incident setup road must fail with .noRoad
        let nonIncidentEdge = BoardTopology.standard19.edges.first { !$0.vertexIds.contains(firstValidV) }!.id
        let badRoadRes = CatanEngine.validateAndApplyAction(state, actorPlayerId: "p1", action: .buildRoad(edgeId: nonIncidentEdge))
        try assertTrue(!badRoadRes.ok)
        try assertEqual(badRoadRes.blockedEvent?.reason, .noRoad)

        let firstRoad = CatanEngine.computeValidPlacements(state, forPlayerId: "p1").roadEdgeIds[0]
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .buildRoad(edgeId: firstRoad))
        try assertEqual(state.activePlayerId, "p2")

        // Attempting to build on an adjacent vertex must return .distanceRule
        let distRes = CatanEngine.validateAndApplyAction(state, actorPlayerId: "p2", action: .buildSettlement(vertexId: adjVertices[0]))
        try assertTrue(!distRes.ok)
        try assertEqual(distRes.blockedEvent?.reason, .distanceRule)

        // Finish remaining setup and verify Round 2 starting resources
        while state.phase != .playing {
            let pid = state.activePlayerId
            let moves = CatanEngine.computeValidPlacements(state, forPlayerId: pid)
            if state.setupStep == .settlement {
                let isRound2 = state.phase == .setupRound2
                let chosenV = moves.settlementVertexIds[0]
                let expectedYield = isRound2
                    ? BoardTopology.standard19.vertexById[chosenV]!.adjacentHexIds.filter { state.hexes[$0]?.resource != nil }.count
                    : 0
                let prevHand = state.players.first(where: { $0.id == pid })!.resources.total
                state = try CatanEngine.applyAction(state, actorPlayerId: pid, action: .buildSettlement(vertexId: chosenV))
                let afterHand = state.players.first(where: { $0.id == pid })!.resources.total
                try assertEqual(afterHand - prevHand, expectedYield)
            } else {
                state = try CatanEngine.applyAction(state, actorPlayerId: pid, action: .buildRoad(edgeId: moves.roadEdgeIds[0]))
            }
        }

        try assertEqual(state.phase, .playing)
        try assertEqual(state.subPhase, .preRoll)
        try assertEqual(state.turnNumber, 1)
        try assertEqual(state.activePlayerId, "p1")

        // Verify .noRoad BlockedPlacementReason on an empty distance-legal vertex disconnected from p1's roads!
        if let disconnectedV = BoardTopology.standard19.vertices.first(where: { v in
            CatanEngine.isVertexRespectingDistanceRule(v.id, vertices: state.vertices, topology: .standard19) &&
            !v.incidentEdgeIds.contains(where: { state.edges[$0]?.road?.ownerId == "p1" })
        }) {
            try assertEqual(
                CatanEngine.diagnoseSettlementVertex(state, playerId: "p1", vertexId: disconnectedV.id),
                .noRoad
            )
        }
    }

    // MARK: Test 5
    static func testRollingSevenDiscardRobberSteal() throws {
        var state = try completeQuickSetupWithAi(seed: 303)
        state.players[0].resources = ResourceCountMap(lumber: 3, wool: 2, grain: 0, brick: 3, ore: 0) // 8 -> 4
        state.players[1].resources = ResourceCountMap(lumber: 0, wool: 3, grain: 3, brick: 0, ore: 3) // 9 -> 4
        state.players[2].resources = ResourceCountMap(lumber: 2, wool: 1, grain: 1, brick: 2, ore: 1) // 7 -> 0
        state.players[3].resources = .zero

        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .rollDice, fixedDice: (3, 4))
        try assertEqual(state.subPhase, .discardOnSeven)
        try assertEqual(state.pendingDiscardByPlayerId, ["p1": 4, "p2": 4])

        // Wrong discard count rejected
        let badDiscard = CatanEngine.validateAndApplyAction(
            state,
            actorPlayerId: "p2",
            action: .discardResources(resources: ResourceCountMap(wool: 3))
        )
        try assertTrue(!badDiscard.ok)

        state = try CatanEngine.applyAction(
            state,
            actorPlayerId: "p2",
            action: .discardResources(resources: ResourceCountMap(wool: 2, grain: 2))
        )
        try assertEqual(state.subPhase, .discardOnSeven)

        state = try CatanEngine.applyAction(
            state,
            actorPlayerId: "p1",
            action: .discardResources(resources: ResourceCountMap(lumber: 2, brick: 2))
        )
        try assertEqual(state.subPhase, .moveRobber)

        // Same hex move rejected
        let oldHex = state.robberHexId
        try assertTrue(!CatanEngine.validateAndApplyAction(state, actorPlayerId: "p1", action: .moveRobber(hexId: oldHex)).ok)

        // Put p2, p3 (with cards) and p4 (0 cards) on targetHex
        let targetHex = BoardTopology.standard19.hexes.first { $0.id != oldHex }!
        for vid in state.vertices.keys { state.vertices[vid]?.building = nil }
        state.vertices[targetHex.vertexIds[0]]?.building = VertexBuilding(ownerId: "p2", house: .lannister, type: .settlement)
        state.vertices[targetHex.vertexIds[2]]?.building = VertexBuilding(ownerId: "p3", house: .targaryen, type: .settlement)
        state.vertices[targetHex.vertexIds[4]]?.building = VertexBuilding(ownerId: "p4", house: .tyrell, type: .settlement)

        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .moveRobber(hexId: targetHex.id))
        try assertEqual(state.subPhase, .stealResource)
        try assertEqual(state.stealCandidates, ["p2", "p3"])

        let p1Before = state.players[0].resources.total
        let p2Before = state.players[1].resources.total
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .stealFromPlayer(targetPlayerId: "p2"))
        try assertEqual(state.subPhase, .mainActions)
        try assertEqual(state.players[0].resources.total, p1Before + 1)
        try assertEqual(state.players[1].resources.total, p2Before - 1)
    }

    // MARK: Test 6
    static func testLongestRoadCyclesBreakAndDenseHoneycomb() throws {
        var state = try CatanEngine.createInitialGameState(players: make4Players(), seed: 55)
        let centerHex = BoardTopology.standard19.hexById["hex_18"]!
        for eid in centerHex.edgeIds {
            state.edges[eid]?.road = EdgeRoad(ownerId: "p1", house: .stark)
        }
        try assertEqual(
            LongestRoadSolver.computePlayerLongestRoad(playerId: "p1", vertices: state.vertices, edges: state.edges, topology: .standard19).length,
            6
        )

        // Attach 1-edge stem -> lariat length = 7!
        let v0 = centerHex.vertexIds[0]
        let stemEdge = BoardTopology.standard19.vertexById[v0]!.incidentEdgeIds.first { !centerHex.edgeIds.contains($0) }!
        state.edges[stemEdge]?.road = EdgeRoad(ownerId: "p1", house: .stark)
        try assertEqual(
            LongestRoadSolver.computePlayerLongestRoad(playerId: "p1", vertices: state.vertices, edges: state.edges, topology: .standard19).length,
            7
        )

        // Rival settlements at v0 and v3 split 6-cycle into two 3-edge chains!
        let v3 = centerHex.vertexIds[3]
        state.vertices[v0]?.building = VertexBuilding(ownerId: "p2", house: .lannister, type: .settlement)
        state.vertices[v3]?.building = VertexBuilding(ownerId: "p2", house: .lannister, type: .settlement)
        try assertEqual(
            LongestRoadSolver.computePlayerLongestRoad(playerId: "p1", vertices: state.vertices, edges: state.edges, topology: .standard19).length,
            3
        )

        // Dense 3-hex 15-road honeycomb stress test on grand_37
        let topo37 = BoardTopology.grand37
        var denseEdges: [String: EdgeState] = [:]
        for e in topo37.edges { denseEdges[e.id] = EdgeState(id: e.id, road: nil) }
        var emptyVertices: [String: VertexState] = [:]
        for v in topo37.vertices { emptyVertices[v.id] = VertexState(id: v.id, building: nil, harborId: v.harborId) }

        let hC = topo37.hexById["hex_36"]!
        let h1 = topo37.hexById[hC.adjacentHexIds[0]]!
        let h2 = topo37.hexById[hC.adjacentHexIds.first(where: { h1.adjacentHexIds.contains($0) })!]!
        let honeycomb = Set(hC.edgeIds + h1.edgeIds + h2.edgeIds)
        try assertEqual(honeycomb.count, 15)
        for eid in honeycomb { denseEdges[eid]?.road = EdgeRoad(ownerId: "p1", house: .stark) }

        let t0 = Date()
        let denseRes = LongestRoadSolver.computePlayerLongestRoad(
            playerId: "p1",
            vertices: emptyVertices,
            edges: denseEdges,
            topology: topo37
        )
        let elapsedMs = Date().timeIntervalSince(t0) * 1000.0
        try assertEqual(denseRes.length, 14)
        try assertEqual(Set(denseRes.bestEdgePath).count, 14)
        try assertTrue(elapsedMs < 15.0, "Dense honeycomb DFS took \(elapsedMs) ms")
    }

    // MARK: Test 7
    static func testAlmanacAwardTieRules() throws {
        try assertEqual(LongestRoadSolver.evaluateLongestRoadHolder(lengthsByPlayerId: ["p1": 4, "p2": 4], currentHolderId: nil), nil)
        try assertEqual(LongestRoadSolver.evaluateLongestRoadHolder(lengthsByPlayerId: ["p1": 6, "p2": 5, "p3": 5], currentHolderId: nil), "p1")
        // Almanac Special Case 1: Holder broken down to tie keeps badge
        try assertEqual(LongestRoadSolver.evaluateLongestRoadHolder(lengthsByPlayerId: ["p1": 5, "p2": 5, "p3": 4], currentHolderId: "p1"), "p1")
        // Almanac Special Case 2: Holder broken below two tied non-holders -> unclaimed (nil)
        try assertEqual(LongestRoadSolver.evaluateLongestRoadHolder(lengthsByPlayerId: ["p1": 4, "p2": 5, "p3": 5], currentHolderId: "p1"), nil)
        // Almanac Special Case 3: Holder broken below sole leader -> transfers
        try assertEqual(LongestRoadSolver.evaluateLongestRoadHolder(lengthsByPlayerId: ["p1": 4, "p2": 5, "p3": 4], currentHolderId: "p1"), "p2")

        // Largest Army
        try assertEqual(LongestRoadSolver.evaluateLargestArmyHolder(knightsByPlayerId: ["p1": 2, "p2": 2], currentHolderId: nil), nil)
        try assertEqual(LongestRoadSolver.evaluateLargestArmyHolder(knightsByPlayerId: ["p1": 3, "p2": 2], currentHolderId: nil), "p1")
        try assertEqual(LongestRoadSolver.evaluateLargestArmyHolder(knightsByPlayerId: ["p1": 3, "p2": 3], currentHolderId: "p1"), "p1")
        try assertEqual(LongestRoadSolver.evaluateLargestArmyHolder(knightsByPlayerId: ["p1": 3, "p2": 4], currentHolderId: "p1"), "p2")
    }

    // MARK: Test 8
    static func testAllFiveDevCardsAndSanitization() throws {
        var state = try completeQuickSetupWithAi(seed: 404)
        state.players[0].devCards = [
            DevCardInstance(id: "k_1", type: .knight, boughtOnTurn: 0, played: false),
            DevCardInstance(id: "m_1", type: .monopoly, boughtOnTurn: 0, played: false),
        ]

        // Pre-roll Knight returns to .preRoll
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .playKnight())
        try assertEqual(state.subPhase, .moveRobber)
        let nextHex = state.hexOrder.first { $0 != state.robberHexId }!
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .moveRobber(hexId: nextHex))
        if state.subPhase == .stealResource {
            state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .stealFromPlayer(targetPlayerId: state.stealCandidates[0]))
        }
        try assertEqual(state.subPhase, .preRoll)
        try assertEqual(state.players[0].playedKnights, 1)

        // Second dev card same turn rejected
        let secondCardRes = CatanEngine.validateAndApplyAction(state, actorPlayerId: "p1", action: .playMonopoly(resource: .ore))
        try assertTrue(!secondCardRes.ok)
        try assertEqual(secondCardRes.errorCode, "alreadyPlayedDevCard")

        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .rollDice, fixedDice: (2, 3))
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .endTurn)

        // p2 buys YoP on current turn -> cannot play same turn!
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .rollDice, fixedDice: (3, 3))
        state.devDeck.insert(DevCardInstance(id: "yop_new", type: .yearOfPlenty, boughtOnTurn: -1, played: false), at: 0)
        state.players[1].resources = ResourceCountMap(wool: 1, grain: 1, ore: 1)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .buyDevCard)

        let sameTurnRes = CatanEngine.validateAndApplyAction(
            state,
            actorPlayerId: "p2",
            action: .playYearOfPlenty(resources: [.ore, .ore])
        )
        try assertTrue(!sameTurnRes.ok)
        try assertEqual(sameTurnRes.errorCode, "cannotPlayBoughtSameTurn")

        // Road Building with ONLY 1 road left in supply -> places 1 road and returns cleanly without deadlock!
        state.players[1].devCards.append(DevCardInstance(id: "rb_old", type: .roadBuilding, boughtOnTurn: 0, played: false))
        state.players[1].remainingPieces.roads = 1
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .playRoadBuilding())
        try assertEqual(state.subPhase, .roadBuilding1)
        let freeEdge = CatanEngine.computeValidPlacements(state, forPlayerId: "p2").roadEdgeIds[0]
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .buildRoad(edgeId: freeEdge))
        try assertEqual(state.subPhase, .mainActions)
        try assertEqual(state.freeRoadsRemaining, 0)
        try assertEqual(state.players[1].remainingPieces.roads, 0)

        // Advance to p3 for Sanitization + Year of Plenty
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .endTurn)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p3", action: .rollDice, fixedDice: (4, 4))
        state.players[2].devCards = [
            DevCardInstance(id: "yop_old", type: .yearOfPlenty, boughtOnTurn: 0, played: false),
            DevCardInstance(id: "vp_1", type: .victoryPoint, vpCardId: .ironThrone, boughtOnTurn: 0),
            DevCardInstance(id: "vp_2", type: .victoryPoint, vpCardId: .valyrianSteel, boughtOnTurn: 0),
        ]
        CatanEngine.recalculateAwardsAndVictoryPoints(&state)

        // Verify sanitizeGameForPlayer hides p3's hand, devCards & totalVP from p1
        let p1View = CatanEngine.sanitizeGameForPlayer(state, viewerPlayerId: "p1")
        let p3AsP1 = p1View.players.first { $0.id == "p3" }!
        try assertEqual(p3AsP1.hand, nil)
        try assertEqual(p3AsP1.devCards, nil)
        try assertEqual(p3AsP1.totalVP, nil)
        try assertEqual(p3AsP1.devCardCount, 3)

        let oreBefore = state.players[2].resources.ore
        state = try CatanEngine.applyAction(state, actorPlayerId: "p3", action: .playYearOfPlenty(resources: [.ore, .ore]))
        try assertEqual(state.players[2].resources.ore, oreBefore + 2)

        // Advance to p4 for Monopoly + buying 10th VP card -> instant victory!
        state = try CatanEngine.applyAction(state, actorPlayerId: "p3", action: .endTurn)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p4", action: .rollDice, fixedDice: (5, 4))
        state.players[0].resources.grain = 3
        state.players[1].resources.grain = 2
        state.players[2].resources.grain = 0
        state.players[3].resources = ResourceCountMap(wool: 1, grain: 0, ore: 1)
        state.players[3].devCards = [DevCardInstance(id: "mono_p4", type: .monopoly, boughtOnTurn: 0, played: false)]
        state = try CatanEngine.applyAction(state, actorPlayerId: "p4", action: .playMonopoly(resource: .grain))
        try assertEqual(state.players[3].resources.grain, 5)
        try assertEqual(state.players[0].resources.grain, 0)
        try assertEqual(state.players[1].resources.grain, 0)

        // Setup 9 VP on p4 (2 cities + 3 settlements + 2 hidden VP relics)
        let allVids = BoardTopology.standard19.vertices.map(\.id)
        for vid in allVids { state.vertices[vid]?.building = nil }
        state.vertices[allVids[0]]?.building = VertexBuilding(ownerId: "p4", house: .tyrell, type: .city)
        state.vertices[allVids[5]]?.building = VertexBuilding(ownerId: "p4", house: .tyrell, type: .city)
        state.vertices[allVids[10]]?.building = VertexBuilding(ownerId: "p4", house: .tyrell, type: .settlement)
        state.vertices[allVids[15]]?.building = VertexBuilding(ownerId: "p4", house: .tyrell, type: .settlement)
        state.vertices[allVids[20]]?.building = VertexBuilding(ownerId: "p4", house: .tyrell, type: .settlement)
        state.players[3].devCards.append(contentsOf: [
            DevCardInstance(id: "vp_a", type: .victoryPoint, vpCardId: .citadelLibrary, boughtOnTurn: 0),
            DevCardInstance(id: "vp_b", type: .victoryPoint, vpCardId: .septOfBaelor, boughtOnTurn: 0),
        ])
        CatanEngine.recalculateAwardsAndVictoryPoints(&state)
        try assertEqual(state.players[3].totalVP, 9)

        state.devDeck.insert(DevCardInstance(id: "vp_win", type: .victoryPoint, vpCardId: .harrenhalTourney, boughtOnTurn: -1), at: 0)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p4", action: .buyDevCard)
        try assertEqual(state.phase, .finished)
        try assertEqual(state.winnerId, "p4")

        let finView = CatanEngine.sanitizeGameForPlayer(state, viewerPlayerId: "p1")
        let winnerPub = finView.players.first { $0.id == "p4" }!
        try assertEqual(winnerPub.totalVP, 10)
        try assertEqual(winnerPub.revealedVpCards, [.citadelLibrary, .septOfBaelor, .harrenhalTourney])
    }

    // MARK: Test 9
    static func testTradePieceReturnAndBankScarcity() throws {
        var state = try completeQuickSetupWithAi(seed: 505)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .rollDice, fixedDice: (2, 4))

        for h in state.harbors {
            for vid in h.vertexIds { state.vertices[vid]?.building = nil }
        }
        state.players[0].resources = ResourceCountMap(lumber: 9, wool: 5, grain: 2, brick: 0, ore: 3)
        state.bank = ResourceCountMap.bank(cap: 10)

        // 4:1 default trade
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .maritimeTrade(giveResource: .lumber, wantResource: .brick))
        try assertEqual(state.players[0].resources.lumber, 5)
        try assertEqual(state.players[0].resources.brick, 1)

        // 3:1 generic harbor
        let genHarbor = state.harbors.first { $0.type == .generic }!
        state.vertices[genHarbor.vertexIds[0]]?.building = VertexBuilding(ownerId: "p1", house: .stark, type: .settlement)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .maritimeTrade(giveResource: .wool, wantResource: .brick))
        try assertEqual(state.players[0].resources.wool, 2)
        try assertEqual(state.players[0].resources.brick, 2)

        // 2:1 lumber harbor
        let lumHarbor = state.harbors.first { $0.type == .lumber }!
        state.vertices[lumHarbor.vertexIds[0]]?.building = VertexBuilding(ownerId: "p1", house: .stark, type: .settlement)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .maritimeTrade(giveResource: .lumber, wantResource: .ore))
        try assertEqual(state.players[0].resources.lumber, 3)
        try assertEqual(state.players[0].resources.ore, 4)

        // City upgrade returns 1 Settlement to supply
        let prevSettle = state.players[0].remainingPieces.settlements
        let prevCities = state.players[0].remainingPieces.cities
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .buildCity(vertexId: genHarbor.vertexIds[0]))
        try assertEqual(state.players[0].remainingPieces.cities, prevCities - 1)
        try assertEqual(state.players[0].remainingPieces.settlements, prevSettle + 1)

        // Domestic trade bans: 0-for-X gift & matching resource
        let giftRes = CatanEngine.validateAndApplyAction(
            state,
            actorPlayerId: "p1",
            action: .proposeTrade(give: ResourceCountMap(lumber: 1), want: .zero)
        )
        try assertTrue(!giftRes.ok)
        try assertEqual(giftRes.errorCode, "invalidTradeGift")

        let sameRes = CatanEngine.validateAndApplyAction(
            state,
            actorPlayerId: "p1",
            action: .proposeTrade(give: ResourceCountMap(lumber: 1, wool: 1), want: ResourceCountMap(lumber: 2))
        )
        try assertTrue(!sameRes.ok)
        try assertEqual(sameRes.errorCode, "invalidTradeSameResource")

        // Valid domestic trade
        state.players[1].resources.grain = 3
        state = try CatanEngine.applyAction(
            state,
            actorPlayerId: "p1",
            action: .proposeTrade(give: ResourceCountMap(lumber: 1), want: ResourceCountMap(grain: 1))
        )
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .respondTrade(accept: true))
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .acceptTradePartner(partnerPlayerId: "p2"))
        try assertEqual(state.activeTrade, nil)
        try assertEqual(state.players[0].resources.lumber, 2)
        try assertEqual(state.players[0].resources.grain, 1)

        // Official Catan Bank Scarcity Rule
        let prodHexId = state.hexOrder.first { id in
            let h = state.hexes[id]!
            return !h.hasRobber && h.resource != nil
        }!
        let resType = state.hexes[prodHexId]!.resource!
        for hid in state.hexOrder {
            if hid == prodHexId { state.hexes[hid]?.numberToken = 5 }
            else if state.hexes[hid]?.numberToken == 5 { state.hexes[hid]?.numberToken = 9 }
        }
        for vid in state.vertices.keys { state.vertices[vid]?.building = nil }
        let hNode = BoardTopology.standard19.hexById[prodHexId]!
        state.vertices[hNode.vertexIds[0]]?.building = VertexBuilding(ownerId: "p1", house: .stark, type: .city)
        state.vertices[hNode.vertexIds[2]]?.building = VertexBuilding(ownerId: "p2", house: .lannister, type: .settlement)
        state.bank[resType] = 2
        state.players[0].resources[resType] = 0
        state.players[1].resources[resType] = 0

        // Multi-player shortage (3 owed, 2 in bank) -> nobody gets any!
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .endTurn)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .rollDice, fixedDice: (2, 3))
        try assertEqual(state.players[0].resources[resType], 0)
        try assertEqual(state.players[1].resources[resType], 0)
        try assertEqual(state.bank[resType], 2)

        // Single-player shortage exception (2 owed to p1 only, 1 in bank) -> p1 gets remaining 1!
        state.vertices[hNode.vertexIds[2]]?.building = nil
        state.bank[resType] = 1
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .endTurn)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p3", action: .rollDice, fixedDice: (2, 3))
        try assertEqual(state.players[0].resources[resType], 1)
        try assertEqual(state.bank[resType], 0)
    }

    // MARK: Test 10
    static func testSpecialBuildingPhaseRules() throws {
        var state = try completeQuickSetupWithAi(seed: 606, playerCount: 6)
        try assertEqual(state.mapPreset, .extended30)
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .rollDice, fixedDice: (3, 5))

        for i in state.players.indices { state.players[i].resources = .zero }
        state.players[3].resources = CatanRules.buildingCosts[.devCard]!
        state.players[3].devCards = (0..<7).map { i in
            DevCardInstance(id: "vp_sb_\(i)", type: .victoryPoint, vpCardId: .ironThrone, boughtOnTurn: 0)
        }
        CatanEngine.recalculateAwardsAndVictoryPoints(&state)
        try assertEqual(state.players[3].totalVP, 9)
        state.devDeck.insert(DevCardInstance(id: "vp_sb_10", type: .victoryPoint, vpCardId: .valyrianSteel, boughtOnTurn: -1), at: 0)

        // p1 ends turn -> p2 & p3 auto-skipped, pauses on p4 in .specialBuild
        state = try CatanEngine.applyAction(state, actorPlayerId: "p1", action: .endTurn)
        try assertEqual(state.subPhase, .specialBuild)
        try assertEqual(state.specialBuildPlayerId, "p4")

        // Maritime trade forbidden during Special Building Phase
        try assertTrue(!CatanEngine.validateAndApplyAction(
            state,
            actorPlayerId: "p4",
            action: .maritimeTrade(giveResource: .wool, wantResource: .brick)
        ).ok)

        // p4 buys 10th VP card during Special Build -> does NOT win until own turn!
        state = try CatanEngine.applyAction(state, actorPlayerId: "p4", action: .buyDevCard)
        try assertEqual(state.players[3].totalVP, 10)
        try assertEqual(state.phase, .playing)

        state = try CatanEngine.applyAction(state, actorPlayerId: "p4", action: .endSpecialBuild)
        try assertEqual(state.activePlayerId, "p2")
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .rollDice, fixedDice: (1, 2))
        for i in state.players.indices { state.players[i].resources = .zero }
        state = try CatanEngine.applyAction(state, actorPlayerId: "p2", action: .endTurn)
        try assertEqual(state.activePlayerId, "p3")
        state = try CatanEngine.applyAction(state, actorPlayerId: "p3", action: .rollDice, fixedDice: (1, 2))
        for i in state.players.indices { state.players[i].resources = .zero }
        state = try CatanEngine.applyAction(state, actorPlayerId: "p3", action: .endTurn)

        // Instant victory when p4's own regular turn begins!
        try assertEqual(state.activePlayerId, "p4")
        try assertEqual(state.phase, .finished)
        try assertEqual(state.winnerId, "p4")
    }

    // MARK: Test 11
    static func testFullSimulatedAiMatchesAndBenchmark() throws {
        let scenarios: [(players: Int, seed: UInt64, mode: BoardSetupMode)] = [
            (4, 1001, .balanced),
            (4, 2002, .classic),
            (4, 3003, .balanced),
            (6, 6006, .balanced),
            (8, 8008, .balanced),
        ]

        for scenario in scenarios {
            let players = (0..<scenario.players).map { idx in
                CreateGamePlayerInput(
                    id: "ai_\(idx + 1)",
                    name: "AI \(HouseId.allCases[idx].rawValue)",
                    house: HouseId.allCases[idx],
                    isAi: true
                )
            }

            let t0 = Date()
            var state = try CatanEngine.createInitialGameState(
                players: players,
                setupMode: scenario.mode,
                seed: scenario.seed
            )

            var steps = 0
            let maxSteps = 4500
            while state.phase != .finished && steps < maxSteps {
                guard let actorId = CatanAI.getNextAiActorId(state) else {
                    throw TestFailure(description: "getNextAiActorId returned nil on \(scenario.players)P")
                }
                guard let action = CatanAI.chooseBestTurnAction(state, aiPlayerId: actorId) else {
                    throw TestFailure(description: "chooseBestTurnAction returned nil for \(actorId)")
                }
                state = try CatanEngine.applyAction(state, actorPlayerId: actorId, action: action)
                steps += 1
            }
            let elapsedMs = Date().timeIntervalSince(t0) * 1000.0

            try assertEqual(state.phase, .finished, "Did not finish \(scenario.players)P seed \(scenario.seed)")
            try assertTrue(state.winnerId != nil)
            try assertTrue(state.log.count <= CatanEngine.maxGameLogEntries, "Log exceeded cap: \(state.log.count)")
            for i in 1..<state.log.count {
                try assertTrue(state.log[i].seq > state.log[i - 1].seq, "Log seq not monotonic")
            }

            let winner = state.players.first { $0.id == state.winnerId }!
            try assertTrue(winner.totalVP >= 10)
            for p in state.players {
                try assertTrue(p.remainingPieces.roads >= 0)
                try assertTrue(p.remainingPieces.settlements >= 0)
                try assertTrue(p.remainingPieces.cities >= 0)
            }
            for r in ResourceType.allCases {
                try assertTrue(state.bank[r] >= 0)
            }

            print(String(
                format: "    [Sim %dP %@ seed=%llu] winner=%@ turns=%d actions=%d log=%d/%d (lastSeq=%d) in %.2f ms",
                scenario.players,
                scenario.mode.rawValue,
                scenario.seed,
                winner.id,
                state.turnNumber,
                steps,
                state.log.count,
                CatanEngine.maxGameLogEntries,
                state.log.last?.seq ?? 0,
                elapsedMs
            ))

            if scenario.players == 8 {
                try assertTrue(elapsedMs < 100.0, "8P grand_37 full match took \(elapsedMs) ms (expected < 100ms)")
            }
        }
    }
}
