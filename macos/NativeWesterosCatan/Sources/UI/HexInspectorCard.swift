import SwiftUI

/// Plate 3 — Floating Sunlit Frosted-Vellum `HEX INSPECTOR` Diorama Loupe Card
/// Supports touring all 19 / 30 / 37 non-repeating Westeros dioramas with prev/next arrows,
/// dice probability pips, Night King freeze alert + 1-click Move Robber CTA, and adjacent strongholds!
public struct HexInspectorCard: View {
    public let game: ClientGameView
    public let selectedHexId: String
    public let selfPlayer: PublicPlayerView?
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onSelectHex: (String) -> Void
    public let onAction: (ClientAction) -> Void
    public let onClose: () -> Void

    public init(
        game: ClientGameView,
        selectedHexId: String,
        selfPlayer: PublicPlayerView?,
        locale: LocaleId,
        palette: VellumPalette,
        onSelectHex: @escaping (String) -> Void,
        onAction: @escaping (ClientAction) -> Void,
        onClose: @escaping () -> Void
    ) {
        self.game = game
        self.selectedHexId = selectedHexId
        self.selfPlayer = selfPlayer
        self.locale = locale
        self.palette = palette
        self.onSelectHex = onSelectHex
        self.onAction = onAction
        self.onClose = onClose
    }

    private var t: TranslationBundle { Localization.bundle(for: locale) }

    public var body: some View {
        let hex = game.hexes[selectedHexId] ?? game.hexOrder.first.flatMap { game.hexes[$0] }
        if let hex {
            let sceneText = t.scene(hex.sceneId)
            let orderIdx = game.hexOrder.firstIndex(of: hex.id) ?? 0
            let totalCount = max(1, game.hexOrder.count)
            let canMoveRobberHere = game.subPhase == .moveRobber
                && selfPlayer != nil
                && game.activePlayerId == selfPlayer?.id
                && game.validMoves.robberHexIds.contains(hex.id)
            let probabilityPct = String(format: "%.1f", Double(hex.pips) / 36.0 * 100.0)
            let topology = BoardTopology.forPreset(game.mapPreset)
            let adjacentBuildings: [(VertexBuilding, String)] = {
                guard let topoHex = topology.hexes.first(where: { $0.id == hex.id }) else { return [] }
                return topoHex.vertexIds.compactMap { vid in
                    guard let b = game.vertices[vid]?.building else { return nil }
                    return (b, vid)
                }
            }()

            VStack(alignment: .leading, spacing: 11) {
                // Header: HEX INSPECTOR + Diorama X/N + Prev/Next/Close
                HStack(spacing: 6) {
                    Text(t.expansion.hexInspectorEyebrow.uppercased())
                        .font(WCFonts.sans(10, weight: .bold))
                        .tracking(0.9)
                        .foregroundStyle(palette.gold)

                    Text(Localization.interpolate(t.inspector.galleryCounter, params: [
                        "current": "\(orderIdx + 1)",
                        "total": "\(totalCount)",
                    ]))
                    .font(WCFonts.monoDigits(10.5, weight: .semibold))
                    .foregroundStyle(palette.textSecondary)

                    Spacer()

                    Button {
                        let prevIdx = (orderIdx - 1 + totalCount) % totalCount
                        onSelectHex(game.hexOrder[prevIdx])
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 10.5, weight: .bold))
                    }
                    .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 26))

