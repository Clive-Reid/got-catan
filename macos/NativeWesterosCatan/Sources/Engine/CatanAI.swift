import Foundation

// ============================================================================
// Pure Swift Strategic AI Great House Lords (`CatanAI`)
// - Evaluates vertex pip yields, 5-resource complementarity, and harbor synergy
// - Zero-allocation hypothetical road scoring via `LongestRoadSolver.computeLongestRoadLength(..., extraEdgeId:)`
// - Pre-roll Knight play when robbed, leader-targeting Night King placement, fair bank-accounting Monopoly
// - Smart 7-roll discard preserving City/Settlement combos & smart Domestic/Maritime trade logic
// - Handles 5-8 player Special Building Phase cleanly
// ============================================================================

public enum CatanAI {
    private static let resourceBaseWeight: [ResourceType: Double] = [
        .ore: 1.18,
        .grain: 1.16,
        .brick: 1.10,
        .lumber: 1.08,
        .wool: 0.98,
    ]

    private static func weight(for resource: ResourceType) -> Double {
        resourceBaseWeight[resource] ?? 1.0
    }

    // MARK: Next AI Actor Scheduling

    /// Returns the next AI `playerId` that must act right now (out-of-turn 7-roll discards,
    /// 5-8p Special Building Phase, incoming open domestic trades, or regular AI turn), or `nil`.
    public static func getNextAiActorId(_ state: GameState) -> String? {
        guard state.phase != .lobby && state.phase != .finished else { return nil }

        // 1. Out-of-turn 7-roll discards
        if state.phase == .playing && state.subPhase == .discardOnSeven {
            for p in state.players where p.isAi && (state.pendingDiscardByPlayerId[p.id] ?? 0) > 0 {
                return p.id
            }
            return nil
        }

        // 2. 5-8 Player Special Building Phase
        if state.phase == .playing && state.subPhase == .specialBuild {
            guard let sbId = state.specialBuildPlayerId,
                  let sbPlayer = state.players.first(where: { $0.id == sbId }) else {
                return nil
            }
            return sbPlayer.isAi ? sbPlayer.id : nil
        }

        // 3. Incoming open Domestic Trade awaiting AI responses
        if state.phase == .playing,
           state.subPhase == .mainActions,
           let trade = state.activeTrade,
           trade.status == .open {
            for p in state.players {
                if !p.isAi || p.id == trade.fromPlayerId { continue }
                if let target = trade.targetPlayerId, target != p.id { continue }
                if !trade.acceptedBy.contains(p.id) && !trade.declinedBy.contains(p.id) {
                    return p.id
                }
            }
        }

        // 4. Active turn owner
        if let active = state.players.first(where: { $0.id == state.activePlayerId }), active.isAi {
            return active.id
        }
        return nil
    }

    // MARK: Evaluation Helpers

    private static func playerResourcePips(
        _ state: GameState,
        playerId: String,
        topology: BoardTopology
    ) -> ResourceCountMap {
        var pips = ResourceCountMap.zero
        for vNode in topology.vertices {
            guard let b = state.vertices[vNode.id]?.building, b.ownerId == playerId else { continue }
            let mult = b.type == .city ? 2 : 1
            for hexId in vNode.adjacentHexIds {
                if let tile = state.hexes[hexId], let r = tile.resource, !tile.hasRobber {
                    pips[r] += tile.pips * mult
                }
            }
        }
        return pips
    }

    private static func buildHarborByIdMap(_ harbors: [HarborSite]) -> [String: HarborSite] {
        var map: [String: HarborSite] = [:]
        map.reserveCapacity(harbors.count)
        for h in harbors { map[h.id] = h }
        return map
    }

