/**
 * Dynamic 5-Language Game Log, Resource Bundle, Error & Turn Prompt Formatters
 * Ensures historical game logs, AI Lord names, 37 GoT scenes, 8 Great Houses,
 * and live turn prompts re-translate instantaneously when switching languages.
 */

import {
  ALL_HOUSES,
  ALL_LOCALES,
  ALL_RESOURCES,
  ALL_SCENE_IDS,
  ClientGameView,
  GameLogEntry,
  GameLogParamValue,
  HouseId,
  Locale,
  ResourceCountMap,
  ResourceType,
  SceneId,
} from '../types';
import { en } from './en';
import { ja } from './ja';
import { ko } from './ko';
import type { LogTemplateDictionary, TranslationBundle } from './types';
import { zhCN } from './zhCN';
import { zhTW } from './zhTW';

const BUNDLES: Record<Locale, TranslationBundle> = {
  'zh-TW': zhTW,
  'zh-CN': zhCN,
  en,
  ja,
  ko,
};

function bundleFor(locale: Locale): TranslationBundle {
  return BUNDLES[locale] ?? zhTW;
}

const HOUSE_SET = new Set<string>(ALL_HOUSES);
const RESOURCE_SET = new Set<string>(ALL_RESOURCES);
const SCENE_SET = new Set<string>(ALL_SCENE_IDS);

/**
 * Reverse lookup mapping any canonical AI Lord name across all 5 languages -> HouseId,
 * so switching language mid-match localizes AI Lord names seamlessly while preserving
 * custom human names untouched.
 */
const AI_LORD_NAME_TO_HOUSE: Map<string, HouseId> = (() => {
  const map = new Map<string, HouseId>();
  for (const loc of ALL_LOCALES) {
    const b = BUNDLES[loc];
    for (const h of ALL_HOUSES) {
      map.set(b.houses[h].aiLordName.trim(), h);
    }
  }
  return map;
})();

const SNAKE_TO_LOG_TEMPLATE_KEY: Record<string, keyof LogTemplateDictionary> = {
  game_started: 'gameStarted',
  turn_started: 'turnStarted',
  turn_start: 'turnStarted',
  turn_ended: 'turnEnded',
  end_turn: 'turnEnded',
  setup_settlement: 'setupSettlement',
  setup_road: 'setupRoad',
  starting_resources: 'startingResources',
  roll_dice: 'diceRolled',
  dice_rolled: 'diceRolled',
  dice_rolled_seven: 'diceRolledSeven',
  rolled_seven: 'diceRolledSeven',
  resource_yield: 'resourceYield',
  no_resource_yield: 'noResourceYield',
  bank_shortage: 'bankShortage',
  discard_resources: 'discardedOnSeven',
  discarded_on_seven: 'discardedOnSeven',
  move_robber: 'movedNightKing',
  moved_night_king: 'movedNightKing',
  moved_night_king_scene: 'movedNightKingScene',
  steal_from_player: 'stoleResourcePublic',
  steal_resource: 'stoleResourcePublic',
  stole_resource_public: 'stoleResourcePublic',
  stole_resource_self: 'stoleResourceSelf',
  no_steal_target: 'noStealTarget',
  build_road: 'builtRoad',
  built_road: 'builtRoad',
  built_free_road: 'builtFreeRoad',
  build_settlement: 'builtSettlement',
  built_settlement: 'builtSettlement',
  build_city: 'upgradedCity',
  upgraded_city: 'upgradedCity',
  buy_dev_card: 'boughtDevCard',
  bought_dev_card: 'boughtDevCard',
  play_knight: 'playedKnight',
  played_knight: 'playedKnight',
  play_road_building: 'playedRoadBuilding',
  played_road_building: 'playedRoadBuilding',
  play_year_of_plenty: 'playedYearOfPlenty',
  played_year_of_plenty: 'playedYearOfPlenty',
  play_monopoly: 'playedMonopoly',
  played_monopoly: 'playedMonopoly',
  propose_trade: 'proposedTrade',
  proposed_trade: 'proposedTrade',
  accept_trade: 'acceptedTrade',
  accepted_trade: 'acceptedTrade',
  decline_trade: 'declinedTrade',
  declined_trade: 'declinedTrade',
  accept_trade_partner: 'completedTrade',
  trade_completed: 'completedTrade',
  completed_trade: 'completedTrade',
  cancel_trade: 'cancelledTrade',
  cancelled_trade: 'cancelledTrade',
  maritime_trade: 'maritimeTrade',
  longest_road: 'claimedLongestRoad',
  longest_road_claimed: 'claimedLongestRoad',
  claimed_longest_road: 'claimedLongestRoad',
  longest_road_lost: 'lostLongestRoad',
  lost_longest_road: 'lostLongestRoad',
  largest_army: 'claimedLargestArmy',
  largest_army_claimed: 'claimedLargestArmy',
  claimed_largest_army: 'claimedLargestArmy',
  special_build_started: 'specialBuildStarted',
  special_build_ended: 'specialBuildEnded',
  end_special_build: 'specialBuildEnded',
  victory: 'victoryClaimed',
  game_won: 'victoryClaimed',
  victory_claimed: 'victoryClaimed',
};

