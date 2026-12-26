import React from 'react';
import type { HouseId } from '../../shared/types';

export type AnyHouseId = HouseId | 'martell' | 'arryn';

export interface HouseSigilProps {
  house: AnyHouseId;
  size?: number;
  variant?: 'medallion' | 'shield' | 'watercolor' | 'glyph';
  className?: string;
}

export interface HousePalette {
  bgStart: string;
  bgEnd: string;
  rim: string;
  crest: string;
  accent: string;
  accentBar: string;
  watercolorCrest: string;
  watercolorAccent: string;
}

/** Fine-jewelry heritage enamel & sunlit hand-inked watercolor palettes (Plates 1–2) */
export const HOUSE_SIGIL_PALETTES: Record<AnyHouseId, HousePalette> = {
  stark: {
    bgStart: '#e5e9ee',
    bgEnd: '#cbd2dc',
    rim: '#7c8a9a',
    crest: '#465260',
    accent: '#2c3642',
    accentBar: '#758599',
    watercolorCrest: '#6e7c8c',
    watercolorAccent: '#394654',
  },
  lannister: {
    bgStart: '#8c282b',
    bgEnd: '#5c1719',
    rim: '#c7a162',
    crest: '#e7c676',
    accent: '#f5e1a8',
    accentBar: '#9f3b38',
    watercolorCrest: '#c69a46',
    watercolorAccent: '#8e2c2b',
  },
  targaryen: {
    bgStart: '#2d242a',
    bgEnd: '#171115',
    rim: '#b04848',
    crest: '#c64b4b',
    accent: '#e28880',
    accentBar: '#9e3537',
    watercolorCrest: '#9e2e2f',
    watercolorAccent: '#5a1a1d',
  },
  baratheon: {
    bgStart: '#d8b76c',
    bgEnd: '#b38d42',
    rim: '#7a5c28',
    crest: '#292117',
    accent: '#f2dfb0',
    accentBar: '#b68d40',
    watercolorCrest: '#b68c44',
    watercolorAccent: '#5e431a',
  },
  tyrell: {
    bgStart: '#497351',
    bgEnd: '#2e5136',
    rim: '#c5ab68',
    crest: '#e2c572',
    accent: '#f2e0a8',
    accentBar: '#4c7c56',
    watercolorCrest: '#769a5c',
    watercolorAccent: '#c4a652',
  },
  greyjoy: {
    bgStart: '#2c4a5c',
    bgEnd: '#192f3d',
    rim: '#87a6b6',
    crest: '#d6b672',
    accent: '#a9c5d4',
    accentBar: '#4b738a',
    watercolorCrest: '#547387',
    watercolorAccent: '#2f4959',
  },
  martell: {
    bgStart: '#b85c34',
    bgEnd: '#7d381c',
    rim: '#d4ab66',
    crest: '#ebb968',
    accent: '#f7d99c',
    accentBar: '#b95b34',
    watercolorCrest: '#c86a3a',
    watercolorAccent: '#d9a44a',
  },
  arryn: {
    bgStart: '#3d638a',
    bgEnd: '#244161',
    rim: '#a9bed6',
    crest: '#f3f7fb',
    accent: '#b4cbe2',
    accentBar: '#4d77a3',
    watercolorCrest: '#4f769c',
    watercolorAccent: '#2e4e6e',
  },
};

