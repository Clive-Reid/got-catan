import React, { useEffect, useState } from 'react';
import {
  BookOpen,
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
  Trash2,
  User,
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
import { AlmanacModal } from './AlmanacModal';
import { HouseSigil } from './HouseSigil';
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

/**
 * Plate 1 — Sunlit Frosted Alabaster-Vellum Lobby & Match Setup Panel:
 * - Floating left frosted-vellum card (~376px) beside the wide open sunlit 3D Westeros island
 * - True macOS segmented pills for Play Mode (Solo AI | Pass & Play | Online) & Players (4..8)
 * - Clean 4 × 2 sunlit ivory House selection cards with hand-inked watercolor crests
 * - Warm burnished antique-gold primary CTA + discreet top-right Rules / Language / Theme pills
 */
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

  const [mode, setMode] = useState<PlayMode>('solo');
  const [onlineSubTab, setOnlineSubTab] = useState<'create' | 'join'>('create');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLanPopover, setShowLanPopover] = useState(false);
  const [showRules, setShowRules] = useState(false);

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

  const [hotseatSeats, setHotseatSeats] = useState<HotseatPlayerSeatConfig[]>(
    () =>
      ALL_HOUSES.slice(0, 4).map((h, i) => ({
        name: '',
        house: h,
        isAi: i >= 2,
      }))
  );

  // Keep default player name localized across all 5 languages unless user typed a custom handle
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

  // Auto-open Online Join tab when launched with `?room=CODE` invite link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('room');
    if (param && param.trim().length >= 3) {
      setMode('online');
      setOnlineSubTab('join');
      setJoinCode(param.trim().toUpperCase().slice(0, 4));
    }
  }, []);

  const handleSelectPlayerCount = (count: MaxPlayerCount) => {
    soundEngine.playUiTap();
    setPlayerCount(count);
    setMapPreset(recommendedMapPreset(count));
    if (mode === 'hotseat') {
      setHotseatSeats((prev) => {
        if (prev.length === count) return prev;
        if (prev.length > count) return prev.slice(0, count);
        const used = new Set(prev.map((s) => s.house));
        const next = [...prev];
        while (next.length < count) {
          const nextHouse =
            ALL_HOUSES.find((h) => !used.has(h)) ?? ALL_HOUSES[next.length % ALL_HOUSES.length];
          used.add(nextHouse);
          next.push({ name: '', house: nextHouse, isAi: false });
        }
        return next;
      });
    }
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
    const clamped = Math.max(4, Math.min(8, nextList.length)) as MaxPlayerCount;
    setPlayerCount(clamped);
    setMapPreset(recommendedMapPreset(nextList.length));
  };

  const removeHotseatSeat = (idx: number) => {
    if (hotseatSeats.length <= 3) return;
    soundEngine.playUiTap();
    const nextList = hotseatSeats.filter((_, i) => i !== idx);
    setHotseatSeats(nextList);
    if (nextList.length >= 4) {
      setPlayerCount(nextList.length as MaxPlayerCount);
    }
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

  const titleParts = t.app.title.split(/[:：]/).map((s) => s.trim()).filter(Boolean);
  const headlineMain = titleParts[0] || t.app.title;
  const headlineSub = titleParts[1] || t.app.subtitle;

  return (
    <div className="wc-lobby-overlay">
      {/* Discreet Top Bar — strictly clears the 30px native macOS hover drag bar */}
      <header className="wc-lobby-topbar">
        <div />
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`wc-utility-pill-btn wc-hud-interactive ${
              showRules ? 'is-active' : ''
            }`}
            onClick={() => {
              soundEngine.playUiTap();
              setShowRules((v) => !v);
            }}
          >
            <BookOpen size={13} />
            <span>{t.hud.almanacBtn}</span>
          </button>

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

            <span className="wc-util-sep" aria-hidden="true" />

            <button
              type="button"
              className="wc-lang-btn wc-util-icon-btn"
              title={t.hud.themes[lightingTheme].tooltip}
              aria-label={t.hud.themes[lightingTheme].tooltip}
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
              className="wc-lang-btn wc-util-icon-btn"
              title={muted ? t.hud.soundOffTooltip : t.hud.soundOnTooltip}
              aria-label={muted ? t.hud.soundOffTooltip : t.hud.soundOnTooltip}
              onClick={onToggleMute}
            >
              {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
          </div>
        </div>
      </header>

      {/* Plate 1 Composition: Floating Left Alabaster-Vellum Panel Beside Open Sunlit 3D Map */}
      <main className="wc-lobby-split-stage">
        <section
          className="wc-glass-liquid wc-lobby-panel wc-hud-interactive"
          aria-label={t.app.title}
        >
          {/* Engraved Bronze Title + Hairline Crest Divider */}
          <div className="wc-lobby-brand-head">
            <h1 className="wc-serif wc-lobby-brand-title">{headlineMain}</h1>
            <div className="wc-serif wc-lobby-brand-sub">{headlineSub}</div>
            <div className="wc-lobby-crest-rule" aria-hidden="true">
              <span className="wc-lobby-rule-line" />
              <HouseSigil house={selectedHouse} size={22} variant="watercolor" />
              <span className="wc-lobby-rule-line" />
            </div>
          </div>

          {/* Inline Error Alert */}
          {controller.error && (
            <div
              style={{
                padding: '7px 11px',
                borderRadius: 12,
                border: '0.5px solid rgba(158, 27, 27, 0.36)',
                background: 'var(--wc-danger-bg)',
                color: 'var(--wc-danger)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 11.5,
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <div className="wc-lobby-eyebrow">
                    {t.lobby.online.roomCouncilTitle}
                  </div>
                  <div
                    className="wc-serif wc-tabular"
                    style={{
                      fontSize: 24,
                      fontWeight: 700,
                      letterSpacing: '0.18em',
                      color: 'var(--wc-gold-bright)',
                      marginTop: 2,
                    }}
                  >
                    {lobby.roomCode}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    position: 'relative',
                  }}
                >
                  {controller.inviteUrl && (
                    <button
                      type="button"
                      className="wc-pill-btn"
                      style={{ height: 30, padding: '0 11px' }}
                      onClick={() => void copyText(controller.inviteUrl!)}
                    >
                      {copiedUrl === controller.inviteUrl ? (
                        <Check size={12} color="var(--wc-success)" />
                      ) : (
                        <Copy size={12} />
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
                        style={{ height: 30, padding: '0 9px' }}
                        title={exp.lanTooltip}
                        onClick={() => {
                          soundEngine.playUiTap();
                          setShowLanPopover((v) => !v);
                        }}
                      >
                        <Wifi size={12} />
                        <span>LAN</span>
                      </button>

                      {showLanPopover && (
                        <div
                          className="wc-glass-elevated"
                          style={{
                            position: 'absolute',
                            top: 36,
                            right: 0,
                            width: 264,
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

              {/* Seat Roster */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 204,
                  overflowY: 'auto',
                }}
              >
                {lobby.seats.map((seat) => {
                  const occupied = Boolean(seat.playerId && seat.house);
                  const hText = seat.house
                    ? getHouseTranslation(t, seat.house)
                    : null;
                  return (
                    <div
                      key={seat.seatIndex}
                      className="wc-lobby-seat-row"
                      style={{
                        borderColor:
                          seat.playerId === controller.playerId
                            ? 'var(--wc-border-gold)'
                            : undefined,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          minWidth: 0,
                        }}
                      >
                        {seat.house ? (
                          <HouseSigil house={seat.house} size={24} variant="shield" />
                        ) : (
                          <div
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              border: '1px dashed var(--wc-border)',
                            }}
                          />
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 12.5,
                              fontWeight: 620,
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
                            <div
                              style={{
                                fontSize: 10.5,
                                color: 'var(--wc-text-secondary)',
                              }}
                            >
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

              {/* 4 × 2 House Cards for Room */}
              <HouseWatercolorGrid
                selectedHouse={selectedHouse}
                disabledHouses={takenHousesByOthers}
                label={t.lobby.chooseHouseTitle}
                t={t}
                onPick={handlePickHouse}
              />

              {/* Host Player Count */}
              {controller.isHost && (
                <div>
                  <div className="wc-sheet-field-label">
                    <span className="wc-lobby-eyebrow">
                      {t.lobby.playerCountLabel || t.lobby.online.maxSeatsLabel}
                    </span>
                    <span>
                      {t.lobby.mapPresets?.[lobby.mapPreset || 'standard_19']
                        ?.hexBadge ??
                        exp.mapScales[lobby.mapPreset || 'standard_19']
                          .hexCountLabel}
                    </span>
                  </div>
                  <div className="wc-segmented" style={{ width: '100%' }}>
                    {PLAYER_COUNTS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={`wc-segment-item ${
                          (lobby.maxPlayers || lobby.maxSeats) === cnt
                            ? 'is-selected'
                            : ''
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

              {/* Room Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{ height: 40, padding: '0 14px' }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    controller.leaveRoom();
                  }}
                >
                  {t.lobby.online.leaveRoomBtn}
                </button>

                {controller.isHost ? (
                  <button
                    type="button"
                    className="wc-primary-btn"
                    style={{ flex: 1 }}
                    disabled={
                      lobby.seats.filter((s) => Boolean(s.playerId)).length < 3
                    }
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
          ) : (
            /* ==============================================================
               VIEW B: Plate 1 Direct 1-Screen Setup Panel
               ============================================================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* 1. PLAY MODE macOS Segmented Control */}
              <div>
                <div className="wc-sheet-field-label">
                  <span className="wc-lobby-eyebrow">{exp.playModeEyebrow}</span>
                </div>
                <div className="wc-segmented" style={{ width: '100%' }}>
                  {(['solo', 'hotseat', 'online'] as PlayMode[]).map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      data-lobby-mode={pm}
                      className={`wc-segment-item ${
                        mode === pm ? 'is-selected' : ''
                      }`}
                      style={{ flex: 1 }}
                      onClick={() => {
                        soundEngine.playUiTap();
                        setMode(pm);
                        if (pm === 'online' && onlineSubTab === 'join') {
                          void controller.refreshRooms();
                        }
                      }}
                    >
                      {t.lobby.modes[pm].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Online Create / Join Sub-Switch */}
              {mode === 'online' && (
                <div className="wc-segmented" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`wc-segment-item ${
                      onlineSubTab === 'create' ? 'is-selected' : ''
                    }`}
                    style={{ flex: 1, fontSize: 11.5 }}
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
                    style={{ flex: 1, fontSize: 11.5 }}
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

              {/* 2. PLAYERS Segmented Control (4..8) */}
              {(mode !== 'online' || onlineSubTab === 'create') && (
                <div>
                  <div className="wc-sheet-field-label">
                    <span className="wc-lobby-eyebrow">
                      {t.lobby.playerCountLabel || t.lobby.online.maxSeatsLabel}
                    </span>
                    <span style={{ fontSize: 10.5, color: 'var(--wc-gold)' }}>
                      {mapCaptionText}
                    </span>
                  </div>
                  <div className="wc-segmented" style={{ width: '100%' }}>
                    {PLAYER_COUNTS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        data-player-count={cnt}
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

              {/* Online Join Code & Live Rooms */}
              {mode === 'online' && onlineSubTab === 'join' && (
                <div>
                  <div className="wc-sheet-field-label">
                    <span className="wc-lobby-eyebrow">
                      {t.lobby.online.roomCodeLabel}
                    </span>
                    <button
                      type="button"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 11,
                        color: 'var(--wc-gold)',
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
                        marginTop: 7,
                      }}
                    >
                      {controller.publicRooms.slice(0, 3).map((rm) => (
                        <button
                          key={rm.roomCode}
                          type="button"
                          className="wc-lobby-seat-row"
                          onClick={() => {
                            soundEngine.playUiTap();
                            controller.joinRoom({
                              roomCode: rm.roomCode,
                              playerName:
                                nameDraft.trim() || t.lobby.defaultPlayerName,
                              house: selectedHouse,
                            });
                          }}
                        >
                          <span style={{ fontSize: 12 }}>
                            <strong className="wc-serif">{rm.roomCode}</strong> ·{' '}
                            {rm.hostName}
                          </span>
                          <span
                            className="wc-tabular"
                            style={{
                              color: 'var(--wc-text-secondary)',
                              fontSize: 11,
                            }}
                          >
                            {rm.filledSeats}/{rm.maxPlayers || rm.maxSeats}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. CHOOSE YOUR HOUSE — Plate 1 4 × 2 Ivory Watercolor Card Grid */}
              {mode !== 'hotseat' && (
                <HouseWatercolorGrid
                  selectedHouse={selectedHouse}
                  disabledHouses={new Set()}
                  label={t.lobby.chooseHouseTitle}
                  t={t}
                  onPick={handlePickHouse}
                />
              )}

              {/* Hotseat Seat Roster */}
              {mode === 'hotseat' && (
                <div>
                  <div className="wc-sheet-field-label">
                    <span className="wc-lobby-eyebrow">
                      {exp.playersCountUnit(hotseatSeats.length)}
                    </span>
                    <span style={{ fontSize: 10.5, color: 'var(--wc-text-secondary)' }}>
                      {t.lobby.modes.hotseat.label}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      maxHeight: 204,
                      overflowY: 'auto',
                    }}
                  >
                    {hotseatSeats.map((seat, idx) => (
                      <div key={idx} className="wc-lobby-seat-row" style={{ gap: 6 }}>
                        <HouseSigil house={seat.house} size={22} variant="shield" />
                        <input
                          type="text"
                          value={seat.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setHotseatSeats((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, name: val } : s
                              )
                            );
                          }}
                          placeholder={tpl(t.lobby.hotseat.playerPlaceholder, {
                            index: idx + 1,
                          })}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            height: 26,
                            padding: '0 4px',
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--wc-text)',
                            fontSize: 12,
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
                            height: 24,
                            borderRadius: 7,
                            border: '0.5px solid var(--wc-border)',
                            background: 'var(--wc-card-ivory)',
                            color: 'var(--wc-text)',
                            fontSize: 10.5,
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
                          style={{ height: 24, padding: '0 7px', fontSize: 10.5 }}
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
                      style={{ width: '100%', marginTop: 6, height: 28 }}
                      onClick={addHotseatSeat}
                    >
                      <Plus size={12} />
                      {t.lobby.hotseat.addSeatBtn}
                    </button>
                  )}
                </div>
              )}

              {/* Collapsible Advanced Drawer (Player Name, Map Scale, Board Mode) */}
              {showAdvanced && (
                <div className="wc-lobby-advanced-box">
                  {mode !== 'hotseat' && (
                    <div>
                      <label className="wc-sheet-field-label" style={{ marginBottom: 4 }}>
                        <span>{t.lobby.playerNameLabel}</span>
                      </label>
                      <input
                        type="text"
                        className="wc-clean-input"
                        style={{ height: 34, fontSize: 12.5 }}
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        placeholder={t.lobby.playerNamePlaceholder}
                        maxLength={24}
                      />
                    </div>
                  )}

                  {(mode !== 'online' || onlineSubTab === 'create') && (
                    <>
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
                    </>
                  )}
                </div>
              )}

              {/* Bottom Action Row — Plate 1 Burnished Gold Primary Pill + Subtle Secondary Action */}
              <div className="wc-lobby-cta-row">
                {mode === 'solo' && (
                  <button
                    type="button"
                    className="wc-primary-btn"
                    style={{ flex: 1, height: 42 }}
                    onClick={() => {
                      soundEngine.playBadgeClaim();
                      const cleanName =
                        nameDraft.trim() || t.lobby.defaultPlayerName;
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

                {mode === 'online' && onlineSubTab === 'create' && (
                  <button
                    type="button"
                    className="wc-primary-btn"
                    style={{ flex: 1, height: 42 }}
                    onClick={() => {
                      soundEngine.playBadgeClaim();
                      const cleanName =
                        nameDraft.trim() || t.lobby.defaultPlayerName;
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

                {mode === 'online' && onlineSubTab === 'join' && (
                  <button
                    type="button"
                    className="wc-primary-btn"
                    style={{ flex: 1, height: 42 }}
                    disabled={joinCode.trim().length < 3}
                    onClick={() => {
                      soundEngine.playUiTap();
                      const cleanName =
                        nameDraft.trim() || t.lobby.defaultPlayerName;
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

                {mode === 'hotseat' && (
                  <button
                    type="button"
                    className="wc-primary-btn"
                    style={{ flex: 1, height: 42 }}
                    onClick={() => {
                      soundEngine.playBadgeClaim();
                      const finalized = hotseatSeats.map((s, idx) => ({
                        ...s,
                        name:
                          s.name.trim() ||
                          (s.isAi
                            ? getHouseTranslation(t, s.house).aiLordName
                            : tpl(t.lobby.hotseat.playerPlaceholder, {
                                index: idx + 1,
                              })),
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

                <button
                  type="button"
                  className="wc-lobby-secondary-link"
                  onClick={() => {
                    soundEngine.playUiTap();
                    setShowAdvanced((v) => !v);
                  }}
                >
                  <span>{exp.advancedOptions}</span>
                  {showAdvanced ? (
                    <ChevronUp size={13} />
                  ) : (
                    <ChevronDown size={13} />
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Quick Almanac / Rules Drawer Accessible Right From Lobby Top-Right */}
      <AlmanacModal open={showRules} t={t} onClose={() => setShowRules(false)} />
    </div>
  );
};

/** Plate 1 Signature 4 × 2 Ivory Tactile House Selection Grid */
const HouseWatercolorGrid: React.FC<{
  selectedHouse: HouseId;
  disabledHouses: Set<HouseId>;
  label: string;
  t: TranslationBundle;
  onPick: (house: HouseId) => void;
}> = ({ selectedHouse, disabledHouses, label, t, onPick }) => {
  const activeHouseLore = getHouseTranslation(t, selectedHouse);

  return (
    <div>
      <div className="wc-sheet-field-label">
        <span className="wc-lobby-eyebrow">{label}</span>
        <span style={{ fontSize: 11, color: 'var(--wc-gold)', fontWeight: 600 }}>
          {activeHouseLore.seat}
        </span>
      </div>

      <div className="wc-house-card-grid">
        {ALL_HOUSES.map((house) => {
          const selected = selectedHouse === house;
          const taken = disabledHouses.has(house);
          const hText = getHouseTranslation(t, house);
          return (
            <button
              key={house}
              type="button"
              disabled={taken}
              data-house-option={house}
              className={`wc-house-tile ${selected ? 'is-selected' : ''}`}
              title={`${hText.name} — “${hText.words}”`}
              aria-label={hText.name}
              aria-pressed={selected}
              onClick={() => onPick(house)}
            >
              <HouseSigil house={house} size={38} variant="watercolor" />
              <span className="wc-house-tile-name">{hText.shortName}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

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

        <HouseSigil house={pending.house} size={60} variant="shield" />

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
