import React, { useState } from 'react';
import { Crown, Eye, LogOut, RotateCcw, Sparkles } from 'lucide-react';
import type { ClientGameView, PublicPlayerView, VpCardId } from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { getHouseTranslation, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface VictoryScreenProps {
  game: ClientGameView;
  t: TranslationBundle;
  onRematch: () => void;
  onBackToLobby: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  game,
  t,
  onRematch,
  onBackToLobby,
}) => {
  const [inspectingBoard, setInspectingBoard] = useState(false);

  if (game.phase !== 'finished') return null;

  const sortedPlayers = [...game.players].sort((a, b) => {
    const vpA = a.totalVP ?? a.publicVP;
    const vpB = b.totalVP ?? b.publicVP;
    return vpB - vpA;
  });

  const winner =
    game.players.find((p) => p.id === game.winnerId) ?? sortedPlayers[0];
  if (!winner) return null;

  const winnerHouse = getHouseTranslation(t, winner.house);
  const winnerTotalVp = winner.totalVP ?? winner.publicVP;

  // Compute exact building counts on board per player for VP breakdown
  const countBuildings = (playerId: string, type: 'settlement' | 'city'): number =>
    Object.values(game.vertices).filter(
      (v) => v.building?.ownerId === playerId && v.building?.type === type
    ).length;

  const getRelicCards = (p: PublicPlayerView): VpCardId[] => {
    if (p.revealedVpCards && p.revealedVpCards.length > 0) {
      return p.revealedVpCards;
    }
    return (p.devCards ?? [])
      .filter((c) => c.type === 'victory_point' && c.vpCardId)
      .map((c) => c.vpCardId!);
  };

  // Minimized floating banner when user clicks "Inspect Realm" to admire their winning 3D board!
  if (inspectingBoard) {
    return (
      <div
        className="wc-bottom-sheet wc-hud-interactive"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <HouseSigil house={winner.house} size={34} />
          <div>
            <div className="wc-serif" style={{ fontSize: 14, fontWeight: 700 }}>
              {tpl(t.victory.headline, {
                player: winner.name,
                house: winnerHouse.name,
              })}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--wc-gold-bright)' }}>
              {winnerTotalVp} {t.common.vp}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 7 }}>
          <button
            type="button"
            className="wc-pill-btn"
            onClick={() => {
              soundEngine.playUiTap();
              setInspectingBoard(false);
            }}
          >
            <Crown size={13} />
            {t.victory.standingsTitle}
          </button>
          <button
            type="button"
            className="wc-primary-btn"
            style={{ height: 32, padding: '0 14px', fontSize: 12 }}
            onClick={() => {
              soundEngine.playUiTap();
              onRematch();
            }}
          >
            <RotateCcw size={13} />
            {t.victory.rematchBtn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="wc-modal-backdrop wc-hud-interactive">
      <div className="wc-modal-sheet" style={{ maxWidth: 650 }}>
        {/* Regal Coronation Header */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 8,
            paddingBottom: 16,
            borderBottom: '0.5px solid var(--wc-border)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 11px',
              borderRadius: 999,
              background: 'var(--wc-gold-muted)',
              border: '0.5px solid var(--wc-border-gold)',
              color: 'var(--wc-gold-bright)',
              fontSize: 11,
              fontWeight: 680,
            }}
          >
            <Crown size={13} />
            {t.victory.eyebrow}
          </div>

          <HouseSigil house={winner.house} size={66} />

          <h2
            className="wc-serif"
            style={{
              margin: 0,
              fontSize: 23,
              fontWeight: 800,
              color: 'var(--wc-gold-bright)',
            }}
          >
            {tpl(t.victory.headline, {
              player: winner.name,
              house: winnerHouse.name,
            })}
          </h2>

          <div style={{ fontSize: 13, color: 'var(--wc-text-secondary)' }}>
            {tpl(t.victory.subheadline, {
              player: winner.name,
              house: winnerHouse.name,
              words: winnerHouse.words,
              vp: winnerTotalVp,
              turn: game.turnNumber,
            })}
          </div>
        </div>

        {/* Full Standings & VP Breakdown Table */}
        <div style={{ marginTop: 14 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 680,
              color: 'var(--wc-gold)',
              marginBottom: 8,
            }}
          >
            {t.victory.standingsTitle} · {t.victory.breakdownTitle}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {sortedPlayers.map((p, idx) => {
              const hText = getHouseTranslation(t, p.house);
              const settlements = countBuildings(p.id, 'settlement');
              const cities = countBuildings(p.id, 'city');
              const relics = getRelicCards(p);
              const totalVp =
                p.totalVP ??
                settlements +
                  cities * 2 +
                  (p.hasLongestRoad ? 2 : 0) +
                  (p.hasLargestArmy ? 2 : 0) +
                  relics.length;

              return (
                <div
                  key={p.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 14,
                    background:
                      p.id === winner.id ? 'var(--wc-gold-muted)' : 'var(--wc-surface)',
                    border: `0.75px solid ${
                      p.id === winner.id ? 'var(--wc-border-gold)' : 'var(--wc-border)'
                    }`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span
                        className="wc-serif wc-tabular"
                        style={{
                          width: 18,
                          fontSize: 13,
                          fontWeight: 750,
                          color: 'var(--wc-gold)',
                        }}
                      >
                        #{idx + 1}
                      </span>
                      <HouseSigil house={p.house} size={30} />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 670 }}>
                          {p.name}{' '}
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 500,
                              color: 'var(--wc-text-secondary)',
                            }}
                          >
                            · {hText.name}
                          </span>
                        </div>
                        <div
                          className="wc-tabular"
                          style={{
                            fontSize: 10.5,
                            color: 'var(--wc-text-secondary)',
                            marginTop: 2,
                          }}
                        >
                          {t.victory.settlementsVpLabel}: {settlements} ·{' '}
                          {t.victory.citiesVpLabel}: {cities * 2}
                          {p.hasLongestRoad
                            ? ` · ${t.victory.longestRoadVpLabel}: +2`
                            : ''}
                          {p.hasLargestArmy
                            ? ` · ${t.victory.largestArmyVpLabel}: +2`
                            : ''}
                          {relics.length > 0
                            ? ` · ${t.victory.relicsVpLabel}: +${relics.length}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="wc-vp-pill wc-tabular">
                      <span className="wc-vp-num">{totalVp}</span>
                      <span className="wc-vp-label">{t.common.vp}</span>
                    </div>
                  </div>

                  {/* Revealed Hidden VP Relics */}
                  {relics.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 5,
                        marginTop: 7,
                        paddingTop: 6,
                        borderTop: '0.5px solid var(--wc-border-subtle)',
                      }}
                    >
                      {relics.map((relicId, rIdx) => (
                        <span
                          key={`${relicId}-${rIdx}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'var(--wc-surface-hover)',
                            fontSize: 10.5,
                            color: 'var(--wc-gold-bright)',
                            fontWeight: 620,
                          }}
                        >
                          <Sparkles size={10} />
                          {t.devCards.vpRelics[relicId]?.name ?? relicId} (+1)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginTop: 18,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="wc-pill-btn"
              style={{ height: 38, padding: '0 14px' }}
              onClick={() => {
                soundEngine.playUiTap();
                setInspectingBoard(true);
              }}
            >
              <Eye size={14} />
              {t.victory.inspectRealmBtn}
            </button>
            <button
              type="button"
              className="wc-pill-btn"
              style={{ height: 38, padding: '0 14px' }}
              onClick={() => {
                soundEngine.playUiTap();
                onBackToLobby();
              }}
            >
              <LogOut size={14} />
              {t.victory.backToLobbyBtn}
            </button>
          </div>

          <button
            type="button"
            className="wc-primary-btn"
            onClick={() => {
              soundEngine.playUiTap();
              onRematch();
            }}
          >
            <RotateCcw size={15} />
            {t.victory.rematchBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
