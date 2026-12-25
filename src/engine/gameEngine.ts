/**
 * Pure Authoritative Catan 5th Edition & 4-8 Player Westeros Rules Engine
 * - Deterministic & injectable RNG (runs identically on Node WS Server and Client Offline/Hotseat)
 * - Full Snake Draft Setup (Round 1 + Round 2 starting resources)
 * - Pre-roll & Main-actions Dev Cards, 1 non-VP Dev Card/turn, no same-turn play, instant 10-VP win
 * - Official Catan Bank Scarcity Rule (single-player remainder vs multi-player zero payout)
 * - 7-Roll >7 Hand Discard -> Mandatory Night King Move -> Random Card Steal
 * - Domestic Trade (no 0-for-X gifts, no same-resource overlap) & Maritime 4:1 / 3:1 / 2:1 Trade
 * - Official 5-8 Player Special Building Phase with smart auto-skip of non-buildable seats
 * - Strict State Sanitization (`sanitizeGameForPlayer`) hiding opponent hands & hidden VP relics
 */

import {
  ALL_HOUSES,
  ALL_RESOURCES,
  BoardSetupMode,
  BUILDING_COSTS,
  CATAN_MAX_HAND_BEFORE_DISCARD,
  CATAN_PLAYER_SUPPLY_LIMITS,
  CATAN_WINNING_VP,
  ClientAction,
  ClientGameView,
  createEmptyResourceMap,
  DiceRollEvent,
  GameLogCategory,
  GameLogEntry,
  GameLogParams,
  GameState,
  getDefaultMapPresetForPlayerCount,
  HouseId,
  MapPresetId,
  MaxPlayerCount,
  PlayerState,
  PublicPlayerView,
  ResourceCountMap,
  ResourceType,
  TurnSubPhase,
  ValidPlacements,
  VpCardId,
} from '../shared/types';
import { HOUSE_LORE, RESOURCE_LORE, SCENE_LORE } from '../shared/gotLore';
import {
  createSeededRng,
  generateBoard,
  RngFn,
} from './boardGenerator';
import {
  computeLongestRoadLength,
  evaluateLargestArmyHolder,
  evaluateLongestRoadHolder,
} from './longestRoad';
import {
  canAffordCost,
  canPlayerDoAnySpecialBuild,
  computeValidPlacements,
  countTotalResources,
  getPlayableDevCardsForPlayer,
  getPlayerMaritimeRates,
  getTopologyForState,
  getValidCityVertices,
  getValidNetworkRoadEdges,
  getValidNetworkSettlementVertices,
  getValidRobberHexIds,
  getValidSetupRoadEdges,
  getValidSetupSettlementVertices,
} from './validMoves';

export class EngineRuleError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'EngineRuleError';
    this.code = code;
  }
}

export interface CreateGamePlayerInput {
  id: string;
  name: string;
  house?: HouseId;
  isAi?: boolean;
  connected?: boolean;
  seatIndex?: number;
}

export interface CreateInitialGameOptions {
  id?: string;
  roomCode?: string;
  players: CreateGamePlayerInput[];
  setupMode?: BoardSetupMode;
  mapPreset?: MapPresetId;
  maxPlayers?: MaxPlayerCount;
  seed?: number;
  rng?: RngFn;
  now?: number;
}

export interface ApplyActionOptions {
  rng?: RngFn;
  now?: number;
  /** Optional deterministic dice pair [1..6, 1..6] for unit tests */
  fixedDice?: [number, number];
}

export type ApplyActionResult =
  | {
      ok: true;
      state: GameState;
      diceRoll?: DiceRollEvent;
      producingHexIds: string[];
    }
  | {
      ok: false;
      errorCode: string;
      errorMessage: string;
      state: GameState;
    };

function cloneResourceMap(map: Partial<ResourceCountMap>): ResourceCountMap {
  return {
    lumber: map.lumber ?? 0,
    wool: map.wool ?? 0,
    grain: map.grain ?? 0,
    brick: map.brick ?? 0,
    ore: map.ore ?? 0,
  };
}

function normalizePartialResourceMap(
  partial: Partial<ResourceCountMap> | undefined
): ResourceCountMap {
  const out = createEmptyResourceMap();
  if (!partial) return out;
  for (const r of ALL_RESOURCES) {
    const raw = partial[r] ?? 0;
    if (!Number.isInteger(raw) || raw < 0) {
      throw new EngineRuleError(
        'genericError',
        `Invalid resource quantity for ${r}: ${String(raw)}`
      );
    }
    out[r] = raw;
  }
  return out;
}

function payCostToBank(
  playerResources: ResourceCountMap,
  bank: ResourceCountMap,
  cost: ResourceCountMap
): void {
  if (!canAffordCost(playerResources, cost)) {
    throw new EngineRuleError(
      'insufficientResources',
      'Insufficient resources for this action.'
    );
  }
  for (const r of ALL_RESOURCES) {
    const amt = cost[r];
    if (amt > 0) {
      playerResources[r] -= amt;
      bank[r] += amt;
    }
  }
}

function formatResourcesZh(map: Partial<ResourceCountMap>): string {
  const parts: string[] = [];
  for (const r of ALL_RESOURCES) {
    const count = map[r] ?? 0;
    if (count > 0) {
      parts.push(`${RESOURCE_LORE[r].shortNameZh}×${count}`);
    }
  }
  return parts.length > 0 ? parts.join('、') : '無';
}

function formatResourcesEn(map: Partial<ResourceCountMap>): string {
  const parts: string[] = [];
  for (const r of ALL_RESOURCES) {
    const count = map[r] ?? 0;
    if (count > 0) {
      parts.push(`${count} ${RESOURCE_LORE[r].catanNameEn}`);
    }
  }
  return parts.length > 0 ? parts.join(', ') : 'none';
}

/**
 * Rolling cap on `state.log` entries so long 8-player (`grand_37`) matches never bloat heap
 * or serialize megabytes of log history on every WebSocket `state_update`.
 */
export const MAX_GAME_LOG_ENTRIES = 160;

export function getLastLogSeq(state: Pick<GameState, 'log'>): number {
  const len = state.log.length;
  return len > 0 ? state.log[len - 1].seq : 0;
}

function cloneHexesMap(
  hexes: Record<string, GameState['hexes'][string]>
): GameState['hexes'] {
  const out: GameState['hexes'] = {};
  for (const id of Object.keys(hexes)) {
    const h = hexes[id];
    out[id] = { ...h };
  }
  return out;
}

function cloneVerticesMap(
  vertices: Record<string, GameState['vertices'][string]>
): GameState['vertices'] {
  const out: GameState['vertices'] = {};
  for (const id of Object.keys(vertices)) {
    const v = vertices[id];
    out[id] = {
      id: v.id,
      harborId: v.harborId,
      building: v.building ? { ...v.building } : null,
    };
  }
  return out;
}

function cloneEdgesMap(
  edges: Record<string, GameState['edges'][string]>
): GameState['edges'] {
  const out: GameState['edges'] = {};
  for (const id of Object.keys(edges)) {
    const e = edges[id];
    out[id] = {
      id: e.id,
      road: e.road ? { ...e.road } : null,
    };
  }
  return out;
}

function cloneHarborsList(harbors: GameState['harbors']): GameState['harbors'] {
  return harbors.map((h) => ({
    ...h,
    vertexIds: [h.vertexIds[0], h.vertexIds[1]],
    oceanPos: { x: h.oceanPos.x, z: h.oceanPos.z },
  }));
}

function cloneDevCardsList(
  cards: PlayerState['devCards']
): PlayerState['devCards'] {
  return cards.map((c) => ({ ...c }));
}

function clonePlayerState(p: PlayerState): PlayerState {
  return {
    ...p,
    resources: cloneResourceMap(p.resources),
    devCards: cloneDevCardsList(p.devCards),
    playedDevCards: cloneDevCardsList(p.playedDevCards),
    remainingPieces: { ...p.remainingPieces },
  };
}

function cloneTradeOffer(
  trade: GameState['activeTrade']
): GameState['activeTrade'] {
  if (!trade) return null;
  return {
    ...trade,
    give: cloneResourceMap(trade.give),
    want: cloneResourceMap(trade.want),
    acceptedBy: [...trade.acceptedBy],
    declinedBy: [...trade.declinedBy],
  };
}

function cloneLogEntries(log: GameLogEntry[]): GameLogEntry[] {
  return log.map((entry) => {
    if (!entry.params) {
      return { ...entry };
    }
    const clonedParams: GameLogParams = {};
    for (const key of Object.keys(entry.params)) {
      const val = entry.params[key];
      clonedParams[key] =
        val !== null && typeof val === 'object' ? { ...val } : val;
    }
    return {
      ...entry,
      params: clonedParams,
    };
  });
}

/**
 * Fast deep-isolated state clone (~6-10x faster than V8 `structuredClone` on 37-hex 8-player states).
 */
function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    specialBuildQueue: state.specialBuildQueue
      ? [...state.specialBuildQueue]
      : [],
    setupOrder: [...state.setupOrder],
    hexes: cloneHexesMap(state.hexes),
    hexOrder: [...state.hexOrder],
    vertices: cloneVerticesMap(state.vertices),
    edges: cloneEdgesMap(state.edges),
    harbors: cloneHarborsList(state.harbors),
    players: state.players.map(clonePlayerState),
    bank: cloneResourceMap(state.bank),
    devDeck: cloneDevCardsList(state.devDeck),
    pendingDiscardByPlayerId: { ...state.pendingDiscardByPlayerId },
    stealCandidates: [...state.stealCandidates],
    activeTrade: cloneTradeOffer(state.activeTrade),
    lastDiceRoll: state.lastDiceRoll ? { ...state.lastDiceRoll } : null,
    producingHexIds: [...state.producingHexIds],
    rollHistory: [...state.rollHistory],
    log: cloneLogEntries(state.log),
  };
}

