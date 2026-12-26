import SwiftUI

// MARK: - 1. 7-Roll Winter Tax Discard Modal

public struct DiscardModalSheet: View {
    public let game: ClientGameView
    public let selfPlayer: PublicPlayerView?
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onAction: (ClientAction) -> Void

    @State private var selection: ResourceCountMap = .zero

    public init(
        game: ClientGameView,
        selfPlayer: PublicPlayerView?,
        locale: LocaleId,
        palette: VellumPalette,
        onAction: @escaping (ClientAction) -> Void
    ) {
        self.game = game
        self.selfPlayer = selfPlayer
        self.locale = locale
        self.palette = palette
        self.onAction = onAction
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        let mustCount = selfPlayer.flatMap { game.pendingDiscardByPlayerId[$0.id] } ?? 0

        if game.subPhase == .discardOnSeven {
            if mustCount > 0, let me = selfPlayer, let hand = me.hand {
                let picked = selection.total
                let remaining = max(0, mustCount - picked)
                ZStack {
                    palette.scrim.ignoresSafeArea()

                    VStack(alignment: .leading, spacing: 14) {
                        HStack(spacing: 10) {
                            Image(systemName: "snowflake")
                                .font(.system(size: 20))
                                .foregroundStyle(palette.ice)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(t.discardModal.title)
                                    .font(WCFonts.serif(17, weight: .bold))
                                    .foregroundStyle(palette.text)
                                Text(Localization.interpolate(t.discardModal.description, params: [
                                    "player": me.name,
                                    "house": t.house(me.house).shortName,
                                    "count": "\(mustCount)",
                                ]))
                                .font(WCFonts.sans(12))
                                .foregroundStyle(palette.textSecondary)
                            }
                        }

                        // Progress + Smart Pick / Reset
                        HStack {
                            Text(Localization.interpolate(t.discardModal.progressLabel, params: [
                                "current": "\(picked)",
                                "target": "\(mustCount)",
                            ]))
                            .font(WCFonts.monoDigits(12, weight: .bold))
                            .foregroundStyle(remaining == 0 ? palette.success : palette.goldBright)

                            Spacer()

                            Button(t.discardModal.smartPickBtn) {
                                selection = computeSmartDiscard(hand: hand, target: mustCount)
                            }
                            .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true, height: 26, cornerRadius: 8))

                            Button(t.discardModal.resetBtn) {
                                selection = .zero
                            }
                            .buttonStyle(VellumPillButtonStyle(palette: palette, height: 26, cornerRadius: 8))
                        }

                        // 5 Resource Steppers
                        VStack(spacing: 7) {
                            ForEach(ResourceType.allCases) { res in
                                let owned = hand[res]
                                let chosen = selection[res]
                                HStack(spacing: 10) {
                                    ResourceGlyphView(resource: res, size: 22)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(t.resource(res).name)
                                            .font(WCFonts.sans(12.5, weight: .semibold))
                                            .foregroundStyle(palette.text)
                                        Text(Localization.interpolate(t.discardModal.ownedAndKeep, params: [
                                            "owned": "\(owned)",
                                            "keep": "\(owned - chosen)",
                                        ]))
                                        .font(WCFonts.sans(10.5))
                                        .foregroundStyle(palette.textSecondary)
                                    }
                                    Spacer()
                                    HStack(spacing: 10) {
                                        Button("-") {
                                            if selection[res] > 0 { selection[res] -= 1 }
                                        }
                                        .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 28))
                                        .disabled(chosen <= 0)

                                        Text("\(chosen)")
                                            .font(WCFonts.monoDigits(14, weight: .bold))
                                            .foregroundStyle(chosen > 0 ? palette.goldBright : palette.text)
                                            .frame(minWidth: 20)

                                        Button("+") {
                                            if selection[res] < owned && selection.total < mustCount {
                                                selection[res] += 1
                                            }
                                        }
                                        .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 28))
                                        .disabled(chosen >= owned || picked >= mustCount)
                                    }
                                }
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                .opacity(owned == 0 ? 0.45 : 1.0)
                            }
                        }

                        Button {
                            onAction(.discardResources(resources: selection))
                            selection = .zero
                        } label: {
                            Text(Localization.interpolate(t.discardModal.confirmBtn, params: ["count": "\(mustCount)"]))
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 42, cornerRadius: 12))
                        .disabled(picked != mustCount)
                        .opacity(picked == mustCount ? 1.0 : 0.45)
                    }
                    .padding(22)
                    .frame(width: 440)
                    .vellumGlass(palette, cornerRadius: 24, isDrawer: true)
                }
            } else {
                // Non-blocking waiting banner while other players discard
                let pendingList = game.pendingDiscardByPlayerId.compactMap { pid, cnt -> String? in
                    guard cnt > 0, let p = game.players.first(where: { $0.id == pid }) else { return nil }
                    return Localization.interpolate(t.discardModal.waitingPlayerItem, params: [
                        "player": p.name, "count": "\(cnt)",
                    ])
                }.joined(separator: ", ")

                if !pendingList.isEmpty {
                    VStack {
                        HStack(spacing: 8) {
                            Image(systemName: "snowflake")
                                .foregroundStyle(palette.ice)
                            Text(Localization.interpolate(t.discardModal.waitingBanner, params: ["list": pendingList]))
                                .font(WCFonts.sans(12, weight: .semibold))
                                .foregroundStyle(palette.text)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 9)
                        .vellumGlass(palette, cornerRadius: 18, elevated: true)
                        .padding(.top, 82)
                        Spacer()
                    }
                    .allowsHitTesting(false)
                }
            }
        }
    }

    private func computeSmartDiscard(hand: ResourceCountMap, target: Int) -> ResourceCountMap {
        var result = ResourceCountMap.zero
        var remaining = target
        var working = hand
        while remaining > 0 {
            guard let top = ResourceType.allCases.max(by: { working[$0] < working[$1] }), working[top] > 0 else {
                break
            }
            working[top] -= 1
            result[top] += 1
            remaining -= 1
        }
        return result
    }
}

