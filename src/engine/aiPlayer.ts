/**
 * Strategic AI Great House Lords (`chooseAiAction` & `getNextAiActorId`)
 * - Evaluates vertex pip yields, 5-resource complementarity, and harbor synergy during Snake Draft
 * - Upgrades high-pip Cities, expands Roads via BFS toward open settlement sites & Longest Road defense
 * - Plays pre-roll Knights when robbed, targets leading rival's highest-pip non-self hex with Night King
 * - Smart Year of Plenty, Monopoly (using public bank-circulation accounting, zero hand-peeking!), & Road Building
 * - Smart 7-roll discard preserving City/Settlement combos & smart acceptance/rejection of Domestic Trades
 * - Handles 5-8 player Special Building Phase cleanly
 */

import {
  ALL_RESOURCES,
  BoardTopology,
  BUILDING_COSTS,
  ClientAction,
  createEmptyResourceMap,
  GameState,
  HarborState,
  MAP_PRESET_CONFIGS,
  PlayerState,
  ResourceCountMap,
  ResourceType,
} from '../shared/types';
import { createSeededRng, RngFn } from './boardGenerator';
import { computeLongestRoadLength } from './longestRoad';
import {
  canAffordCost,
  computeValidPlacements,
  countTotalResources,
  getTopologyForState,
  getValidCityVertices,
  getValidNetworkRoadEdges,
  getValidNetworkSettlementVertices,
  isVertexRespectingDistanceRule,
} from './validMoves';

const RESOURCE_BASE_WEIGHT: Record<ResourceType, number> = {
  ore: 1.18,
  grain: 1.16,
  brick: 1.1,
  lumber: 1.08,
  wool: 0.98,
};

/**
 * Returns the next AI playerId that needs to dispatch an action right now
 * (handles out-of-turn 7-roll discards, incoming trade offers, 5-8p Special Build, and regular AI turns),
 * or `null` if the game is waiting on a human player or finished.
 */
export function getNextAiActorId(state: GameState): string | null {
  if (state.phase === 'lobby' || state.phase === 'finished') {
    return null;
  }

  // 1. Out-of-turn 7-roll discard
  if (state.phase === 'playing' && state.subPhase === 'discard_on_seven') {
    for (const p of state.players) {
      if (p.isAi && (state.pendingDiscardByPlayerId[p.id] ?? 0) > 0) {
        return p.id;
      }
    }
    return null;
  }

  // 2. 5-8 Player Special Building Phase
  if (state.phase === 'playing' && state.subPhase === 'special_build') {
    if (!state.specialBuildPlayerId) return null;
    const sbPlayer = state.players.find(
      (p) => p.id === state.specialBuildPlayerId
    );
    return sbPlayer?.isAi ? sbPlayer.id : null;
  }

  // 3. Open Domestic Trade Offer awaiting AI responses
  if (
    state.phase === 'playing' &&
    state.subPhase === 'main_actions' &&
    state.activeTrade &&
    state.activeTrade.status === 'open'
  ) {
    const trade = state.activeTrade;
    for (const p of state.players) {
      if (!p.isAi || p.id === trade.fromPlayerId) continue;
      if (trade.targetPlayerId && trade.targetPlayerId !== p.id) continue;
      if (
        !trade.acceptedBy.includes(p.id) &&
        !trade.declinedBy.includes(p.id)
      ) {
        return p.id;
      }
    }
  }

  // 4. Active turn owner
  const active = state.players.find((p) => p.id === state.activePlayerId);
  return active?.isAi ? active.id : null;
}

/**
 * Computes a player's expected pip production per resource across all owned Settlements (1x) and Cities (2x).
 */
function getPlayerResourcePips(
  state: GameState,
  playerId: string,
  topology: BoardTopology
): ResourceCountMap {
  const pips = createEmptyResourceMap();
  for (const vNode of topology.vertices) {
    const b = state.vertices[vNode.id]?.building;
    if (!b || b.ownerId !== playerId) continue;
    const mult = b.type === 'city' ? 2 : 1;
    for (const hexId of vNode.adjacentHexIds) {
      const tile = state.hexes[hexId];
      if (tile && tile.resource && !tile.hasRobber) {
        pips[tile.resource] += tile.pips * mult;
      }
    }
  }
  return pips;
}

function buildHarborByIdMap(
  harbors: readonly HarborState[]
): Record<string, HarborState> {
  const map: Record<string, HarborState> = {};
  for (let i = 0; i < harbors.length; i++) {
    map[harbors[i].id] = harbors[i];
  }
  return map;
}

