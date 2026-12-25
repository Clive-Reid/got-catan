/**
 * Realm of Westeros: Catan — 5-Language Type-Safe Localization Schema
 * Supported Locales: 'zh-TW' | 'zh-CN' | 'en' | 'ja' | 'ko'
 *
 * Every language dictionary (zhTW, zhCN, en, ja, ko) implements the exact
 * `TranslationBundle` interface so TypeScript strictly enforces 100% parity
 * with zero missing keys across all 5 languages.
 */

import type {
  BoardCameraPreset,
  BoardSetupMode,
  BuildableType,
  ConnectionStatus,
  DevCardType,
  GameLogCategory,
  GamePhase,
  HarborType,
  HouseId,
  LightingTheme,
  Locale,
  MapPresetId,
  PlayMode,
  ResourceType,
  SceneId,
  TerrainType,
  TurnSubPhase,
  VpCardId,
  WesterosPortId,
} from '../types';

export type { Locale };
export { ALL_LOCALES } from '../types';

export interface SupportedLocaleMeta {
  code: Locale;
  /** Compact pill label for HUD / Lobby segmented switchers: 繁中 / 简中 / EN / 日本語 / 한국어 */
  shortLabel: string;
  /** Full native language name: 繁體中文 / 简体中文 / English / 日本語 / 한국어 */
  nativeName: string;
  /** Standard BCP-47 <html lang="..."> value */
  htmlLang: string;
  /** GoT-themed engraved serif display/heading font stack for this script */
  fontHeading: string;
  /** Apple-grade legible body UI font stack for this script */
  fontBody: string;
}

export interface ResourceTranslation {
  /** Official Catan resource name (e.g. 木材 / Lumber / レンガ / 목재) */
  name: string;
  /** Compact 1-2 word badge label */
  shortName: string;
  /** Game of Thrones thematic resource name (e.g. 北境硬木 / Northern Timber) */
  loreName: string;
  /** Matching terrain name */
  terrainName: string;
  /** Flavor & usage description */
  description: string;
}

export interface TerrainTranslation {
  /** Thematic GoT terrain name */
  name: string;
  /** Standard Catan terrain name */
  catanName: string;
  /** Resource yield label */
  resourceLabel: string;
}

export interface SceneTranslation {
  /** Canonical GoT location title */
  title: string;
  /** Atmospheric subtitle (e.g. English/canonical subtitle or poetic epithet) */
  subtitle: string;
  /** Westeros / Essos geographical region */
  region: string;
  /** Resource & flavor yield label */
  resourceLabel: string;
  /** Miniature diorama lore narrative */
  narrative: string;
  /** 3 sculpted 3D miniature landmarks visible on the hex tile */
  landmarks: [string, string, string];
}

export interface HouseTranslation {
  /** Full Great House name (e.g. 史塔克家族 / House Stark / スターク家 / 스타크 가문) */
  name: string;
  /** Compact House name (e.g. 史塔克 / Stark / スターク / 스타크) */
  shortName: string;
  /** Ancestral seat (e.g. 臨冬城 / Winterfell / ウィンターフェル / 윈터펠) */
  seat: string;
  /** Combined Seat · House badge */
  seatAndHouse: string;
  /** Coat-of-arms sigil emblem name */
  sigil: string;
  /** Official canon House Words / Motto */
  words: string;
  /** Iconic AI Great House Lord persona name */
  aiLordName: string;
  /** AI Great House Lord title */
  aiLordTitle: string;
  /** Faction custom Road miniature name */
  roadName: string;
  /** Faction custom Road architectural description */
  roadDesc: string;
  /** Faction custom Settlement miniature name */
  settlementName: string;
  /** Faction custom Settlement architectural description */
  settlementDesc: string;
  /** Faction custom City miniature name */
  cityName: string;
  /** Faction custom City architectural description */
  cityDesc: string;
}

export interface HarborTypeTranslation {
  /** Full port ratio + type label (e.g. 3:1 通用商港 / 2:1 木材港) */
  label: string;
  /** Compact label for pills */
  shortLabel: string;
  /** Clear maritime trade rule explanation */
  rateDescription: string;
}

export interface WesterosPortTranslation {
  /** Canonical GoT harbor name */
  name: string;
  /** Westeros / Essos coastal region */
  region: string;
  /** Ratio badge */
  ratioLabel: '3:1' | '2:1';
  /** Port description & maritime exchange rule */
  description: string;
}

export interface BuildableTranslation {
  /** Compact action button label for slim bottom dock */
  actionLabel: string;
  /** Compact 1-word / 2-char piece noun (e.g. 道路 / 封地 / 主城 / 發展卡) */
  shortName: string;
  /** Official Catan component name */
  catanName: string;
  /** Westeros thematic build title */
  loreName: string;
  /** VP & yield badge */
  vpBadge: string;
  /** Per-player supply cap or deck limit badge */
  limitBadge: string;
  /** Almanac & tooltip rules summary */
  description: string;
}