// MARK: - 2. Night King Robber Steal Victim Picker

public struct StealVictimModalSheet: View {
    public let game: ClientGameView
    public let selfPlayer: PublicPlayerView?
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onAction: (ClientAction) -> Void

    public init(
        game: ClientGameView,
        selfPlayer: PublicPlayerView?,
        locale: LocaleId,
        palette: VellumPalette,
        onAction: @escaping (ClientAction) -> Void
    ) {
        self.game = game
        self.selfPlayer = selfPlayer
        self.locale = locale
        self.palette = palette
        self.onAction = onAction
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        let isMySteal = game.subPhase == .stealResource
            && selfPlayer != nil
            && game.activePlayerId == selfPlayer?.id
            && !game.validMoves.stealVictimIds.isEmpty

        if isMySteal {
            let victims = game.validMoves.stealVictimIds.compactMap { vid in
                game.players.first(where: { $0.id == vid })
            }
            ZStack {
                palette.scrim.ignoresSafeArea()

                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 10) {
                        Image(systemName: "snowflake")
                            .font(.system(size: 19))
                            .foregroundStyle(palette.ice)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(t.stealModal.title)
                                .font(WCFonts.serif(17, weight: .bold))
                                .foregroundStyle(palette.text)
                            Text(t.stealModal.subtitle)
                                .font(WCFonts.sans(12))
                                .foregroundStyle(palette.textSecondary)
                        }
                    }

                    VStack(spacing: 8) {
                        ForEach(victims) { victim in
                            Button {
                                onAction(.stealFromPlayer(targetPlayerId: victim.id))
                            } label: {
                                HStack(spacing: 10) {
                                    HouseCrestView(house: victim.house, style: .shield, size: 32)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(Localization.localizePlayerName(victim.name, house: victim.house, locale: locale, isAi: victim.isAi))
                                            .font(WCFonts.sans(13.5, weight: .bold))
                                            .foregroundStyle(palette.text)
                                        Text(Localization.interpolate(t.stealModal.publicVpInfo, params: [
                                            "seatAndHouse": t.house(victim.house).seatAndHouse,
                                            "vp": "\(victim.publicVP)",
                                        ]))
                                        .font(WCFonts.sans(11))
                                        .foregroundStyle(palette.textSecondary)
                                    }
                                    Spacer()
                                    Text(Localization.interpolate(t.stealModal.stealActionChip, params: [
                                        "count": "\(victim.resourceCount)",
                                    ]))
                                    .font(WCFonts.sans(11.5, weight: .bold))
                                    .foregroundStyle(palette.ctaText)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 6)
                                    .background(palette.ctaMid, in: Capsule())
                                }
                                .padding(12)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .strokeBorder(palette.cardIvoryBorder, lineWidth: 0.8)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(22)
                .frame(width: 420)
                .vellumGlass(palette, cornerRadius: 24, isDrawer: true)
            }
        }
    }
}

