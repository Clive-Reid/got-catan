/**
 * Valid Placements, Distance Rule, Road Continuity, Harbor Ratios & Special Build Checks
 */

import {
  ALL_RESOURCES,
  BoardTopology,
  BUILDING_COSTS,
  GameState,
  PlayableDevCardType,
  ResourceCountMap,
  ResourceType,
  ValidPlacements,
  VertexState,
} from '../shared/types';
import { BOARD_TOPOLOGIES } from '../shared/hexTopology';

export function getTopologyForState(
  state: Pick<GameState, 'mapPreset'>
): BoardTopology {
  return BOARD_TOPOLOGIES[state.mapPreset] ?? BOARD_TOPOLOGIES.standard_19;
}

export function getCurrentTurnActorId(state: GameState): string {
  if (
    state.phase === 'playing' &&
    state.subPhase === 'special_build' &&
    state.specialBuildPlayerId
  ) {
    return state.specialBuildPlayerId;
  }
  return state.activePlayerId;
}

export function countTotalResources(
  resources: Partial<ResourceCountMap> | undefined | null
): number {
  if (!resources) return 0;
  let total = 0;
  for (const r of ALL_RESOURCES) {
    total += resources[r] ?? 0;
  }
  return total;
}

export function canAffordCost(
  resources: ResourceCountMap,
  cost: ResourceCountMap
): boolean {
  for (const r of ALL_RESOURCES) {
    if ((resources[r] ?? 0) < (cost[r] ?? 0)) {
      return false;
    }
  }
  return true;
}

/**
 * Catan Distance Rule: A building may only be placed on an empty intersection
 * if ALL adjacent intersections (1 edge away) are also empty (minimum 2 edges between buildings).
 */
export function isVertexRespectingDistanceRule(
  vertexId: string,
  vertices: Record<string, VertexState>,
  topology: BoardTopology
): boolean {
  const vNode = topology.vertexById[vertexId];
  if (!vNode) return false;
  if (vertices[vertexId]?.building !== null) return false;

  for (const neighborVid of vNode.adjacentVertexIds) {
    if (vertices[neighborVid]?.building !== null) {
      return false;
    }
  }
  return true;
}

export function getValidSetupSettlementVertices(
  state: GameState,
  topology: BoardTopology = getTopologyForState(state)
): string[] {
  const valid: string[] = [];
  for (const vNode of topology.vertices) {
    if (isVertexRespectingDistanceRule(vNode.id, state.vertices, topology)) {
      valid.push(vNode.id);
    }
  }
  return valid;
}

export function getValidSetupRoadEdges(
  state: GameState,
  topology: BoardTopology = getTopologyForState(state)
): string[] {
  const anchorVid = state.lastPlacedSettlementVertexId;
  if (!anchorVid) return [];
  const vNode = topology.vertexById[anchorVid];
  if (!vNode) return [];

  return vNode.incidentEdgeIds.filter(
    (edgeId) => state.edges[edgeId]?.road === null
  );
}

/**
 * Official Catan 5th Edition Road Placement Rule:
 * - Must be placed on an empty edge (`road === null`).
 * - Must connect at one of its two endpoint vertices `v` to EITHER:
 *   1. One of `playerId`'s own Settlements or Cities (`v.building.ownerId === playerId`), OR
 *   2. One of `playerId`'s own existing Roads at `v`, PROVIDED `v` is NOT occupied by an
 *      opponent's Settlement or City (you may NEVER build roads "through" an opponent's building!).
 */