    private static func evaluateSettlementVertex(
        _ state: GameState,
        vertexId: String,
        existingPips: ResourceCountMap,
        topology: BoardTopology,
        harborById: [String: HarborSite]
    ) -> Double {
        guard let vNode = topology.vertexById[vertexId] else { return -1000.0 }

        var score = 0.0
        var seen: Set<ResourceType> = []

        for hexId in vNode.adjacentHexIds {
            guard let tile = state.hexes[hexId], let r = tile.resource else { continue }
            let w = weight(for: r)
            score += Double(tile.pips) * w

            if !seen.contains(r) {
                seen.insert(r)
                score += 1.4
            } else {
                score -= 0.5
            }

            if existingPips[r] == 0 {
                score += 3.2 * w
            } else if existingPips[r] <= 2 {
                score += 1.2
            }
        }

        if (seen.contains(.lumber) || existingPips.lumber > 0) &&
           (seen.contains(.brick) || existingPips.brick > 0) {
            score += 1.2
        }
        if (seen.contains(.ore) || existingPips.ore > 0) &&
           (seen.contains(.grain) || existingPips.grain > 0) {
            score += 1.5
        }

        if let hId = vNode.harborId, let harbor = harborById[hId] {
            if harbor.type == .generic {
                score += 2.2
            } else if let spec = harbor.type.specificResource {
                var totalResPips = existingPips[spec]
                for hid in vNode.adjacentHexIds {
                    if let t = state.hexes[hid], t.resource == spec {
                        totalResPips += t.pips
                    }
                }
                score += 1.4 + Double(totalResPips) * 0.55
            }
        }
        return score
    }

    // MARK: Public Strategic Building Blocks

    public static func chooseBestSetupVertex(
        _ state: GameState,
        playerId: String,
        topology customTopology: BoardTopology? = nil,
        rng: inout SeededRNG
    ) -> String? {
        let topo = customTopology ?? CatanEngine.topology(for: state)
        let valid = CatanEngine.validSetupSettlementVertices(state, topology: topo)
        guard !valid.isEmpty else { return nil }
        let existingPips = playerResourcePips(state, playerId: playerId, topology: topo)
        let harborById = buildHarborByIdMap(state.harbors)

        var bestVid = valid[0]
        var bestScore = -Double.infinity
        for vid in valid {
            let score = evaluateSettlementVertex(
                state,
                vertexId: vid,
                existingPips: existingPips,
                topology: topo,
                harborById: harborById
            ) + rng.nextUnitDouble() * 0.2
            if score > bestScore {
                bestScore = score
                bestVid = vid
            }
        }
        return bestVid
    }

    public static func chooseBestRoad(
        _ state: GameState,
        playerId: String,
        candidateEdgeIds: [String],
        topology customTopology: BoardTopology? = nil,
        rng: inout SeededRNG
    ) -> (edgeId: String, score: Double)? {
        guard !candidateEdgeIds.isEmpty,
              let player = state.players.first(where: { $0.id == playerId }) else {
            return nil
        }
        let topo = customTopology ?? CatanEngine.topology(for: state)
        let existingPips = playerResourcePips(state, playerId: playerId, topology: topo)
        let harborById = buildHarborByIdMap(state.harbors)
        return pickBestRoadEdge(
            state: state,
            player: player,
            candidateEdgeIds: candidateEdgeIds,
            existingPips: existingPips,
            topology: topo,
            rng: &rng,
            harborById: harborById
        )
    }

