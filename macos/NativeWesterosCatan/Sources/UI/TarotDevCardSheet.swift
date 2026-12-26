import SwiftUI

/// Arched Gothic Window Mask for Plate 3 Sunlit Ivory-Vellum Tarot Cards
private struct GothicArchShape: Shape {
    func path(in rect: CGRect) -> Path {
        let archR = rect.width * 0.48
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.minY + archR))
        p.addQuadCurve(
            to: CGPoint(x: rect.midX, y: rect.minY),
            control: CGPoint(x: rect.minX, y: rect.minY)
        )
        p.addQuadCurve(
            to: CGPoint(x: rect.maxX, y: rect.minY + archR),
            control: CGPoint(x: rect.maxX, y: rect.minY)
        )
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// Plate 3 — Physical Sunlit Ivory-Vellum Collector Tarot Card (`186×294pt`, zero text clipping!)
public struct TarotDevCardView: View {
    public let type: DevCardType
    public let variant: CardArtVariant
    public let title: String
    public let flavorTitle: String
    public let description: String
    public let badgeText: String?
    public let badgeTone: BadgeTone
    public let actionLabel: String?
    public let actionDisabled: Bool
    public let fanAngle: Double
    public let fanLiftY: CGFloat
    public let isNewFlip: Bool
    public let palette: VellumPalette
    public let onCardTap: (() -> Void)?
    public let onAction: (() -> Void)?

    @State private var isHovered: Bool = false
    @State private var flipAngle: Double = 0

    public enum BadgeTone: Sendable {
        case playable, locked, vp, deck
    }

    public init(
        type: DevCardType,
        variant: CardArtVariant,
        title: String,
        flavorTitle: String,
        description: String,
        badgeText: String? = nil,
        badgeTone: BadgeTone = .deck,
        actionLabel: String? = nil,
        actionDisabled: Bool = false,
        fanAngle: Double = 0,
        fanLiftY: CGFloat = 0,
        isNewFlip: Bool = false,
        palette: VellumPalette,
        onCardTap: (() -> Void)? = nil,
        onAction: (() -> Void)? = nil
    ) {
        self.type = type
        self.variant = variant
        self.title = title
        self.flavorTitle = flavorTitle
        self.description = description
        self.badgeText = badgeText
        self.badgeTone = badgeTone
        self.actionLabel = actionLabel
        self.actionDisabled = actionDisabled
        self.fanAngle = fanAngle
        self.fanLiftY = fanLiftY
        self.isNewFlip = isNewFlip
        self.palette = palette
        self.onCardTap = onCardTap
        self.onAction = onAction
    }

