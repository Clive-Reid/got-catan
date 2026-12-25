import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { BUILDING_COSTS, TOKEN_PIP_COUNT } from '../../shared/types';
import type { BuildableType, ResourceType } from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import {
  PieceSilhouetteIcon,
  RESOURCE_ORDER,
  RESOURCE_VISUALS,
  ResourceIcon,
} from './ResourceIcon';
import { soundEngine } from '../audio/soundEngine';

export interface AlmanacModalProps {
  open: boolean;
  t: TranslationBundle;
  onClose: () => void;
}

const BUILD_ITEMS: Array<{
  type: BuildableType;
  piece: 'road' | 'settlement' | 'city' | 'dev';
}> = [
  { type: 'road', piece: 'road' },
  { type: 'settlement', piece: 'settlement' },
  { type: 'city', piece: 'city' },
  { type: 'dev_card', piece: 'dev' },
];

const DICE_NUMBERS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DICE_WAYS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  7: 6,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

export const AlmanacModal: React.FC<AlmanacModalProps> = ({ open, t, onClose }) => {
  if (!open) return null;

  const ruleSections = [
    { title: t.almanac.rules.victoryTitle, body: t.almanac.rules.victoryBody },
    { title: t.almanac.rules.nightKingTitle, body: t.almanac.rules.nightKingBody },
    { title: t.almanac.rules.tradeTitle, body: t.almanac.rules.tradeBody },
    {
      title: t.almanac.rules.roadAndDistanceTitle,
      body: t.almanac.rules.roadAndDistanceBody,
    },
    { title: t.almanac.rules.devAndBankTitle, body: t.almanac.rules.devAndBankBody },
    {
      title: t.almanac.rules.specialBuildTitle,
      body: t.almanac.rules.specialBuildBody,
    },
  ];

  // Edge-anchored right drawer (<=310px) so the 3D Catan island stays 100% visible!
  return (
    <aside className="wc-side-drawer wc-hud-interactive" aria-label={t.almanac.title}>
      <div className="wc-drawer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <BookOpen size={17} color="var(--wc-gold)" />
          <div style={{ minWidth: 0 }}>
            <div
              className="wc-serif"
              style={{
                fontSize: 13.5,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {t.almanac.title}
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
              {t.almanac.subtitle}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="wc-pill-btn"
          style={{ width: 28, height: 28, padding: 0, flexShrink: 0 }}
          onClick={() => {
            soundEngine.playUiTap();
            onClose();
          }}
          aria-label={t.almanac.closeAria}
        >
          <X size={14} />
        </button>
      </div>

      <div className="wc-drawer-body">
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 660,
            color: 'var(--wc-gold)',
            letterSpacing: '0.03em',
          }}
        >
          {t.almanac.buildingCostsHeading}
        </div>

        {BUILD_ITEMS.map(({ type, piece }) => {
          const info = t.buildables[type];
          const cost = BUILDING_COSTS[type];
          const costEntries = RESOURCE_ORDER.filter((r) => cost[r] > 0);
          return (
            <div
              key={type}
              style={{
                padding: '9px 10px',
                borderRadius: 13,
                background: 'var(--wc-surface)',
                border: '0.5px solid var(--wc-border)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PieceSilhouetteIcon
                    piece={piece}
                    size={16}
                    color="var(--wc-gold)"
                  />
                  <span style={{ fontSize: 12.5, fontWeight: 660 }}>
                    {info.loreName}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    padding: '1.5px 6px',
                    borderRadius: 999,
                    background: 'var(--wc-gold-muted)',
                    color: 'var(--wc-gold-bright)',
                    fontWeight: 640,
                  }}
                >
                  {info.limitBadge}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 5,
                  marginTop: 6,
                }}
              >
                {costEntries.map((r: ResourceType) => (
                  <span
                    key={r}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3.5,
                      padding: '2px 7px 2px 4px',
                      borderRadius: 999,
                      background: RESOURCE_VISUALS[r].softTint,
                      border: '0.5px solid var(--wc-border-subtle)',
                      fontSize: 10.5,
                      fontWeight: 640,
                    }}
                  >
                    <ResourceIcon resource={r} size={14} />
                    <span>
                      {t.resources[r].shortName} ×{cost[r]}
                    </span>
                  </span>
                ))}
              </div>

              <div
                style={{
                  fontSize: 11,
                  color: 'var(--wc-text-secondary)',
                  marginTop: 5,
                  lineHeight: 1.42,
                }}
              >
                {info.description}
              </div>
            </div>
          );
        })}

        {/* 2d6 Probability Chart */}
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 660,
            color: 'var(--wc-gold)',
            marginTop: 4,
          }}
        >
          {t.almanac.diceProbabilityHeading}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
            gap: 4,
            textAlign: 'center',
          }}
        >
          {DICE_NUMBERS.map((n) => {
            const pct = ((DICE_WAYS[n] / 36) * 100).toFixed(1);
            const isRed = n === 6 || n === 8;
            const isSeven = n === 7;
            const pips = TOKEN_PIP_COUNT[n] ?? 0;
            return (
              <div
                key={n}
                className="wc-tabular"
                style={{
                  padding: '5px 2px',
                  borderRadius: 9,
                  background: isSeven
                    ? 'var(--wc-ice-bg)'
                    : isRed
                    ? 'var(--wc-danger-bg)'
                    : 'var(--wc-surface)',
                  border: '0.5px solid var(--wc-border-subtle)',
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 740,
                    color: isSeven
                      ? 'var(--wc-ice)'
                      : isRed
                      ? 'var(--wc-danger)'
                      : 'var(--wc-text)',
                  }}
                >
                  {n}
                </div>
                <div style={{ fontSize: 9, color: 'var(--wc-text-secondary)' }}>
                  {pct}%
                </div>
                <div
                  style={{
                    fontSize: 8,
                    color: isSeven
                      ? 'var(--wc-ice)'
                      : isRed
                      ? 'var(--wc-danger)'
                      : 'var(--wc-gold)',
                  }}
                >
                  {isSeven ? t.almanac.sevenNightKingTag : '•'.repeat(pips)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Rule Summaries */}
        {ruleSections.map((sec) => (
          <div
            key={sec.title}
            style={{
              padding: '8px 10px',
              borderRadius: 12,
              background: 'var(--wc-surface)',
              border: '0.5px solid var(--wc-border-subtle)',
            }}
          >
            <div style={{ fontSize: 11.5, fontWeight: 660, marginBottom: 3 }}>
              {sec.title}
            </div>
            <div
              style={{
                fontSize: 11,
                color: 'var(--wc-text-secondary)',
                lineHeight: 1.44,
              }}
            >
              {sec.body}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
};
