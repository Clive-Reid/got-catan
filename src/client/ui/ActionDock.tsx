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

/** Compact Quiet-Luxury Satin Mini Die Face (24px) */
const MiniLuxuryDie: React.FC<{ value: number; rolling: boolean }> = ({
  value,
  rolling,
}) => {
  const safeVal = value >= 1 && value <= 6 ? value : 6;
  const pips = PIP_COORDS[safeVal];
  const isGarnet = safeVal === 1 || safeVal === 4;

  return (
    <div className={`wc-mini-die ${rolling ? 'is-rolling' : ''}`}>
      <svg width={20} height={20} viewBox="0 0 32 32" fill="none" aria-hidden="true">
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
 * Context-Aware Slim Floating macOS Pill Dock (#102):
 * - HIDDEN completely during `setup_round_1` / `setup_round_2` & `finished`!
 * - During `playing`: compact 54px pill with inline 5-resource strip + ONLY actions
 *   relevant to the current turn & sub-phase (ZERO wall of 10 disabled buttons!).
 * - Clicking `Build` opens a sleek floating Build Palette Popover directly above the dock.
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
  const dockRef = useRef<HTMLDivElement | null>(null);
  const exp = getExpansionStrings(t.locale);

  // Floating +N / -N Resource Delta Chips whenever player hand changes!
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

  // Close build/histogram popover when phase changes or clicking outside
  useEffect(() => {
    setOpenPopover(null);
  }, [game.turnNumber, game.subPhase, activeBuildMode]);

  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [openPopover]);

  // COMPLETELY HIDE during Setup Round 1 & 2 and Finished! Opens up the entire southern 3D ocean & island!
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
  const isMyMainTurn = Boolean(selfPlayer && game.activePlayerId === selfPlayer.id);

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

  return (
    <footer className="wc-bottom-dock-wrap">
      <div
        ref={dockRef}
        className="wc-slim-dock-anchor wc-hud-interactive"
        style={{ position: 'relative' }}
      >
        {/* Floating Build Palette Popover directly above the slim dock */}
        {openPopover === 'build' && (
          <div className="wc-dock-popover wc-build-palette">
            <div className="wc-popover-section-label">
              <span>{t.actionDock.buildTitle}</span>
            </div>
            <div className="wc-build-palette-grid">
              {buildEntries.map((item) => {
                const info = t.buildables[item.type];
                const cost = BUILDING_COSTS[item.type];
                const costList = RESOURCE_ORDER.filter((r) => cost[r] > 0);

                return (
                  <button
                    key={item.type}
                    type="button"
                    disabled={!item.status.enabled}
                    title={item.status.enabled ? info.description : item.status.reason}
                    className="wc-palette-item"
                    onClick={item.onSelect}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <PieceSilhouetteIcon
                        piece={item.piece}
                        size={16}
                        color={item.status.enabled ? 'var(--wc-gold-bright)' : 'currentColor'}
                      />
                      <span style={{ fontSize: 12.5, fontWeight: 620 }}>
                        {info.actionLabel}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {costList.map((r: ResourceType) => (
                        <span
                          key={r}
                          className="wc-tabular"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2,
                            fontSize: 10.5,
                            color: 'var(--wc-text-secondary)',
                          }}
                        >
                          <ResourceIcon resource={r} size={14} />
                          {cost[r] > 1 ? cost[r] : ''}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Floating Roll Histogram Popover */}
        {openPopover === 'histogram' && (
          <div className="wc-dock-popover" style={{ width: 268 }}>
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
                    <span style={{ fontSize: 8.5, color: 'var(--wc-text-secondary)' }}>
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
                    <span style={{ fontSize: 9, fontWeight: 620 }}>{n}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Slim 54px Floating macOS Liquid-Glass Pill Dock */}
        <div className="wc-slim-dock">
          {shockwaveKind && (
            <span
              key={game.lastDiceRoll?.seq ?? 'roll'}
              className={`wc-dice-shockwave ${
                shockwaveKind === 'seven' ? 'is-seven' : ''
              }`}
              aria-hidden="true"
            />
          )}
          {/* 1. Compact Inline 5-Resource Hand Strip with Floating +N / -N Delta Chips */}
          <div className="wc-inline-hand" aria-label={t.actionDock.handTitle}>
            {RESOURCE_ORDER.map((res) => {
              const count = hand[res] ?? 0;
              const delta = deltas[res];
              return (
                <div
                  key={res}
                  className={`wc-inline-res wc-tabular ${
                    count === 0 ? 'is-zero' : ''
                  }`}
                  style={{ position: 'relative' }}
                  title={`${t.resources[res].loreName} (${t.resources[res].name}): ${count}`}
                >
                  <ResourceIcon resource={res} size={22} />
                  <span>{count}</span>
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
                </div>
              );
            })}
          </div>

          <div className="wc-slim-divider" />

          {/* 2. Context-Aware Action Zone */}
          {game.validMoves.canRollDice ? (
            /* Pre-Roll (Your Turn): ONE luminous Roll pill + optional Pre-Roll Knight / Dev */
            <div className="wc-dock-actions">
              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}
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
                  className="wc-pill-btn"
                  style={{ height: 34 }}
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

              {unplayedDevs.length > 0 && !canPlayPreRollKnight && (
                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{ height: 34, position: 'relative' }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    onOpenDevCards();
                  }}
                >
                  <ScrollText size={13} />
                  <span className="wc-tabular">{unplayedDevs.length}</span>
                </button>
              )}
            </div>
          ) : isMyMainTurn && game.subPhase === 'main_actions' ? (
            /* Main Actions (Your Turn): Mini Last Roll + Build Popover + Trade + Dev + End Turn */
            <div className="wc-dock-actions">
              {diceTotal !== null && (
                <button
                  type="button"
                  className={`wc-dice-chip ${
                    openPopover === 'histogram' ? 'is-active' : ''
                  }`}
                  title={t.actionDock.rollHistoryTitle}
                  onClick={() => {
                    soundEngine.playUiTap();
                    setOpenPopover((p) => (p === 'histogram' ? null : 'histogram'));
                  }}
                >
                  <MiniLuxuryDie value={die1} rolling={rollingAnim} />
                  <MiniLuxuryDie value={die2} rolling={rollingAnim} />
                  <span
                    className="wc-tabular"
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color:
                        diceTotal === 7
                          ? 'var(--wc-ice)'
                          : diceTotal === 6 || diceTotal === 8
                          ? 'var(--wc-danger)'
                          : 'var(--wc-gold-bright)',
                    }}
                  >
                    {diceTotal}
                  </span>
                </button>
              )}

              {activeBuildMode ? (
                <button
                  type="button"
                  className="wc-pill-btn is-active"
                  style={{ height: 34, padding: '0 13px' }}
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
                    className={`wc-pill-btn ${
                      openPopover === 'build' ? 'is-active' : ''
                    }`}
                    style={{ height: 34, padding: '0 12px', position: 'relative' }}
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
                      className="wc-pill-btn"
                      style={{ height: 34, padding: '0 12px' }}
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
                    className="wc-pill-btn"
                    style={{ height: 34, padding: '0 10px', position: 'relative' }}
                    title={t.devCards.drawerTitle}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setOpenPopover(null);
                      onOpenDevCards();
                    }}
                  >
                    <ScrollText size={13} color="var(--wc-gold-bright)" />
                    <span className="wc-tabular">{unplayedDevs.length}</span>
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
                style={{ height: 36, padding: '0 15px', fontSize: 12.5 }}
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
            </div>
          ) : isSpecialBuildTurn || game.validMoves.canEndSpecialBuild ? (
            /* 5–8p Special Building Phase */
            <div className="wc-dock-actions">
              {activeBuildMode ? (
                <button
                  type="button"
                  className="wc-pill-btn is-active"
                  style={{ height: 34 }}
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
                  className={`wc-pill-btn ${
                    openPopover === 'build' ? 'is-active' : ''
                  }`}
                  style={{ height: 34 }}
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
                style={{ height: 36, padding: '0 15px', fontSize: 12.5 }}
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
            </div>
          ) : (
            /* Rival / AI Turn or Sub-Phase: Ultra-compact Hand + Mini Last Roll chip ONLY */
            <div className="wc-dock-actions">
              <button
                type="button"
                className={`wc-dice-chip ${
                  openPopover === 'histogram' ? 'is-active' : ''
                }`}
                title={t.actionDock.rollHistoryTitle}
                onClick={() => {
                  soundEngine.playUiTap();
                  setOpenPopover((p) => (p === 'histogram' ? null : 'histogram'));
                }}
              >
                <MiniLuxuryDie value={die1} rolling={rollingAnim} />
                <MiniLuxuryDie value={die2} rolling={rollingAnim} />
                {diceTotal !== null && (
                  <span
                    className="wc-tabular"
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color:
                        diceTotal === 7
                          ? 'var(--wc-ice)'
                          : diceTotal === 6 || diceTotal === 8
                          ? 'var(--wc-danger)'
                          : 'var(--wc-gold-bright)',
                    }}
                  >
                    {diceTotal}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="wc-pill-btn"
                style={{ height: 34, padding: '0 10px', position: 'relative' }}
                title={t.devCards.drawerTitle}
                onClick={() => {
                  soundEngine.playUiTap();
                  onOpenDevCards();
                }}
              >
                <ScrollText size={13} color="var(--wc-gold-bright)" />
                <span className="wc-tabular">{unplayedDevs.length}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};