export interface DevCardTranslation {
  /** Westeros thematic card title */
  name: string;
  /** Official Catan card name */
  catanName: string;
  /** Deck count badge (e.g. 牌庫 14 張 / 14 in deck) */
  deckCountLabel: string;
  /** Concise effect summary on card face / dock */
  shortDesc: string;
  /** Full official Catan 5th Edition timing & effect rules */
  rules: string;
}

export interface VpRelicTranslation {
  /** Westeros hidden +1 VP relic card name */
  name: string;
  /** Flavor & +1 VP description */
  description: string;
}

export interface AwardTranslation {
  /** Primary badge title (GoT + Catan idiomatic) */
  name: string;
  /** Official Catan award name */
  catanName: string;
  /** +2 VP badge */
  vpBadge: string;
  /** Minimum threshold label (5+ roads / 3+ knights) */
  requirement: string;
  /** Full tie-breaking & transfer rule */
  description: string;
}

export interface LogTemplateDictionary {
  gameStarted: string;
  turnStarted: string;
  turnEnded: string;
  setupSettlement: string;
  setupRoad: string;
  startingResources: string;
  diceRolled: string;
  diceRolledSeven: string;
  resourceYield: string;
  noResourceYield: string;
  bankShortage: string;
  discardedOnSeven: string;
  movedNightKing: string;
  movedNightKingScene: string;
  stoleResourceSelf: string;
  stoleResourcePublic: string;
  noStealTarget: string;
  builtRoad: string;
  builtFreeRoad: string;
  builtSettlement: string;
  upgradedCity: string;
  boughtDevCard: string;
  playedKnight: string;
  playedRoadBuilding: string;
  playedYearOfPlenty: string;
  playedMonopoly: string;
  proposedTrade: string;
  acceptedTrade: string;
  declinedTrade: string;
  completedTrade: string;
  cancelledTrade: string;
  maritimeTrade: string;
  claimedLongestRoad: string;
  lostLongestRoad: string;
  claimedLargestArmy: string;
  specialBuildStarted: string;
  specialBuildEnded: string;
  victoryClaimed: string;
}

export interface TranslationBundle {
  locale: Locale;

  app: {
    title: string;
    subtitle: string;
    windowTitle: string;
    editionBadge: string;
    tagline: string;
    trademarkNotice: string;
  };

  common: {
    confirm: string;
    cancel: string;
    close: string;
    reset: string;
    copy: string;
    copied: string;
    apply: string;
    back: string;
    next: string;
    prev: string;
    start: string;
    ready: string;
    waiting: string;
    you: string;
    aiLord: string;
    human: string;
    host: string;
    online: string;
    offline: string;
    vp: string;
    vpFull: string;
    cardsCount: string;
    turnCount: string;
    roundCount: string;
    languageLabel: string;
    none: string;
    all: string;
    or: string;
    vs: string;
    unknownLord: string;
  };

  connection: Record<ConnectionStatus, string>;

  errors: {
    roomNotFound: string;
    roomFull: string;
    gameAlreadyStarted: string;
    notYourTurn: string;
    invalidPlacement: string;
    insufficientResources: string;
    bankShortage: string;
    devDeckEmpty: string;
    alreadyPlayedDevCard: string;
    cannotPlayBoughtSameTurn: string;
    invalidTradeGift: string;
    invalidTradeSameResource: string;
    connectionLost: string;
    genericError: string;
  };