    private static func pickBestRoadEdge(
        state: GameState,
        player: PlayerState,
        candidateEdgeIds: [String],
        existingPips: ResourceCountMap,
        topology: BoardTopology,
        rng: inout SeededRNG,
        harborById: [String: HarborSite]
    ) -> (edgeId: String, score: Double)? {
        guard !candidateEdgeIds.isEmpty else { return nil }

        let currentNetworkSites = Set(
            CatanEngine.validNetworkSettlementVertices(state, playerId: player.id, topology: topology)
        )
        var maxRivalRoad = 0
        for p in state.players where p.id != player.id {
            if p.longestRoadLength > maxRivalRoad { maxRivalRoad = p.longestRoadLength }
        }

        var bestEdgeId = candidateEdgeIds[0]
        var bestScore = -Double.infinity

        for edgeId in candidateEdgeIds {
            var score = rng.nextUnitDouble() * 0.15
            guard let edgeNode = topology.edgeById[edgeId] else { continue }

            let newRoadLen = LongestRoadSolver.computeLongestRoadLength(
                playerId: player.id,
                vertices: state.vertices,
                edges: state.edges,
                topology: topology,
                extraEdgeId: edgeId
            )

            if newRoadLen > player.longestRoadLength {
                score += 2.0
                if newRoadLen >= CatanRules.minLongestRoad && newRoadLen > maxRivalRoad && !player.hasLongestRoad {
                    score += 14.0
                } else if player.hasLongestRoad && player.longestRoadLength <= maxRivalRoad + 1 {
                    score += 6.5
                }
            }

            for vid in edgeNode.vertexIds {
                let building = state.vertices[vid]?.building
                if let b = building, b.ownerId != player.id { continue }

                if !currentNetworkSites.contains(vid),
                   CatanEngine.isVertexRespectingDistanceRule(vid, vertices: state.vertices, topology: topology) {
                    let siteVal = evaluateSettlementVertex(
                        state,
                        vertexId: vid,
                        existingPips: existingPips,
                        topology: topology,
                        harborById: harborById
                    )
                    score += 8.0 + siteVal * 0.9
                }

                if building == nil, let vNode = topology.vertexById[vid] {
                    for nextEdgeId in vNode.incidentEdgeIds where nextEdgeId != edgeId {
                        if state.edges[nextEdgeId]?.road != nil { continue }
                        guard let nextEdge = topology.edgeById[nextEdgeId] else { continue }
                        let farVid = nextEdge.vertexIds[0] == vid ? nextEdge.vertexIds[1] : nextEdge.vertexIds[0]
                        if !currentNetworkSites.contains(farVid),
                           CatanEngine.isVertexRespectingDistanceRule(farVid, vertices: state.vertices, topology: topology) {
                            let farVal = evaluateSettlementVertex(
                                state,
                                vertexId: farVid,
                                existingPips: existingPips,
                                topology: topology,
                                harborById: harborById
                            )
                            score += 2.5 + farVal * 0.45
                        }
                    }
                }
            }

            if score > bestScore {
                bestScore = score
                bestEdgeId = edgeId
            }
        }
        return (bestEdgeId, bestScore)
    }

    public static func chooseSmartDiscard(
        resources: ResourceCountMap,
        discardCount: Int,
        player: PlayerState? = nil
    ) -> ResourceCountMap {
        var hand = resources
        var discarded = ResourceCountMap.zero
        guard discardCount > 0 else { return discarded }

        var protected = ResourceCountMap.zero
        let canTryCity = player == nil || (player?.remainingPieces.cities ?? 0) > 0
        let canTrySettle = player == nil || (player?.remainingPieces.settlements ?? 0) > 0

        let settleVariety =
            (hand.lumber > 0 ? 1 : 0) +
            (hand.brick > 0 ? 1 : 0) +
            (hand.wool > 0 ? 1 : 0) +
            (hand.grain > 0 ? 1 : 0)

        if canTryCity && hand.ore >= 2 && hand.grain >= 1 {
            protected.ore = min(hand.ore, 3)
            protected.grain = min(hand.grain, 2)
        } else if canTrySettle && settleVariety >= 3 {
            protected.lumber = min(hand.lumber, 1)
            protected.brick = min(hand.brick, 1)
            protected.wool = min(hand.wool, 1)
            protected.grain = min(hand.grain, 1)
        } else if hand.ore >= 1 && hand.grain >= 1 && hand.wool >= 1 {
            protected.ore = 1
            protected.grain = 1
            protected.wool = 1
        } else {
            protected.lumber = min(hand.lumber, 1)
            protected.brick = min(hand.brick, 1)
        }

        var remaining = discardCount
        while remaining > 0 {
            var bestDrop: ResourceType?
            var bestDropScore = -Double.infinity
            for r in ResourceType.allCases where hand[r] > 0 {
                let surplus = hand[r] - protected[r]
                let dropScore =
                    (surplus > 0 ? 100.0 + Double(surplus) * 10.0 : 0.0) +
                    Double(hand[r]) * 4.0 -
                    weight(for: r) * 3.0
                if dropScore > bestDropScore {
                    bestDropScore = dropScore
                    bestDrop = r
                }
            }
            guard let drop = bestDrop else { break }
            hand[drop] -= 1
            discarded[drop] += 1
            remaining -= 1
        }
        return discarded
    }

