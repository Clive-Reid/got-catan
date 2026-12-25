/**
 * Realm of Westeros: Catan — Unified Multiplayer, Solo & Hotseat Client Hook
 *
 * Implements `GameClientController` from `src/shared/types.ts`:
 * 1. Online / LAN Multiplayer via WebSocket `/ws` with exponential-backoff auto-reconnect,
 *    per-tab `sessionStorage` seat tokens (allowing 2–8 independent browser tabs on one Mac!),
 *    `?room=CODE` URL invite auto-join/reconnect, and live `/api/server-info` LAN invite links.
 * 2. Solo vs AI Great House Lords (3–8 players, 19/30/37-hex maps) running directly on the
 *    authoritative `src/engine` with smooth paced AI turns (~550–800ms) even completely offline!
 * 3. Local Pass-and-Play Hotseat (2–8 players, human + optional AI) with automatic hand privacy
 *    shield (`hotseatPrivacyLocked` / `hotseatPendingPlayer` / `unlockHotseatHand`) between human turns!
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_HOUSES,
  BoardSetupMode,
  ChatMessage,
  ClientAction,
  ClientGameView,
  ClientMessage,
  ConnectionStatus,
  GameClientController,
  GameState,
  getDefaultMapPresetForPlayerCount,
  HotseatPlayerSeatConfig,
  HouseId,
  MapPresetId,
  MaxPlayerCount,
  PlayMode,
  PublicPlayerView,
  PublicRoomSummary,
  RoomLobbyState,
  ServerInfoResponse,
  ServerMessage,
} from '../../shared/types';
import { HOUSE_LORE } from '../../shared/gotLore';
import {
  chooseAiAction,
  createInitialGameState,
  getCurrentTurnActorId,
  getNextAiActorId,
  sanitizeGameForPlayer,
  validateAndApplyAction,
} from '../../engine';

const PROFILE_STORAGE_KEY = 'westeros_catan_profile_v1';
const SESSION_STORAGE_KEY = 'westeros_catan_session_v1';

const MAP_PRESET_RANK: Record<MapPresetId, number> = {
  standard_19: 0,
  extended_30: 1,
  grand_37: 2,
};

interface StoredProfile {
  playerName: string;
  preferredHouse: HouseId;
}

interface StoredRoomSession {
  roomCode: string;
  playerToken: string;
  playerId: string;
}

interface LocalMatchConfig {
  mode: 'solo' | 'hotseat';
  players: { id: string; name: string; house: HouseId; isAi: boolean }[];
  setupMode: BoardSetupMode;
  mapPreset: MapPresetId;
}

function isValidHouse(value: unknown): value is HouseId {
  return (
    typeof value === 'string' && (ALL_HOUSES as readonly string[]).includes(value)
  );
}

function resolveClientMapPreset(
  playerCount: number,
  requested?: MapPresetId
): MapPresetId {
  const minPreset = getDefaultMapPresetForPlayerCount(playerCount);
  if (requested && requested in MAP_PRESET_RANK) {
    return MAP_PRESET_RANK[requested] >= MAP_PRESET_RANK[minPreset]
      ? requested
      : minPreset;
  }
  return minPreset;
}

function readStoredProfile(): StoredProfile {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { playerName: 'Westeros Lord', preferredHouse: 'stark' };
    }
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { playerName: 'Westeros Lord', preferredHouse: 'stark' };
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 28)
          : 'Westeros Lord',
      preferredHouse: isValidHouse(parsed.preferredHouse)
        ? parsed.preferredHouse
        : 'stark',
    };
  } catch {
    return { playerName: 'Westeros Lord', preferredHouse: 'stark' };
  }
}

function writeStoredProfile(profile: StoredProfile): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function readStoredSession(): StoredRoomSession | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerToken === 'string' &&
      typeof parsed.playerId === 'string' &&
      parsed.roomCode &&
      parsed.playerToken
    ) {
      return {
        roomCode: parsed.roomCode.toUpperCase(),
        playerToken: parsed.playerToken,
        playerId: parsed.playerId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredRoomSession | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (!session) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(session)
      );
    }
  } catch {
    // ignore
  }
}

export function getInviteRoomCodeFromUrl(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (!code) return null;
    const normalized = code.trim().toUpperCase();
    return normalized.length >= 2 && normalized.length <= 8 ? normalized : null;
  } catch {
    return null;
  }
}

function syncRoomCodeInUrl(roomCode: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore
  }
}

function buildWebSocketUrl(): string {
  if (typeof window === 'undefined') return 'ws://127.0.0.1:3456/ws';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

/**
 * Determines which local human player currently needs to act in a Hotseat game
 * (handles 7-roll discards, 5–8p Special Build, incoming domestic trade responses, & normal turns).
 */
