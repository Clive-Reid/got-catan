import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, PlusCircle, ScrollText, X } from 'lucide-react';
import type {
  ClientAction,
  ClientGameView,
  DevCardInstance,
  DevCardType,
  PlayableDevCardType,
  PublicPlayerView,
  ResourceType,
  VpCardId,
} from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import {
  assignDevCardVariantIndices,
  DEV_CARD_VARIANTS,
  getDevCardVariant,
  getLocalizedCardTitle,
} from './cardArtwork';
import { TarotDevCard } from './DevCardArt';
import { RESOURCE_ORDER, RESOURCE_VISUALS, ResourceIcon } from './ResourceIcon';
import { getExpansionStrings, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface DevCardModalProps {
  open: boolean;
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  t: TranslationBundle;
  onAction: (action: ClientAction) => void;
  onClose: () => void;
}

const GALLERY_SPEC: Array<{ type: DevCardType; vpCardId?: VpCardId }> = [
  { type: 'knight' },
  { type: 'road_building' },
  { type: 'year_of_plenty' },
  { type: 'monopoly' },
  { type: 'victory_point', vpCardId: 'iron_throne' },
];

/**
 * Collector-Grade Tarot Development Card Fan Showcase & 3D Flip Reveal (#103)
 * - Floating Transparent Liquid-Glass showcase keeping the live 3D island refracting behind it
 * - Arched Collector Fan with live 3D perspective tilt & metallic foil light sweep
 * - 3D Card-Flip Reveal (rotateY 180deg -> 0deg) whenever recruiting a new card
 * - Built-in "Deck Gallery / 典藏圖鑑" tab to inspect all 5 card artworks + all 5 VP Relics anytime!
 */
export const DevCardModal: React.FC<DevCardModalProps> = ({
  open,
  game,
  selfPlayer,
  t,
  onAction,
  onClose,
}) => {
  const cards = (selfPlayer?.devCards ?? []).filter((c) => !c.played);
  const [tab, setTab] = useState<'hand' | 'gallery'>(
    cards.length > 0 ? 'hand' : 'gallery'
  );
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSelfId, setPrevSelfId] = useState<string | null>(
    selfPlayer?.id ?? null
  );
  const [configuringCard, setConfiguringCard] = useState<DevCardInstance | null>(
    null
  );
  const [plentyPicks, setPlentyPicks] = useState<ResourceType[]>([]);
  const [monopolyPick, setMonopolyPick] = useState<ResourceType>('ore');
  const [newlyDrawnIds, setNewlyDrawnIds] = useState<Set<string>>(new Set());
  const [galleryActiveType, setGalleryActiveType] =
    useState<DevCardType>('victory_point');
  const [galleryVariantIdx, setGalleryVariantIdx] = useState<
    Record<DevCardType, number>
  >({
    knight: 0,
    road_building: 0,
    year_of_plenty: 0,
    monopoly: 0,
    victory_point: 3, // Red Keep Iron Throne default
  });

  // Deterministic non-repeating variant index per Development Card instance in hand
  const handVariantMap = useMemo(
    () => assignDevCardVariantIndices(cards),
    [cards]
  );

  // Synchronously sync default tab on every open/seat transition (zero flash frame!)
  // When holding 0 cards, immediately showcase the Collector Tarot Fan Gallery!
  const currentSelfId = selfPlayer?.id ?? null;
  if (open !== prevOpen || currentSelfId !== prevSelfId) {
    setPrevOpen(open);
    setPrevSelfId(currentSelfId);
    if (open) {
      setTab(cards.length > 0 ? 'hand' : 'gallery');
      setConfiguringCard(null);
    }
  }

  const prevCardIdsRef = useRef<Set<string>>(new Set(cards.map((c) => c.id)));
  const exp = getExpansionStrings(t.locale);

  // Detect newly drawn cards so they perform the 3D Iron-Throne Card-Flip Reveal!
  useEffect(() => {
    const prev = prevCardIdsRef.current;
    const added = cards.filter((c) => !prev.has(c.id)).map((c) => c.id);
    if (added.length > 0) {
      setTab('hand');
      setNewlyDrawnIds(new Set(added));
      const timer = window.setTimeout(() => setNewlyDrawnIds(new Set()), 1100);
      prevCardIdsRef.current = new Set(cards.map((c) => c.id));
      return () => window.clearTimeout(timer);
    }
    prevCardIdsRef.current = new Set(cards.map((c) => c.id));
  }, [cards.map((c) => c.id).join(',')]);

  if (!open) return null;

  const playableTypes = new Set<PlayableDevCardType>(
    game.validMoves.playableDevCards
  );
  const isMyTurn = Boolean(selfPlayer && game.activePlayerId === selfPlayer.id);

  const canPlayInstance = (
    card: DevCardInstance
  ): { ok: boolean; reason: string } => {
    if (card.type === 'victory_point') {
      return { ok: false, reason: t.actionDock.disabledReasons.vpAutoRevealed };
    }
    if (!isMyTurn) {
      return { ok: false, reason: t.actionDock.disabledReasons.notYourTurn };
    }
    if (selfPlayer?.hasPlayedDevCardThisTurn) {
      return {
        ok: false,
        reason: t.actionDock.disabledReasons.oneDevCardPerTurn,
      };
    }
    if (card.boughtOnTurn === game.turnNumber) {
      return {
        ok: false,
        reason: t.actionDock.disabledReasons.boughtThisTurn,
      };
    }
    if (!playableTypes.has(card.type)) {
      return { ok: false, reason: t.actionDock.disabledReasons.mustRollFirst };
    }
    return { ok: true, reason: '' };
  };

  const handlePlayCard = (card: DevCardInstance) => {
    const check = canPlayInstance(card);
    if (!check.ok) {
      soundEngine.playError();
      return;
    }

    if (card.type === 'knight') {
      soundEngine.playNightKingHorn();
      onAction({ type: 'play_knight', cardId: card.id });
      onClose();
      return;
    }
    if (card.type === 'road_building') {
      soundEngine.playCardDraw();
      onAction({ type: 'play_road_building', cardId: card.id });
      onClose();
      return;
    }
    if (card.type === 'year_of_plenty') {
      soundEngine.playUiTap();
      setPlentyPicks([]);
      setConfiguringCard(card);
      return;
    }
    if (card.type === 'monopoly') {
      soundEngine.playUiTap();
      setConfiguringCard(card);
    }
  };

  const totalBankCards = RESOURCE_ORDER.reduce(
    (sum, r) => sum + (game.bank[r] ?? 0),
    0
  );
  const requiredPlentyPicks = Math.min(2, totalBankCards);

  const addPlentyPick = (res: ResourceType) => {
    if (plentyPicks.length >= requiredPlentyPicks) return;
    const alreadyPicked = plentyPicks.filter((r) => r === res).length;
    if ((game.bank[res] ?? 0) <= alreadyPicked) {
      soundEngine.playError();
      return;
    }
    soundEngine.playUiTap();
    setPlentyPicks((prev) => [...prev, res]);
  };

  const computeFanMetrics = (index: number, total: number) => {
    if (total <= 1) return { angle: 0, liftY: 0 };
    const mid = (total - 1) / 2;
    const norm = (index - mid) / Math.max(1, mid);
    const maxAngle = Math.min(9, total * 2.2);
    return {
      angle: norm * maxAngle,
      liftY: Math.pow(norm, 2) * 14,
    };
  };

  return (
    <div
      className="wc-tarot-showcase-backdrop wc-hud-interactive"
      onClick={() => {
        soundEngine.playUiTap();
        onClose();
      }}
    >
      <section
        className="wc-tarot-showcase-shell"
        aria-label={t.devCards.drawerTitle}
        data-active-tab={tab}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Showcase Header */}
        <div className="wc-tarot-showcase-header">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minWidth: 0,
              flex: '1 1 320px',
            }}
          >
            <ScrollText
              size={18}
              color="var(--wc-gold-bright)"
              style={{ flexShrink: 0 }}
            />
            <div style={{ minWidth: 0 }}>
              <div className="wc-serif" style={{ fontSize: 16, fontWeight: 700 }}>
                {t.devCards.drawerTitle}
              </div>
              <div style={{ fontSize: 11, color: 'var(--wc-text-secondary)' }}>
                {tpl(t.devCards.deckRemainingLabel, { count: game.devDeckCount })} ·{' '}
                {t.devCards.onePerTurnNotice}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexShrink: 0,
            }}
          >
            {/* Segmented Tab Switcher: Hand vs Deck Gallery */}
            <div className="wc-segmented">
              <button
                type="button"
                data-dev-tab="hand"
                className={`wc-segment-item ${tab === 'hand' ? 'is-selected' : ''}`}
                onClick={() => {
                  soundEngine.playUiTap();
                  setTab('hand');
                }}
              >
                <ScrollText size={12} />
                <span>
                  {exp.tarotMyHandTab} ({cards.length})
                </span>
              </button>
              <button
                type="button"
                data-dev-tab="gallery"
                className={`wc-segment-item ${
                  tab === 'gallery' ? 'is-selected' : ''
                }`}
                onClick={() => {
                  soundEngine.playUiTap();
                  setTab('gallery');
                }}
              >
                <BookMarked size={12} />
                <span>{exp.tarotGalleryTab}</span>
              </button>
            </div>

            {game.validMoves.canBuyDevCard && (
              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 34, padding: '0 14px', fontSize: 12 }}
                onClick={() => {
                  soundEngine.playCardDraw();
                  onAction({ type: 'buy_dev_card' });
                }}
              >
                <PlusCircle size={14} />
                {t.devCards.buyBtn}
              </button>
            )}

            <button
              type="button"
              className="wc-circle-glass-btn"
              style={{ width: 32, height: 32 }}
              onClick={() => {
                soundEngine.playUiTap();
                onClose();
              }}
              aria-label={t.common.close}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Arched Collector Tarot Fan Stage */}
        {tab === 'hand' ? (
          cards.length === 0 ? (
            <div className="wc-tarot-empty-state">
              <div style={{ fontSize: 13, color: 'var(--wc-text-secondary)' }}>
                {t.actionDock.emptyDevCards}
              </div>
              <button
                type="button"
                className="wc-pill-btn is-active"
                style={{ height: 34, padding: '0 16px' }}
                onClick={() => {
                  soundEngine.playUiTap();
                  setTab('gallery');
                }}
              >
                <BookMarked size={13} />
                {exp.tarotGalleryTab}
              </button>
            </div>
          ) : (
            <div
              className={`wc-tarot-fan-stage ${
                cards.length <= 5 ? 'is-compact-fan' : ''
              }`}
            >
              {cards.map((card, idx) => {
                const cardText = t.devCards.cards[card.type];
                const relicText =
                  card.type === 'victory_point' && card.vpCardId
                    ? t.devCards.vpRelics[card.vpCardId]
                    : null;
                const check = canPlayInstance(card);
                const boughtNow =
                  card.type !== 'victory_point' &&
                  card.boughtOnTurn === game.turnNumber;
                const { angle, liftY } = computeFanMetrics(idx, cards.length);

                const vIdx = handVariantMap.get(card.id) ?? 0;
                const artVariant = getDevCardVariant(
                  card.type,
                  vIdx,
                  card.vpCardId
                );
                const flavorTitle = getLocalizedCardTitle(artVariant, t.locale);

                return (
                  <TarotDevCard
                    key={card.id}
                    type={card.type}
                    vpCardId={card.vpCardId}
                    variantIndex={vIdx}
                    customArtUrl={artVariant.src}
                    title={cardText.name}
                    flavorTitle={flavorTitle}
                    subtitle={cardText.catanName}
                    description={
                      relicText ? relicText.description : cardText.shortDesc
                    }
                    badgeText={
                      card.type === 'victory_point'
                        ? '+1 VP'
                        : boughtNow
                        ? t.actionDock.boughtThisTurnTag
                        : check.ok
                        ? t.actionDock.playableTag
                        : undefined
                    }
                    badgeVariant={
                      card.type === 'victory_point'
                        ? 'vp'
                        : boughtNow
                        ? 'locked'
                        : 'playable'
                    }
                    actionLabel={
                      card.type === 'victory_point'
                        ? undefined
                        : t.devCards.playBtn
                    }
                    actionDisabled={!check.ok}
                    actionTooltip={check.reason}
                    fanAngle={angle}
                    fanLiftY={liftY}
                    isNewFlip={newlyDrawnIds.has(card.id)}
                    onAction={() => handlePlayCard(card)}
                  />
                );
              })}
            </div>
          )
        ) : (
          /* 15-Card Non-Repeating Westeros Tarot Deck Gallery (Click any card or pill to cycle all 15 paintings!) */
          <div
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <div className="wc-tarot-fan-stage is-compact-fan">
              {GALLERY_SPEC.map((spec, idx) => {
                const cardText = t.devCards.cards[spec.type];
                const variants = DEV_CARD_VARIANTS[spec.type];
                const vIdx = galleryVariantIdx[spec.type] ?? 0;
                const activeVariant = variants[vIdx % variants.length];
                const flavorTitle = getLocalizedCardTitle(
                  activeVariant,
                  t.locale
                );
                const { angle, liftY } = computeFanMetrics(
                  idx,
                  GALLERY_SPEC.length
                );

                return (
                  <TarotDevCard
                    key={`${spec.type}-${activeVariant.id}`}
                    type={spec.type}
                    variantIndex={vIdx}
                    customArtUrl={activeVariant.src}
                    title={cardText.name}
                    flavorTitle={flavorTitle}
                    subtitle={cardText.catanName}
                    description={cardText.shortDesc}
                    badgeText={`${vIdx + 1}/${variants.length}`}
                    badgeVariant={spec.type === 'victory_point' ? 'vp' : 'deck'}
                    fanAngle={angle}
                    fanLiftY={liftY}
                    onCardClick={() => {
                      soundEngine.playBezelTick();
                      setGalleryActiveType(spec.type);
                      setGalleryVariantIdx((prev) => ({
                        ...prev,
                        [spec.type]: (prev[spec.type] + 1) % variants.length,
                      }));
                    }}
                  />
                );
              })}
            </div>

            {/* Interactive 15-Card Westeros Painting Switcher (All 5 VP + 4 Knights + 2 Roads + 2 Monopoly + 2 Plenty!) */}
            <div className="wc-gallery-switcher-wrap">
              <div className="wc-relic-switcher">
                {GALLERY_SPEC.map((spec) => (
                  <button
                    key={spec.type}
                    type="button"
                    className={`wc-pill-btn ${
                      galleryActiveType === spec.type ? 'is-active' : ''
                    }`}
                    style={{ height: 26, fontSize: 10.5, padding: '0 10px' }}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setGalleryActiveType(spec.type);
                    }}
                  >
                    {t.devCards.cards[spec.type].catanName} (
                    {DEV_CARD_VARIANTS[spec.type].length})
                  </button>
                ))}
              </div>
              <div className="wc-relic-switcher">
                {DEV_CARD_VARIANTS[galleryActiveType].map((variant, vIdx) => (
                  <button
                    key={variant.id}
                    type="button"
                    className={`wc-pill-btn ${
                      galleryVariantIdx[galleryActiveType] === vIdx
                        ? 'is-active'
                        : ''
                    }`}
                    style={{ height: 27, fontSize: 11 }}
                    onClick={() => {
                      soundEngine.playBezelTick();
                      setGalleryVariantIdx((prev) => ({
                        ...prev,
                        [galleryActiveType]: vIdx,
                      }));
                    }}
                  >
                    {getLocalizedCardTitle(variant, t.locale)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Interactive Sub-Composer for Year of Plenty */}
        {configuringCard?.type === 'year_of_plenty' && (
          <div className="wc-tarot-subcomposer">
            <div className="wc-serif" style={{ fontSize: 13, fontWeight: 700 }}>
              {t.devCards.yearOfPlenty.title}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--wc-text-secondary)',
                marginTop: 2,
              }}
            >
              {t.devCards.yearOfPlenty.prompt}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: 7,
                marginTop: 10,
              }}
            >
              {RESOURCE_ORDER.map((res) => {
                const pickedCount = plentyPicks.filter((r) => r === res).length;
                const bankLeft = game.bank[res] ?? 0;
                return (
                  <button
                    key={res}
                    type="button"
                    className="wc-pill-btn"
                    style={{
                      height: 'auto',
                      flexDirection: 'column',
                      padding: '7px 4px',
                      borderRadius: 12,
                      background:
                        pickedCount > 0
                          ? RESOURCE_VISUALS[res].softTint
                          : 'var(--wc-surface)',
                      borderColor:
                        pickedCount > 0 ? 'var(--wc-gold)' : 'var(--wc-border)',
                    }}
                    disabled={
                      plentyPicks.length >= requiredPlentyPicks ||
                      bankLeft <= pickedCount
                    }
                    onClick={() => addPlentyPick(res)}
                  >
                    <ResourceIcon resource={res} size={22} />
                    <span style={{ fontSize: 10.5, fontWeight: 620 }}>
                      {t.resources[res].shortName}
                    </span>
                    <span style={{ fontSize: 9.5, color: 'var(--wc-text-secondary)' }}>
                      {pickedCount > 0 ? `×${pickedCount}` : bankLeft}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 10,
              }}
            >
              <button
                type="button"
                className="wc-pill-btn"
                onClick={() => {
                  soundEngine.playUiTap();
                  if (plentyPicks.length > 0) setPlentyPicks([]);
                  else setConfiguringCard(null);
                }}
              >
                {plentyPicks.length > 0 ? t.common.reset : t.common.cancel}
              </button>
              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 34, padding: '0 16px', fontSize: 12 }}
                disabled={
                  requiredPlentyPicks === 0 ||
                  plentyPicks.length !== requiredPlentyPicks
                }
                onClick={() => {
                  if (
                    requiredPlentyPicks === 0 ||
                    plentyPicks.length !== requiredPlentyPicks
                  ) {
                    return;
                  }
                  soundEngine.playTradeCoin();
                  onAction({
                    type: 'play_year_of_plenty',
                    resources: [
                      plentyPicks[0],
                      plentyPicks[1] ?? plentyPicks[0],
                    ],
                    cardId: configuringCard.id,
                  });
                  setConfiguringCard(null);
                  onClose();
                }}
              >
                {t.devCards.yearOfPlenty.confirmBtn}
              </button>
            </div>
          </div>
        )}

        {/* Interactive Sub-Composer for Monopoly */}
        {configuringCard?.type === 'monopoly' && (
          <div className="wc-tarot-subcomposer">
            <div className="wc-serif" style={{ fontSize: 13, fontWeight: 700 }}>
              {t.devCards.monopoly.title}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--wc-text-secondary)',
                marginTop: 2,
              }}
            >
              {t.devCards.monopoly.prompt}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: 7,
                marginTop: 10,
              }}
            >
              {RESOURCE_ORDER.map((res) => {
                const active = monopolyPick === res;
                return (
                  <button
                    key={res}
                    type="button"
                    className="wc-pill-btn"
                    style={{
                      height: 'auto',
                      flexDirection: 'column',
                      padding: '7px 4px',
                      borderRadius: 12,
                      background: active
                        ? RESOURCE_VISUALS[res].softTint
                        : 'var(--wc-surface)',
                      borderColor: active ? 'var(--wc-gold)' : 'var(--wc-border)',
                    }}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setMonopolyPick(res);
                    }}
                  >
                    <ResourceIcon resource={res} size={22} />
                    <span style={{ fontSize: 10.5, fontWeight: 620 }}>
                      {t.resources[res].shortName}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 10,
              }}
            >
              <button
                type="button"
                className="wc-pill-btn"
                onClick={() => setConfiguringCard(null)}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="wc-primary-btn"
                style={{ height: 34, padding: '0 16px', fontSize: 12 }}
                onClick={() => {
                  soundEngine.playBadgeClaim();
                  onAction({
                    type: 'play_monopoly',
                    resource: monopolyPick,
                    cardId: configuringCard.id,
                  });
                  setConfiguringCard(null);
                  onClose();
                }}
              >
                {tpl(t.devCards.monopoly.confirmBtn, {
                  resource: t.resources[monopolyPick].name,
                })}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