  lobby: {
    heroEyebrow: string;
    modes: Record<
      PlayMode,
      {
        label: string;
        shortLabel: string;
        badge: string;
        description: string;
      }
    >;
    setupModes: Record<
      BoardSetupMode,
      {
        label: string;
        shortLabel: string;
        badge: string;
        description: string;
      }
    >;
    mapPresets: Record<
      MapPresetId,
      {
        label: string;
        shortLabel: string;
        hexBadge: string;
        playersBadge: string;
        description: string;
      }
    >;
    playerCountLabel: string;
    playerCountOption: string;
    mapScaleLabel: string;
    specialBuildEnabledBadge: string;
    profileTitle: string;
    playerNameLabel: string;
    playerNamePlaceholder: string;
    defaultPlayerName: string;
    chooseHouseTitle: string;
    houseMottoLabel: string;
    houseSeatLabel: string;
    houseAiLordLabel: string;
    houseArchitectureTitle: string;

    online: {
      createTab: string;
      joinTab: string;
      roomCodeLabel: string;
      roomCodePlaceholder: string;
      maxSeatsLabel: string;
      seats3Label: string;
      seats4Label: string;
      boardModeLabel: string;
      createRoomBtn: string;
      joinRoomBtn: string;
      publicRoomsTitle: string;
      refreshRoomsBtn: string;
      noPublicRooms: string;
      joinListedRoomBtn: string;
      roomCouncilTitle: string;
      roomCodeBadge: string;
      inviteTitle: string;
      inviteUrlLabel: string;
      lanUrlsLabel: string;
      lanUrlsHint: string;
      copyLinkBtn: string;
      copiedLinkBtn: string;
      seatsTitle: string;
      seatNumber: string;
      emptySeat: string;
      waitingPlayer: string;
      addAiBtn: string;
      removeAiBtn: string;
      leaveRoomBtn: string;
      startGameBtn: string;
      waitingForHostBtn: string;
      minPlayersHint: string;
    };

    solo: {
      title: string;
      subtitle: string;
      opponentCountLabel: string;
      opponents2Label: string;
      opponents3Label: string;
      rivalLordsTitle: string;
      startSoloBtn: string;
    };

    hotseat: {
      title: string;
      subtitle: string;
      seatsTitle: string;
      addSeatBtn: string;
      removeSeatBtn: string;
      playerPlaceholder: string;
      humanSeatTag: string;
      aiSeatTag: string;
      privacyHint: string;
      startHotseatBtn: string;
    };

    hotseatPrivacy: {
      badge: string;
      title: string;
      passPrompt: string;
      subtitle: string;
      unlockBtn: string;
    };
  };

  hud: {
    cameras: Record<
      BoardCameraPreset,
      {
        label: string;
        shortLabel: string;
        tooltip: string;
      }
    >;
    themes: Record<
      LightingTheme,
      {
        label: string;
        shortLabel: string;
        tooltip: string;
      }
    >;
    soundOnTooltip: string;
    soundOffTooltip: string;
    zenHideHud: string;
    zenShowHud: string;
    zenHotkeyHint: string;
    almanacBtn: string;
    chronicleBtn: string;
    tradeBtn: string;
    inspectorBtn: string;
    inviteBtn: string;
    leaveGameBtn: string;
    leaveConfirmPrompt: string;
    bankLabel: string;
    bankTooltip: string;
    devDeckLabel: string;
    devDeckRemaining: string;
    turnBadge: string;
    roomBadge: string;
    phaseLabels: Record<GamePhase, string>;
    subPhaseLabels: Record<TurnSubPhase, string>;
  };

  prompts: {
    yourTurnBadge: string;
    waitingBadge: string;
    setupRound1SettlementSelf: string;
    setupRound1RoadSelf: string;
    setupRound2SettlementSelf: string;
    setupRound2RoadSelf: string;
    setupOtherSettlement: string;
    setupOtherRoad: string;
    preRollSelf: string;
    preRollOther: string;
    discardSelf: string;
    discardOther: string;
    moveRobberSelf: string;
    moveRobberOther: string;
    stealSelf: string;
    stealOther: string;
    roadBuildingSelf: string;
    roadBuildingOther: string;
    specialBuildSelf: string;
    specialBuildOther: string;
    mainActionsSelf: string;
    mainActionsOther: string;
    placingRoadHint: string;
    placingSettlementHint: string;
    placingCityHint: string;
    cancelPlacementBtn: string;
    matchFinished: string;
  };

  playerPanel: {
    councilTitle: string;
    expandTooltip: string;
    collapseTooltip: string;
    selfBadge: string;
    aiBadge: string;
    activeBadge: string;
    offlineBadge: string;
    publicVpLabel: string;
    totalVpLabel: string;
    hiddenVpTooltip: string;
    resourcesLabel: string;
    devCardsLabel: string;
    knightsLabel: string;
    roadLengthLabel: string;
    remainingSupplyLabel: string;
    remainingSummary: string;
    portsLabel: string;
    noPorts: string;
  };

  actionDock: {
    handTitle: string;
    emptyHand: string;
    devCardsTitle: string;
    emptyDevCards: string;
    rollDiceBtn: string;
    rollingLabel: string;
    preRollKnightBtn: string;
    diceTotalLabel: string;
    rollHistoryTitle: string;
    sevenRolledAlert: string;
    noYieldAlert: string;
    buildTitle: string;
    tradeBtn: string;
    endTurnBtn: string;
    endSpecialBuildBtn: string;
    cancelBuildBtn: string;
    boughtThisTurnTag: string;
    playableTag: string;
    passiveVpTag: string;
    disabledReasons: {
      notYourTurn: string;
      mustRollFirst: string;
      resolveSevenFirst: string;
      noTradeInSpecialBuild: string;
      insufficientResources: string;
      outOfPieces: string;
      noValidSpots: string;
      devDeckEmpty: string;
      oneDevCardPerTurn: string;
      boughtThisTurn: string;
      vpAutoRevealed: string;
    };
  };