function appendLog(
  state: GameState,
  entry: {
    category: GameLogCategory;
    player?: PlayerState | null;
    key: string;
    params?: GameLogParams;
    message: string;
    messageEn: string;
    now: number;
  }
): void {
  const seq = getLastLogSeq(state) + 1;
  const logEntry: GameLogEntry = {
    id: `log_${seq}`,
    seq,
    timestamp: entry.now,
    turnNumber: state.turnNumber,
    playerId: entry.player?.id ?? null,
    playerName: entry.player?.name ?? null,
    house: entry.player?.house ?? null,
    category: entry.category,
    key: entry.key,
    params: entry.params,
    message: entry.message,
    messageEn: entry.messageEn,
  };
  state.log.push(logEntry);
  if (state.log.length > MAX_GAME_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_GAME_LOG_ENTRIES);
  }
}

/**
 * Determines which subPhase to return to after resolving a Knight robber move or Road Building card
 * (returns to 'pre_roll' if played before rolling dice on this turn, otherwise 'main_actions').
 */
function getReturnSubPhaseAfterDevEffect(state: GameState): TurnSubPhase {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.turnNumber !== state.turnNumber) break;
    if (
      (entry.key === 'playedKnight' || entry.key === 'playedRoadBuilding') &&
      (entry.params?.returnSubPhase === 'pre_roll' ||
        entry.params?.returnSubPhase === 'main_actions')
    ) {
      return entry.params.returnSubPhase;
    }
  }
  return state.rollHistory.length >= state.turnNumber && state.turnNumber > 0
    ? 'main_actions'
    : 'pre_roll';
}

/**
 * Uniformly draws 1 random resource card from `resources` weighted by each resource's card count.
 */
function pickRandomResourceFromHand(
  resources: ResourceCountMap,
  rng: RngFn
): ResourceType | null {
  const total = countTotalResources(resources);
  if (total <= 0) return null;

  let pick = Math.floor(rng() * total);
  for (const r of ALL_RESOURCES) {
    const count = resources[r];
    if (pick < count) {
      return r;
    }
    pick -= count;
  }
  return ALL_RESOURCES.find((r) => resources[r] > 0) ?? null;
}

export interface RecalculateAwardsOptions {
  /** Set false when action cannot change road lengths (e.g. build_city, buy_dev_card, play_knight). */
  recomputeRoads?: boolean;
  /** Optional subset of playerIds whose road network changed (e.g. [actor.id] on build_road). */
  roadPlayerIds?: readonly string[];
}

/**
 * Recomputes every player's `longestRoadLength`, updates `longestRoadHolderId` and
 * `largestArmyHolderId` (logging award transitions), and updates `publicVP`, `hiddenVP`, and `totalVP`.
 */
export function recalculateAwardsAndVictoryPoints(
  state: GameState,
  now: number = state.updatedAt,
  options: RecalculateAwardsOptions = {}
): void {
  const topology = getTopologyForState(state);
  const orderedIds = state.players.map((p) => p.id);
  const shouldRecomputeRoads = options.recomputeRoads ?? true;
  const roadTargetSet =
    options.roadPlayerIds !== undefined ? new Set(options.roadPlayerIds) : null;

  // 1. Recompute longest continuous road only for affected players
  const roadLengths: Record<string, number> = {};
  const knightCounts: Record<string, number> = {};

  for (const p of state.players) {
    if (
      shouldRecomputeRoads &&
      (roadTargetSet === null || roadTargetSet.has(p.id))
    ) {
      p.longestRoadLength = computeLongestRoadLength(
        p.id,
        state.vertices,
        state.edges,
        topology
      );
    }
    roadLengths[p.id] = p.longestRoadLength;
    knightCounts[p.id] = p.playedKnights;
  }

  // 2. Evaluate Longest Road holder per official Catan 5e Almanac tie/interruption rules
  const prevRoadHolderId = state.longestRoadHolderId;
  const nextRoadHolderId = evaluateLongestRoadHolder(
    roadLengths,
    prevRoadHolderId,
    orderedIds
  );
  state.longestRoadHolderId = nextRoadHolderId;

  if (nextRoadHolderId !== prevRoadHolderId) {
    if (nextRoadHolderId !== null) {
      const holder = state.players.find((p) => p.id === nextRoadHolderId)!;
      const houseZh = HOUSE_LORE[holder.house].nameZh;
      const houseEn = HOUSE_LORE[holder.house].nameEn;
      appendLog(state, {
        category: 'award',
        player: holder,
        key: 'claimedLongestRoad',
        params: {
          player: holder.name,
          house: holder.house,
          length: holder.longestRoadLength,
        },
        message: `${holder.name}（${houseZh}）以連續 ${holder.longestRoadLength} 段道路奪下「最長王道」（+2 VP）！`,
        messageEn: `${holder.name} (${houseEn}) claimed Longest Road (${holder.longestRoadLength} segments, +2 VP)!`,
        now,
      });
    } else if (prevRoadHolderId !== null) {
      appendLog(state, {
        category: 'award',
        player: null,
        key: 'lostLongestRoad',
        params: {},
        message: '王道遭截斷，目前無人持有「最長王道」稱號。',
        messageEn:
          'Longest Road was interrupted; no House currently holds Longest Road.',
        now,
      });
    }
  }

  // 3. Evaluate Largest Army holder (>= 3 played Knights, strict exceed to transfer)
  const prevArmyHolderId = state.largestArmyHolderId;
  const nextArmyHolderId = evaluateLargestArmyHolder(
    knightCounts,
    prevArmyHolderId,
    orderedIds
  );
  state.largestArmyHolderId = nextArmyHolderId;

  if (nextArmyHolderId !== prevArmyHolderId && nextArmyHolderId !== null) {
    const holder = state.players.find((p) => p.id === nextArmyHolderId)!;
    const houseZh = HOUSE_LORE[holder.house].nameZh;
    const houseEn = HOUSE_LORE[holder.house].nameEn;
    appendLog(state, {
      category: 'award',
      player: holder,
      key: 'claimedLargestArmy',
      params: {
        player: holder.name,
        house: holder.house,
        knights: holder.playedKnights,
      },
      message: `${holder.name}（${houseZh}）憑藉 ${holder.playedKnights} 名騎士奪下「最強軍團」（+2 VP）！`,
      messageEn: `${holder.name} (${houseEn}) claimed Largest Army (${holder.playedKnights} Knights, +2 VP)!`,
      now,
    });
  }

  // 4. Count buildings on board & hidden VP relics per player
  const settlementsOnBoard: Record<string, number> = {};
  const citiesOnBoard: Record<string, number> = {};
  for (const p of state.players) {
    settlementsOnBoard[p.id] = 0;
    citiesOnBoard[p.id] = 0;
  }

  for (const vid of Object.keys(state.vertices)) {
    const b = state.vertices[vid]?.building;
    if (!b) continue;
    if (b.type === 'city') {
      citiesOnBoard[b.ownerId] = (citiesOnBoard[b.ownerId] ?? 0) + 1;
    } else {
      settlementsOnBoard[b.ownerId] = (settlementsOnBoard[b.ownerId] ?? 0) + 1;
    }
  }

  for (const p of state.players) {
    p.hasLongestRoad = state.longestRoadHolderId === p.id;
    p.hasLargestArmy = state.largestArmyHolderId === p.id;

    const buildingVP =
      (settlementsOnBoard[p.id] ?? 0) + 2 * (citiesOnBoard[p.id] ?? 0);
    const awardVP = (p.hasLongestRoad ? 2 : 0) + (p.hasLargestArmy ? 2 : 0);
    const hiddenRelics = p.devCards.filter(
      (c) => c.type === 'victory_point'
    ).length;

    p.publicVP = buildingVP + awardVP;
    p.hiddenVP = hiddenRelics;
    p.totalVP = p.publicVP + p.hiddenVP;
  }
}

/**
 * Official Catan 5th Edition Victory Check:
 * A player wins IMMEDIATELY when they have >= 10 total VP (including hidden VP cards)
 * DURING THEIR OWN REGULAR TURN (never during someone else's turn or someone else's Special Building Phase!).
 */
function checkActivePlayerVictory(state: GameState, now: number): boolean {
  if (state.phase !== 'playing') return false;
  if (state.subPhase === 'special_build') return false;

  const activePlayer = state.players.find((p) => p.id === state.activePlayerId);
  if (!activePlayer || activePlayer.totalVP < CATAN_WINNING_VP) {
    return false;
  }

  state.phase = 'finished';
  state.winnerId = activePlayer.id;
  state.activeTrade = null;
  state.freeRoadsRemaining = 0;
  state.stealCandidates = [];
  state.pendingDiscardByPlayerId = {};
  state.specialBuildPlayerId = null;
  state.specialBuildQueue = [];

  const houseZh = HOUSE_LORE[activePlayer.house].nameZh;
  const houseEn = HOUSE_LORE[activePlayer.house].nameEn;
  appendLog(state, {
    category: 'victory',
    player: activePlayer,
    key: 'victoryClaimed',
    params: {
      player: activePlayer.name,
      house: activePlayer.house,
      vp: activePlayer.totalVP,
    },
    message: `號角響徹七國！${activePlayer.name}（${houseZh}）累積達 ${activePlayer.totalVP} 點勝利點，正式登基鐵王座！`,
    messageEn: `${activePlayer.name} (${houseEn}) has reached ${activePlayer.totalVP} Victory Points and claimed the Iron Throne!`,
    now,
  });

  return true;
}