/**
 * Evaluates intrinsic vertex quality (pips, resource diversity, complementarity with existing pips, & harbors).
 */
function evaluateSettlementVertex(
  state: GameState,
  playerId: string,
  vertexId: string,
  existingPips: ResourceCountMap,
  topology: BoardTopology,
  harborById?: Record<string, HarborState>
): number {
  const vNode = topology.vertexById[vertexId];
  if (!vNode) return -1000;

  let score = 0;
  const seenOnVertex = new Set<ResourceType>();

  for (const hexId of vNode.adjacentHexIds) {
    const tile = state.hexes[hexId];
    if (!tile || !tile.resource) continue;

    const r = tile.resource;
    const baseVal = tile.pips * RESOURCE_BASE_WEIGHT[r];
    score += baseVal;

    if (!seenOnVertex.has(r)) {
      seenOnVertex.add(r);
      score += 1.4;
    } else {
      score -= 0.5;
    }

    // Big complementarity bonus for resources the player does NOT currently produce!
    if (existingPips[r] === 0) {
      score += 3.2 * RESOURCE_BASE_WEIGHT[r];
    } else if (existingPips[r] <= 2) {
      score += 1.2;
    }
  }

  // Road + Brick or Ore + Grain natural synergy
  if (
    (seenOnVertex.has('lumber') || existingPips.lumber > 0) &&
    (seenOnVertex.has('brick') || existingPips.brick > 0)
  ) {
    score += 1.2;
  }
  if (
    (seenOnVertex.has('ore') || existingPips.ore > 0) &&
    (seenOnVertex.has('grain') || existingPips.grain > 0)
  ) {
    score += 1.5;
  }

  // Harbor synergy (O(1) lookup via prebuilt harborById map)
  if (vNode.harborId) {
    const harbor = harborById
      ? harborById[vNode.harborId]
      : state.harbors.find((h) => h.id === vNode.harborId);
    if (harbor) {
      if (harbor.type === 'generic') {
        score += 2.2;
      } else {
        const totalResPips =
          existingPips[harbor.type] +
          vNode.adjacentHexIds.reduce((acc, hid) => {
            const t = state.hexes[hid];
            return t?.resource === harbor.type ? acc + t.pips : acc;
          }, 0);
        score += 1.4 + totalResPips * 0.55;
      }
    }
  }

  return score;
}

/**
 * Smart 7-roll discard: protects the closest City, Settlement, Dev Card, or Road recipe in hand
 * while shedding surplus duplicates first.
 */
export function chooseSmartDiscard(
  resources: ResourceCountMap,
  discardCount: number,
  player?: PlayerState
): ResourceCountMap {
  const hand = { ...resources };
  const discarded = createEmptyResourceMap();
  if (discardCount <= 0) return discarded;

  // Choose highest-priority recipe to protect
  const protectedRecipe = createEmptyResourceMap();
  const canTryCity = !player || player.remainingPieces.cities > 0;
  const canTrySettlement = !player || player.remainingPieces.settlements > 0;

  if (canTryCity && hand.ore >= 2 && hand.grain >= 1) {
    protectedRecipe.ore = Math.min(hand.ore, 3);
    protectedRecipe.grain = Math.min(hand.grain, 2);
  } else if (
    canTrySettlement &&
    (hand.lumber > 0 ? 1 : 0) +
      (hand.brick > 0 ? 1 : 0) +
      (hand.wool > 0 ? 1 : 0) +
      (hand.grain > 0 ? 1 : 0) >=
      3
  ) {
    protectedRecipe.lumber = Math.min(hand.lumber, 1);
    protectedRecipe.brick = Math.min(hand.brick, 1);
    protectedRecipe.wool = Math.min(hand.wool, 1);
    protectedRecipe.grain = Math.min(hand.grain, 1);
  } else if (hand.ore >= 1 && hand.grain >= 1 && hand.wool >= 1) {
    protectedRecipe.ore = 1;
    protectedRecipe.grain = 1;
    protectedRecipe.wool = 1;
  } else {
    protectedRecipe.lumber = Math.min(hand.lumber, 1);
    protectedRecipe.brick = Math.min(hand.brick, 1);
  }

  let remaining = discardCount;
  while (remaining > 0) {
    let bestDrop: ResourceType | null = null;
    let bestDropScore = Number.NEGATIVE_INFINITY;

    for (const r of ALL_RESOURCES) {
      if (hand[r] <= 0) continue;
      const surplusAboveProtected = hand[r] - protectedRecipe[r];
      // Higher score = better candidate to discard
      const dropScore =
        (surplusAboveProtected > 0 ? 100 + surplusAboveProtected * 10 : 0) +
        hand[r] * 4 -
        RESOURCE_BASE_WEIGHT[r] * 3;
      if (dropScore > bestDropScore) {
        bestDropScore = dropScore;
        bestDrop = r;
      }
    }

    if (!bestDrop) break;
    hand[bestDrop] -= 1;
    discarded[bestDrop] += 1;
    remaining -= 1;
  }

  return discarded;
}

