import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Crown,
  Layers,
  Route,
  ScrollText,
  Shield,
} from 'lucide-react';
import type { ClientGameView, PublicPlayerView } from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HOUSE_SIGIL_PALETTES, HouseSigil } from './HouseSigil';
import { PieceSilhouetteIcon } from './ResourceIcon';
import { getExpansionStrings, getHouseTranslation } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface PlayerSidebarProps {
  game: ClientGameView;
  t: TranslationBundle;
}

/**
 * Plate 2 — Sunlit Frosted Alabaster-Vellum Left House VP Stack:
 * - Translucent frosted-vellum House pills (`House Stark · 7 VP >`) stacked along upper-left edge
 * - Warm glowing antique-gold outline + subtle radiant halo ONLY on the active turn House!
 * - Scales cleanly for 4 to 8 players without ever encroaching on the 3D board or bottom Dice Dish
 * - Hover/Click expands a frosted-vellum Detail Popover with full stats & piece supply
 */
export const PlayerSidebar: React.FC<PlayerSidebarProps> = ({ game, t }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const exp = getExpansionStrings(t.locale);

  const actingPlayerId =
    game.subPhase === 'special_build' && game.specialBuildPlayerId
      ? game.specialBuildPlayerId
      : game.activePlayerId;

  // Close pinned card on outside click
  useEffect(() => {
    if (!pinnedId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (ribbonRef.current && !ribbonRef.current.contains(e.target as Node)) {
        setPinnedId(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [pinnedId]);

  const dense = game.players.length >= 7;
  const inspectedId = pinnedId ?? hoveredId;

  return (
    <nav
      ref={ribbonRef}
      className={`wc-player-stack wc-hud-interactive ${dense ? 'is-dense' : ''}`}
      aria-label={t.playerPanel.councilTitle}
      onMouseLeave={() => setHoveredId(null)}
    >
      {game.players.map((player: PublicPlayerView) => {
        const isActing = player.id === actingPlayerId;
        const isSpecialBuilder =
          game.subPhase === 'special_build' &&
          game.specialBuildPlayerId === player.id;
        const isOpen = inspectedId === player.id;
        const houseText = getHouseTranslation(t, player.house);
        const palette =
          HOUSE_SIGIL_PALETTES[player.house] ?? HOUSE_SIGIL_PALETTES.stark;

        const displayVp =
          player.isSelf && typeof player.totalVP === 'number'
            ? player.totalVP
            : player.publicVP;
        const hasHiddenBonus =
          player.isSelf &&
          typeof player.totalVP === 'number' &&
          player.totalVP > player.publicVP;

        return (
          <div
            key={player.id}
            className="wc-player-pill-slot"
            onMouseEnter={() => setHoveredId(player.id)}
          >
            <button
              type="button"
              className={`wc-house-vp-pill ${isActing ? 'is-acting' : ''} ${
                isOpen ? 'is-open' : ''
              } ${player.isSelf ? 'is-self' : ''}`}
              style={{
                opacity: player.connected === false && !player.isAi ? 0.55 : 1,
              }}
              aria-label={`${player.name} (${houseText.name}) · ${displayVp} ${t.common.vp}`}
              onClick={() => {
                soundEngine.playUiTap();
                setPinnedId((prev) => (prev === player.id ? null : player.id));
              }}
            >
              <HouseSigil
                house={player.house}
                size={dense ? 22 : 26}
                variant="shield"
              />

              <span className="wc-vp-pill-name">{houseText.name}</span>
              <span className="wc-vp-pill-dot" aria-hidden="true">
                ·
              </span>
              <span className="wc-vp-pill-score wc-tabular">
                {displayVp}
                {hasHiddenBonus ? '*' : ''} {t.common.vp}
              </span>

              {(player.hasLongestRoad || player.hasLargestArmy) && (
                <span className="wc-vp-pill-awards" aria-hidden="true">
                  {player.hasLongestRoad && <Crown size={11} />}
                  {player.hasLargestArmy && <Shield size={11} />}
                </span>
              )}

              <ChevronRight
                size={13}
                className="wc-vp-pill-chevron"
                aria-hidden="true"
              />
            </button>

            {/* Floating Frosted-Vellum Detail Popover on Hover / Click */}
            {isOpen && (
              <div className="wc-medallion-popover">
                <span
                  className="wc-house-accent-bar"
                  style={{ backgroundColor: palette.accentBar }}
                  aria-hidden="true"
                />

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 13,
                        fontWeight: 660,
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {player.name}
                      </span>
                      {player.isSelf && (
                        <span className="wc-mini-tag is-gold">
                          {t.playerPanel.selfBadge}
                        </span>
                      )}
                      {player.isAi && (
                        <span className="wc-mini-tag">{t.playerPanel.aiBadge}</span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: 'var(--wc-text-secondary)',
                        marginTop: 1,
                      }}
                    >
                      {houseText.name} · “{houseText.words}”
                    </div>
                  </div>

                  <div
                    className="wc-vp-pill wc-tabular"
                    title={hasHiddenBonus ? t.playerPanel.hiddenVpTooltip : ''}
                  >
                    <span className="wc-vp-num">
                      {displayVp}
                      {hasHiddenBonus ? '*' : ''}
                    </span>
                    <span className="wc-vp-label">{t.common.vp}</span>
                  </div>
                </div>

                {(isActing || isSpecialBuilder) && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 10.5,
                      fontWeight: 640,
                      color: 'var(--wc-gold-bright)',
                    }}
                  >
                    ●{' '}
                    {isSpecialBuilder
                      ? exp.specialBuildBadge
                      : t.playerPanel.activeBadge}
                  </div>
                )}

                {/* 2x2 Telemetry Grid */}
                <div className="wc-medallion-stats wc-tabular">
                  <div className="wc-medallion-stat-cell">
                    <Layers size={12} />
                    <span>{t.playerPanel.resourcesLabel}</span>
                    <strong>{player.resourceCount}</strong>
                  </div>
                  <div className="wc-medallion-stat-cell">
                    <ScrollText size={12} />
                    <span>{t.playerPanel.devCardsLabel}</span>
                    <strong>{player.devCardCount}</strong>
                  </div>
                  <div className="wc-medallion-stat-cell">
                    <Shield size={12} />
                    <span>{t.playerPanel.knightsLabel}</span>
                    <strong>{player.playedKnights}</strong>
                  </div>
                  <div className="wc-medallion-stat-cell">
                    <Route size={12} />
                    <span>{t.playerPanel.roadLengthLabel}</span>
                    <strong>{player.longestRoadLength}</strong>
                  </div>
                </div>

                {/* Remaining Piece Supply */}
                <div
                  className="wc-tabular"
                  style={{
                    marginTop: 7,
                    paddingTop: 6,
                    borderTop: '0.5px solid var(--wc-border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 10.5,
                    color: 'var(--wc-text-secondary)',
                  }}
                >
                  <span
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <PieceSilhouetteIcon piece="settlement" size={13} />
                    {player.remainingPieces.settlements}
                  </span>
                  <span
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <PieceSilhouetteIcon piece="city" size={13} />
                    {player.remainingPieces.cities}
                  </span>
                  <span
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <PieceSilhouetteIcon piece="road" size={13} />
                    {player.remainingPieces.roads}
                  </span>
                </div>

                {/* Longest Road / Largest Army Award Chips */}
                {(player.hasLongestRoad || player.hasLargestArmy) && (
                  <div className="wc-player-badges" style={{ marginTop: 7 }}>
                    {player.hasLongestRoad && (
                      <span className="wc-award-chip">
                        <Crown size={10} />
                        {t.awards.longestRoad.name} {t.awards.longestRoad.vpBadge}
                      </span>
                    )}
                    {player.hasLargestArmy && (
                      <span className="wc-award-chip">
                        <Shield size={10} />
                        {t.awards.largestArmy.name} {t.awards.largestArmy.vpBadge}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
};
