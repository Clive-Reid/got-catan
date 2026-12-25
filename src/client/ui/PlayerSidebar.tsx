import React, { useEffect, useRef, useState } from 'react';
import { Crown, Layers, Route, ScrollText, Shield } from 'lucide-react';
import type { ClientGameView, PublicPlayerView } from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HOUSE_SIGIL_PALETTES, HouseSigil } from './HouseSigil';
import { PieceSilhouetteIcon } from './ResourceIcon';
import { getExpansionStrings, getHouseTranslation, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface PlayerSidebarProps {
  game: ClientGameView;
  t: TranslationBundle;
}

/**
 * Apple Minimalist Left Edge House Medallion Ribbon (#102):
 * - Ultra-slim 56px vertical ribbon of circular 42px House Crest medallions
 *   centered gracefully on the far left edge (fits 4 to 8 Houses effortlessly!).
 * - At rest shows ONLY: Crest, sleek VP pill, subtle award pips, and champagne halo on acting turn.
 * - Hovering or clicking any medallion opens a crisp floating frosted-glass Popover Card
 *   with full Player Name, House & Motto, Resources, Dev Cards, Knights, Road Length, & Supply!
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

  // Close pinned card when clicking outside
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
      className="wc-medallion-ribbon wc-hud-interactive"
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
            className="wc-medallion-slot"
            onMouseEnter={() => setHoveredId(player.id)}
          >
            <button
              type="button"
              className={`wc-house-medallion-btn ${
                isActing ? 'is-acting' : ''
              } ${isOpen ? 'is-open' : ''}`}
              style={{
                width: dense ? 38 : 42,
                height: dense ? 38 : 42,
                opacity: player.connected === false && !player.isAi ? 0.55 : 1,
              }}
              aria-label={`${player.name} (${houseText.name}) · ${displayVp} ${t.common.vp}`}
              onClick={() => {
                soundEngine.playUiTap();
                setPinnedId((prev) => (prev === player.id ? null : player.id));
              }}
            >
              <HouseSigil house={player.house} size={dense ? 34 : 38} />

              {/* Sleek Bottom-Right VP Counter Pill */}
              <span className="wc-medallion-vp wc-tabular">
                {displayVp}
                {hasHiddenBonus ? '*' : ''}
              </span>

              {/* Subtle Self Indicator Dot (Bottom-Left) */}
              {player.isSelf && (
                <span
                  className="wc-medallion-self-dot"
                  title={t.playerPanel.selfBadge}
                  aria-hidden="true"
                />
              )}

              {/* Minimal Gold Award Pips (Top-Right, ONLY when held!) */}
              {(player.hasLongestRoad || player.hasLargestArmy) && (
                <span className="wc-medallion-awards" aria-hidden="true">
                  {player.hasLongestRoad && <Crown size={9} />}
                  {player.hasLargestArmy && <Shield size={9} />}
                </span>
              )}
            </button>

            {/* Floating Frosted-Glass Popover Detail Card on Hover / Click */}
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
                        fontWeight: 650,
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
                      fontWeight: 600,
                      color: 'var(--wc-gold-bright)',
                    }}
                  >
                    ● {isSpecialBuilder ? exp.specialBuildBadge : t.playerPanel.activeBadge}
                  </div>
                )}

                {/* Clean 2x2 Telemetry Grid */}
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
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <PieceSilhouetteIcon piece="settlement" size={11} />
                    {player.remainingPieces.settlements}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <PieceSilhouetteIcon piece="city" size={11} />
                    {player.remainingPieces.cities}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <PieceSilhouetteIcon piece="road" size={11} />
                    {player.remainingPieces.roads}
                  </span>
                  <span style={{ opacity: 0.7 }}>
                    {tpl(t.playerPanel.remainingSummary, {
                      settlements: player.remainingPieces.settlements,
                      cities: player.remainingPieces.cities,
                      roads: player.remainingPieces.roads,
                    }).slice(0, 0)}
                  </span>
                </div>

                {/* Longest Road / Largest Army Award Chips */}
                {(player.hasLongestRoad || player.hasLargestArmy) && (
                  <div className="wc-player-badges" style={{ marginTop: 7 }}>
                    {player.hasLongestRoad && (
                      <span className="wc-herald-badge">
                        <Crown size={10} />
                        {t.awards.longestRoad.name} +2
                      </span>
                    )}
                    {player.hasLargestArmy && (
                      <span className="wc-herald-badge">
                        <Shield size={10} />
                        {t.awards.largestArmy.name} +2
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