/**
 * Advances to the next main player's regular turn (`pre_roll`), checking immediately
 * if that player already reached >= 10 VP (e.g. via Special Building Phase or Longest Road transfer).
 */
function startNextMainTurn(state: GameState, now: number): void {
  state.specialBuildPlayerId = null;
  state.specialBuildQueue = [];
  state.activeTrade = null;
  state.producingHexIds = [];
  state.stealCandidates = [];
  state.freeRoadsRemaining = 0;
  state.robberMovedFromKnight = false;

  for (const p of state.players) {
    p.hasPlayedDevCardThisTurn = false;
  }

  state.activePlayerIndex =
    (state.activePlayerIndex + 1) % state.players.length;
  const nextActive = state.players[state.activePlayerIndex];
  state.activePlayerId = nextActive.id;
  state.turnNumber += 1;
  state.subPhase = 'pre_roll';

  const houseZh = HOUSE_LORE[nextActive.house].nameZh;
  const houseEn = HOUSE_LORE[nextActive.house].nameEn;
  appendLog(state, {
    category: 'system',
    player: nextActive,
    key: 'turnStarted',
    params: {
      turn: state.turnNumber,
      player: nextActive.name,
      house: nextActive.house,
    },
    message: `第 ${state.turnNumber} 回合 — 輪到 ${nextActive.name}（${houseZh}）執政。`,
    messageEn: `Turn ${state.turnNumber} — ${nextActive.name} (${houseEn}) takes command.`,
    now,
  });

  // Check if newly active player already has >= 10 VP at the start of their turn
  checkActivePlayerVictory(state, now);
}

/**
 * Creates a brand-new authoritative `GameState` for 3 to 8 players (or 2-8 in local hotseat).
 */
export function createInitialGameState(
  options: CreateInitialGameOptions
): GameState {
  const rawPlayers = options.players;
  if (!rawPlayers || rawPlayers.length < 2 || rawPlayers.length > 8) {
    throw new EngineRuleError(
      'genericError',
      `Invalid player count (${rawPlayers?.length ?? 0}); expected 2 to 8 players.`
    );
  }

  const now = options.now ?? Date.now();
  const seed =
    options.seed !== undefined
      ? Math.floor(options.seed)
      : Math.floor((options.rng ? options.rng() : Math.random()) * 0x7fffffff) ||
        1;
  const rng = options.rng ?? createSeededRng(seed);

  const mapPreset: MapPresetId =
    options.mapPreset ?? getDefaultMapPresetForPlayerCount(rawPlayers.length);
  const maxPlayers: MaxPlayerCount =
    options.maxPlayers ??
    (Math.min(8, Math.max(3, rawPlayers.length)) as MaxPlayerCount);
  const setupMode: BoardSetupMode = options.setupMode ?? 'balanced';

  const board = generateBoard({
    mapPreset,
    setupMode,
    rng,
  });

  // Ensure every player has a distinct Great House
  const usedHouses = new Set<HouseId>();
  const players: PlayerState[] = rawPlayers.map((input, idx) => {
    let house: HouseId | undefined = input.house;
    if (!house || usedHouses.has(house)) {
      house = ALL_HOUSES.find((h) => !usedHouses.has(h)) ?? ALL_HOUSES[idx % ALL_HOUSES.length];
    }
    usedHouses.add(house);

    return {
      id: input.id,
      name: input.name || HOUSE_LORE[house].aiLordNameZh,
      house,
      seatIndex: input.seatIndex ?? idx,
      isAi: Boolean(input.isAi),
      connected: input.connected ?? true,
      resources: createEmptyResourceMap(),
      devCards: [],
      playedDevCards: [],
      playedKnights: 0,
      hasPlayedDevCardThisTurn: false,
      remainingPieces: {
        roads: CATAN_PLAYER_SUPPLY_LIMITS.roads,
        settlements: CATAN_PLAYER_SUPPLY_LIMITS.settlements,
        cities: CATAN_PLAYER_SUPPLY_LIMITS.cities,
      },
      longestRoadLength: 0,
      hasLongestRoad: false,
      hasLargestArmy: false,
      publicVP: 0,
      hiddenVP: 0,
      totalVP: 0,
    };
  });

  // Snake draft order: [0, 1, ..., N-1, N-1, ..., 1, 0]
  const forwardIds = players.map((p) => p.id);
  const reverseIds = [...forwardIds].reverse();
  const setupOrder = [...forwardIds, ...reverseIds];

  const state: GameState = {
    id: options.id ?? `game_${seed}`,
    roomCode: options.roomCode ?? 'LOCAL',
    mapPreset,
    maxPlayers,
    setupMode,
    seed,
    phase: 'setup_round_1',
    subPhase: 'main_actions',
    setupStep: 'settlement',
    turnNumber: 0,
    activePlayerIndex: 0,
    activePlayerId: setupOrder[0],
    specialBuildPlayerId: null,
    specialBuildQueue: [],
    setupOrder,
    setupCursor: 0,
    hexes: board.hexes,
    hexOrder: board.hexOrder,
    vertices: board.vertices,
    edges: board.edges,
    harbors: board.harbors,
    robberHexId: board.robberHexId,
    players,
    bank: board.bank,
    devDeck: board.devDeck,
    longestRoadHolderId: null,
    largestArmyHolderId: null,
    pendingDiscardByPlayerId: {},
    stealCandidates: [],
    robberMovedFromKnight: false,
    freeRoadsRemaining: 0,
    activeTrade: null,
    lastPlacedSettlementVertexId: null,
    lastDiceRoll: null,
    producingHexIds: [],
    rollHistory: [],
    winnerId: null,
    log: [],
    createdAt: now,
    updatedAt: now,
  };

  appendLog(state, {
    category: 'system',
    player: null,
    key: 'gameStarted',
    params: { count: players.length, mapPreset },
    message: `七大王國群雄爭霸揭幕！共 ${players.length} 大名門競逐鐵王座 10 點霸業。`,
    messageEn: `The War for the Iron Throne begins! ${players.length} Great Houses vie for 10 Victory Points.`,
    now,
  });

  return state;
}

/**
 * Resolves a Night King steal of 1 random resource card from `victim` to `thief`.
 */
function executeRandomSteal(
  state: GameState,
  thief: PlayerState,
  victim: PlayerState,
  rng: RngFn,
  now: number
): void {
  const stolenResource = pickRandomResourceFromHand(victim.resources, rng);
  if (!stolenResource) {
    appendLog(state, {
      category: 'robber',
      player: thief,
      key: 'noStealTarget',
      params: {},
      message: '夜王所在領地周圍無可掠奪手牌的敵方據點。',
      messageEn: 'No rival with resource cards sits adjacent to the Night King.',
      now,
    });
    return;
  }

  victim.resources[stolenResource] -= 1;
  thief.resources[stolenResource] += 1;

  // Public log intentionally omits which specific resource was stolen so non-involved players cannot deduce private hands!
  appendLog(state, {
    category: 'robber',
    player: thief,
    key: 'stoleResourcePublic',
    params: {
      player: thief.name,
      target: victim.name,
      targetId: victim.id,
    },
    message: `${thief.name} 從 ${victim.name} 手中隨機掠奪了 1 張資源牌。`,
    messageEn: `${thief.name} stole 1 random resource card from ${victim.name}.`,
    now,
  });
}

/**
 * Pure state reducer applying a validated `ClientAction` and returning a new `GameState`.
 * Throws `EngineRuleError` if the action violates any official Catan 5th Edition rule.
 */