    public var body: some View {
        let showingBack = flipAngle > 90

        ZStack {
            if showingBack {
                // Embossed Vellum & Bronze Iron Throne Card Back
                VStack(spacing: 8) {
                    IronThroneEmblemView(size: 62, color: palette.gold)
                    Text("WESTEROS")
                        .font(WCFonts.serif(10, weight: .bold))
                        .tracking(2.4)
                        .foregroundStyle(palette.gold)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0))
            } else {
                // FRONT FACE — Sunlit Ivory-Vellum Double-Bronze Tarot Card
                VStack(spacing: 5) {
                    // Header Title + Seal
                    VStack(spacing: 2.5) {
                        Text(title.uppercased())
                            .font(WCFonts.serif(11.5, weight: .bold))
                            .tracking(0.5)
                            .foregroundStyle(palette.tarotInk)
                            .lineLimit(1)
                            .minimumScaleFactor(0.84)

                        if let badgeText {
                            badgePill(badgeText)
                        }
                    }

                    // Vaulted Arched Watercolor Illustration Window
                    WatercolorCardImageView(stem: variant.filename)
                        .frame(maxWidth: .infinity)
                        .frame(minHeight: 132, maxHeight: .infinity)
                        .clipShape(GothicArchShape())
                        .overlay {
                            GothicArchShape()
                                .stroke(palette.tarotFiligree, lineWidth: 1.2)
                        }
                        .padding(.horizontal, 3)

                    // Bespoke Westeros Flavor Title + Full Unclipped Rule Copy
                    VStack(spacing: 2.5) {
                        Text(flavorTitle.uppercased())
                            .font(WCFonts.serif(9.8, weight: .bold))
                            .tracking(0.3)
                            .foregroundStyle(palette.goldBright)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)

                        Text(description)
                            .font(WCFonts.sans(8.9, weight: .regular))
                            .foregroundStyle(palette.tarotSubInk)
                            .multilineTextAlignment(.center)
                            .lineSpacing(1.5)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.horizontal, 2)

                    if let actionLabel, let onAction {
                        Button(action: onAction) {
                            Text(actionLabel)
                                .font(WCFonts.sans(10.5, weight: .bold))
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(
                            BurnishedGoldButtonStyle(palette: palette, height: 26, cornerRadius: 13)
                        )
                        .disabled(actionDisabled)
                        .opacity(actionDisabled ? 0.42 : 1.0)
                        .padding(.top, 2)
                    }
                }
                .padding(.horizontal, 13)
                .padding(.top, 11)
                .padding(.bottom, 13)
            }
        }
        .frame(width: 186, height: 294)
        .background {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(
                    LinearGradient(
                        colors: [palette.tarotPaperTop, palette.tarotPaperBottom],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
        }
        .overlay {
            // Double Antique-Bronze Engraved Filigree Frame
            ZStack {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(palette.tarotBorder, lineWidth: 1.1)
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .strokeBorder(palette.tarotFiligree, lineWidth: 0.9)
                    .padding(5)
            }
        }
        .shadow(
            color: Color(hex: 0x18222E, alpha: isHovered ? 0.36 : 0.24),
            radius: isHovered ? 22 : 14,
            x: 0,
            y: isHovered ? 14 : 8
        )
        .rotation3DEffect(.degrees(flipAngle), axis: (x: 0, y: 1, z: 0), perspective: 0.6)
        .rotationEffect(.degrees(isHovered ? 0 : fanAngle), anchor: .bottom)
        .offset(y: isHovered ? -20 : fanLiftY)
        .scaleEffect(isHovered ? 1.08 : 1.0)
        .zIndex(isHovered ? 30 : 1)
        .animation(.spring(response: 0.28, dampingFraction: 0.74), value: isHovered)
        .onHover { hovering in
            isHovered = hovering
        }
        .onTapGesture {
            onCardTap?()
        }
        .onAppear {
            if isNewFlip {
                flipAngle = 180
                withAnimation(.spring(response: 0.72, dampingFraction: 0.76)) {
                    flipAngle = 0
                }
            }
        }
    }

    @ViewBuilder
    private func badgePill(_ text: String) -> some View {
        let (bg, fg, border): (Color, Color, Color) = {
            switch badgeTone {
            case .vp:
                return (Color(hex: 0x9E2424), Color(hex: 0xFFFAF0), Color(hex: 0xF5D97E, alpha: 0.5))
            case .playable:
                return (palette.successBg, palette.success, palette.success.opacity(0.6))
            case .locked:
                return (palette.dangerBg, palette.danger, palette.danger.opacity(0.5))
            case .deck:
                return (palette.goldMuted, palette.goldBright, palette.borderGold)
            }
        }()

        Text(text)
            .font(WCFonts.monoDigits(9, weight: .bold))
            .foregroundStyle(fg)
            .padding(.horizontal, 7)
            .padding(.vertical, 1.5)
            .background(bg, in: Capsule())
            .overlay { Capsule().strokeBorder(border, lineWidth: 0.6) }
    }
}

/// Plate 3 — Collector-Grade Development Card Fan & 15-Card Non-Repeating Westeros Deck Gallery
public struct TarotDevCardSheet: View {
    public let game: ClientGameView
    public let selfPlayer: PublicPlayerView?
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onAction: (ClientAction) -> Void
    public let onClose: () -> Void

