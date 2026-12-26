import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Dices,
  Hammer,
  ScrollText,
  Shield,
  X,
} from 'lucide-react';
import { BUILDING_COSTS, createEmptyResourceMap } from '../../shared/types';
import type {
  BuildableType,
  ClientAction,
  ClientGameView,
  HoveredBuildMode,
  PublicPlayerView,
  ResourceCountMap,
  ResourceType,
} from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import {
  getLocalizedCardShortTitle,
  getLocalizedCardTitle,
  RESOURCE_CARD_VARIANTS,
} from './cardArtwork';
import {
  PieceSilhouetteIcon,
  RESOURCE_ORDER,
  ResourceIcon,
} from './ResourceIcon';
import { getExpansionStrings } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface ActionDockProps {
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  activeBuildMode: HoveredBuildMode;
  t: TranslationBundle;
  onSetBuildMode: (mode: HoveredBuildMode) => void;
  onOpenTrade: () => void;
  onOpenDevCards: () => void;
  onAction: (action: ClientAction) => void;
}

const PIP_COORDS: Record<number, Array<[number, number]>> = {
  1: [[16, 16]],
  2: [
    [9.5, 9.5],
    [22.5, 22.5],
  ],
  3: [
    [9.5, 9.5],
    [16, 16],
    [22.5, 22.5],
  ],
  4: [
    [9.5, 9.5],
    [22.5, 9.5],
    [9.5, 22.5],
    [22.5, 22.5],
  ],
  5: [
    [9.5, 9.5],
    [22.5, 9.5],
    [16, 16],
    [9.5, 22.5],
    [22.5, 22.5],
  ],
  6: [
    [9.5, 8.5],
    [22.5, 8.5],
    [9.5, 16],
    [22.5, 16],
    [9.5, 23.5],
    [22.5, 23.5],
  ],
};

const HAND_FAN_ANGLES = [-7.5, -3.6, 0, 3.6, 7.5];
const HAND_FAN_LIFTS = [8, 2, 0, 2, 8];

/** Sculpted Bone-Ivory Die seated inside the Plate 2 Ceramic Dice Dish */
const IvoryDishDie: React.FC<{
  value: number;
  rolling: boolean;
  tiltDeg: number;
}> = ({ value, rolling, tiltDeg }) => {
  const safeVal = value >= 1 && value <= 6 ? value : 6;
  const pips = PIP_COORDS[safeVal];
  const isGarnet = safeVal === 1 || safeVal === 4;

  return (
    <div
      className={`wc-dish-die ${rolling ? 'is-rolling' : ''}`}
      style={{ transform: `rotate(${tiltDeg}deg)` }}
    >
      <svg width={24} height={24} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={safeVal === 1 ? 3.8 : 2.8}
            fill={isGarnet ? 'var(--wc-die-pip-garnet)' : 'var(--wc-die-pip)'}
          />
        ))}
      </svg>
    </div>
  );
};

function hasResources(hand: ResourceCountMap, cost: ResourceCountMap): boolean {
  return RESOURCE_ORDER.every((r) => (hand[r] ?? 0) >= (cost[r] ?? 0));
}

/**
 * Plate 2 — Three-Zone Spatial Bottom HUD Composition:
 * - COMPLETELY HIDDEN during Setup Round 1 & 2 and Finished (>92% unobstructed 3D board!)
 * - Bottom-Left: Sculpted Ivory-Ceramic Dice Dish (clickable to roll / toggle histogram) + Antique-Bronze Sum Coin
 * - Bottom-Center: Graceful Overlapping Fanned Hand of 5 Hand-Painted Watercolor Resource Cards
 * - Bottom-Right: Frosted Alabaster-Vellum Action Capsule (Build | Trade | Dev Card | Burnished-Gold End Turn)
 *   with the Plate 3 Frosted-Vellum Build Popover opening cleanly above it!
 */
