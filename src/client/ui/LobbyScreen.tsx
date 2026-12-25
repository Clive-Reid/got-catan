import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  Sun,
  Swords,
  Trash2,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { ALL_HOUSES } from '../../shared/types';
import { TRANSLATIONS_BY_LOCALE } from '../../shared/i18n';
import type {
  BoardSetupMode,
  GameClientController,
  HotseatPlayerSeatConfig,
  HouseId,
  LightingTheme,
  Locale,
  MapPresetId,
  MaxPlayerCount,
  PlayMode,
} from '../../shared/types';
import type {
  SupportedLocaleMeta,
  TranslationBundle,
} from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { IronThroneEmblem } from './IronThroneEmblem';
import {
  getExpansionStrings,
  getHouseTranslation,
  recommendedMapPreset,
  tpl,
} from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface LobbyScreenProps {
  controller: GameClientController;
  locale: Locale;
  supportedLocales: readonly SupportedLocaleMeta[];
  lightingTheme: LightingTheme;
  muted: boolean;
  t: TranslationBundle;
  onChangeLocale: (locale: Locale) => void;
  onToggleTheme: () => void;
  onToggleMute: () => void;
}

const PLAYER_COUNTS: MaxPlayerCount[] = [4, 5, 6, 7, 8];
const MAP_PRESETS: MapPresetId[] = ['standard_19', 'extended_30', 'grand_37'];