                    Button {
                        let nextIdx = (orderIdx + 1) % totalCount
                        onSelectHex(game.hexOrder[nextIdx])
                    } label: {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 10.5, weight: .bold))
                    }
                    .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 26))

                    Button(action: onClose) {
                        Image(systemName: "xmark")
                            .font(.system(size: 10.5, weight: .bold))
                    }
                    .buttonStyle(VellumCircleButtonStyle(palette: palette, diameter: 26))
                }

                // Region + GoT Landmark Title
                VStack(alignment: .leading, spacing: 2) {
                    Text(sceneText.region)
                        .font(WCFonts.sans(11, weight: .semibold))
                        .foregroundStyle(palette.gold)
                    Text(sceneText.title.uppercased())
                        .font(WCFonts.serif(16, weight: .bold))
                        .foregroundStyle(palette.text)
                }

                // Resource Yield + Number Token Probability Pill (Plate 3!)
                HStack(spacing: 8) {
                    if let res = hex.resource {
                        HStack(spacing: 5) {
                            ResourceGlyphView(resource: res, size: 17)
                            Text("+1 \(t.resource(res).shortName)")
                                .font(WCFonts.sans(11.5, weight: .bold))
                                .foregroundStyle(palette.text)
                        }
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(palette.cardIvory, in: Capsule())
                        .overlay { Capsule().strokeBorder(palette.cardIvoryBorder, lineWidth: 0.7) }
                    } else {
                        HStack(spacing: 5) {
                            Image(systemName: "snowflake")
                                .foregroundStyle(palette.ice)
                            Text(t.inspector.desertNoToken)
                                .font(WCFonts.sans(11.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                        }
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(palette.cardIvory, in: Capsule())
                    }

                    if let num = hex.numberToken {
                        let isHot = num == 6 || num == 8
                        HStack(spacing: 5) {
                            Text("\(num)")
                                .font(WCFonts.serif(13, weight: .bold))
                                .foregroundStyle(isHot ? palette.danger : palette.text)
                            Text(String(repeating: "•", count: hex.pips))
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(isHot ? palette.danger : palette.gold)
                            Text("\(probabilityPct)%")
                                .font(WCFonts.monoDigits(10.5, weight: .semibold))
                                .foregroundStyle(palette.textSecondary)
                        }
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(palette.cardIvory, in: Capsule())
                        .overlay { Capsule().strokeBorder(palette.cardIvoryBorder, lineWidth: 0.7) }
                    }
                }

                // Night King Frozen Production Alert
                if hex.hasRobber {
                    HStack(spacing: 7) {
                        Image(systemName: "snowflake")
                            .foregroundStyle(palette.ice)
                        Text(t.inspector.frozenByNightKing)
                            .font(WCFonts.sans(11, weight: .semibold))
                            .foregroundStyle(palette.ice)
                    }
                    .padding(9)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(palette.iceBg, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                }

                // Narrative Lore
                Text(sceneText.narrative)
                    .font(WCFonts.sans(11.5))
                    .foregroundStyle(palette.textSecondary)
                    .lineSpacing(2)

                // Sculpted Miniature Landmarks
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 5) {
                        Image(systemName: "sparkles")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.gold)
                        Text(t.inspector.landmarksHeading)
                            .font(WCFonts.sans(11, weight: .bold))
                            .foregroundStyle(palette.goldBright)
                    }
                    ForEach(sceneText.landmarks, id: \.self) { mark in
                        Text("· \(mark)")
                            .font(WCFonts.sans(11))
                            .foregroundStyle(palette.textSecondary)
                    }
                }

                // Adjacent Great House Strongholds
                if !adjacentBuildings.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(adjacentBuildings, id: \.1) { b, _ in
                            HStack(spacing: 4) {
                                HouseCrestView(house: b.house, style: .shield, size: 16)
                                Text(t.house(b.house).shortName)
                                    .font(WCFonts.sans(10.5, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                Image(systemName: b.type == .city ? "building.columns.fill" : "house.fill")
                                    .font(.system(size: 9.5))
                                    .foregroundStyle(palette.gold)
                            }
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(palette.cardIvory, in: Capsule())
                        }
                    }
                }

                // 1-Click Move Night King CTA during Robber Sub-Phase
                if canMoveRobberHere {
                    Button {
                        onAction(.moveRobber(hexId: hex.id))
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "snowflake")
                            Text(t.inspector.moveNightKingBtn)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 36, cornerRadius: 11))
                }
            }
            .padding(16)
            .frame(width: 316)
            .vellumGlass(palette, cornerRadius: 20, isDrawer: true)
        }
    }
}
