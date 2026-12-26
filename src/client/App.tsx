import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialGameState, sanitizeGameForPlayer } from '../engine';
import { BOARD_TOPOLOGIES, BOARD_TOPOLOGY } from '../shared/hexTopology';
import {
  applyLocaleToDocument,
  detectDefaultLocale,
  formatErrorMessage,
  formatGameLog,
  getTranslations,
  localizePlayerName,
  normalizeLocale,
  SUPPORTED_LOCALES,
} from '../shared/i18n';
import type {
  BlockedPlacementEvent,
  BoardCameraPreset,
  ClientAction,
  ClientGameView,
  GameClientController,
  GameLogEntry,
  HoveredBuildMode,
  HouseId,
  LightingTheme,
  Locale,
  NumberDisplayMode,
  ProductionBurstEvent,
  ResourceType,
  TradeFxTrigger,
} from '../shared/types';
import { Ban, Crown, Shield, Sparkles } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { useGameClient } from './net/useGameClient';
import { BoardStage } from './scene/BoardStage';
import { ActionDock } from './ui/ActionDock';
import { AlmanacModal } from './ui/AlmanacModal';
import { ChroniclePanel } from './ui/ChroniclePanel';
import { DevCardModal } from './ui/DevCardModal';
import { DioramaInspector } from './ui/DioramaInspector';
import { DiscardModal } from './ui/DiscardModal';
import { HouseSigil } from './ui/HouseSigil';
import { getExpansionStrings, getHouseTranslation } from './ui/i18nHelpers';
import { HotseatPrivacyOverlay, LobbyScreen } from './ui/LobbyScreen';
import { PlayerSidebar } from './ui/PlayerSidebar';
import { StealModal } from './ui/StealModal';
import { RightDrawerTab, TopHUD } from './ui/TopHUD';
import {
  HarborCharterPlacard,
  IncomingTradeBanner,
  TradeDrawer,
} from './ui/TradeDrawer';
import { useLiquidButtonFX } from './ui/useLiquidButtonFX';
import { VictoryScreen } from './ui/VictoryScreen';

const THEME_STORAGE_KEY = 'westeros_catan_theme_v1';

interface WesterosMacAppBridge {
  setTheme?: (theme: LightingTheme) => void;
}

function syncNativeMacTheme(theme: LightingTheme): void {
  if (typeof window === 'undefined') return;
  try {
    document.documentElement.dataset.theme = theme;
    const bridge = (
      window as Window & { __WESTEROS_MAC_APP__?: WesterosMacAppBridge }
    ).__WESTEROS_MAC_APP__;
    bridge?.setTheme?.(theme);
  } catch {
    // Ignore bridge errors outside native macOS WKWebView
  }
}

function detectInitialTheme(): LightingTheme {
  if (typeof window === 'undefined') return 'citadel-day';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'citadel-day' || saved === 'obsidian-night') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'citadel-day';
}