export function interpolate(
  template: string,
  params: Record<string, string | number | null | undefined>
): string {
  return template.replace(/\{(\w+)\}/g, (_match, token: string) => {
    const val = params[token];
    return val === undefined || val === null ? '' : String(val);
  });
}

export function isHouseId(val: unknown): val is HouseId {
  return typeof val === 'string' && HOUSE_SET.has(val);
}

export function isResourceType(val: unknown): val is ResourceType {
  return typeof val === 'string' && RESOURCE_SET.has(val);
}

export function isSceneId(val: unknown): val is SceneId {
  return typeof val === 'string' && SCENE_SET.has(val);
}

function isResourceMap(val: GameLogParamValue): val is Partial<ResourceCountMap> {
  if (!val || typeof val !== 'object') return false;
  return ALL_RESOURCES.some((r) => typeof (val as Record<string, unknown>)[r] === 'number');
}

export function localizePlayerName(
  rawName: string | null | undefined,
  house?: HouseId | null,
  locale: Locale = 'zh-TW',
  isAi?: boolean
): string {
  const b = bundleFor(locale);
  if (!rawName || !rawName.trim()) {
    if (house && isHouseId(house)) {
      return isAi ? b.houses[house].aiLordName : b.houses[house].name;
    }
    return b.common.unknownLord;
  }
  const trimmed = rawName.trim();
  const matchedAiHouse = AI_LORD_NAME_TO_HOUSE.get(trimmed);
  if (matchedAiHouse) {
    return b.houses[matchedAiHouse].aiLordName;
  }
  if (isAi && house && isHouseId(house)) {
    // Also localize names formatted like "艾德·史塔克 (AI)"
    for (const [knownName, hId] of AI_LORD_NAME_TO_HOUSE.entries()) {
      if (trimmed.includes(knownName)) {
        return b.houses[hId].aiLordName;
      }
    }
  }
  return trimmed;
}

export function formatResourceBundle(
  resources: Partial<ResourceCountMap> | null | undefined,
  locale: Locale
): string {
  const b = bundleFor(locale);
  if (!resources) return b.common.none;

  const parts: string[] = [];
  for (const r of ALL_RESOURCES) {
    const count = resources[r] ?? 0;
    if (count > 0) {
      const rName = b.resources[r].shortName;
      if (locale === 'ja') {
        parts.push(`${rName}×${count}`);
      } else {
        parts.push(`${rName} ×${count}`);
      }
    }
  }

  if (parts.length === 0) return b.common.none;
  if (locale === 'zh-TW' || locale === 'zh-CN') return parts.join('、');
  if (locale === 'ja') return parts.join('・');
  return parts.join(', ');
}

function formatParamValue(
  key: string,
  val: GameLogParamValue,
  locale: Locale,
  houseHint?: HouseId | null
): string | number {
  const b = bundleFor(locale);
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 'true' : 'false';

  if (isResourceMap(val)) {
    return formatResourceBundle(val, locale);
  }

  if (typeof val === 'string') {
    if ((key === 'house' || key === 'targetHouse') && isHouseId(val)) {
      return b.houses[val].name;
    }
    if (
      (key === 'resource' || key === 'give' || key === 'want') &&
      isResourceType(val)
    ) {
      return b.resources[val].shortName;
    }
    if ((key === 'sceneId' || key === 'scene') && isSceneId(val)) {
      return b.inspector.scenes[val].title;
    }
    if (key === 'player' || key === 'target' || key === 'partner') {
      return localizePlayerName(
        val,
        key === 'player' ? houseHint : undefined,
        locale
      );
    }
    return val;
  }

  return String(val);
}