    private enum ShowcaseTab: Hashable {
        case hand
        case gallery
    }

    @State private var tab: ShowcaseTab = .gallery
    @State private var didInitTab: Bool = false
    @State private var galleryActiveType: DevCardType = .victoryPoint
    @State private var galleryVariantIndex: [DevCardType: Int] = [
        .knight: 0,
        .roadBuilding: 0,
        .yearOfPlenty: 0,
        .monopoly: 0,
        .victoryPoint: 3, // Red Keep Iron Throne default
    ]
    @State private var configuringCard: DevCardInstance? = nil
    @State private var plentyPicks: [ResourceType] = []
    @State private var monopolyPick: ResourceType = .ore
    @State private var knownCardIds: Set<String> = []
    @State private var newlyDrawnIds: Set<String> = []

    private let galleryOrder: [DevCardType] = [
        .knight, .roadBuilding, .yearOfPlenty, .monopoly, .victoryPoint,
    ]

    public init(
        game: ClientGameView,
        selfPlayer: PublicPlayerView?,
        locale: LocaleId,
        palette: VellumPalette,
        onAction: @escaping (ClientAction) -> Void,
        onClose: @escaping () -> Void
    ) {
        self.game = game
        self.selfPlayer = selfPlayer
        self.locale = locale
        self.palette = palette
        self.onAction = onAction
        self.onClose = onClose
    }

    private var t: TranslationBundle { Localization.bundle(for: locale) }

    private var unplayedCards: [DevCardInstance] {
        (selfPlayer?.devCards ?? []).filter { $0.played != true }
    }

    public var body: some View {
        ZStack {
            palette.scrim
                .ignoresSafeArea()
                .onTapGesture(perform: onClose)

            VStack(spacing: 14) {
                // Single-row Apple macOS Showcase Header
                HStack(spacing: 14) {
                    HStack(spacing: 10) {
                        Image(systemName: "scroll.fill")
                            .font(.system(size: 18))
                            .foregroundStyle(palette.goldBright)

                        VStack(alignment: .leading, spacing: 2) {
                            Text(t.devCards.drawerTitle.uppercased())
                                .font(WCFonts.serif(16, weight: .bold))
                                .foregroundStyle(palette.text)
                                .lineLimit(1)
                            Text("\(Localization.interpolate(t.devCards.deckRemainingLabel, params: ["count": "\(game.devDeckCount)"])) · \(t.devCards.onePerTurnNotice)")
                                .font(WCFonts.sans(11))
                                .foregroundStyle(palette.textSecondary)
                                .lineLimit(1)
                        }
                    }

                    Spacer(minLength: 8)

                    VellumSegmentedPicker(
                        options: [ShowcaseTab.hand, .gallery],
                        selection: $tab,
                        palette: palette
                    ) { item in
                        item == .hand
                            ? "\(t.expansion.tarotMyHandTab) (\(unplayedCards.count))"
                            : t.expansion.tarotGalleryTab
                    }
                    .frame(width: 248)

                    if game.validMoves.canBuyDevCard {
                        Button {
                            onAction(.buyDevCard)
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: "plus.circle.fill")
                                Text(t.devCards.buyBtn)
                            }
                        }
                        .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 34, cornerRadius: 10))
                    }