const renderCrestGlyph = (house: AnyHouseId, crest: string, accent: string) => {
  switch (house) {
    case 'stark':
      // Angular Heraldic Direwolf Profile with Jagged Winter Ruff
      return (
        <g>
          <path
            d="M14 44 L19 37 L15 34 L22 29 L18 25 L26 22 L28 13 L34 19 L42 18 L51 22 L49 26 L43 27 L48 30 L45 33 L37 32 L39 40 L34 48 L24 49 L26 42 L19 45 Z"
            fill={crest}
          />
          <path
            d="M25 29 L32 26 M23 35 L31 32 M27 40 L33 37"
            stroke="#1e293b"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <polygon points="37,23 41,22.5 39.2,25" fill={accent} />
        </g>
      );

    case 'lannister':
      // Rampant Golden Lion with Layered Flame Mane & Raised Claws
      return (
        <g>
          <path
            d="M22 45 C14 43, 13 31, 19 25 C21 23, 18 19, 15 21"
            fill="none"
            stroke={crest}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="15.5" cy="20.5" r="2.4" fill={accent} />
          <path
            d="M32 13 L36 16 L41 15 L40 20 L45 22 L41 26 L48 23 L50 26 L43 31 L39 30 L41 37 L46 43 L42 46 L36 41 L32 42 L29 49 L24 49 L26 40 L25 32 L22 28 L26 23 L24 18 L29 17 Z"
            fill={crest}
          />
          <path d="M43 17 L49 14 L48 19 Z" fill={accent} />
          <path
            d="M31 21 L35 20 M29 26 L34 25"
            stroke="#7f1d1d"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      );

    case 'targaryen':
      // Three-Headed Dragon Circular Valyrian Crest
      return (
        <g>
          <circle
            cx="32"
            cy="32"
            r="19.5"
            fill="none"
            stroke={crest}
            strokeWidth="1.8"
            strokeDasharray="6 3"
            opacity="0.78"
          />
          <path
            d="M32 31 L14 21 C15 27, 13 32, 16 37 C19 34, 22 35, 24 39 C26 36, 29 36, 32 38 C35 36, 38 36, 40 39 C42 35, 45 34, 48 37 C51 32, 49 27, 50 21 Z"
            fill={crest}
          />
          <path
            d="M32 34 L32 13 M32 13 L29 17 L32 16 L35 17 Z"
            stroke={accent}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M30 33 C25 27, 23 20, 19 16 L24 17 L21 21"
            fill="none"
            stroke={crest}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M34 33 C39 27, 41 20, 45 16 L40 17 L43 21"
            fill="none"
            stroke={crest}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M32 37 L29 46 L32 51 L35 46 Z" fill={crest} />
        </g>
      );

    case 'baratheon':
      // Crowned Black Stag with Sweeping 8-Point Antlers
      return (
        <g>
          <path d="M27 16 L28.5 11.5 L32 14.5 L35.5 11.5 L37 16 Z" fill={crest} />
          <path
            d="M29 25 C22 24, 16 19, 15 13 M19 21 L18 15 M23 23 L23 17 M35 25 C42 24, 48 19, 49 13 M45 21 L46 15 M41 23 L41 17"
            fill="none"
            stroke={crest}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M28 24 L22 25 L26 29 L28 37 L32 42 L36 37 L38 29 L42 25 L36 24 L32 26 Z"
            fill={crest}
          />
          <path d="M28 40 L25 50 L39 50 L36 40 L32 44 Z" fill={crest} />
          <circle cx="29.6" cy="31" r="1.15" fill={accent} />
          <circle cx="34.4" cy="31" r="1.15" fill={accent} />
        </g>
      );

    case 'tyrell':
      // Radial Highgarden Golden Rose
      return (
        <g transform="translate(32,32)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <g key={`outer-${deg}`} transform={`rotate(${deg})`}>
              <polygon points="0,-21 -3.5,-14 3.5,-14" fill={accent} opacity="0.88" />
              <path
                d="M -7.5 -9 C -10 -17, 10 -17, 7.5 -9 C 6 -4, -6 -4, -7.5 -9 Z"
                fill={crest}
                stroke="#064e3b"
                strokeWidth="1"
              />
            </g>
          ))}
          {[36, 108, 180, 252, 324].map((deg) => (
            <g key={`inner-${deg}`} transform={`rotate(${deg})`}>
              <path
                d="M -4.8 -5 C -6.5 -11.5, 6.5 -11.5, 4.8 -5 C 3.5 -2, -3.5 -2, -4.8 -5 Z"
                fill={accent}
                stroke="#065f46"
                strokeWidth="0.9"
              />
            </g>
          ))}
          <circle cx="0" cy="0" r="4.2" fill={crest} stroke="#064e3b" strokeWidth="1" />
          <circle cx="0" cy="0" r="1.7" fill="#064e3b" />
        </g>
      );

    case 'greyjoy':
      // Inverted Golden Kraken with Spearhead Mantle & 8 Curling Tentacles
      return (
        <g>
          <path
            d="M29 31 C24 25, 17 26, 15 19 C14 15, 18 13, 20 16
               M35 31 C40 25, 47 26, 49 19 C50 15, 46 13, 44 16
               M30 29 C26 21, 24 15, 27 12
               M34 29 C38 21, 40 15, 37 12
               M28 34 C20 33, 14 36, 15 42 C16 45, 20 44, 20 41
               M36 34 C44 33, 50 36, 49 42 C48 45, 44 44, 44 41
               M29 37 C23 41, 21 47, 25 49
               M35 37 C41 41, 43 47, 39 49"
            fill="none"
            stroke={crest}
            strokeWidth="2.35"
            strokeLinecap="round"
          />
          <path d="M27 31 L32 27 L37 31 L35 42 L32 50 L29 42 Z" fill={crest} />
          <circle cx="30" cy="34.5" r="1.15" fill="#061019" />
          <circle cx="34" cy="34.5" r="1.15" fill="#061019" />
        </g>
      );

    case 'martell':
      // Dornish Blazing Sun Pierced Diagonally by a Golden Spear
      return (
        <g>
          <g transform="translate(32,32)">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => (
              <polygon
                key={`ray-${deg}`}
                points={idx % 2 === 0 ? '0,-20 -3,-11 3,-11' : '0,-17 -2.2,-11 2.2,-11'}
                fill={idx % 2 === 0 ? crest : accent}
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx="0" cy="0" r="10.5" fill="#dc2626" stroke={crest} strokeWidth="2.1" />
          </g>
          {/* Piercing Golden Dornish Spear */}
          <line
            x1="15"
            y1="49"
            x2="47"
            y2="17"
            stroke={accent}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <polygon points="51,13 42,16.5 47.5,22" fill={crest} />
          <line
            x1="40.5"
            y1="19.5"
            x2="44.5"
            y2="23.5"
            stroke={crest}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      );

    case 'arryn':
      // Eyrie Upward Crescent Moon & Soaring Falcon
      return (
        <g>
          {/* Silver Crescent Moon */}
          <path
            d="M17 24 C14 36, 22 48, 34 48 C43 48, 50 40, 48 27 C46 36, 39 41, 32 41 C24 41, 18 34, 17 24 Z"
            fill={crest}
          />
          {/* Soaring Falcon Ascending Between Moon Horns */}
          <path
            d="M32 14 L35 18 L47 16 L41 25 L35 26 L37 33 L32 30 L27 33 L29 26 L23 25 L17 16 L29 18 Z"
            fill={crest}
          />
          <circle cx="32" cy="19" r="1.2" fill={accent} />
        </g>
      );
  }
};

