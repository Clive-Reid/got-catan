import SwiftUI

/// Plate 3 — Frosted-Vellum Maritime Harbor & Domestic Player Trade Popover
/// Pre-selects a clicked 3D Harbor automatically when `focusedHarborId` is passed!
public struct TradePopoverView: View {
    public let game: ClientGameView
    public let selfPlayer: PublicPlayerView?
    public let focusedHarborId: String?
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onAction: (ClientAction) -> Void
    public let onClose: () -> Void

    private enum TradeTab: Hashable {
        case maritime
        case domestic
    }

    @State private var tab: TradeTab = .maritime
    @State private var giveResource: ResourceType = .lumber
    @State private var wantResource: ResourceType = .ore
    @State private var offerGive: ResourceCountMap = .zero
    @State private var offerWant: ResourceCountMap = .zero
    @State private var targetPlayerId: String? = nil

    public init(
        game: ClientGameView,
        selfPlayer: PublicPlayerView?,
        focusedHarborId: String? = nil,
        locale: LocaleId,
        palette: VellumPalette,
        onAction: @escaping (ClientAction) -> Void,
        onClose: @escaping () -> Void
    ) {
        self.game = game
        self.selfPlayer = selfPlayer
        self.focusedHarborId = focusedHarborId
        self.locale = locale
        self.palette = palette
        self.onAction = onAction
        self.onClose = onClose
    }

    private var t: TranslationBundle { Localization.bundle(for: locale) }
    private var hand: ResourceCountMap { selfPlayer?.hand ?? .zero }
    private var isMyTurn: Bool { selfPlayer != nil && game.activePlayerId == selfPlayer?.id }

