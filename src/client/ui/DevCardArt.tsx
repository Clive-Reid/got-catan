import React, { useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import type { DevCardType, VpCardId } from '../../shared/types';
import { getDevCardVariant } from './cardArtwork';
import { IronThroneEmblem } from './IronThroneEmblem';

export interface TarotCardPalette {
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  foil: string;
  foilLight: string;
  accent: string;
  sealBg: string;
}

const CARD_PALETTES: Record<DevCardType, TarotCardPalette> = {
  knight: {
    bgStart: '#232936',
    bgMid: '#151923',
    bgEnd: '#0b0e15',
    foil: '#b8c4d4',
    foilLight: '#e8eef5',
    accent: '#c4716d',
    sealBg: '#4c1d21',
  },
  road_building: {
    bgStart: '#312617',
    bgMid: '#1e170e',
    bgEnd: '#100c07',
    foil: '#cfa864',
    foilLight: '#f0dab0',
    accent: '#90b38e',
    sealBg: '#473415',
  },
  year_of_plenty: {
    bgStart: '#183026',
    bgMid: '#0f1f18',
    bgEnd: '#08120e',
    foil: '#d4b872',
    foilLight: '#f2e3b8',
    accent: '#7bbd95',
    sealBg: '#1c402c',
  },
  monopoly: {
    bgStart: '#19263e',
    bgMid: '#10192b',
    bgEnd: '#080d18',
    foil: '#9ab6da',
    foilLight: '#e0ecfa',
    accent: '#d6b676',
    sealBg: '#1e3354',
  },
  victory_point: {
    bgStart: '#3a2e1c',
    bgMid: '#241c11',
    bgEnd: '#140f09',
    foil: '#e0bf78',
    foilLight: '#f9e9c2',
    accent: '#d45b57',
    sealBg: '#7f1d1d',
  },
};

/** Bespoke Engraved Collector Tarot SVG Illustration for every Dev Card & all 5 VP Relics */
export const DevCardEngravingSvg: React.FC<{
  type: DevCardType;
  vpCardId?: VpCardId;
  size?: number;
}> = ({ type, vpCardId, size = 104 }) => {
  const pal = CARD_PALETTES[type];
  const uid = React.useId().replace(/:/g, '');

  const renderArtwork = () => {
    if (type === 'knight') {
      // Crossed Valyrian Steel Blades + Night's Watch / Kingsguard Visored Greathelm
      return (
        <g>
          {/* Northern Star Aura */}
          <path
            d="M52 10 L54.5 23 L67 25.5 L54.5 28 L52 41 L49.5 28 L37 25.5 L49.5 23 Z"
            fill={pal.foilLight}
            opacity="0.22"
          />
          {/* Crossed Valyrian Longswords */}
          <g stroke={pal.foilLight} strokeWidth="2.1" strokeLinecap="round">
            <line x1="20" y1="86" x2="84" y2="20" />
            <line x1="84" y1="86" x2="20" y2="20" />
          </g>
          {/* Sword Crossguards & Pommels */}
          <g stroke={pal.foil} strokeWidth="2.4" strokeLinecap="round">
            <line x1="23" y1="73" x2="33" y2="83" />
            <line x1="81" y1="73" x2="71" y2="83" />
          </g>
          <circle cx="19" cy="87" r="2.8" fill={pal.accent} />
          <circle cx="85" cy="87" r="2.8" fill={pal.accent} />
          {/* Sculpted Kingsguard Greathelm */}
          <path
            d="M52 24 C39 24, 34 34, 34 48 L36 69 L52 78 L68 69 L70 48 C70 34, 65 24, 52 24 Z"
            fill={`url(#art-grad-${uid})`}
            stroke={pal.foilLight}
            strokeWidth="1.6"
          />
          {/* Central Crest Ridge & T-Visor Slit */}
          <line x1="52" y1="24" x2="52" y2="77" stroke={pal.foil} strokeWidth="1.3" />
          <path
            d="M39 46 H65 M52 46 V68"
            stroke="#090c12"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Breath Perforations */}
          {[43, 47, 57, 61].map((x) => (
            <React.Fragment key={x}>
              <circle cx={x} cy="56" r="1.2" fill={pal.foil} opacity="0.7" />
              <circle cx={x} cy="62" r="1.2" fill={pal.foil} opacity="0.7" />
            </React.Fragment>
          ))}
        </g>
      );
    }

    if (type === 'road_building') {
      // Royal Kingsroad Decree Scroll + Golden Compass Rose + Winding Stone Arch Highway
      return (
        <g>
          {/* Compass Rose Halo */}
          <circle
            cx="52"
            cy="34"
            r="16"
            fill="none"
            stroke={pal.foil}
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.65"
          />
          <polygon
            points="52,14 55.5,30 70,34 55.5,38 52,54 48.5,38 34,34 48.5,30"
            fill={pal.foilLight}
            opacity="0.88"
          />
          {/* Perspective Winding Kingsroad Highway */}
          <path
            d="M22 86 C32 68, 43 60, 49 48 H55 C61 60, 72 68, 82 86 Z"
            fill={`url(#art-grad-${uid})`}
            stroke={pal.foil}
            strokeWidth="1.4"
          />
          {/* Paving Stone Courses & Centerline */}
          <path
            d="M52 50 V84"
            stroke={pal.foilLight}
            strokeWidth="1.5"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
          <path
            d="M36 68 H68 M29 78 H75"
            stroke={pal.foil}
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          {/* Twin Heraldic Waystone Pillars */}
          <rect x="20" y="54" width="6" height="18" rx="1.5" fill={pal.foil} opacity="0.75" />
          <rect x="78" y="54" width="6" height="18" rx="1.5" fill={pal.foil} opacity="0.75" />
        </g>
      );
    }

    if (type === 'year_of_plenty') {
      // Highgarden Golden Cornucopia + Braided Wheat Sheaves + Golden Rose Blossom
      return (
        <g>
          {/* Symmetrical Golden Wheat Ears */}
          {[-1, 1].map((dir) => (
            <g key={dir} transform={`translate(52,52) scale(${dir}, 1) translate(-52,-52)`}>
              <path
                d="M52 84 C44 68, 34 52, 26 26"
                fill="none"
                stroke={pal.foil}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              {[34, 44, 54, 64].map((y, idx) => (
                <ellipse
                  key={y}
                  cx={30 + idx * 4.5}
                  cy={y}
                  rx="4.6"
                  ry="2.2"
                  transform={`rotate(-36 ${30 + idx * 4.5} ${y})`}
                  fill={pal.foilLight}
                  opacity="0.86"
                />
              ))}
            </g>
          ))}
          {/* Central Highgarden Golden Rose Medallion */}
          <g transform="translate(52, 48)">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <path
                key={deg}
                d="M-6 -6 C-9 -17, 9 -17, 6 -6 Z"
                transform={`rotate(${deg})`}
                fill={`url(#art-grad-${uid})`}
                stroke={pal.foilLight}
                strokeWidth="1.1"
              />
            ))}
            <circle cx="0" cy="0" r="6.5" fill={pal.foilLight} />
            <circle cx="0" cy="0" r="3" fill={pal.bgMid} />
          </g>
          {/* Ribbon Tie */}
          <path
            d="M42 78 Q52 73 62 78"
            fill="none"
            stroke={pal.accent}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      );
    }

    if (type === 'monopoly') {
      // Braavosi Iron Bank Scales of Fortune + Faceted Gold Dragon Coin
      return (
        <g>
          {/* Central Pillar & Scales Beam */}
          <line x1="52" y1="22" x2="52" y2="82" stroke={pal.foilLight} strokeWidth="2.2" />
          <line x1="22" y1="36" x2="82" y2="36" stroke={pal.foilLight} strokeWidth="2" strokeLinecap="round" />
          <path d="M36 82 H68 L63 76 H41 Z" fill={pal.foil} />
          {/* Left & Right Suspended Scale Pans */}
          {[24, 80].map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="36" x2={cx - 10} y2="60" stroke={pal.foil} strokeWidth="1.1" />
              <line x1={cx} y1="36" x2={cx + 10} y2="60" stroke={pal.foil} strokeWidth="1.1" />
              <path
                d={`M${cx - 12} 60 Q${cx} 70 ${cx + 12} 60 Z`}
                fill={`url(#art-grad-${uid})`}
                stroke={pal.foilLight}
                strokeWidth="1.3"
              />
            </g>
          ))}
          {/* Radiant Faceted Braavosi Coin Crown */}
          <circle
            cx="52"
            cy="24"
            r="10"
            fill={pal.bgMid}
            stroke={pal.accent}
            strokeWidth="1.8"
          />
          <polygon points="52,17 56,24 52,31 48,24" fill={pal.accent} />
        </g>
      );
    }

    // VICTORY POINT RELICS — 5 Unique Individual Westeros Relics!
    switch (vpCardId) {
      case 'citadel_library':
        // Oldtown Citadel Spinning Golden Astrolabe Spheres & Grand Library Arch
        return (
          <g>
            <circle cx="52" cy="48" r="24" fill="none" stroke={pal.foil} strokeWidth="1.4" />
            <ellipse
              cx="52"
              cy="48"
              rx="24"
              ry="10"
              transform="rotate(-24 52 48)"
              fill="none"
              stroke={pal.foilLight}
              strokeWidth="1.5"
            />
            <ellipse
              cx="52"
              cy="48"
              rx="24"
              ry="10"
              transform="rotate(24 52 48)"
              fill="none"
              stroke={pal.foilLight}
              strokeWidth="1.5"
            />
            <circle cx="52" cy="48" r="7" fill={pal.foilLight} />
            <path d="M32 82 H72 M42 74 L52 68 L62 74" stroke={pal.foil} strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );

      case 'sept_of_baelor':
        // Great Sept of Baelor Seven-Pointed Crystalline Star & Gothic Dome Spires
        return (
          <g>
            <g transform="translate(52, 46)">
              {[0, 51.4, 102.8, 154.2, 205.7, 257.1, 308.5].map((deg, idx) => (
                <polygon
                  key={idx}
                  points="0,-28 4.5,-8 -4.5,-8"
                  transform={`rotate(${deg})`}
                  fill={idx % 2 === 0 ? pal.foilLight : pal.foil}
                  opacity="0.9"
                />
              ))}
              <circle cx="0" cy="0" r="10" fill={pal.bgMid} stroke={pal.foilLight} strokeWidth="1.6" />
              <circle cx="0" cy="0" r="4" fill={pal.foilLight} />
            </g>
            <path d="M26 82 C34 70, 70 70, 78 82 Z" fill={`url(#art-grad-${uid})`} stroke={pal.foil} strokeWidth="1.3" />
          </g>
        );

      case 'harrenhal_tourney':
        // Tourney of Harrenhal Laurel Wreath, Crossed Jousting Lances & Heraldic Banner
        return (
          <g>
            <path
              d="M26 76 C18 54, 24 30, 42 20 M78 76 C86 54, 80 30, 62 20"
              fill="none"
              stroke={pal.foil}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeDasharray="4 4"
            />
            <line x1="28" y1="80" x2="76" y2="22" stroke={pal.foilLight} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="76" y1="80" x2="28" y2="22" stroke={pal.foilLight} strokeWidth="2.2" strokeLinecap="round" />
            <path
              d="M42 36 H62 V58 L52 66 L42 58 Z"
              fill={`url(#art-grad-${uid})`}
              stroke={pal.foilLight}
              strokeWidth="1.6"
            />
            <polygon points="52,43 54.5,49 61,49.5 56,53.5 57.5,59.5 52,56 46.5,59.5 48,53.5 43,49.5 49.5,49" fill={pal.foilLight} />
          </g>
        );

      case 'valyrian_steel':
        // Ancestral Damascus Valyrian Steel Greatsword with Ruby Pommel
        return (
          <g>
            <circle cx="52" cy="48" r="26" fill="none" stroke={pal.foil} strokeOpacity="0.28" strokeWidth="1" />
            <polygon
              points="52,12 57,24 55.5,64 48.5,64 47,24"
              fill={`url(#art-grad-${uid})`}
              stroke={pal.foilLight}
              strokeWidth="1.5"
            />
            <path
              d="M52 16 V62"
              stroke={pal.foilLight}
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <path d="M34 64 Q52 60 70 64 Q52 68 34 64 Z" fill={pal.foilLight} />
            <rect x="49.5" y="66" width="5" height="12" rx="1.5" fill={pal.foil} />
            <circle cx="52" cy="82" r="4.8" fill={pal.accent} stroke={pal.foilLight} strokeWidth="1.4" />
          </g>
        );

      case 'iron_throne':
      default:
        // Radiant Sovereign Iron Throne Relic
        return (
          <g transform="translate(12, 10)">
            <IronThroneEmblem size={80} />
          </g>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 104 104"
      fill="none"
      style={{ color: pal.foilLight }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`art-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.foilLight} stopOpacity="0.42" />
          <stop offset="100%" stopColor={pal.foil} stopOpacity="0.14" />
        </linearGradient>
      </defs>
      {renderArtwork()}
    </svg>
  );
};

export interface TarotDevCardProps {
  type: DevCardType;
  vpCardId?: VpCardId;
  variantIndex?: number;
  title: string;
  flavorTitle?: string;
  subtitle: string;
  description: string;
  badgeText?: string;
  badgeVariant?: 'playable' | 'locked' | 'vp' | 'deck';
  actionLabel?: string;
  actionDisabled?: boolean;
  actionTooltip?: string;
  fanAngle?: number;
  fanLiftY?: number;
  isNewFlip?: boolean;
  customArtUrl?: string;
  onCardClick?: () => void;
  onAction?: () => void;
}

/**
 * Physical Sunlit Ivory-Vellum Collector Tarot Card (matching Plate 3!)
 * - Hand-painted non-repeating Westeros watercolor illustration framed inside an arched bronze window
 * - Bespoke localized Westeros flavor title directly beneath the watercolor illustration
 * - Live 3D perspective tilt on hover + soft parchment-gold foil sweep
 * - 3D Card-Flip Reveal (rotateY 180deg -> 0deg) showing embossed Iron Throne card back
 */
export const TarotDevCard: React.FC<TarotDevCardProps> = ({
  type,
  vpCardId,
  variantIndex = 0,
  title,
  flavorTitle,
  subtitle,
  description,
  badgeText,
  badgeVariant = 'deck',
  actionLabel,
  actionDisabled = false,
  actionTooltip,
  fanAngle = 0,
  fanLiftY = 0,
  isNewFlip = false,
  customArtUrl,
  onCardClick,
  onAction,
}) => {
  const [tilt, setTilt] = useState<{ rx: number; ry: number; hovering: boolean }>({
    rx: 0,
    ry: 0,
    hovering: false,
  });

  const artSrc =
    customArtUrl ?? getDevCardVariant(type, variantIndex, vpCardId).src;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -ny * 13,
      ry: nx * 15,
      hovering: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, hovering: false });
  };

  const transformStyle = tilt.hovering
    ? `translateY(-22px) rotate(0deg) scale(1.09) perspective(760px) rotateX(${tilt.rx.toFixed(
        1
      )}deg) rotateY(${tilt.ry.toFixed(1)}deg)`
    : `translateY(${fanLiftY}px) rotate(${fanAngle}deg) scale(1)`;

  return (
    <div
      className={`wc-tarot-slot ${tilt.hovering ? 'is-raised' : ''} ${
        onCardClick ? 'is-clickable' : ''
      }`}
      style={{ transform: transformStyle }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onCardClick}
    >
      <div className={`wc-tarot-flipper ${isNewFlip ? 'is-flipping' : ''}`}>
        {/* FRONT FACE — Sunlit Ivory-Vellum Double-Bronze Tarot Card (Plate 3) */}
        <div className="wc-tarot-card wc-tarot-front">
          {/* Inner Engraved Double Antique-Bronze Filigree Frame */}
          <div className="wc-tarot-filigree" aria-hidden="true" />

          {/* Subtle Warm Foil Sheen Sweep */}
          <div className="wc-tarot-foil-sheen" aria-hidden="true" />

          {/* Top Header: Centered Engraved Serif Title + Optional Status Seal */}
          <div className="wc-tarot-header-bar">
            <div className="wc-serif wc-tarot-title" title={title}>
              {title}
            </div>
            {badgeText && (
              <span className={`wc-tarot-seal is-${badgeVariant}`}>
                {badgeVariant === 'locked' && <Lock size={8} />}
                {badgeVariant === 'playable' && <Sparkles size={8} />}
                <span>{badgeText}</span>
              </span>
            )}
          </div>

          {/* Arched Watercolor Painting Window (Plate 3 Signature Craft!) */}
          <div className="wc-tarot-art-arch">
            {artSrc ? (
              <img
                src={artSrc}
                alt={flavorTitle ?? title}
                className="wc-tarot-art-img"
                draggable={false}
              />
            ) : (
              <DevCardEngravingSvg type={type} vpCardId={vpCardId} size={86} />
            )}
          </div>

          {/* Bespoke Westeros Flavor Title + Concise Rule Copy */}
          <div className="wc-tarot-copy">
            {flavorTitle ? (
              <div className="wc-serif wc-tarot-flavor" title={flavorTitle}>
                {flavorTitle}
              </div>
            ) : (
              <div className="wc-tarot-cat">{subtitle}</div>
            )}
            <div className="wc-tarot-desc" title={description}>
              {description}
            </div>
          </div>

          {actionLabel && onAction && (
            <button
              type="button"
              className={
                actionDisabled ? 'wc-tarot-btn is-disabled' : 'wc-tarot-btn'
              }
              disabled={actionDisabled}
              title={actionTooltip}
              onClick={(e) => {
                e.stopPropagation();
                onAction();
              }}
            >
              {actionLabel}
            </button>
          )}
        </div>

        {/* BACK FACE — Embossed Vellum & Bronze Iron Throne Card Back */}
        <div className="wc-tarot-card wc-tarot-back" aria-hidden="true">
          <div className="wc-tarot-filigree" />
          <IronThroneEmblem size={64} />
          <div
            className="wc-serif"
            style={{
              fontSize: 9.5,
              letterSpacing: '0.24em',
              color: 'var(--wc-gold)',
              marginTop: 8,
            }}
          >
            WESTEROS
          </div>
        </div>
      </div>
    </div>
  );
};
