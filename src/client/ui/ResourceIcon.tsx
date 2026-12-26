import React from 'react';
import type { DevCardType, HarborType, ResourceType } from '../../shared/types';

export interface ResourceMeta {
  labelZh: string;
  shortZh: string;
  labelEn: string;
  terrainZh: string;
  bgStart: string;
  bgEnd: string;
  rim: string;
  glyph: string;
  accent: string;
  softTint: string;
}

/** Hand-inked sunlit watercolor & mineral palettes matching Plates 1–3 */
export const RESOURCE_VISUALS: Record<ResourceType, ResourceMeta> = {
  lumber: {
    labelZh: '心樹原木',
    shortZh: '木材',
    labelEn: 'Timber',
    terrainZh: '森林',
    bgStart: '#dce8cf',
    bgEnd: '#b4cb9e',
    rim: '#6f8a58',
    glyph: '#5a3f28',
    accent: '#946b42',
    softTint: 'rgba(111, 138, 88, 0.18)',
  },
  wool: {
    labelZh: '牧場羊毛',
    shortZh: '羊毛',
    labelEn: 'Fleece',
    terrainZh: '牧場',
    bgStart: '#eef3dc',
    bgEnd: '#d5e0b8',
    rim: '#8c9c6b',
    glyph: '#faf6ec',
    accent: '#6a5b48',
    softTint: 'rgba(140, 156, 107, 0.18)',
  },
  grain: {
    labelZh: '河灣麥穗',
    shortZh: '麥糧',
    labelEn: 'Grain',
    terrainZh: '麥田',
    bgStart: '#f8ecc9',
    bgEnd: '#e6cb89',
    rim: '#b68c44',
    glyph: '#b8832c',
    accent: '#78551e',
    softTint: 'rgba(182, 140, 68, 0.2)',
  },
  brick: {
    labelZh: '窯燒紅磚',
    shortZh: '紅磚',
    labelEn: 'Brick',
    terrainZh: '丘陵',
    bgStart: '#f2d9c9',
    bgEnd: '#dfb296',
    rim: '#a65c42',
    glyph: '#b85a3a',
    accent: '#7a3520',
    softTint: 'rgba(166, 92, 66, 0.2)',
  },
  ore: {
    labelZh: '黑曜鐵礦',
    shortZh: '礦石',
    labelEn: 'Ore',
    terrainZh: '山脈',
    bgStart: '#e0e5ea',
    bgEnd: '#bec7d0',
    rim: '#6a7887',
    glyph: '#596675',
    accent: '#39434f',
    softTint: 'rgba(106, 120, 135, 0.2)',
  },
};

export const RESOURCE_ORDER: ResourceType[] = [
  'lumber',
  'brick',
  'wool',
  'grain',
  'ore',
];

export interface ResourceIconProps {
  resource: ResourceType;
  size?: number;
  variant?: 'medallion' | 'glyph';
  className?: string;
}