export function applyAction(
  prevState: GameState,
  actorPlayerId: string,
  action: ClientAction,
  options: ApplyActionOptions = {}
): GameState {
  if (prevState.phase === 'finished' || prevState.phase === 'lobby') {
    throw new EngineRuleError(
      'genericError',
      `Cannot perform actions while game phase is '${prevState.phase}'.`
    );
  }

  const state = cloneGameState(prevState);
  const now = options.now ?? Date.now();
  // Derive deterministic default RNG from game seed + monotonic log sequence (immune to rolling log cap!)
  const rngSeedStep = getLastLogSeq(state) + 1;
  const rng: RngFn =
    options.rng ??
    createSeededRng(
      (state.seed ^
        Math.imul(rngSeedStep, 0x9e3779b1) ^
        Math.imul(state.turnNumber + state.rollHistory.length + 1, 0x85ebca6b)) >>>
        0
    );
  const topology = getTopologyForState(state);

  const actor = state.players.find((p) => p.id === actorPlayerId);
  if (!actor) {
    throw new EngineRuleError(
      'notYourTurn',
      `Unknown player '${actorPlayerId}'.`
    );
  }

  state.updatedAt = now;

  // ==========================================================================
  // A. SETUP PHASE (Snake Draft Round 1 & Round 2)
  // ==========================================================================
  if (state.phase === 'setup_round_1' || state.phase === 'setup_round_2') {
    if (actorPlayerId !== state.activePlayerId) {
      throw new EngineRuleError('notYourTurn', 'It is not your setup turn.');
    }

    if (action.type === 'build_settlement') {
      if (state.setupStep !== 'settlement') {
        throw new EngineRuleError(
          'invalidPlacement',
          'You must place your starting road before another settlement.'
        );
      }
      const validVertices = getValidSetupSettlementVertices(state, topology);
      if (!validVertices.includes(action.vertexId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'Invalid starting settlement vertex (violates Distance Rule or occupied).'
        );
      }

      state.vertices[action.vertexId].building = {
        ownerId: actor.id,
        house: actor.house,
        type: 'settlement',
      };
      actor.remainingPieces.settlements -= 1;
      state.lastPlacedSettlementVertexId = action.vertexId;
      state.setupStep = 'road';

      const houseZh = HOUSE_LORE[actor.house].nameZh;
      const houseEn = HOUSE_LORE[actor.house].nameEn;
      appendLog(state, {
        category: 'setup',
        player: actor,
        key: 'setupSettlement',
        params: {
          player: actor.name,
          house: actor.house,
          vertexId: action.vertexId,
        },
        message: `${actor.name}（${houseZh}）建立了起始封地。`,
        messageEn: `${actor.name} (${houseEn}) placed a starting settlement.`,
        now,
      });

      // Round 2 second settlement immediately yields 1 starting resource per adjacent non-desert hex
      if (state.phase === 'setup_round_2') {
        const gained = createEmptyResourceMap();
        let gainedAny = false;
        const vNode = topology.vertexById[action.vertexId];
        for (const hexId of vNode.adjacentHexIds) {
          const tile = state.hexes[hexId];
          if (tile && tile.resource && state.bank[tile.resource] > 0) {
            state.bank[tile.resource] -= 1;
            actor.resources[tile.resource] += 1;
            gained[tile.resource] += 1;
            gainedAny = true;
          }
        }
        if (gainedAny) {
          appendLog(state, {
            category: 'setup',
            player: actor,
            key: 'startingResources',
            params: {
              player: actor.name,
              resources: gained,
            },
            message: `${actor.name} 從第二座起始封地周圍領取了起始資源：${formatResourcesZh(gained)}。`,
            messageEn: `${actor.name} collected starting resources: ${formatResourcesEn(gained)}.`,
            now,
          });
        }
      }

      recalculateAwardsAndVictoryPoints(state, now, { recomputeRoads: false });
      return state;
    }

    if (action.type === 'build_road') {
      if (state.setupStep !== 'road') {
        throw new EngineRuleError(
          'invalidPlacement',
          'You must place your starting settlement first.'
        );
      }
      const validEdges = getValidSetupRoadEdges(state, topology);
      if (!validEdges.includes(action.edgeId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'Starting road must connect directly to the settlement you just placed.'
        );
      }

      state.edges[action.edgeId].road = {
        ownerId: actor.id,
        house: actor.house,
      };
      actor.remainingPieces.roads -= 1;

      const houseZh = HOUSE_LORE[actor.house].nameZh;
      const houseEn = HOUSE_LORE[actor.house].nameEn;
      appendLog(state, {
        category: 'setup',
        player: actor,
        key: 'setupRoad',
        params: {
          player: actor.name,
          house: actor.house,
          edgeId: action.edgeId,
        },
        message: `${actor.name}（${houseZh}）鋪設了起始王道。`,
        messageEn: `${actor.name} (${houseEn}) placed a starting road.`,
        now,
      });

      recalculateAwardsAndVictoryPoints(state, now, {
        roadPlayerIds: [actor.id],
      });

      // Advance snake draft cursor
      const nPlayers = state.players.length;
      state.setupCursor += 1;
      state.lastPlacedSettlementVertexId = null;

      if (state.setupCursor < nPlayers) {
        state.phase = 'setup_round_1';
        state.setupStep = 'settlement';
        const nextId = state.setupOrder[state.setupCursor];
        state.activePlayerId = nextId;
        state.activePlayerIndex = state.players.findIndex(
          (p) => p.id === nextId
        );
      } else if (state.setupCursor < 2 * nPlayers) {
        state.phase = 'setup_round_2';
        state.setupStep = 'settlement';
        const nextId = state.setupOrder[state.setupCursor];
        state.activePlayerId = nextId;
        state.activePlayerIndex = state.players.findIndex(
          (p) => p.id === nextId
        );
      } else {
        // Setup complete! Enter Turn 1 pre_roll for Seat 0
        state.phase = 'playing';
        state.subPhase = 'pre_roll';
        state.setupStep = null;
        state.turnNumber = 1;
        state.activePlayerIndex = 0;
        state.activePlayerId = state.players[0].id;

        const firstPlayer = state.players[0];
        appendLog(state, {
          category: 'system',
          player: firstPlayer,
          key: 'turnStarted',
          params: {
            turn: 1,
            player: firstPlayer.name,
            house: firstPlayer.house,
          },
          message: `第 1 回合 — 輪到 ${firstPlayer.name}（${HOUSE_LORE[firstPlayer.house].nameZh}）執政。`,
          messageEn: `Turn 1 — ${firstPlayer.name} (${HOUSE_LORE[firstPlayer.house].nameEn}) takes command.`,
          now,
        });
      }

      return state;
    }

    throw new EngineRuleError(
      'invalidPlacement',
      `Action '${action.type}' is not valid during initial setup.`
    );
  }

  // ==========================================================================
  // B. PLAYING PHASE — MULTI-PLAYER NON-ACTIVE ACTIONS (7-DISCARD & TRADE REPLY)
  // ==========================================================================
  if (action.type === 'discard_resources') {
    if (state.subPhase !== 'discard_on_seven') {
      throw new EngineRuleError(
        'genericError',
        'No 7-roll discard is currently pending.'
      );
    }
    const mustDiscard = state.pendingDiscardByPlayerId[actorPlayerId] ?? 0;
    if (mustDiscard <= 0) {
      throw new EngineRuleError(
        'notYourTurn',
        'You do not have any pending cards to discard.'
      );
    }

    const discardMap = normalizePartialResourceMap(action.resources);
    const submittedTotal = countTotalResources(discardMap);
    if (submittedTotal !== mustDiscard) {
      throw new EngineRuleError(
        'genericError',
        `You must discard exactly ${mustDiscard} resource cards (submitted ${submittedTotal}).`
      );
    }
    if (!canAffordCost(actor.resources, discardMap)) {
      throw new EngineRuleError(
        'insufficientResources',
        'Cannot discard resources you do not hold.'
      );
    }

    payCostToBank(actor.resources, state.bank, discardMap);
    delete state.pendingDiscardByPlayerId[actorPlayerId];

    appendLog(state, {
      category: 'robber',
      player: actor,
      key: 'discardedOnSeven',
      params: {
        player: actor.name,
        count: mustDiscard,
        resources: discardMap,
      },
      message: `${actor.name} 因寒冬稅賦棄置了 ${mustDiscard} 張資源（${formatResourcesZh(discardMap)}）。`,
      messageEn: `${actor.name} discarded ${mustDiscard} cards on a 7 (${formatResourcesEn(discardMap)}).`,
      now,
    });

    if (Object.keys(state.pendingDiscardByPlayerId).length === 0) {
      state.subPhase = 'move_robber';
    }
    return state;
  }

  if (action.type === 'respond_trade') {
    if (
      state.subPhase !== 'main_actions' ||
      !state.activeTrade ||
      state.activeTrade.status !== 'open'
    ) {
      throw new EngineRuleError(
        'genericError',
        'There is no open trade offer to respond to.'
      );
    }
    const trade = state.activeTrade;
    if (action.tradeId && action.tradeId !== trade.id) {
      throw new EngineRuleError('genericError', 'Trade offer ID mismatch.');
    }
    if (actorPlayerId === trade.fromPlayerId) {
      throw new EngineRuleError(
        'genericError',
        'You cannot respond to your own trade offer.'
      );
    }
    if (trade.targetPlayerId && trade.targetPlayerId !== actorPlayerId) {
      throw new EngineRuleError(
        'notYourTurn',
        'This trade offer was directed to a different House.'
      );
    }

    if (action.accept) {
      if (!canAffordCost(actor.resources, trade.want)) {
        throw new EngineRuleError(
          'insufficientResources',
          'You do not hold the requested resources to accept this trade.'
        );
      }
      trade.declinedBy = trade.declinedBy.filter((id) => id !== actorPlayerId);
      if (!trade.acceptedBy.includes(actorPlayerId)) {
        trade.acceptedBy.push(actorPlayerId);
      }
      appendLog(state, {
        category: 'trade',
        player: actor,
        key: 'acceptedTrade',
        params: { player: actor.name },
        message: `${actor.name} 同意了此項貿易提案。`,
        messageEn: `${actor.name} agreed to the trade offer.`,
        now,
      });
    } else {
      trade.acceptedBy = trade.acceptedBy.filter((id) => id !== actorPlayerId);
      if (!trade.declinedBy.includes(actorPlayerId)) {
        trade.declinedBy.push(actorPlayerId);
      }
      appendLog(state, {
        category: 'trade',
        player: actor,
        key: 'declinedTrade',
        params: { player: actor.name },
        message: `${actor.name} 婉拒了此項貿易提案。`,
        messageEn: `${actor.name} declined the trade offer.`,
        now,
      });
    }

    return state;
  }

  // ==========================================================================
  // C. 5-8 PLAYER SPECIAL BUILDING PHASE ('special_build')
  // ==========================================================================
  if (state.subPhase === 'special_build') {
    if (actorPlayerId !== state.specialBuildPlayerId) {
      throw new EngineRuleError(
        'notYourTurn',
        'It is another House’s Special Building Phase.'
      );
    }

    if (action.type === 'end_special_build') {
      const queue = state.specialBuildQueue ?? [];
      while (queue.length > 0) {
        const nextCandidateId = queue.shift()!;
        if (canPlayerDoAnySpecialBuild(state, nextCandidateId, topology)) {
          state.specialBuildPlayerId = nextCandidateId;
          state.specialBuildQueue = queue;
          return state;
        }
      }
      startNextMainTurn(state, now);
      return state;
    }

    if (
      action.type !== 'build_road' &&
      action.type !== 'build_settlement' &&
      action.type !== 'build_city' &&
      action.type !== 'buy_dev_card'
    ) {
      throw new EngineRuleError(
        'genericError',
        `Action '${action.type}' is forbidden during the Special Building Phase (no trading or playing Dev Cards).`
      );
    }
    // Fall through to shared build_road / build_settlement / build_city / buy_dev_card handlers below!
  } else {
    // All remaining actions require actorPlayerId === state.activePlayerId
    if (actorPlayerId !== state.activePlayerId) {
      throw new EngineRuleError('notYourTurn', 'It is not your turn.');
    }
  }

  // ==========================================================================
  // D. REGULAR TURN & SHARED BUILD ACTIONS
  // ==========================================================================
  switch (action.type) {
    case 'roll_dice': {
      if (state.subPhase !== 'pre_roll') {
        throw new EngineRuleError(
          'genericError',
          'Dice have already been rolled this turn.'
        );
      }

      let die1: number;
      let die2: number;
      if (options.fixedDice) {
        [die1, die2] = options.fixedDice;
      } else {
        die1 = Math.floor(rng() * 6) + 1;
        die2 = Math.floor(rng() * 6) + 1;
      }
      const total = die1 + die2;
      const seq = (state.lastDiceRoll?.seq ?? 0) + 1;

      state.lastDiceRoll = {
        die1,
        die2,
        total,
        rollerId: actor.id,
        seq,
      };
      state.rollHistory.push(total);
      state.activeTrade = null;

      if (total === 7) {
        state.producingHexIds = [];
        state.robberMovedFromKnight = false;

        appendLog(state, {
          category: 'roll',
          player: actor,
          key: 'diceRolledSeven',
          params: { player: actor.name, die1, die2, total: 7 },
          message: `${actor.name} 擲出了 ${die1} + ${die2} = 7 點！凜冬寒霧籠罩，夜王即將出動！`,
          messageEn: `${actor.name} rolled ${die1} + ${die2} = 7! Winter descends — the Night King stirs!`,
          now,
        });

        const pendingDiscards: Record<string, number> = {};
        for (const p of state.players) {
          const cardCount = countTotalResources(p.resources);
          if (cardCount > CATAN_MAX_HAND_BEFORE_DISCARD) {
            pendingDiscards[p.id] = Math.floor(cardCount / 2);
          }
        }

        state.pendingDiscardByPlayerId = pendingDiscards;
        state.subPhase =
          Object.keys(pendingDiscards).length > 0
            ? 'discard_on_seven'
            : 'move_robber';
        return state;
      }

      // Non-7 Roll: Resource Production + Official Catan 5e Bank Scarcity Rule
      appendLog(state, {
        category: 'roll',
        player: actor,
        key: 'diceRolled',
        params: { player: actor.name, die1, die2, total },
        message: `${actor.name} 擲出了 ${die1} + ${die2} = ${total} 點。`,
        messageEn: `${actor.name} rolled ${die1} + ${die2} = ${total}.`,
        now,
      });

      const producingHexIds = state.hexOrder.filter((hexId) => {
        const tile = state.hexes[hexId];
        return (
          tile !== undefined &&
          tile.numberToken === total &&
          !tile.hasRobber &&
          tile.resource !== null
        );
      });
      state.producingHexIds = producingHexIds;

      // Aggregate owed resources per resource type across all players
      const owedByResource: Record<
        ResourceType,
        Record<string, number>
      > = {
        lumber: {},
        wool: {},
        grain: {},
        brick: {},
        ore: {},
      };

      for (const hexId of producingHexIds) {
        const tile = state.hexes[hexId];
        if (!tile.resource) continue;
        const hexNode = topology.hexById[hexId];
        for (const vid of hexNode.vertexIds) {
          const b = state.vertices[vid]?.building;
          if (!b) continue;
          const yieldAmt = b.type === 'city' ? 2 : 1;
          owedByResource[tile.resource][b.ownerId] =
            (owedByResource[tile.resource][b.ownerId] ?? 0) + yieldAmt;
        }
      }

      const gainedByPlayer: Record<string, ResourceCountMap> = {};
      let anyPlayerReceivedResources = false;

      for (const resource of ALL_RESOURCES) {
        const owedMap = owedByResource[resource];
        const owedPlayerIds = Object.keys(owedMap).filter(
          (pid) => owedMap[pid] > 0
        );
        if (owedPlayerIds.length === 0) continue;

        const totalOwed = owedPlayerIds.reduce(
          (acc, pid) => acc + owedMap[pid],
          0
        );
        const bankAvailable = state.bank[resource];

        if (bankAvailable >= totalOwed) {
          // Normal full payout
          for (const pid of owedPlayerIds) {
            const amt = owedMap[pid];
            const recipient = state.players.find((p) => p.id === pid)!;
            recipient.resources[resource] += amt;
            state.bank[resource] -= amt;
            if (!gainedByPlayer[pid]) {
              gainedByPlayer[pid] = createEmptyResourceMap();
            }
            gainedByPlayer[pid][resource] += amt;
            anyPlayerReceivedResources = true;
          }
        } else if (owedPlayerIds.length === 1) {
          // Official Catan Single-Player Shortage Exception: sole owed player takes remaining bank stock!
          const pid = owedPlayerIds[0];
          if (bankAvailable > 0) {
            const recipient = state.players.find((p) => p.id === pid)!;
            recipient.resources[resource] += bankAvailable;
            state.bank[resource] = 0;
            if (!gainedByPlayer[pid]) {
              gainedByPlayer[pid] = createEmptyResourceMap();
            }
            gainedByPlayer[pid][resource] += bankAvailable;
            anyPlayerReceivedResources = true;
          } else {
            appendLog(state, {
              category: 'roll',
              player: null,
              key: 'bankShortage',
              params: { resource },
              message: `王國國庫${RESOURCE_LORE[resource].shortNameZh}存量不足，本輪無法發放該項資源。`,
              messageEn: `Bank shortage of ${RESOURCE_LORE[resource].catanNameEn} — none distributed this roll.`,
              now,
            });
          }
        } else {
          // Official Catan Multi-Player Shortage Rule: nobody gets ANY of this resource!
          appendLog(state, {
            category: 'roll',
            player: null,
            key: 'bankShortage',
            params: { resource },
            message: `王國國庫${RESOURCE_LORE[resource].shortNameZh}存量不足，本輪無法發放該項資源。`,
            messageEn: `Bank shortage of ${RESOURCE_LORE[resource].catanNameEn} across multiple Houses — none distributed!`,
            now,
          });
        }
      }

      if (anyPlayerReceivedResources) {
        for (const p of state.players) {
          const gained = gainedByPlayer[p.id];
          if (gained && countTotalResources(gained) > 0) {
            appendLog(state, {
              category: 'roll',
              player: p,
              key: 'resourceYield',
              params: { player: p.name, resources: gained },
              message: `${p.name} 徵收了 ${formatResourcesZh(gained)}。`,
              messageEn: `${p.name} collected ${formatResourcesEn(gained)}.`,
              now,
            });
          }
        }
      } else {
        appendLog(state, {
          category: 'roll',
          player: null,
          key: 'noResourceYield',
          params: { total },
          message: `點數 ${total} 本輪無任何領地產出資源。`,
          messageEn: `Roll of ${total} produced no resources.`,
          now,
        });
      }

      state.subPhase = 'main_actions';
      return state;
    }

    case 'move_robber': {
      if (state.subPhase !== 'move_robber') {
        throw new EngineRuleError(
          'genericError',
          'Night King cannot be moved right now.'
        );
      }
      const validHexIds = getValidRobberHexIds(state);
      if (!validHexIds.includes(action.hexId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'Night King must be moved to a different hex tile.'
        );
      }

      const prevHex = state.hexes[state.robberHexId];
      if (prevHex) prevHex.hasRobber = false;

      const targetHex = state.hexes[action.hexId];
      targetHex.hasRobber = true;
      state.robberHexId = action.hexId;

      const sceneInfo = SCENE_LORE[targetHex.sceneId];
      const tokenLabel =
        targetHex.numberToken !== null ? String(targetHex.numberToken) : '—';
      appendLog(state, {
        category: 'robber',
        player: actor,
        key: 'movedNightKingScene',
        params: {
          player: actor.name,
          hexId: targetHex.id,
          sceneId: targetHex.sceneId,
          scene: sceneInfo.titleZh,
          token: tokenLabel,
        },
        message: `${actor.name} 將夜王雕像調遣至「${sceneInfo.titleZh}」（點數 ${tokenLabel}），冰封該地資源！`,
        messageEn: `${actor.name} moved the Night King to ${sceneInfo.subtitleEn} (${tokenLabel}), freezing its yield!`,
        now,
      });

      // Collect unique adjacent opponents who hold >= 1 resource card
      const hexNode = topology.hexById[action.hexId];
      const candidateSet = new Set<string>();
      for (const vid of hexNode.vertexIds) {
        const b = state.vertices[vid]?.building;
        if (!b || b.ownerId === actor.id) continue;
        const rival = state.players.find((p) => p.id === b.ownerId);
        if (rival && countTotalResources(rival.resources) > 0) {
          candidateSet.add(rival.id);
        }
      }

      const victims = state.players
        .filter((p) => candidateSet.has(p.id))
        .map((p) => p.id);

      const postRobberSubPhase = state.robberMovedFromKnight
        ? getReturnSubPhaseAfterDevEffect(state)
        : 'main_actions';

      if (victims.length === 0) {
        state.stealCandidates = [];
        state.robberMovedFromKnight = false;
        state.subPhase = postRobberSubPhase;
        appendLog(state, {
          category: 'robber',
          player: actor,
          key: 'noStealTarget',
          params: {},
          message: '夜王所在領地周圍無可掠奪手牌的敵方據點。',
          messageEn:
            'No rival with resource cards sits adjacent to the Night King.',
          now,
        });
      } else if (victims.length === 1) {
        // Official convenience: auto-steal when only 1 eligible victim sits on that hex
        const soleVictim = state.players.find((p) => p.id === victims[0])!;
        executeRandomSteal(state, actor, soleVictim, rng, now);
        state.stealCandidates = [];
        state.robberMovedFromKnight = false;
        state.subPhase = postRobberSubPhase;
      } else {
        state.stealCandidates = victims;
        state.subPhase = 'steal_resource';
      }

      return state;
    }

    case 'steal_from_player': {
      if (state.subPhase !== 'steal_resource') {
        throw new EngineRuleError(
          'genericError',
          'No resource steal selection is currently active.'
        );
      }
      if (!state.stealCandidates.includes(action.targetPlayerId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'Selected House is not an eligible steal target on the Night King’s hex.'
        );
      }

      const victim = state.players.find(
        (p) => p.id === action.targetPlayerId
      )!;
      executeRandomSteal(state, actor, victim, rng, now);

      const postRobberSubPhase = state.robberMovedFromKnight
        ? getReturnSubPhaseAfterDevEffect(state)
        : 'main_actions';
      state.stealCandidates = [];
      state.robberMovedFromKnight = false;
      state.subPhase = postRobberSubPhase;
      return state;
    }

    case 'build_road': {
      const isFreeRoadBuilding =
        state.subPhase === 'road_building_1' ||
        state.subPhase === 'road_building_2';

      if (
        !isFreeRoadBuilding &&
        state.subPhase !== 'main_actions' &&
        state.subPhase !== 'special_build'
      ) {
        throw new EngineRuleError(
          'genericError',
          'Cannot build a road during this sub-phase.'
        );
      }
      if (actor.remainingPieces.roads <= 0) {
        throw new EngineRuleError(
          'invalidPlacement',
          'No road pieces remaining in your supply (max 15).'
        );
      }

      const validEdges = getValidNetworkRoadEdges(state, actor.id, topology);
      if (!validEdges.includes(action.edgeId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'Invalid road edge (must connect to your road/building without crossing an opponent stronghold).'
        );
      }

      if (!isFreeRoadBuilding) {
        payCostToBank(actor.resources, state.bank, BUILDING_COSTS.road);
        state.activeTrade = null;
      }

      state.edges[action.edgeId].road = {
        ownerId: actor.id,
        house: actor.house,
      };
      actor.remainingPieces.roads -= 1;

      if (isFreeRoadBuilding) {
        state.freeRoadsRemaining = Math.max(0, state.freeRoadsRemaining - 1);
        appendLog(state, {
          category: 'build',
          player: actor,
          key: 'builtFreeRoad',
          params: { player: actor.name, edgeId: action.edgeId },
          message: `${actor.name} 依國王大道詔令免費鋪設了一段王道。`,
          messageEn: `${actor.name} placed a free road via Road Building.`,
          now,
        });
      } else {
        appendLog(state, {
          category: 'build',
          player: actor,
          key: 'builtRoad',
          params: { player: actor.name, edgeId: action.edgeId },
          message: `${actor.name} 修築了一段家族王道。`,
          messageEn: `${actor.name} built a road.`,
          now,
        });
      }

      recalculateAwardsAndVictoryPoints(state, now, {
        roadPlayerIds: [actor.id],
      });
      if (checkActivePlayerVictory(state, now)) {
        return state;
      }

      if (isFreeRoadBuilding) {
        const moreValidEdges = getValidNetworkRoadEdges(
          state,
          actor.id,
          topology
        );
        if (
          state.freeRoadsRemaining > 0 &&
          actor.remainingPieces.roads > 0 &&
          moreValidEdges.length > 0
        ) {
          state.subPhase = 'road_building_2';
        } else {
          state.freeRoadsRemaining = 0;
          state.subPhase = getReturnSubPhaseAfterDevEffect(state);
        }
      }

      return state;
    }

    case 'build_settlement': {
      if (
        state.subPhase !== 'main_actions' &&
        state.subPhase !== 'special_build'
      ) {
        throw new EngineRuleError(
          'genericError',
          'Cannot build a settlement right now.'
        );
      }
      if (actor.remainingPieces.settlements <= 0) {
        throw new EngineRuleError(
          'invalidPlacement',
          'No settlement pieces remaining in your supply (max 5; upgrade one to a city first).'
        );
      }

      const validVertices = getValidNetworkSettlementVertices(
        state,
        actor.id,
        topology
      );
      if (!validVertices.includes(action.vertexId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'Invalid settlement vertex (must connect to your road and obey the 2-edge Distance Rule).'
        );
      }

      payCostToBank(actor.resources, state.bank, BUILDING_COSTS.settlement);
      state.activeTrade = null;

      state.vertices[action.vertexId].building = {
        ownerId: actor.id,
        house: actor.house,
        type: 'settlement',
      };
      actor.remainingPieces.settlements -= 1;
      state.lastPlacedSettlementVertexId = action.vertexId;

      appendLog(state, {
        category: 'build',
        player: actor,
        key: 'builtSettlement',
        params: { player: actor.name, vertexId: action.vertexId },
        message: `${actor.name} 建立了一座新的家族封地（+1 VP）。`,
        messageEn: `${actor.name} built a settlement (+1 VP).`,
        now,
      });

      // Recomputes ALL players' roads in case this new settlement broke a rival's continuous road!
      recalculateAwardsAndVictoryPoints(state, now);
      checkActivePlayerVictory(state, now);
      return state;
    }

    case 'build_city': {
      if (
        state.subPhase !== 'main_actions' &&
        state.subPhase !== 'special_build'
      ) {
        throw new EngineRuleError(
          'genericError',
          'Cannot upgrade a city right now.'
        );
      }
      if (actor.remainingPieces.cities <= 0) {
        throw new EngineRuleError(
          'invalidPlacement',
          'No city pieces remaining in your supply (max 4).'
        );
      }

      const validCityVertices = getValidCityVertices(state, actor.id);
      if (!validCityVertices.includes(action.vertexId)) {
        throw new EngineRuleError(
          'invalidPlacement',
          'You can only upgrade one of your own existing settlements to a city.'
        );
      }

      payCostToBank(actor.resources, state.bank, BUILDING_COSTS.city);
      state.activeTrade = null;

      state.vertices[action.vertexId].building = {
        ownerId: actor.id,
        house: actor.house,
        type: 'city',
      };
      // Official Catan supply rule: upgrading consumes 1 City AND returns 1 Settlement to player's pool!
      actor.remainingPieces.cities -= 1;
      actor.remainingPieces.settlements += 1;

      appendLog(state, {
        category: 'build',
        player: actor,
        key: 'upgradedCity',
        params: { player: actor.name, vertexId: action.vertexId },
        message: `${actor.name} 將封地升級為宏偉家族主城（+2 VP）。`,
        messageEn: `${actor.name} upgraded a settlement to a city (+2 VP).`,
        now,
      });

      recalculateAwardsAndVictoryPoints(state, now, { recomputeRoads: false });
      checkActivePlayerVictory(state, now);
      return state;
    }

    case 'buy_dev_card': {
      if (
        state.subPhase !== 'main_actions' &&
        state.subPhase !== 'special_build'
      ) {
        throw new EngineRuleError(
          'genericError',
          'Cannot buy a Development Card right now.'
        );
      }
      if (state.devDeck.length === 0) {
        throw new EngineRuleError(
          'devDeckEmpty',
          'The Development Card deck is empty.'
        );
      }

      payCostToBank(actor.resources, state.bank, BUILDING_COSTS.dev_card);
      state.activeTrade = null;

      const drawnCard = state.devDeck.shift()!;
      drawnCard.boughtOnTurn = state.turnNumber;
      drawnCard.played = false;
      actor.devCards.push(drawnCard);

      appendLog(state, {
        category: 'dev_card',
        player: actor,
        key: 'boughtDevCard',
        params: { player: actor.name },
        message: `${actor.name} 從學城招募了 1 張發展卡。`,
        messageEn: `${actor.name} bought a Development Card.`,
        now,
      });

      recalculateAwardsAndVictoryPoints(state, now, { recomputeRoads: false });
      // Hidden VP cards trigger immediate victory on your own turn if totalVP reaches 10!
      checkActivePlayerVictory(state, now);
      return state;
    }

    case 'play_knight':
    case 'play_road_building':
    case 'play_year_of_plenty':
    case 'play_monopoly': {
      if (
        state.subPhase !== 'pre_roll' &&
        state.subPhase !== 'main_actions'
      ) {
        throw new EngineRuleError(
          'genericError',
          'Development Cards can only be played before rolling or during main actions on your own turn.'
        );
      }
      if (actor.hasPlayedDevCardThisTurn) {
        throw new EngineRuleError(
          'alreadyPlayedDevCard',
          'You may only play 1 Development Card per turn.'
        );
      }

      const targetType =
        action.type === 'play_knight'
          ? 'knight'
          : action.type === 'play_road_building'
            ? 'road_building'
            : action.type === 'play_year_of_plenty'
              ? 'year_of_plenty'
              : 'monopoly';

      // Locate matching playable card in hand (not bought this turn!)
      const cardIndex = actor.devCards.findIndex((c) => {
        if (c.played || c.type !== targetType) return false;
        if (action.cardId && c.id !== action.cardId) return false;
        return c.boughtOnTurn < state.turnNumber;
      });

      if (cardIndex === -1) {
        const hasSameTurnCard = actor.devCards.some(
          (c) =>
            !c.played &&
            c.type === targetType &&
            c.boughtOnTurn >= state.turnNumber
        );
        if (hasSameTurnCard) {
          throw new EngineRuleError(
            'cannotPlayBoughtSameTurn',
            'You cannot play a Development Card on the exact same turn it was bought.'
          );
        }
        throw new EngineRuleError(
          'genericError',
          `You do not hold a playable '${targetType}' card.`
        );
      }

      const playableTypes = getPlayableDevCardsForPlayer(
        state,
        actor.id,
        topology
      );
      if (!playableTypes.includes(targetType)) {
        throw new EngineRuleError(
          'genericError',
          `Card '${targetType}' cannot be played in the current board/supply state.`
        );
      }

      // Validate card-specific payload BEFORE consuming card
      if (action.type === 'play_year_of_plenty') {
        const [r1, r2] = action.resources;
        if (!ALL_RESOURCES.includes(r1) || !ALL_RESOURCES.includes(r2)) {
          throw new EngineRuleError('genericError', 'Invalid resource choice.');
        }
        const totalBank = countTotalResources(state.bank);
        if (totalBank >= 2) {
          if (r1 === r2 && state.bank[r1] < 2) {
            throw new EngineRuleError(
              'bankShortage',
              `Bank has fewer than 2 ${r1} cards.`
            );
          }
          if (r1 !== r2 && (state.bank[r1] < 1 || state.bank[r2] < 1)) {
            throw new EngineRuleError(
              'bankShortage',
              'Selected resource is depleted in the bank.'
            );
          }
        }
      } else if (action.type === 'play_monopoly') {
        if (!ALL_RESOURCES.includes(action.resource)) {
          throw new EngineRuleError('genericError', 'Invalid resource choice.');
        }
      }

      const returnSubPhase: TurnSubPhase = state.subPhase;
      const [playedCard] = actor.devCards.splice(cardIndex, 1);
      playedCard.played = true;
      playedCard.playedOnTurn = state.turnNumber;
      actor.playedDevCards.push(playedCard);
      actor.hasPlayedDevCardThisTurn = true;
      state.activeTrade = null;

      if (action.type === 'play_knight') {
        actor.playedKnights += 1;
        appendLog(state, {
          category: 'dev_card',
          player: actor,
          key: 'playedKnight',
          params: {
            player: actor.name,
            knights: actor.playedKnights,
            returnSubPhase,
          },
          message: `${actor.name} 出動了「守夜人與鐵衛騎士」（累計 ${actor.playedKnights} 名騎士）！`,
          messageEn: `${actor.name} played a Knight (${actor.playedKnights} total Knights)!`,
          now,
        });

        recalculateAwardsAndVictoryPoints(state, now, { recomputeRoads: false });
        if (checkActivePlayerVictory(state, now)) {
          return state;
        }

        state.robberMovedFromKnight = true;
        state.subPhase = 'move_robber';
        return state;
      }

      if (action.type === 'play_road_building') {
        const freeCount = Math.min(2, actor.remainingPieces.roads);
        state.freeRoadsRemaining = freeCount;
        state.subPhase = 'road_building_1';

        appendLog(state, {
          category: 'dev_card',
          player: actor,
          key: 'playedRoadBuilding',
          params: {
            player: actor.name,
            returnSubPhase,
          },
          message: `${actor.name} 頒布了「國王大道詔令」，可免費鋪設 ${freeCount} 段王道！`,
          messageEn: `${actor.name} played Road Building (place up to ${freeCount} free roads)!`,
          now,
        });
        return state;
      }

      if (action.type === 'play_year_of_plenty') {
        const gained = createEmptyResourceMap();
        for (const r of action.resources) {
          if (state.bank[r] > 0) {
            state.bank[r] -= 1;
            actor.resources[r] += 1;
            gained[r] += 1;
          } else {
            // Fallback only when total bank cards across entire board === 1
            const fallbackR = ALL_RESOURCES.find((res) => state.bank[res] > 0);
            if (fallbackR) {
              state.bank[fallbackR] -= 1;
              actor.resources[fallbackR] += 1;
              gained[fallbackR] += 1;
            }
          }
        }

        appendLog(state, {
          category: 'dev_card',
          player: actor,
          key: 'playedYearOfPlenty',
          params: { player: actor.name, resources: gained },
          message: `${actor.name} 發動「高庭豐饒之年」，從國庫領取了 ${formatResourcesZh(gained)}。`,
          messageEn: `${actor.name} played Year of Plenty and took ${formatResourcesEn(gained)}.`,
          now,
        });
        return state;
      }

      // play_monopoly
      const targetResource = action.resource;
      let totalClaimed = 0;
      for (const p of state.players) {
        if (p.id === actor.id) continue;
        const count = p.resources[targetResource];
        if (count > 0) {
          p.resources[targetResource] = 0;
          actor.resources[targetResource] += count;
          totalClaimed += count;
        }
      }

      appendLog(state, {
        category: 'dev_card',
        player: actor,
        key: 'playedMonopoly',
        params: {
          player: actor.name,
          resource: targetResource,
          count: totalClaimed,
        },
        message: `${actor.name} 頒布「鐵金庫徵收令」，從各家族徵收了共 ${totalClaimed} 張${RESOURCE_LORE[targetResource].shortNameZh}！`,
        messageEn: `${actor.name} played Monopoly and claimed ${totalClaimed} ${RESOURCE_LORE[targetResource].catanNameEn}!`,
        now,
      });
      return state;
    }

    case 'propose_trade': {
      if (state.subPhase !== 'main_actions') {
        throw new EngineRuleError(
          'genericError',
          'Domestic trades can only be proposed during your main actions phase.'
        );
      }

      const give = normalizePartialResourceMap(action.give);
      const want = normalizePartialResourceMap(action.want);
      const totalGive = countTotalResources(give);
      const totalWant = countTotalResources(want);

      // Official Catan 5e Domestic Trade Rule 1: Cannot give away cards for 0 resources!
      if (totalGive <= 0 || totalWant <= 0) {
        throw new EngineRuleError(
          'invalidTradeGift',
          'Domestic trades cannot be 0-for-X gifts; both sides must exchange at least 1 resource.'
        );
      }

      // Official Catan 5e Domestic Trade Rule 2: Cannot trade matching resources!
      for (const r of ALL_RESOURCES) {
        if (give[r] > 0 && want[r] > 0) {
          throw new EngineRuleError(
            'invalidTradeSameResource',
            `Illegal trade: cannot offer and request '${r}' in the same trade.`
          );
        }
      }

      if (!canAffordCost(actor.resources, give)) {
        throw new EngineRuleError(
          'insufficientResources',
          'You do not hold the offered resources in your hand.'
        );
      }

      if (action.targetPlayerId) {
        if (
          action.targetPlayerId === actor.id ||
          !state.players.some((p) => p.id === action.targetPlayerId)
        ) {
          throw new EngineRuleError(
            'genericError',
            'Invalid target trade partner.'
          );
        }
      }

      state.activeTrade = {
        id: `trade_${state.turnNumber}_${getLastLogSeq(state) + 1}`,
        fromPlayerId: actor.id,
        targetPlayerId: action.targetPlayerId ?? null,
        give,
        want,
        status: 'open',
        acceptedBy: [],
        declinedBy: [],
        createdAtTurn: state.turnNumber,
      };

      appendLog(state, {
        category: 'trade',
        player: actor,
        key: 'proposedTrade',
        params: {
          player: actor.name,
          give,
          want,
        },
        message: `${actor.name} 提出貿易：以 ${formatResourcesZh(give)} 交換 ${formatResourcesZh(want)}。`,
        messageEn: `${actor.name} proposed trading ${formatResourcesEn(give)} for ${formatResourcesEn(want)}.`,
        now,
      });
      return state;
    }

    case 'accept_trade_partner': {
      if (
        state.subPhase !== 'main_actions' ||
        !state.activeTrade ||
        state.activeTrade.status !== 'open'
      ) {
        throw new EngineRuleError(
          'genericError',
          'No open domestic trade to finalize.'
        );
      }
      const trade = state.activeTrade;
      if (action.tradeId && action.tradeId !== trade.id) {
        throw new EngineRuleError('genericError', 'Trade offer ID mismatch.');
      }
      if (!trade.acceptedBy.includes(action.partnerPlayerId)) {
        throw new EngineRuleError(
          'genericError',
          'Selected partner has not accepted this trade offer.'
        );
      }

      const partner = state.players.find(
        (p) => p.id === action.partnerPlayerId
      );
      if (!partner) {
        throw new EngineRuleError('genericError', 'Unknown trade partner.');
      }

      if (!canAffordCost(actor.resources, trade.give)) {
        throw new EngineRuleError(
          'insufficientResources',
          'You no longer hold the offered resources.'
        );
      }
      if (!canAffordCost(partner.resources, trade.want)) {
        throw new EngineRuleError(
          'insufficientResources',
          'Trade partner no longer holds the requested resources.'
        );
      }

      for (const r of ALL_RESOURCES) {
        actor.resources[r] = actor.resources[r] - trade.give[r] + trade.want[r];
        partner.resources[r] =
          partner.resources[r] - trade.want[r] + trade.give[r];
      }

      state.activeTrade = null;

      appendLog(state, {
        category: 'trade',
        player: actor,
        key: 'completedTrade',
        params: {
          player: actor.name,
          partner: partner.name,
          give: trade.give,
          want: trade.want,
        },
        message: `${actor.name} 與 ${partner.name} 完成交易：以 ${formatResourcesZh(trade.give)} 換取 ${formatResourcesZh(trade.want)}。`,
        messageEn: `${actor.name} traded ${formatResourcesEn(trade.give)} with ${partner.name} for ${formatResourcesEn(trade.want)}.`,
        now,
      });
      return state;
    }

    case 'cancel_trade': {
      if (!state.activeTrade) {
        throw new EngineRuleError('genericError', 'No active trade to cancel.');
      }
      if (action.tradeId && action.tradeId !== state.activeTrade.id) {
        throw new EngineRuleError('genericError', 'Trade offer ID mismatch.');
      }

      state.activeTrade = null;
      appendLog(state, {
        category: 'trade',
        player: actor,
        key: 'cancelledTrade',
        params: { player: actor.name },
        message: `${actor.name} 撤回了貿易提案。`,
        messageEn: `${actor.name} cancelled the trade offer.`,
        now,
      });
      return state;
    }

    case 'maritime_trade': {
      if (state.subPhase !== 'main_actions') {
        throw new EngineRuleError(
          'genericError',
          'Maritime trade is only allowed during your main actions phase.'
        );
      }
      const { giveResource, wantResource } = action;
      if (
        !ALL_RESOURCES.includes(giveResource) ||
        !ALL_RESOURCES.includes(wantResource)
      ) {
        throw new EngineRuleError('genericError', 'Invalid resource type.');
      }
      if (giveResource === wantResource) {
        throw new EngineRuleError(
          'invalidTradeSameResource',
          'Cannot trade a resource for the exact same resource.'
        );
      }

      const rate = getPlayerMaritimeRates(state, actor.id)[giveResource];
      const giveAmount = action.giveAmount ?? rate;
      if (
        !Number.isInteger(giveAmount) ||
        giveAmount < rate ||
        giveAmount % rate !== 0
      ) {
        throw new EngineRuleError(
          'genericError',
          `Maritime trade for ${giveResource} requires multiples of ${rate}:1 (got ${giveAmount}).`
        );
      }
      const wantAmount = giveAmount / rate;

      if (actor.resources[giveResource] < giveAmount) {
        throw new EngineRuleError(
          'insufficientResources',
          `Need ${giveAmount} ${giveResource} for this ${rate}:1 maritime trade.`
        );
      }
      if (state.bank[wantResource] < wantAmount) {
        throw new EngineRuleError(
          'bankShortage',
          `Bank does not have ${wantAmount} ${wantResource} remaining.`
        );
      }

      actor.resources[giveResource] -= giveAmount;
      state.bank[giveResource] += giveAmount;
      state.bank[wantResource] -= wantAmount;
      actor.resources[wantResource] += wantAmount;

      appendLog(state, {
        category: 'trade',
        player: actor,
        key: 'maritimeTrade',
        params: {
          player: actor.name,
          give: giveResource,
          giveCount: giveAmount,
          want: wantResource,
          wantCount: wantAmount,
        },
        message: `${actor.name} 透過海港／國庫以 ${giveAmount} 張${RESOURCE_LORE[giveResource].shortNameZh} 兌換了 ${wantAmount} 張${RESOURCE_LORE[wantResource].shortNameZh}。`,
        messageEn: `${actor.name} traded ${giveAmount} ${RESOURCE_LORE[giveResource].catanNameEn} for ${wantAmount} ${RESOURCE_LORE[wantResource].catanNameEn} (${rate}:1).`,
        now,
      });
      return state;
    }

    case 'end_turn': {
      if (state.subPhase !== 'main_actions') {
        throw new EngineRuleError(
          'genericError',
          'You cannot end your turn before resolving mandatory actions.'
        );
      }

      state.activeTrade = null;
      appendLog(state, {
        category: 'system',
        player: actor,
        key: 'turnEnded',
        params: { player: actor.name },
        message: `${actor.name} 結束了本回合行動。`,
        messageEn: `${actor.name} ended their turn.`,
        now,
      });

      // Official 5-8 Player Catan Special Building Phase:
      // Rotate clockwise through other players who can actually afford at least one build/dev-card!
      if (state.players.length >= 5) {
        const eligibleSpecialBuilders: string[] = [];
        for (let offset = 1; offset < state.players.length; offset++) {
          const idx = (state.activePlayerIndex + offset) % state.players.length;
          const candidate = state.players[idx];
          if (canPlayerDoAnySpecialBuild(state, candidate.id, topology)) {
            eligibleSpecialBuilders.push(candidate.id);
          }
        }

        if (eligibleSpecialBuilders.length > 0) {
          state.subPhase = 'special_build';
          state.specialBuildPlayerId = eligibleSpecialBuilders.shift()!;
          state.specialBuildQueue = eligibleSpecialBuilders;
          return state;
        }
      }

      startNextMainTurn(state, now);
      return state;
    }

    default:
      throw new EngineRuleError(
        'genericError',
        `Unsupported action '${(action as { type: string }).type}'.`
      );
  }
}

