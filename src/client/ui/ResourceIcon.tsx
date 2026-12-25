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

/** Muted natural-mineral Quiet Luxury resource palettes */
export const RESOURCE_VISUALS: Record<ResourceType, ResourceMeta> = {
  lumber: {
    labelZh: '心樹原木',
    shortZh: '木材',
    labelEn: 'Timber',
    terrainZh: '森林',
    bgStart: '#314437',
    bgEnd: '#19231c',
    rim: '#5c7c65',
    glyph: '#dde6df',
    accent: '#9ab3a0',
    softTint: 'rgba(92, 124, 101, 0.14)',
  },
  wool: {
    labelZh: '牧場羊毛',
    shortZh: '羊毛',
    labelEn: 'Fleece',
    terrainZh: '牧場',
    bgStart: '#545048',
    bgEnd: '#282622',
    rim: '#c9c1b2',
    glyph: '#f2efe9',
    accent: '#d8d0c2',
    softTint: 'rgba(201, 193, 178, 0.14)',
  },
  grain: {
    labelZh: '河灣麥穗',
    shortZh: '麥糧',
    labelEn: 'Grain',
    terrainZh: '麥田',
    bgStart: '#63502b',
    bgEnd: '#2d2413',
    rim: '#c29b52',
    glyph: '#f3ead4',
    accent: '#d9be83',
    softTint: 'rgba(194, 155, 82, 0.14)',
  },
  brick: {
    labelZh: '窯燒紅磚',
    shortZh: '紅磚',
    labelEn: 'Brick',
    terrainZh: '丘陵',
    bgStart: '#5d372b',
    bgEnd: '#2a1813',
    rim: '#a65d46',
    glyph: '#eee2dc',
    accent: '#c98e79',
    softTint: 'rgba(166, 93, 70, 0.14)',
  },
  ore: {
    labelZh: '黑曜鐵礦',
    shortZh: '礦石',
    labelEn: 'Ore',
    terrainZh: '山脈',
    bgStart: '#34404d',
    bgEnd: '#181e26',
    rim: '#6b7f94',
    glyph: '#e1e7ee',
    accent: '#9eb0c4',
    softTint: 'rgba(107, 127, 148, 0.15)',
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
  switch (resource) {
    case 'lumber':
      // Northern Pine / Weirwood Canopy & Cut Timber Trunk
      return (
        <g>
          <polygon points="24,11 13,24 18,24 11,34 37,34 30,24 35,24" fill={glyph} />
          <rect x="21.5" y="34" width="5" height="7" rx="1" fill={accent} />
          {/* Cut timber log cross-section */}
          <rect x="14" y="38.5" width="20" height="4.5" rx="2.2" fill={glyph} opacity="0.9" />
        </g>
      );

    case 'wool':
      // Sculpted Fluffy Fleece Cloud & Ram Horns
      return (
        <g>
          <path
            d="M15 29 C12 29, 11 24, 14 22 C13 18, 18 15, 22 17 C25 14, 31 15, 32 19 C36 19, 38 24, 35 27 C37 31, 33 35, 29 34 C26 37, 20 37, 18 33 C15 34, 13 31, 15 29 Z"
            fill={glyph}
          />
          {/* Curved Golden Horns */}
          <path
            d="M16 21 C12 18, 10 22, 12 25 M32 21 C36 18, 38 22, 36 25"
            fill="none"
            stroke={accent}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="22" cy="25" r="1.1" fill="#1e293b" />
          <circle cx="26.5" cy="25" r="1.1" fill="#1e293b" />
        </g>
      );

    case 'grain':
      // Braided Golden Wheat Ear Sheaf
      return (
        <g>
          <path
            d="M24 39 L24 13 M24 13 L21 9 M24 13 L27 9"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {[17, 23, 29, 34].map((y) => (
            <g key={y}>
              <ellipse
                cx="20"
                cy={y}
                rx="3.6"
                ry="2.1"
                transform={`rotate(-32 20 ${y})`}
                fill={glyph}
              />
              <ellipse
                cx="28"
                cy={y}
                rx="3.6"
                ry="2.1"
                transform={`rotate(32 28 ${y})`}
                fill={glyph}
              />
            </g>
          ))}
        </g>
      );

    case 'brick':
      // Three-Course Beveled Kiln Brick Pyramid
      return (
        <g>
          <rect x="17.5" y="14" width="13" height="6.2" rx="1.3" fill={glyph} />
          <rect x="11.5" y="22.2" width="12" height="6.2" rx="1.3" fill={accent} />
          <rect x="25.5" y="22.2" width="11" height="6.2" rx="1.3" fill={glyph} />
          <rect x="13" y="30.4" width="10.5" height="6.2" rx="1.3" fill={glyph} />
          <rect x="25.5" y="30.4" width="10" height="6.2" rx="1.3" fill={accent} />
        </g>
      );

    case 'ore':
      // Faceted Dragonglass & Casterly Iron Crystal Cluster
      return (
        <g>
          <polygon points="24,10 31,21 28,37 20,37 17,21" fill={glyph} />
          <polygon points="24,10 31,21 28,37 24,37" fill={accent} opacity="0.65" />
          <polygon points="15,19 20,25 19,37 12,35" fill={accent} opacity="0.88" />
          <polygon points="33,18 37,26 35,36 29,37" fill={glyph} opacity="0.85" />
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
        r="22"
        fill={`url(#${gradId})`}
        stroke={meta.rim}
        strokeWidth="1.5"
        strokeOpacity="0.88"
      />
      <circle
        cx="24"
        cy="24"
        r="18.6"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.16"
        strokeWidth="0.7"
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
      <circle cx="24" cy="24" r="22" fill="#212630" stroke="#c2a36b" strokeWidth="1.6" />
      {/* Braavosi Maritime Anchor */}
      <circle cx="24" cy="14.5" r="3" stroke="#e3d2ab" strokeWidth="1.9" />
      <path
        d="M24 17.5 L24 35 M18 22 L30 22 M15 29 C15 34.5, 33 34.5, 33 29"
        stroke="#e3d2ab"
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
  switch (piece) {
    case 'road':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 17.5 L17.5 4 L20 6.5 L6.5 20 Z"
            fill={color}
            opacity="0.92"
          />
          <path
            d="M8.5 13 L13 8.5"
            stroke="#0f172a"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'settlement':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 11.5 L12 4.5 L20 11.5 V19.5 H14.2 V14.5 H9.8 V19.5 H4 Z"
            fill={color}
          />
        </svg>
      );
    case 'city':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3 20 V11 L7 8 L11 11 V7 L14.5 3.5 L18 7 V12 H21 V20 Z"
            fill={color}
          />
        </svg>
      );
    case 'dev':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="5"
            y="3"
            width="14"
            height="18"
            rx="2.5"
            stroke={color}
            strokeWidth="1.8"
            fill={color}
            fillOpacity="0.16"
          />
          <polygon points="12,7.2 13.5,10.5 17,11 14.4,13.4 15,16.8 12,15.1 9,16.8 9.6,13.4 7,11 10.5,10.5" fill={color} />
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