export const ActionDock: React.FC<ActionDockProps> = ({
  game,
  selfPlayer,
  activeBuildMode,
  t,
  onSetBuildMode,
  onOpenTrade,
  onOpenDevCards,
  onAction,
}) => {
  const [rollingAnim, setRollingAnim] = useState(false);
  const [shockwaveKind, setShockwaveKind] = useState<'normal' | 'seven' | null>(
    null
  );
  const [openPopover, setOpenPopover] = useState<'build' | 'histogram' | null>(
    null
  );
  const [deltas, setDeltas] = useState<
    Partial<Record<ResourceType, { amount: number; seq: number }>>
  >({});
  const prevHandRef = useRef<ResourceCountMap | null>(null);
  const deltaSeqRef = useRef(0);
  const footerRef = useRef<HTMLElement | null>(null);
  const exp = getExpansionStrings(t.locale);

  // Floating +N / -N Resource Delta Chips whenever player hand changes
  useEffect(() => {
    const curHand = selfPlayer?.hand ?? null;
    if (!curHand || game.phase !== 'playing') {
      prevHandRef.current = curHand ? { ...curHand } : null;
      return;
    }
    const prev = prevHandRef.current;
    if (prev) {
      const nextDeltas: Partial<
        Record<ResourceType, { amount: number; seq: number }>
      > = {};
      let changed = false;
      for (const r of RESOURCE_ORDER) {
        const diff = (curHand[r] ?? 0) - (prev[r] ?? 0);
        if (diff !== 0) {
          deltaSeqRef.current += 1;
          nextDeltas[r] = { amount: diff, seq: deltaSeqRef.current };
          changed = true;
        }
      }
      if (changed) {
        setDeltas((existing) => ({ ...existing, ...nextDeltas }));
        const capturedSeqs = new Set(
          Object.values(nextDeltas).map((d) => d?.seq)
        );
        window.setTimeout(() => {
          setDeltas((cur) => {
            const cleaned: typeof cur = {};
            for (const r of RESOURCE_ORDER) {
              if (cur[r] && !capturedSeqs.has(cur[r]!.seq)) {
                cleaned[r] = cur[r];
              }
            }
            return cleaned;
          });
        }, 1250);
      }
    }
    prevHandRef.current = { ...curHand };
  }, [
    selfPlayer?.id,
    selfPlayer?.hand?.lumber,
    selfPlayer?.hand?.brick,
    selfPlayer?.hand?.wool,
    selfPlayer?.hand?.grain,
    selfPlayer?.hand?.ore,
    game.phase,
  ]);

  useEffect(() => {
    if (!game.lastDiceRoll) return;
    setRollingAnim(true);
    setShockwaveKind(game.lastDiceRoll.total === 7 ? 'seven' : 'normal');
    const timer = window.setTimeout(() => {
      setRollingAnim(false);
      setShockwaveKind(null);
    }, 640);
    return () => window.clearTimeout(timer);
  }, [game.lastDiceRoll?.seq]);

  useEffect(() => {
    setOpenPopover(null);
  }, [game.turnNumber, game.subPhase, activeBuildMode]);

  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [openPopover]);

  // COMPLETELY HIDE during Setup Round 1 & 2 and Finished
  if (game.phase !== 'playing') {
    return null;
  }

  const hand = selfPlayer?.hand ?? createEmptyResourceMap();
  const unplayedDevs = (selfPlayer?.devCards ?? []).filter((c) => !c.played);
  const hasPlayableDev = game.validMoves.playableDevCards.length > 0;
  const canPlayPreRollKnight =
    game.subPhase === 'pre_roll' &&
    Boolean(selfPlayer && game.activePlayerId === selfPlayer.id) &&
    game.validMoves.playableDevCards.includes('knight');

  const isSpecialBuildTurn =
    game.subPhase === 'special_build' &&
    Boolean(selfPlayer && game.specialBuildPlayerId === selfPlayer.id);
  const isMyMainTurn = Boolean(
    selfPlayer && game.activePlayerId === selfPlayer.id
  );

  const getBuildStatus = (
    type: BuildableType
  ): { enabled: boolean; reason: string } => {
    if (!selfPlayer || (!isMyMainTurn && !isSpecialBuildTurn)) {
      return { enabled: false, reason: t.actionDock.disabledReasons.notYourTurn };
    }
    if (!isSpecialBuildTurn && game.subPhase !== 'main_actions') {
      return { enabled: false, reason: t.actionDock.disabledReasons.mustRollFirst };
    }
    if (!hasResources(hand, BUILDING_COSTS[type])) {
      return {
        enabled: false,
        reason: t.actionDock.disabledReasons.insufficientResources,
      };
    }
    if (type === 'road') {
      if (selfPlayer.remainingPieces.roads <= 0) {
        return { enabled: false, reason: t.actionDock.disabledReasons.outOfPieces };
      }
      if (game.validMoves.roadEdgeIds.length === 0) {
        return { enabled: false, reason: t.actionDock.disabledReasons.noValidSpots };
      }
      return { enabled: true, reason: '' };
    }
    if (type === 'settlement') {
      if (selfPlayer.remainingPieces.settlements <= 0) {
        return { enabled: false, reason: t.actionDock.disabledReasons.outOfPieces };
      }
      if (game.validMoves.settlementVertexIds.length === 0) {
        return { enabled: false, reason: t.actionDock.disabledReasons.noValidSpots };
      }
      return { enabled: true, reason: '' };
    }
    if (type === 'city') {
      if (selfPlayer.remainingPieces.cities <= 0) {
        return { enabled: false, reason: t.actionDock.disabledReasons.outOfPieces };
      }
      if (game.validMoves.cityVertexIds.length === 0) {
        return { enabled: false, reason: t.actionDock.disabledReasons.noValidSpots };
      }
      return { enabled: true, reason: '' };
    }
    if (game.devDeckCount <= 0) {
      return { enabled: false, reason: t.actionDock.disabledReasons.devDeckEmpty };
    }
    if (!game.validMoves.canBuyDevCard) {
      return {
        enabled: false,
        reason: t.actionDock.disabledReasons.insufficientResources,
      };
    }
    return { enabled: true, reason: '' };
  };

  const buildEntries: Array<{
    type: BuildableType;
    piece: 'road' | 'settlement' | 'city' | 'dev';
    status: { enabled: boolean; reason: string };
    onSelect: () => void;
  }> = [
    {
      type: 'road',
      piece: 'road',
      status: getBuildStatus('road'),
      onSelect: () => {
        soundEngine.playUiTap();
        onSetBuildMode('road');
        setOpenPopover(null);
      },
    },
    {
      type: 'settlement',
      piece: 'settlement',
      status: getBuildStatus('settlement'),
      onSelect: () => {
        soundEngine.playUiTap();
        onSetBuildMode('settlement');
        setOpenPopover(null);
      },
    },
    {
      type: 'city',
      piece: 'city',
      status: getBuildStatus('city'),
      onSelect: () => {
        soundEngine.playUiTap();
        onSetBuildMode('city');
        setOpenPopover(null);
      },
    },
    {
      type: 'dev_card',
      piece: 'dev',
      status: getBuildStatus('dev_card'),
      onSelect: () => {
        soundEngine.playCardDraw();
        onSetBuildMode(null);
        setOpenPopover(null);
        onAction({ type: 'buy_dev_card' });
      },
    },
  ];

  const anyAffordableBuild = buildEntries.some((b) => b.status.enabled);

  // Histogram data for Last Roll popover
  const rollCounts: Record<number, number> = {};
  let maxRollFreq = 1;
  for (let n = 2; n <= 12; n++) rollCounts[n] = 0;
  (game.rollHistory ?? []).forEach((tot) => {
    rollCounts[tot] = (rollCounts[tot] ?? 0) + 1;
    if (rollCounts[tot] > maxRollFreq) maxRollFreq = rollCounts[tot];
  });

  const die1 = game.lastDiceRoll?.die1 ?? 3;
  const die2 = game.lastDiceRoll?.die2 ?? 4;
  const diceTotal = game.lastDiceRoll?.total ?? null;

  const handleDishClick = () => {
    if (game.validMoves.canRollDice) {
      soundEngine.playDiceRoll();
      onAction({ type: 'roll_dice' });
      return;
    }
    soundEngine.playUiTap();
    setOpenPopover((p) => (p === 'histogram' ? null : 'histogram'));
  };

  return (
    <footer ref={footerRef} className="wc-bottom-hud-grid">
      {/* ====================================================================
          ZONE 1 (Bottom-Left): Sculpted Ivory-Ceramic Dice Dish + Bronze Coin
         ==================================================================== */}
      <div className="wc-dice-dish-zone wc-hud-interactive">
        {/* Roll History Histogram Popover above Dice Dish */}
        {openPopover === 'histogram' && (
          <div className="wc-dish-popover">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span className="wc-serif" style={{ fontSize: 11.5, fontWeight: 700 }}>
                {t.actionDock.rollHistoryTitle} ({game.rollHistory.length})
              </span>
              <button
                type="button"
                className="wc-pill-btn"
                style={{ width: 22, height: 22, padding: 0 }}
                onClick={() => setOpenPopover(null)}
              >
                <X size={11} />
              </button>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(11, minmax(0, 1fr))',
                gap: 4,
                alignItems: 'end',
                height: 54,
              }}
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => {
                const c = rollCounts[n] ?? 0;
                const hPx = c === 0 ? 6 : Math.round((c / maxRollFreq) * 36) + 6;
                return (
                  <div
                    key={n}
                    className="wc-tabular"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                    }}
                  >
                    <span
                      style={{ fontSize: 8.5, color: 'var(--wc-text-secondary)' }}
                    >
                      {c > 0 ? c : ''}
                    </span>
                    <div
                      style={{
                        width: 11,
                        height: hPx,
                        borderRadius: 3,
                        background:
                          n === 7
                            ? 'var(--wc-ice)'
                            : n === 6 || n === 8
                            ? 'var(--wc-danger)'
                            : 'var(--wc-gold)',
                        opacity: c === 0 ? 0.22 : 0.88,
                      }}
                    />
                    <span style={{ fontSize: 9, fontWeight: 640 }}>{n}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          className={`wc-ceramic-dice-dish ${
            game.validMoves.canRollDice ? 'is-roll-ready' : ''
          }`}
          title={
            game.validMoves.canRollDice
              ? t.actionDock.rollDiceBtn
              : t.actionDock.rollHistoryTitle
          }
          aria-label={
            game.validMoves.canRollDice
              ? t.actionDock.rollDiceBtn
              : t.actionDock.rollHistoryTitle
          }
          onClick={handleDishClick}
        >
          {shockwaveKind && (
            <span
              key={game.lastDiceRoll?.seq ?? 'roll'}
              className={`wc-dice-shockwave ${
                shockwaveKind === 'seven' ? 'is-seven' : ''
              }`}
              aria-hidden="true"
            />
          )}
          <div className="wc-dish-inner-well">
            <IvoryDishDie value={die1} rolling={rollingAnim} tiltDeg={-10} />
            <IvoryDishDie value={die2} rolling={rollingAnim} tiltDeg={11} />
          </div>
        </button>

        {/* Sculpted Antique-Bronze Sum Medallion (or Roll Prompt Pill when awaiting roll) */}
        {game.validMoves.canRollDice ? (
          <button
            type="button"
            className="wc-bronze-sum-coin is-roll-cta"
            title={t.actionDock.rollDiceBtn}
            aria-label={t.actionDock.rollDiceBtn}
            onClick={handleDishClick}
          >
            <Dices size={14} />
            <span>{exp.rollDiceShort}</span>
          </button>
        ) : diceTotal !== null ? (
          <button
            type="button"
            className={`wc-bronze-sum-coin wc-tabular ${
              diceTotal === 7
                ? 'is-seven'
                : diceTotal === 6 || diceTotal === 8
                ? 'is-hot'
                : ''
            }`}
            title={t.actionDock.rollHistoryTitle}
            onClick={() => {
              soundEngine.playUiTap();
              setOpenPopover((p) => (p === 'histogram' ? null : 'histogram'));
            }}
          >
            {diceTotal}
          </button>
        ) : null}
      </div>

      {/* ====================================================================
          ZONE 2 (Bottom-Center): 15 Non-Repeating Layered Watercolor Resource Stacks
          - count === 1 -> Variant #1 cleanly
          - count === 2 -> Staggered 2-card peek (Variants #2 + #1), fans wider on hover
          - count >= 3  -> Staggered 3-card peek (Variants #3 + #2 + #1), fans wider on hover!
         ==================================================================== */}
      <div
        className="wc-resource-fan wc-hud-interactive"
        aria-label={t.actionDock.handTitle}
      >
        {RESOURCE_ORDER.map((res, idx) => {
          const count = hand[res] ?? 0;
          const delta = deltas[res];
          const angle = HAND_FAN_ANGLES[idx] ?? 0;
          const lift = HAND_FAN_LIFTS[idx] ?? 0;
          const variants = RESOURCE_CARD_VARIANTS[res];
          const visibleLayers = count <= 1 ? 1 : Math.min(count, 3);
          const frontVariant = variants[0];
          const frontRegionalTitle = getLocalizedCardTitle(
            frontVariant,
            t.locale
          );
          const frontShortRegion = getLocalizedCardShortTitle(
            frontVariant,
            t.locale
          );
          const stackTooltip =
            visibleLayers > 1
              ? `${t.resources[res].name} (${count}) — ${variants
                  .slice(0, visibleLayers)
                  .map((v) => getLocalizedCardTitle(v, t.locale))
                  .join(' · ')}`
              : `${t.resources[res].name} (${count}) — ${frontRegionalTitle}`;

          return (
            <div
              key={res}
              className={`wc-hand-stack ${count === 0 ? 'is-empty' : ''} ${
                visibleLayers === 2
                  ? 'has-stack-2'
                  : visibleLayers >= 3
                  ? 'has-stack-3'
                  : ''
              }`}
              style={
                {
                  '--fan-rot': `${angle}deg`,
                  '--fan-y': `${lift}px`,
                  zIndex: idx + 1,
                } as React.CSSProperties
              }
              title={stackTooltip}
            >
              {/* Layered Back-Left Card (Variant #3 when count >= 3) */}
              {visibleLayers >= 3 && (
                <div className="wc-hand-card wc-hand-card-back-left" aria-hidden="true">
                  <div className="wc-hand-card-inner">
                    <div className="wc-hand-card-label">
                      {t.resources[res].shortName}
                    </div>
                    <div className="wc-hand-card-art">
                      <img
                        src={variants[2].src}
                        alt=""
                        draggable={false}
                      />
                    </div>
                    <div className="wc-hand-card-region">
                      {getLocalizedCardShortTitle(variants[2], t.locale)}
                    </div>
                  </div>
                </div>
              )}

              {/* Layered Back-Right Card (Variant #2 when count >= 2) */}
              {visibleLayers >= 2 && (
                <div className="wc-hand-card wc-hand-card-back-right" aria-hidden="true">
                  <div className="wc-hand-card-inner">
                    <div className="wc-hand-card-label">
                      {t.resources[res].shortName}
                    </div>
                    <div className="wc-hand-card-art">
                      <img
                        src={variants[1].src}
                        alt=""
                        draggable={false}
                      />
                    </div>
                    <div className="wc-hand-card-region">
                      {getLocalizedCardShortTitle(variants[1], t.locale)}
                    </div>
                  </div>
                </div>
              )}

              {/* Front Primary Resource Card (Variant #1 + Count Badge + Delta Pill) */}
              <div className="wc-hand-card wc-hand-card-front">
                <span
                  className={`wc-hand-card-count wc-tabular ${
                    count === 0 ? 'is-zero' : ''
                  }`}
                >
                  {count}
                </span>

                {delta && (
                  <span
                    key={delta.seq}
                    className={`wc-res-delta ${
                      delta.amount > 0 ? 'is-gain' : 'is-loss'
                    }`}
                  >
                    {delta.amount > 0 ? `+${delta.amount}` : delta.amount}
                  </span>
                )}

                <div className="wc-hand-card-inner">
                  <div className="wc-hand-card-label">
                    {t.resources[res].shortName}
                  </div>
                  <div className="wc-hand-card-art">
                    <img
                      src={frontVariant.src}
                      alt={`${t.resources[res].name} — ${frontRegionalTitle}`}
                      draggable={false}
                    />
                  </div>
                  <div className="wc-hand-card-region">
                    {frontShortRegion}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ====================================================================
          ZONE 3 (Bottom-Right): Frosted-Vellum Action Capsule + Build Popover
         ==================================================================== */}
      <div className="wc-action-capsule-zone wc-hud-interactive">
        {/* Plate 3 Frosted-Vellum Build Popover Directly Above Action Capsule */}
        {openPopover === 'build' && (
          <div className="wc-build-popover">
            <div className="wc-build-popover-head">
              <span className="wc-serif">{t.actionDock.buildTitle}</span>
            </div>
            <div className="wc-build-palette-grid">
              {buildEntries.map((item) => {
                const info = t.buildables[item.type];
                const cost = BUILDING_COSTS[item.type];
                const costList = RESOURCE_ORDER.filter((r) => cost[r] > 0);
                const isSelected = activeBuildMode === item.type;

                return (
                  <button
                    key={item.type}
                    type="button"
                    disabled={!item.status.enabled}
                    title={
                      item.status.enabled ? info.description : item.status.reason
                    }
                    className={`wc-palette-item ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={item.onSelect}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 9,
                        minWidth: 0,
                      }}
                    >
                      <PieceSilhouetteIcon piece={item.piece} size={20} />
                      <div style={{ minWidth: 0, textAlign: 'left' }}>
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 660,
                            lineHeight: 1.2,
                          }}
                        >
                          {info.shortName}
                        </div>
                        <div className="wc-palette-cost-row">
                          {costList.map((r: ResourceType) => (
                            <span
                              key={r}
                              className="wc-palette-cost-chip wc-tabular"
                            >
                              <ResourceIcon resource={r} size={16} />
                              <span className="wc-palette-cost-qty">
                                {cost[r]}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`wc-palette-radio ${
                        isSelected ? 'is-on' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Frosted-Vellum Floating Action Capsule (Plate 2) */}
        <div className="wc-action-capsule">
          {game.validMoves.canRollDice ? (
            <>
              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 34, padding: '0 16px', fontSize: 12.5 }}
                onClick={() => {
                  soundEngine.playDiceRoll();
                  onAction({ type: 'roll_dice' });
                }}
              >
                <Dices size={14} />
                {t.actionDock.rollDiceBtn}
              </button>

              {canPlayPreRollKnight && (
                <button
                  type="button"
                  className="wc-capsule-btn"
                  title={t.devCards.knightActionHint}
                  onClick={() => {
                    soundEngine.playNightKingHorn();
                    onAction({ type: 'play_knight' });
                  }}
                >
                  <Shield size={13} color="var(--wc-gold)" />
                  <span>{t.devCards.cards.knight.catanName}</span>
                </button>
              )}

              <button
                type="button"
                className="wc-capsule-btn"
                title={t.devCards.drawerTitle}
                onClick={() => {
                  soundEngine.playUiTap();
                  onOpenDevCards();
                }}
              >
                <ScrollText size={13} />
                <span className="wc-tabular">{unplayedDevs.length}</span>
              </button>
            </>
          ) : isMyMainTurn && game.subPhase === 'main_actions' ? (
            <>
              {activeBuildMode ? (
                <button
                  type="button"
                  className="wc-capsule-btn is-active"
                  onClick={() => {
                    soundEngine.playUiTap();
                    onSetBuildMode(null);
                  }}
                >
                  <X size={13} />
                  <span>
                    {t.buildables[activeBuildMode].shortName} ·{' '}
                    {t.actionDock.cancelBuildBtn}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className={`wc-capsule-btn ${
                      openPopover === 'build' ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setOpenPopover((p) => (p === 'build' ? null : 'build'));
                    }}
                  >
                    <Hammer size={13} />
                    <span>{t.actionDock.buildTitle}</span>
                    {anyAffordableBuild && (
                      <span className="wc-dot-indicator" aria-hidden="true" />
                    )}
                  </button>

                  {game.validMoves.canTrade && (
                    <button
                      type="button"
                      className="wc-capsule-btn"
                      onClick={() => {
                        soundEngine.playUiTap();
                        setOpenPopover(null);
                        onOpenTrade();
                      }}
                    >
                      <ArrowLeftRight size={13} />
                      <span>{t.actionDock.tradeBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="wc-capsule-btn"
                    title={t.devCards.drawerTitle}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setOpenPopover(null);
                      onOpenDevCards();
                    }}
                  >
                    <ScrollText size={13} />
                    <span>{t.buildables.dev_card.shortName}</span>
                    {unplayedDevs.length > 0 && (
                      <span className="wc-capsule-badge wc-tabular">
                        {unplayedDevs.length}
                      </span>
                    )}
                    {hasPlayableDev && (
                      <span
                        className="wc-dot-indicator"
                        style={{ background: 'var(--wc-success)' }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 34, padding: '0 15px', fontSize: 12.5 }}
                disabled={!game.validMoves.canEndTurn}
                onClick={() => {
                  soundEngine.playUiTap();
                  onSetBuildMode(null);
                  setOpenPopover(null);
                  onAction({ type: 'end_turn' });
                }}
              >
                <CheckCircle2 size={14} />
                {t.actionDock.endTurnBtn}
              </button>
            </>
          ) : isSpecialBuildTurn || game.validMoves.canEndSpecialBuild ? (
            <>
              {activeBuildMode ? (
                <button
                  type="button"
                  className="wc-capsule-btn is-active"
                  onClick={() => {
                    soundEngine.playUiTap();
                    onSetBuildMode(null);
                  }}
                >
                  <X size={13} />
                  {t.actionDock.cancelBuildBtn}
                </button>
              ) : (
                <button
                  type="button"
                  className={`wc-capsule-btn ${
                    openPopover === 'build' ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    soundEngine.playUiTap();
                    setOpenPopover((p) => (p === 'build' ? null : 'build'));
                  }}
                >
                  <Hammer size={13} />
                  <span>{t.actionDock.buildTitle}</span>
                </button>
              )}

              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 34, padding: '0 15px', fontSize: 12.5 }}
                onClick={() => {
                  soundEngine.playUiTap();
                  onSetBuildMode(null);
                  setOpenPopover(null);
                  onAction({ type: 'end_special_build' });
                }}
              >
                <CheckCircle2 size={14} />
                {t.actionDock.endSpecialBuildBtn || exp.endSpecialBuildBtn}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="wc-capsule-btn"
              title={t.devCards.drawerTitle}
              onClick={() => {
                soundEngine.playUiTap();
                onOpenDevCards();
              }}
            >
              <ScrollText size={13} />
              <span>{t.buildables.dev_card.shortName}</span>
              <span className="wc-capsule-badge wc-tabular">
                {unplayedDevs.length}
              </span>
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};