  resources: Record<ResourceType, ResourceTranslation>;
  terrains: Record<TerrainType, TerrainTranslation>;
  buildables: Record<BuildableType, BuildableTranslation>;

  awards: {
    longestRoad: AwardTranslation;
    largestArmy: AwardTranslation;
  };

  nightKing: {
    name: string;
    title: string;
    subtitle: string;
    materialBadge: string;
    frozenBadge: string;
    frozenWarning: string;
    narrative: string;
    mechanics: string;
  };

  devCards: {
    drawerTitle: string;
    playBtn: string;
    buyBtn: string;
    deckRemainingLabel: string;
    onePerTurnNotice: string;
    boughtThisTurnNotice: string;
    passiveVpNotice: string;
    knightActionHint: string;
    roadBuildingActionHint: string;
    yearOfPlenty: {
      title: string;
      prompt: string;
      selectedCount: string;
      bankLeft: string;
      confirmBtn: string;
    };
    monopoly: {
      title: string;
      prompt: string;
      confirmBtn: string;
    };
    cards: Record<DevCardType, DevCardTranslation>;
    vpRelics: Record<VpCardId, VpRelicTranslation>;
  };

  trade: {
    drawerTitle: string;
    maritimeTab: string;
    domesticTab: string;
    maritime: {
      title: string;
      subtitle: string;
      giveLabel: string;
      wantLabel: string;
      rate4to1: string;
      rate3to1: string;
      rate2to1: string;
      swapBtn: string;
      bankShortage: string;
      needMoreResources: string;
      chooseDifferentResource: string;
    };
    domestic: {
      title: string;
      subtitle: string;
      youOfferLabel: string;
      youRequestLabel: string;
      targetLabel: string;
      allRivalsOption: string;
      proposeBtn: string;
      cancelOfferBtn: string;
      giftRuleWarning: string;
      sameResourceWarning: string;
      notEnoughInHandWarning: string;
      activeOfferTitle: string;
      waitingResponses: string;
      statusAccepted: string;
      statusDeclined: string;
      statusPending: string;
      finalizeTradeBtn: string;
      incomingTitle: string;
      incomingGivesYou: string;
      incomingWantsFromYou: string;
      acceptBtn: string;
      declineBtn: string;
      insufficientToAccept: string;
    };
  };

  discardModal: {
    title: string;
    description: string;
    waitingBanner: string;
    waitingPlayerItem: string;
    progressLabel: string;
    remainingHint: string;
    smartPickBtn: string;
    resetBtn: string;
    ownedAndKeep: string;
    decreaseAria: string;
    increaseAria: string;
    confirmBtn: string;
  };

  stealModal: {
    title: string;
    subtitle: string;
    publicVpInfo: string;
    stealActionChip: string;
  };

  inspector: {
    drawerTitle: string;
    galleryCounter: string;
    prevSceneBtn: string;
    nextSceneBtn: string;
    terrainLabel: string;
    tokenNumberLabel: string;
    desertNoToken: string;
    probabilityLabel: string;
    pipsUnit: string;
    frozenByNightKing: string;
    landmarksHeading: string;
    loreHeading: string;
    strongholdsHeading: string;
    noStrongholds: string;
    moveNightKingBtn: string;
    scenes: Record<SceneId, SceneTranslation>;
  };

  houses: Record<HouseId, HouseTranslation>;

  harbors: {
    title: string;
    defaultBankRateLabel: string;
    byType: Record<HarborType, HarborTypeTranslation>;
    ports: Record<WesterosPortId, WesterosPortTranslation>;
  };

  almanac: {
    title: string;
    subtitle: string;
    closeAria: string;
    buildingCostsHeading: string;
    diceProbabilityHeading: string;
    sevenNightKingTag: string;
    rules: {
      victoryTitle: string;
      victoryBody: string;
      nightKingTitle: string;
      nightKingBody: string;
      tradeTitle: string;
      tradeBody: string;
      roadAndDistanceTitle: string;
      roadAndDistanceBody: string;
      devAndBankTitle: string;
      devAndBankBody: string;
      specialBuildTitle: string;
      specialBuildBody: string;
    };
  };

  chronicle: {
    drawerTitle: string;
    ravenLogTab: string;
    councilChatTab: string;
    emptyLog: string;
    emptyChat: string;
    chatPlaceholder: string;
    sendChatBtn: string;
    categories: Record<GameLogCategory, string>;
  };

  victory: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    standingsTitle: string;
    breakdownTitle: string;
    settlementsVpLabel: string;
    citiesVpLabel: string;
    longestRoadVpLabel: string;
    largestArmyVpLabel: string;
    relicsVpLabel: string;
    totalVpLabel: string;
    revealedRelicsTitle: string;
    noRelicsHeld: string;
    rematchBtn: string;
    inspectRealmBtn: string;
    backToLobbyBtn: string;
  };

  logTemplates: LogTemplateDictionary;
}