const renderResourceGlyph = (resource: ResourceType, glyph: string, accent: string) => {
  const ink = '#3a2b1d';
  switch (resource) {
    case 'lumber':
      // Stacked Hand-Inked Split Cedar Logs (matching Plate 3!)
      return (
        <g stroke={ink} strokeWidth="1.25" strokeLinejoin="round">
          <path d="M13 28 L27 17 C29 16, 33 18, 33 21 L19 32 Z" fill={accent} />
          <ellipse cx="16" cy="30" rx="3.4" ry="3.8" fill="#ebd6ad" />
          <path d="M19 33 L33 22 C35 21, 39 23, 39 26 L25 37 Z" fill={glyph} />
          <ellipse cx="22" cy="35" rx="3.5" ry="3.8" fill="#ebd6ad" />
          <path d="M18 22 L30 13 C32 12, 35 14, 35 17 L23 26 Z" fill="#a87c4f" />
          <ellipse cx="20.5" cy="24" rx="3.2" ry="3.5" fill="#f2e1bc" />
        </g>
      );

    case 'wool':
      // Hand-Inked Fluffy Cream Sheep Profile (matching Plate 3!)
      return (
        <g stroke={ink} strokeWidth="1.25" strokeLinejoin="round">
          <line x1="18" y1="31" x2="17" y2="37" strokeWidth="2" strokeLinecap="round" />
          <line x1="22" y1="31" x2="22" y2="37" strokeWidth="2" strokeLinecap="round" />
          <line x1="29" y1="31" x2="29" y2="37" strokeWidth="2" strokeLinecap="round" />
          <line x1="33" y1="31" x2="34" y2="37" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M15 27 C12 26, 12 20, 16 19 C17 15, 23 14, 26 17 C29 15, 34 17, 34 21 C38 22, 38 27, 34 29 C34 32, 29 33, 26 31 C22 33, 17 32, 15 27 Z"
            fill={glyph}
          />
          <ellipse cx="14.5" cy="23.5" rx="4.2" ry="3.1" fill="#e8dcc8" />
          <circle cx="13.5" cy="23" r="0.9" fill={ink} stroke="none" />
        </g>
      );

    case 'grain':
      // Hand-Inked Golden Wheat Sheaf (matching Plate 3!)
      return (
        <g stroke={ink} strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 38 L24 14 M24 38 L17 16 M24 38 L31 16" fill="none" stroke={accent} strokeWidth="1.6" />
          {[16, 21, 26].map((y) => (
            <g key={y}>
              <ellipse cx="20.5" cy={y} rx="3.4" ry="1.9" transform={`rotate(-32 20.5 ${y})`} fill="#e3b655" />
              <ellipse cx="27.5" cy={y} rx="3.4" ry="1.9" transform={`rotate(32 27.5 ${y})`} fill="#d9a53c" />
            </g>
          ))}
          <ellipse cx="24" cy="13" rx="2.4" ry="3.4" fill="#ecc465" />
          <path d="M19 31 Q24 33 29 31" fill="none" stroke="#8a5a26" strokeWidth="2.2" />
        </g>
      );

    case 'brick':
      // Hand-Inked Kiln Terracotta Brick Stack (matching Plate 3!)
      return (
        <g stroke={ink} strokeWidth="1.2" strokeLinejoin="round">
          <polygon points="14,24 24,19 35,24 25,29" fill="#d97b58" />
          <polygon points="14,24 25,29 25,35 14,30" fill={glyph} />
          <polygon points="25,29 35,24 35,30 25,35" fill="#9a462b" />
          <polygon points="16,18 26,13 35,17.5 25,22.5" fill="#e38d6b" />
          <polygon points="16,18 25,22.5 25,27 16,22.5" fill="#c46240" />
          <polygon points="25,22.5 35,17.5 35,22 25,27" fill={accent} />
        </g>
      );

    case 'ore':
      // Hand-Inked Faceted Slate Iron Crag Cluster (matching Plate 3!)
      return (
        <g stroke={ink} strokeWidth="1.25" strokeLinejoin="round">
          <polygon points="24,12 32,19 30,34 18,34 16,20" fill="#7c8a98" />
          <polygon points="24,12 32,19 30,34 24,34" fill={glyph} />
          <polygon points="24,12 16,20 22,22" fill="#b4bec8" />
          <polygon points="11,26 18,22 20,35 12,35" fill="#6b7885" />
          <polygon points="30,22 37,26 35,35 28,35" fill={accent} />
        </g>
      );
  }
};

export const ResourceIcon: React.FC<ResourceIconProps> = ({
  resource,
  size = 24,
  variant = 'medallion',
  className = '',
}) => {
  const meta = RESOURCE_VISUALS[resource];
  const gradId = `res-bg-${resource}-${React.useId().replace(/:/g, '')}`;

  if (variant === 'glyph') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        {renderResourceGlyph(resource, meta.glyph, meta.accent)}
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`wc-resource-icon ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="32%" cy="26%" r="74%">
          <stop offset="0%" stopColor={meta.bgStart} />
          <stop offset="100%" stopColor={meta.bgEnd} />
        </radialGradient>
      </defs>
      <circle
        cx="24"
        cy="24"
        r="21.5"
        fill={`url(#${gradId})`}
        stroke={meta.rim}
        strokeWidth="1.6"
      />
      <circle
        cx="24"
        cy="24"
        r="19.2"
        fill="none"
        stroke="#fffbf2"
        strokeOpacity="0.62"
        strokeWidth="0.9"
      />
      {renderResourceGlyph(resource, meta.glyph, meta.accent)}
    </svg>
  );
};