/**
 * Evaluates all valid road placements for `playerId` by scoring:
 * 1. Reaching a high-pip distance-rule-legal settlement vertex in 1 or 2 hops
 * 2. Extending `longestRoadLength` to claim or defend Longest Road (+2 VP)
 */
function pickBestRoadEdge(
  state: GameState,
  player: PlayerState,
  candidateEdgeIds: string[],
  existingPips: ResourceCountMap,
  topology: BoardTopology,
  rng: RngFn,
  harborById: Record<string, HarborState>
): { edgeId: string; score: number } | null {
  if (candidateEdgeIds.length === 0) return null;

  const currentNetworkSites = new Set(
    getValidNetworkSettlementVertices(state, player.id, topology)
  );
  const maxRivalRoad = state.players.reduce(
    (mx, p) => (p.id !== player.id ? Math.max(mx, p.longestRoadLength) : mx),
    0
  );

  let bestEdgeId = candidateEdgeIds[0];
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const edgeId of candidateEdgeIds) {
    let score = rng() * 0.15;
    const edgeNode = topology.edgeById[edgeId];

    // Zero-allocation simulation of adding `edgeId` to measure Longest Road gain
    const newRoadLen = computeLongestRoadLength(
      player.id,
      state.vertices,
      state.edges,
      topology,
      edgeId
    );

    if (newRoadLen > player.longestRoadLength) {
      score += 2.0;
      if (newRoadLen >= 5 && newRoadLen > maxRivalRoad && !player.hasLongestRoad) {
        score += 14.0; // Claims Longest Road +2 VP!
      } else if (player.hasLongestRoad && player.longestRoadLength <= maxRivalRoad + 1) {
        score += 6.5; // Defends Longest Road!
      }
    }

    // Check endpoints and 1-hop neighbors for open Distance-Rule-legal settlement spots
    for (const vid of edgeNode.vertexIds) {
      const building = state.vertices[vid]?.building;
      if (building && building.ownerId !== player.id) continue;

      if (
        !currentNetworkSites.has(vid) &&
        isVertexRespectingDistanceRule(vid, state.vertices, topology)
      ) {
        const siteVal = evaluateSettlementVertex(
          state,
          player.id,
          vid,
          existingPips,
          topology,
          harborById
        );
        score += 8.0 + siteVal * 0.9;
      }

      // Check 1 additional edge outward from `vid`
      const vNode = topology.vertexById[vid];
      if (!building && vNode) {
        for (const nextEdgeId of vNode.incidentEdgeIds) {
          if (nextEdgeId === edgeId) continue;
          if (state.edges[nextEdgeId]?.road !== null) continue;
          const nextEdge = topology.edgeById[nextEdgeId];
          const farVid =
            nextEdge.vertexIds[0] === vid
              ? nextEdge.vertexIds[1]
              : nextEdge.vertexIds[0];
          if (
            !currentNetworkSites.has(farVid) &&
            isVertexRespectingDistanceRule(farVid, state.vertices, topology)
          ) {
            const farVal = evaluateSettlementVertex(
              state,
              player.id,
              farVid,
              existingPips,
              topology,
              harborById
            );
            score += 2.5 + farVal * 0.45;
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEdgeId = edgeId;
    }
  }

  return { edgeId: bestEdgeId, score: bestScore };
}

/**
 * Computes how many cards short `hand` is of `cost` and checks if a single maritime trade
 * strictly reduces the deficit without consuming resources required by `cost`.
 */
function findHelpfulMaritimeTradeForCost(
  state: GameState,
  hand: ResourceCountMap,
  cost: ResourceCountMap,
  rates: Record<ResourceType, 2 | 3 | 4>
): { giveResource: ResourceType; wantResource: ResourceType; rate: 2 | 3 | 4 } | null {
  const missing: ResourceType[] = [];
  for (const r of ALL_RESOURCES) {
    const deficit = (cost[r] ?? 0) - hand[r];
    for (let i = 0; i < deficit; i++) {
      missing.push(r);
    }
  }
  if (missing.length === 0 || missing.length > 2) {
    return null;
  }

  const wantResource = missing.find((r) => state.bank[r] > 0);
  if (!wantResource) return null;

  let bestGive: ResourceType | null = null;
  let bestSurplusScore = Number.NEGATIVE_INFINITY;

  for (const r of ALL_RESOURCES) {
    if (r === wantResource) continue;
    const rate = rates[r];
    const usableSurplus = hand[r] - (cost[r] ?? 0);
    if (usableSurplus >= rate) {
      // Check whether 1 or 2 trades can realistically complete or reach 1-away from the target
      if (missing.length === 1 || usableSurplus >= rate * 2) {
        const score = usableSurplus - rate + (4 - rate) * 2;
        if (score > bestSurplusScore) {
          bestSurplusScore = score;
          bestGive = r;
        }
      }
    }
  }

  if (!bestGive) return null;
  return {
    giveResource: bestGive,
    wantResource,
    rate: rates[bestGive],
  };
}

export interface AiDecisionOptions {
  rng?: RngFn;
  topology?: BoardTopology;
}

/**
 * Selects the next strategic `ClientAction` for `aiPlayerId`, or `null` if `aiPlayerId` has no legal move right now.
 */
export function chooseAiAction(
  state: GameState,
  aiPlayerId: string,
  options: AiDecisionOptions = {}
): ClientAction | null {
  if (state.phase === 'lobby' || state.phase === 'finished') {
    return null;
  }

  const player = state.players.find((p) => p.id === aiPlayerId);
  if (!player) return null;

  const topology = options.topology ?? getTopologyForState(state);
  const harborById = buildHarborByIdMap(state.harbors);
  const lastLogSeq =
    state.log.length > 0 ? state.log[state.log.length - 1].seq : 0;
  const rng: RngFn =
    options.rng ??
    createSeededRng(
      (state.seed ^
        Math.imul(lastLogSeq + 7, 0x85ebca6b) ^
        (player.seatIndex + 1) * 97) >>>
        0
    );

  // 1. Out-of-turn 7-roll Discard
  if (state.phase === 'playing' && state.subPhase === 'discard_on_seven') {
    const mustDiscard = state.pendingDiscardByPlayerId[aiPlayerId] ?? 0;
    if (mustDiscard <= 0) return null;
    return {
      type: 'discard_resources',
      resources: chooseSmartDiscard(player.resources, mustDiscard, player),
    };
  }

  // 2. Out-of-turn Incoming Domestic Trade Response
  if (
    state.phase === 'playing' &&
    state.subPhase === 'main_actions' &&
    state.activeTrade &&
    state.activeTrade.status === 'open' &&
    state.activeTrade.fromPlayerId !== aiPlayerId
  ) {
    const offer = state.activeTrade;
    if (offer.targetPlayerId && offer.targetPlayerId !== aiPlayerId) {
      return null;
    }
    if (
      offer.acceptedBy.includes(aiPlayerId) ||
      offer.declinedBy.includes(aiPlayerId)
    ) {
      return null;
    }

    if (!canAffordCost(player.resources, offer.want)) {
      return { type: 'respond_trade', accept: false, tradeId: offer.id };
    }

    const proposer = state.players.find((p) => p.id === offer.fromPlayerId);
    // Never help a player at 8+ public VP cross the finish line!
    if (proposer && proposer.publicVP >= 8) {
      return { type: 'respond_trade', accept: false, tradeId: offer.id };
    }

    const ownPips = getPlayerResourcePips(state, aiPlayerId, topology);
    const afterHand: ResourceCountMap = { ...player.resources };
    let netUtility = 0;
    for (const r of ALL_RESOURCES) {
      const gained = offer.give[r];
      const lost = offer.want[r];
      afterHand[r] = afterHand[r] + gained - lost;

      const scarcityBoost = ownPips[r] === 0 ? 1.55 : ownPips[r] <= 2 ? 1.2 : 1.0;
      const surplusDiscount = player.resources[r] >= 3 ? 0.78 : 1.0;
      netUtility +=
        gained * RESOURCE_BASE_WEIGHT[r] * scarcityBoost -
        lost * RESOURCE_BASE_WEIGHT[r] * surplusDiscount;
    }

    // Bonus if the trade immediately unlocks a City or Settlement for this AI!
    const hadCity = canAffordCost(player.resources, BUILDING_COSTS.city);
    const getsCity = canAffordCost(afterHand, BUILDING_COSTS.city);
    const hadSettle = canAffordCost(player.resources, BUILDING_COSTS.settlement);
    const getsSettle = canAffordCost(afterHand, BUILDING_COSTS.settlement);

    if (!hadCity && getsCity && player.remainingPieces.cities > 0) {
      netUtility += 3.0;
    }
    if (!hadSettle && getsSettle && player.remainingPieces.settlements > 0) {
      netUtility += 2.6;
    }
    if ((hadCity && !getsCity) || (hadSettle && !getsSettle)) {
      netUtility -= 3.5;
    }

    return {
      type: 'respond_trade',
      accept: netUtility >= 0.35,
      tradeId: offer.id,
    };
  }

  // 3. Setup Snake Draft (Round 1 & Round 2)
  if (state.phase === 'setup_round_1' || state.phase === 'setup_round_2') {
    if (state.activePlayerId !== aiPlayerId) return null;
    const valid = computeValidPlacements(state, aiPlayerId, topology);
    const existingPips = getPlayerResourcePips(state, aiPlayerId, topology);

    if (state.setupStep === 'settlement') {
      let bestVid = valid.settlementVertexIds[0];
      let bestScore = Number.NEGATIVE_INFINITY;

      for (const vid of valid.settlementVertexIds) {
        const score =
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            vid,
            existingPips,
            topology,
            harborById
          ) +
          rng() * 0.2;
        if (score > bestScore) {
          bestScore = score;
          bestVid = vid;
        }
      }
      return bestVid ? { type: 'build_settlement', vertexId: bestVid } : null;
    }

    if (state.setupStep === 'road') {
      const anchorVid = state.lastPlacedSettlementVertexId;
      let bestEdgeId = valid.roadEdgeIds[0];
      let bestScore = Number.NEGATIVE_INFINITY;

      for (const eid of valid.roadEdgeIds) {
        const eNode = topology.edgeById[eid];
        const outVid =
          eNode.vertexIds[0] === anchorVid
            ? eNode.vertexIds[1]
            : eNode.vertexIds[0];
        const outNode = topology.vertexById[outVid];
        let score = rng() * 0.2;
        if (outNode) {
          for (const candidateVid of outNode.adjacentVertexIds) {
            if (candidateVid === anchorVid) continue;
            if (
              isVertexRespectingDistanceRule(
                candidateVid,
                state.vertices,
                topology
              )
            ) {
              score = Math.max(
                score,
                evaluateSettlementVertex(
                  state,
                  aiPlayerId,
                  candidateVid,
                  existingPips,
                  topology,
                  harborById
                ) +
                  rng() * 0.2
              );
            }
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestEdgeId = eid;
        }
      }
      return bestEdgeId ? { type: 'build_road', edgeId: bestEdgeId } : null;
    }
    return null;
  }

  // 4. 5-8 Player Special Building Phase
  if (state.subPhase === 'special_build') {
    if (state.specialBuildPlayerId !== aiPlayerId) return null;
    const valid = computeValidPlacements(state, aiPlayerId, topology);
    const existingPips = getPlayerResourcePips(state, aiPlayerId, topology);

    if (valid.settlementVertexIds.length > 0) {
      const bestVid = [...valid.settlementVertexIds].sort(
        (a, b) =>
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            b,
            existingPips,
            topology,
            harborById
          ) -
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            a,
            existingPips,
            topology,
            harborById
          )
      )[0];
      return { type: 'build_settlement', vertexId: bestVid };
    }

    if (valid.cityVertexIds.length > 0) {
      const bestCityVid = [...valid.cityVertexIds].sort(
        (a, b) =>
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            b,
            existingPips,
            topology,
            harborById
          ) -
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            a,
            existingPips,
            topology,
            harborById
          )
      )[0];
      return { type: 'build_city', vertexId: bestCityVid };
    }

    const openSettlementSpots = getValidNetworkSettlementVertices(
      state,
      aiPlayerId,
      topology
    );
    if (
      valid.roadEdgeIds.length > 0 &&
      (openSettlementSpots.length === 0 ||
        countTotalResources(player.resources) > 7) &&
      player.remainingPieces.settlements > 0
    ) {
      const bestRoad = pickBestRoadEdge(
        state,
        player,
        valid.roadEdgeIds,
        existingPips,
        topology,
        rng,
        harborById
      );
      if (bestRoad && bestRoad.score > 2.5) {
        return { type: 'build_road', edgeId: bestRoad.edgeId };
      }
    }

    if (
      valid.canBuyDevCard &&
      (countTotalResources(player.resources) > 6 || player.resources.ore < 2)
    ) {
      return { type: 'buy_dev_card' };
    }

    return { type: 'end_special_build' };
  }

  // Regular turn phases require activePlayerId === aiPlayerId
  if (state.activePlayerId !== aiPlayerId) {
    return null;
  }

  const valid = computeValidPlacements(state, aiPlayerId, topology);
  const existingPips = getPlayerResourcePips(state, aiPlayerId, topology);

  // 5. Pre-Roll Phase: play Knight before rolling if Night King sits on AI's hex!
  if (state.subPhase === 'pre_roll') {
    if (valid.playableDevCards.includes('knight')) {
      const robbedHexNode = topology.hexById[state.robberHexId];
      const robberBlocksSelf = robbedHexNode?.vertexIds.some(
        (vid) => state.vertices[vid]?.building?.ownerId === aiPlayerId
      );
      if (robberBlocksSelf || player.playedKnights === 2) {
        return { type: 'play_knight' };
      }
    }
    return { type: 'roll_dice' };
  }

  // 6. Move Night King Robber: target leading opponent's highest-pip non-self hex!
  if (state.subPhase === 'move_robber') {
    let bestHexId = valid.robberHexIds[0];
    let bestScore = Number.NEGATIVE_INFINITY;

    for (const hexId of valid.robberHexIds) {
      const tile = state.hexes[hexId];
      const hexNode = topology.hexById[hexId];
      let score = rng() * 0.2;
      let touchesSelf = false;
      let hasStealableRival = false;

      for (const vid of hexNode.vertexIds) {
        const b = state.vertices[vid]?.building;
        if (!b) continue;
        if (b.ownerId === aiPlayerId) {
          touchesSelf = true;
          score -= 500 * (b.type === 'city' ? 2 : 1);
        } else {
          const rival = state.players.find((p) => p.id === b.ownerId);
          if (rival) {
            const mult = b.type === 'city' ? 2 : 1;
            const leaderWeight =
              1 + rival.publicVP * 0.5 + (rival.publicVP >= 7 ? 5 : 0);
            score += tile.pips * mult * leaderWeight;
            if (countTotalResources(rival.resources) > 0) {
              hasStealableRival = true;
            }
          }
        }
      }

      if (!touchesSelf && hasStealableRival) {
        score += 5;
      }
      if (tile.terrain === 'desert') {
        score -= 8;
      }

      if (score > bestScore) {
        bestScore = score;
        bestHexId = hexId;
      }
    }
    return bestHexId ? { type: 'move_robber', hexId: bestHexId } : null;
  }

  // 7. Choose Steal Victim: prefer highest publicVP rival, then largest hand
  if (state.subPhase === 'steal_resource') {
    const victims = valid.stealVictimIds
      .map((id) => state.players.find((p) => p.id === id)!)
      .filter(Boolean)
      .sort((a, b) => {
        if (b.publicVP !== a.publicVP) return b.publicVP - a.publicVP;
        return (
          countTotalResources(b.resources) - countTotalResources(a.resources)
        );
      });
    return victims[0]
      ? { type: 'steal_from_player', targetPlayerId: victims[0].id }
      : null;
  }

  // 8. Free Road Building Placement
  if (
    state.subPhase === 'road_building_1' ||
    state.subPhase === 'road_building_2'
  ) {
    const bestRoad = pickBestRoadEdge(
      state,
      player,
      valid.roadEdgeIds,
      existingPips,
      topology,
      rng,
      harborById
    );
    return bestRoad ? { type: 'build_road', edgeId: bestRoad.edgeId } : null;
  }

  // 9. Main Actions Phase
  if (state.subPhase === 'main_actions') {
    // 9a. Resolve own open Domestic Trade if any
    if (state.activeTrade && state.activeTrade.fromPlayerId === aiPlayerId) {
      if (state.activeTrade.acceptedBy.length > 0) {
        const partner = [...state.activeTrade.acceptedBy]
          .map((id) => state.players.find((p) => p.id === id)!)
          .filter(Boolean)
          .sort((a, b) => a.publicVP - b.publicVP)[0];
        if (partner) {
          return {
            type: 'accept_trade_partner',
            partnerPlayerId: partner.id,
            tradeId: state.activeTrade.id,
          };
        }
      }
      const eligibleRivals = state.players.filter(
        (p) =>
          p.id !== aiPlayerId &&
          (!state.activeTrade!.targetPlayerId ||
            state.activeTrade!.targetPlayerId === p.id)
      );
      const allDeclined = eligibleRivals.every((p) =>
        state.activeTrade!.declinedBy.includes(p.id)
      );
      if (allDeclined) {
        return { type: 'cancel_trade', tradeId: state.activeTrade.id };
      }
      return null; // Wait for remaining rivals to respond
    }

    // 9b. Play high-impact Progress / Knight Development Cards
    if (valid.playableDevCards.includes('road_building')) {
      return { type: 'play_road_building' };
    }

    if (valid.playableDevCards.includes('year_of_plenty')) {
      // Pick 2 available bank resources that best complete City -> Settlement -> DevCard -> Road
      const goals: ResourceCountMap[] = [];
      if (
        player.remainingPieces.cities > 0 &&
        getValidCityVertices(state, aiPlayerId).length > 0
      ) {
        goals.push(BUILDING_COSTS.city);
      }
      if (
        player.remainingPieces.settlements > 0 &&
        getValidNetworkSettlementVertices(state, aiPlayerId, topology).length >
          0
      ) {
        goals.push(BUILDING_COSTS.settlement);
      }
      goals.push(BUILDING_COSTS.dev_card, BUILDING_COSTS.road);

      let chosen: [ResourceType, ResourceType] | null = null;
      for (const cost of goals) {
        const needed: ResourceType[] = [];
        for (const r of ALL_RESOURCES) {
          const def = cost[r] - player.resources[r];
          for (let i = 0; i < def; i++) {
            needed.push(r);
          }
        }
        if (needed.length >= 1 && needed.length <= 2) {
          const r1 = needed[0];
          const r2 =
            needed[1] ??
            ALL_RESOURCES.find((r) => state.bank[r] > (r === r1 ? 1 : 0)) ??
            r1;
          const bankOk =
            r1 === r2
              ? state.bank[r1] >= 2
              : state.bank[r1] >= 1 && state.bank[r2] >= 1;
          if (bankOk) {
            chosen = [r1, r2];
            break;
          }
        }
      }

      if (!chosen) {
        const sortedAvail = ALL_RESOURCES.filter((r) => state.bank[r] > 0).sort(
          (a, b) => existingPips[a] - existingPips[b]
        );
        if (sortedAvail.length >= 2) {
          chosen = [sortedAvail[0], sortedAvail[1]];
        } else if (sortedAvail.length === 1 && state.bank[sortedAvail[0]] >= 2) {
          chosen = [sortedAvail[0], sortedAvail[0]];
        }
      }

      if (chosen) {
        return { type: 'play_year_of_plenty', resources: chosen };
      }
    }

    if (valid.playableDevCards.includes('monopoly')) {
      // Fair tournament accounting: total cards of resource `r` held by opponents = bankCap - bank[r] - myHand[r]!
      const bankCap = MAP_PRESET_CONFIGS[state.mapPreset].bankResourceCap;
      let bestMonoRes: ResourceType | null = null;
      let bestMonoScore = 0;
      for (const r of ALL_RESOURCES) {
        const inOpponentsHands = Math.max(
          0,
          bankCap - state.bank[r] - player.resources[r]
        );
        if (inOpponentsHands >= 3) {
          const score = inOpponentsHands * RESOURCE_BASE_WEIGHT[r];
          if (score > bestMonoScore) {
            bestMonoScore = score;
            bestMonoRes = r;
          }
        }
      }
      if (bestMonoRes) {
        return { type: 'play_monopoly', resource: bestMonoRes };
      }
    }

    if (valid.playableDevCards.includes('knight')) {
      return { type: 'play_knight' };
    }

    // 9c. Build Settlement on open network vertex immediately
    if (valid.settlementVertexIds.length > 0) {
      const bestVid = [...valid.settlementVertexIds].sort(
        (a, b) =>
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            b,
            existingPips,
            topology,
            harborById
          ) -
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            a,
            existingPips,
            topology,
            harborById
          )
      )[0];
      return { type: 'build_settlement', vertexId: bestVid };
    }

    // 9d. Upgrade highest-pip Settlement to City
    if (valid.cityVertexIds.length > 0) {
      const bestCityVid = [...valid.cityVertexIds].sort(
        (a, b) =>
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            b,
            existingPips,
            topology,
            harborById
          ) -
          evaluateSettlementVertex(
            state,
            aiPlayerId,
            a,
            existingPips,
            topology,
            harborById
          )
      )[0];
      return { type: 'build_city', vertexId: bestCityVid };
    }

    // 9e. Expand Roads toward open Settlement sites or Longest Road contention
    const rawOpenSettlementSites = getValidNetworkSettlementVertices(
      state,
      aiPlayerId,
      topology
    );
    if (valid.roadEdgeIds.length > 0) {
      const bestRoad = pickBestRoadEdge(
        state,
        player,
        valid.roadEdgeIds,
        existingPips,
        topology,
        rng,
        harborById
      );
      const needsExpansionSite =
        rawOpenSettlementSites.length === 0 &&
        player.remainingPieces.settlements > 0;
      if (
        bestRoad &&
        (needsExpansionSite ||
          bestRoad.score >= 8.0 ||
          player.resources.lumber >= 2 ||
          player.resources.brick >= 2)
      ) {
        return { type: 'build_road', edgeId: bestRoad.edgeId };
      }
    }

    // 9f. Buy Development Card (unless saving 4/5 cards of an imminent City upgrade)
    const rawCityVertices = getValidCityVertices(state, aiPlayerId);
    const closeToCity =
      rawCityVertices.length > 0 &&
      player.remainingPieces.cities > 0 &&
      Math.min(2, player.resources.grain) + Math.min(3, player.resources.ore) >=
        4;
    if (
      valid.canBuyDevCard &&
      (!closeToCity || countTotalResources(player.resources) > 7)
    ) {
      return { type: 'buy_dev_card' };
    }

    // 9g. Smart Maritime / Harbor Trade toward concrete build targets (strictly deficit-reducing!)
    const tradeTargets: ResourceCountMap[] = [];
    if (
      rawOpenSettlementSites.length > 0 &&
      player.remainingPieces.settlements > 0
    ) {
      tradeTargets.push(BUILDING_COSTS.settlement);
    }
    if (rawCityVertices.length > 0 && player.remainingPieces.cities > 0) {
      tradeTargets.push(BUILDING_COSTS.city);
    }
    if (
      rawOpenSettlementSites.length === 0 &&
      player.remainingPieces.settlements > 0 &&
      player.remainingPieces.roads > 0 &&
      getValidNetworkRoadEdges(state, aiPlayerId, topology).length > 0
    ) {
      tradeTargets.push(BUILDING_COSTS.road);
    }
    if (state.devDeck.length > 0) {
      tradeTargets.push(BUILDING_COSTS.dev_card);
    }

    for (const cost of tradeTargets) {
      const mTrade = findHelpfulMaritimeTradeForCost(
        state,
        player.resources,
        cost,
        valid.maritimeRates
      );
      if (mTrade) {
        return {
          type: 'maritime_trade',
          giveResource: mTrade.giveResource,
          wantResource: mTrade.wantResource,
          giveAmount: mTrade.rate,
        };
      }
    }

    // Hand-overflow safety maritime trade when holding > 7 cards: compress surplus stack into scarcest 0-count resource
    if (countTotalResources(player.resources) > 7) {
      const zeroRes = ALL_RESOURCES.filter(
        (r) => player.resources[r] === 0 && state.bank[r] > 0
      ).sort((a, b) => RESOURCE_BASE_WEIGHT[b] - RESOURCE_BASE_WEIGHT[a])[0];
      if (zeroRes) {
        for (const r of ALL_RESOURCES) {
          const rate = valid.maritimeRates[r];
          if (r !== zeroRes && player.resources[r] >= rate + 1) {
            return {
              type: 'maritime_trade',
              giveResource: r,
              wantResource: zeroRes,
              giveAmount: rate,
            };
          }
        }
      }
    }

    // 9h. Optional Domestic Trade Proposal (max 1 per turn when human Lords sit at the table!)
    const hasHumanOpponent = state.players.some(
      (p) => !p.isAi && p.id !== aiPlayerId && p.connected
    );
    const alreadyProposedThisTurn = state.log.some(
      (e) =>
        e.turnNumber === state.turnNumber &&
        e.playerId === aiPlayerId &&
        e.key === 'proposedTrade'
    );
    if (hasHumanOpponent && !alreadyProposedThisTurn && tradeTargets.length > 0) {
      const primaryTarget = tradeTargets[0];
      const missingRes = ALL_RESOURCES.filter(
        (r) => player.resources[r] < primaryTarget[r]
      );
      const totalDeficit = missingRes.reduce(
        (s, r) => s + (primaryTarget[r] - player.resources[r]),
        0
      );
      if (totalDeficit === 1 && missingRes.length === 1) {
        const wantR = missingRes[0];
        const giveR = ALL_RESOURCES.find(
          (r) => r !== wantR && player.resources[r] - primaryTarget[r] >= 2
        );
        if (giveR) {
          return {
            type: 'propose_trade',
            give: { [giveR]: 1 },
            want: { [wantR]: 1 },
          };
        }
      }
    }

    // 9i. Any remaining worthwhile road expansion before ending turn
    if (valid.roadEdgeIds.length > 0 && player.remainingPieces.roads > 2) {
      const bestRoad = pickBestRoadEdge(
        state,
        player,
        valid.roadEdgeIds,
        existingPips,
        topology,
        rng,
        harborById
      );
      if (bestRoad && bestRoad.score >= 3.5) {
        return { type: 'build_road', edgeId: bestRoad.edgeId };
      }
    }

    return { type: 'end_turn' };
  }

  return null;
}