function getActiveHotseatHumanId(state: GameState): string | null {
  if (state.phase === 'lobby' || state.phase === 'finished') {
    return null;
  }

  // 1. Out-of-turn 7-roll discards
  if (state.phase === 'playing' && state.subPhase === 'discard_on_seven') {
    for (const p of state.players) {
      if (!p.isAi && (state.pendingDiscardByPlayerId[p.id] ?? 0) > 0) {
        return p.id;
      }
    }
    return null;
  }

  // 2. 5–8p Special Building Phase
  if (state.phase === 'playing' && state.subPhase === 'special_build') {
    const sbId = state.specialBuildPlayerId;
    if (!sbId) return null;
    const sbPlayer = state.players.find((p) => p.id === sbId);
    return sbPlayer && !sbPlayer.isAi ? sbPlayer.id : null;
  }

  // 3. Open Domestic Trade Offer awaiting other human responses
  if (
    state.phase === 'playing' &&
    state.subPhase === 'main_actions' &&
    state.activeTrade &&
    state.activeTrade.status === 'open'
  ) {
    const offer = state.activeTrade;
    for (const p of state.players) {
      if (p.isAi || p.id === offer.fromPlayerId) continue;
      if (offer.targetPlayerId && offer.targetPlayerId !== p.id) continue;
      if (
        !offer.acceptedBy.includes(p.id) &&
        !offer.declinedBy.includes(p.id)
      ) {
        return p.id;
      }
    }
  }

  // 4. Current turn owner
  const actorId = getCurrentTurnActorId(state);
  const actor = state.players.find((p) => p.id === actorId);
  return actor && !actor.isAi ? actor.id : null;
}