export const HouseSigil: React.FC<HouseSigilProps> = ({
  house,
  size = 36,
  variant = 'medallion',
  className = '',
}) => {
  const palette = HOUSE_SIGIL_PALETTES[house] ?? HOUSE_SIGIL_PALETTES.stark;
  const gradId = `house-bg-${house}-${React.useId().replace(/:/g, '')}`;

  if (variant === 'glyph') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        {renderCrestGlyph(house, palette.crest, palette.accent)}
      </svg>
    );
  }

  if (variant === 'watercolor') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={`wc-house-sigil is-watercolor ${className}`}
        aria-label={house}
      >
        <g stroke="#3d2f20" strokeOpacity="0.46" strokeWidth="0.65">
          {renderCrestGlyph(house, palette.watercolorCrest, palette.watercolorAccent)}
        </g>
      </svg>
    );
  }

  if (variant === 'shield') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={`wc-house-sigil is-shield ${className}`}
        aria-label={house}
      >
        <defs>
          <linearGradient id={gradId} x1="18%" y1="6%" x2="84%" y2="96%">
            <stop offset="0%" stopColor={palette.bgStart} />
            <stop offset="100%" stopColor={palette.bgEnd} />
          </linearGradient>
        </defs>
        <path
          d="M11 8 H53 V30 C53 45, 42 54, 32 59 C22 54, 11 45, 11 30 Z"
          fill={`url(#${gradId})`}
          stroke={palette.rim}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 11.5 H49.5 V29.5 C49.5 42, 40 50, 32 54.6 C24 50, 14.5 42, 14.5 29.5 Z"
          fill="none"
          stroke="#fffbf2"
          strokeOpacity="0.34"
          strokeWidth="0.9"
        />
        <g transform="translate(32, 32) scale(0.76) translate(-32, -32)">
          {renderCrestGlyph(house, palette.crest, palette.accent)}
        </g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={`wc-house-sigil ${className}`}
      aria-label={house}
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor={palette.bgStart} />
          <stop offset="100%" stopColor={palette.bgEnd} />
        </radialGradient>
      </defs>

      <circle
        cx="32"
        cy="32"
        r="30"
        fill={`url(#${gradId})`}
        stroke={palette.rim}
        strokeWidth="1.65"
        strokeOpacity="0.82"
      />
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke={palette.rim}
        strokeOpacity="0.24"
        strokeWidth="0.75"
      />

      {renderCrestGlyph(house, palette.crest, palette.accent)}
    </svg>
  );
};
