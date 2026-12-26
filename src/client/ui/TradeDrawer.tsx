import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowLeftRight,
  Check,
  Minus,
  Plus,
  Ship,
  Sparkles,
  X,
} from 'lucide-react';
import { createEmptyResourceMap } from '../../shared/types';
import type {
  ClientAction,
  ClientGameView,
  HarborState,
  PublicPlayerView,
  ResourceCountMap,
  ResourceType,
} from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import {
  HarborBadgeIcon,
  RESOURCE_ORDER,
  RESOURCE_VISUALS,
  ResourceIcon,
} from './ResourceIcon';
import { getExpansionStrings, getHouseTranslation, tpl } from './i18nHelpers';
import { soundEngine } from '../audio/soundEngine';

export interface TradeDrawerProps {
  open: boolean;
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  focusedHarborId?: string | null;
  t: TranslationBundle;
  onAction: (action: ClientAction) => void;
  onMaritimeTradeExecuted?: (info: {
    harborId: string | null;
    give: ResourceType;
    receive: ResourceType;
  }) => void;
  onClose: () => void;
}

export const TradeDrawer: React.FC<TradeDrawerProps> = ({
  open,
  game,
  selfPlayer,
  focusedHarborId,
  t,
  onAction,
  onMaritimeTradeExecuted,
  onClose,
}) => {
  const [tab, setTab] = useState<'maritime' | 'domestic'>('maritime');
  const [giveRes, setGiveRes] = useState<ResourceType>('lumber');
  const [wantRes, setWantRes] = useState<ResourceType>('ore');
  const [selectedHarborId, setSelectedHarborId] = useState<string | null>(null);
  const [coinFlashSeq, setCoinFlashSeq] = useState(0);

  const [offerGive, setOfferGive] = useState<ResourceCountMap>(createEmptyResourceMap);
  const [offerWant, setOfferWant] = useState<ResourceCountMap>(createEmptyResourceMap);
  const [targetPlayerId, setTargetPlayerId] = useState<string>('all');

  const exp = getExpansionStrings(t.locale);

  const ownedHarbors = useMemo<HarborState[]>(() => {
    if (!selfPlayer) return [];
    return game.harbors.filter((h) =>
      h.vertexIds.some((vid) => game.vertices[vid]?.building?.ownerId === selfPlayer.id)
    );
  }, [game.harbors, game.vertices, selfPlayer]);

  // Sync directly when user clicks an owned 3D Harbor on the Narrow Sea!
  useEffect(() => {
    if (!open || !focusedHarborId) return;
    const h = game.harbors.find((item) => item.id === focusedHarborId);
    if (!h) return;
    setTab('maritime');
    setSelectedHarborId(h.id);
    if (h.type !== 'generic') {
      setGiveRes(h.type);
      if (wantRes === h.type) {
        const alt = RESOURCE_ORDER.find((r) => r !== h.type) ?? 'ore';
        setWantRes(alt);
      }
    } else if (selfPlayer?.hand) {
      // Pick first resource with >= 3 cards if available for 3:1 port
      const best = RESOURCE_ORDER.find((r) => (selfPlayer.hand?.[r] ?? 0) >= 3);
      if (best) {
        setGiveRes(best);
        if (wantRes === best) {
          setWantRes(RESOURCE_ORDER.find((r) => r !== best) ?? 'ore');
        }
      }
    }
  }, [open, focusedHarborId]);

  const hand = selfPlayer?.hand ?? createEmptyResourceMap();
  const rates = game.validMoves.maritimeRates;
  const activeRate = rates[giveRes] ?? 4;
  const canTradeTurn =
    Boolean(selfPlayer && game.activePlayerId === selfPlayer.id) &&
    game.validMoves.canTrade;

  // Resolve the active owned harbor backing the current maritime trade
  // (Must execute unconditionally BEFORE any early return to satisfy Rules of Hooks!)
  const activeHarbor: HarborState | null = useMemo(() => {
    const explicit = selectedHarborId
      ? ownedHarbors.find((h) => h.id === selectedHarborId) ?? null
      : null;
    if (
      explicit &&
      (explicit.type === giveRes ||
        (explicit.type === 'generic' && activeRate === 3))
    ) {
      return explicit;
    }
    const exactResPort = ownedHarbors.find((h) => h.type === giveRes);
    if (exactResPort) return exactResPort;
    if (activeRate === 3) {
      return ownedHarbors.find((h) => h.type === 'generic') ?? null;
    }
    return null;
  }, [selectedHarborId, ownedHarbors, giveRes, activeRate]);

  if (!open) return null;

  // Maritime checks
  const hasEnoughForMaritime = (hand[giveRes] ?? 0) >= activeRate;
  const bankHasWant = (game.bank[wantRes] ?? 0) > 0;
  const differentMaritime = giveRes !== wantRes;
  const canExecuteMaritime =
    canTradeTurn && hasEnoughForMaritime && bankHasWant && differentMaritime;

  // Domestic checks (Official Catan 5e: no 0-for-X gifts, no identical resource on both sides!)
  const giveTotal = RESOURCE_ORDER.reduce((s, r) => s + offerGive[r], 0);
  const wantTotal = RESOURCE_ORDER.reduce((s, r) => s + offerWant[r], 0);
  const hasSameResourceOverlap = RESOURCE_ORDER.some(
    (r) => offerGive[r] > 0 && offerWant[r] > 0
  );
  const exceedsHand = RESOURCE_ORDER.some((r) => offerGive[r] > (hand[r] ?? 0));
  const validDomesticProposal =
    canTradeTurn &&
    giveTotal > 0 &&
    wantTotal > 0 &&
    !hasSameResourceOverlap &&
    !exceedsHand;

  const rivals = game.players.filter((p) => p.id !== selfPlayer?.id);
  const activeTrade =
    game.activeTrade && game.activeTrade.status === 'open' ? game.activeTrade : null;

  const adjustBundle = (
    side: 'give' | 'want',
    res: ResourceType,
    delta: number
  ) => {
    soundEngine.playUiTap();
    if (side === 'give') {
      setOfferGive((prev) => {
        const next = Math.max(0, Math.min(hand[res] ?? 0, prev[res] + delta));
        return { ...prev, [res]: next };
      });
    } else {
      setOfferWant((prev) => {
        const next = Math.max(0, Math.min(19, prev[res] + delta));
        return { ...prev, [res]: next };
      });
    }
  };

  return (
    <aside className="wc-side-drawer wc-hud-interactive" aria-label={t.trade.drawerTitle}>
      <div className="wc-drawer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Ship size={16} color="var(--wc-gold-bright)" />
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
            {t.trade.drawerTitle}
          </div>
        </div>

        <button
          type="button"
          className="wc-pill-btn"
          style={{ width: 28, height: 28, padding: 0 }}
          onClick={() => {
            soundEngine.playUiTap();
            onClose();
          }}
          aria-label={t.common.close}
        >
          <X size={14} />
        </button>
      </div>

      <div className="wc-drawer-body">
        {/* Segmented Tab Switcher */}
        <div className="wc-segmented" style={{ width: '100%' }}>
          <button
            type="button"
            className={`wc-segment-item ${tab === 'maritime' ? 'is-selected' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              soundEngine.playUiTap();
              setTab('maritime');
            }}
          >
            <Ship size={13} />
            {t.trade.maritimeTab}
          </button>
          <button
            type="button"
            className={`wc-segment-item ${tab === 'domestic' ? 'is-selected' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              soundEngine.playUiTap();
              setTab('domestic');
            }}
          >
            <ArrowLeftRight size={13} />
            {t.trade.domesticTab}
          </button>
        </div>

        {tab === 'maritime' ? (
          <>
            {/* Unlocked Harbor Charter Chips (Clickable 2:1 / 3:1 Ports + 4:1 Inland Caravan) */}
            <div>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 620,
                  color: 'var(--wc-gold-bright)',
                  marginBottom: 5,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Anchor size={11} />
                <span>{exp.harborUnlockedCharters}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {ownedHarbors.map((h) => {
                  const portText = t.harbors.ports[h.portId];
                  const isCurrent = activeHarbor?.id === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      className={`wc-harbor-charter-chip ${
                        isCurrent ? 'is-active' : ''
                      }`}
                      title={portText?.description}
                      onClick={() => {
                        soundEngine.playUiTap();
                        setSelectedHarborId(h.id);
                        if (h.type !== 'generic') {
                          setGiveRes(h.type);
                          if (wantRes === h.type) {
                            setWantRes(
                              RESOURCE_ORDER.find((r) => r !== h.type) ?? 'ore'
                            );
                          }
                        }
                      }}
                    >
                      <HarborBadgeIcon harbor={h.type} size={16} />
                      <span>{h.ratio}:1</span>
                      <span
                        style={{
                          maxWidth: 96,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {portText?.name ??
                          (h.type === 'generic'
                            ? t.trade.maritimeTab
                            : t.resources[h.type].name)}
                      </span>
                    </button>
                  );
                })}

                <span
                  className={`wc-harbor-charter-chip ${
                    !activeHarbor ? 'is-active' : ''
                  }`}
                  style={{ cursor: 'default' }}
                >
                  <span>{exp.harborInlandRate}</span>
                </span>
              </div>
            </div>

            {/* Active Port Charter Lore Callout when trading via an owned Westeros Harbor */}
            {activeHarbor && t.harbors.ports[activeHarbor.portId] && (
              <div
                style={{
                  padding: '7px 10px',
                  borderRadius: 12,
                  background: 'var(--wc-gold-muted)',
                  border: '0.5px solid var(--wc-border-gold)',
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 660, color: 'var(--wc-gold-bright)' }}>
                  {t.harbors.ports[activeHarbor.portId].name} · {activeHarbor.ratio}:1
                </div>
                <div style={{ fontSize: 10, color: 'var(--wc-text-secondary)', marginTop: 1 }}>
                  {t.harbors.ports[activeHarbor.portId].region}
                </div>
              </div>
            )}

            {/* Give Resource Selector showing live 2:1 / 3:1 / 4:1 unlocked rates */}
            <div style={{ fontSize: 11, fontWeight: 620, color: 'var(--wc-text-secondary)' }}>
              {t.trade.maritime.giveLabel}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: 5,
              }}
            >
              {RESOURCE_ORDER.map((res) => {
                const rate = rates[res] ?? 4;
                const owned = hand[res] ?? 0;
                const selected = giveRes === res;
                const affordable = owned >= rate;
                return (
                  <button
                    key={res}
                    type="button"
                    className="wc-pill-btn"
                    style={{
                      height: 'auto',
                      flexDirection: 'column',
                      gap: 2,
                      padding: '6px 3px',
                      borderRadius: 12,
                      background: selected
                        ? RESOURCE_VISUALS[res].softTint
                        : 'var(--wc-card-ivory)',
                      borderColor: selected
                        ? 'var(--wc-border-gold)'
                        : 'var(--wc-card-ivory-border)',
                      opacity: affordable ? 1 : 0.48,
                    }}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setGiveRes(res);
                      if (wantRes === res) {
                        const alt = RESOURCE_ORDER.find((r) => r !== res) ?? 'ore';
                        setWantRes(alt);
                      }
                    }}
                  >
                    <ResourceIcon resource={res} size={22} />
                    <span className="wc-tabular" style={{ fontSize: 10.5, fontWeight: 720 }}>
                      {rate}:1
                    </span>
                    <span
                      className="wc-tabular"
                      style={{ fontSize: 9.5, color: 'var(--wc-text-secondary)' }}
                    >
                      ({owned})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Want Resource Selector */}
            <div style={{ fontSize: 11, fontWeight: 620, color: 'var(--wc-text-secondary)' }}>
              {t.trade.maritime.wantLabel}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: 5,
              }}
            >
              {RESOURCE_ORDER.map((res) => {
                const selected = wantRes === res;
                const bankLeft = game.bank[res] ?? 0;
                return (
                  <button
                    key={res}
                    type="button"
                    className="wc-pill-btn"
                    disabled={res === giveRes || bankLeft <= 0}
                    style={{
                      height: 'auto',
                      flexDirection: 'column',
                      gap: 2,
                      padding: '6px 3px',
                      borderRadius: 12,
                      background: selected
                        ? RESOURCE_VISUALS[res].softTint
                        : 'var(--wc-card-ivory)',
                      borderColor: selected
                        ? 'var(--wc-border-gold)'
                        : 'var(--wc-card-ivory-border)',
                      opacity: res === giveRes || bankLeft <= 0 ? 0.34 : 1,
                    }}
                    onClick={() => {
                      soundEngine.playUiTap();
                      setWantRes(res);
                    }}
                  >
                    <ResourceIcon resource={res} size={22} />
                    <span style={{ fontSize: 10, fontWeight: 620 }}>
                      {t.resources[res].shortName}
                    </span>
                    <span
                      className="wc-tabular"
                      style={{ fontSize: 9.5, color: 'var(--wc-text-secondary)' }}
                    >
                      {bankLeft}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Visual Give Cards ──▸ Golden Sea-Route Flow ──▸ Receive Card Preview */}
            <div className="wc-sea-route-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ResourceIcon resource={giveRes} size={24} />
                <span className="wc-tabular" style={{ fontSize: 13, fontWeight: 740 }}>
                  ×{activeRate}
                </span>
              </div>

              <div className="wc-sea-route-arrow" aria-hidden="true">
                <span className="wc-sea-route-line" />
                <Ship size={14} color="var(--wc-gold-bright)" />
                <span className="wc-sea-route-line" />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ResourceIcon resource={wantRes} size={24} />
                <span className="wc-tabular" style={{ fontSize: 13, fontWeight: 740, color: 'var(--wc-gold-bright)' }}>
                  +1
                </span>
              </div>
            </div>

            {!hasEnoughForMaritime && (
              <div style={{ fontSize: 10.5, color: 'var(--wc-danger)' }}>
                {tpl(t.trade.maritime.needMoreResources, {
                  needed: activeRate,
                  resource: t.resources[giveRes].name,
                })}
              </div>
            )}
            {!bankHasWant && (
              <div style={{ fontSize: 10.5, color: 'var(--wc-danger)' }}>
                {t.trade.maritime.bankShortage}
              </div>
            )}

            <button
              key={`swap-${coinFlashSeq}`}
              type="button"
              className={`wc-primary-btn ${coinFlashSeq > 0 ? 'wc-trade-shimmer' : ''}`}
              style={{ width: '100%' }}
              disabled={!canExecuteMaritime}
              onClick={() => {
                soundEngine.playHarborTrade();
                setCoinFlashSeq((s) => s + 1);
                onAction({
                  type: 'maritime_trade',
                  giveResource: giveRes,
                  wantResource: wantRes,
                  giveAmount: activeRate,
                });
                onMaritimeTradeExecuted?.({
                  harborId: activeHarbor?.id ?? null,
                  give: giveRes,
                  receive: wantRes,
                });
              }}
            >
              <Sparkles size={14} />
              {tpl(t.trade.maritime.swapBtn, {
                rate: `${activeRate}:1`,
                want: t.resources[wantRes].name,
              })}
            </button>
          </>
        ) : (
          <>
            {/* Domestic Trade Composer / Active Offer Status */}
            {activeTrade && activeTrade.fromPlayerId === selfPlayer?.id ? (
              <div
                style={{
                  padding: '11px 12px',
                  borderRadius: 14,
                  background: 'var(--wc-surface)',
                  border: '0.75px solid var(--wc-border-gold)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                }}
              >
                <div className="wc-serif" style={{ fontSize: 13, fontWeight: 700 }}>
                  {t.trade.domestic.activeOfferTitle}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <ResourceBundleChips bundle={activeTrade.give} t={t} />
                  <ArrowLeftRight size={14} color="var(--wc-gold)" />
                  <ResourceBundleChips bundle={activeTrade.want} t={t} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {rivals
                    .filter(
                      (r) =>
                        !activeTrade.targetPlayerId ||
                        activeTrade.targetPlayerId === r.id
                    )
                    .map((rival) => {
                      const accepted = activeTrade.acceptedBy.includes(rival.id);
                      const declined = activeTrade.declinedBy.includes(rival.id);
                      return (
                        <div
                          key={rival.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 8px',
                            borderRadius: 10,
                            background: 'rgba(128,128,128,0.08)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <HouseSigil house={rival.house} size={22} />
                            <span style={{ fontSize: 11.5, fontWeight: 620 }}>
                              {rival.name}
                            </span>
                          </div>

                          {accepted ? (
                            <button
                              type="button"
                              className="wc-primary-btn"
                              style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                              onClick={() => {
                                soundEngine.playTradeCoin();
                                onAction({
                                  type: 'accept_trade_partner',
                                  partnerPlayerId: rival.id,
                                  tradeId: activeTrade.id,
                                });
                              }}
                            >
                              <Check size={12} />
                              {tpl(t.trade.domestic.finalizeTradeBtn, {
                                player: rival.name,
                              })}
                            </button>
                          ) : (
                            <span
                              style={{
                                fontSize: 10.5,
                                color: declined
                                  ? 'var(--wc-danger)'
                                  : 'var(--wc-text-tertiary)',
                              }}
                            >
                              {declined
                                ? t.trade.domestic.statusDeclined
                                : t.trade.domestic.statusPending}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>

                <button
                  type="button"
                  className="wc-pill-btn"
                  style={{ width: '100%' }}
                  onClick={() => {
                    soundEngine.playUiTap();
                    onAction({ type: 'cancel_trade', tradeId: activeTrade.id });
                  }}
                >
                  {t.trade.domestic.cancelOfferBtn}
                </button>
              </div>
            ) : (
              <>
                <div style={{ fontSize: 11, color: 'var(--wc-text-secondary)' }}>
                  {t.trade.domestic.subtitle}
                </div>

                <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--wc-gold)' }}>
                  {t.trade.domestic.youOfferLabel}
                </div>
                <CompactBundleEditor
                  bundle={offerGive}
                  maxMap={hand}
                  t={t}
                  onAdjust={(r, d) => adjustBundle('give', r, d)}
                />

                <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--wc-gold)' }}>
                  {t.trade.domestic.youRequestLabel}
                </div>
                <CompactBundleEditor
                  bundle={offerWant}
                  t={t}
                  onAdjust={(r, d) => adjustBundle('want', r, d)}
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  <button
                    type="button"
                    className={`wc-pill-btn ${targetPlayerId === 'all' ? 'is-active' : ''}`}
                    style={{ height: 26, fontSize: 10.5 }}
                    onClick={() => setTargetPlayerId('all')}
                  >
                    {t.trade.domestic.allRivalsOption}
                  </button>
                  {rivals.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={`wc-pill-btn ${targetPlayerId === r.id ? 'is-active' : ''}`}
                      style={{ height: 26, fontSize: 10.5 }}
                      onClick={() => setTargetPlayerId(r.id)}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>

                {hasSameResourceOverlap && (
                  <div style={{ fontSize: 11, color: 'var(--wc-danger)' }}>
                    {t.trade.domestic.sameResourceWarning}
                  </div>
                )}
                {(giveTotal === 0 || wantTotal === 0) && (giveTotal > 0 || wantTotal > 0) && (
                  <div style={{ fontSize: 11, color: 'var(--wc-text-tertiary)' }}>
                    {t.trade.domestic.giftRuleWarning}
                  </div>
                )}

                <button
                  type="button"
                  className="wc-primary-btn"
                  style={{ width: '100%' }}
                  disabled={!validDomesticProposal}
                  onClick={() => {
                    soundEngine.playTradeCoin();
                    onAction({
                      type: 'propose_trade',
                      give: offerGive,
                      want: offerWant,
                      targetPlayerId: targetPlayerId === 'all' ? null : targetPlayerId,
                    });
                    setOfferGive(createEmptyResourceMap());
                    setOfferWant(createEmptyResourceMap());
                  }}
                >
                  {t.trade.domestic.proposeBtn}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

const CompactBundleEditor: React.FC<{
  bundle: ResourceCountMap;
  maxMap?: ResourceCountMap;
  t: TranslationBundle;
  onAdjust: (res: ResourceType, delta: number) => void;
}> = ({ bundle, maxMap, t, onAdjust }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
      gap: 4,
    }}
  >
    {RESOURCE_ORDER.map((res) => {
      const val = bundle[res];
      const cap = maxMap ? maxMap[res] ?? 0 : 19;
      return (
        <div
          key={res}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 2,
            padding: '5px 2px',
            borderRadius: 10,
            background: val > 0 ? RESOURCE_VISUALS[res].softTint : 'var(--wc-surface)',
            border: `0.5px solid ${
              val > 0 ? 'var(--wc-border-gold)' : 'var(--wc-border-subtle)'
            }`,
          }}
        >
          <ResourceIcon resource={res} size={19} />
          <span style={{ fontSize: 9.5, fontWeight: 620 }}>
            {t.resources[res].shortName}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <button
              type="button"
              className="wc-pill-btn"
              style={{ width: 19, height: 19, padding: 0 }}
              disabled={val <= 0}
              onClick={() => onAdjust(res, -1)}
            >
              <Minus size={10} />
            </button>
            <span
              key={val}
              className="wc-tabular wc-num-pop"
              style={{ width: 14, textAlign: 'center', fontSize: 11.5, fontWeight: 720 }}
            >
              {val}
            </span>
            <button
              type="button"
              className="wc-pill-btn"
              style={{ width: 19, height: 19, padding: 0 }}
              disabled={val >= cap}
              onClick={() => onAdjust(res, 1)}
            >
              <Plus size={10} />
            </button>
          </div>
        </div>
      );
    })}
  </div>
);

export const ResourceBundleChips: React.FC<{
  bundle: ResourceCountMap;
  t: TranslationBundle;
}> = ({ bundle, t }) => (
  <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
    {RESOURCE_ORDER.filter((r) => (bundle[r] ?? 0) > 0).map((r) => (
      <span
        key={r}
        className="wc-tabular"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          padding: '2px 7px 2px 4px',
          borderRadius: 999,
          background: RESOURCE_VISUALS[r].softTint,
          border: '0.5px solid var(--wc-border)',
          fontSize: 11,
          fontWeight: 650,
        }}
      >
        <ResourceIcon resource={r} size={15} />
        {t.resources[r].shortName} ×{bundle[r]}
      </span>
    ))}
  </div>
);

/**
 * Sleek Bottom-Right Liquid-Glass Port Card when clicking an unowned 3D Harbor (#104)
 */
export const HarborCharterPlacard: React.FC<{
  harbor: HarborState | null;
  isOwned: boolean;
  canTradeNow: boolean;
  t: TranslationBundle;
  onOpenTrade: () => void;
  onClose: () => void;
}> = ({ harbor, isOwned, canTradeNow, t, onOpenTrade, onClose }) => {
  if (!harbor) return null;
  const exp = getExpansionStrings(t.locale);
  const portText = t.harbors.ports[harbor.portId];
  const typeText = t.harbors.byType[harbor.type];

  return (
    <aside className="wc-museum-placard wc-hud-interactive" aria-label={portText?.name}>
      <div className="wc-placard-header">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Anchor size={13} color="var(--wc-gold-bright)" />
          <span style={{ fontSize: 10.5, fontWeight: 640, color: 'var(--wc-gold-bright)' }}>
            {typeText.shortLabel}
          </span>
        </div>
        <button
          type="button"
          className="wc-pill-btn"
          style={{ width: 24, height: 24, padding: 0 }}
          onClick={() => {
            soundEngine.playUiTap();
            onClose();
          }}
          aria-label={t.common.close}
        >
          <X size={13} />
        </button>
      </div>

      <div className="wc-placard-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <HarborBadgeIcon harbor={harbor.type} size={34} />
          <div style={{ minWidth: 0 }}>
            <div className="wc-serif" style={{ fontSize: 14.5, fontWeight: 700 }}>
              {portText?.name ?? typeText.label}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--wc-text-secondary)' }}>
              {portText?.region}
            </div>
          </div>
        </div>

        <div style={{ fontSize: 11, color: 'var(--wc-text-secondary)', lineHeight: 1.46 }}>
          {portText?.description ?? typeText.rateDescription}
        </div>

        {isOwned ? (
          <button
            type="button"
            className="wc-primary-btn"
            style={{ width: '100%', height: 34, fontSize: 12 }}
            disabled={!canTradeNow}
            onClick={() => {
              soundEngine.playUiTap();
              onOpenTrade();
            }}
          >
            <Ship size={13} />
            {exp.harborTradeNowBtn}
          </button>
        ) : (
          <div
            style={{
              padding: '7px 9px',
              borderRadius: 11,
              background: 'var(--wc-surface)',
              border: '0.5px solid var(--wc-border-subtle)',
              fontSize: 10.5,
              color: 'var(--wc-text-secondary)',
              lineHeight: 1.4,
            }}
          >
            {exp.harborLockedHint}
          </div>
        )}
      </div>
    </aside>
  );
};

/** Compact non-blocking bottom sheet for non-active human players receiving a Domestic Trade offer */
export const IncomingTradeBanner: React.FC<{
  game: ClientGameView;
  selfPlayer: PublicPlayerView | null;
  t: TranslationBundle;
  onAction: (action: ClientAction) => void;
}> = ({ game, selfPlayer, t, onAction }) => {
  const trade = game.activeTrade;
  const canRespond = useMemo(() => {
    if (!trade || trade.status !== 'open' || !selfPlayer) return false;
    if (trade.fromPlayerId === selfPlayer.id) return false;
    if (trade.targetPlayerId && trade.targetPlayerId !== selfPlayer.id) return false;
    if (
      trade.acceptedBy.includes(selfPlayer.id) ||
      trade.declinedBy.includes(selfPlayer.id)
    ) {
      return false;
    }
    return true;
  }, [trade, selfPlayer]);

  if (!canRespond || !trade || !selfPlayer) return null;

  const proposer = game.players.find((p) => p.id === trade.fromPlayerId);
  const proposerHouse = proposer ? getHouseTranslation(t, proposer.house) : null;
  const hand = selfPlayer.hand ?? createEmptyResourceMap();
  const canAfford = RESOURCE_ORDER.every((r) => (hand[r] ?? 0) >= (trade.want[r] ?? 0));

  return (
    <div className="wc-bottom-sheet wc-hud-interactive">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          {proposer && <HouseSigil house={proposer.house} size={30} />}
          <div>
            <div className="wc-serif" style={{ fontSize: 13.5, fontWeight: 700 }}>
              {tpl(t.trade.domestic.incomingTitle, {
                player: proposer?.name ?? t.common.unknownLord,
                house: proposerHouse?.shortName ?? '',
              })}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                marginTop: 4,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 11, color: 'var(--wc-text-secondary)' }}>
                {t.trade.domestic.incomingGivesYou}:
              </span>
              <ResourceBundleChips bundle={trade.give} t={t} />
              <span style={{ fontSize: 11, color: 'var(--wc-text-secondary)' }}>
                {t.trade.domestic.incomingWantsFromYou}:
              </span>
              <ResourceBundleChips bundle={trade.want} t={t} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <button
            type="button"
            className="wc-pill-btn"
            onClick={() => {
              soundEngine.playUiTap();
              onAction({ type: 'respond_trade', accept: false, tradeId: trade.id });
            }}
          >
            {t.trade.domestic.declineBtn}
          </button>
          <button
            type="button"
            className="wc-primary-btn"
            style={{ height: 32, padding: '0 14px', fontSize: 12 }}
            disabled={!canAfford}
            title={!canAfford ? t.trade.domestic.insufficientToAccept : ''}
            onClick={() => {
              soundEngine.playTradeCoin();
              onAction({ type: 'respond_trade', accept: true, tradeId: trade.id });
            }}
          >
            {t.trade.domestic.acceptBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