function translateFallbackLogText(
  entry: GameLogEntry,
  locale: Locale
): string {
  const b = bundleFor(locale);
  if (locale === 'zh-TW') {
    return replaceKnownEntities(entry.message, locale);
  }
  if (locale === 'en' && entry.messageEn) {
    return replaceKnownEntities(entry.messageEn, locale);
  }

  const base =
    locale === 'en' ? entry.messageEn || entry.message : entry.message;

  // Pattern-match common server/system log sentences when `entry.key` wasn't supplied
  const srcZh = entry.message;
  const rollSevenMatch = srcZh.match(/^(.+?)\s*擲出了\s*(\d+)\s*\+\s*(\d+)\s*=\s*7/);
  if (rollSevenMatch) {
    return interpolate(b.logTemplates.diceRolledSeven, {
      player: localizePlayerName(rollSevenMatch[1], entry.house, locale),
      die1: rollSevenMatch[2],
      die2: rollSevenMatch[3],
      total: 7,
    });
  }

  const rollMatch = srcZh.match(/^(.+?)\s*擲出了\s*(\d+)\s*\+\s*(\d+)\s*=\s*(\d+)/);
  if (rollMatch) {
    return interpolate(b.logTemplates.diceRolled, {
      player: localizePlayerName(rollMatch[1], entry.house, locale),
      die1: rollMatch[2],
      die2: rollMatch[3],
      total: rollMatch[4],
    });
  }

  return replaceKnownEntities(base, locale);
}

function replaceKnownEntities(text: string, locale: Locale): string {
  const b = bundleFor(locale);
  let out = text;

  // Replace AI Lord names
  for (const [knownAiName, houseId] of AI_LORD_NAME_TO_HOUSE.entries()) {
    if (out.includes(knownAiName)) {
      out = out.split(knownAiName).join(b.houses[houseId].aiLordName);
    }
  }

  // Replace zh-TW & EN House names into target locale
  for (const h of ALL_HOUSES) {
    const zhName = zhTW.houses[h].name;
    const enName = en.houses[h].name;
    if (out.includes(zhName)) {
      out = out.split(zhName).join(b.houses[h].name);
    }
    if (locale !== 'en' && out.includes(enName)) {
      out = out.split(enName).join(b.houses[h].name);
    }
  }

  // Replace zh-TW 37 scene titles into target locale
  if (locale !== 'zh-TW') {
    for (const s of ALL_SCENE_IDS) {
      const zhTitle = zhTW.inspector.scenes[s].title;
      if (out.includes(zhTitle)) {
        out = out.split(zhTitle).join(b.inspector.scenes[s].title);
      }
    }
  }

  return out;
}

/**
 * Dynamically formats any `GameLogEntry` into the requested `locale` ('zh-TW' | 'zh-CN' | 'en' | 'ja' | 'ko').
 * Supports both structured `{ key, params }` entries emitted by `gameEngine.ts` and legacy/fallback message strings.
 */
export function formatGameLog(
  entry: GameLogEntry,
  locale: Locale,
  players?: ReadonlyArray<{
    id: string;
    name: string;
    house: HouseId;
    isAi?: boolean;
  }>
): string {
  if (entry.category === 'chat') {
    return entry.message;
  }

  const b = bundleFor(locale);
  const rawKey = entry.key;
  const resolvedTemplateKey: keyof LogTemplateDictionary | undefined =
    rawKey && rawKey in b.logTemplates
      ? (rawKey as keyof LogTemplateDictionary)
      : rawKey
      ? SNAKE_TO_LOG_TEMPLATE_KEY[rawKey]
      : undefined;

  if (resolvedTemplateKey) {
    const rawParams = entry.params ?? {};
    const formattedParams: Record<string, string | number> = {
      turn: entry.turnNumber,
      wantCount: 1,
    };

    // Pre-populate player & house from entry metadata if available
    const matchedActor =
      entry.playerId && players
        ? players.find((p) => p.id === entry.playerId)
        : undefined;
    const actorHouse = matchedActor?.house ?? entry.house ?? null;

    if (matchedActor) {
      formattedParams.player = localizePlayerName(
        matchedActor.name,
        matchedActor.house,
        locale,
        matchedActor.isAi
      );
      formattedParams.house = b.houses[matchedActor.house].name;
    } else {
      if (entry.playerName) {
        formattedParams.player = localizePlayerName(
          entry.playerName,
          actorHouse,
          locale
        );
      }
      if (actorHouse && isHouseId(actorHouse)) {
        formattedParams.house = b.houses[actorHouse].name;
      }
    }

    for (const [k, v] of Object.entries(rawParams)) {
      formattedParams[k] = formatParamValue(k, v, locale, actorHouse);
    }

    // Prioritize structured `sceneId` over pre-rendered `scene` string so all 37 scenes translate cleanly!
    if (typeof rawParams.sceneId === 'string' && isSceneId(rawParams.sceneId)) {
      formattedParams.scene = b.inspector.scenes[rawParams.sceneId].title;
    } else if (!formattedParams.scene && resolvedTemplateKey === 'movedNightKingScene') {
      return interpolate(b.logTemplates.movedNightKing, formattedParams);
    }

    // Resolve targetId / partnerId against live player roster when provided
    if (typeof rawParams.targetId === 'string' && players) {
      const victim = players.find((p) => p.id === rawParams.targetId);
      if (victim) {
        formattedParams.target = localizePlayerName(
          victim.name,
          victim.house,
          locale,
          victim.isAi
        );
      }
    }

    return interpolate(b.logTemplates[resolvedTemplateKey], formattedParams);
  }

  return translateFallbackLogText(entry, locale);
}

