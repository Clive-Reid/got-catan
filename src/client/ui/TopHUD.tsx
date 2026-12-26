import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Compass,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  ScrollText,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  BoardCameraPreset,
  ClientGameView,
  HoveredBuildMode,
  LightingTheme,
  Locale,
  NumberDisplayMode,
  PublicPlayerView,
} from '../../shared/types';
import type {
  SupportedLocaleMeta,
  TranslationBundle,
} from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { RESOURCE_ORDER, ResourceIcon } from './ResourceIcon';
import { getExpansionStrings, getHouseTranslation, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export type RightDrawerTab =
  | 'inspector'
  | 'trade'
  | 'dev'
  | 'chronicle'
  | 'almanac'
  | null;

export interface TopHUDProps {
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  activeBuildMode: HoveredBuildMode;
  cameraPreset: BoardCameraPreset;
  lightingTheme: LightingTheme;
  numberDisplayMode: NumberDisplayMode;
  muted: boolean;
  zenMode: boolean;
  activeDrawer: RightDrawerTab;
  locale: Locale;
  supportedLocales: readonly SupportedLocaleMeta[];
  roomCode: string | null;
  inviteUrl: string | null;
  lanInviteUrls: string[];
  t: TranslationBundle;
  onChangeCamera: (preset: BoardCameraPreset) => void;
  onToggleNumberDisplayMode: () => void;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onToggleZen: () => void;
  onToggleDrawer: (drawer: Exclude<RightDrawerTab, null>) => void;
  onChangeLocale: (locale: Locale) => void;
  onLeaveGame: () => void;
}

const CAMERA_ORDER: BoardCameraPreset[] = [
  'diorama',
  'tactical',
  'cinematic',
  'inspect',
];

const COMPACT_LOCALE_LABEL: Record<Locale, string> = {
  'zh-TW': '繁',
  'zh-CN': '简',
  en: 'EN',
  ja: '日',
  ko: '한',
};

/**
 * Apple Minimalist Top HUD (#102):
 * - Top Center: 1 slim borderless-feel translucent Turn Whisper Capsule (36px height)
 * - Top Right: ONLY 3 serene 36px circular frosted-glass buttons:
 *     1. Camera popover (presets + Diorama Inspector)
 *     2. Chronicle / Ravens toggle
 *     3. macOS Control Center popover (5-Language bar, Theme, Sound, Zen, Bank Supply, Almanac, Room Invite, Leave)
 * - Left: >=88px completely clean safe zone for macOS window traffic lights + window drag strip
 */
/** Minimalist Hexagon-Numeral SVG icon for Rim Plaques / Pure Diorama toggle (#254) */
const HexPlaqueToggleIcon: React.FC<{ pure: boolean }> = ({ pure }) => (
  <svg
    width={15}
    height={15}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 2.4 20.3 7.2v9.6L12 21.6 3.7 16.8V7.2L12 2.4Z" />
    {pure ? (
      <path d="M9.5 14.5 12 9.2l2.5 5.3M10.4 12.8h3.2" opacity={0.92} />
    ) : (
      <>
        <rect x="8.1" y="13.8" width="7.8" height="4.4" rx="1.2" fill="currentColor" fillOpacity={0.22} />
        <path d="M10.8 16h2.4" strokeWidth={1.6} />
        <path d="M12 7.2v3.6M10.5 8.6 12 7.2l1.5 1.4" opacity={0.85} />
      </>
    )}
  </svg>
);

export const TopHUD: React.FC<TopHUDProps> = ({
  game,
  selfPlayer,
  activeBuildMode,
  cameraPreset,
  lightingTheme,
  numberDisplayMode,
  muted,
  zenMode,
  activeDrawer,
  locale,
  supportedLocales,
  roomCode,
  inviteUrl,
  lanInviteUrls,
  t,
  onChangeCamera,
  onToggleNumberDisplayMode,
  onToggleTheme,
  onToggleMute,
  onToggleZen,
  onToggleDrawer,
  onChangeLocale,
  onLeaveGame,
}) => {
  const [openMenu, setOpenMenu] = useState<'camera' | 'control' | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);

  const exp = getExpansionStrings(locale);

  // Close floating popovers on outside click
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        controlsRef.current &&
        !controlsRef.current.contains(e.target as Node)
      ) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [openMenu]);

  const actingId =
    game.subPhase === 'special_build' && game.specialBuildPlayerId
      ? game.specialBuildPlayerId
      : game.activePlayerId;

  const actingPlayer =
    game.players.find((p) => p.id === actingId) ?? game.players[0];
  const actingHouse = actingPlayer
    ? getHouseTranslation(t, actingPlayer.house)
    : t.houses.stark;
  const isMyAction = Boolean(selfPlayer && actingId === selfPlayer.id);

  const uniqueInviteUrls = Array.from(
    new Set([...(inviteUrl ? [inviteUrl] : []), ...lanInviteUrls].filter(Boolean))
  );

  const isSetupPhase =
    game.phase === 'setup_round_1' || game.phase === 'setup_round_2';

  const phaseShortText = isSetupPhase
    ? t.hud.phaseLabels[game.phase]
    : game.phase === 'finished'
    ? t.hud.phaseLabels.finished
    : game.subPhase === 'special_build'
    ? exp.specialBuildBadge
    : t.hud.subPhaseLabels[game.subPhase] ?? t.hud.phaseLabels[game.phase];

  const computePromptText = (): string => {
    if (game.phase === 'finished') {
      const winner = game.players.find((p) => p.id === game.winnerId);
      const winHouse = winner ? getHouseTranslation(t, winner.house) : actingHouse;
      return tpl(t.prompts.matchFinished, {
        player: winner?.name ?? '',
        house: winHouse.shortName,
        vp: winner?.totalVP ?? winner?.publicVP ?? 10,
      });
    }

    if (activeBuildMode === 'road') return t.prompts.placingRoadHint;
    if (activeBuildMode === 'settlement') return t.prompts.placingSettlementHint;
    if (activeBuildMode === 'city') return t.prompts.placingCityHint;

    if (isSetupPhase) {
      const round = game.phase === 'setup_round_1' ? 1 : 2;
      if (isMyAction) {
        if (round === 1) {
          return game.setupStep === 'road'
            ? t.prompts.setupRound1RoadSelf
            : t.prompts.setupRound1SettlementSelf;
        }
        return game.setupStep === 'road'
          ? t.prompts.setupRound2RoadSelf
          : t.prompts.setupRound2SettlementSelf;
      }
      return tpl(
        game.setupStep === 'road'
          ? t.prompts.setupOtherRoad
          : t.prompts.setupOtherSettlement,
        { player: actingPlayer?.name ?? '', round }
      );
    }

    if (game.subPhase === 'special_build') {
      return isMyAction
        ? t.prompts.specialBuildSelf || exp.specialBuildSelfPrompt
        : tpl(t.prompts.specialBuildOther, {
            player: actingPlayer?.name ?? '',
          }) || exp.specialBuildOtherPrompt(actingPlayer?.name ?? '');
    }

    switch (game.subPhase) {
      case 'pre_roll':
        return isMyAction
          ? t.prompts.preRollSelf
          : tpl(t.prompts.preRollOther, { player: actingPlayer?.name ?? '' });
      case 'discard_on_seven': {
        const myMust = selfPlayer
          ? game.pendingDiscardByPlayerId[selfPlayer.id] ?? 0
          : 0;
        return myMust > 0
          ? tpl(t.prompts.discardSelf, { count: myMust })
          : t.prompts.discardOther;
      }
      case 'move_robber':
        return isMyAction
          ? t.prompts.moveRobberSelf
          : tpl(t.prompts.moveRobberOther, { player: actingPlayer?.name ?? '' });
      case 'steal_resource':
        return isMyAction
          ? t.prompts.stealSelf
          : tpl(t.prompts.stealOther, { player: actingPlayer?.name ?? '' });
      case 'road_building_1':
      case 'road_building_2':
        return isMyAction
          ? tpl(t.prompts.roadBuildingSelf, {
              count:
                game.freeRoadsRemaining ||
                (game.subPhase === 'road_building_1' ? 2 : 1),
            })
          : tpl(t.prompts.roadBuildingOther, { player: actingPlayer?.name ?? '' });
      case 'main_actions':
      default:
        return isMyAction
          ? t.prompts.mainActionsSelf
          : tpl(t.prompts.mainActionsOther, { player: actingPlayer?.name ?? '' });
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      soundEngine.playUiTap();
      setCopiedUrl(text);
      setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (zenMode) {
    return (
      <header className="wc-top-hud">
        <div />
        <div />
        <div className="wc-top-dots wc-hud-interactive">
          <button
            type="button"
            className="wc-circle-glass-btn is-active"
            onClick={() => {
              soundEngine.playUiTap();
              onToggleZen();
            }}
            title={`${t.hud.zenShowHud} (H)`}
            aria-label={t.hud.zenShowHud}
          >
            <Eye size={15} />
          </button>
        </div>
      </header>
    );
  }

  const rawPromptText = computePromptText();
  const promptText =
    phaseShortText && rawPromptText.startsWith(phaseShortText)
      ? rawPromptText
          .slice(phaseShortText.length)
          .replace(/^[\s:：—–-]+/, '')
      : rawPromptText;

  return (
    <header className="wc-top-hud">
      {/* Left Spacer — preserves >=88px macOS traffic light clearance */}
      <div />

      {/* Center: 1 Slim Translucent Turn Whisper Capsule (36px) */}
      <div
        className={`wc-whisper-pill wc-hud-interactive ${
          isMyAction ? 'is-my-turn' : ''
        }`}
        title={promptText}
      >
        {actingPlayer && (
          <div style={{ flexShrink: 0, display: 'flex' }}>
            <HouseSigil house={actingPlayer.house} size={20} variant="shield" />
          </div>
        )}
        <span className="wc-serif wc-whisper-actor">
          {actingHouse.shortName}
        </span>
        <span className="wc-whisper-dot" aria-hidden="true">
          ·
        </span>
        <span className="wc-whisper-phase">{phaseShortText}</span>
        <span className="wc-whisper-sep" aria-hidden="true">
          —
        </span>
        <span className="wc-whisper-prompt">{promptText}</span>
      </div>

      {/* Right: Discreet 36px Circular Frosted-Vellum Utility Orbs (Plate 2) */}
      <div
        ref={controlsRef}
        className="wc-top-dots wc-hud-interactive"
        style={{ position: 'relative' }}
      >
        {/* 1. Rim Plaques / Pure Diorama Toggle (N) */}
        <button
          type="button"
          className={`wc-circle-glass-btn ${
            numberDisplayMode === 'pure' ? 'is-active' : ''
          }`}
          aria-pressed={numberDisplayMode === 'pure'}
          data-number-display-mode={numberDisplayMode}
          title={exp.numberDisplayToggleTooltip}
          aria-label={exp.numberDisplayToggleTooltip}
          onClick={() => {
            soundEngine.playUiTap();
            setOpenMenu(null);
            onToggleNumberDisplayMode();
          }}
        >
          <HexPlaqueToggleIcon pure={numberDisplayMode === 'pure'} />
        </button>

        {/* 2. Camera & Diorama Loupe Popover */}
        <button
          type="button"
          className={`wc-circle-glass-btn wc-fx-aperture ${
            openMenu === 'camera' || activeDrawer === 'inspector' ? 'is-active' : ''
          }`}
          title={t.hud.cameras[cameraPreset].label}
          aria-label={t.hud.cameras[cameraPreset].label}
          onClick={() => {
            soundEngine.playUiTap();
            setOpenMenu((m) => (m === 'camera' ? null : 'camera'));
          }}
        >
          <Camera size={15} className="wc-icon-aperture" />
        </button>

        {/* 3. Chronicle / Ravens Log & Chat Toggle */}
        <button
          type="button"
          className={`wc-circle-glass-btn ${
            activeDrawer === 'chronicle' ? 'is-active' : ''
          }`}
          title={t.hud.chronicleBtn}
          aria-label={t.hud.chronicleBtn}
          onClick={() => {
            soundEngine.playUiTap();
            setOpenMenu(null);
            onToggleDrawer('chronicle');
          }}
        >
          <ScrollText size={15} />
          {game.log.length > 0 && activeDrawer !== 'chronicle' && (
            <span className="wc-dot-indicator" aria-hidden="true" />
          )}
        </button>

        {/* 4. Rules / Almanac 1-Click Toggle */}
        <button
          type="button"
          className={`wc-circle-glass-btn ${
            activeDrawer === 'almanac' ? 'is-active' : ''
          }`}
          title={t.hud.almanacBtn}
          aria-label={t.hud.almanacBtn}
          onClick={() => {
            soundEngine.playUiTap();
            setOpenMenu(null);
            onToggleDrawer('almanac');
          }}
        >
          <BookOpen size={15} />
        </button>

        {/* 5. macOS Control Center Popover */}
        <button
          type="button"
          className={`wc-circle-glass-btn wc-fx-sliders ${
            openMenu === 'control' ? 'is-active' : ''
          }`}
          title={t.common.languageLabel}
          aria-label="Control Center"
          onClick={() => {
            soundEngine.playUiTap();
            setOpenMenu((m) => (m === 'control' ? null : 'control'));
          }}
        >
          <SlidersHorizontal size={15} className="wc-icon-sliders" />
        </button>

        {/* Camera & Inspector Popover */}
        {openMenu === 'camera' && (
          <div className="wc-control-popover" style={{ width: 214 }}>
            <div className="wc-popover-section-label">
              {t.hud.cameras[cameraPreset].label}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {CAMERA_ORDER.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`wc-segment-item ${
                    cameraPreset === preset ? 'is-selected' : ''
                  }`}
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    onChangeCamera(preset);
                    setOpenMenu(null);
                  }}
                >
                  <span>{t.hud.cameras[preset].label}</span>
                  {cameraPreset === preset && (
                    <Check size={12} color="var(--wc-gold)" />
                  )}
                </button>
              ))}
            </div>

            <div className="wc-popover-divider" />

            <button
              type="button"
              className={`wc-segment-item ${
                activeDrawer === 'inspector' ? 'is-selected' : ''
              }`}
              style={{ justifyContent: 'flex-start', width: '100%', gap: 8 }}
              onClick={() => {
                soundEngine.playUiTap();
                onToggleDrawer('inspector');
                setOpenMenu(null);
              }}
            >
              <Compass size={13} color="var(--wc-gold)" />
              <span>{t.hud.inspectorBtn}</span>
            </button>
          </div>
        )}

        {/* macOS Control Center Popover */}
        {openMenu === 'control' && (
          <div className="wc-control-popover" style={{ width: 280 }}>
            {/* 5-Language Segmented Bar */}
            <div>
              <div className="wc-popover-section-label">
                {t.common.languageLabel}
              </div>
              <div
                className="wc-segmented"
                style={{ width: '100%' }}
                role="group"
                aria-label={t.common.languageLabel}
              >
                {supportedLocales.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    data-locale-option={item.code}
                    title={item.nativeName}
                    className={`wc-segment-item ${
                      item.code === locale ? 'is-selected' : ''
                    }`}
                    style={{ flex: 1, padding: '5px 4px', fontSize: 11.5 }}
                    onClick={() => {
                      soundEngine.playUiTap();
                      onChangeLocale(item.code);
                    }}
                  >
                    {COMPACT_LOCALE_LABEL[item.code] ?? item.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Toggles Row: Theme · Sound · Zen (H) */}
            <div className="wc-cc-toggles-row">
              <button
                type="button"
                className="wc-cc-tile wc-fx-celestial"
                onClick={() => {
                  soundEngine.playUiTap();
                  onToggleTheme();
                }}
              >
                <span key={lightingTheme} className="wc-icon-celestial">
                  {lightingTheme === 'obsidian-night' ? (
                    <Sun size={14} />
                  ) : (
                    <Moon size={14} />
                  )}
                </span>
                <span>{t.hud.themes[lightingTheme].shortLabel}</span>
              </button>

              <button
                type="button"
                className={`wc-cc-tile wc-fx-wave ${!muted ? 'is-on' : ''}`}
                onClick={onToggleMute}
              >
                <span key={muted ? 'm' : 'u'} className="wc-icon-wave">
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </span>
                <span>{muted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                className="wc-cc-tile"
                title={t.hud.zenHotkeyHint}
                onClick={() => {
                  soundEngine.playUiTap();
                  setOpenMenu(null);
                  onToggleZen();
                }}
              >
                <EyeOff size={14} />
                <span>{t.hud.zenHideHud}</span>
              </button>
            </div>

            <div className="wc-popover-divider" />

            {/* Bank Supply & Dev Deck (cleanly tucked 1 click away!) */}
            <div>
              <div className="wc-popover-section-label">
                <span>{t.hud.bankLabel}</span>
                <span className="wc-tabular" style={{ color: 'var(--wc-gold)' }}>
                  {tpl(t.hud.devDeckRemaining, { count: game.devDeckCount })}
                </span>
              </div>
              <div className="wc-cc-bank-strip wc-tabular">
                {RESOURCE_ORDER.map((res) => (
                  <span
                    key={res}
                    className="wc-cc-bank-cell"
                    title={t.resources[res].name}
                  >
                    <ResourceIcon resource={res} size={17} />
                    <span>{game.bank[res] ?? 0}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Online Room Code & Copyable Invite / LAN URLs */}
            {roomCode && (
              <>
                <div className="wc-popover-divider" />
                <div>
                  <div className="wc-popover-section-label">
                    <span>{tpl(t.hud.roomBadge, { code: roomCode })}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {uniqueInviteUrls.map((url) => (
                      <button
                        key={url}
                        type="button"
                        className="wc-pill-btn"
                        style={{
                          width: '100%',
                          justifyContent: 'space-between',
                          fontSize: 10.5,
                          height: 28,
                        }}
                        onClick={() => void handleCopy(url)}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {url}
                        </span>
                        {copiedUrl === url ? (
                          <Check size={11} color="var(--wc-success)" />
                        ) : (
                          <Copy size={11} />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="wc-popover-divider" />

            {/* Footer: Collector Tarot Gallery + Almanac / Rules + Leave Match */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                type="button"
                className={`wc-pill-btn ${
                  activeDrawer === 'dev' ? 'is-active' : ''
                }`}
                style={{ width: '100%', height: 32 }}
                onClick={() => {
                  soundEngine.playUiTap();
                  onToggleDrawer('dev');
                  setOpenMenu(null);
                }}
              >
                <ScrollText size={13} color="var(--wc-gold-bright)" />
                <span>{t.devCards.drawerTitle}</span>
              </button>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`wc-pill-btn ${
                    activeDrawer === 'almanac' ? 'is-active' : ''
                  }`}
                  style={{ flex: 1, height: 32 }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    onToggleDrawer('almanac');
                    setOpenMenu(null);
                  }}
                >
                  <BookOpen size={13} />
                  <span>{t.hud.almanacBtn}</span>
                </button>

                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{
                    height: 32,
                    padding: '0 12px',
                    color: 'var(--wc-danger)',
                  }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    setOpenMenu(null);
                    onLeaveGame();
                  }}
                >
                  <LogOut size={13} />
                  <span>{t.hud.leaveGameBtn}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
