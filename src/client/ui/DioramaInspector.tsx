import React from 'react';
import { ChevronLeft, ChevronRight, Snowflake, Sparkles, X } from 'lucide-react';
import { TOKEN_PIP_COUNT } from '../../shared/types';
import type {
  BoardTopology,
  ClientAction,
  ClientGameView,
} from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { PieceSilhouetteIcon, ResourceIcon } from './ResourceIcon';
import {
  getExpansionStrings,
  getHouseTranslation,
  getSceneTranslation,
  tpl,
} from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface DioramaInspectorProps {
  open: boolean;
  game: ClientGameView;
  topology: BoardTopology;
  selectedHexId: string | null;
  t: TranslationBundle;
  onSelectHex: (hexId: string) => void;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const DICE_WAYS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

/**
 * Compact Bottom-Right Floating Museum Placard (#102):
 * Replaces the full-height right-wall curtain with an understated max-288px
 * auto-height frosted museum placard anchored gracefully at bottom-right.
 */
export const DioramaInspector: React.FC<DioramaInspectorProps> = ({
  open,
  game,
  topology,
  selectedHexId,
  t,
  onSelectHex,
  onAction,
  onClose,
}) => {
  if (!open) return null;

  const hexOrder =
    game.hexOrder && game.hexOrder.length > 0
      ? game.hexOrder
      : Object.keys(game.hexes);
  if (hexOrder.length === 0) return null;

  const currentId =
    selectedHexId && game.hexes[selectedHexId] ? selectedHexId : hexOrder[0];
  const currentIndex = Math.max(0, hexOrder.indexOf(currentId));
  const tile = game.hexes[currentId];
  if (!tile) return null;

  const scene = getSceneTranslation(t, tile.sceneId);
  const terrain = t.terrains[tile.terrain];
  const exp = getExpansionStrings(t.locale);
  const pips = tile.numberToken ? TOKEN_PIP_COUNT[tile.numberToken] ?? tile.pips : 0;
  const pct = tile.numberToken
    ? (((DICE_WAYS[tile.numberToken] ?? 0) / 36) * 100).toFixed(1)
    : '0.0';
  const isRed = tile.numberToken === 6 || tile.numberToken === 8;

  const topoHex = topology.hexById[tile.id];
  const adjacentBuildings = (topoHex?.vertexIds ?? [])
    .map((vid) => game.vertices[vid]?.building)
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const canMoveNightKingHere =
    game.subPhase === 'move_robber' &&
    game.selfPlayerId === game.activePlayerId &&
    game.validMoves.robberHexIds.includes(tile.id);

  const stepGallery = (delta: number) => {
    soundEngine.playUiTap();
    const nextIdx = (currentIndex + delta + hexOrder.length) % hexOrder.length;
    onSelectHex(hexOrder[nextIdx]);
  };

  return (
    <aside
      className="wc-museum-placard wc-hud-interactive"
      aria-label={t.inspector.drawerTitle}
    >
      {/* Slim Gallery Header (Plate 3 HEX INSPECTOR Eyebrow + Gallery Stepper) */}
      <div className="wc-placard-header">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span className="wc-inspector-eyebrow">{exp.hexInspectorEyebrow}</span>
          <span
            className="wc-tabular"
            style={{ fontSize: 10, fontWeight: 600, color: 'var(--wc-text-tertiary)' }}
          >
            {tpl(t.inspector.galleryCounter, {
              current: currentIndex + 1,
              total: hexOrder.length,
            })}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="wc-pill-btn"
            style={{ width: 24, height: 24, padding: 0 }}
            onClick={() => stepGallery(-1)}
            title={t.inspector.prevSceneBtn}
            aria-label={t.inspector.prevSceneBtn}
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            className="wc-pill-btn"
            style={{ width: 24, height: 24, padding: 0 }}
            onClick={() => stepGallery(1)}
            title={t.inspector.nextSceneBtn}
            aria-label={t.inspector.nextSceneBtn}
          >
            <ChevronRight size={13} />
          </button>
          <button
            type="button"
            className="wc-pill-btn"
            style={{ width: 24, height: 24, padding: 0 }}
            onClick={() => {
              soundEngine.playUiTap();
              onClose();
            }}
            aria-label={t.common.close}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Placard Body */}
      <div className="wc-placard-body">
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 620, color: 'var(--wc-gold)' }}>
              {scene.region}
            </div>
            <div
              className="wc-serif"
              style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.24, marginTop: 2 }}
            >
              {scene.title}
            </div>
          </div>

          {tile.numberToken ? (
            <div
              className="wc-tabular"
              style={{
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '3px 8px',
                borderRadius: 10,
                background: isRed ? 'var(--wc-danger-bg)' : 'var(--wc-surface)',
                border: `0.5px solid ${
                  isRed ? 'rgba(217,119,117,0.4)' : 'var(--wc-border)'
                }`,
              }}
            >
              <span
                className="wc-serif"
                style={{
                  fontSize: 14,
                  fontWeight: 800,
                  lineHeight: 1.05,
                  color: isRed ? 'var(--wc-danger)' : 'var(--wc-gold-bright)',
                }}
              >
                {tile.numberToken}
              </span>
              <span
                style={{
                  fontSize: 8,
                  color: isRed ? 'var(--wc-danger)' : 'var(--wc-text-secondary)',
                }}
              >
                {'•'.repeat(pips)} {pct}%
              </span>
            </div>
          ) : null}
        </div>

        {/* Resource + Terrain Ivory Chip Badge (Plate 3 Style!) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <span className="wc-inspector-resource-pill">
            {tile.resource ? (
              <ResourceIcon resource={tile.resource} size={18} />
            ) : (
              <Snowflake size={14} color="var(--wc-ice)" />
            )}
            <span>
              {tile.resource
                ? `+1 ${t.resources[tile.resource].shortName} · ${terrain.catanName}`
                : t.inspector.desertNoToken}
            </span>
          </span>
        </div>

        {canMoveNightKingHere && (
          <button
            type="button"
            className="wc-primary-btn"
            style={{ width: '100%', height: 34, fontSize: 12 }}
            onClick={() => {
              soundEngine.playNightKingHorn();
              onAction({ type: 'move_robber', hexId: tile.id });
            }}
          >
            <Snowflake size={13} />
            {t.inspector.moveNightKingBtn}
          </button>
        )}

        {tile.hasRobber && (
          <div
            style={{
              padding: '7px 9px',
              borderRadius: 11,
              background: 'var(--wc-ice-bg)',
              border: '0.5px solid rgba(142, 197, 223, 0.36)',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 10.5,
              color: 'var(--wc-ice)',
            }}
          >
            <Snowflake size={14} style={{ flexShrink: 0 }} />
            <span>{t.inspector.frozenByNightKing}</span>
          </div>
        )}

        {/* Concise Narrative */}
        <div
          style={{
            fontSize: 11,
            lineHeight: 1.48,
            color: 'var(--wc-text-secondary)',
          }}
        >
          {scene.narrative}
        </div>

        {/* Sculpted Landmarks */}
        <div
          style={{
            paddingTop: 7,
            borderTop: '0.5px solid var(--wc-border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          <div
            style={{
              fontSize: 10,
              fontWeight: 640,
              color: 'var(--wc-gold)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Sparkles size={10} />
            {t.inspector.landmarksHeading}
          </div>
          {scene.landmarks.map((lm, i) => (
            <div
              key={i}
              style={{
                fontSize: 10.5,
                color: 'var(--wc-text-secondary)',
                lineHeight: 1.38,
              }}
            >
              · {lm}
            </div>
          ))}
        </div>

        {/* Adjacent Strongholds (only rendered when present!) */}
        {adjacentBuildings.length > 0 && (
          <div
            style={{
              paddingTop: 7,
              borderTop: '0.5px solid var(--wc-border-subtle)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 5,
            }}
          >
            {adjacentBuildings.map((b, idx) => {
              const owner = game.players.find((p) => p.id === b.ownerId);
              const hText = getHouseTranslation(t, b.house);
              return (
                <span
                  key={`${b.ownerId}-${idx}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '3px 7px 3px 4px',
                    borderRadius: 999,
                    background: 'var(--wc-surface)',
                    fontSize: 10.5,
                  }}
                >
                  <HouseSigil house={b.house} size={16} />
                  <span>{owner?.name ?? hText.shortName}</span>
                  <PieceSilhouetteIcon
                    piece={b.type}
                    size={11}
                    color="var(--wc-gold)"
                  />
                </span>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