export function getValidNetworkRoadEdges(
  state: GameState,
  playerId: string,
  topology: BoardTopology = getTopologyForState(state)
): string[] {
  const valid: string[] = [];

  for (const edgeNode of topology.edges) {
    if (state.edges[edgeNode.id]?.road !== null) continue;

    let connectsLegally = false;
    for (const vid of edgeNode.vertexIds) {
      const building = state.vertices[vid]?.building;
      if (building && building.ownerId === playerId) {
        connectsLegally = true;
        break;
      }
      if (building && building.ownerId !== playerId) {
        // Blocked by rival stronghold — cannot extend through this vertex
        continue;
      }
      // Empty vertex: check if player owns another road incident to `vid`
      const vNode = topology.vertexById[vid];
      if (!vNode) continue;
      const hasOwnIncidentRoad = vNode.incidentEdgeIds.some(
        (incEdgeId) =>
          incEdgeId !== edgeNode.id &&
          state.edges[incEdgeId]?.road?.ownerId === playerId
      );
      if (hasOwnIncidentRoad) {
        connectsLegally = true;
        break;
      }
    }

    if (connectsLegally) {
      valid.push(edgeNode.id);
    }
  }

  return valid;
}

/**
 * Regular gameplay settlement placement: must satisfy the Distance Rule AND
 * connect directly to at least one road owned by `playerId`.
 */
export function getValidNetworkSettlementVertices(
  state: GameState,
  playerId: string,
  topology: BoardTopology = getTopologyForState(state)
): string[] {
  const valid: string[] = [];

  for (const vNode of topology.vertices) {
    if (!isVertexRespectingDistanceRule(vNode.id, state.vertices, topology)) {
      continue;
    }
    const connectedToOwnRoad = vNode.incidentEdgeIds.some(
      (edgeId) => state.edges[edgeId]?.road?.ownerId === playerId
    );
    if (connectedToOwnRoad) {
      valid.push(vNode.id);
    }
  }

  return valid;
}

/**
 * City upgrade placement: any existing Settlement owned by `playerId`.
 */
export function getValidCityVertices(
  state: GameState,
  playerId: string
): string[] {
  const valid: string[] = [];
  for (const vid of Object.keys(state.vertices)) {
    const b = state.vertices[vid]?.building;
    if (b && b.ownerId === playerId && b.type === 'settlement') {
      valid.push(vid);
    }
  }
  return valid;
}

/**
 * Mandatory Night King movement: MUST move to a DIFFERENT hex than `state.robberHexId`.
 */
export function getValidRobberHexIds(state: GameState): string[] {
  return state.hexOrder.filter((hexId) => hexId !== state.robberHexId);
}

/**
 * Computes effective maritime exchange rates (4:1 default, 3:1 generic harbor, 2:1 resource harbor)
 * based on Settlements and Cities currently owned by `playerId`.
 */
export function getPlayerMaritimeRates(
  state: GameState,
  playerId: string | null | undefined
): Record<ResourceType, 2 | 3 | 4> {
  const rates: Record<ResourceType, 2 | 3 | 4> = {
    lumber: 4,
    wool: 4,
    grain: 4,
    brick: 4,
    ore: 4,
  };
  if (!playerId) return rates;

  for (const harbor of state.harbors) {
    const ownsHarbor = harbor.vertexIds.some(
      (vid) => state.vertices[vid]?.building?.ownerId === playerId
    );
    if (!ownsHarbor) continue;

    if (harbor.type === 'generic') {
      for (const r of ALL_RESOURCES) {
        if (rates[r] > 3) {
          rates[r] = 3;
        }
      }
    } else {
      rates[harbor.type] = 2;
    }
  }

  return rates;
}

/**
 * Determines which non-VP Development Card types `playerId` can legally play right now:
 * - Only on `playerId`'s own regular turn (`pre_roll` or `main_actions`, NEVER during `special_build`).
 * - At most 1 non-VP Dev Card per turn (`!player.hasPlayedDevCardThisTurn`).
 * - Never a card bought earlier on the exact same turn (`card.boughtOnTurn < state.turnNumber`).
 * - Road Building requires >= 1 remaining road in player supply and >= 1 valid road spot on board.
 * - Year of Plenty requires >= 1 resource card left in the bank.
 */