/**
 * Non-throwing wrapper around `applyAction` for WebSocket servers and UI reducers.
 */
export function validateAndApplyAction(
  state: GameState,
  actorPlayerId: string,
  action: ClientAction,
  options: ApplyActionOptions = {}
): ApplyActionResult {
  try {
    const nextState = applyAction(state, actorPlayerId, action, options);
    return {
      ok: true,
      state: nextState,
      diceRoll:
        action.type === 'roll_dice'
          ? (nextState.lastDiceRoll ?? undefined)
          : undefined,
      producingHexIds: nextState.producingHexIds,
    };
  } catch (err) {
    if (err instanceof EngineRuleError) {
      return {
        ok: false,
        errorCode: err.code,
        errorMessage: err.message,
        state,
      };
    }
    return {
      ok: false,
      errorCode: 'genericError',
      errorMessage: err instanceof Error ? err.message : String(err),
      state,
    };
  }
}

export function getValidActions(
  state: GameState,
  forPlayerId?: string | null
): ValidPlacements {
  return computeValidPlacements(state, forPlayerId);
}

/**
 * Produces a strictly sanitized `ClientGameView` for `viewerPlayerId`:
 * - Strips server PRNG `seed` and unbought `devDeck` cards (exposes only `devDeckCount`).
 * - Hides opponents' exact `hand`, unplayed `devCards`, and `totalVP` during active play.
 * - Reveals all hands, VP relic IDs, and final `totalVP` once `state.phase === 'finished'`.
 */