/**
 * Translates engine / server error codes (or fallback error text) into idiomatic localized guidance.
 */
export function formatErrorMessage(
  codeOrMessage: string | null | undefined,
  locale: Locale
): string {
  const b = bundleFor(locale);
  if (!codeOrMessage) return '';

  const normalized = codeOrMessage.trim();
  const codeMap: Record<string, keyof TranslationBundle['errors']> = {
    roomNotFound: 'roomNotFound',
    ROOM_NOT_FOUND: 'roomNotFound',
    room_not_found: 'roomNotFound',
    roomFull: 'roomFull',
    ROOM_FULL: 'roomFull',
    room_full: 'roomFull',
    gameAlreadyStarted: 'gameAlreadyStarted',
    GAME_ALREADY_STARTED: 'gameAlreadyStarted',
    notYourTurn: 'notYourTurn',
    NOT_YOUR_TURN: 'notYourTurn',
    not_your_turn: 'notYourTurn',
    invalidPlacement: 'invalidPlacement',
    INVALID_PLACEMENT: 'invalidPlacement',
    insufficientResources: 'insufficientResources',
    INSUFFICIENT_RESOURCES: 'insufficientResources',
    bankShortage: 'bankShortage',
    BANK_SHORTAGE: 'bankShortage',
    devDeckEmpty: 'devDeckEmpty',
    DEV_DECK_EMPTY: 'devDeckEmpty',
    alreadyPlayedDevCard: 'alreadyPlayedDevCard',
    ALREADY_PLAYED_DEV_CARD: 'alreadyPlayedDevCard',
    cannotPlayBoughtSameTurn: 'cannotPlayBoughtSameTurn',
    CANNOT_PLAY_BOUGHT_SAME_TURN: 'cannotPlayBoughtSameTurn',
    invalidTradeGift: 'invalidTradeGift',
    INVALID_TRADE_GIFT: 'invalidTradeGift',
    invalidTradeSameResource: 'invalidTradeSameResource',
    INVALID_TRADE_SAME_RESOURCE: 'invalidTradeSameResource',
    connectionLost: 'connectionLost',
    CONNECTION_LOST: 'connectionLost',
    genericError: 'genericError',
  };

  const mapped = codeMap[normalized];
  if (mapped) {
    return b.errors[mapped];
  }
  return normalized;
}

export interface FormattedTurnPrompt {
  badge: string;
  actorName: string;
  actorHouseName: string;
  prompt: string;
  isSelfActing: boolean;
}

/**
 * Generates localized slim-HUD turn & sub-phase prompts covering Setup Rounds 1 & 2,
 * Pre-Roll, 7-Roll Discard, Night King Move & Steal, Road Building, 5-8p Special Build, and Victory.
 */