export function useGameClient(): GameClientController {
  const initialProfile = useMemo(() => readStoredProfile(), []);

  const [mode, setMode] = useState<PlayMode>('online');
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfoResponse | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);

  const [playerName, setPlayerName] = useState<string>(initialProfile.playerName);
  const [preferredHouse, setPreferredHouse] = useState<HouseId>(
    initialProfile.preferredHouse
  );

  // Online multiplayer state
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [lobby, setLobby] = useState<RoomLobbyState | null>(null);
  const [onlineGame, setOnlineGame] = useState<ClientGameView | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Local Solo / Hotseat authoritative state
  const [localGameState, setLocalGameState] = useState<GameState | null>(null);
  const [localMatchConfig, setLocalMatchConfig] =
    useState<LocalMatchConfig | null>(null);
  const [hotseatPrivacyLocked, setHotseatPrivacyLocked] = useState(false);

  // Refs for stable WS callbacks without re-creating sockets
  const wsRef = useRef<WebSocket | null>(null);
  const pendingOutboundRef = useRef<ClientMessage[]>([]);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const unmountedRef = useRef(false);
  const sessionRef = useRef<StoredRoomSession | null>(readStoredSession());
  const modeRef = useRef<PlayMode>(mode);
  modeRef.current = mode;

  const lastHotseatHumanIdRef = useRef<string | null>(null);
  const localAiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const setPlayerProfile = useCallback((name: string, house?: HouseId) => {
    const cleanName = name.trim().slice(0, 28) || 'Westeros Lord';
    setPlayerName(cleanName);
    setPreferredHouse((prev) => {
      const nextHouse = house && isValidHouse(house) ? house : prev;
      writeStoredProfile({ playerName: cleanName, preferredHouse: nextHouse });
      return nextHouse;
    });
  }, []);

  // --------------------------------------------------------------------------
  // HTTP Metadata: `/api/server-info` & `/api/rooms`
  // --------------------------------------------------------------------------

  const fetchServerInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/server-info', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as ServerInfoResponse;
      if (data && data.ok) {
        setServerInfo(data);
      }
    } catch {
      // Server may be offline (offline Solo/Hotseat mode still works seamlessly)
    }
  }, []);

  const refreshRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as
        | PublicRoomSummary[]
        | { ok?: boolean; rooms?: PublicRoomSummary[] };
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.rooms)
          ? data.rooms
          : [];
      setPublicRooms(list);
    } catch {
      // ignore when server is offline
    }
  }, []);

  // --------------------------------------------------------------------------
  // WebSocket Connection & Auto-Reconnect
  // --------------------------------------------------------------------------

  const clearReconnectAndPingTimers = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current) {
      clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
  }, []);

  const sendWsMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return;
    }
    pendingOutboundRef.current.push(msg);
  }, []);

  const connectWebSocket = useCallback(() => {
    if (unmountedRef.current || typeof window === 'undefined') return;
    const existing = wsRef.current;
    if (
      existing &&
      (existing.readyState === WebSocket.OPEN ||
        existing.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    clearReconnectAndPingTimers();
    setConnectionStatus((prev) =>
      prev === 'disconnected' ? 'connecting' : 'reconnecting'
    );

    let ws: WebSocket;
    try {
      ws = new WebSocket(buildWebSocketUrl());
    } catch {
      setConnectionStatus('disconnected');
      return;
    }

    wsRef.current = ws;

    ws.onopen = () => {
      if (unmountedRef.current || wsRef.current !== ws) return;
      reconnectAttemptsRef.current = 0;
      setConnectionStatus('connected');

      // Auto-reconnect saved room seat when coming back online
      const savedSession = sessionRef.current;
      const hasExplicitRoomAction = pendingOutboundRef.current.some(
        (m) =>
          m.type === 'create_room' ||
          m.type === 'join_room' ||
          m.type === 'reconnect_room'
      );

      if (savedSession && !hasExplicitRoomAction && modeRef.current === 'online') {
        ws.send(
          JSON.stringify({
            type: 'reconnect_room',
            roomCode: savedSession.roomCode,
            playerToken: savedSession.playerToken,
          } satisfies ClientMessage)
        );
      }

      // Flush any queued messages
      while (pendingOutboundRef.current.length > 0) {
        const nextMsg = pendingOutboundRef.current.shift()!;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(nextMsg));
        }
      }

      // Keepalive ping every 25s
      pingTimerRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
        }
      }, 25_000);

      void fetchServerInfo();
      void refreshRooms();
    };

    ws.onmessage = (event) => {
      if (unmountedRef.current) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'room_joined': {
          const nextSession: StoredRoomSession = {
            roomCode: msg.roomCode,
            playerToken: msg.playerToken,
            playerId: msg.playerId,
          };
          sessionRef.current = nextSession;
          writeStoredSession(nextSession);
          syncRoomCodeInUrl(msg.roomCode);

          setMode('online');
          setLocalGameState(null);
          setLocalMatchConfig(null);
          setHotseatPrivacyLocked(false);

          setRoomCode(msg.roomCode);
          setPlayerId(msg.playerId);
          setLobby(msg.lobby);
          setOnlineGame(msg.game);
          setChatMessages(msg.lobby.chat ?? []);
          setError(null);
          void refreshRooms();
          break;
        }
        case 'lobby_state': {
          setLobby(msg.lobby);
          setChatMessages(msg.lobby.chat ?? []);
          break;
        }
        case 'game_state': {
          setOnlineGame(msg.game);
          if (msg.lobby) {
            setLobby(msg.lobby);
          }
          break;
        }
        case 'dice_rolled': {
          // Ensure immediate dice visual feedback even before full state paint
          setOnlineGame((prev) =>
            prev
              ? {
                  ...prev,
                  lastDiceRoll: msg.roll,
                  producingHexIds: msg.producingHexIds,
                }
              : prev
          );
          break;
        }
        case 'chat_message': {
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev, msg.message].slice(-100);
          });
          break;
        }
        case 'room_closed': {
          sessionRef.current = null;
          writeStoredSession(null);
          syncRoomCodeInUrl(null);
          setRoomCode(null);
          setPlayerId(null);
          setLobby(null);
          setOnlineGame(null);
          setError(msg.reason);
          void refreshRooms();
          break;
        }
        case 'error': {
          setError(msg.message);
          if (
            msg.code === 'ROOM_NOT_FOUND' ||
            msg.code === 'INVALID_TOKEN'
          ) {
            sessionRef.current = null;
            writeStoredSession(null);
            syncRoomCodeInUrl(null);
            setRoomCode(null);
            setPlayerId(null);
            setLobby(null);
            setOnlineGame(null);
          }
          break;
        }
        case 'pong':
          break;
      }
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      clearReconnectAndPingTimers();
      if (unmountedRef.current) return;

      const attempt = reconnectAttemptsRef.current;
      reconnectAttemptsRef.current = Math.min(attempt + 1, 6);
      const backoffMs = Math.min(8000, Math.round(800 * Math.pow(1.75, attempt)));

      setConnectionStatus(sessionRef.current ? 'reconnecting' : 'disconnected');
      reconnectTimerRef.current = setTimeout(() => {
        connectWebSocket();
      }, backoffMs);
    };

    ws.onerror = () => {
      // onclose handles cleanup and backoff scheduling
    };
  }, [clearReconnectAndPingTimers, fetchServerInfo, refreshRooms]);

  // Initial mount: fetch server info/rooms, inspect ?room=XXXX invite param, and connect WS
  useEffect(() => {
    unmountedRef.current = false;
    void fetchServerInfo();
    void refreshRooms();

    const urlRoomCode = getInviteRoomCodeFromUrl();
    const savedSession = sessionRef.current;

    if (urlRoomCode) {
      if (savedSession && savedSession.roomCode === urlRoomCode) {
        pendingOutboundRef.current.push({
          type: 'reconnect_room',
          roomCode: savedSession.roomCode,
          playerToken: savedSession.playerToken,
        });
      } else {
        const profile = readStoredProfile();
        pendingOutboundRef.current.push({
          type: 'join_room',
          roomCode: urlRoomCode,
          playerName: profile.playerName,
          house: profile.preferredHouse,
        });
      }
    }

    connectWebSocket();

    return () => {
      unmountedRef.current = true;
      clearReconnectAndPingTimers();
      if (localAiTimerRef.current) {
        clearTimeout(localAiTimerRef.current);
        localAiTimerRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [clearReconnectAndPingTimers, connectWebSocket, fetchServerInfo, refreshRooms]);

  // --------------------------------------------------------------------------
  // Local Solo / Hotseat AI Turn Scheduler
  // --------------------------------------------------------------------------

  useEffect(() => {
    if (localAiTimerRef.current) {
      clearTimeout(localAiTimerRef.current);
      localAiTimerRef.current = null;
    }

    if (
      (mode !== 'solo' && mode !== 'hotseat') ||
      !localGameState ||
      localGameState.phase === 'finished'
    ) {
      return;
    }

    const nextAiId = getNextAiActorId(localGameState);
    if (!nextAiId) return;

    const delayMs = Math.round(550 + Math.random() * 260);
    localAiTimerRef.current = setTimeout(() => {
      localAiTimerRef.current = null;
      setLocalGameState((prev) => {
        if (!prev || prev.phase === 'finished') return prev;
        const aiId = getNextAiActorId(prev);
        if (!aiId) return prev;
        const action = chooseAiAction(prev, aiId);
        if (!action) return prev;
        let res = validateAndApplyAction(prev, aiId, action);
        if (!res.ok) {
          if (prev.subPhase === 'special_build') {
            res = validateAndApplyAction(prev, aiId, {
              type: 'end_special_build',
            });
          } else if (prev.subPhase === 'main_actions') {
            res = validateAndApplyAction(prev, aiId, { type: 'end_turn' });
          }
        }
        return res.ok ? res.state : prev;
      });
    }, delayMs);

    return () => {
      if (localAiTimerRef.current) {
        clearTimeout(localAiTimerRef.current);
        localAiTimerRef.current = null;
      }
    };
  }, [mode, localGameState]);

  // --------------------------------------------------------------------------
  // Hotseat Privacy Shield Between Distinct Local Human Turns
  // --------------------------------------------------------------------------

  const activeHotseatHumanId = useMemo(() => {
    if (mode !== 'hotseat' || !localGameState) return null;
    return getActiveHotseatHumanId(localGameState);
  }, [mode, localGameState]);

  useEffect(() => {
    if (mode !== 'hotseat' || !localGameState) {
      lastHotseatHumanIdRef.current = null;
      setHotseatPrivacyLocked(false);
      return;
    }

    if (localGameState.phase === 'finished') {
      setHotseatPrivacyLocked(false);
      return;
    }

    const humanCount = localGameState.players.filter((p) => !p.isAi).length;
    if (humanCount <= 1) {
      setHotseatPrivacyLocked(false);
      lastHotseatHumanIdRef.current = activeHotseatHumanId;
      return;
    }

    if (
      activeHotseatHumanId &&
      lastHotseatHumanIdRef.current !== null &&
      activeHotseatHumanId !== lastHotseatHumanIdRef.current
    ) {
      setHotseatPrivacyLocked(true);
    }

    if (activeHotseatHumanId) {
      lastHotseatHumanIdRef.current = activeHotseatHumanId;
    }
  }, [mode, localGameState, activeHotseatHumanId]);

  const unlockHotseatHand = useCallback(() => {
    setHotseatPrivacyLocked(false);
  }, []);

  // --------------------------------------------------------------------------
  // Public Controller Actions
  // --------------------------------------------------------------------------

  const createRoom = useCallback(
    (options: {
      playerName: string;
      house: HouseId;
      maxSeats?: MaxPlayerCount;
      maxPlayers?: MaxPlayerCount;
      mapPreset?: MapPresetId;
      setupMode?: BoardSetupMode;
    }) => {
      setError(null);
      setPlayerProfile(options.playerName, options.house);
      setMode('online');
      setLocalGameState(null);
      setLocalMatchConfig(null);
      setHotseatPrivacyLocked(false);

      const maxPlayers = (options.maxPlayers ?? options.maxSeats ?? 4) as MaxPlayerCount;
      const mapPreset = resolveClientMapPreset(maxPlayers, options.mapPreset);

      sendWsMessage({
        type: 'create_room',
        playerName: options.playerName,
        house: options.house,
        maxSeats: maxPlayers,
        maxPlayers,
        mapPreset,
        setupMode: options.setupMode ?? 'balanced',
      });
      connectWebSocket();
    },
    [connectWebSocket, sendWsMessage, setPlayerProfile]
  );

  const joinRoom = useCallback(
    (options: { roomCode: string; playerName: string; house?: HouseId }) => {
      const normalized = options.roomCode.trim().toUpperCase();
      if (!normalized) {
        setError('Please enter a 4-letter Room Code.');
        return;
      }
      setError(null);
      setPlayerProfile(options.playerName, options.house);
      setMode('online');
      setLocalGameState(null);
      setLocalMatchConfig(null);
      setHotseatPrivacyLocked(false);

      const saved = sessionRef.current;
      const matchingToken =
        saved && saved.roomCode === normalized ? saved.playerToken : undefined;

      sendWsMessage({
        type: 'join_room',
        roomCode: normalized,
        playerName: options.playerName,
        house: options.house,
        playerToken: matchingToken,
      });
      connectWebSocket();
    },
    [connectWebSocket, sendWsMessage, setPlayerProfile]
  );

  const leaveRoom = useCallback(() => {
    setError(null);
    if (modeRef.current === 'online' && roomCode) {
      sendWsMessage({ type: 'leave_room' });
    }
    sessionRef.current = null;
    writeStoredSession(null);
    syncRoomCodeInUrl(null);

    if (localAiTimerRef.current) {
      clearTimeout(localAiTimerRef.current);
      localAiTimerRef.current = null;
    }

    setRoomCode(null);
    setPlayerId(null);
    setLobby(null);
    setOnlineGame(null);
    setLocalGameState(null);
    setLocalMatchConfig(null);
    setChatMessages([]);
    setHotseatPrivacyLocked(false);
    lastHotseatHumanIdRef.current = null;
    setMode('online');
    void refreshRooms();
  }, [refreshRooms, roomCode, sendWsMessage]);

  const selectHouse = useCallback(
    (house: HouseId) => {
      setPreferredHouse(house);
      writeStoredProfile({ playerName, preferredHouse: house });
      sendWsMessage({ type: 'select_house', house });
    },
    [playerName, sendWsMessage]
  );

  const updateRoomSettings = useCallback(
    (settings: {
      maxSeats?: MaxPlayerCount;
      maxPlayers?: MaxPlayerCount;
      mapPreset?: MapPresetId;
      setupMode?: BoardSetupMode;
    }) => {
      const nextMax = settings.maxPlayers ?? settings.maxSeats;
      sendWsMessage({
        type: 'update_room_settings',
        maxSeats: nextMax,
        maxPlayers: nextMax,
        mapPreset: settings.mapPreset,
        setupMode: settings.setupMode,
      });
    },
    [sendWsMessage]
  );

  const addAiLord = useCallback(
    (seatIndex?: number, house?: HouseId) => {
      sendWsMessage({ type: 'add_ai', seatIndex, house });
    },
    [sendWsMessage]
  );

  const removeAiLord = useCallback(
    (seatIndex: number) => {
      sendWsMessage({ type: 'remove_ai', seatIndex });
    },
    [sendWsMessage]
  );

  const startGame = useCallback(() => {
    sendWsMessage({ type: 'start_game' });
  }, [sendWsMessage]);

  const startSoloGame = useCallback(
    (options: {
      playerName: string;
      house: HouseId;
      aiCount?: 2 | 3 | 4 | 5 | 6 | 7;
      maxPlayers?: MaxPlayerCount;
      mapPreset?: MapPresetId;
      setupMode?: BoardSetupMode;
    }) => {
      setError(null);
      setPlayerProfile(options.playerName, options.house);

      // Leave any online room cleanly before starting local Solo
      if (roomCode) {
        sendWsMessage({ type: 'leave_room' });
        sessionRef.current = null;
        writeStoredSession(null);
        syncRoomCodeInUrl(null);
      }

      const totalPlayers = Math.min(
        8,
        Math.max(
          3,
          options.maxPlayers ??
            (options.aiCount !== undefined ? options.aiCount + 1 : 4)
        )
      ) as MaxPlayerCount;
      const aiCount = totalPlayers - 1;
      const setupMode: BoardSetupMode = options.setupMode ?? 'balanced';
      const mapPreset = resolveClientMapPreset(totalPlayers, options.mapPreset);

      const humanId = 'local_human_0';
      const remainingHouses = ALL_HOUSES.filter((h) => h !== options.house);
      const players: LocalMatchConfig['players'] = [
        {
          id: humanId,
          name: options.playerName.trim().slice(0, 28) || 'Westeros Lord',
          house: options.house,
          isAi: false,
        },
        ...remainingHouses.slice(0, aiCount).map((h, idx) => ({
          id: `local_ai_${idx + 1}`,
          name: HOUSE_LORE[h].aiLordNameZh,
          house: h,
          isAi: true,
        })),
      ];

      const gameState = createInitialGameState({
        roomCode: 'SOLO',
        setupMode,
        mapPreset,
        maxPlayers: totalPlayers,
        players: players.map((p, idx) => ({
          ...p,
          seatIndex: idx,
          connected: true,
        })),
      });

      setMode('solo');
      setRoomCode(null);
      setLobby(null);
      setOnlineGame(null);
      setPlayerId(humanId);
      setChatMessages([]);
      setHotseatPrivacyLocked(false);
      lastHotseatHumanIdRef.current = null;
      setLocalMatchConfig({ mode: 'solo', players, setupMode, mapPreset });
      setLocalGameState(gameState);
    },
    [roomCode, sendWsMessage, setPlayerProfile]
  );

  const startHotseatGame = useCallback(
    (options: {
      players: HotseatPlayerSeatConfig[];
      mapPreset?: MapPresetId;
      setupMode?: BoardSetupMode;
    }) => {
      if (!options.players || options.players.length < 2 || options.players.length > 8) {
        setError('Hotseat mode requires 2 to 8 players.');
        return;
      }
      setError(null);

      if (roomCode) {
        sendWsMessage({ type: 'leave_room' });
        sessionRef.current = null;
        writeStoredSession(null);
        syncRoomCodeInUrl(null);
      }

      const usedHouses = new Set<HouseId>();
      const players: LocalMatchConfig['players'] = options.players.map(
        (cfg, idx) => {
          let house = cfg.house;
          if (!isValidHouse(house) || usedHouses.has(house)) {
            house =
              ALL_HOUSES.find((h) => !usedHouses.has(h)) ??
              ALL_HOUSES[idx % ALL_HOUSES.length];
          }
          usedHouses.add(house);
          return {
            id: `hotseat_${idx}`,
            name:
              cfg.name.trim().slice(0, 28) ||
              (cfg.isAi ? HOUSE_LORE[house].aiLordNameZh : `Player ${idx + 1}`),
            house,
            isAi: Boolean(cfg.isAi),
          };
        }
      );

      const setupMode: BoardSetupMode = options.setupMode ?? 'balanced';
      const maxPlayers = Math.min(
        8,
        Math.max(3, players.length)
      ) as MaxPlayerCount;
      const mapPreset = resolveClientMapPreset(players.length, options.mapPreset);

      const gameState = createInitialGameState({
        roomCode: 'PASS',
        setupMode,
        mapPreset,
        maxPlayers,
        players: players.map((p, idx) => ({
          ...p,
          seatIndex: idx,
          connected: true,
        })),
      });

      const firstHuman = players.find((p) => !p.isAi)?.id ?? players[0].id;

      setMode('hotseat');
      setRoomCode(null);
      setLobby(null);
      setOnlineGame(null);
      setPlayerId(firstHuman);
      setChatMessages([]);
      setHotseatPrivacyLocked(false);
      lastHotseatHumanIdRef.current = getActiveHotseatHumanId(gameState);
      setLocalMatchConfig({ mode: 'hotseat', players, setupMode, mapPreset });
      setLocalGameState(gameState);
    },
    [roomCode, sendWsMessage]
  );

  const dispatchAction = useCallback(
    (action: ClientAction) => {
      setError(null);
      if (mode === 'online') {
        sendWsMessage({ type: 'game_action', action });
        return;
      }

      if (!localGameState) return;
      if (mode === 'hotseat' && hotseatPrivacyLocked) {
        setError('Please reveal the active player hand before acting.');
        return;
      }

      const actorId =
        mode === 'solo'
          ? playerId
          : (getActiveHotseatHumanId(localGameState) ?? playerId);
      if (!actorId) return;

      const result = validateAndApplyAction(localGameState, actorId, action);
      if (!result.ok) {
        setError(result.errorMessage);
        return;
      }
      setLocalGameState(result.state);
    },
    [hotseatPrivacyLocked, localGameState, mode, playerId, sendWsMessage]
  );

  const sendChat = useCallback(
    (text: string) => {
      const trimmed = text.trim().slice(0, 280);
      if (!trimmed) return;
      if (mode === 'online') {
        sendWsMessage({ type: 'send_chat', text: trimmed });
        return;
      }

      // Local Chronicle / Raven message in Solo or Hotseat mode
      const currentActorId =
        mode === 'hotseat' && localGameState
          ? (getActiveHotseatHumanId(localGameState) ?? playerId)
          : playerId;
      const actor = localGameState?.players.find((p) => p.id === currentActorId);
      const localMsg: ChatMessage = {
        id: `local_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: actor?.id ?? 'local',
        senderName: actor?.name ?? playerName,
        house: actor?.house ?? preferredHouse,
        text: trimmed,
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, localMsg].slice(-100));
    },
    [localGameState, mode, playerId, playerName, preferredHouse, sendWsMessage]
  );

  const rematch = useCallback(
    (setupMode?: BoardSetupMode, mapPreset?: MapPresetId) => {
      setError(null);
      if (mode === 'online') {
        sendWsMessage({ type: 'rematch', setupMode, mapPreset });
        return;
      }

      if (!localMatchConfig) return;
      const nextSetupMode = setupMode ?? localMatchConfig.setupMode;
      const nextMapPreset = resolveClientMapPreset(
        localMatchConfig.players.length,
        mapPreset ?? localMatchConfig.mapPreset
      );

      const gameState = createInitialGameState({
        roomCode: localMatchConfig.mode === 'solo' ? 'SOLO' : 'PASS',
        setupMode: nextSetupMode,
        mapPreset: nextMapPreset,
        maxPlayers: Math.min(
          8,
          Math.max(3, localMatchConfig.players.length)
        ) as MaxPlayerCount,
        players: localMatchConfig.players.map((p, idx) => ({
          ...p,
          seatIndex: idx,
          connected: true,
        })),
      });

      setHotseatPrivacyLocked(false);
      lastHotseatHumanIdRef.current =
        localMatchConfig.mode === 'hotseat'
          ? getActiveHotseatHumanId(gameState)
          : null;
      setLocalMatchConfig({
        ...localMatchConfig,
        setupMode: nextSetupMode,
        mapPreset: nextMapPreset,
      });
      setLocalGameState(gameState);
    },
    [localMatchConfig, mode, sendWsMessage]
  );

  // --------------------------------------------------------------------------
  // Derived Sanitized Game View & Invite Links
  // --------------------------------------------------------------------------

  const effectivePlayerId = useMemo(() => {
    if (mode === 'hotseat' && localGameState) {
      return activeHotseatHumanId ?? playerId;
    }
    return playerId;
  }, [activeHotseatHumanId, localGameState, mode, playerId]);

  const game = useMemo<ClientGameView | null>(() => {
    if (mode === 'online') return onlineGame;
    if (!localGameState) return null;

    if (mode === 'solo') {
      return sanitizeGameForPlayer(localGameState, playerId);
    }

    // Hotseat: hide hands while privacy shield is locked; reveal all on victory
    if (localGameState.phase === 'finished') {
      return sanitizeGameForPlayer(localGameState, null, { revealAll: true });
    }
    if (hotseatPrivacyLocked) {
      return sanitizeGameForPlayer(localGameState, null);
    }
    return sanitizeGameForPlayer(localGameState, activeHotseatHumanId);
  }, [
    activeHotseatHumanId,
    hotseatPrivacyLocked,
    localGameState,
    mode,
    onlineGame,
    playerId,
  ]);

  const hotseatPendingPlayer = useMemo<PublicPlayerView | null>(() => {
    if (
      mode !== 'hotseat' ||
      !hotseatPrivacyLocked ||
      !game ||
      !activeHotseatHumanId
    ) {
      return null;
    }
    return game.players.find((p) => p.id === activeHotseatHumanId) ?? null;
  }, [activeHotseatHumanId, game, hotseatPrivacyLocked, mode]);

  const isHost = useMemo(() => {
    if (mode !== 'online') return true;
    return Boolean(lobby && playerId && lobby.hostPlayerId === playerId);
  }, [lobby, mode, playerId]);

  const lanInviteUrls = useMemo<string[]>(() => {
    if (!roomCode) return [];
    const baseLan = serverInfo?.lanUrls ?? [];
    if (baseLan.length > 0) {
      return baseLan.map((u) => `${u.replace(/\/$/, '')}/?room=${roomCode}`);
    }
    if (serverInfo?.localUrl) {
      return [`${serverInfo.localUrl.replace(/\/$/, '')}/?room=${roomCode}`];
    }
    if (typeof window !== 'undefined') {
      return [`${window.location.origin}/?room=${roomCode}`];
    }
    return [];
  }, [roomCode, serverInfo]);

  const inviteUrl = useMemo<string | null>(() => {
    if (!roomCode) return null;
    if (lanInviteUrls.length > 0) return lanInviteUrls[0];
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/?room=${roomCode}`;
    }
    return null;
  }, [lanInviteUrls, roomCode]);

  return {
    mode,
    connectionStatus,
    error,
    clearError,
    serverInfo,
    publicRooms,
    refreshRooms,

    roomCode,
    playerId: effectivePlayerId,
    playerName,
    preferredHouse,
    setPlayerProfile,
    lobby,
    isHost,
    inviteUrl,
    lanInviteUrls,

    game,
    chatMessages,
    hotseatPrivacyLocked,
    hotseatPendingPlayer,
    unlockHotseatHand,

    createRoom,
    joinRoom,
    leaveRoom,
    selectHouse,
    updateRoomSettings,
    addAiLord,
    removeAiLord,
    startGame,

    startSoloGame,
    startHotseatGame,

    dispatchAction,
    sendChat,
    rematch,
  };
}

export default useGameClient;