// MARK: - 3. Chronicle Raven Log & Council Chat Drawer (Capped cleanly at 80 rows!)

public struct ChronicleDrawerView: View {
    public let game: ClientGameView
    public let chatMessages: [ChatMessage]
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onSendChat: ((String) -> Void)?
    public let onClose: () -> Void

    private enum Tab: Hashable { case log, chat }
    @State private var tab: Tab = .log
    @State private var draftChat: String = ""

    public init(
        game: ClientGameView,
        chatMessages: [ChatMessage] = [],
        locale: LocaleId,
        palette: VellumPalette,
        onSendChat: ((String) -> Void)? = nil,
        onClose: @escaping () -> Void
    ) {
        self.game = game
        self.chatMessages = chatMessages
        self.locale = locale
        self.palette = palette
        self.onSendChat = onSendChat
        self.onClose = onClose
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        let visibleLog = Array(game.log.suffix(80).reversed())

        VStack(alignment: .leading, spacing: 12) {
            HStack {
                HStack(spacing: 7) {
                    Image(systemName: "scroll.fill")
                        .foregroundStyle(palette.goldBright)
                    Text(t.chronicle.drawerTitle)
                        .font(WCFonts.serif(15, weight: .bold))
                        .foregroundStyle(palette.text)
                }
                Spacer()
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .font(.system(size: 10.5, weight: .bold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 28))
            }

            if onSendChat != nil {
                VellumSegmentedPicker(
                    options: [Tab.log, .chat],
                    selection: $tab,
                    palette: palette
                ) { item in
                    item == .log ? t.chronicle.ravenLogTab : t.chronicle.councilChatTab
                }
            }

            if tab == .log {
                ScrollView(.vertical, showsIndicators: true) {
                    LazyVStack(alignment: .leading, spacing: 7) {
                        if visibleLog.isEmpty {
                            Text(t.chronicle.emptyLog)
                                .font(WCFonts.sans(12))
                                .foregroundStyle(palette.textTertiary)
                                .padding(.vertical, 24)
                        } else {
                            ForEach(visibleLog) { entry in
                                VStack(alignment: .leading, spacing: 2) {
                                    HStack(spacing: 6) {
                                        Text(t.chronicle.categories[entry.category] ?? entry.category.rawValue)
                                            .font(WCFonts.sans(9.5, weight: .bold))
                                            .foregroundStyle(palette.gold)
                                        Spacer()
                                        Text(Localization.interpolate(t.common.turnCount, params: ["turn": "\(entry.turnNumber)"]))
                                            .font(WCFonts.monoDigits(9.5, weight: .medium))
                                            .foregroundStyle(palette.textTertiary)
                                    }
                                    Text(Localization.formatGameLog(entry, locale: locale, players: game.players))
                                        .font(WCFonts.sans(11.5))
                                        .foregroundStyle(palette.text)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                                .padding(9)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                        }
                    }
                }
                .frame(maxHeight: 420)
            } else {
                ScrollView(.vertical, showsIndicators: true) {
                    LazyVStack(alignment: .leading, spacing: 7) {
                        if chatMessages.isEmpty {
                            Text(t.chronicle.emptyChat)
                                .font(WCFonts.sans(12))
                                .foregroundStyle(palette.textTertiary)
                                .padding(.vertical, 24)
                        } else {
                            ForEach(chatMessages.suffix(80)) { msg in
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(msg.senderName)
                                        .font(WCFonts.sans(10.5, weight: .bold))
                                        .foregroundStyle(palette.goldBright)
                                    Text(msg.text)
                                        .font(WCFonts.sans(12))
                                        .foregroundStyle(palette.text)
                                }
                                .padding(8)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                        }
                    }
                }
                .frame(maxHeight: 370)

                if let onSendChat {
                    HStack(spacing: 6) {
                        TextField(t.chronicle.chatPlaceholder, text: $draftChat)
                            .textFieldStyle(.plain)
                            .font(WCFonts.sans(12))
                            .foregroundStyle(palette.text)
                            .padding(.horizontal, 10)
                            .frame(height: 32)
                            .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                            .onSubmit { submitChat(onSendChat) }

                        Button(t.chronicle.sendChatBtn) { submitChat(onSendChat) }
                            .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 32, cornerRadius: 9))
                            .disabled(draftChat.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
            }
        }
        .padding(16)
        .frame(width: 318)
        .vellumGlass(palette, cornerRadius: 20, isDrawer: true)
    }

    private func submitChat(_ handler: (String) -> Void) {
        let trimmed = draftChat.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        handler(trimmed)
        draftChat = ""
    }
}

// MARK: - 4. Rules & Building Costs Almanac Modal (All 5 Languages)

public struct AlmanacModalView: View {
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onClose: () -> Void

    public init(locale: LocaleId, palette: VellumPalette, onClose: @escaping () -> Void) {
        self.locale = locale
        self.palette = palette
        self.onClose = onClose
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        ZStack {
            palette.scrim
                .ignoresSafeArea()
                .onTapGesture(perform: onClose)

            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t.almanac.title)
                            .font(WCFonts.serif(20, weight: .bold))
                            .foregroundStyle(palette.goldBright)
                        Text(t.almanac.subtitle)
                            .font(WCFonts.sans(12))
                            .foregroundStyle(palette.textSecondary)
                    }
                    Spacer()
                    Button(action: onClose) {
                        Image(systemName: "xmark")
                            .font(.system(size: 12, weight: .bold))
                    }
                    .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 32))
                }