export function sanitizeGameForPlayer(
  state: GameState,
  viewerPlayerId: string | null,
  options: { revealAll?: boolean } = {}
): ClientGameView {
  const topology = getTopologyForState(state);
  const isFinished = state.phase === 'finished';
  const revealAll = Boolean(options.revealAll) || isFinished;

  const players: PublicPlayerView[] = state.players.map((p) => {
    const isSelf = viewerPlayerId !== null && p.id === viewerPlayerId;
    const showPrivate = isSelf || revealAll;

    const view: PublicPlayerView = {
      id: p.id,
      name: p.name,
      house: p.house,
      seatIndex: p.seatIndex,
      isAi: p.isAi,
      connected: p.connected,
      isSelf,
      resourceCount: countTotalResources(p.resources),
      devCardCount: p.devCards.length,
      playedKnights: p.playedKnights,
      playedDevCards: cloneDevCardsList(p.playedDevCards),
      hasPlayedDevCardThisTurn: p.hasPlayedDevCardThisTurn,
      remainingPieces: { ...p.remainingPieces },
      longestRoadLength: p.longestRoadLength,
      hasLongestRoad: p.hasLongestRoad,
      hasLargestArmy: p.hasLargestArmy,
      publicVP: p.publicVP,
    };

    if (showPrivate) {
      view.hand = cloneResourceMap(p.resources);
      view.devCards = cloneDevCardsList(p.devCards);
      view.totalVP = p.totalVP;
    }

    if (isFinished) {
      view.revealedVpCards = p.devCards
        .filter((c) => c.type === 'victory_point' && c.vpCardId !== undefined)
        .map((c) => c.vpCardId as VpCardId);
    }

    return view;
  });

  const validMoves = computeValidPlacements(state, viewerPlayerId, topology);

  return {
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
    specialBuildPlayerId: state.specialBuildPlayerId ?? null,
    selfPlayerId: viewerPlayerId,
    hexes: cloneHexesMap(state.hexes),
    hexOrder: [...state.hexOrder],
    vertices: cloneVerticesMap(state.vertices),
    edges: cloneEdgesMap(state.edges),
    harbors: cloneHarborsList(state.harbors),
    robberHexId: state.robberHexId,
    players,
    bank: cloneResourceMap(state.bank),
    devDeckCount: state.devDeck.length,
    longestRoadHolderId: state.longestRoadHolderId,
    largestArmyHolderId: state.largestArmyHolderId,
    pendingDiscardByPlayerId: { ...state.pendingDiscardByPlayerId },
    stealCandidates: [...state.stealCandidates],
    freeRoadsRemaining: state.freeRoadsRemaining,
    activeTrade: cloneTradeOffer(state.activeTrade),
    lastPlacedSettlementVertexId: state.lastPlacedSettlementVertexId,
    lastDiceRoll: state.lastDiceRoll ? { ...state.lastDiceRoll } : null,
    producingHexIds: [...state.producingHexIds],
    rollHistory: [...state.rollHistory],
    winnerId: state.winnerId,
    validMoves,
    log: cloneLogEntries(state.log),
    updatedAt: state.updatedAt,
  };
}