    private var activeHarbor: HarborSite? {
        guard let id = focusedHarborId else { return nil }
        return game.harbors.first(where: { $0.id == id })
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // Header
            HStack {
                HStack(spacing: 8) {
                    Image(systemName: "arrow.left.arrow.right.circle.fill")
                        .font(.system(size: 17))
                        .foregroundStyle(palette.goldBright)
                    Text(t.trade.drawerTitle)
                        .font(WCFonts.serif(15, weight: .bold))
                        .foregroundStyle(palette.text)
                }
                Spacer()
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .font(.system(size: 11, weight: .bold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 28))
            }

            // Tab Switcher
            VellumSegmentedPicker(
                options: [TradeTab.maritime, .domestic],
                selection: $tab,
                palette: palette
            ) { item in
                item == .maritime ? t.trade.maritimeTab : t.trade.domesticTab
            }

            if tab == .maritime {
                maritimeSection
            } else {
                domesticSection
            }
        }
        .padding(16)
        .frame(width: 368)
        .vellumGlass(palette, cornerRadius: 22, isDrawer: true)
        .onAppear(perform: syncFocusedHarbor)
        .onChange(of: focusedHarborId) { _ in syncFocusedHarbor() }
    }

    // MARK: - Maritime / Harbor Exchange

    private var maritimeSection: some View {
        let rate = game.validMoves.maritimeRates[giveResource] ?? 4
        let haveCount = hand[giveResource]
        let bankLeft = game.bank[wantResource]
        let sameRes = giveResource == wantResource
        let canExecute = isMyTurn && game.validMoves.canTrade && !sameRes && haveCount >= rate && bankLeft > 0

        return VStack(alignment: .leading, spacing: 12) {
            // Clicked 3D Harbor Charter Placard (if opened by clicking a Harbor on the Metal board!)
            if let harbor = activeHarbor {
                let portLore = t.harbors.ports[harbor.portId]
                let owned = harbor.vertexIds.contains { vid in
                    game.vertices[vid]?.building?.ownerId == selfPlayer?.id
                }
                HStack(spacing: 8) {
                    Image(systemName: "sailboat.fill")
                        .foregroundStyle(palette.goldBright)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("\(portLore?.name ?? harbor.portId.rawValue) · \(harbor.ratio):1")
                            .font(WCFonts.serif(12, weight: .bold))
                            .foregroundStyle(palette.text)
                        Text(owned ? t.expansion.harborOwnedBadge : t.expansion.harborLockedHint)
                            .font(WCFonts.sans(10))
                            .foregroundStyle(owned ? palette.success : palette.textSecondary)
                    }
                    Spacer()
                }
                .padding(9)
                .background(palette.goldMuted, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
            }

            // Give Resource Picker with Live Unlocked Harbor Rate Badges
            VStack(alignment: .leading, spacing: 6) {
                Text(t.trade.maritime.giveLabel)
                    .font(WCFonts.sans(11, weight: .semibold))
                    .foregroundStyle(palette.textSecondary)

                HStack(spacing: 6) {
                    ForEach(ResourceType.allCases) { res in
                        let rRate = game.validMoves.maritimeRates[res] ?? 4
                        let selected = giveResource == res
                        let affordable = hand[res] >= rRate
                        Button {
                            giveResource = res
                            if wantResource == res {
                                wantResource = ResourceType.allCases.first(where: { $0 != res }) ?? .ore
                            }
                        } label: {
                            VStack(spacing: 3) {
                                ResourceGlyphView(resource: res, size: 20)
                                Text(t.resource(res).shortName)
                                    .font(WCFonts.sans(10, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                    .lineLimit(1)
                                Text("\(rRate):1")
                                    .font(WCFonts.monoDigits(9.5, weight: .bold))
                                    .foregroundStyle(rRate < 4 ? palette.goldBright : palette.textSecondary)
                                Text("(\(hand[res]))")
                                    .font(WCFonts.monoDigits(9, weight: .medium))
                                    .foregroundStyle(affordable ? palette.success : palette.textTertiary)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 7)
                            .background(selected ? palette.goldMuted : palette.cardIvory, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                            .overlay {
                                RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    .strokeBorder(selected ? palette.borderGold : palette.cardIvoryBorder, lineWidth: selected ? 1.2 : 0.7)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            // Want Resource Picker (Receive 1 from Treasury)
            VStack(alignment: .leading, spacing: 6) {
                Text(t.trade.maritime.wantLabel)
                    .font(WCFonts.sans(11, weight: .semibold))
                    .foregroundStyle(palette.textSecondary)

                HStack(spacing: 6) {
                    ForEach(ResourceType.allCases) { res in
                        let selected = wantResource == res
                        let disabled = res == giveResource || game.bank[res] <= 0
                        Button {
                            wantResource = res
                        } label: {
                            VStack(spacing: 3) {
                                ResourceGlyphView(resource: res, size: 20)
                                Text(t.resource(res).shortName)
                                    .font(WCFonts.sans(10, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                    .lineLimit(1)
                                Text("\(game.bank[res])")
                                    .font(WCFonts.monoDigits(9.5, weight: .semibold))
                                    .foregroundStyle(palette.textSecondary)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 7)
                            .background(selected ? palette.goldMuted : palette.cardIvory, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                            .overlay {
                                RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    .strokeBorder(selected ? palette.borderGold : palette.cardIvoryBorder, lineWidth: selected ? 1.2 : 0.7)
                            }
                            .opacity(disabled ? 0.4 : 1.0)
                        }
                        .buttonStyle(.plain)
                        .disabled(disabled)
                    }
                }
            }

            if !canExecute {
                let reason: String = {
                    if sameRes { return t.trade.maritime.chooseDifferentResource }
                    if bankLeft <= 0 { return t.trade.maritime.bankShortage }
                    if haveCount < rate {
                        return Localization.interpolate(t.trade.maritime.needMoreResources, params: [
                            "needed": "\(rate)",
                            "resource": t.resource(giveResource).shortName,
                        ])
                    }
                    return t.actionDock.disabledReasons.notYourTurn
                }()
                Text(reason)
                    .font(WCFonts.sans(11))
                    .foregroundStyle(palette.danger)
            }

            Button {
                onAction(.maritimeTrade(giveResource: giveResource, wantResource: wantResource, giveAmount: rate))
            } label: {
                Text(Localization.interpolate(t.trade.maritime.swapBtn, params: [
                    "rate": "\(rate):1 \(t.resource(giveResource).shortName)",
                    "want": t.resource(wantResource).shortName,
                ]))
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 38, cornerRadius: 11))
            .disabled(!canExecute)
            .opacity(canExecute ? 1.0 : 0.48)
        }
    }

    // MARK: - Domestic Player-to-Player Council Trade

    private var domesticSection: some View {
        let rivals = game.players.filter { $0.id != selfPlayer?.id }
        let hasSameResOverlap = ResourceType.allCases.contains { offerGive[$0] > 0 && offerWant[$0] > 0 }
        let notEnoughHand = !hand.canAfford(offerGive)
        let isValidOffer = isMyTurn && game.validMoves.canTrade && !offerGive.isEmpty && !offerWant.isEmpty && !hasSameResOverlap && !notEnoughHand

        return VStack(alignment: .leading, spacing: 11) {
            // Active Outgoing Trade Offer Status
            if let active = game.activeTrade, active.status == .open, active.fromPlayerId == selfPlayer?.id {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(t.trade.domestic.activeOfferTitle)
                            .font(WCFonts.serif(12.5, weight: .bold))
                            .foregroundStyle(palette.goldBright)
                        Spacer()
                        Button(t.trade.domestic.cancelOfferBtn) {
                            onAction(.cancelTrade(tradeId: active.id))
                        }
                        .buttonStyle(VellumPillButtonStyle(palette: palette, height: 24, cornerRadius: 7))
                    }

                    Text("\(t.trade.domestic.youOfferLabel): \(Localization.formatResourceBundle(active.give, locale: locale)) → \(Localization.formatResourceBundle(active.want, locale: locale))")
                        .font(WCFonts.sans(11))
                        .foregroundStyle(palette.textSecondary)

                    ForEach(rivals) { rival in
                        let accepted = active.acceptedBy.contains(rival.id)
                        let declined = active.declinedBy.contains(rival.id)
                        HStack(spacing: 8) {
                            HouseCrestView(house: rival.house, style: .shield, size: 20)
                            Text(Localization.localizePlayerName(rival.name, house: rival.house, locale: locale, isAi: rival.isAi))
                                .font(WCFonts.sans(11.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                            Spacer()
                            if accepted {
                                Button(Localization.interpolate(t.trade.domestic.finalizeTradeBtn, params: [
                                    "player": t.house(rival.house).shortName,
                                ])) {
                                    onAction(.acceptTradePartner(partnerPlayerId: rival.id, tradeId: active.id))
                                }
                                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 26, cornerRadius: 8))
                            } else {
                                Text(declined ? t.trade.domestic.statusDeclined : t.trade.domestic.statusPending)
                                    .font(WCFonts.sans(10.5, weight: .medium))
                                    .foregroundStyle(declined ? palette.danger : palette.textTertiary)
                            }
                        }
                        .padding(7)
                        .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                    }
                }
                .padding(10)
                .background(palette.goldMuted, in: RoundedRectangle(cornerRadius: 13, style: .continuous))
            } else {
                // Offer Composer
                resourceStepperRow(label: t.trade.domestic.youOfferLabel, bundle: $offerGive, maxLimits: hand)
                resourceStepperRow(label: t.trade.domestic.youRequestLabel, bundle: $offerWant, maxLimits: nil)

                if hasSameResOverlap {
                    Text(t.trade.domestic.sameResourceWarning)
                        .font(WCFonts.sans(10.5))
                        .foregroundStyle(palette.danger)
                } else if offerGive.isEmpty || offerWant.isEmpty {
                    Text(t.trade.domestic.giftRuleWarning)
                        .font(WCFonts.sans(10.5))
                        .foregroundStyle(palette.textTertiary)
                }

                Button {
                    onAction(.proposeTrade(give: offerGive, want: offerWant, targetPlayerId: targetPlayerId))
                    offerGive = .zero
                    offerWant = .zero
                } label: {
                    Text(t.trade.domestic.proposeBtn)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 38, cornerRadius: 11))
                .disabled(!isValidOffer)
                .opacity(isValidOffer ? 1.0 : 0.45)
            }
        }
    }

    private func resourceStepperRow(label: String, bundle: Binding<ResourceCountMap>, maxLimits: ResourceCountMap?) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label)
                .font(WCFonts.sans(10.5, weight: .semibold))
                .foregroundStyle(palette.textSecondary)
            HStack(spacing: 6) {
                ForEach(ResourceType.allCases) { res in
                    let val = bundle.wrappedValue[res]
                    let cap = maxLimits?[res] ?? 9
                    VStack(spacing: 3) {
                        ResourceGlyphView(resource: res, size: 18)
                        HStack(spacing: 4) {
                            Button("-") {
                                if bundle.wrappedValue[res] > 0 { bundle.wrappedValue[res] -= 1 }
                            }
                            .buttonStyle(.plain)
                            .font(WCFonts.monoDigits(11, weight: .bold))
                            .foregroundStyle(palette.textSecondary)
                            .disabled(val <= 0)

                            Text("\(val)")
                                .font(WCFonts.monoDigits(11.5, weight: .bold))
                                .foregroundStyle(val > 0 ? palette.goldBright : palette.text)
                                .frame(minWidth: 12)

                            Button("+") {
                                if bundle.wrappedValue[res] < cap { bundle.wrappedValue[res] += 1 }
                            }
                            .buttonStyle(.plain)
                            .font(WCFonts.monoDigits(11, weight: .bold))
                            .foregroundStyle(palette.text)
                            .disabled(val >= cap)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                    .background(val > 0 ? palette.goldMuted : palette.cardIvory, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .strokeBorder(val > 0 ? palette.borderGold : palette.cardIvoryBorder, lineWidth: 0.7)
                    }
                }
            }
        }
    }

    private func syncFocusedHarbor() {
        if let res = activeHarbor?.type.specificResource {
            tab = .maritime
            giveResource = res
            if wantResource == res {
                wantResource = ResourceType.allCases.first(where: { $0 != res }) ?? .ore
            }
        }
    }
}

/// Non-Blocking Floating Toast Banner for Non-Active Human Players to Accept/Decline an Incoming Trade
public struct IncomingTradeToastView: View {
    public let offer: TradeOffer
    public let game: ClientGameView
    public let selfPlayer: PublicPlayerView
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onAction: (ClientAction) -> Void

    public init(
        offer: TradeOffer,
        game: ClientGameView,
        selfPlayer: PublicPlayerView,
        locale: LocaleId,
        palette: VellumPalette,
        onAction: @escaping (ClientAction) -> Void
    ) {
        self.offer = offer
        self.game = game
        self.selfPlayer = selfPlayer
        self.locale = locale
        self.palette = palette
        self.onAction = onAction
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        let sender = game.players.first(where: { $0.id == offer.fromPlayerId })
        let canAfford = (selfPlayer.hand ?? .zero).canAfford(offer.want)

        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                if let sender {
                    HouseCrestView(house: sender.house, style: .shield, size: 22)
                    Text(Localization.interpolate(t.trade.domestic.incomingTitle, params: [
                        "player": sender.name,
                        "house": t.house(sender.house).shortName,
                    ]))
                    .font(WCFonts.serif(12.5, weight: .bold))
                    .foregroundStyle(palette.text)
                }
            }

            Text("\(t.trade.domestic.incomingGivesYou): \(Localization.formatResourceBundle(offer.give, locale: locale))")
                .font(WCFonts.sans(11.5, weight: .medium))
                .foregroundStyle(palette.success)

            Text("\(t.trade.domestic.incomingWantsFromYou): \(Localization.formatResourceBundle(offer.want, locale: locale))")
                .font(WCFonts.sans(11.5, weight: .medium))
                .foregroundStyle(palette.goldBright)

            HStack(spacing: 8) {
                Button(t.trade.domestic.acceptBtn) {
                    onAction(.respondTrade(accept: true, tradeId: offer.id))
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 30, cornerRadius: 9))
                .disabled(!canAfford)
                .opacity(canAfford ? 1.0 : 0.45)

                Button(t.trade.domestic.declineBtn) {
                    onAction(.respondTrade(accept: false, tradeId: offer.id))
                }
                .buttonStyle(VellumPillButtonStyle(palette: palette, height: 30, cornerRadius: 9))
            }
        }
        .padding(14)
        .frame(width: 310)
        .vellumGlass(palette, cornerRadius: 18, isDrawer: true, goldHalo: true)
    }
}
