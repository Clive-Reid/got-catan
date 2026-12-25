import React from 'react';
import { Swords } from 'lucide-react';
import type { ClientAction, ClientGameView, PublicPlayerView } from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { getHouseTranslation, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface StealModalProps {
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  t: TranslationBundle;
  onAction: (action: ClientAction) => void;
}

export const StealModal: React.FC<StealModalProps> = ({
  game,
  selfPlayer,
  t,
  onAction,
}) => {
  if (
    game.subPhase !== 'steal_resource' ||
    !selfPlayer ||
    game.activePlayerId !== selfPlayer.id
  ) {
    return null;
  }

  const candidateIds =
    game.validMoves.stealVictimIds.length > 0
      ? game.validMoves.stealVictimIds
      : game.stealCandidates;

  const victims = game.players.filter((p) => candidateIds.includes(p.id));
  if (victims.length === 0) return null;

  // Compact bottom-anchored sheet so the Night King on the 3D board stays clearly visible!
  return (
    <div className="wc-bottom-sheet wc-hud-interactive">
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 9 }}>
        <Swords size={16} color="var(--wc-ice)" />
        <div>
          <div className="wc-serif" style={{ fontSize: 14.5, fontWeight: 700 }}>
            {t.stealModal.title}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--wc-text-secondary)' }}>
            {t.stealModal.subtitle}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        {victims.map((victim) => {
          const houseText = getHouseTranslation(t, victim.house);
          return (
            <button
              key={victim.id}
              type="button"
              onClick={() => {
                soundEngine.playCardDraw();
                onAction({
                  type: 'steal_from_player',
                  targetPlayerId: victim.id,
                });
              }}
              style={{
                flex: '1 1 220px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '9px 11px',
                borderRadius: 13,
                background: 'var(--wc-surface)',
                border: '0.5px solid var(--wc-border)',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <HouseSigil house={victim.house} size={30} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 650,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {victim.name}
                  </div>
                  <div
                    style={{
                      fontSize: 10.5,
                      color: 'var(--wc-text-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {tpl(t.stealModal.publicVpInfo, {
                      seatAndHouse: houseText.shortName,
                      vp: victim.publicVP,
                    })}
                  </div>
                </div>
              </div>

              <span
                className="wc-tabular"
                style={{
                  padding: '3.5px 8px',
                  borderRadius: 999,
                  background: 'var(--wc-gold-muted)',
                  border: '0.5px solid var(--wc-border-gold)',
                  color: 'var(--wc-gold-bright)',
                  fontSize: 11,
                  fontWeight: 650,
                  whiteSpace: 'nowrap',
                }}
              >
                {tpl(t.stealModal.stealActionChip, { count: victim.resourceCount })}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
