/**
 * Realm of Westeros: Catan — Authoritative Multiplayer Room & AI Turn Manager
 *
 * Manages 3–8 player rooms across 19 / 30 / 37-hex Westeros maps:
 * - Room creation with themed 4-letter Westeros codes + reconnect playerTokens
 * - Seamless seat join, house switching (all 8 Great Houses), & disconnect/reconnect
 * - Host management of AI Great House Lords, player counts (3–8), & map presets
 * - Authoritative `src/engine` validation & per-player state sanitization
 * - Paced AI turn scheduler (~550–850ms) covering setup, turns, 7-roll discards,
 *   open trade responses, and 5–8p Special Building Phase
 * - Live Ravens Scroll chat & automatic empty-room garbage collection
 */

import crypto from 'crypto';
import type WebSocket from 'ws';
import {
  ALL_HOUSES,
  ALL_MAP_PRESETS,
  BoardSetupMode,
  ChatMessage,
  ClientAction,
  ClientMessage,
  GameState,
  getDefaultMapPresetForPlayerCount,
  HouseId,
  MapPresetId,
  MaxPlayerCount,
  PublicRoomSummary,
  RoomLobbyState,
  RoomSeat,
  ServerMessage,
} from '../shared/types';
import { HOUSE_LORE } from '../shared/gotLore';
import {
  chooseAiAction,
  createInitialGameState,
  getNextAiActorId,
  RngFn,
  sanitizeGameForPlayer,
  validateAndApplyAction,
} from '../engine';

const WESTEROS_ROOM_WORDS = [
  'WOLF',
  'FIRE',
  'IRON',
  'ROSE',
  'STAG',
  'LION',
  'GOLD',
  'VALE',
  'SUNS',
  'SNOW',
  'WALL',
  'KING',
  'KEEP',
  'SALT',
  'CROW',
  'EYRE',
  'PYKE',
  'DORN',
  'MIST',
  'OATH',
  'LORD',
  'WINE',
  'HORN',
  'STAR',
  'BEAR',
  'HIGH',
  'GREY',
  'ROCK',
  'SAND',
  'TIDE',
] as const;

const FALLBACK_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const MAP_PRESET_RANK: Record<MapPresetId, number> = {
  standard_19: 0,
  extended_30: 1,
  grand_37: 2,
};

const MAX_CHAT_HISTORY = 100;
const MAX_PLAYER_NAME_LEN = 28;
const MAX_CHAT_LEN = 280;
const EMPTY_ROOM_GC_MS = 10 * 60 * 1000;

interface InternalSeat {
  seatIndex: number;
  playerId: string | null;
  playerToken: string | null;
  name: string | null;
  house: HouseId | null;
  isAi: boolean;
  isHost: boolean;
  connected: boolean;
  socket: WebSocket | null;
}

interface InternalRoom {
  roomCode: string;
  hostPlayerId: string;
  maxPlayers: MaxPlayerCount;
  mapPreset: MapPresetId;
  setupMode: BoardSetupMode;
  status: 'lobby' | 'in_game' | 'finished';
  seats: InternalSeat[];
  chat: ChatMessage[];
  game: GameState | null;
  aiTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

interface SocketBinding {
  roomCode: string;
  playerId: string;
}

export interface RoomManagerOptions {
  /** Min/max delay (ms) between automated AI steps; defaults to [550, 850] */
  aiStepDelayMs?: [number, number];
  /** Optional custom RNG for deterministic tests */
  rng?: RngFn;
  /** Optional room idle GC timeout in ms */
  emptyRoomGcMs?: number;
}

function isValidHouse(value: unknown): value is HouseId {
  return typeof value === 'string' && (ALL_HOUSES as readonly string[]).includes(value);
}

function isValidMapPreset(value: unknown): value is MapPresetId {
  return (
    typeof value === 'string' &&
    (ALL_MAP_PRESETS as readonly string[]).includes(value)
  );
}

function isValidSetupMode(value: unknown): value is BoardSetupMode {
  return value === 'balanced' || value === 'classic';
}

function clampMaxPlayers(value: unknown, fallback: MaxPlayerCount = 4): MaxPlayerCount {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return fallback;
  }
  const clamped = Math.min(8, Math.max(3, value));
  return clamped as MaxPlayerCount;
}

/**
 * Ensures the selected map preset can comfortably host `playerCount` seats
 * (auto-upgrades smaller maps while permitting host overrides to larger maps).
 */