export function formatTurnPrompt(
  game: ClientGameView,
  locale: Locale,
  hoveredBuildMode: 'road' | 'settlement' | 'city' | null = null
): FormattedTurnPrompt {
  const b = bundleFor(locale);

  const actingPlayerId =
    game.subPhase === 'special_build' && game.specialBuildPlayerId
      ? game.specialBuildPlayerId
      : game.activePlayerId;

  const actingPlayer =
    game.players.find((p) => p.id === actingPlayerId) ?? game.players[0];

  const actorHouseName = actingPlayer
    ? b.houses[actingPlayer.house].name
    : b.common.unknownLord;
  const actorName = actingPlayer
    ? localizePlayerName(
        actingPlayer.name,
        actingPlayer.house,
        locale,
        actingPlayer.isAi
      )
    : b.common.unknownLord;

  if (game.phase === 'finished' && game.winnerId) {
    const winner = game.players.find((p) => p.id === game.winnerId) ?? actingPlayer;
    const winnerName = winner
      ? localizePlayerName(winner.name, winner.house, locale, winner.isAi)
      : actorName;
    const winnerHouse = winner ? b.houses[winner.house].name : actorHouseName;
    const vp = winner?.totalVP ?? winner?.publicVP ?? 10;
    return {
      badge: b.hud.phaseLabels.finished,
      actorName: winnerName,
      actorHouseName: winnerHouse,
      prompt: interpolate(b.prompts.matchFinished, {
        player: winnerName,
        house: winnerHouse,
        vp,
      }),
      isSelfActing: false,
    };
  }

  const selfId = game.selfPlayerId;
  const selfMustDiscard =
    selfId && game.subPhase === 'discard_on_seven'
      ? (game.pendingDiscardByPlayerId[selfId] ?? 0)
      : 0;

  const isSelfActing =
    game.subPhase === 'discard_on_seven'
      ? selfMustDiscard > 0
      : Boolean(selfId && actingPlayerId === selfId);

  const badge = isSelfActing ? b.prompts.yourTurnBadge : b.prompts.waitingBadge;

  if (isSelfActing && hoveredBuildMode) {
    const modePrompt =
      hoveredBuildMode === 'road'
        ? b.prompts.placingRoadHint
        : hoveredBuildMode === 'settlement'
        ? b.prompts.placingSettlementHint
        : b.prompts.placingCityHint;
    return {
      badge,
      actorName,
      actorHouseName,
      prompt: modePrompt,
      isSelfActing: true,
    };
  }

  if (game.phase === 'setup_round_1' || game.phase === 'setup_round_2') {
    const round = game.phase === 'setup_round_1' ? 1 : 2;
    const isRoad = game.setupStep === 'road';
    if (isSelfActing) {
      const prompt =
        round === 1
          ? isRoad
            ? b.prompts.setupRound1RoadSelf
            : b.prompts.setupRound1SettlementSelf
          : isRoad
          ? b.prompts.setupRound2RoadSelf
          : b.prompts.setupRound2SettlementSelf;
      return { badge, actorName, actorHouseName, prompt, isSelfActing: true };
    }
    return {
      badge,
      actorName,
      actorHouseName,
      prompt: interpolate(
        isRoad ? b.prompts.setupOtherRoad : b.prompts.setupOtherSettlement,
        { player: actorName, round }
      ),
      isSelfActing: false,
    };
  }

  switch (game.subPhase) {
    case 'pre_roll':
      return {
        badge,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? b.prompts.preRollSelf
          : interpolate(b.prompts.preRollOther, { player: actorName }),
        isSelfActing,
      };

    case 'discard_on_seven':
      return {
        badge,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? interpolate(b.prompts.discardSelf, { count: selfMustDiscard })
          : b.prompts.discardOther,
        isSelfActing,
      };

    case 'move_robber':
      return {
        badge,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? b.prompts.moveRobberSelf
          : interpolate(b.prompts.moveRobberOther, { player: actorName }),
        isSelfActing,
      };

    case 'steal_resource':
      return {
        badge,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? b.prompts.stealSelf
          : interpolate(b.prompts.stealOther, { player: actorName }),
        isSelfActing,
      };

    case 'road_building_1':
    case 'road_building_2':
      return {
        badge,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? interpolate(b.prompts.roadBuildingSelf, {
              count:
                game.freeRoadsRemaining ||
                (game.subPhase === 'road_building_1' ? 2 : 1),
            })
          : interpolate(b.prompts.roadBuildingOther, { player: actorName }),
        isSelfActing,
      };

    case 'special_build':
      return {
        badge: b.hud.subPhaseLabels.special_build,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? b.prompts.specialBuildSelf
          : interpolate(b.prompts.specialBuildOther, { player: actorName }),
        isSelfActing,
      };

    case 'main_actions':
    default:
      return {
        badge,
        actorName,
        actorHouseName,
        prompt: isSelfActing
          ? b.prompts.mainActionsSelf
          : interpolate(b.prompts.mainActionsOther, { player: actorName }),
        isSelfActing,
      };
  }
}