                ScrollView(.vertical, showsIndicators: true) {
                    VStack(alignment: .leading, spacing: 16) {
                        // Building Costs Table
                        VStack(alignment: .leading, spacing: 8) {
                            Text(t.almanac.buildingCostsHeading)
                                .font(WCFonts.serif(14, weight: .bold))
                                .foregroundStyle(palette.text)

                            ForEach(BuildableType.allCases) { bType in
                                let info = t.buildables[bType]
                                let cost = CatanRules.buildingCosts[bType] ?? .zero
                                HStack(spacing: 10) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        HStack(spacing: 6) {
                                            Text(info?.actionLabel ?? bType.rawValue)
                                                .font(WCFonts.sans(13, weight: .bold))
                                                .foregroundStyle(palette.text)
                                            if let badge = info?.vpBadge {
                                                Text(badge)
                                                    .font(WCFonts.sans(10, weight: .semibold))
                                                    .foregroundStyle(palette.goldBright)
                                                    .padding(.horizontal, 7)
                                                    .padding(.vertical, 2)
                                                    .background(palette.goldMuted, in: Capsule())
                                            }
                                        }
                                        Text(info?.description ?? "")
                                            .font(WCFonts.sans(11))
                                            .foregroundStyle(palette.textSecondary)
                                    }
                                    Spacer()
                                    HStack(spacing: 6) {
                                        ForEach(ResourceType.allCases.filter { cost[$0] > 0 }) { r in
                                            HStack(spacing: 3) {
                                                ResourceGlyphView(resource: r, size: 17)
                                                Text("\(cost[r])")
                                                    .font(WCFonts.monoDigits(11, weight: .bold))
                                                    .foregroundStyle(palette.text)
                                            }
                                        }
                                    }
                                }
                                .padding(10)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }
                        }