export function resolveMapPresetForPlayers(
  playerCount: number,
  requested?: MapPresetId
): MapPresetId {
  const minPreset = getDefaultMapPresetForPlayerCount(playerCount);
  if (requested && isValidMapPreset(requested)) {
    return MAP_PRESET_RANK[requested] >= MAP_PRESET_RANK[minPreset]
      ? requested
      : minPreset;
  }
  return minPreset;
}

function sanitizeDisplayName(raw: unknown, fallback = 'Westeros Lord'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallback;
  return trimmed.slice(0, MAX_PLAYER_NAME_LEN);
}

function cryptoRandomFloat(): number {
  return crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
}

function createEmptySeat(seatIndex: number): InternalSeat {
  return {
    seatIndex,
    playerId: null,
    playerToken: null,
    name: null,
    house: null,
    isAi: false,
    isHost: false,
    connected: false,
    socket: null,
  };
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketBindings = new Map<WebSocket, SocketBinding>();
  private readonly aiStepDelayMs: [number, number];
  private readonly rng: RngFn;
  private readonly emptyRoomGcMs: number;
  private disposed = false;

  constructor(options: RoomManagerOptions = {}) {
    this.aiStepDelayMs = options.aiStepDelayMs ?? [550, 850];
    this.rng = options.rng ?? cryptoRandomFloat;
    this.emptyRoomGcMs = options.emptyRoomGcMs ?? EMPTY_ROOM_GC_MS;
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public getPublicRooms(): PublicRoomSummary[] {
    const summaries: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      const filled = room.seats.filter((s) => s.playerId !== null);
      const humans = filled.filter((s) => !s.isAi);
      const ais = filled.filter((s) => s.isAi);
      const hostSeat =
        room.seats.find((s) => s.playerId === room.hostPlayerId) ?? humans[0];

      // Skip orphaned lobbies with zero connected humans
      if (room.status === 'lobby' && humans.every((h) => !h.connected)) {
        continue;
      }

      summaries.push({
        roomCode: room.roomCode,
        hostName: hostSeat?.name ?? 'Host',
        maxSeats: room.maxPlayers,
        maxPlayers: room.maxPlayers,
        mapPreset: room.mapPreset,
        filledSeats: filled.length,
        humanCount: humans.length,
        aiCount: ais.length,
        setupMode: room.setupMode,
        status: room.status,
      });
    }
    return summaries.sort((a, b) => {
      if (a.status === 'lobby' && b.status !== 'lobby') return -1;
      if (a.status !== 'lobby' && b.status === 'lobby') return 1;
      return a.roomCode.localeCompare(b.roomCode);
    });
  }

  public handleMessage(ws: WebSocket, msg: ClientMessage): void {
    if (this.disposed) return;

    switch (msg.type) {
      case 'ping':
        this.send(ws, { type: 'pong' });
        return;
      case 'create_room':
        this.handleCreateRoom(ws, msg);
        return;
      case 'join_room':
        this.handleJoinRoom(ws, msg);
        return;
      case 'reconnect_room':
        this.handleReconnectRoom(ws, msg);
        return;
      case 'leave_room':
        this.handleLeaveRoom(ws);
        return;
      case 'select_house':
        this.handleSelectHouse(ws, msg.house);
        return;
      case 'update_room_settings':
        this.handleUpdateRoomSettings(ws, msg);
        return;
      case 'add_ai':
        this.handleAddAi(ws, msg.seatIndex, msg.house);
        return;
      case 'remove_ai':
        this.handleRemoveAi(ws, msg.seatIndex);
        return;
      case 'start_game':
        this.handleStartGame(ws);
        return;
      case 'rematch':
        this.handleRematch(ws, msg.setupMode, msg.mapPreset);
        return;
      case 'game_action':
        this.handleGameAction(ws, msg.action);
        return;
      case 'send_chat':
        this.handleSendChat(ws, msg.text);
        return;
      default:
        this.sendError(ws, 'UNKNOWN_MESSAGE', 'Unsupported message type.');
    }
  }

  public handleDisconnect(ws: WebSocket): void {
    const binding = this.socketBindings.get(ws);
    if (!binding) return;
    this.socketBindings.delete(ws);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;

    const seat = room.seats.find((s) => s.playerId === binding.playerId);
    // Guard against stale socket closing after client already reconnected on a new socket
    if (!seat || seat.socket !== ws) return;

    seat.socket = null;
    seat.connected = false;

    if (room.game) {
      const gamePlayer = room.game.players.find((p) => p.id === seat.playerId);
      if (gamePlayer) {
        gamePlayer.connected = false;
      }
    }

    this.broadcastLobbyState(room);
    if (room.game) {
      this.broadcastGameState(room);
    }

    this.scheduleEmptyRoomGcIfNeeded(room);
  }

  public dispose(): void {
    this.disposed = true;
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.socketBindings.clear();
  }

  // --------------------------------------------------------------------------
  // Room Lifecycle Handlers
  // --------------------------------------------------------------------------

  private handleCreateRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'create_room' }>
  ): void {
    this.detachSocketFromCurrentRoom(ws, true);

    const maxPlayers = clampMaxPlayers(msg.maxPlayers ?? msg.maxSeats, 4);
    const mapPreset = resolveMapPresetForPlayers(maxPlayers, msg.mapPreset);
    const setupMode: BoardSetupMode = isValidSetupMode(msg.setupMode)
      ? msg.setupMode
      : 'balanced';
    const house: HouseId = isValidHouse(msg.house) ? msg.house : 'stark';
    const playerName = sanitizeDisplayName(msg.playerName, 'Westeros Host');

    const roomCode = this.generateUniqueRoomCode();
    const playerId = this.generateId('p');
    const playerToken = this.generateId('tok');

    const seats: InternalSeat[] = [];
    for (let i = 0; i < maxPlayers; i++) {
      seats.push(createEmptySeat(i));
    }
    seats[0] = {
      seatIndex: 0,
      playerId,
      playerToken,
      name: playerName,
      house,
      isAi: false,
      isHost: true,
      connected: true,
      socket: ws,
    };

    const room: InternalRoom = {
      roomCode,
      hostPlayerId: playerId,
      maxPlayers,
      mapPreset,
      setupMode,
      status: 'lobby',
      seats,
      chat: [],
      game: null,
      aiTimer: null,
      cleanupTimer: null,
      createdAt: Date.now(),
    };

    this.rooms.set(roomCode, room);
    this.socketBindings.set(ws, { roomCode, playerId });

    this.send(ws, {
      type: 'room_joined',
      roomCode,
      playerId,
      playerToken,
      lobby: this.toPublicLobby(room),
      game: null,
    });
  }

  private handleJoinRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'join_room' }>
  ): void {
    const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
    const room = this.rooms.get(code);
    if (!room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', `Room '${code}' was not found.`);
      return;
    }

    // Seamless token-based reconnect via join_room
    if (typeof msg.playerToken === 'string' && msg.playerToken.trim()) {
      const existingSeat = room.seats.find(
        (s) => !s.isAi && s.playerToken === msg.playerToken
      );
      if (existingSeat && existingSeat.playerId) {
        this.attachSocketToExistingSeat(ws, room, existingSeat);
        return;
      }
    }

    if (room.status !== 'lobby') {
      this.sendError(
        ws,
        'GAME_ALREADY_STARTED',
        'This match has already begun. Reconnect with your seat token to rejoin.'
      );
      return;
    }

    this.detachSocketFromCurrentRoom(ws, true);

    const openSeat = room.seats.find((s) => s.playerId === null);
    if (!openSeat) {
      this.sendError(ws, 'ROOM_FULL', 'All seats in this room are filled.');
      return;
    }

    const usedHouses = this.getUsedHouses(room);
    const chosenHouse: HouseId =
      isValidHouse(msg.house) && !usedHouses.has(msg.house)
        ? msg.house
        : this.pickFirstUnusedHouse(usedHouses);

    const playerId = this.generateId('p');
    const playerToken = this.generateId('tok');
    const playerName = sanitizeDisplayName(
      msg.playerName,
      `Lord ${openSeat.seatIndex + 1}`
    );

    openSeat.playerId = playerId;
    openSeat.playerToken = playerToken;
    openSeat.name = playerName;
    openSeat.house = chosenHouse;
    openSeat.isAi = false;
    openSeat.isHost = false;
    openSeat.connected = true;
    openSeat.socket = ws;

    this.cancelEmptyRoomGc(room);
    this.socketBindings.set(ws, { roomCode: room.roomCode, playerId });

    const lobby = this.toPublicLobby(room);
    this.send(ws, {
      type: 'room_joined',
      roomCode: room.roomCode,
      playerId,
      playerToken,
      lobby,
      game: null,
    });
    this.broadcastLobbyState(room, playerId);
  }

  private handleReconnectRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'reconnect_room' }>
  ): void {
    const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
    const room = this.rooms.get(code);
    if (!room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', `Room '${code}' no longer exists.`);
      return;
    }

    const seat = room.seats.find(
      (s) => !s.isAi && s.playerToken && s.playerToken === msg.playerToken
    );
    if (!seat || !seat.playerId) {
      this.sendError(
        ws,
        'INVALID_TOKEN',
        'Seat token is invalid or expired for this room.'
      );
      return;
    }

    this.attachSocketToExistingSeat(ws, room, seat);
  }

  private attachSocketToExistingSeat(
    ws: WebSocket,
    room: InternalRoom,
    seat: InternalSeat
  ): void {
    if (!seat.playerId || !seat.playerToken) return;

    const currentBinding = this.socketBindings.get(ws);
    if (
      currentBinding &&
      (currentBinding.roomCode !== room.roomCode ||
        currentBinding.playerId !== seat.playerId)
    ) {
      this.detachSocketFromCurrentRoom(ws, true);
    }

    // Detach stale previous socket cleanly without triggering disconnect broadcast
    if (seat.socket && seat.socket !== ws) {
      const oldSocket = seat.socket;
      this.socketBindings.delete(oldSocket);
      seat.socket = null;
      try {
        oldSocket.close(4001, 'Reconnected from another tab/session');
      } catch {
        // ignore close error on dead socket
      }
    }

    seat.socket = ws;
    seat.connected = true;
    this.cancelEmptyRoomGc(room);
    this.socketBindings.set(ws, {
      roomCode: room.roomCode,
      playerId: seat.playerId,
    });

    if (room.game) {
      const gamePlayer = room.game.players.find((p) => p.id === seat.playerId);
      if (gamePlayer) {
        gamePlayer.connected = true;
      }
    }

    const lobby = this.toPublicLobby(room);
    const sanitizedGame = room.game
      ? sanitizeGameForPlayer(room.game, seat.playerId)
      : null;

    this.send(ws, {
      type: 'room_joined',
      roomCode: room.roomCode,
      playerId: seat.playerId,
      playerToken: seat.playerToken,
      lobby,
      game: sanitizedGame,
    });

    this.broadcastLobbyState(room, seat.playerId);
    if (room.game) {
      this.broadcastGameState(room, seat.playerId);
    }
  }

  private handleLeaveRoom(ws: WebSocket): void {
    this.detachSocketFromCurrentRoom(ws, true);
  }

  private detachSocketFromCurrentRoom(ws: WebSocket, explicitLeave: boolean): void {
    const binding = this.socketBindings.get(ws);
    if (!binding) return;
    this.socketBindings.delete(ws);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;

    const seat = room.seats.find((s) => s.playerId === binding.playerId);
    if (!seat) return;
    if (seat.socket === ws) {
      seat.socket = null;
    }

    if (room.status === 'lobby' && explicitLeave) {
      const wasHost = seat.isHost;
      room.seats[seat.seatIndex] = createEmptySeat(seat.seatIndex);

      const remainingHumans = room.seats.filter(
        (s) => s.playerId !== null && !s.isAi
      );
      if (remainingHumans.length === 0) {
        this.destroyRoom(room, 'All human players left the lobby.');
        return;
      }

      if (wasHost) {
        const nextHost =
          remainingHumans.find((s) => s.connected) ?? remainingHumans[0];
        nextHost.isHost = true;
        room.hostPlayerId = nextHost.playerId!;
      }

      this.broadcastLobbyState(room);
      return;
    }

    // In-game or finished leave: keep seat record so match continuity & reconnect remain intact
    seat.connected = false;
    if (room.game) {
      const gp = room.game.players.find((p) => p.id === seat.playerId);
      if (gp) gp.connected = false;
    }

    this.broadcastLobbyState(room);
    if (room.game) {
      this.broadcastGameState(room);
    }
    this.scheduleEmptyRoomGcIfNeeded(room);
  }

  // --------------------------------------------------------------------------
  // Lobby Configuration Handlers
  // --------------------------------------------------------------------------

  private handleSelectHouse(ws: WebSocket, house: HouseId): void {
    const ctx = this.requireSeatedClient(ws);
    if (!ctx) return;
    const { room, seat } = ctx;

    if (room.status !== 'lobby') {
      this.sendError(ws, 'GAME_ALREADY_STARTED', 'Cannot change House after match start.');
      return;
    }
    if (!isValidHouse(house)) {
      this.sendError(ws, 'INVALID_HOUSE', `Unknown Great House '${String(house)}'.`);
      return;
    }

    const takenByOther = room.seats.some(
      (s) => s.playerId !== null && s.playerId !== seat.playerId && s.house === house
    );
    if (takenByOther) {
      this.sendError(
        ws,
        'HOUSE_TAKEN',
        'That Great House is already sworn to another lord in this room.'
      );
      return;
    }

    seat.house = house;
    this.broadcastLobbyState(room);
  }

  private handleUpdateRoomSettings(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'update_room_settings' }>
  ): void {
    const ctx = this.requireHostClient(ws);
    if (!ctx) return;
    const { room } = ctx;

    if (room.status !== 'lobby') {
      this.sendError(ws, 'GAME_ALREADY_STARTED', 'Cannot change room settings mid-match.');
      return;
    }

    const requestedMaxRaw = msg.maxPlayers ?? msg.maxSeats;
    const nextMaxPlayers =
      requestedMaxRaw !== undefined
        ? clampMaxPlayers(requestedMaxRaw, room.maxPlayers)
        : room.maxPlayers;

    if (nextMaxPlayers < room.maxPlayers) {
      const humanSeats = room.seats.filter((s) => s.playerId !== null && !s.isAi);
      if (humanSeats.length > nextMaxPlayers) {
        this.sendError(
          ws,
          'SEATS_OCCUPIED',
          `Cannot reduce seats to ${nextMaxPlayers} while ${humanSeats.length} human players are seated.`
        );
        return;
      }

      // Preserve all humans first, then as many AIs as fit
      const aiSeats = room.seats.filter((s) => s.playerId !== null && s.isAi);
      const keptSeats = [
        ...humanSeats,
        ...aiSeats.slice(0, Math.max(0, nextMaxPlayers - humanSeats.length)),
      ];
      const rebuilt: InternalSeat[] = [];
      for (let i = 0; i < nextMaxPlayers; i++) {
        const existing = keptSeats[i];
        if (existing) {
          existing.seatIndex = i;
          rebuilt.push(existing);
        } else {
          rebuilt.push(createEmptySeat(i));
        }
      }
      room.seats = rebuilt;
    } else if (nextMaxPlayers > room.maxPlayers) {
      for (let i = room.maxPlayers; i < nextMaxPlayers; i++) {
        room.seats.push(createEmptySeat(i));
      }
    }

    const maxPlayersChanged = nextMaxPlayers !== room.maxPlayers;
    room.maxPlayers = nextMaxPlayers;

    if (msg.mapPreset !== undefined) {
      room.mapPreset = resolveMapPresetForPlayers(room.maxPlayers, msg.mapPreset);
    } else if (maxPlayersChanged) {
      room.mapPreset = getDefaultMapPresetForPlayerCount(room.maxPlayers);
    }

    if (msg.setupMode !== undefined && isValidSetupMode(msg.setupMode)) {
      room.setupMode = msg.setupMode;
    }

    this.broadcastLobbyState(room);
  }

  private handleAddAi(
    ws: WebSocket,
    requestedSeatIndex?: number,
    requestedHouse?: HouseId
  ): void {
    const ctx = this.requireHostClient(ws);
    if (!ctx) return;
    const { room } = ctx;

    if (room.status !== 'lobby') {
      this.sendError(ws, 'GAME_ALREADY_STARTED', 'Cannot add AI Lords after match start.');
      return;
    }

    let targetSeat: InternalSeat | undefined;
    if (
      typeof requestedSeatIndex === 'number' &&
      Number.isInteger(requestedSeatIndex) &&
      requestedSeatIndex >= 0 &&
      requestedSeatIndex < room.seats.length &&
      room.seats[requestedSeatIndex].playerId === null
    ) {
      targetSeat = room.seats[requestedSeatIndex];
    } else {
      targetSeat = room.seats.find((s) => s.playerId === null);
    }

    if (!targetSeat) {
      this.sendError(ws, 'ROOM_FULL', 'No open seats remaining for an AI Lord.');
      return;
    }

    const usedHouses = this.getUsedHouses(room);
    const house: HouseId =
      isValidHouse(requestedHouse) && !usedHouses.has(requestedHouse)
        ? requestedHouse
        : this.pickFirstUnusedHouse(usedHouses);

    targetSeat.playerId = this.generateId('ai');
    targetSeat.playerToken = null;
    targetSeat.name = HOUSE_LORE[house].aiLordNameZh;
    targetSeat.house = house;
    targetSeat.isAi = true;
    targetSeat.isHost = false;
    targetSeat.connected = true;
    targetSeat.socket = null;

    this.broadcastLobbyState(room);
  }

  private handleRemoveAi(ws: WebSocket, seatIndex: number): void {
    const ctx = this.requireHostClient(ws);
    if (!ctx) return;
    const { room } = ctx;

    if (room.status !== 'lobby') {
      this.sendError(ws, 'GAME_ALREADY_STARTED', 'Cannot remove AI Lords after match start.');
      return;
    }

    if (
      !Number.isInteger(seatIndex) ||
      seatIndex < 0 ||
      seatIndex >= room.seats.length
    ) {
      this.sendError(ws, 'INVALID_SEAT', 'Invalid seat index.');
      return;
    }

    const target = room.seats[seatIndex];
    if (!target.playerId || !target.isAi) {
      this.sendError(ws, 'NOT_AN_AI_SEAT', 'Selected seat does not contain an AI Lord.');
      return;
    }

    room.seats[seatIndex] = createEmptySeat(seatIndex);
    this.broadcastLobbyState(room);
  }

  // --------------------------------------------------------------------------
  // Match Start, Rematch & Authoritative Gameplay Actions
  // --------------------------------------------------------------------------

  private handleStartGame(ws: WebSocket): void {
    const ctx = this.requireHostClient(ws);
    if (!ctx) return;
    const { room } = ctx;

    if (room.status !== 'lobby') {
      this.sendError(ws, 'GAME_ALREADY_STARTED', 'Match has already started.');
      return;
    }

    const filledSeats = room.seats.filter((s) => s.playerId !== null);
    if (filledSeats.length < 2) {
      this.sendError(
        ws,
        'NOT_ENOUGH_PLAYERS',
        'At least 2 players (or AI Great House Lords) are required to start.'
      );
      return;
    }

    this.launchMatchForRoom(room, room.setupMode, room.mapPreset);
  }

  private handleRematch(
    ws: WebSocket,
    setupMode?: BoardSetupMode,
    mapPreset?: MapPresetId
  ): void {
    const ctx = this.requireHostClient(ws);
    if (!ctx) return;
    const { room } = ctx;

    if (room.status === 'lobby') {
      this.handleStartGame(ws);
      return;
    }

    const nextSetupMode = isValidSetupMode(setupMode) ? setupMode : room.setupMode;
    const nextMapPreset = mapPreset
      ? resolveMapPresetForPlayers(
          room.seats.filter((s) => s.playerId !== null).length,
          mapPreset
        )
      : room.mapPreset;

    this.launchMatchForRoom(room, nextSetupMode, nextMapPreset);
  }

  private launchMatchForRoom(
    room: InternalRoom,
    setupMode: BoardSetupMode,
    mapPreset: MapPresetId
  ): void {
    this.clearAiTimer(room);

    const filledSeats = room.seats.filter((s) => s.playerId !== null);
    const resolvedPreset = resolveMapPresetForPlayers(
      filledSeats.length,
      mapPreset
    );
    room.setupMode = setupMode;
    room.mapPreset = resolvedPreset;
    room.status = 'in_game';

    const seed = Math.max(1, Math.floor(this.rng() * 0x7fffffff));
    const game = createInitialGameState({
      roomCode: room.roomCode,
      setupMode,
      mapPreset: resolvedPreset,
      maxPlayers: clampMaxPlayers(filledSeats.length, room.maxPlayers),
      seed,
      rng: this.rng,
      players: filledSeats.map((s, idx) => ({
        id: s.playerId!,
        name: s.name ?? HOUSE_LORE[s.house ?? 'stark'].aiLordNameZh,
        house: s.house ?? ALL_HOUSES[idx % ALL_HOUSES.length],
        isAi: s.isAi,
        connected: s.isAi ? true : s.connected,
        seatIndex: idx,
      })),
    });

    room.game = game;

    this.broadcastGameState(room, undefined, true);
    this.scheduleAiTurnIfNeeded(room);
  }

  private handleGameAction(ws: WebSocket, action: ClientAction): void {
    const ctx = this.requireSeatedClient(ws);
    if (!ctx) return;
    const { room, seat } = ctx;

    if (!room.game || room.status === 'lobby') {
      this.sendError(ws, 'GAME_NOT_STARTED', 'The match has not started yet.');
      return;
    }
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
      this.sendError(ws, 'INVALID_ACTION', 'Malformed game action.');
      return;
    }

    const result = validateAndApplyAction(room.game, seat.playerId!, action, {
      rng: this.rng,
    });

    if (!result.ok) {
      this.sendError(ws, result.errorCode, result.errorMessage);
      return;
    }

    const wasFinished = room.status === 'finished';
    room.game = result.state;
    if (room.game.phase === 'finished') {
      room.status = 'finished';
      this.clearAiTimer(room);
    }

    if (result.diceRoll) {
      this.broadcast(room, {
        type: 'dice_rolled',
        roll: result.diceRoll,
        producingHexIds: result.producingHexIds,
      });
    }

    const includeLobby = !wasFinished && room.status === 'finished';
    this.broadcastGameState(room, undefined, includeLobby);

    if (room.game.phase !== 'finished') {
      this.scheduleAiTurnIfNeeded(room);
    }
  }

  // --------------------------------------------------------------------------
  // AI Turn Scheduler (~550–850ms paced steps)
  // --------------------------------------------------------------------------

  private scheduleAiTurnIfNeeded(room: InternalRoom): void {
    if (this.disposed || !room.game || room.game.phase === 'finished') {
      this.clearAiTimer(room);
      return;
    }

    const nextAiId = getNextAiActorId(room.game);
    if (!nextAiId) {
      this.clearAiTimer(room);
      return;
    }

    if (room.aiTimer) {
      return;
    }

    const [minMs, maxMs] = this.aiStepDelayMs;
    const span = Math.max(0, maxMs - minMs);
    const delayMs = Math.round(minMs + this.rng() * span);

    room.aiTimer = setTimeout(() => {
      room.aiTimer = null;
      this.executeAiStep(room);
    }, delayMs);
  }

  private executeAiStep(room: InternalRoom): void {
    if (this.disposed || !room.game || room.game.phase === 'finished') {
      return;
    }

    const aiId = getNextAiActorId(room.game);
    if (!aiId) return;

    const chosen = chooseAiAction(room.game, aiId, { rng: this.rng });
    if (!chosen) return;

    let result = validateAndApplyAction(room.game, aiId, chosen, {
      rng: this.rng,
    });

    // Defensive fallback so an AI seat can never stall a room
    if (!result.ok) {
      if (room.game.subPhase === 'special_build') {
        result = validateAndApplyAction(
          room.game,
          aiId,
          { type: 'end_special_build' },
          { rng: this.rng }
        );
      } else if (room.game.subPhase === 'main_actions') {
        result = validateAndApplyAction(
          room.game,
          aiId,
          { type: 'end_turn' },
          { rng: this.rng }
        );
      }
    }

    if (!result.ok) {
      return;
    }

    const wasFinished = room.status === 'finished';
    room.game = result.state;
    if (room.game.phase === 'finished') {
      room.status = 'finished';
      this.clearAiTimer(room);
    }

    if (result.diceRoll) {
      this.broadcast(room, {
        type: 'dice_rolled',
        roll: result.diceRoll,
        producingHexIds: result.producingHexIds,
      });
    }

    const includeLobby = !wasFinished && room.status === 'finished';
    this.broadcastGameState(room, undefined, includeLobby);

    if (room.game.phase !== 'finished') {
      this.scheduleAiTurnIfNeeded(room);
    }
  }

  // --------------------------------------------------------------------------
  // Live Ravens Scroll Chat
  // --------------------------------------------------------------------------

  private handleSendChat(ws: WebSocket, rawText: string): void {
    const ctx = this.requireSeatedClient(ws);
    if (!ctx) return;
    const { room, seat } = ctx;

    if (typeof rawText !== 'string') return;
    const text = rawText.trim().slice(0, MAX_CHAT_LEN);
    if (!text) return;

    const chatMsg: ChatMessage = {
      id: this.generateId('msg'),
      senderId: seat.playerId!,
      senderName: seat.name ?? 'Lord',
      house: seat.house,
      text,
      timestamp: Date.now(),
    };

    room.chat.push(chatMsg);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }

    this.broadcast(room, { type: 'chat_message', message: chatMsg });
  }

  // --------------------------------------------------------------------------
  // Helpers & Broadcasts
  // --------------------------------------------------------------------------

  private requireSeatedClient(
    ws: WebSocket
  ): { room: InternalRoom; seat: InternalSeat } | null {
    const binding = this.socketBindings.get(ws);
    if (!binding) {
      this.sendError(ws, 'NOT_IN_ROOM', 'You are not currently in a room.');
      return null;
    }
    const room = this.rooms.get(binding.roomCode);
    if (!room) {
      this.socketBindings.delete(ws);
      this.sendError(ws, 'ROOM_NOT_FOUND', 'Room no longer exists.');
      return null;
    }
    const seat = room.seats.find((s) => s.playerId === binding.playerId);
    if (!seat || !seat.playerId) {
      this.socketBindings.delete(ws);
      this.sendError(ws, 'NOT_IN_ROOM', 'Seat not found in room.');
      return null;
    }
    return { room, seat };
  }

  private requireHostClient(
    ws: WebSocket
  ): { room: InternalRoom; seat: InternalSeat } | null {
    const ctx = this.requireSeatedClient(ws);
    if (!ctx) return null;
    if (ctx.room.hostPlayerId !== ctx.seat.playerId) {
      this.sendError(
        ws,
        'HOST_ONLY',
        'Only the room host can perform this action.'
      );
      return null;
    }
    return ctx;
  }

  private toPublicLobby(room: InternalRoom): RoomLobbyState {
    const seats: RoomSeat[] = room.seats.map((s) => ({
      seatIndex: s.seatIndex,
      playerId: s.playerId,
      name: s.name,
      house: s.house,
      isAi: s.isAi,
      isHost: s.isHost,
      connected: s.connected,
    }));

    return {
      roomCode: room.roomCode,
      hostPlayerId: room.hostPlayerId,
      maxSeats: room.maxPlayers,
      maxPlayers: room.maxPlayers,
      mapPreset: room.mapPreset,
      setupMode: room.setupMode,
      status: room.status,
      seats,
      chat: [...room.chat],
      createdAt: room.createdAt,
    };
  }

  private broadcastLobbyState(
    room: InternalRoom,
    excludePlayerId?: string
  ): void {
    const lobby = this.toPublicLobby(room);
    for (const seat of room.seats) {
      if (!seat.socket || seat.playerId === excludePlayerId) continue;
      this.send(seat.socket, { type: 'lobby_state', lobby });
    }
  }

  private broadcastGameState(
    room: InternalRoom,
    excludePlayerId?: string,
    includeLobby = false
  ): void {
    if (!room.game) return;
    const lobby = includeLobby ? this.toPublicLobby(room) : undefined;
    for (const seat of room.seats) {
      if (!seat.socket || !seat.playerId || seat.playerId === excludePlayerId) {
        continue;
      }
      const sanitized = sanitizeGameForPlayer(room.game, seat.playerId);
      this.send(seat.socket, {
        type: 'game_state',
        game: sanitized,
        ...(lobby ? { lobby } : {}),
      });
    }
  }

  private broadcast(room: InternalRoom, message: ServerMessage): void {
    for (const seat of room.seats) {
      if (!seat.socket) continue;
      this.send(seat.socket, message);
    }
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState !== 1 /* WebSocket.OPEN */) return;
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // ignore send errors on closing sockets
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, { type: 'error', code, message });
  }

  private getUsedHouses(room: InternalRoom): Set<HouseId> {
    const used = new Set<HouseId>();
    for (const seat of room.seats) {
      if (seat.playerId !== null && seat.house) {
        used.add(seat.house);
      }
    }
    return used;
  }

  private pickFirstUnusedHouse(used: Set<HouseId>): HouseId {
    for (const h of ALL_HOUSES) {
      if (!used.has(h)) return h;
    }
    return ALL_HOUSES[0];
  }

  private generateUniqueRoomCode(): string {
    const shuffledWords = [...WESTEROS_ROOM_WORDS];
    for (let i = shuffledWords.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [shuffledWords[i], shuffledWords[j]] = [shuffledWords[j], shuffledWords[i]];
    }
    for (const word of shuffledWords) {
      if (!this.rooms.has(word)) {
        return word;
      }
    }
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code +=
          FALLBACK_CODE_ALPHABET[
            Math.floor(this.rng() * FALLBACK_CODE_ALPHABET.length)
          ];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    return crypto.randomBytes(2).toString('hex').toUpperCase();
  }

  private generateId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
  }

  private clearAiTimer(room: InternalRoom): void {
    if (room.aiTimer) {
      clearTimeout(room.aiTimer);
      room.aiTimer = null;
    }
  }

  private cancelEmptyRoomGc(room: InternalRoom): void {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  private clearRoomTimers(room: InternalRoom): void {
    this.clearAiTimer(room);
    this.cancelEmptyRoomGc(room);
  }

  private scheduleEmptyRoomGcIfNeeded(room: InternalRoom): void {
    const anyConnectedHuman = room.seats.some(
      (s) => s.playerId !== null && !s.isAi && s.connected
    );
    if (anyConnectedHuman) {
      this.cancelEmptyRoomGc(room);
      return;
    }

    if (room.cleanupTimer) return;
    room.cleanupTimer = setTimeout(() => {
      room.cleanupTimer = null;
      const stillEmpty = !room.seats.some(
        (s) => s.playerId !== null && !s.isAi && s.connected
      );
      if (stillEmpty) {
        this.destroyRoom(room, 'Room expired due to inactivity.');
      }
    }, this.emptyRoomGcMs);
  }

  private destroyRoom(room: InternalRoom, reason: string): void {
    this.clearRoomTimers(room);
    for (const seat of room.seats) {
      if (seat.socket) {
        this.send(seat.socket, { type: 'room_closed', reason });
        this.socketBindings.delete(seat.socket);
        seat.socket = null;
      }
    }
    this.rooms.delete(room.roomCode);
  }
}