                    Button(action: onClose) {
                        Image(systemName: "xmark")
                            .font(.system(size: 12, weight: .bold))
                    }
                    .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 32))
                }

                // Arched Collector Tarot Fan Stage
                if tab == .hand {
                    handFanContent
                } else {
                    galleryFanContent
                }

                // Interactive Sub-Composers for Year of Plenty & Monopoly
                if let card = configuringCard {
                    if card.type == .yearOfPlenty {
                        yearOfPlentyComposer(for: card)
                    } else if card.type == .monopoly {
                        monopolyComposer(for: card)
                    }
                }
            }
            .padding(.horizontal, 26)
            .padding(.vertical, 22)
            .frame(maxWidth: 1040)
            .vellumGlass(palette, cornerRadius: 28, isDrawer: true)
            .padding(24)
        }
        .onAppear {
            if !didInitTab {
                tab = unplayedCards.isEmpty ? .gallery : .hand
                knownCardIds = Set(unplayedCards.map(\.id))
                didInitTab = true
            }
        }
        .onChange(of: unplayedCards.map(\.id)) { newIds in
            let newSet = Set(newIds)
            let added = newSet.subtracting(knownCardIds)
            if !added.isEmpty {
                tab = .hand
                newlyDrawnIds = added
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 1_100_000_000)
                    newlyDrawnIds = []
                }
            }
            knownCardIds = newSet
        }
    }

    // MARK: - Player's Hand Fan

    @ViewBuilder
    private var handFanContent: some View {
        if unplayedCards.isEmpty {
            VStack(spacing: 14) {
                Text(t.actionDock.emptyDevCards)
                    .font(WCFonts.sans(13))
                    .foregroundStyle(palette.textSecondary)
                Button(t.expansion.tarotGalleryTab) {
                    withAnimation { tab = .gallery }
                }
                .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true))
            }
            .padding(.vertical, 48)
        } else {
            let variantMap = CardArtworkCatalog.assignDevCardVariantIndices(unplayedCards)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: -14) {
                    ForEach(Array(unplayedCards.enumerated()), id: \.element.id) { idx, card in
                        let vIdx = variantMap[card.id] ?? 0
                        let variant = CardArtworkCatalog.devCardVariant(for: card.type, variantIndex: vIdx, vpCardId: card.vpCardId)
                        let cardText = t.devCards.cards[card.type]
                        let relicText = card.vpCardId.flatMap { t.devCards.vpRelics[$0] }
                        let check = canPlay(card)
                        let boughtNow = card.type != .victoryPoint && card.boughtOnTurn == game.turnNumber
                        let metrics = fanMetrics(index: idx, total: unplayedCards.count)

                        TarotDevCardView(
                            type: card.type,
                            variant: variant,
                            title: cardText?.name ?? card.type.rawValue,
                            flavorTitle: variant.localizedTitle(for: locale),
                            description: relicText?.description ?? cardText?.shortDesc ?? "",
                            badgeText: card.type == .victoryPoint
                                ? "+1 VP"
                                : (boughtNow ? t.actionDock.boughtThisTurnTag : (check.ok ? t.actionDock.playableTag : nil)),
                            badgeTone: card.type == .victoryPoint ? .vp : (boughtNow ? .locked : .playable),
                            actionLabel: card.type == .victoryPoint ? nil : t.devCards.playBtn,
                            actionDisabled: !check.ok,
                            fanAngle: metrics.angle,
                            fanLiftY: metrics.liftY,
                            isNewFlip: newlyDrawnIds.contains(card.id),
                            palette: palette,
                            onAction: { triggerPlay(card) }
                        )
                    }
                }
                .padding(.horizontal, 44)
                .padding(.vertical, 32)
            }
        }
    }

    // MARK: - 15-Card Non-Repeating Westeros Collector Gallery

    private var galleryFanContent: some View {
        VStack(spacing: 14) {
            HStack(spacing: -10) {
                ForEach(Array(galleryOrder.enumerated()), id: \.element) { idx, type in
                    let variants = CardArtworkCatalog.devCardVariants[type] ?? []
                    let vIdx = galleryVariantIndex[type] ?? 0
                    let active = variants.isEmpty
                        ? CardArtVariant(id: type.rawValue, filename: "dev_knight_1.jpg", title: [.en: type.rawValue])
                        : variants[vIdx % variants.count]
                    let cardText = t.devCards.cards[type]
                    let metrics = fanMetrics(index: idx, total: galleryOrder.count)

                    TarotDevCardView(
                        type: type,
                        variant: active,
                        title: cardText?.name ?? type.rawValue,
                        flavorTitle: active.localizedTitle(for: locale),
                        description: cardText?.shortDesc ?? "",
                        badgeText: "\(vIdx + 1)/\(max(1, variants.count))",
                        badgeTone: type == .victoryPoint ? .vp : .deck,
                        fanAngle: metrics.angle,
                        fanLiftY: metrics.liftY,
                        palette: palette,
                        onCardTap: {
                            withAnimation(.spring(response: 0.25, dampingFraction: 0.8)) {
                                galleryActiveType = type
                                galleryVariantIndex[type] = (vIdx + 1) % max(1, variants.count)
                            }
                        }
                    )
                }
            }
            .padding(.top, 22)
            .padding(.bottom, 16)

            // Interactive 15-Card Switcher Pills (Category + Individual Westeros Paintings)
            VStack(spacing: 7) {
                HStack(spacing: 6) {
                    ForEach(galleryOrder) { type in
                        let count = CardArtworkCatalog.devCardVariants[type]?.count ?? 0
                        Button("\(t.devCards.cards[type]?.catanName ?? type.rawValue) (\(count))") {
                            galleryActiveType = type
                        }
                        .buttonStyle(
                            VellumPillButtonStyle(palette: palette, isActive: galleryActiveType == type, height: 26, cornerRadius: 13)
                        )
                    }
                }

                HStack(spacing: 6) {
                    let list = CardArtworkCatalog.devCardVariants[galleryActiveType] ?? []
                    ForEach(Array(list.enumerated()), id: \.element.id) { idx, variant in
                        let selected = (galleryVariantIndex[galleryActiveType] ?? 0) == idx
                        Button(variant.localizedTitle(for: locale)) {
                            galleryVariantIndex[galleryActiveType] = idx
                        }
                        .buttonStyle(
                            VellumPillButtonStyle(palette: palette, isActive: selected, height: 27, cornerRadius: 13)
                        )
                    }
                }
            }
        }
    }

    // MARK: - Year of Plenty & Monopoly Interactive Sub-Composers

    private func yearOfPlentyComposer(for card: DevCardInstance) -> some View {
        let totalBank = ResourceType.allCases.reduce(0) { $0 + game.bank[$1] }
        let required = min(2, totalBank)
        return VStack(alignment: .leading, spacing: 10) {
            Text(t.devCards.yearOfPlenty.title)
                .font(WCFonts.serif(13.5, weight: .bold))
                .foregroundStyle(palette.text)
            Text(t.devCards.yearOfPlenty.prompt)
                .font(WCFonts.sans(11.5))
                .foregroundStyle(palette.textSecondary)

            HStack(spacing: 8) {
                ForEach(ResourceType.allCases) { res in
                    let picked = plentyPicks.filter { $0 == res }.count
                    let bankLeft = game.bank[res]
                    Button {
                        if plentyPicks.count < required && bankLeft > picked {
                            plentyPicks.append(res)
                        }
                    } label: {
                        VStack(spacing: 4) {
                            ResourceGlyphView(resource: res, size: 22)
                            Text(t.resource(res).shortName)
                                .font(WCFonts.sans(11, weight: .semibold))
                            Text(picked > 0 ? "×\(picked)" : "\(bankLeft)")
                                .font(WCFonts.monoDigits(10, weight: .bold))
                                .foregroundStyle(picked > 0 ? palette.goldBright : palette.textSecondary)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(picked > 0 ? palette.goldMuted : palette.cardIvory, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 11, style: .continuous)
                                .strokeBorder(picked > 0 ? palette.borderGold : palette.cardIvoryBorder, lineWidth: 0.8)
                        }
                    }
                    .buttonStyle(.plain)
                    .disabled(plentyPicks.count >= required || bankLeft <= picked)
                }
            }

            HStack {
                Spacer()
                Button(plentyPicks.isEmpty ? t.common.cancel : t.common.reset) {
                    if plentyPicks.isEmpty { configuringCard = nil } else { plentyPicks = [] }
                }
                .buttonStyle(VellumPillButtonStyle(palette: palette, height: 32))

                Button(t.devCards.yearOfPlenty.confirmBtn) {
                    guard required > 0, plentyPicks.count == required else { return }
                    let r1 = plentyPicks[0]
                    let r2 = plentyPicks.count > 1 ? plentyPicks[1] : r1
                    onAction(.playYearOfPlenty(resources: [r1, r2], cardId: card.id))
                    configuringCard = nil
                    onClose()
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 32, cornerRadius: 10))
                .disabled(required == 0 || plentyPicks.count != required)
            }
        }
        .padding(14)
        .background(palette.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(palette.borderGold, lineWidth: 0.8)
        }
    }

    private func monopolyComposer(for card: DevCardInstance) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(t.devCards.monopoly.title)
                .font(WCFonts.serif(13.5, weight: .bold))
                .foregroundStyle(palette.text)
            Text(t.devCards.monopoly.prompt)
                .font(WCFonts.sans(11.5))
                .foregroundStyle(palette.textSecondary)

            HStack(spacing: 8) {
                ForEach(ResourceType.allCases) { res in
                    let selected = monopolyPick == res
                    Button {
                        monopolyPick = res
                    } label: {
                        VStack(spacing: 4) {
                            ResourceGlyphView(resource: res, size: 22)
                            Text(t.resource(res).shortName)
                                .font(WCFonts.sans(11, weight: .semibold))
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(selected ? palette.goldMuted : palette.cardIvory, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 11, style: .continuous)
                                .strokeBorder(selected ? palette.borderGold : palette.cardIvoryBorder, lineWidth: selected ? 1.2 : 0.7)
                        }
                    }
                    .buttonStyle(.plain)
                }
            }

            HStack {
                Spacer()
                Button(t.common.cancel) { configuringCard = nil }
                    .buttonStyle(VellumPillButtonStyle(palette: palette, height: 32))

                Button(Localization.interpolate(t.devCards.monopoly.confirmBtn, params: [
                    "resource": t.resource(monopolyPick).name,
                ])) {
                    onAction(.playMonopoly(resource: monopolyPick, cardId: card.id))
                    configuringCard = nil
                    onClose()
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 32, cornerRadius: 10))
            }
        }
        .padding(14)
        .background(palette.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(palette.borderGold, lineWidth: 0.8)
        }
    }

    // MARK: - Helpers

    private func canPlay(_ card: DevCardInstance) -> (ok: Bool, reason: String) {
        if card.type == .victoryPoint {
            return (false, t.actionDock.disabledReasons.vpAutoRevealed)
        }
        guard let me = selfPlayer, game.activePlayerId == me.id else {
            return (false, t.actionDock.disabledReasons.notYourTurn)
        }
        if me.hasPlayedDevCardThisTurn {
            return (false, t.actionDock.disabledReasons.oneDevCardPerTurn)
        }
        if card.boughtOnTurn == game.turnNumber {
            return (false, t.actionDock.disabledReasons.boughtThisTurn)
        }
        if !game.validMoves.playableDevCards.contains(card.type) {
            return (false, t.actionDock.disabledReasons.mustRollFirst)
        }
        return (true, "")
    }

    private func triggerPlay(_ card: DevCardInstance) {
        guard canPlay(card).ok else { return }
        switch card.type {
        case .knight:
            onAction(.playKnight(cardId: card.id))
            onClose()
        case .roadBuilding:
            onAction(.playRoadBuilding(cardId: card.id))
            onClose()
        case .yearOfPlenty:
            plentyPicks = []
            configuringCard = card
        case .monopoly:
            configuringCard = card
        case .victoryPoint:
            break
        }
    }

    private func fanMetrics(index: Int, total: Int) -> (angle: Double, liftY: CGFloat) {
        guard total > 1 else { return (0, 0) }
        let mid = Double(total - 1) / 2.0
        let norm = (Double(index) - mid) / max(1.0, mid)
        let maxAngle = min(8.5, Double(total) * 2.0)
        return (norm * maxAngle, CGFloat(norm * norm * 14.0))
    }
}