                        // Core Official Catan + 5-8P Expansion Rules
                        VStack(alignment: .leading, spacing: 8) {
                            ruleBlock(t.almanac.rules.victoryTitle, body: t.almanac.rules.victoryBody)
                            ruleBlock(t.almanac.rules.roadAndDistanceTitle, body: t.almanac.rules.roadAndDistanceBody)
                            ruleBlock(t.almanac.rules.nightKingTitle, body: t.almanac.rules.nightKingBody)
                            ruleBlock(t.almanac.rules.tradeTitle, body: t.almanac.rules.tradeBody)
                            ruleBlock(t.almanac.rules.devAndBankTitle, body: t.almanac.rules.devAndBankBody)
                            ruleBlock(t.almanac.rules.specialBuildTitle, body: t.almanac.rules.specialBuildBody)
                        }
                    }
                }
            }
            .padding(24)
            .frame(maxWidth: 640, maxHeight: 680)
            .vellumGlass(palette, cornerRadius: 24, isDrawer: true)
            .padding(24)
        }
    }

    private func ruleBlock(_ title: String, body: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title)
                .font(WCFonts.serif(13, weight: .bold))
                .foregroundStyle(palette.goldBright)
            Text(body)
                .font(WCFonts.sans(11.5))
                .foregroundStyle(palette.textSecondary)
                .lineSpacing(2)
        }
        .padding(11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

// MARK: - 5. Cinematic Iron Throne Victory Coronation Modal

public struct VictoryCoronationModal: View {
    public let game: ClientGameView
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onRematch: () -> Void
    public let onInspectRealm: () -> Void
    public let onBackToLobby: () -> Void

    public init(
        game: ClientGameView,
        locale: LocaleId,
        palette: VellumPalette,
        onRematch: @escaping () -> Void,
        onInspectRealm: @escaping () -> Void,
        onBackToLobby: @escaping () -> Void
    ) {
        self.game = game
        self.locale = locale
        self.palette = palette
        self.onRematch = onRematch
        self.onInspectRealm = onInspectRealm
        self.onBackToLobby = onBackToLobby
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        let sorted = game.players.sorted {
            ($0.totalVP ?? $0.publicVP) > ($1.totalVP ?? $1.publicVP)
        }
        let winner = game.players.first(where: { $0.id == game.winnerId }) ?? sorted.first

        ZStack {
            palette.scrim.ignoresSafeArea()

            VStack(spacing: 16) {
                Text(t.victory.eyebrow.uppercased())
                    .font(WCFonts.sans(11, weight: .bold))
                    .tracking(1.6)
                    .foregroundStyle(palette.gold)

                if let winner {
                    HouseCrestView(house: winner.house, style: .shield, size: 70)

                    Text(Localization.interpolate(t.victory.headline, params: [
                        "player": Localization.localizePlayerName(winner.name, house: winner.house, locale: locale, isAi: winner.isAi),
                        "house": t.house(winner.house).name,
                    ]))
                    .font(WCFonts.serif(22, weight: .bold))
                    .foregroundStyle(palette.goldBright)
                    .multilineTextAlignment(.center)

                    Text(Localization.interpolate(t.victory.subheadline, params: [
                        "vp": "\(winner.totalVP ?? winner.publicVP)",
                        "turn": "\(game.turnNumber)",
                    ]))
                    .font(WCFonts.sans(13, weight: .medium))
                    .foregroundStyle(palette.textSecondary)
                }

                // Final Standings with Revealed Hidden VP Relics
                VStack(spacing: 7) {
                    ForEach(Array(sorted.enumerated()), id: \.element.id) { idx, p in
                        let totalVp = p.totalVP ?? p.publicVP
                        let relics = p.revealedVpCards ?? []
                        HStack(spacing: 10) {
                            Text("#\(idx + 1)")
                                .font(WCFonts.monoDigits(12, weight: .bold))
                                .foregroundStyle(idx == 0 ? palette.goldBright : palette.textSecondary)
                                .frame(width: 24)

                            HouseCrestView(house: p.house, style: .shield, size: 24)

                            VStack(alignment: .leading, spacing: 1) {
                                Text(Localization.localizePlayerName(p.name, house: p.house, locale: locale, isAi: p.isAi))
                                    .font(WCFonts.sans(13, weight: .bold))
                                    .foregroundStyle(palette.text)
                                HStack(spacing: 6) {
                                    Text(t.house(p.house).name)
                                        .font(WCFonts.sans(10.5))
                                        .foregroundStyle(palette.textSecondary)
                                    if !relics.isEmpty {
                                        Text("· +\(relics.count) VP (\(relics.compactMap { t.devCards.vpRelics[$0]?.name }.joined(separator: ", ")))")
                                            .font(WCFonts.sans(10, weight: .semibold))
                                            .foregroundStyle(palette.gold)
                                            .lineLimit(1)
                                    }
                                }
                            }

                            Spacer()

                            Text("\(totalVp) VP")
                                .font(WCFonts.monoDigits(15, weight: .heavy))
                                .foregroundStyle(idx == 0 ? palette.goldBright : palette.text)
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .background(idx == 0 ? palette.goldMuted : palette.cardIvory, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .strokeBorder(idx == 0 ? palette.borderGold : palette.cardIvoryBorder, lineWidth: idx == 0 ? 1.2 : 0.7)
                        }
                    }
                }

                // Action Row
                HStack(spacing: 10) {
                    Button(t.victory.rematchBtn, action: onRematch)
                        .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 40, cornerRadius: 12))

                    Button(t.victory.inspectRealmBtn, action: onInspectRealm)
                        .buttonStyle(VellumPillButtonStyle(palette: palette, height: 40, cornerRadius: 12))

                    Button(t.victory.backToLobbyBtn, action: onBackToLobby)
                        .buttonStyle(VellumPillButtonStyle(palette: palette, height: 40, cornerRadius: 12))
                }
                .padding(.top, 4)
            }
            .padding(26)
            .frame(maxWidth: 560)
            .vellumGlass(palette, cornerRadius: 26, isDrawer: true)
            .padding(24)
        }
    }
}