    private static func findHelpfulMaritimeTradeForCost(
        state: GameState,
        hand: ResourceCountMap,
        cost: ResourceCountMap,
        rates: [ResourceType: Int]
    ) -> (give: ResourceType, want: ResourceType, rate: Int)? {
        var missing: [ResourceType] = []
        for r in ResourceType.allCases {
            let deficit = cost[r] - hand[r]
            if deficit > 0 {
                for _ in 0..<deficit { missing.append(r) }
            }
        }
        guard !missing.isEmpty && missing.count <= 2 else { return nil }
        guard let wantResource = missing.first(where: { state.bank[$0] > 0 }) else { return nil }

        var bestGive: ResourceType?
        var bestScore = -Double.infinity
        for r in ResourceType.allCases where r != wantResource {
            let rate = rates[r] ?? 4
            let usableSurplus = hand[r] - cost[r]
            if usableSurplus >= rate {
                if missing.count == 1 || usableSurplus >= rate * 2 {
                    let score = Double(usableSurplus - rate + (4 - rate) * 2)
                    if score > bestScore {
                        bestScore = score
                        bestGive = r
                    }
                }
            }
        }
        guard let give = bestGive else { return nil }
        return (give, wantResource, rates[give] ?? 4)
    }

    // MARK: Primary AI Decision Entrypoint

