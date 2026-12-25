import React from 'react';

export interface IronThroneEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Minimalist Liquid-Glass Iron Throne SVG Emblem
 * 9 symmetrical tapered geometric sword blades fanning upward over a clean
 * stepped architectural seat with frosted crystal translucency & specular rims.
 */
export const IronThroneEmblem: React.FC<IronThroneEmblemProps> = ({
  size = 54,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');

  const blades: Array<{ angle: number; height: number; width: number; opacity: number }> = [
    { angle: -34, height: 30, width: 3.1, opacity: 0.42 },
    { angle: -25, height: 35, width: 3.3, opacity: 0.56 },
    { angle: -16, height: 40, width: 3.6, opacity: 0.72 },
    { angle: -8, height: 44, width: 3.8, opacity: 0.86 },
    { angle: 0, height: 48, width: 4.3, opacity: 0.98 },
    { angle: 8, height: 44, width: 3.8, opacity: 0.86 },
    { angle: 16, height: 40, width: 3.6, opacity: 0.72 },
    { angle: 25, height: 35, width: 3.3, opacity: 0.56 },
    { angle: 34, height: 30, width: 3.1, opacity: 0.42 },
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`blade-fill-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.62" />
          <stop offset="48%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.34" />
        </linearGradient>

        <linearGradient id={`blade-edge-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.96" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.22" />
        </linearGradient>

        <linearGradient id={`seat-glass-${uid}`} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.46" />
          <stop offset="55%" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.28" />
        </linearGradient>

        <radialGradient id={`halo-${uid}`} cx="50%" cy="44%" r="48%">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.24" />
          <stop offset="65%" stopColor="#7dd3fc" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Subtle crystalline backlit halo */}
      <circle cx="40" cy="38" r="34" fill={`url(#halo-${uid})`} />

      {/* 9 Symmetrical Frosted-Glass Sword Blades */}
      <g transform="translate(40, 56)">
        {blades.map((b, idx) => {
          const hw = b.width / 2;
          const tipY = -b.height;
          const shoulderY = -b.height + 7.5;
          return (
            <g
              key={idx}
              transform={`rotate(${b.angle})`}
              opacity={b.opacity}
            >
              {/* Tapered Crystal Blade */}
              <polygon
                points={`0,${tipY} ${hw},${shoulderY} ${hw * 0.82},0 ${-hw * 0.82},0 ${-hw},${shoulderY}`}
                fill={`url(#blade-fill-${uid})`}
                stroke={`url(#blade-edge-${uid})`}
                strokeWidth="0.75"
                strokeLinejoin="round"
              />
              {/* Razor-thin central fuller specular spine */}
              <line
                x1="0"
                y1={tipY + 2}
                x2="0"
                y2={-3}
                stroke="currentColor"
                strokeOpacity="0.52"
                strokeWidth="0.6"
              />
              {/* Minimal crossguard accent */}
              <line
                x1={-hw * 1.45}
                y1={-4}
                x2={hw * 1.45}
                y2={-4}
                stroke="currentColor"
                strokeOpacity="0.38"
                strokeWidth="0.8"
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </g>

      {/* Clean Stepped Architectural Frosted-Glass Throne Seat & Armrests */}
      <path
        d="M23 50 L27 46 H53 L57 50 L54 57 H26 Z"
        fill={`url(#seat-glass-${uid})`}
        stroke={`url(#blade-edge-${uid})`}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Armrest specular rim */}
      <line
        x1="27"
        y1="46.4"
        x2="53"
        y2="46.4"
        stroke="currentColor"
        strokeOpacity="0.78"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Upper & Lower Architectural Dais Steps */}
      <rect
        x="23"
        y="58.5"
        width="34"
        height="4.4"
        rx="1.6"
        fill={`url(#seat-glass-${uid})`}
        stroke={`url(#blade-edge-${uid})`}
        strokeWidth="0.75"
      />
      <rect
        x="17.5"
        y="64.5"
        width="45"
        height="4.8"
        rx="2"
        fill={`url(#seat-glass-${uid})`}
        stroke={`url(#blade-edge-${uid})`}
        strokeWidth="0.75"
      />
    </svg>
  );
};