export const App: React.FC = () => {
  useLiquidButtonFX();
  const rawController = useGameClient();

  const [locale, setLocale] = useState<Locale>(() => detectDefaultLocale());
  const [lightingTheme, setLightingTheme] = useState<LightingTheme>(() =>
    detectInitialTheme()
  );
  const [cameraPreset, setCameraPreset] = useState<BoardCameraPreset>('diorama');
  const [numberDisplayMode, setNumberDisplayMode] =
    useState<NumberDisplayMode>('rim');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [activeBuildMode, setActiveBuildMode] = useState<HoveredBuildMode>(null);
  const [selectedHexId, setSelectedHexId] = useState<string | null>(null);
  const [selectedHarborId, setSelectedHarborId] = useState<string | null>(null);
  const [focusedTradeHarborId, setFocusedTradeHarborId] = useState<string | null>(
    null
  );
  const [activeDrawer, setActiveDrawer] = useState<RightDrawerTab>(null);
  const [tradeFxTrigger, setTradeFxTrigger] = useState<TradeFxTrigger | null>(
    null
  );
  const [productionBurst, setProductionBurst] =
    useState<ProductionBurstEvent | null>(null);
  const [winterFlashSeq, setWinterFlashSeq] = useState<number>(0);
  const [hoveredBlocked, setHoveredBlocked] =
    useState<BlockedPlacementEvent | null>(null);
  const [clickedBlocked, setClickedBlocked] = useState<{
    event: BlockedPlacementEvent;
    seq: number;
  } | null>(null);
  const [decreeBanner, setDecreeBanner] = useState<{
    id: number;
    kind: 'road' | 'army' | 'monopoly';
    house: HouseId;
    title: string;
    subtitle: string;
  } | null>(null);

  const tradeFxSeqRef = useRef(0);
  const blockedClickSeqRef = useRef(0);
  const prevLongestRoadRef = useRef<string | null>(null);
  const prevLargestArmyRef = useRef<string | null>(null);
  const prevLastLogSeqRef = useRef<number>(0);

  const t = useMemo(() => getTranslations(locale), [locale]);
  const exp = useMemo(() => getExpansionStrings(locale), [locale]);

  // Apply locale fonts, html lang & document title immediately
  useEffect(() => {
    applyLocaleToDocument(locale);
  }, [locale]);

  // Sync theme to native macOS titlebar appearance on mount & every toggle (#148)
  useEffect(() => {
    syncNativeMacTheme(lightingTheme);
  }, [lightingTheme]);

  // Listen to native macOS Menu Bar language switcher (`westeros-set-locale`) for instant zero-reload switching
  useEffect(() => {
    const handleNativeLocale = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      const raw =
        typeof detail === 'string'
          ? detail
          : detail && typeof detail === 'object' && 'locale' in detail
          ? String((detail as { locale?: unknown }).locale ?? '')
          : null;
      const parsed = normalizeLocale(raw);
      if (parsed) {
        applyLocaleToDocument(parsed);
        setLocale(parsed);
      }
    };

    window.addEventListener('westeros-set-locale', handleNativeLocale);
    return () => {
      window.removeEventListener('westeros-set-locale', handleNativeLocale);
    };
  }, []);

  // Subscribe to procedural WebAudio mute changes + Swiss watch-bezel detent ticks (#119)
  useEffect(() => {
    const unsubMute = soundEngine.subscribe((nextMuted) => setMuted(nextMuted));
    const handleBezelTick = () => {
      soundEngine.playBezelTick();
    };
    window.addEventListener('westeros-bezel-tick', handleBezelTick);
    return () => {
      unsubMute();
      window.removeEventListener('westeros-bezel-tick', handleBezelTick);
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    setLightingTheme((prev) => {
      const next: LightingTheme =
        prev === 'obsidian-night' ? 'citadel-day' : 'obsidian-night';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.toggleMute();
  }, []);

  // Dynamically localize AI Lord names & error codes when switching languages live!
  const localizedGame: ClientGameView | null = useMemo(() => {
    if (!rawController.game) return null;
    return {
      ...rawController.game,
      players: rawController.game.players.map((p) => ({
        ...p,
        name: localizePlayerName(p.name, p.house, locale, p.isAi),
      })),
    };
  }, [rawController.game, locale]);

  const controller: GameClientController = useMemo(() => {
    const localizedLobby = rawController.lobby
      ? {
          ...rawController.lobby,
          seats: rawController.lobby.seats.map((s) => ({
            ...s,
            name: s.name
              ? localizePlayerName(s.name, s.house, locale, s.isAi)
              : null,
          })),
        }
      : null;

    const localizedPending = rawController.hotseatPendingPlayer
      ? {
          ...rawController.hotseatPendingPlayer,
          name: localizePlayerName(
            rawController.hotseatPendingPlayer.name,
            rawController.hotseatPendingPlayer.house,
            locale,
            rawController.hotseatPendingPlayer.isAi
          ),
        }
      : null;

    return {
      ...rawController,
      game: localizedGame,
      lobby: localizedLobby,
      hotseatPendingPlayer: localizedPending,
      error: rawController.error
        ? formatErrorMessage(rawController.error, locale)
        : null,
    };
  }, [rawController, localizedGame, locale]);

  // Memoized showcase 19-hex Westeros island — only allocated while on Lobby screen (#148)
  const isLobbyVisible = !rawController.game || rawController.game.phase === 'lobby';
  const lobbyShowcaseGame = useMemo<ClientGameView | null>(() => {
    if (!isLobbyVisible) return null;
    const raw = createInitialGameState({
      roomCode: 'SHOW',
      setupMode: 'balanced',
      mapPreset: 'standard_19',
      maxPlayers: 4,
      seed: 20261225,
      players: [
        { id: 's0', name: 'Stark', house: 'stark', seatIndex: 0, isAi: true, connected: true },
        { id: 's1', name: 'Lannister', house: 'lannister', seatIndex: 1, isAi: true, connected: true },
        { id: 's2', name: 'Targaryen', house: 'targaryen', seatIndex: 2, isAi: true, connected: true },
        { id: 's3', name: 'Tyrell', house: 'tyrell', seatIndex: 3, isAi: true, connected: true },
      ],
    });
    const showcaseHouses: Array<{
      hexIdx: number;
      cornerIdx: number;
      ownerId: string;
      house: 'stark' | 'lannister' | 'targaryen' | 'tyrell';
      type: 'city' | 'settlement';
    }> = [
      { hexIdx: 0, cornerIdx: 2, ownerId: 's0', house: 'stark', type: 'city' },
      { hexIdx: 3, cornerIdx: 4, ownerId: 's1', house: 'lannister', type: 'city' },
      { hexIdx: 6, cornerIdx: 0, ownerId: 's2', house: 'targaryen', type: 'city' },
      { hexIdx: 9, cornerIdx: 1, ownerId: 's3', house: 'tyrell', type: 'settlement' },
    ];
    for (const s of showcaseHouses) {
      const hex = BOARD_TOPOLOGY.hexes[s.hexIdx];
      if (!hex) continue;
      const vid = hex.vertexIds[s.cornerIdx];
      const vNode = BOARD_TOPOLOGY.vertexById[vid];
      if (vid && raw.vertices[vid]) {
        raw.vertices[vid] = {
          ...raw.vertices[vid],
          building: { ownerId: s.ownerId, house: s.house, type: s.type },
        };
      }
      const eid = vNode?.incidentEdgeIds[0];
      if (eid && raw.edges[eid]) {
        raw.edges[eid] = {
          ...raw.edges[eid],
          road: { ownerId: s.ownerId, house: s.house },
        };
      }
    }
    return sanitizeGameForPlayer(raw, null);
  }, [isLobbyVisible]);

  const noopHandler = useCallback(() => {}, []);

  const game = controller.game;

  const selfPlayer = useMemo(() => {
    if (!game) return null;
    return (
      game.players.find((p) => p.isSelf) ??
      (game.selfPlayerId
        ? game.players.find((p) => p.id === game.selfPlayerId) ?? null
        : null)
    );
  }, [game]);

  const actingPlayerId =
    game?.subPhase === 'special_build' && game.specialBuildPlayerId
      ? game.specialBuildPlayerId
      : game?.activePlayerId ?? null;

  const isMyAction = Boolean(
    game && selfPlayer && actingPlayerId === selfPlayer.id
  );

  // Reset active build placement mode & blocked whisper feedback whenever turn / subPhase changes
  useEffect(() => {
    setActiveBuildMode(null);
    setHoveredBlocked(null);
    setClickedBlocked(null);
  }, [game?.turnNumber, game?.phase, game?.subPhase, actingPlayerId]);

  // Clear stale hover/click blocked whispers when leaving build placement mode
  useEffect(() => {
    if (
      activeBuildMode === null &&
      game?.phase !== 'setup_round_1' &&
      game?.phase !== 'setup_round_2'
    ) {
      setHoveredBlocked(null);
    }
  }, [activeBuildMode, game?.phase]);

  // Auto-dismiss clicked blocked-placement whisper pill after 2.4s (#214)
  useEffect(() => {
    if (!clickedBlocked) return;
    const timer = window.setTimeout(() => setClickedBlocked(null), 2400);
    return () => window.clearTimeout(timer);
  }, [clickedBlocked?.seq]);

  // Reactive procedural sound effects on dice rolls, Night King moves, turn wakeup & 10-VP victory
  const prevRollSeqRef = useRef<number | null>(null);
  const prevRobberHexRef = useRef<string | null>(null);
  const prevActingIdRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!game) {
      prevRollSeqRef.current = null;
      prevRobberHexRef.current = null;
      prevActingIdRef.current = null;
      prevPhaseRef.current = null;
      return;
    }

    if (
      game.lastDiceRoll &&
      prevRollSeqRef.current !== null &&
      game.lastDiceRoll.seq !== prevRollSeqRef.current
    ) {
      if (game.lastDiceRoll.total === 7) {
        soundEngine.playDiceSeven();
        setWinterFlashSeq(game.lastDiceRoll.seq);
      } else {
        if (game.lastDiceRoll.rollerId !== selfPlayer?.id) {
          soundEngine.playDiceRoll();
        }
        if (game.producingHexIds.length > 0) {
          setProductionBurst({
            hexIds: [...game.producingHexIds],
            seq: game.lastDiceRoll.seq,
          });
        }
      }
    }
    prevRollSeqRef.current = game.lastDiceRoll?.seq ?? 0;

    // Royal Decree Banner: Longest Road (+2 VP), Largest Army (+2 VP), or Monopoly!
    if (
      prevLongestRoadRef.current !== null &&
      game.longestRoadHolderId &&
      game.longestRoadHolderId !== prevLongestRoadRef.current
    ) {
      const holder = game.players.find((p) => p.id === game.longestRoadHolderId);
      if (holder) {
        soundEngine.playBadgeClaim();
        setDecreeBanner({
          id: Date.now(),
          kind: 'road',
          house: holder.house,
          title: `${t.awards.longestRoad.name} ${t.awards.longestRoad.vpBadge}`,
          subtitle: `${holder.name} · ${getHouseTranslation(t, holder.house).shortName}`,
        });
      }
    }
    prevLongestRoadRef.current = game.longestRoadHolderId ?? '';

    if (
      prevLargestArmyRef.current !== null &&
      game.largestArmyHolderId &&
      game.largestArmyHolderId !== prevLargestArmyRef.current
    ) {
      const holder = game.players.find((p) => p.id === game.largestArmyHolderId);
      if (holder) {
        soundEngine.playBadgeClaim();
        setDecreeBanner({
          id: Date.now() + 1,
          kind: 'army',
          house: holder.house,
          title: `${t.awards.largestArmy.name} ${t.awards.largestArmy.vpBadge}`,
          subtitle: `${holder.name} · ${getHouseTranslation(t, holder.house).shortName}`,
        });
      }
    }
    prevLargestArmyRef.current = game.largestArmyHolderId ?? '';

    const latestLog = game.log[game.log.length - 1];
    if (
      latestLog &&
      prevLastLogSeqRef.current > 0 &&
      latestLog.seq > prevLastLogSeqRef.current &&
      (latestLog.key === 'playedMonopoly' || latestLog.key === 'play_monopoly')
    ) {
      const actor = game.players.find((p) => p.id === latestLog.playerId);
      if (actor) {
        soundEngine.playBadgeClaim();
        setDecreeBanner({
          id: Date.now() + 2,
          kind: 'monopoly',
          house: actor.house,
          title: exp.monopolyDecreeTitle,
          subtitle: formatGameLog(latestLog, locale, game.players),
        });
      }
    }
    if (latestLog) {
      prevLastLogSeqRef.current = latestLog.seq;
    }

    if (
      prevRobberHexRef.current !== null &&
      game.robberHexId !== prevRobberHexRef.current
    ) {
      soundEngine.playNightKingHorn();
    }
    prevRobberHexRef.current = game.robberHexId;

    if (
      selfPlayer &&
      actingPlayerId === selfPlayer.id &&
      prevActingIdRef.current !== null &&
      prevActingIdRef.current !== selfPlayer.id &&
      game.phase !== 'finished'
    ) {
      soundEngine.playTurnChime();
    }
    prevActingIdRef.current = actingPlayerId;

    if (
      game.phase === 'finished' &&
      prevPhaseRef.current !== null &&
      prevPhaseRef.current !== 'finished'
    ) {
      soundEngine.playVictoryTheme();
    }
    prevPhaseRef.current = game.phase;
  }, [game, selfPlayer, actingPlayerId]);

  // Auto-fade Royal Decree Floating Banner after 3.2s
  useEffect(() => {
    if (!decreeBanner) return;
    const timer = window.setTimeout(() => setDecreeBanner(null), 3200);
    return () => window.clearTimeout(timer);
  }, [decreeBanner?.id]);

  // Clear Winter Frost Vignette after 1.3s
  useEffect(() => {
    if (!winterFlashSeq) return;
    const timer = window.setTimeout(() => setWinterFlashSeq(0), 1300);
    return () => window.clearTimeout(timer);
  }, [winterFlashSeq]);

  // Global Keyboard Shortcuts: 'N' toggles Rim Plaques / Pure Diorama, 'H' toggles Zen Mode, 'Escape' cancels build / drawer / Zen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (
        (e.key === 'n' || e.key === 'N') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        if (game && game.phase !== 'lobby') {
          e.preventDefault();
          soundEngine.playUiTap();
          setNumberDisplayMode((m) => (m === 'rim' ? 'pure' : 'rim'));
        }
      } else if (
        (e.key === 'h' || e.key === 'H') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        if (game) {
          e.preventDefault();
          soundEngine.playUiTap();
          setZenMode((v) => !v);
        }
      } else if (e.key === 'Escape') {
        if (activeBuildMode) {
          setActiveBuildMode(null);
        } else if (activeDrawer) {
          setActiveDrawer(null);
        } else if (zenMode) {
          setZenMode(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, activeBuildMode, activeDrawer, zenMode]);

  const handleDispatch = useCallback(
    (action: ClientAction) => {
      setHoveredBlocked(null);
      setClickedBlocked(null);
      controller.dispatchAction(action);
    },
    [controller]
  );

  const handleBlockedPlacementHover = useCallback(
    (event: BlockedPlacementEvent | null) => {
      setHoveredBlocked(event);
    },
    []
  );

  const handleBlockedPlacementClick = useCallback(
    (event: BlockedPlacementEvent) => {
      soundEngine.playInvalidTap();
      blockedClickSeqRef.current += 1;
      setClickedBlocked({ event, seq: blockedClickSeqRef.current });
    },
    []
  );

  const toggleDrawer = useCallback((drawer: Exclude<RightDrawerTab, null>) => {
    setActiveDrawer((prev) => (prev === drawer ? null : drawer));
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setActiveDrawer(null);
  }, []);

  const handleToggleZen = useCallback(() => {
    setZenMode((v) => !v);
  }, []);

  const handleToggleNumberDisplayMode = useCallback(() => {
    setNumberDisplayMode((m) => (m === 'rim' ? 'pure' : 'rim'));
  }, []);

  const handleOpenTrade = useCallback(() => {
    toggleDrawer('trade');
  }, [toggleDrawer]);

  const handleOpenDevCards = useCallback(() => {
    toggleDrawer('dev');
  }, [toggleDrawer]);

  // Stabilize BoardStage lastDiceRoll reference across unrelated HUD renders (#148)
  const boardLastDiceRoll = useMemo(() => {
    const roll = game?.lastDiceRoll;
    if (!roll) return null;
    return { die1: roll.die1, die2: roll.die2, seq: roll.seq };
  }, [game?.lastDiceRoll?.seq, game?.lastDiceRoll?.die1, game?.lastDiceRoll?.die2]);

  // Compute active topology for 19 / 30 / 37-hex maps
  const topology = useMemo(() => {
    if (!game) return BOARD_TOPOLOGY;
    return BOARD_TOPOLOGIES[game.mapPreset] ?? BOARD_TOPOLOGY;
  }, [game?.mapPreset]);

  // Compute live 3D board highlight targets & build mode cursor
  const {
    validVertexIds,
    validEdgeIds,
    validRobberHexIds,
    effectiveHoveredBuildMode,
  } = useMemo(() => {
    if (!game || !isMyAction || game.phase === 'finished') {
      return {
        validVertexIds: [] as string[],
        validEdgeIds: [] as string[],
        validRobberHexIds: [] as string[],
        effectiveHoveredBuildMode: null as HoveredBuildMode,
      };
    }

    // 1. Snake-Draft Setup Rounds 1 & 2
    if (game.phase === 'setup_round_1' || game.phase === 'setup_round_2') {
      if (game.setupStep === 'road') {
        return {
          validVertexIds: [],
          validEdgeIds: game.validMoves.roadEdgeIds,
          validRobberHexIds: [],
          effectiveHoveredBuildMode: 'road' as HoveredBuildMode,
        };
      }
      return {
        validVertexIds: game.validMoves.settlementVertexIds,
        validEdgeIds: [],
        validRobberHexIds: [],
        effectiveHoveredBuildMode: 'settlement' as HoveredBuildMode,
      };
    }

    // 2. Road Building Development Card (2 free roads)
    if (
      game.subPhase === 'road_building_1' ||
      game.subPhase === 'road_building_2'
    ) {
      return {
        validVertexIds: [],
        validEdgeIds: game.validMoves.roadEdgeIds,
        validRobberHexIds: [],
        effectiveHoveredBuildMode: 'road' as HoveredBuildMode,
      };
    }

    // 3. Mandatory Night King Relocation
    if (game.subPhase === 'move_robber') {
      return {
        validVertexIds: [],
        validEdgeIds: [],
        validRobberHexIds: game.validMoves.robberHexIds,
        effectiveHoveredBuildMode: null as HoveredBuildMode,
      };
    }

    // 4. Main Actions or 5-8p Special Building Phase
    if (
      game.subPhase === 'main_actions' ||
      game.subPhase === 'special_build'
    ) {
      if (activeBuildMode === 'road') {
        return {
          validVertexIds: [],
          validEdgeIds: game.validMoves.roadEdgeIds,
          validRobberHexIds: [],
          effectiveHoveredBuildMode: 'road' as HoveredBuildMode,
        };
      }
      if (activeBuildMode === 'settlement') {
        return {
          validVertexIds: game.validMoves.settlementVertexIds,
          validEdgeIds: [],
          validRobberHexIds: [],
          effectiveHoveredBuildMode: 'settlement' as HoveredBuildMode,
        };
      }
      if (activeBuildMode === 'city') {
        return {
          validVertexIds: game.validMoves.cityVertexIds,
          validEdgeIds: [],
          validRobberHexIds: [],
          effectiveHoveredBuildMode: 'city' as HoveredBuildMode,
        };
      }
    }

    return {
      validVertexIds: [],
      validEdgeIds: [],
      validRobberHexIds: [],
      effectiveHoveredBuildMode: null as HoveredBuildMode,
    };
  }, [game, isMyAction, activeBuildMode]);

  const handleSelectVertex = useCallback(
    (vertexId: string) => {
      if (!game || !isMyAction) return;

      if (
        (game.phase === 'setup_round_1' || game.phase === 'setup_round_2') &&
        game.setupStep !== 'road' &&
        game.validMoves.settlementVertexIds.includes(vertexId)
      ) {
        soundEngine.playBuildSettlement();
        handleDispatch({ type: 'build_settlement', vertexId });
        return;
      }

      if (
        activeBuildMode === 'settlement' &&
        game.validMoves.settlementVertexIds.includes(vertexId)
      ) {
        soundEngine.playBuildSettlement();
        handleDispatch({ type: 'build_settlement', vertexId });
        setActiveBuildMode(null);
        return;
      }

      if (
        activeBuildMode === 'city' &&
        game.validMoves.cityVertexIds.includes(vertexId)
      ) {
        soundEngine.playBuildCity();
        handleDispatch({ type: 'build_city', vertexId });
        setActiveBuildMode(null);
      }
    },
    [game, isMyAction, activeBuildMode, handleDispatch]
  );

  const handleSelectEdge = useCallback(
    (edgeId: string) => {
      if (!game || !isMyAction) return;

      if (
        (game.phase === 'setup_round_1' || game.phase === 'setup_round_2') &&
        game.setupStep === 'road' &&
        game.validMoves.roadEdgeIds.includes(edgeId)
      ) {
        soundEngine.playBuildRoad();
        handleDispatch({ type: 'build_road', edgeId });
        return;
      }

      if (
        (game.subPhase === 'road_building_1' ||
          game.subPhase === 'road_building_2') &&
        game.validMoves.roadEdgeIds.includes(edgeId)
      ) {
        soundEngine.playBuildRoad();
        handleDispatch({ type: 'build_road', edgeId });
        return;
      }

      if (
        activeBuildMode === 'road' &&
        game.validMoves.roadEdgeIds.includes(edgeId)
      ) {
        soundEngine.playBuildRoad();
        handleDispatch({ type: 'build_road', edgeId });
        setActiveBuildMode(null);
      }
    },
    [game, isMyAction, activeBuildMode, handleDispatch]
  );

  const handleSelectHex = useCallback(
    (hexId: string) => {
      if (!game) return;

      if (
        isMyAction &&
        game.subPhase === 'move_robber' &&
        game.validMoves.robberHexIds.includes(hexId)
      ) {
        soundEngine.playNightKingHorn();
        handleDispatch({ type: 'move_robber', hexId });
        return;
      }

      soundEngine.playUiTap();
      setSelectedHarborId(null);
      setSelectedHexId(hexId);
      if (!zenMode) {
        setActiveDrawer('inspector');
      }
    },
    [game, isMyAction, zenMode, handleDispatch]
  );

  // Direct 3D Harbor Click (#104): Owned Harbor -> Maritime Trade Drawer pre-selected; Unowned -> Port Charter Card
  const handleSelectHarbor = useCallback(
    (harborId: string) => {
      if (!game) return;
      const harbor = game.harbors.find((h) => h.id === harborId);
      if (!harbor) return;
      soundEngine.playUiTap();

      const ownsHarbor = Boolean(
        selfPlayer &&
          harbor.vertexIds.some(
            (vid) => game.vertices[vid]?.building?.ownerId === selfPlayer.id
          )
      );

      if (ownsHarbor && game.phase === 'playing') {
        setSelectedHarborId(null);
        setFocusedTradeHarborId(harbor.id);
        setActiveDrawer('trade');
      } else {
        setActiveDrawer(null);
        setSelectedHarborId(harbor.id);
      }
    },
    [game, selfPlayer]
  );

  const handleMaritimeTradeExecuted = useCallback(
    (info: { harborId: string | null; give: ResourceType; receive: ResourceType }) => {
      if (!selfPlayer) return;
      tradeFxSeqRef.current += 1;
      setTradeFxTrigger({
        harborId: info.harborId,
        playerId: selfPlayer.id,
        give: info.give,
        receive: info.receive,
        seq: tradeFxSeqRef.current,
      });
    },
    [selfPlayer]
  );

  const formatLogEntry = useCallback(
    (entry: GameLogEntry) => formatGameLog(entry, locale, game?.players),
    [locale, game?.players]
  );

  const activeBlockedPlacement = clickedBlocked?.event ?? hoveredBlocked;

  return (
    <div
      className="wc-app-root"
      data-theme={lightingTheme}
      data-locale={locale}
    >
      {/* Hidden SVG Optical Liquid-Glass Refraction Filter Definition (#118) */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}
      >
        <defs>
          <filter id="wc-liquid-glass" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.018"
              numOctaves="2"
              seed="7"
              result="lensNoise"
            />
            <feGaussianBlur in="lensNoise" stdDeviation="2.5" result="smoothLens" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="smoothLens"
              scale="2.5"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Top 28px macOS WKWebView Native Window Drag Zone */}
      <div className="wc-macos-drag-strip" />

      {!game || game.phase === 'lobby' ? (
        <>
          {/* Live Orbiting 3D Westeros Showcase Backdrop Behind Liquid-Glass Entry UI */}
          {lobbyShowcaseGame && (
            <div className="wc-stage-layer" style={{ pointerEvents: 'none' }}>
              <BoardStage
                game={lobbyShowcaseGame}
                topology={BOARD_TOPOLOGY}
                validVertexIds={[]}
                validEdgeIds={[]}
                validRobberHexIds={[]}
                selectedHexId={null}
                hoveredBuildMode={null}
                cameraPreset="cinematic"
                lightingTheme={lightingTheme}
                locale={locale}
                lastDiceRoll={null}
                producingHexIds={[]}
                onSelectVertex={noopHandler}
                onSelectEdge={noopHandler}
                onSelectHex={noopHandler}
              />
            </div>
          )}

          <LobbyScreen
            controller={controller}
            locale={locale}
            supportedLocales={SUPPORTED_LOCALES}
            lightingTheme={lightingTheme}
            muted={muted}
            t={t}
            onChangeLocale={setLocale}
            onToggleTheme={handleToggleTheme}
            onToggleMute={handleToggleMute}
          />
        </>
      ) : (
        <>
          {/* Full-Bleed 3D Westeros Island Tabletop Stage */}
          <div className="wc-stage-layer">
            <BoardStage
              game={game}
              topology={topology}
              validVertexIds={validVertexIds}
              validEdgeIds={validEdgeIds}
              validRobberHexIds={validRobberHexIds}
              selectedHexId={selectedHexId}
              hoveredBuildMode={effectiveHoveredBuildMode}
              cameraPreset={cameraPreset}
              lightingTheme={lightingTheme}
              numberDisplayMode={numberDisplayMode}
              locale={locale}
              lastDiceRoll={boardLastDiceRoll}
              producingHexIds={game.producingHexIds}
              onSelectVertex={handleSelectVertex}
              onSelectEdge={handleSelectEdge}
              onSelectHex={handleSelectHex}
              onSelectHarbor={handleSelectHarbor}
              onBlockedPlacementHover={handleBlockedPlacementHover}
              onBlockedPlacementClick={handleBlockedPlacementClick}
              tradeFxTrigger={tradeFxTrigger}
              productionBurst={productionBurst}
            />
          </div>

          {/* Rolling 7 / Night King Glacier-Cyan Perimeter Frost Vignette */}
          {winterFlashSeq > 0 && (
            <div key={winterFlashSeq} className="wc-winter-flash" aria-hidden="true" />
          )}

          {/* Royal Decree Floating Banner (Longest Road / Largest Army / Monopoly) */}
          {decreeBanner && !zenMode && (
            <div key={decreeBanner.id} className="wc-decree-banner" role="status">
              <HouseSigil house={decreeBanner.house} size={30} />
              <div>
                <div
                  className="wc-serif"
                  style={{
                    fontSize: 13.5,
                    fontWeight: 700,
                    color: 'var(--wc-gold-bright)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {decreeBanner.kind === 'road' && <Crown size={14} />}
                  {decreeBanner.kind === 'army' && <Shield size={14} />}
                  {decreeBanner.kind === 'monopoly' && <Sparkles size={14} />}
                  <span>{decreeBanner.title}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--wc-text-secondary)' }}>
                  {decreeBanner.subtitle}
                </div>
              </div>
            </div>
          )}

          {/* Non-Obstructive Spatial HUD Overlay (>=82% Open 3D Viewport!) */}
          <div className="wc-hud-layer">
            <TopHUD
              game={game}
              selfPlayer={selfPlayer}
              activeBuildMode={activeBuildMode}
              cameraPreset={cameraPreset}
              lightingTheme={lightingTheme}
              numberDisplayMode={numberDisplayMode}
              muted={muted}
              zenMode={zenMode}
              activeDrawer={activeDrawer}
              locale={locale}
              supportedLocales={SUPPORTED_LOCALES}
              roomCode={controller.roomCode}
              inviteUrl={controller.inviteUrl}
              lanInviteUrls={controller.lanInviteUrls}
              t={t}
              onChangeCamera={(preset) => {
                setCameraPreset(preset);
                if (preset === 'inspect' && !selectedHexId) {
                  setSelectedHexId(game.hexOrder[0] ?? 'hex_0');
                  setActiveDrawer('inspector');
                }
              }}
              onToggleNumberDisplayMode={handleToggleNumberDisplayMode}
              onToggleTheme={handleToggleTheme}
              onToggleMute={handleToggleMute}
              onToggleZen={handleToggleZen}
              onToggleDrawer={toggleDrawer}
              onChangeLocale={setLocale}
              onLeaveGame={controller.leaveRoom}
            />

            {/* Compact Rose-Tinted Liquid-Glass Blocked Placement Whisper Pill (#214) */}
            {activeBlockedPlacement && !zenMode && (
              <div
                key={clickedBlocked ? `blk-${clickedBlocked.seq}` : `blk-h-${activeBlockedPlacement.reason}`}
                className={`wc-blocked-whisper-pill ${
                  clickedBlocked ? 'is-pulsing' : ''
                }`}
                data-blocked-reason={activeBlockedPlacement.reason}
                role="status"
                aria-live="polite"
              >
                <Ban size={13} color="#fda4af" style={{ flexShrink: 0 }} />
                <span>{exp.blockedPlacement[activeBlockedPlacement.reason]}</span>
              </div>
            )}

            {/* Floating Non-Blocking Error Toast */}
            {controller.error && !zenMode && (
              <div
                className="wc-glass-elevated wc-hud-interactive"
                style={{
                  alignSelf: 'center',
                  padding: '7px 14px',
                  borderRadius: 999,
                  background: 'var(--wc-danger-bg)',
                  border: '0.5px solid rgba(239, 68, 68, 0.5)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 12,
                }}
              >
                <span>{controller.error}</span>
                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{ height: 22, fontSize: 10.5 }}
                  onClick={controller.clearError}
                >
                  {t.common.close}
                </button>
              </div>
            )}

            {/* Open Center Viewport (Left Medallion Ribbon sits fixed at far-left edge!) */}
            <div style={{ flex: 1 }} />

            {/* Slim Context-Aware Bottom Pill Dock (HIDDEN during Setup!) */}
            {!zenMode && (
              <ActionDock
                game={game}
                selfPlayer={selfPlayer}
                activeBuildMode={activeBuildMode}
                t={t}
                onSetBuildMode={setActiveBuildMode}
                onOpenTrade={handleOpenTrade}
                onOpenDevCards={handleOpenDevCards}
                onAction={handleDispatch}
              />
            )}
          </div>

          {/* Ultra-Slim 56px Left Edge House Medallion Ribbon */}
          {!zenMode && <PlayerSidebar game={game} t={t} />}

          {/* Right-Edge Collapsible Drawers (<=310px width, zero center board obstruction) */}
          {!zenMode && (
            <>
              <DioramaInspector
                open={activeDrawer === 'inspector'}
                game={game}
                topology={topology}
                selectedHexId={selectedHexId}
                t={t}
                onSelectHex={(hid) => setSelectedHexId(hid)}
                onAction={handleDispatch}
                onClose={() => setActiveDrawer(null)}
              />

              <TradeDrawer
                open={activeDrawer === 'trade'}
                game={game}
                selfPlayer={selfPlayer}
                focusedHarborId={focusedTradeHarborId}
                t={t}
                onAction={handleDispatch}
                onMaritimeTradeExecuted={handleMaritimeTradeExecuted}
                onClose={() => {
                  setFocusedTradeHarborId(null);
                  setActiveDrawer(null);
                }}
              />

              <HarborCharterPlacard
                harbor={
                  selectedHarborId
                    ? game.harbors.find((h) => h.id === selectedHarborId) ?? null
                    : null
                }
                isOwned={Boolean(
                  selectedHarborId &&
                    selfPlayer &&
                    game.harbors
                      .find((h) => h.id === selectedHarborId)
                      ?.vertexIds.some(
                        (vid) =>
                          game.vertices[vid]?.building?.ownerId === selfPlayer.id
                      )
                )}
                canTradeNow={Boolean(
                  game.phase === 'playing' &&
                    isMyAction &&
                    game.validMoves.canTrade
                )}
                t={t}
                onOpenTrade={() => {
                  setFocusedTradeHarborId(selectedHarborId);
                  setSelectedHarborId(null);
                  setActiveDrawer('trade');
                }}
                onClose={() => setSelectedHarborId(null)}
              />

              <DevCardModal
                open={activeDrawer === 'dev'}
                game={game}
                selfPlayer={selfPlayer}
                t={t}
                onAction={handleDispatch}
                onClose={() => setActiveDrawer(null)}
              />

              <ChroniclePanel
                open={activeDrawer === 'chronicle'}
                game={game}
                chatMessages={controller.chatMessages}
                t={t}
                formatLog={formatLogEntry}
                onSendChat={controller.sendChat}
                onClose={handleCloseDrawer}
              />

              <AlmanacModal
                open={activeDrawer === 'almanac'}
                t={t}
                onClose={handleCloseDrawer}
              />
            </>
          )}

          {/* Compact Bottom-Anchored Action Sheets (7-Roll Discard, Steal, Incoming Trade) */}
          <DiscardModal
            game={game}
            selfPlayer={selfPlayer}
            t={t}
            onAction={handleDispatch}
          />

          <StealModal
            game={game}
            selfPlayer={selfPlayer}
            t={t}
            onAction={handleDispatch}
          />

          <IncomingTradeBanner
            game={game}
            selfPlayer={selfPlayer}
            t={t}
            onAction={handleDispatch}
          />

          {/* Match-End 10-VP Coronation Overlay (with Inspect Realm minimize mode) */}
          <VictoryScreen
            game={game}
            t={t}
            onRematch={() => controller.rematch(game.setupMode, game.mapPreset)}
            onBackToLobby={controller.leaveRoom}
          />

          {/* Hotseat Turn Hand-Off Privacy Shield */}
          <HotseatPrivacyOverlay controller={controller} t={t} />
        </>
      )}
    </div>
  );
};

export default App;