    public static func chooseAiAction(
        _ state: GameState,
        aiPlayerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> ClientAction? {
        chooseBestTurnAction(state, aiPlayerId: aiPlayerId, topology: customTopology)
    }

    public static func chooseBestTurnAction(
        _ state: GameState,
        aiPlayerId: String,
        topology customTopology: BoardTopology? = nil
    ) -> ClientAction? {
        guard state.phase != .lobby && state.phase != .finished,
              let player = state.players.first(where: { $0.id == aiPlayerId }) else {
            return nil
        }

        let topo = customTopology ?? CatanEngine.topology(for: state)
        let harborById = buildHarborByIdMap(state.harbors)
        let lastSeq = UInt64(CatanEngine.lastLogSeq(in: state))
        var rng = SeededRNG(
            seed: state.seed
                ^ ((lastSeq + 7) &* 0x85EB_CA6B_C2B2_AE35)
                ^ UInt64((player.seatIndex + 1) * 97)
        )

        // 1. Out-of-turn 7-roll discard
        if state.phase == .playing && state.subPhase == .discardOnSeven {
            let mustDiscard = state.pendingDiscardByPlayerId[aiPlayerId] ?? 0
            guard mustDiscard > 0 else { return nil }
            return .discardResources(
                resources: chooseSmartDiscard(resources: player.resources, discardCount: mustDiscard, player: player)
            )
        }

        // 2. Incoming Domestic Trade Response
        if state.phase == .playing,
           state.subPhase == .mainActions,
           let offer = state.activeTrade,
           offer.status == .open,
           offer.fromPlayerId != aiPlayerId {
            if let target = offer.targetPlayerId, target != aiPlayerId { return nil }
            if offer.acceptedBy.contains(aiPlayerId) || offer.declinedBy.contains(aiPlayerId) { return nil }

            guard player.resources.canAfford(offer.want) else {
                return .respondTrade(accept: false, tradeId: offer.id)
            }
            if let proposer = state.players.first(where: { $0.id == offer.fromPlayerId }),
               proposer.publicVP >= 8 {
                return .respondTrade(accept: false, tradeId: offer.id)
            }

            let ownPips = playerResourcePips(state, playerId: aiPlayerId, topology: topo)
            var afterHand = player.resources
            var netUtility = 0.0
            for r in ResourceType.allCases {
                let gained = offer.give[r]
                let lost = offer.want[r]
                afterHand[r] = afterHand[r] + gained - lost

                let scarcityBoost = ownPips[r] == 0 ? 1.55 : (ownPips[r] <= 2 ? 1.2 : 1.0)
                let surplusDiscount = player.resources[r] >= 3 ? 0.78 : 1.0
                netUtility +=
                    Double(gained) * weight(for: r) * scarcityBoost -
                    Double(lost) * weight(for: r) * surplusDiscount
            }

            let hadCity = player.resources.canAfford(CatanRules.buildingCosts[.city]!)
            let getsCity = afterHand.canAfford(CatanRules.buildingCosts[.city]!)
            let hadSettle = player.resources.canAfford(CatanRules.buildingCosts[.settlement]!)
            let getsSettle = afterHand.canAfford(CatanRules.buildingCosts[.settlement]!)

            if !hadCity && getsCity && player.remainingPieces.cities > 0 { netUtility += 3.0 }
            if !hadSettle && getsSettle && player.remainingPieces.settlements > 0 { netUtility += 2.6 }
            if (hadCity && !getsCity) || (hadSettle && !getsSettle) { netUtility -= 3.5 }

            return .respondTrade(accept: netUtility >= 0.35, tradeId: offer.id)
        }

        // 3. Setup Snake Draft
        if state.phase == .setupRound1 || state.phase == .setupRound2 {
            guard state.activePlayerId == aiPlayerId else { return nil }
            let existingPips = playerResourcePips(state, playerId: aiPlayerId, topology: topo)

            if state.setupStep == .settlement {
                guard let bestVid = chooseBestSetupVertex(state, playerId: aiPlayerId, topology: topo, rng: &rng) else {
                    return nil
                }
                return .buildSettlement(vertexId: bestVid)
            }
            if state.setupStep == .road {
                let validRoads = CatanEngine.validSetupRoadEdges(state, topology: topo)
                guard !validRoads.isEmpty, let anchorVid = state.lastPlacedSettlementVertexId else { return nil }
                var bestEdgeId = validRoads[0]
                var bestScore = -Double.infinity
                for eid in validRoads {
                    guard let eNode = topo.edgeById[eid] else { continue }
                    let outVid = eNode.vertexIds[0] == anchorVid ? eNode.vertexIds[1] : eNode.vertexIds[0]
                    var score = rng.nextUnitDouble() * 0.2
                    if let outNode = topo.vertexById[outVid] {
                        for candVid in outNode.adjacentVertexIds where candVid != anchorVid {
                            if CatanEngine.isVertexRespectingDistanceRule(candVid, vertices: state.vertices, topology: topo) {
                                let vScore = evaluateSettlementVertex(
                                    state,
                                    vertexId: candVid,
                                    existingPips: existingPips,
                                    topology: topo,
                                    harborById: harborById
                                ) + rng.nextUnitDouble() * 0.2
                                if vScore > score { score = vScore }
                            }
                        }
                    }
                    if score > bestScore {
                        bestScore = score
                        bestEdgeId = eid
                    }
                }
                return .buildRoad(edgeId: bestEdgeId)
            }
            return nil
        }

        // 4. 5-8 Player Special Building Phase
        if state.subPhase == .specialBuild {
            guard state.specialBuildPlayerId == aiPlayerId else { return nil }
            let valid = CatanEngine.computeValidPlacements(state, forPlayerId: aiPlayerId, topology: topo)
            let existingPips = playerResourcePips(state, playerId: aiPlayerId, topology: topo)

            if let bestSettle = valid.settlementVertexIds.max(by: {
                evaluateSettlementVertex(state, vertexId: $0, existingPips: existingPips, topology: topo, harborById: harborById) <
                evaluateSettlementVertex(state, vertexId: $1, existingPips: existingPips, topology: topo, harborById: harborById)
            }) {
                return .buildSettlement(vertexId: bestSettle)
            }

            if let bestCity = valid.cityVertexIds.max(by: {
                evaluateSettlementVertex(state, vertexId: $0, existingPips: existingPips, topology: topo, harborById: harborById) <
                evaluateSettlementVertex(state, vertexId: $1, existingPips: existingPips, topology: topo, harborById: harborById)
            }) {
                return .buildCity(vertexId: bestCity)
            }

            let openSites = CatanEngine.validNetworkSettlementVertices(state, playerId: aiPlayerId, topology: topo)
            if !valid.roadEdgeIds.isEmpty,
               (openSites.isEmpty || player.resources.total > 7),
               player.remainingPieces.settlements > 0,
               let bestRoad = pickBestRoadEdge(
                   state: state,
                   player: player,
                   candidateEdgeIds: valid.roadEdgeIds,
                   existingPips: existingPips,
                   topology: topo,
                   rng: &rng,
                   harborById: harborById
               ),
               bestRoad.score > 2.5 {
                return .buildRoad(edgeId: bestRoad.edgeId)
            }

            if valid.canBuyDevCard && (player.resources.total > 6 || player.resources.ore < 2) {
                return .buyDevCard
            }
            return .endSpecialBuild
        }

        // Regular turn phases require activePlayerId == aiPlayerId
        guard state.activePlayerId == aiPlayerId else { return nil }
        let valid = CatanEngine.computeValidPlacements(state, forPlayerId: aiPlayerId, topology: topo)
        let existingPips = playerResourcePips(state, playerId: aiPlayerId, topology: topo)

        // 5. Pre-Roll: play Knight before rolling if Night King blocks own stronghold!
        if state.subPhase == .preRoll {
            if valid.playableDevCards.contains(.knight) {
                let robberBlocksSelf = topo.hexById[state.robberHexId]?.vertexIds.contains {
                    state.vertices[$0]?.building?.ownerId == aiPlayerId
                } ?? false
                if robberBlocksSelf || player.playedKnights == 2 {
                    return .playKnight()
                }
            }
            return .rollDice
        }

        // 6. Move Night King Robber: target leading rival's highest-pip non-self hex
        if state.subPhase == .moveRobber {
            guard !valid.robberHexIds.isEmpty else { return nil }
            var bestHexId = valid.robberHexIds[0]
            var bestScore = -Double.infinity

            for hexId in valid.robberHexIds {
                guard let tile = state.hexes[hexId], let hexNode = topo.hexById[hexId] else { continue }
                var score = rng.nextUnitDouble() * 0.2
                var touchesSelf = false
                var hasStealableRival = false

                for vid in hexNode.vertexIds {
                    guard let b = state.vertices[vid]?.building else { continue }
                    if b.ownerId == aiPlayerId {
                        touchesSelf = true
                        score -= 500.0 * (b.type == .city ? 2.0 : 1.0)
                    } else if let rival = state.players.first(where: { $0.id == b.ownerId }) {
                        let mult = b.type == .city ? 2.0 : 1.0
                        let leaderWeight = 1.0 + Double(rival.publicVP) * 0.5 + (rival.publicVP >= 7 ? 5.0 : 0.0)
                        score += Double(tile.pips) * mult * leaderWeight
                        if rival.resources.total > 0 { hasStealableRival = true }
                    }
                }
                if !touchesSelf && hasStealableRival { score += 5.0 }
                if tile.terrain == .desert { score -= 8.0 }

                if score > bestScore {
                    bestScore = score
                    bestHexId = hexId
                }
            }
            return .moveRobber(hexId: bestHexId)
        }

        // 7. Steal Resource: target highest publicVP rival, then largest hand
        if state.subPhase == .stealResource {
            let bestVictim = valid.stealVictimIds
                .compactMap { id in state.players.first(where: { $0.id == id }) }
                .max { a, b in
                    if a.publicVP != b.publicVP { return a.publicVP < b.publicVP }
                    return a.resources.total < b.resources.total
                }
            return bestVictim.map { .stealFromPlayer(targetPlayerId: $0.id) }
        }

        // 8. Road Building Free Placement
        if state.subPhase == .roadBuilding1 || state.subPhase == .roadBuilding2 {
            return pickBestRoadEdge(
                state: state,
                player: player,
                candidateEdgeIds: valid.roadEdgeIds,
                existingPips: existingPips,
                topology: topo,
                rng: &rng,
                harborById: harborById
            ).map { .buildRoad(edgeId: $0.edgeId) }
        }

        // 9. Main Actions Phase
        if state.subPhase == .mainActions {
            // 9a. Resolve own open Domestic Trade
            if let trade = state.activeTrade, trade.fromPlayerId == aiPlayerId {
                if !trade.acceptedBy.isEmpty {
                    let bestPartner = trade.acceptedBy
                        .compactMap { id in state.players.first(where: { $0.id == id }) }
                        .min { $0.publicVP < $1.publicVP }
                    if let partner = bestPartner {
                        return .acceptTradePartner(partnerPlayerId: partner.id, tradeId: trade.id)
                    }
                }
                let eligibleRivals = state.players.filter {
                    $0.id != aiPlayerId && (trade.targetPlayerId == nil || trade.targetPlayerId == $0.id)
                }
                if eligibleRivals.allSatisfy({ trade.declinedBy.contains($0.id) }) {
                    return .cancelTrade(tradeId: trade.id)
                }
                return nil
            }

            // 9b. Play high-impact Development Cards
            if valid.playableDevCards.contains(.roadBuilding) {
                return .playRoadBuilding()
            }

            if valid.playableDevCards.contains(.yearOfPlenty) {
                var goals: [ResourceCountMap] = []
                if player.remainingPieces.cities > 0 &&
                   !CatanEngine.validCityVertices(state, playerId: aiPlayerId).isEmpty {
                    goals.append(CatanRules.buildingCosts[.city]!)
                }
                if player.remainingPieces.settlements > 0 &&
                   !CatanEngine.validNetworkSettlementVertices(state, playerId: aiPlayerId, topology: topo).isEmpty {
                    goals.append(CatanRules.buildingCosts[.settlement]!)
                }
                goals.append(CatanRules.buildingCosts[.devCard]!)
                goals.append(CatanRules.buildingCosts[.road]!)

                var chosen: [ResourceType]?
                for cost in goals {
                    var needed: [ResourceType] = []
                    for r in ResourceType.allCases {
                        let def = cost[r] - player.resources[r]
                        if def > 0 {
                            for _ in 0..<def { needed.append(r) }
                        }
                    }
                    if needed.count >= 1 && needed.count <= 2 {
                        let r1 = needed[0]
                        let r2 = needed.count == 2
                            ? needed[1]
                            : (ResourceType.allCases.first { state.bank[$0] > ($0 == r1 ? 1 : 0) } ?? r1)
                        let bankOk = r1 == r2
                            ? state.bank[r1] >= 2
                            : (state.bank[r1] >= 1 && state.bank[r2] >= 1)
                        if bankOk {
                            chosen = [r1, r2]
                            break
                        }
                    }
                }
                if chosen == nil {
                    let avail = ResourceType.allCases
                        .filter { state.bank[$0] > 0 }
                        .sorted { existingPips[$0] < existingPips[$1] }
                    if avail.count >= 2 {
                        chosen = [avail[0], avail[1]]
                    } else if avail.count == 1 && state.bank[avail[0]] >= 2 {
                        chosen = [avail[0], avail[0]]
                    }
                }
                if let chosen {
                    return .playYearOfPlenty(resources: chosen)
                }
            }

            if valid.playableDevCards.contains(.monopoly) {
                let bankCap = state.mapPreset.config.bankResourceCap
                var bestRes: ResourceType?
                var bestScore = 0.0
                for r in ResourceType.allCases {
                    let inRivals = max(0, bankCap - state.bank[r] - player.resources[r])
                    if inRivals >= 3 {
                        let score = Double(inRivals) * weight(for: r)
                        if score > bestScore {
                            bestScore = score
                            bestRes = r
                        }
                    }
                }
                if let bestRes {
                    return .playMonopoly(resource: bestRes)
                }
            }

            if valid.playableDevCards.contains(.knight) {
                return .playKnight()
            }

            // 9c. Build Settlement immediately
            if let bestSettle = valid.settlementVertexIds.max(by: {
                evaluateSettlementVertex(state, vertexId: $0, existingPips: existingPips, topology: topo, harborById: harborById) <
                evaluateSettlementVertex(state, vertexId: $1, existingPips: existingPips, topology: topo, harborById: harborById)
            }) {
                return .buildSettlement(vertexId: bestSettle)
            }

            // 9d. Upgrade highest-pip Settlement to City
            if let bestCity = valid.cityVertexIds.max(by: {
                evaluateSettlementVertex(state, vertexId: $0, existingPips: existingPips, topology: topo, harborById: harborById) <
                evaluateSettlementVertex(state, vertexId: $1, existingPips: existingPips, topology: topo, harborById: harborById)
            }) {
                return .buildCity(vertexId: bestCity)
            }

            // 9e. Expand Roads toward open Settlement sites or Longest Road
            let rawOpenSites = CatanEngine.validNetworkSettlementVertices(state, playerId: aiPlayerId, topology: topo)
            if !valid.roadEdgeIds.isEmpty,
               let bestRoad = pickBestRoadEdge(
                   state: state,
                   player: player,
                   candidateEdgeIds: valid.roadEdgeIds,
                   existingPips: existingPips,
                   topology: topo,
                   rng: &rng,
                   harborById: harborById
               ) {
                let needsExpansion = rawOpenSites.isEmpty && player.remainingPieces.settlements > 0
                if needsExpansion || bestRoad.score >= 8.0 || player.resources.lumber >= 2 || player.resources.brick >= 2 {
                    return .buildRoad(edgeId: bestRoad.edgeId)
                }
            }

            // 9f. Buy Development Card (unless 4/5 toward imminent City)
            let rawCityVertices = CatanEngine.validCityVertices(state, playerId: aiPlayerId)
            let closeToCity = !rawCityVertices.isEmpty &&
                player.remainingPieces.cities > 0 &&
                (min(2, player.resources.grain) + min(3, player.resources.ore)) >= 4
            if valid.canBuyDevCard && (!closeToCity || player.resources.total > 7) {
                return .buyDevCard
            }

            // 9g. Smart Maritime / Harbor Trade toward concrete build targets
            var tradeTargets: [ResourceCountMap] = []
            if !rawOpenSites.isEmpty && player.remainingPieces.settlements > 0 {
                tradeTargets.append(CatanRules.buildingCosts[.settlement]!)
            }
            if !rawCityVertices.isEmpty && player.remainingPieces.cities > 0 {
                tradeTargets.append(CatanRules.buildingCosts[.city]!)
            }
            if rawOpenSites.isEmpty &&
               player.remainingPieces.settlements > 0 &&
               player.remainingPieces.roads > 0 &&
               !CatanEngine.validNetworkRoadEdges(state, playerId: aiPlayerId, topology: topo).isEmpty {
                tradeTargets.append(CatanRules.buildingCosts[.road]!)
            }
            if !state.devDeck.isEmpty {
                tradeTargets.append(CatanRules.buildingCosts[.devCard]!)
            }

            for cost in tradeTargets {
                if let mTrade = findHelpfulMaritimeTradeForCost(
                    state: state,
                    hand: player.resources,
                    cost: cost,
                    rates: valid.maritimeRates
                ) {
                    return .maritimeTrade(
                        giveResource: mTrade.give,
                        wantResource: mTrade.want,
                        giveAmount: mTrade.rate
                    )
                }
            }

            // Hand-overflow safety maritime trade when holding > 7 cards
            if player.resources.total > 7 {
                if let zeroRes = ResourceType.allCases
                    .filter({ player.resources[$0] == 0 && state.bank[$0] > 0 })
                    .max(by: { weight(for: $0) < weight(for: $1) }) {
                    for r in ResourceType.allCases where r != zeroRes {
                        let rate = valid.maritimeRates[r] ?? 4
                        if player.resources[r] >= rate + 1 {
                            return .maritimeTrade(giveResource: r, wantResource: zeroRes, giveAmount: rate)
                        }
                    }
                }
            }

            // 9h. Optional Domestic Trade Proposal (max 1/turn when human Lords are connected)
            let hasHumanRival = state.players.contains { !$0.isAi && $0.id != aiPlayerId && $0.connected }
            let alreadyProposed = state.log.contains {
                $0.turnNumber == state.turnNumber && $0.playerId == aiPlayerId && $0.key == "proposedTrade"
            }
            if hasHumanRival && !alreadyProposed, let primaryTarget = tradeTargets.first {
                let missingRes = ResourceType.allCases.filter { player.resources[$0] < primaryTarget[$0] }
                let totalDeficit = missingRes.reduce(0) { $0 + (primaryTarget[$1] - player.resources[$1]) }
                if totalDeficit == 1, let wantR = missingRes.first,
                   let giveR = ResourceType.allCases.first(where: { $0 != wantR && (player.resources[$0] - primaryTarget[$0]) >= 2 }) {
                    var giveMap = ResourceCountMap.zero
                    var wantMap = ResourceCountMap.zero
                    giveMap[giveR] = 1
                    wantMap[wantR] = 1
                    return .proposeTrade(give: giveMap, want: wantMap)
                }
            }

            // 9i. Any remaining worthwhile road expansion before ending turn
            if !valid.roadEdgeIds.isEmpty && player.remainingPieces.roads > 2,
               let bestRoad = pickBestRoadEdge(
                   state: state,
                   player: player,
                   candidateEdgeIds: valid.roadEdgeIds,
                   existingPips: existingPips,
                   topology: topo,
                   rng: &rng,
                   harborById: harborById
               ),
               bestRoad.score >= 3.5 {
                return .buildRoad(edgeId: bestRoad.edgeId)
            }

            return .endTurn
        }

        return nil
    }
}
