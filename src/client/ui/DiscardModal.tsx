import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  ClientAction,
  ClientGameView,
  PublicPlayerView,
  ResourceCountMap,
  ResourceType,
} from '../../shared/types';
import { createEmptyResourceMap } from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { RESOURCE_ORDER, RESOURCE_VISUALS, ResourceIcon } from './ResourceIcon';
import { getHouseTranslation, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface DiscardModalProps {
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  t: TranslationBundle;
  onAction: (action: ClientAction) => void;
}

export const DiscardModal: React.FC<DiscardModalProps> = ({
  game,
  selfPlayer,
  t,
  onAction,
}) => {
  const mustDiscard = useMemo(() => {
    if (game.subPhase !== 'discard_on_seven' || !selfPlayer) return 0;
    return (
      game.pendingDiscardByPlayerId[selfPlayer.id] ??
      game.validMoves.mustDiscardCount ??
      0
    );
  }, [
    game.subPhase,
    game.pendingDiscardByPlayerId,
    game.validMoves.mustDiscardCount,
    selfPlayer,
  ]);

  const [selected, setSelected] = useState<ResourceCountMap>(createEmptyResourceMap);

  useEffect(() => {
    setSelected(createEmptyResourceMap());
  }, [mustDiscard, game.turnNumber, selfPlayer?.id]);

  if (game.subPhase !== 'discard_on_seven') return null;

  // Compact floating top pill when waiting on other players to discard
  if (!selfPlayer || mustDiscard <= 0) {
    const waitingPlayers = game.players.filter(
      (p) => (game.pendingDiscardByPlayerId[p.id] ?? 0) > 0
    );
    if (waitingPlayers.length === 0) return null;

    const listText = waitingPlayers
      .map((p) =>
        tpl(t.discardModal.waitingPlayerItem, {
          player: p.name,
          count: game.pendingDiscardByPlayerId[p.id],
        })
      )
      .join(' · ');

    return (
      <div
        className="wc-hud-interactive wc-glass-elevated"
        style={{
          position: 'fixed',
          top: 56,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 33,
          padding: '7px 15px',
          borderRadius: 999,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          maxWidth: 'calc(100vw - 40px)',
        }}
      >
        <ShieldAlert size={15} color="var(--wc-ice)" />
        <span style={{ fontSize: 12, fontWeight: 580 }}>
          {tpl(t.discardModal.waitingBanner, { list: listText })}
        </span>
      </div>
    );
  }

  const hand = selfPlayer.hand ?? createEmptyResourceMap();
  const currentTotal = RESOURCE_ORDER.reduce((sum, r) => sum + selected[r], 0);
  const remaining = mustDiscard - currentTotal;
  const houseText = getHouseTranslation(t, selfPlayer.house);

  const adjust = (res: ResourceType, delta: number) => {
    const nextVal = selected[res] + delta;
    if (nextVal < 0 || nextVal > (hand[res] ?? 0)) return;
    if (delta > 0 && currentTotal >= mustDiscard) return;
    soundEngine.playUiTap();
    setSelected((prev) => ({ ...prev, [res]: nextVal }));
  };

  const handleAutoFill = () => {
    soundEngine.playUiTap();
    const working = { ...hand };
    const pick = createEmptyResourceMap();
    let left = mustDiscard;
    while (left > 0) {
      let best: ResourceType | null = null;
      let bestCount = 0;
      for (const r of RESOURCE_ORDER) {
        if (working[r] > bestCount) {
          bestCount = working[r];
          best = r;
        }
      }
      if (!best || bestCount <= 0) break;
      working[best] -= 1;
      pick[best] += 1;
      left -= 1;
    }
    setSelected(pick);
  };

  const handleSubmit = () => {
    if (currentTotal !== mustDiscard) return;
    soundEngine.playCardDraw();
    onAction({
      type: 'discard_resources',
      resources: selected,
    });
  };

  // Compact bottom-anchored sheet so the 3D board remains unobstructed!
  return (
    <div className="wc-bottom-sheet wc-hud-interactive">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <HouseSigil house={selfPlayer.house} size={32} />
          <div>
            <div
              className="wc-serif"
              style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--wc-ice)' }}
            >
              {t.discardModal.title}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--wc-text-secondary)' }}>
              {tpl(t.discardModal.description, {
                player: selfPlayer.name,
                house: houseText.shortName,
                count: mustDiscard,
              })}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="wc-pill-btn"
            onClick={handleAutoFill}
          >
            <Sparkles size={12} />
            {t.discardModal.smartPickBtn}
          </button>
          <button
            type="button"
            className="wc-pill-btn"
            onClick={() => {
              soundEngine.playUiTap();
              setSelected(createEmptyResourceMap());
            }}
          >
            <RotateCcw size={12} />
            {t.discardModal.resetBtn}
          </button>
        </div>
      </div>

      {/* Horizontal 5-Column Compact Resource Stepper Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 7,
          marginTop: 10,
        }}
      >
        {RESOURCE_ORDER.map((res) => {
          const visual = RESOURCE_VISUALS[res];
          const resText = t.resources[res];
          const owned = hand[res] ?? 0;
          const count = selected[res];

          return (
            <div
              key={res}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                padding: '7px 5px',
                borderRadius: 12,
                background: count > 0 ? visual.softTint : 'var(--wc-surface)',
                border: `0.5px solid ${
                  count > 0 ? 'var(--wc-border-gold)' : 'var(--wc-border-subtle)'
                }`,
                opacity: owned === 0 ? 0.42 : 1,
              }}
            >
              <ResourceIcon resource={res} size={24} />
              <div style={{ fontSize: 11, fontWeight: 630 }}>{resText.shortName}</div>
              <div
                className="wc-tabular"
                style={{ fontSize: 10, color: 'var(--wc-text-secondary)' }}
              >
                {owned - count} / {owned}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{ width: 24, height: 24, padding: 0 }}
                  disabled={count <= 0}
                  onClick={() => adjust(res, -1)}
                  aria-label={tpl(t.discardModal.decreaseAria, { resource: resText.name })}
                >
                  <Minus size={11} />
                </button>
                <span
                  key={count}
                  className="wc-tabular wc-num-pop"
                  style={{ width: 16, textAlign: 'center', fontSize: 13, fontWeight: 740 }}
                >
                  {count}
                </span>
                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{ width: 24, height: 24, padding: 0 }}
                  disabled={count >= owned || currentTotal >= mustDiscard}
                  onClick={() => adjust(res, 1)}
                  aria-label={tpl(t.discardModal.increaseAria, { resource: resText.name })}
                >
                  <Plus size={11} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: 10,
          gap: 10,
        }}
      >
        <div className="wc-tabular" style={{ fontSize: 12, fontWeight: 640 }}>
          {tpl(t.discardModal.progressLabel, {
            current: currentTotal,
            target: mustDiscard,
          })}
          {remaining > 0 && (
            <span style={{ color: 'var(--wc-text-secondary)', marginLeft: 8, fontWeight: 500 }}>
              ({tpl(t.discardModal.remainingHint, { remaining })})
            </span>
          )}
        </div>

        <button
          type="button"
          className="wc-primary-btn"
          style={{ height: 34, padding: '0 16px', fontSize: 12.5 }}
          disabled={currentTotal !== mustDiscard}
          onClick={handleSubmit}
        >
          {tpl(t.discardModal.confirmBtn, { count: mustDiscard })}
        </button>
      </div>
    </div>
  );
};