export function getPlayableDevCardsForPlayer(
  state: GameState,
  playerId: string,
  topology: BoardTopology = getTopologyForState(state)
): PlayableDevCardType[] {
  if (state.phase !== 'playing') return [];
  if (state.activePlayerId !== playerId) return [];
  if (state.subPhase !== 'pre_roll' && state.subPhase !== 'main_actions') {
    return [];
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.hasPlayedDevCardThisTurn) return [];

  const totalBankCards = countTotalResources(state.bank);
  const availableTypes = new Set<PlayableDevCardType>();

  for (const card of player.devCards) {
    if (card.played) continue;
    if (card.type === 'victory_point') continue;
    if (card.boughtOnTurn >= state.turnNumber) continue;

    if (card.type === 'road_building') {
      if (player.remainingPieces.roads <= 0) continue;
      if (getValidNetworkRoadEdges(state, playerId, topology).length === 0) {
        continue;
      }
    } else if (card.type === 'year_of_plenty') {
      if (totalBankCards <= 0) continue;
    }

    availableTypes.add(card.type);
  }

  return Array.from(availableTypes);
}

/**
 * Checks whether `playerId` can actually execute at least one legal build or Dev Card purchase
 * during the 5-8 Player Special Building Phase (used to auto-skip players with no possible build).
 */
export function canPlayerDoAnySpecialBuild(
  state: GameState,
  playerId: string,
  topology: BoardTopology = getTopologyForState(state)
): boolean {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return false;

  if (
    state.devDeck.length > 0 &&
    canAffordCost(player.resources, BUILDING_COSTS.dev_card)
  ) {
    return true;
  }

  if (
    player.remainingPieces.cities > 0 &&
    canAffordCost(player.resources, BUILDING_COSTS.city) &&
    getValidCityVertices(state, playerId).length > 0
  ) {
    return true;
  }

  if (
    player.remainingPieces.settlements > 0 &&
    canAffordCost(player.resources, BUILDING_COSTS.settlement) &&
    getValidNetworkSettlementVertices(state, playerId, topology).length > 0
  ) {
    return true;
  }

  if (
    player.remainingPieces.roads > 0 &&
    canAffordCost(player.resources, BUILDING_COSTS.road) &&
    getValidNetworkRoadEdges(state, playerId, topology).length > 0
  ) {
    return true;
  }

  return false;
}

/**
 * Computes all legal placements and enabled turn actions for `forPlayerId`.
 * When `forPlayerId` is `undefined`, defaults to the current turn actor
 * (`specialBuildPlayerId` during `special_build`, otherwise `activePlayerId`).
 * When `forPlayerId` is `null` (spectator), returns empty placements.
 */