export const HarborBadgeIcon: React.FC<{ harbor: HarborType; size?: number }> = ({
  harbor,
  size = 26,
}) => {
  if (harbor !== 'generic') {
    return <ResourceIcon resource={harbor} size={size} />;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21.5" fill="#efe6d2" stroke="#8b6734" strokeWidth="1.7" />
      <circle cx="24" cy="24" r="18.6" fill="none" stroke="#c7a162" strokeWidth="0.9" />
      {/* Braavosi Maritime Anchor */}
      <circle cx="24" cy="14.5" r="3" stroke="#3a2b1d" strokeWidth="2" />
      <path
        d="M24 17.5 L24 35 M18 22 L30 22 M15 29 C15 34.5, 33 34.5, 33 29"
        stroke="#3a2b1d"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const PieceSilhouetteIcon: React.FC<{
  piece: 'road' | 'settlement' | 'city' | 'dev';
  size?: number;
  color?: string;
}> = ({ piece, size = 18, color = 'currentColor' }) => {
  const ink = '#3a2b1d';
  switch (piece) {
    case 'road':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.2 16.5 L16.2 4.8 L19.8 7.5 L7.8 19.2 Z"
            fill="#d9be8d"
            stroke={ink}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path d="M8.5 14.2 L15 7.9" stroke="#8b6734" strokeWidth="1.15" strokeLinecap="round" />
        </svg>
      );
    case 'settlement':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.2 11.4 L12 4.6 L19.8 11.4 V19.2 H4.2 Z"
            fill="#dfc496"
            stroke={ink}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path d="M3.2 11.8 L12 4.2 L20.8 11.8" stroke="#8b6734" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="9.9" y="13.4" width="4.2" height="5.8" rx="0.6" fill="#7c5630" stroke={ink} strokeWidth="0.9" />
        </svg>
      );
    case 'city':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.5 19.6 V10.8 L7.2 8.2 L10.8 10.8 V7.2 L14.5 4.2 L18.2 7.2 V11.6 H20.5 V19.6 Z"
            fill="#d6bf96"
            stroke={ink}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect x="13" y="13.8" width="3" height="5.8" rx="0.5" fill="#7c5630" stroke={ink} strokeWidth="0.85" />
          <rect x="6" y="13" width="2.4" height="2.6" rx="0.4" fill="#6b563c" />
        </svg>
      );
    case 'dev':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="5.2"
            y="3.2"
            width="13.6"
            height="17.6"
            rx="2.4"
            fill="#f5ecd8"
            stroke={ink}
            strokeWidth="1.3"
          />
          <rect
            x="7.4"
            y="5.4"
            width="9.2"
            height="13.2"
            rx="1.2"
            fill="none"
            stroke="#b58d4e"
            strokeWidth="0.9"
          />
          <circle cx="12" cy="12" r="2.6" fill={color === 'currentColor' ? '#b58d4e' : color} opacity="0.82" />
        </svg>
      );
  }
};

export const DevCardCrestIcon: React.FC<{
  type: DevCardType;
  size?: number;
}> = ({ type, size = 32 }) => {
  switch (type) {
    case 'knight':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="21" fill="#221c24" stroke="#a66262" strokeWidth="1.6" />
          <path
            d="M24 10 L27 13 V27 L31 27 V30 H26 V37 H22 V30 H17 V27 L21 27 V13 Z"
            fill="#dec2be"
          />
        </svg>
      );
    case 'road_building':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="21" fill="#1a2620" stroke="#648670" strokeWidth="1.6" />
          <path
            d="M13 35 L20 13 H28 L35 35 Z"
            fill="#9db8a6"
            fillOpacity="0.24"
            stroke="#b7cbbd"
            strokeWidth="1.7"
          />
          <path d="M24 16 V33" stroke="#e2ece5" strokeWidth="1.8" strokeDasharray="3 3" />
        </svg>
      );
    case 'year_of_plenty':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="21" fill="#292216" stroke="#c29b52" strokeWidth="1.6" />
          <path
            d="M14 28 C14 19, 25 14, 34 15 C31 23, 27 33, 18 33 C15 33, 14 31, 14 28 Z"
            fill="#d9be83"
          />
          <circle cx="17" cy="29" r="2.8" fill="#efe3c4" />
          <circle cx="22" cy="31" r="2.4" fill="#e2cb98" />
        </svg>
      );
    case 'monopoly':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="21" fill="#1e222e" stroke="#8590a8" strokeWidth="1.6" />
          <path
            d="M24 12 V36 M15 17 H33 M15 17 L11 26 H19 Z M33 17 L29 26 H37 Z"
            stroke="#d8dfe8"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'victory_point':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="21" fill="#2a2316" stroke="#cbb074" strokeWidth="1.6" />
          <path
            d="M13 31 L16 18 L21 24 L24 15 L27 24 L32 18 L35 31 Z"
            fill="#e3cfa0"
          />
          <rect x="13" y="32.5" width="22" height="2.8" rx="1.2" fill="#c9ab6b" />
        </svg>
      );
  }
};