const COMPACT_LOCALE_LABEL: Record<Locale, string> = {
  'zh-TW': '繁',
  'zh-CN': '简',
  en: 'EN',
  ja: '日',
  ko: '한',
};

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  controller,
  locale,
  supportedLocales,
  lightingTheme,
  muted,
  t,
  onChangeLocale,
  onToggleTheme,
  onToggleMute,
}) => {
  const exp = getExpansionStrings(locale);

  // Progressive disclosure: starts at airy 'landing' step over the live 3D board!
  const [step, setStep] = useState<'landing' | PlayMode>('landing');
  const [onlineSubTab, setOnlineSubTab] = useState<'create' | 'join'>('create');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLanPopover, setShowLanPopover] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [nameDraft, setNameDraft] = useState(
    controller.playerName || t.lobby.defaultPlayerName
  );
  const [selectedHouse, setSelectedHouse] = useState<HouseId>(
    controller.preferredHouse || 'stark'
  );
  const [playerCount, setPlayerCount] = useState<MaxPlayerCount>(4);
  const [mapPreset, setMapPreset] = useState<MapPresetId>('standard_19');
  const [setupMode, setSetupMode] = useState<BoardSetupMode>('balanced');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const [hotseatSeats, setHotseatSeats] = useState<HotseatPlayerSeatConfig[]>(() =>
    ALL_HOUSES.slice(0, 4).map((h, i) => ({
      name: '',
      house: h,
      isAi: i >= 2,
    }))
  );

  // Keep default player name localized across all 5 languages if user hasn't typed a custom handle
  useEffect(() => {
    const defaultNames = new Set(
      Object.values(TRANSLATIONS_BY_LOCALE).map((b) => b.lobby.defaultPlayerName)
    );
    setNameDraft((prev) =>
      !prev.trim() || defaultNames.has(prev.trim())
        ? t.lobby.defaultPlayerName
        : prev
    );
  }, [locale, t.lobby.defaultPlayerName]);

  // Auto-open Online Join sheet if launched with `?room=CODE` invite link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('room');
    if (param && param.trim().length >= 3) {
      setStep('online');
      setOnlineSubTab('join');
      setJoinCode(param.trim().toUpperCase().slice(0, 4));
    }
  }, []);

  const handleSelectPlayerCount = (count: MaxPlayerCount) => {
    soundEngine.playUiTap();
    setPlayerCount(count);
    setMapPreset(recommendedMapPreset(count));
  };

  const handlePickHouse = (house: HouseId) => {
    soundEngine.playUiTap();
    setSelectedHouse(house);
    controller.setPlayerProfile(
      nameDraft.trim() || t.lobby.defaultPlayerName,
      house
    );
    if (controller.lobby) {
      controller.selectHouse(house);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      soundEngine.playUiTap();
      setCopiedUrl(text);
      setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const addHotseatSeat = () => {
    if (hotseatSeats.length >= 8) return;
    soundEngine.playUiTap();
    const used = new Set(hotseatSeats.map((s) => s.house));
    const nextHouse = ALL_HOUSES.find((h) => !used.has(h)) ?? 'martell';
    const nextList = [...hotseatSeats, { name: '', house: nextHouse, isAi: false }];
    setHotseatSeats(nextList);
    setMapPreset(recommendedMapPreset(nextList.length));
  };

  const removeHotseatSeat = (idx: number) => {
    if (hotseatSeats.length <= 3) return;
    soundEngine.playUiTap();
    const nextList = hotseatSeats.filter((_, i) => i !== idx);
    setHotseatSeats(nextList);
    setMapPreset(recommendedMapPreset(nextList.length));
  };

  const lobby = controller.lobby;
  const activeHouseLore = getHouseTranslation(t, selectedHouse);

  const takenHousesByOthers = new Set<HouseId>(
    (lobby?.seats ?? [])
      .filter((s) => s.house && s.playerId && s.playerId !== controller.playerId)
      .map((s) => s.house!)
  );

  const uniqueLanUrls = Array.from(
    new Set(
      controller.lanInviteUrls.filter((u) => u && u !== controller.inviteUrl)
    )
  );

  const mapCaptionText =
    t.lobby.mapPresets?.[mapPreset]?.hexBadge ??
    exp.mapScales[mapPreset].hexCountLabel;

  return (
    <div className="wc-lobby-overlay">
      {/* Whisper-Quiet Top Bar (88px left clearance for macOS traffic lights!) */}
      <header className="wc-lobby-topbar">
        <div />
        <div className="wc-utility-capsule wc-hud-interactive">
          <div
            style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
            role="group"
            aria-label={t.common.languageLabel}
          >
            {supportedLocales.map((item) => (
              <button
                key={item.code}
                type="button"
                data-locale-option={item.code}
                className={`wc-lang-btn ${locale === item.code ? 'is-active' : ''}`}
                title={item.nativeName}
                onClick={() => {
                  soundEngine.playUiTap();
                  onChangeLocale(item.code);
                }}
              >
                {COMPACT_LOCALE_LABEL[item.code] ?? item.shortLabel}
              </button>
            ))}
          </div>

          <span
            style={{
              width: 1,
              height: 14,
              background: 'var(--wc-border)',
              margin: '0 3px',
            }}
          />

          <button
            type="button"
            className="wc-lang-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 26,
              height: 26,
              padding: 0,
            }}
            title={t.hud.themes[lightingTheme].tooltip}
            onClick={() => {
              soundEngine.playUiTap();
              onToggleTheme();
            }}
          >
            {lightingTheme === 'obsidian-night' ? (
              <Sun size={13} />
            ) : (
              <Moon size={13} />
            )}
          </button>

          <button
            type="button"
            className="wc-lang-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 26,
              height: 26,
              padding: 0,
            }}
            title={muted ? t.hud.soundOffTooltip : t.hud.soundOnTooltip}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
        </div>
      </header>

      {/* Main Centered Stage Floating Above Live Orbiting 3D Westeros Island */}
      <main className="wc-lobby-stage">
        {/* Compact Dismissible Error Pill */}
        {controller.error && (
          <div
            className="wc-glass-elevated wc-hud-interactive"
            style={{
              marginBottom: 14,
              padding: '8px 14px',
              borderRadius: 999,
              borderColor: 'rgba(239, 68, 68, 0.45)',
              background: 'var(--wc-danger-bg)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12,
              maxWidth: 460,
            }}
          >
            <span>{controller.error}</span>
            <button
              type="button"
              className="wc-pill-btn"
              style={{ height: 22, fontSize: 10.5 }}
              onClick={controller.clearError}
            >
              {t.common.close}
            </button>
          </div>
        )}

        {/* ==============================================================
            VIEW A: Active Online Multiplayer Room Council Waiting Sheet
           ============================================================== */}
        {lobby ? (
          <div className="wc-glass-liquid wc-setup-sheet wc-hud-interactive" style={{ maxWidth: 460 }}>
            {/* Header with Large Clean Room Code + 1-Click Copy Invite + LAN Popover */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: 'var(--wc-text-secondary)' }}>
                  {t.lobby.online.roomCouncilTitle}
                </div>
                <div
                  className="wc-serif wc-tabular"
                  style={{
                    fontSize: 26,
                    fontWeight: 700,
                    letterSpacing: '0.18em',
                    lineHeight: 1.15,
                    marginTop: 2,
                  }}
                >
                  {lobby.roomCode}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
                {controller.inviteUrl && (
                  <button
                    type="button"
                    className="wc-pill-btn"
                    style={{ height: 32, padding: '0 12px' }}
                    onClick={() => void copyText(controller.inviteUrl!)}
                  >
                    {copiedUrl === controller.inviteUrl ? (
                      <Check size={13} color="var(--wc-success)" />
                    ) : (
                      <Copy size={13} />
                    )}
                    {copiedUrl === controller.inviteUrl
                      ? t.lobby.online.copiedLinkBtn
                      : t.lobby.online.copyLinkBtn}
                  </button>
                )}

                {uniqueLanUrls.length > 0 && (
                  <>
                    <button
                      type="button"
                      className={`wc-pill-btn ${showLanPopover ? 'is-active' : ''}`}
                      style={{ height: 32, padding: '0 10px' }}
                      title={exp.lanTooltip}
                      onClick={() => {
                        soundEngine.playUiTap();
                        setShowLanPopover((v) => !v);
                      }}
                    >
                      <Wifi size={13} />
                      <span>LAN</span>
                    </button>

                    {showLanPopover && (
                      <div
                        className="wc-glass-elevated"
                        style={{
                          position: 'absolute',
                          top: 38,
                          right: 0,
                          width: 268,
                          padding: '10px 12px',
                          zIndex: 30,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontSize: 11, color: 'var(--wc-text-secondary)' }}>
                          {t.lobby.online.lanUrlsLabel}
                        </div>
                        {uniqueLanUrls.map((url) => (
                          <button
                            key={url}
                            type="button"
                            className="wc-pill-btn"
                            style={{
                              width: '100%',
                              justifyContent: 'space-between',
                              fontSize: 11,
                            }}
                            onClick={() => void copyText(url)}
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
                              <Check size={12} color="var(--wc-success)" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Clean Compact Seat List */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                maxHeight: 236,
                overflowY: 'auto',
              }}
            >
              {lobby.seats.map((seat) => {
                const occupied = Boolean(seat.playerId && seat.house);
                const hText = seat.house ? getHouseTranslation(t, seat.house) : null;
                return (
                  <div
                    key={seat.seatIndex}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '7px 10px',
                      borderRadius: 12,
                      background: occupied ? 'var(--wc-surface-hover)' : 'var(--wc-surface)',
                      border: `0.5px solid ${
                        seat.playerId === controller.playerId
                          ? 'var(--wc-border-gold)'
                          : 'var(--wc-border-subtle)'
                      }`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      {seat.house ? (
                        <HouseSigil house={seat.house} size={26} />
                      ) : (
                        <div
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: '50%',
                            border: '1px dashed var(--wc-border)',
                          }}
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {occupied ? seat.name : t.lobby.online.emptySeat}
                          {seat.isHost && (
                            <span
                              style={{
                                marginLeft: 6,
                                fontSize: 10,
                                color: 'var(--wc-gold)',
                              }}
                            >
                              · {t.common.host}
                            </span>
                          )}
                        </div>
                        {hText && (
                          <div style={{ fontSize: 10.5, color: 'var(--wc-text-secondary)' }}>
                            {hText.shortName}
                          </div>
                        )}
                      </div>
                    </div>

                    {controller.isHost && (
                      <div>
                        {!occupied ? (
                          <button
                            type="button"
                            className="wc-pill-btn"
                            style={{ height: 24, fontSize: 10.5, padding: '0 9px' }}
                            onClick={() => {
                              soundEngine.playUiTap();
                              controller.addAiLord(seat.seatIndex);
                            }}
                          >
                            <Bot size={11} />
                            + AI
                          </button>
                        ) : seat.isAi ? (
                          <button
                            type="button"
                            className="wc-pill-btn"
                            style={{ width: 24, height: 24, padding: 0 }}
                            title={t.lobby.online.removeAiBtn}
                            onClick={() => {
                              soundEngine.playUiTap();
                              controller.removeAiLord(seat.seatIndex);
                            }}
                          >
                            <Trash2 size={11} />
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Single Horizontal Row of 8 Circular House Crests */}
            <MinimalHouseCrestRow
              selectedHouse={selectedHouse}
              disabledHouses={takenHousesByOthers}
              activeHouseLore={activeHouseLore}
              label={t.lobby.chooseHouseTitle}
              onPick={handlePickHouse}
            />

            {/* Host Player Count Quick Selector (4..8) */}
            {controller.isHost && (
              <div>
                <div className="wc-sheet-field-label">
                  <span>{t.lobby.playerCountLabel || t.lobby.online.maxSeatsLabel}</span>
                  <span>
                    {
                      (
                        t.lobby.mapPresets?.[lobby.mapPreset || 'standard_19']
                          ?.hexBadge ??
                        exp.mapScales[lobby.mapPreset || 'standard_19'].hexCountLabel
                      )
                    }
                  </span>
                </div>
                <div className="wc-segmented" style={{ width: '100%' }}>
                  {PLAYER_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`wc-segment-item ${
                        (lobby.maxPlayers || lobby.maxSeats) === cnt ? 'is-selected' : ''
                      }`}
                      style={{ flex: 1 }}
                      onClick={() => {
                        soundEngine.playUiTap();
                        controller.updateRoomSettings({
                          maxSeats: cnt,
                          maxPlayers: cnt,
                          mapPreset: recommendedMapPreset(cnt),
                        });
                      }}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Room Footer Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 2 }}>
              <button
                type="button"
                className="wc-pill-btn"
                style={{ height: 40, padding: '0 16px' }}
                onClick={() => {
                  soundEngine.playUiTap();
                  controller.leaveRoom();
                  setStep('landing');
                }}
              >
                {t.lobby.online.leaveRoomBtn}
              </button>

              {controller.isHost ? (
                <button
                  type="button"
                  className="wc-primary-btn"
                  style={{ flex: 1 }}
                  disabled={lobby.seats.filter((s) => Boolean(s.playerId)).length < 3}
                  onClick={() => {
                    soundEngine.playBadgeClaim();
                    controller.startGame();
                  }}
                >
                  {t.lobby.online.startGameBtn}
                </button>
              ) : (
                <div
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    fontSize: 12,
                    color: 'var(--wc-text-secondary)',
                  }}
                >
                  {t.lobby.online.waitingForHostBtn}
                </div>
              )}
            </div>
          </div>
        ) : step === 'landing' ? (
          /* ==============================================================
             VIEW B: Step 1 — Airy Minimalist Liquid-Glass Landing Hero
             ============================================================== */
          <section className="wc-landing-hero wc-hud-interactive">
            <div className="wc-throne-medallion">
              <IronThroneEmblem size={54} />
            </div>

            <h1 className="wc-serif wc-landing-title">{t.app.title}</h1>
            <div className="wc-landing-subtitle">{t.app.subtitle}</div>

            <div className="wc-landing-actions">
              <button
                type="button"
                className="wc-landing-btn-primary"
                onClick={() => {
                  soundEngine.playUiTap();
                  setShowAdvanced(false);
                  setStep('solo');
                }}
              >
                <Swords size={16} />
                {t.lobby.modes.solo.shortLabel}
              </button>

              <button
                type="button"
                className="wc-landing-btn-glass"
                onClick={() => {
                  soundEngine.playUiTap();
                  setShowAdvanced(false);
                  setStep('online');
                }}
              >
                <Wifi size={16} />
                {t.lobby.modes.online.shortLabel}
              </button>

              <button
                type="button"
                className="wc-landing-btn-glass"
                onClick={() => {
                  soundEngine.playUiTap();
                  setShowAdvanced(false);
                  setStep('hotseat');
                }}
              >
                <Users size={16} />
                {t.lobby.modes.hotseat.shortLabel}
              </button>
            </div>
          </section>
        ) : (
          /* ==============================================================
             VIEW C: Step 2 — Compact Apple-Settings Liquid-Glass Setup Sheet
             ============================================================== */
          <section className="wc-glass-liquid wc-setup-sheet wc-hud-interactive">
            {/* Sheet Top Header with Back Button */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="wc-pill-btn"
                style={{ width: 32, height: 32, padding: 0 }}
                aria-label={t.common.back}
                onClick={() => {
                  soundEngine.playUiTap();
                  setStep('landing');
                }}
              >
                <ArrowLeft size={15} />
              </button>
              <h2
                className="wc-serif"
                style={{ margin: 0, fontSize: 18, fontWeight: 700 }}
              >
                {t.lobby.modes[step].label}
              </h2>
            </div>

            {/* Online Sub-Segmented Switch (Create / Join) */}
            {step === 'online' && (
              <div className="wc-segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`wc-segment-item ${
                    onlineSubTab === 'create' ? 'is-selected' : ''
                  }`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    setOnlineSubTab('create');
                  }}
                >
                  {t.lobby.online.createTab}
                </button>
                <button
                  type="button"
                  className={`wc-segment-item ${
                    onlineSubTab === 'join' ? 'is-selected' : ''
                  }`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    setOnlineSubTab('join');
                    void controller.refreshRooms();
                  }}
                >
                  {t.lobby.online.joinTab}
                </button>
              </div>
            )}

            {/* Join Room Code Field (Online Join only) */}
            {step === 'online' && onlineSubTab === 'join' && (
              <div>
                <div className="wc-sheet-field-label">
                  <span>{t.lobby.online.roomCodeLabel}</span>
                  <button
                    type="button"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      color: 'var(--wc-text-secondary)',
                    }}
                    onClick={() => void controller.refreshRooms()}
                  >
                    <RefreshCw size={11} />
                    {t.lobby.online.refreshRoomsBtn}
                  </button>
                </div>
                <input
                  type="text"
                  className="wc-clean-input wc-serif"
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.toUpperCase().slice(0, 6))
                  }
                  placeholder={t.lobby.online.roomCodePlaceholder}
                  style={{
                    textAlign: 'center',
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: '0.26em',
                  }}
                />

                {controller.publicRooms.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      marginTop: 8,
                    }}
                  >
                    {controller.publicRooms.slice(0, 3).map((rm) => (
                      <button
                        key={rm.roomCode}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiTap();
                          controller.joinRoom({
                            roomCode: rm.roomCode,
                            playerName:
                              nameDraft.trim() || t.lobby.defaultPlayerName,
                            house: selectedHouse,
                          });
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 11px',
                          borderRadius: 10,
                          background: 'var(--wc-surface)',
                          border: '0.5px solid var(--wc-border-subtle)',
                          fontSize: 12,
                        }}
                      >
                        <span>
                          <strong className="wc-serif">{rm.roomCode}</strong> ·{' '}
                          {rm.hostName}
                        </span>
                        <span
                          className="wc-tabular"
                          style={{ color: 'var(--wc-text-secondary)', fontSize: 11 }}
                        >
                          {rm.filledSeats}/{rm.maxPlayers || rm.maxSeats}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Player Name + 8 Minimalist House Crests (Solo & Online) */}
            {step !== 'hotseat' && (
              <>
                <div>
                  <label className="wc-sheet-field-label">
                    {t.lobby.playerNameLabel}
                  </label>
                  <input
                    type="text"
                    className="wc-clean-input"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder={t.lobby.playerNamePlaceholder}
                    maxLength={24}
                  />
                </div>

                <MinimalHouseCrestRow
                  selectedHouse={selectedHouse}
                  disabledHouses={new Set()}
                  activeHouseLore={activeHouseLore}
                  label={t.lobby.chooseHouseTitle}
                  onPick={handlePickHouse}
                />
              </>
            )}

            {/* Player Count Segmented Bar (Solo & Online Create) */}
            {(step === 'solo' || (step === 'online' && onlineSubTab === 'create')) && (
              <div>
                <div className="wc-sheet-field-label">
                  <span>{t.lobby.playerCountLabel || t.lobby.online.maxSeatsLabel}</span>
                  <span>{mapCaptionText}</span>
                </div>
                <div className="wc-segmented" style={{ width: '100%' }}>
                  {PLAYER_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`wc-segment-item ${
                        playerCount === cnt ? 'is-selected' : ''
                      }`}
                      style={{ flex: 1 }}
                      onClick={() => handleSelectPlayerCount(cnt)}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Hotseat Compact Seat Editor (3..8 Seats) */}
            {step === 'hotseat' && (
              <div>
                <div className="wc-sheet-field-label">
                  <span>{exp.playersCountUnit(hotseatSeats.length)}</span>
                  <span>{mapCaptionText}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    maxHeight: 224,
                    overflowY: 'auto',
                  }}
                >
                  {hotseatSeats.map((seat, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '5px 8px',
                        borderRadius: 11,
                        background: 'var(--wc-surface)',
                        border: '0.5px solid var(--wc-border-subtle)',
                      }}
                    >
                      <HouseSigil house={seat.house} size={24} />
                      <input
                        type="text"
                        value={seat.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setHotseatSeats((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, name: val } : s))
                          );
                        }}
                        placeholder={tpl(t.lobby.hotseat.playerPlaceholder, {
                          index: idx + 1,
                        })}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          height: 28,
                          padding: '0 6px',
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--wc-text)',
                          fontSize: 12.5,
                          outline: 'none',
                        }}
                      />

                      <select
                        value={seat.house}
                        onChange={(e) => {
                          const nextHouse = e.target.value as HouseId;
                          setHotseatSeats((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, house: nextHouse } : s
                            )
                          );
                        }}
                        style={{
                          height: 26,
                          borderRadius: 7,
                          border: '0.5px solid var(--wc-border)',
                          background: 'var(--wc-glass-elevated)',
                          color: 'var(--wc-text)',
                          fontSize: 11,
                          padding: '0 4px',
                        }}
                      >
                        {ALL_HOUSES.map((h) => (
                          <option key={h} value={h}>
                            {getHouseTranslation(t, h).shortName}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className="wc-pill-btn"
                        style={{ height: 24, padding: '0 8px', fontSize: 10.5 }}
                        onClick={() =>
                          setHotseatSeats((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, isAi: !s.isAi } : s
                            )
                          )
                        }
                      >
                        {seat.isAi ? <Bot size={11} /> : <User size={11} />}
                        {seat.isAi ? 'AI' : t.common.human}
                      </button>

                      {hotseatSeats.length > 3 && (
                        <button
                          type="button"
                          className="wc-pill-btn"
                          style={{ width: 24, height: 24, padding: 0 }}
                          onClick={() => removeHotseatSeat(idx)}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {hotseatSeats.length < 8 && (
                  <button
                    type="button"
                    className="wc-pill-btn"
                    style={{ width: '100%', marginTop: 7, height: 30 }}
                    onClick={addHotseatSeat}
                  >
                    <Plus size={12} />
                    {t.lobby.hotseat.addSeatBtn}
                  </button>
                )}
              </div>
            )}

            {/* Collapsed Progressive-Disclosure Advanced Options (Map Scale + Balanced/Classic) */}
            {(step !== 'online' || onlineSubTab === 'create') && (
              <div>
                <button
                  type="button"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11.5,
                    color: 'var(--wc-text-secondary)',
                    padding: '2px 0',
                  }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    setShowAdvanced((v) => !v);
                  }}
                >
                  {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  <span>{exp.advancedOptions}</span>
                </button>

                {showAdvanced && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '10px 11px',
                      borderRadius: 13,
                      background: 'var(--wc-surface)',
                      border: '0.5px solid var(--wc-border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div className="wc-sheet-field-label" style={{ marginBottom: 4 }}>
                        <span>{t.lobby.mapScaleLabel || exp.mapScaleLabel}</span>
                      </div>
                      <div className="wc-segmented" style={{ width: '100%' }}>
                        {MAP_PRESETS.map((mp) => (
                          <button
                            key={mp}
                            type="button"
                            className={`wc-segment-item ${
                              mapPreset === mp ? 'is-selected' : ''
                            }`}
                            style={{ flex: 1, fontSize: 11 }}
                            onClick={() => {
                              soundEngine.playUiTap();
                              setMapPreset(mp);
                            }}
                          >
                            {t.lobby.mapPresets?.[mp]?.shortLabel ??
                              exp.mapScales[mp].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="wc-sheet-field-label" style={{ marginBottom: 4 }}>
                        <span>{t.lobby.online.boardModeLabel}</span>
                      </div>
                      <div className="wc-segmented" style={{ width: '100%' }}>
                        {(['balanced', 'classic'] as BoardSetupMode[]).map((sm) => (
                          <button
                            key={sm}
                            type="button"
                            className={`wc-segment-item ${
                              setupMode === sm ? 'is-selected' : ''
                            }`}
                            style={{ flex: 1, fontSize: 11 }}
                            onClick={() => {
                              soundEngine.playUiTap();
                              setSetupMode(sm);
                            }}
                          >
                            {t.lobby.setupModes[sm].shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Single Bold Primary Launch CTA */}
            {step === 'solo' && (
              <button
                type="button"
                className="wc-primary-btn"
                style={{ width: '100%', height: 44 }}
                onClick={() => {
                  soundEngine.playBadgeClaim();
                  const cleanName = nameDraft.trim() || t.lobby.defaultPlayerName;
                  const aiCount = Math.max(
                    2,
                    Math.min(7, playerCount - 1)
                  ) as 2 | 3 | 4 | 5 | 6 | 7;
                  controller.startSoloGame({
                    playerName: cleanName,
                    house: selectedHouse,
                    aiCount,
                    maxPlayers: playerCount,
                    mapPreset,
                    setupMode,
                  });
                }}
              >
                {t.lobby.solo.startSoloBtn}
              </button>
            )}

            {step === 'online' && onlineSubTab === 'create' && (
              <button
                type="button"
                className="wc-primary-btn"
                style={{ width: '100%', height: 44 }}
                onClick={() => {
                  soundEngine.playBadgeClaim();
                  const cleanName = nameDraft.trim() || t.lobby.defaultPlayerName;
                  controller.setPlayerProfile(cleanName, selectedHouse);
                  controller.createRoom({
                    playerName: cleanName,
                    house: selectedHouse,
                    maxSeats: playerCount,
                    maxPlayers: playerCount,
                    mapPreset,
                    setupMode,
                  });
                }}
              >
                {t.lobby.online.createRoomBtn}
              </button>
            )}

            {step === 'online' && onlineSubTab === 'join' && (
              <button
                type="button"
                className="wc-primary-btn"
                style={{ width: '100%', height: 44 }}
                disabled={joinCode.trim().length < 3}
                onClick={() => {
                  soundEngine.playUiTap();
                  const cleanName = nameDraft.trim() || t.lobby.defaultPlayerName;
                  controller.joinRoom({
                    roomCode: joinCode.trim(),
                    playerName: cleanName,
                    house: selectedHouse,
                  });
                }}
              >
                {t.lobby.online.joinRoomBtn}
              </button>
            )}

            {step === 'hotseat' && (
              <button
                type="button"
                className="wc-primary-btn"
                style={{ width: '100%', height: 44 }}
                onClick={() => {
                  soundEngine.playBadgeClaim();
                  const finalized = hotseatSeats.map((s, idx) => ({
                    ...s,
                    name:
                      s.name.trim() ||
                      (s.isAi
                        ? getHouseTranslation(t, s.house).aiLordName
                        : tpl(t.lobby.hotseat.playerPlaceholder, { index: idx + 1 })),
                  }));
                  controller.startHotseatGame({
                    players: finalized,
                    mapPreset,
                    setupMode,
                  });
                }}
              >
                {t.lobby.hotseat.startHotseatBtn}
              </button>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

/** Single ultra-clean horizontal row of 8 circular House crests + 1 crisp motto line */
const MinimalHouseCrestRow: React.FC<{
  selectedHouse: HouseId;
  disabledHouses: Set<HouseId>;
  activeHouseLore: ReturnType<typeof getHouseTranslation>;
  label: string;
  onPick: (house: HouseId) => void;
}> = ({ selectedHouse, disabledHouses, activeHouseLore, label, onPick }) => (
  <div>
    <div className="wc-sheet-field-label">
      <span>{label}</span>
      <span style={{ color: 'var(--wc-text)', fontWeight: 600 }}>
        {activeHouseLore.name}
      </span>
    </div>

    <div className="wc-crest-row">
      {ALL_HOUSES.map((house) => {
        const selected = selectedHouse === house;
        const taken = disabledHouses.has(house);
        return (
          <button
            key={house}
            type="button"
            disabled={taken}
            className={`wc-crest-dot ${selected ? 'is-selected' : ''}`}
            title={house}
            aria-label={house}
            onClick={() => onPick(house)}
          >
            <HouseSigil house={house} size={34} />
          </button>
        );
      })}
    </div>

    <div
      style={{
        marginTop: 7,
        fontSize: 11.5,
        color: 'var(--wc-text-secondary)',
        textAlign: 'center',
        letterSpacing: '0.02em',
      }}
    >
      {activeHouseLore.seat} · “{activeHouseLore.words}”
    </div>
  </div>
);

/** Hotseat Privacy Shield Modal between local human turns */
export const HotseatPrivacyOverlay: React.FC<{
  controller: GameClientController;
  t: TranslationBundle;
}> = ({ controller, t }) => {
  if (!controller.hotseatPrivacyLocked || !controller.hotseatPendingPlayer) {
    return null;
  }

  const pending = controller.hotseatPendingPlayer;
  const hText = getHouseTranslation(t, pending.house);

  return (
    <div className="wc-modal-backdrop wc-hud-interactive">
      <div
        className="wc-modal-sheet"
        style={{
          maxWidth: 420,
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 11px',
            borderRadius: 999,
            background: 'var(--wc-surface)',
            border: '0.5px solid var(--wc-border)',
            color: 'var(--wc-text-secondary)',
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          <Lock size={12} />
          {t.lobby.hotseatPrivacy.badge}
        </div>

        <HouseSigil house={pending.house} size={60} />

        <div className="wc-serif" style={{ fontSize: 19, fontWeight: 700 }}>
          {tpl(t.lobby.hotseatPrivacy.passPrompt, {
            player: pending.name,
            house: hText.name,
          })}
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--wc-text-secondary)' }}>
          {t.lobby.hotseatPrivacy.subtitle}
        </div>

        <button
          type="button"
          className="wc-primary-btn"
          style={{ width: '100%', height: 42, marginTop: 6 }}
          onClick={() => {
            soundEngine.playTurnChime();
            controller.unlockHotseatHand();
          }}
        >
          <Shield size={15} />
          {tpl(t.lobby.hotseatPrivacy.unlockBtn, { player: pending.name })}
        </button>
      </div>
    </div>
  );
};