export function computeValidPlacements(
  state: GameState,
  forPlayerId?: string | null,
  topology: BoardTopology = getTopologyForState(state)
): ValidPlacements {
  const currentActorId = getCurrentTurnActorId(state);
  const targetPlayerId =
    forPlayerId === undefined ? currentActorId : forPlayerId;

  const empty: ValidPlacements = {
    settlementVertexIds: [],
    cityVertexIds: [],
    roadEdgeIds: [],
    robberHexIds: [],
    stealVictimIds: [],
    canRollDice: false,
    canBuyDevCard: false,
    playableDevCards: [],
    canTrade: false,
    canEndTurn: false,
    canEndSpecialBuild: false,
    mustDiscardCount: 0,
    maritimeRates: getPlayerMaritimeRates(
      state,
      targetPlayerId ?? state.activePlayerId
    ),
  };

  if (!targetPlayerId) {
    return empty;
  }

  if (state.phase === 'finished' || state.phase === 'lobby') {
    return empty;
  }

  // Non-active players may still owe a discard during 'discard_on_seven'!
  if (state.phase === 'playing' && state.subPhase === 'discard_on_seven') {
    empty.mustDiscardCount = state.pendingDiscardByPlayerId[targetPlayerId] ?? 0;
    return empty;
  }

  const player = state.players.find((p) => p.id === targetPlayerId);
  if (!player) {
    return empty;
  }

  // Setup Round 1 & Round 2
  if (state.phase === 'setup_round_1' || state.phase === 'setup_round_2') {
    if (targetPlayerId !== state.activePlayerId) {
      return empty;
    }
    if (state.setupStep === 'settlement') {
      empty.settlementVertexIds = getValidSetupSettlementVertices(
        state,
        topology
      );
    } else if (state.setupStep === 'road') {
      empty.roadEdgeIds = getValidSetupRoadEdges(state, topology);
    }
    return empty;
  }

  // 5-8 Player Special Building Phase
  if (state.subPhase === 'special_build') {
    if (targetPlayerId !== state.specialBuildPlayerId) {
      return empty;
    }
    empty.canEndSpecialBuild = true;
    empty.canBuyDevCard =
      state.devDeck.length > 0 &&
      canAffordCost(player.resources, BUILDING_COSTS.dev_card);

    if (
      player.remainingPieces.settlements > 0 &&
      canAffordCost(player.resources, BUILDING_COSTS.settlement)
    ) {
      empty.settlementVertexIds = getValidNetworkSettlementVertices(
        state,
        targetPlayerId,
        topology
      );
    }
    if (
      player.remainingPieces.cities > 0 &&
      canAffordCost(player.resources, BUILDING_COSTS.city)
    ) {
      empty.cityVertexIds = getValidCityVertices(state, targetPlayerId);
    }
    if (
      player.remainingPieces.roads > 0 &&
      canAffordCost(player.resources, BUILDING_COSTS.road)
    ) {
      empty.roadEdgeIds = getValidNetworkRoadEdges(
        state,
        targetPlayerId,
        topology
      );
    }
    return empty;
  }

  // Regular playing turn phases require targetPlayerId === activePlayerId
  if (targetPlayerId !== state.activePlayerId) {
    return empty;
  }

  switch (state.subPhase) {
    case 'pre_roll': {
      empty.canRollDice = true;
      empty.playableDevCards = getPlayableDevCardsForPlayer(
        state,
        targetPlayerId,
        topology
      );
      return empty;
    }

    case 'move_robber': {
      empty.robberHexIds = getValidRobberHexIds(state);
      return empty;
    }

    case 'steal_resource': {
      empty.stealVictimIds = [...state.stealCandidates];
      return empty;
    }

    case 'road_building_1':
    case 'road_building_2': {
      if (player.remainingPieces.roads > 0 && state.freeRoadsRemaining > 0) {
        empty.roadEdgeIds = getValidNetworkRoadEdges(
          state,
          targetPlayerId,
          topology
        );
      }
      return empty;
    }

    case 'main_actions': {
      empty.canEndTurn = true;
      empty.canTrade = true;
      empty.playableDevCards = getPlayableDevCardsForPlayer(
        state,
        targetPlayerId,
        topology
      );
      empty.canBuyDevCard =
        state.devDeck.length > 0 &&
        canAffordCost(player.resources, BUILDING_COSTS.dev_card);

      if (
        player.remainingPieces.settlements > 0 &&
        canAffordCost(player.resources, BUILDING_COSTS.settlement)
      ) {
        empty.settlementVertexIds = getValidNetworkSettlementVertices(
          state,
          targetPlayerId,
          topology
        );
      }

      if (
        player.remainingPieces.cities > 0 &&
        canAffordCost(player.resources, BUILDING_COSTS.city)
      ) {
        empty.cityVertexIds = getValidCityVertices(state, targetPlayerId);
      }

      if (
        player.remainingPieces.roads > 0 &&
        canAffordCost(player.resources, BUILDING_COSTS.road)
      ) {
        empty.roadEdgeIds = getValidNetworkRoadEdges(
          state,
          targetPlayerId,
          topology
        );
      }
      return empty;
    }

    default:
      return empty;
  }
}
