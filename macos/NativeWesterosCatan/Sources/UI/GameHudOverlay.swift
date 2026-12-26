import AppKit
import SwiftUI

public enum ActiveHudSheet: Equatable, Sendable {
    case inspector
    case trade
    case devCards
    case chronicle
    case almanac
}

/// Plate 2 — Minimalist Sunlit In-Game HUD Overlay
/// - Top Center: Slim translucent Turn Whisper Capsule (zero truncation) + Rose Blocked-Placement Whisper Pill
/// - Top Right: 5 Circular Frosted-Vellum Utility Orbs (Rim/Pure Toggle `N`, Camera, Chronicle, Almanac, Control Center)
/// - Left Edge: Frosted-Vellum House VP Pills (champagne-gold halo on active player, compact for 7–8P, click detail popover)
/// - Bottom 3-Zone Spatial HUD (HIDDEN during Setup Rounds 1–2 & Finished):
///   - Bottom-Left: Sculpted Ivory-Ceramic Dice Dish + Antique-Bronze Sum Medallion (click to roll / toggle 2–12 histogram)
///   - Bottom-Center: 15 Non-Repeating Layered Westeros Watercolor Resource Stacks (fan open on hover + delta chips!)
///   - Bottom-Right: Frosted-Vellum Action Capsule (`Build | Trade | Dev Card | Burnished-Gold End Turn`) + Build Popover
public struct GameHudOverlay: View {
    public let game: ClientGameView
    public let selfPlayer: PublicPlayerView?
    public let activeBuildMode: HoveredBuildMode?
    public let blockedPlacement: BlockedPlacementEvent?
    public let cameraPreset: BoardCameraPreset
    public let lightingTheme: LightingTheme
    public let numberDisplayMode: NumberDisplayMode
    public let muted: Bool
    public let zenMode: Bool
    public let locale: LocaleId
    public let activeSheet: ActiveHudSheet?
    public let roomCode: String?
    public let inviteUrl: String?
    public let lanInviteUrls: [String]

    public let onSetBuildMode: (HoveredBuildMode?) -> Void
    public let onAction: (ClientAction) -> Void
    public let onChangeCamera: (BoardCameraPreset) -> Void
    public let onToggleNumberDisplayMode: () -> Void
    public let onToggleTheme: () -> Void
    public let onToggleMute: () -> Void
    public let onToggleZen: () -> Void
    public let onToggleSheet: (ActiveHudSheet) -> Void
    public let onChangeLocale: (LocaleId) -> Void
    public let onLeaveGame: () -> Void

    @State private var openTopMenu: TopPopover? = nil
    @State private var openBottomPopover: BottomPopover? = nil
    @State private var inspectedPlayerId: String? = nil
    @State private var hoveredResource: ResourceType? = nil
    @State private var diceSpinAngle: Double = 0
    @State private var prevHand: ResourceCountMap? = nil
    @State private var deltas: [ResourceType: Int] = [:]
    @State private var copiedLink: Bool = false

    private enum TopPopover: Equatable {
        case camera
        case controlCenter
    }

    private enum BottomPopover: Equatable {
        case build
        case histogram
    }

    public init(
        game: ClientGameView,
        selfPlayer: PublicPlayerView?,
        activeBuildMode: HoveredBuildMode?,
        blockedPlacement: BlockedPlacementEvent? = nil,
        cameraPreset: BoardCameraPreset,
        lightingTheme: LightingTheme,
        numberDisplayMode: NumberDisplayMode,
        muted: Bool,
        zenMode: Bool,
        locale: LocaleId,
        activeSheet: ActiveHudSheet?,
        roomCode: String? = nil,
        inviteUrl: String? = nil,
        lanInviteUrls: [String] = [],
        onSetBuildMode: @escaping (HoveredBuildMode?) -> Void,
        onAction: @escaping (ClientAction) -> Void,
        onChangeCamera: @escaping (BoardCameraPreset) -> Void,
        onToggleNumberDisplayMode: @escaping () -> Void,
        onToggleTheme: @escaping () -> Void,
        onToggleMute: @escaping () -> Void,
        onToggleZen: @escaping () -> Void,
        onToggleSheet: @escaping (ActiveHudSheet) -> Void,
        onChangeLocale: @escaping (LocaleId) -> Void,
        onLeaveGame: @escaping () -> Void
    ) {
        self.game = game
        self.selfPlayer = selfPlayer
        self.activeBuildMode = activeBuildMode
        self.blockedPlacement = blockedPlacement
        self.cameraPreset = cameraPreset
        self.lightingTheme = lightingTheme
        self.numberDisplayMode = numberDisplayMode
        self.muted = muted
        self.zenMode = zenMode
        self.locale = locale
        self.activeSheet = activeSheet
        self.roomCode = roomCode
        self.inviteUrl = inviteUrl
        self.lanInviteUrls = lanInviteUrls
        self.onSetBuildMode = onSetBuildMode
        self.onAction = onAction
        self.onChangeCamera = onChangeCamera
        self.onToggleNumberDisplayMode = onToggleNumberDisplayMode
        self.onToggleTheme = onToggleTheme
        self.onToggleMute = onToggleMute
        self.onToggleZen = onToggleZen
        self.onToggleSheet = onToggleSheet
        self.onChangeLocale = onChangeLocale
        self.onLeaveGame = onLeaveGame
    }

    private var palette: VellumPalette { lightingTheme.vellumPalette }
    private var t: TranslationBundle { Localization.bundle(for: locale) }

    public var body: some View {
        ZStack {
            if zenMode {
                // Minimal Zen Restore Orb in Top-Right
                VStack {
                    HStack {
                        Spacer()
                        Button(action: onToggleZen) {
                            Image(systemName: "eye")
                                .font(.system(size: 14, weight: .semibold))
                        }
                        .buttonStyle(VellumCircleButtonStyle(palette: palette, isActive: true))
                        .help("\(t.hud.zenShowHud) (H)")
                    }
                    .padding(.top, 36)
                    .padding(.trailing, 16)
                    Spacer()
                }
            } else {
                // Full Plate 2 Spatial HUD
                ZStack {
                    // Top Bar (Turn Whisper + Blocked Placement + 5 Utility Orbs)
                    VStack(spacing: 6) {
                        topBarRow
                        if let blocked = blockedPlacement {
                            blockedWhisperPill(blocked)
                                .transition(.opacity.combined(with: .move(edge: .top)))
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.top, 34)
                    .padding(.horizontal, 16)

                    // Left Edge: Frosted-Vellum House VP Pill Stack
                    HStack(alignment: .top) {
                        leftHouseVpStack
                            .padding(.top, 82)
                            .padding(.leading, 16)
                        Spacer(minLength: 0)
                    }

                    // Bottom 3-Zone Spatial HUD (HIDDEN during Setup & Finished!)
                    if game.phase == .playing {
                        VStack {
                            Spacer(minLength: 0)
                            bottomThreeZoneHud
                                .padding(.horizontal, 16)
                                .padding(.bottom, 10)
                        }
                    }
                }
            }
        }
        .onChange(of: game.lastDiceRoll?.seq) { _ in
            withAnimation(.spring(response: 0.44, dampingFraction: 0.52)) {
                diceSpinAngle += 360
            }
        }
        .onChange(of: selfPlayer?.hand) { newHand in
            updateResourceDeltas(newHand)
        }
        .onChange(of: game.turnNumber) { _ in
            openBottomPopover = nil
        }
    }

    // MARK: - Top Bar (Turn Whisper Capsule + 5 Circular Frosted-Vellum Orbs)

    private var topBarRow: some View {
        let promptInfo = Localization.formatTurnPrompt(
            game: game,
            locale: locale,
            hoveredBuildMode: activeBuildMode
        )
        let actingId = (game.subPhase == .specialBuild ? game.specialBuildPlayerId : nil) ?? game.activePlayerId
        let actingPlayer = game.players.first(where: { $0.id == actingId }) ?? game.players.first
        let phaseLabel: String = {
            if game.phase == .setupRound1 || game.phase == .setupRound2 || game.phase == .finished {
                return t.hud.phaseLabels[game.phase] ?? ""
            }
            return t.hud.subPhaseLabels[game.subPhase] ?? ""
        }()
        let cleanPrompt: String = {
            let raw = promptInfo.prompt
            if !phaseLabel.isEmpty && raw.hasPrefix(phaseLabel) {
                let stripped = raw.dropFirst(phaseLabel.count)
                return String(stripped.drop(while: { " :：—–-".contains($0) }))
            }
            return raw
        }()

        return HStack(alignment: .center, spacing: 12) {
            // Left Traffic-Light Clear Spacer
            Spacer(minLength: 88)

            // Center Slim Turn Whisper Capsule (Zero Truncation!)
            HStack(spacing: 7) {
                if let actor = actingPlayer {
                    HouseCrestView(house: actor.house, style: .shield, size: 22)
                    Text(t.house(actor.house).shortName.uppercased())
                        .font(WCFonts.serif(11.5, weight: .bold))
                        .foregroundStyle(palette.text)
                }

                if !phaseLabel.isEmpty {
                    Text("·")
                        .foregroundStyle(palette.textTertiary)
                    Text(phaseLabel)
                        .font(WCFonts.sans(11.5, weight: .semibold))
                        .foregroundStyle(palette.goldBright)
                }

                Text("—")
                    .foregroundStyle(palette.textTertiary)

                Text(cleanPrompt)
                    .font(WCFonts.sans(11.5, weight: .medium))
                    .foregroundStyle(palette.textSecondary)
                    .lineLimit(1)
            }
            .padding(.leading, 8)
            .padding(.trailing, 15)
            .frame(height: 36)
            .frame(maxWidth: 740)
            .vellumGlass(palette, cornerRadius: 18, goldHalo: promptInfo.isSelfActing)

            Spacer(minLength: 16)

            // Top-Right 5 Serene Circular Utility Buttons
            HStack(spacing: 8) {
                // 1. Rim Plaques / Pure Diorama Toggle (N)
                Button {
                    openTopMenu = nil
                    onToggleNumberDisplayMode()
                } label: {
                    Image(systemName: numberDisplayMode == .pure ? "hexagon" : "hexagon.fill")
                        .font(.system(size: 14, weight: .semibold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, isActive: numberDisplayMode == .pure))
                .help(t.expansion.numberDisplayToggleTooltip)

                // 2. Camera Presets Popover
                Button {
                    withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                        openTopMenu = (openTopMenu == .camera) ? nil : .camera
                    }
                } label: {
                    Image(systemName: "camera")
                        .font(.system(size: 14, weight: .semibold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, isActive: openTopMenu == .camera))
                .overlay(alignment: .topTrailing) {
                    if openTopMenu == .camera {
                        cameraPopover
                            .offset(y: 44)
                            .transition(.opacity.combined(with: .scale(scale: 0.96, anchor: .topTrailing)))
                    }
                }

                // 3. Chronicle / Ravens Log
                Button {
                    openTopMenu = nil
                    onToggleSheet(.chronicle)
                } label: {
                    Image(systemName: "scroll")
                        .font(.system(size: 14, weight: .semibold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, isActive: activeSheet == .chronicle))
                .help(t.hud.chronicleBtn)

                // 4. Rules Almanac
                Button {
                    openTopMenu = nil
                    onToggleSheet(.almanac)
                } label: {
                    Image(systemName: "book")
                        .font(.system(size: 14, weight: .semibold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, isActive: activeSheet == .almanac))
                .help(t.hud.almanacBtn)

                // 5. macOS Control Center Popover
                Button {
                    withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                        openTopMenu = (openTopMenu == .controlCenter) ? nil : .controlCenter
                    }
                } label: {
                    Image(systemName: "slider.horizontal.3")
                        .font(.system(size: 14, weight: .semibold))
                }
                .buttonStyle(VellumCircleButtonStyle(palette: palette, isActive: openTopMenu == .controlCenter))
                .overlay(alignment: .topTrailing) {
                    if openTopMenu == .controlCenter {
                        controlCenterPopover
                            .offset(y: 44)
                            .transition(.opacity.combined(with: .scale(scale: 0.96, anchor: .topTrailing)))
                    }
                }
            }
        }
    }

    private func blockedWhisperPill(_ blocked: BlockedPlacementEvent) -> some View {
        HStack(spacing: 7) {
            Image(systemName: "exclamationmark.circle.fill")
                .font(.system(size: 12.5))
                .foregroundStyle(Color(hex: 0xFDA4AF))
            Text(t.blockedPlacementMessage(blocked.reason))
                .font(WCFonts.sans(11.5, weight: .semibold))
                .foregroundStyle(Color(hex: 0xFFF1F2))
                .lineLimit(1)
        }
        .padding(.horizontal, 14)
        .frame(height: 30)
        .background {
            Capsule()
                .fill(
                    LinearGradient(
                        colors: [Color(hex: 0x881337, alpha: 0.84), Color(hex: 0x4C0C22, alpha: 0.82)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .overlay {
                    Capsule().strokeBorder(Color(hex: 0xFDA4AF, alpha: 0.55), lineWidth: 0.9)
                }
        }
        .shadow(color: Color(hex: 0x4C0C22, alpha: 0.35), radius: 10, x: 0, y: 4)
    }

    // MARK: - Camera & Control Center Popovers

    private var cameraPopover: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(t.hud.cameras[cameraPreset]?.label ?? "Camera")
                .font(WCFonts.sans(10.5, weight: .bold))
                .foregroundStyle(palette.textSecondary)

            ForEach([BoardCameraPreset.diorama, .tactical, .cinematic, .inspect], id: \.self) { preset in
                let active = preset == cameraPreset
                Button {
                    onChangeCamera(preset)
                    openTopMenu = nil
                } label: {
                    HStack {
                        Text(t.hud.cameras[preset]?.label ?? preset.rawValue)
                            .font(WCFonts.sans(12, weight: active ? .bold : .medium))
                        Spacer()
                        if active {
                            Image(systemName: "checkmark")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundStyle(palette.gold)
                        }
                    }
                    .foregroundStyle(active ? palette.goldBright : palette.text)
                    .padding(.horizontal, 10)
                    .frame(height: 30)
                    .background(active ? palette.goldMuted : palette.surface, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                }
                .buttonStyle(.plain)
            }

            Divider().overlay(palette.borderSubtle)

            Button {
                openTopMenu = nil
                onToggleSheet(.inspector)
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "safari")
                    Text(t.hud.inspectorBtn)
                        .font(WCFonts.sans(12, weight: .semibold))
                    Spacer()
                }
                .foregroundStyle(palette.text)
                .padding(.horizontal, 10)
                .frame(height: 30)
                .background(palette.surface, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
            }
            .buttonStyle(.plain)
        }
        .padding(12)
        .frame(width: 210)
        .vellumGlass(palette, cornerRadius: 18, isDrawer: true)
    }

    private var controlCenterPopover: some View {
        VStack(alignment: .leading, spacing: 11) {
            // 5-Language Bar
            HStack(spacing: 4) {
                ForEach(LocaleId.allCases) { code in
                    let active = code == locale
                    Button {
                        onChangeLocale(code)
                    } label: {
                        Text(Localization.meta(for: code).shortLabel)
                            .font(WCFonts.sans(10.5, weight: active ? .bold : .medium))
                            .foregroundStyle(active ? palette.goldBright : palette.textSecondary)
                            .frame(maxWidth: .infinity)
                            .frame(height: 26)
                            .background(active ? palette.cardIvory : palette.surface, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }
            }

            // 3 Quick System Tiles (Day/Night, Sound, Zen)
            HStack(spacing: 6) {
                ccTile(
                    icon: lightingTheme == .citadelDay ? "sun.max.fill" : "moon.stars.fill",
                    label: t.hud.themes[lightingTheme]?.shortLabel ?? "Theme",
                    active: true,
                    action: onToggleTheme
                )
                ccTile(
                    icon: muted ? "speaker.slash.fill" : "speaker.wave.2.fill",
                    label: muted ? "Muted" : "SFX",
                    active: !muted,
                    action: onToggleMute
                )
                ccTile(
                    icon: "eye.slash",
                    label: t.hud.zenHideHud,
                    active: false
                ) {
                    openTopMenu = nil
                    onToggleZen()
                }
            }

            Divider().overlay(palette.borderSubtle)

            // Kingdom Bank Supply + Remaining Dev Deck
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(t.hud.bankLabel)
                        .font(WCFonts.sans(10.5, weight: .semibold))
                        .foregroundStyle(palette.textSecondary)
                    Spacer()
                    Text(Localization.interpolate(t.hud.devDeckRemaining, params: ["count": "\(game.devDeckCount)"]))
                        .font(WCFonts.monoDigits(10.5, weight: .semibold))
                        .foregroundStyle(palette.gold)
                }
                HStack(spacing: 5) {
                    ForEach(ResourceType.allCases) { r in
                        VStack(spacing: 3) {
                            ResourceGlyphView(resource: r, size: 18)
                            Text("\(game.bank[r])")
                                .font(WCFonts.monoDigits(11, weight: .bold))
                                .foregroundStyle(palette.text)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 5)
                        .background(palette.surface, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                    }
                }
            }

            // Room Code / LAN Copy
            if let code = roomCode, !code.isEmpty {
                Divider().overlay(palette.borderSubtle)
                HStack {
                    Text(Localization.interpolate(t.hud.roomBadge, params: ["code": code]))
                        .font(WCFonts.monoDigits(11.5, weight: .bold))
                        .foregroundStyle(palette.goldBright)
                    Spacer()
                    if let url = inviteUrl ?? lanInviteUrls.first {
                        Button(copiedLink ? t.common.copied : t.common.copy) {
                            NSPasteboard.general.clearContents()
                            NSPasteboard.general.setString(url, forType: .string)
                            copiedLink = true
                        }
                        .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: copiedLink, height: 24, cornerRadius: 7))
                    }
                }
            }

            Divider().overlay(palette.borderSubtle)

            Button {
                openTopMenu = nil
                onLeaveGame()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "rectangle.portrait.and.arrow.right")
                    Text(t.hud.leaveGameBtn)
                        .font(WCFonts.sans(12, weight: .semibold))
                }
                .foregroundStyle(palette.danger)
                .frame(maxWidth: .infinity)
                .frame(height: 32)
                .background(palette.dangerBg, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
            .buttonStyle(.plain)
        }
        .padding(13)
        .frame(width: 266)
        .vellumGlass(palette, cornerRadius: 20, isDrawer: true)
    }

    private func ccTile(icon: String, label: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon)
                    .font(.system(size: 13.5, weight: .semibold))
                Text(label)
                    .font(WCFonts.sans(10, weight: .semibold))
                    .lineLimit(1)
            }
            .foregroundStyle(active ? palette.text : palette.textSecondary)
            .frame(maxWidth: .infinity)
            .frame(height: 46)
            .background(active ? palette.cardIvory : palette.surface, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 11, style: .continuous)
                    .strokeBorder(active ? palette.cardIvoryBorder : palette.borderSubtle, lineWidth: 0.65)
            }
        }
        .buttonStyle(.plain)
    }

    // MARK: - Left Edge: Frosted-Vellum House VP Stack (Plate 2)

    private var leftHouseVpStack: some View {
        let isDense = game.players.count >= 6
        let actingId = (game.subPhase == .specialBuild ? game.specialBuildPlayerId : nil) ?? game.activePlayerId

        return VStack(alignment: .leading, spacing: isDense ? 5 : 8) {
            ForEach(game.players) { player in
                let isActing = player.id == actingId && game.phase != .finished
                let isOpen = inspectedPlayerId == player.id
                let displayVP = player.isSelf ? (player.totalVP ?? player.publicVP) : player.publicVP

                HStack(alignment: .top, spacing: 10) {
                    Button {
                        withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                            inspectedPlayerId = isOpen ? nil : player.id
                        }
                    } label: {
                        HStack(spacing: isDense ? 6 : 7) {
                            HouseCrestView(house: player.house, style: .shield, size: isDense ? 20 : 24)

                            Text(t.house(player.house).name)
                                .font(WCFonts.sans(isDense ? 11.5 : 12.5, weight: .semibold))
                                .foregroundStyle(palette.text)
                                .lineLimit(1)

                            Text("·")
                                .foregroundStyle(palette.textTertiary)

                            Text("\(displayVP) \(t.common.vp)")
                                .font(WCFonts.monoDigits(isDense ? 11.5 : 12, weight: .bold))
                                .foregroundStyle(palette.goldBright)

                            if player.hasLongestRoad {
                                Image(systemName: "road.lanes")
                                    .font(.system(size: 10, weight: .bold))
                                    .foregroundStyle(palette.gold)
                            }
                            if player.hasLargestArmy {
                                Image(systemName: "shield.lefthalf.filled")
                                    .font(.system(size: 10, weight: .bold))
                                    .foregroundStyle(palette.gold)
                            }

                            Spacer(minLength: 4)

                            Image(systemName: "chevron.right")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(isActing ? palette.goldBright : palette.textTertiary)
                        }
                        .padding(.horizontal, isDense ? 8 : 10)
                        .frame(minWidth: isDense ? 182 : 204, maxWidth: 248)
                        .frame(height: isDense ? 33 : 40)
                        .vellumGlass(palette, cornerRadius: isDense ? 10 : 13, elevated: isActing || isOpen, goldHalo: isActing)
                    }
                    .buttonStyle(.plain)

                    if isOpen {
                        playerDetailPopover(player)
                            .transition(.opacity.combined(with: .move(edge: .leading)))
                    }
                }
            }
        }
    }

    private func playerDetailPopover(_ player: PublicPlayerView) -> some View {
        let houseInfo = t.house(player.house)
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                HouseCrestView(house: player.house, style: .shield, size: 28)
                VStack(alignment: .leading, spacing: 1) {
                    Text(Localization.localizePlayerName(player.name, house: player.house, locale: locale, isAi: player.isAi))
                        .font(WCFonts.sans(13, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text(houseInfo.seatAndHouse)
                        .font(WCFonts.sans(10.5))
                        .foregroundStyle(palette.textSecondary)
                }
                Spacer()
                Text("\(player.isSelf ? (player.totalVP ?? player.publicVP) : player.publicVP) VP")
                    .font(WCFonts.monoDigits(13, weight: .bold))
                    .foregroundStyle(palette.goldBright)
            }

            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) {
                statCell(label: t.playerPanel.resourcesLabel, value: "\(player.resourceCount)")
                statCell(label: t.playerPanel.devCardsLabel, value: "\(player.devCardCount)")
                statCell(label: t.playerPanel.knightsLabel, value: "\(player.playedKnights)")
                statCell(label: t.playerPanel.roadLengthLabel, value: "\(player.longestRoadLength)")
            }

            Text(Localization.interpolate(t.playerPanel.remainingSummary, params: [
                "settlements": "\(player.remainingPieces.settlements)",
                "cities": "\(player.remainingPieces.cities)",
                "roads": "\(player.remainingPieces.roads)",
            ]))
            .font(WCFonts.sans(10.5, weight: .medium))
            .foregroundStyle(palette.textSecondary)
        }
        .padding(12)
        .frame(width: 248)
        .vellumGlass(palette, cornerRadius: 16, isDrawer: true)
    }

    private func statCell(label: String, value: String) -> some View {
        HStack {
            Text(label)
                .font(WCFonts.sans(10.5))
                .foregroundStyle(palette.textSecondary)
                .lineLimit(1)
            Spacer()
            Text(value)
                .font(WCFonts.monoDigits(11.5, weight: .bold))
                .foregroundStyle(palette.text)
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .background(palette.surface, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }

    // MARK: - Bottom 3-Zone Spatial HUD (Plate 2)

    private var bottomThreeZoneHud: some View {
        HStack(alignment: .bottom, spacing: 12) {
            // ZONE 1: Bottom-Left Sculpted Ivory-Ceramic Dice Dish + Bronze Sum Coin
            diceDishZone
                .frame(maxWidth: .infinity, alignment: .leading)

            // ZONE 2: Bottom-Center 15 Non-Repeating Layered Watercolor Resource Card Stacks
            fannedResourceCardHand

            // ZONE 3: Bottom-Right Frosted-Vellum Action Capsule + Build Popover
            actionCapsuleZone
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
    }

    // MARK: - Zone 1: Ivory-Ceramic Dice Dish & Bronze Sum Medallion

    private var diceDishZone: some View {
        let die1 = game.lastDiceRoll?.die1 ?? 3
        let die2 = game.lastDiceRoll?.die2 ?? 4
        let total = game.lastDiceRoll?.total
        let canRoll = game.validMoves.canRollDice

        return HStack(alignment: .bottom, spacing: 8) {
            Button {
                if canRoll {
                    onAction(.rollDice)
                } else {
                    withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                        openBottomPopover = (openBottomPopover == .histogram) ? nil : .histogram
                    }
                }
            } label: {
                ZStack {
                    Circle()
                        .fill(
                            LinearGradient(
                                colors: [palette.dishOuterTop, palette.dishOuterBottom],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .overlay {
                            Circle().strokeBorder(canRoll ? palette.borderGold : palette.border, lineWidth: canRoll ? 1.8 : 1.0)
                        }
                        .shadow(color: canRoll ? palette.gold.opacity(0.45) : palette.shadowColor, radius: 12, x: 0, y: 6)

                    Circle()
                        .fill(
                            LinearGradient(
                                colors: [palette.dishWellTop, palette.dishWellBottom],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .padding(8)

                    HStack(spacing: 4) {
                        SculptedDieView(value: die1, palette: palette, size: 25)
                            .rotationEffect(.degrees(-10 + diceSpinAngle))
                        SculptedDieView(value: die2, palette: palette, size: 25)
                            .rotationEffect(.degrees(11 - diceSpinAngle))
                    }
                }
                .frame(width: 82, height: 82)
            }
            .buttonStyle(.plain)
            .overlay(alignment: .topLeading) {
                if openBottomPopover == .histogram {
                    rollHistogramPopover
                        .offset(y: -130)
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                }
            }

            if canRoll {
                Button {
                    onAction(.rollDice)
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "dice.fill")
                            .font(.system(size: 12))
                        Text(t.expansion.rollDiceShort)
                    }
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 34, cornerRadius: 17))
            } else if let total {
                let badgeBg: [Color] = {
                    if total == 7 { return [Color(hex: 0x3C8FB4), Color(hex: 0x1E5673)] }
                    if total == 6 || total == 8 { return [Color(hex: 0xBE4340), Color(hex: 0x7A1C1A)] }
                    return [palette.ctaTop, palette.ctaBottom]
                }()
                Button {
                    withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                        openBottomPopover = (openBottomPopover == .histogram) ? nil : .histogram
                    }
                } label: {
                    Text("\(total)")
                        .font(WCFonts.serif(16, weight: .bold))
                        .foregroundStyle(Color(hex: 0xFFFDF8))
                        .frame(width: 36, height: 36)
                        .background(
                            Circle().fill(LinearGradient(colors: badgeBg, startPoint: .topLeading, endPoint: .bottomTrailing))
                        )
                        .overlay {
                            Circle().strokeBorder(Color.white.opacity(0.45), lineWidth: 0.8)
                        }
                        .shadow(color: palette.shadowColor, radius: 6, x: 0, y: 3)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var rollHistogramPopover: some View {
        let counts: [Int: Int] = game.rollHistory.reduce(into: [:]) { acc, n in acc[n, default: 0] += 1 }
        let maxCount = max(1, counts.values.max() ?? 1)
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("\(t.actionDock.rollHistoryTitle) (\(game.rollHistory.count))")
                    .font(WCFonts.serif(11.5, weight: .bold))
                    .foregroundStyle(palette.text)
                Spacer()
                Button { openBottomPopover = nil } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(palette.textSecondary)
                }
                .buttonStyle(.plain)
            }
            HStack(alignment: .bottom, spacing: 5) {
                ForEach(2...12, id: \.self) { n in
                    let c = counts[n] ?? 0
                    let h: CGFloat = c == 0 ? 5 : CGFloat(c) / CGFloat(maxCount) * 38 + 6
                    VStack(spacing: 2) {
                        Text(c > 0 ? "\(c)" : "")
                            .font(WCFonts.monoDigits(8.5, weight: .semibold))
                            .foregroundStyle(palette.textSecondary)
                        RoundedRectangle(cornerRadius: 3)
                            .fill(n == 7 ? palette.ice : ((n == 6 || n == 8) ? palette.danger : palette.gold))
                            .opacity(c == 0 ? 0.22 : 0.9)
                            .frame(width: 12, height: h)
                        Text("\(n)")
                            .font(WCFonts.monoDigits(9.5, weight: .bold))
                            .foregroundStyle(palette.text)
                    }
                }
            }
        }
        .padding(12)
        .frame(width: 244)
        .vellumGlass(palette, cornerRadius: 18, isDrawer: true)
    }

    // MARK: - Zone 2: 15 Non-Repeating Layered Watercolor Resource Card Hand

    private var fannedResourceCardHand: some View {
        let hand = selfPlayer?.hand ?? .zero
        let order: [ResourceType] = [.lumber, .brick, .wool, .grain, .ore]
        let angles: [Double] = [-7.0, -3.4, 0.0, 3.4, 7.0]
        let lifts: [CGFloat] = [8, 2, 0, 2, 8]

        return HStack(alignment: .bottom, spacing: -6) {
            ForEach(Array(order.enumerated()), id: \.element) { idx, res in
                let count = hand[res]
                let isHovered = hoveredResource == res
                let variants = CardArtworkCatalog.resourceVariants[res] ?? []
                let layers = count <= 1 ? 1 : min(count, 3)

                ZStack {
                    // Layer 3 (Back-Left non-repeating regional painting when count >= 3)
                    if layers >= 3, variants.count >= 3 {
                        miniResourceCard(res: res, variant: variants[2])
                            .offset(
                                x: isHovered ? -28 : -6,
                                y: isHovered ? -6 : -3
                            )
                            .rotationEffect(.degrees(isHovered ? -13.5 : -5.8), anchor: .bottom)
                            .scaleEffect(isHovered ? 0.98 : 0.94)
                            .brightness(isHovered ? 0 : -0.06)
                    }

                    // Layer 2 (Back-Right non-repeating regional painting when count >= 2)
                    if layers >= 2, variants.count >= 2 {
                        miniResourceCard(res: res, variant: variants[1])
                            .offset(
                                x: isHovered ? (layers == 2 ? -24 : 28) : (layers == 2 ? -5 : 5),
                                y: isHovered ? -6 : -3
                            )
                            .rotationEffect(
                                .degrees(isHovered ? (layers == 2 ? -13.0 : 13.5) : (layers == 2 ? -5.2 : 5.2)),
                                anchor: .bottom
                            )
                            .scaleEffect(isHovered ? 0.98 : 0.96)
                            .brightness(isHovered ? 0 : -0.04)
                    }

                    // Front Primary Card (Variant #1 + Count Badge + Delta Pill)
                    if let front = variants.first {
                        miniResourceCard(res: res, variant: front)
                            .overlay(alignment: .topTrailing) {
                                Text("\(count)")
                                    .font(WCFonts.monoDigits(11, weight: .heavy))
                                    .foregroundStyle(count == 0 ? Color(hex: 0x7C6B56) : Color(hex: 0x2B2118))
                                    .frame(minWidth: 21, minHeight: 21)
                                    .padding(.horizontal, 4)
                                    .background(
                                        Capsule().fill(count == 0 ? Color(hex: 0xEBE4D6) : Color(hex: 0xFFFDF8))
                                    )
                                    .overlay {
                                        Capsule().strokeBorder(Color(hex: 0xA68654, alpha: 0.72), lineWidth: 1)
                                    }
                                    .shadow(color: Color.black.opacity(0.22), radius: 4, x: 0, y: 2)
                                    .offset(x: 6, y: -7)
                            }
                            .overlay(alignment: .top) {
                                if let diff = deltas[res], diff != 0 {
                                    Text(diff > 0 ? "+\(diff)" : "\(diff)")
                                        .font(WCFonts.monoDigits(11, weight: .bold))
                                        .foregroundStyle(Color(hex: 0xFFFDF8))
                                        .padding(.horizontal, 7)
                                        .padding(.vertical, 2)
                                        .background(
                                            Capsule().fill(diff > 0 ? Color(hex: 0x15803D) : Color(hex: 0x9E1B1B))
                                        )
                                        .offset(y: -26)
                                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                                }
                            }
                    }
                }
                .frame(width: 90, height: 126)
                .opacity(count == 0 ? (isHovered ? 0.88 : 0.58) : 1.0)
                .saturation(count == 0 ? 0.5 : 1.0)
                .rotationEffect(.degrees(isHovered ? 0 : angles[idx]), anchor: .bottom)
                .offset(y: isHovered ? -18 : (count == 0 ? lifts[idx] + 10 : lifts[idx]))
                .scaleEffect(isHovered ? 1.07 : 1.0)
                .zIndex(isHovered ? 40 : Double(idx + 1))
                .animation(.spring(response: 0.28, dampingFraction: 0.76), value: isHovered)
                .onHover { hovering in
                    hoveredResource = hovering ? res : (hoveredResource == res ? nil : hoveredResource)
                }
                .help("\(t.resource(res).name) (\(count)) — \(variants.prefix(layers).map { $0.localizedTitle(for: locale) }.joined(separator: " · "))")
            }
        }
    }

    private func miniResourceCard(res: ResourceType, variant: CardArtVariant) -> some View {
        VStack(spacing: 0) {
            Text(t.resource(res).shortName)
                .font(WCFonts.sans(9.5, weight: .bold))
                .foregroundStyle(palette.tarotInk)
                .lineLimit(1)
                .padding(.vertical, 2.5)
                .padding(.horizontal, 4)

            WatercolorCardImageView(stem: variant.filename)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .clipped()
                .overlay(alignment: .top) { Rectangle().fill(palette.tarotFiligree).frame(height: 0.5) }
                .overlay(alignment: .bottom) { Rectangle().fill(palette.tarotFiligree).frame(height: 0.5) }

            Text(variant.localizedShortTitle(for: locale))
                .font(WCFonts.sans(8.5, weight: .semibold))
                .foregroundStyle(palette.tarotSubInk)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .padding(.vertical, 2.5)
                .padding(.horizontal, 3)
        }
        .background(
            LinearGradient(
                colors: [palette.tarotPaperTop, palette.tarotPaperBottom],
                startPoint: .top,
                endPoint: .bottom
            )
        )
        .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 7, style: .continuous)
                .strokeBorder(palette.tarotFiligree, lineWidth: 0.75)
        }
        .padding(3.5)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(palette.tarotPaperTop)
                .overlay {
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(palette.tarotBorder, lineWidth: 1.0)
                }
                .shadow(color: Color(hex: 0x18222E, alpha: 0.26), radius: 9, x: 0, y: 5)
        )
    }

    // MARK: - Zone 3: Action Capsule + Plate 3 Frosted-Vellum Build Popover

    private var actionCapsuleZone: some View {
        let isMyMain = selfPlayer != nil && game.activePlayerId == selfPlayer?.id
        let isSpecialBuild = game.subPhase == .specialBuild && selfPlayer != nil && game.specialBuildPlayerId == selfPlayer?.id
        let unplayedDevs = (selfPlayer?.devCards ?? []).filter { $0.played != true }
        let canPlayPreRollKnight = game.subPhase == .preRoll && isMyMain && game.validMoves.playableDevCards.contains(.knight)

        return HStack(spacing: 6) {
            if game.validMoves.canRollDice {
                Button {
                    onAction(.rollDice)
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "dice.fill")
                        Text(t.actionDock.rollDiceBtn)
                    }
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 34, cornerRadius: 10))

                if canPlayPreRollKnight {
                    Button {
                        onAction(.playKnight(cardId: nil))
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "shield.fill")
                                .foregroundStyle(palette.gold)
                            Text(t.devCards.cards[.knight]?.catanName ?? "Knight")
                        }
                    }
                    .buttonStyle(VellumPillButtonStyle(palette: palette))
                }

                devCardPillButton(count: unplayedDevs.count)
            } else if isMyMain && game.subPhase == .mainActions {
                if let mode = activeBuildMode {
                    Button {
                        onSetBuildMode(nil)
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "xmark")
                            Text("\(buildableShortName(mode)) · \(t.actionDock.cancelBuildBtn)")
                        }
                    }
                    .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true))
                } else {
                    Button {
                        withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                            openBottomPopover = (openBottomPopover == .build) ? nil : .build
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "hammer")
                            Text(t.actionDock.buildTitle)
                        }
                    }
                    .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: openBottomPopover == .build))

                    if game.validMoves.canTrade {
                        Button {
                            openBottomPopover = nil
                            onToggleSheet(.trade)
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: "arrow.left.arrow.right")
                                Text(t.actionDock.tradeBtn)
                            }
                        }
                        .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: activeSheet == .trade))
                    }

                    devCardPillButton(count: unplayedDevs.count)
                }

                Button {
                    onSetBuildMode(nil)
                    openBottomPopover = nil
                    onAction(.endTurn)
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "checkmark.circle")
                        Text(t.actionDock.endTurnBtn)
                    }
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 34, cornerRadius: 10))
                .disabled(!game.validMoves.canEndTurn)
            } else if isSpecialBuild || game.validMoves.canEndSpecialBuild {
                if activeBuildMode != nil {
                    Button(t.actionDock.cancelBuildBtn) { onSetBuildMode(nil) }
                        .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true))
                } else {
                    Button {
                        withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
                            openBottomPopover = (openBottomPopover == .build) ? nil : .build
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "hammer")
                            Text(t.actionDock.buildTitle)
                        }
                    }
                    .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: openBottomPopover == .build))
                }

                Button {
                    onSetBuildMode(nil)
                    openBottomPopover = nil
                    onAction(.endSpecialBuild)
                } label: {
                    Text(t.actionDock.endSpecialBuildBtn)
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 34, cornerRadius: 10))
            } else {
                devCardPillButton(count: unplayedDevs.count)
            }
        }
        .padding(6)
        .vellumGlass(palette, cornerRadius: 16)
        .overlay(alignment: .bottomTrailing) {
            if openBottomPopover == .build {
                buildPopover
                    .offset(y: -56)
                    .transition(.opacity.combined(with: .move(edge: .bottom)))
            }
        }
    }

    private func devCardPillButton(count: Int) -> some View {
        Button {
            openBottomPopover = nil
            onToggleSheet(.devCards)
        } label: {
            HStack(spacing: 5) {
                Image(systemName: "scroll")
                Text(t.buildables[.devCard]?.shortName ?? "Dev Card")
                Text("\(count)")
                    .font(WCFonts.monoDigits(10, weight: .bold))
                    .foregroundStyle(palette.goldBright)
                    .padding(.horizontal, 5)
                    .padding(.vertical, 1)
                    .background(palette.goldMuted, in: Capsule())
            }
        }
        .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: activeSheet == .devCards))
    }

    // MARK: - Plate 3 Frosted-Vellum Build Popover

    private var buildPopover: some View {
        let hand = selfPlayer?.hand ?? .zero
        let items: [(type: BuildableType, icon: String, enabled: Bool, onPick: () -> Void)] = [
            (.road, "road.lanes", canBuild(.road, hand: hand), {
                onSetBuildMode(.road); openBottomPopover = nil
            }),
            (.settlement, "house.fill", canBuild(.settlement, hand: hand), {
                onSetBuildMode(.settlement); openBottomPopover = nil
            }),
            (.city, "building.columns.fill", canBuild(.city, hand: hand), {
                onSetBuildMode(.city); openBottomPopover = nil
            }),
            (.devCard, "scroll.fill", canBuild(.devCard, hand: hand), {
                onSetBuildMode(nil); openBottomPopover = nil; onAction(.buyDevCard)
            }),
        ]

        return VStack(alignment: .leading, spacing: 8) {
            Text(t.actionDock.buildTitle.uppercased())
                .font(WCFonts.serif(11.5, weight: .bold))
                .tracking(0.8)
                .foregroundStyle(palette.text)

            Divider().overlay(palette.borderSubtle)

            ForEach(items, id: \.type) { item in
                let cost = CatanRules.buildingCosts[item.type] ?? .zero
                let info = t.buildables[item.type]
                let isSelected = (item.type == .road && activeBuildMode == .road)
                    || (item.type == .settlement && activeBuildMode == .settlement)
                    || (item.type == .city && activeBuildMode == .city)

                Button(action: item.onPick) {
                    HStack(spacing: 10) {
                        Image(systemName: item.icon)
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(palette.goldBright)
                            .frame(width: 24)

                        VStack(alignment: .leading, spacing: 3) {
                            Text(info?.shortName ?? item.type.rawValue)
                                .font(WCFonts.sans(12.5, weight: .semibold))
                                .foregroundStyle(palette.text)

                            HStack(spacing: 6) {
                                ForEach(ResourceType.allCases.filter { cost[$0] > 0 }) { r in
                                    HStack(spacing: 2) {
                                        ResourceGlyphView(resource: r, size: 15)
                                        Text("\(cost[r])")
                                            .font(WCFonts.monoDigits(10, weight: .bold))
                                            .foregroundStyle(palette.textSecondary)
                                    }
                                }
                            }
                        }

                        Spacer()

                        Circle()
                            .strokeBorder(isSelected ? palette.gold : palette.border, lineWidth: 1.4)
                            .background {
                                if isSelected {
                                    Circle().fill(palette.gold).padding(3.5)
                                }
                            }
                            .frame(width: 14, height: 14)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 8)
                    .background(isSelected ? palette.cardIvory : palette.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(isSelected ? palette.borderGold : .clear, lineWidth: 0.9)
                    }
                }
                .buttonStyle(.plain)
                .disabled(!item.enabled)
                .opacity(item.enabled ? 1.0 : 0.42)
            }
        }
        .padding(13)
        .frame(width: 280)
        .vellumGlass(palette, cornerRadius: 20, isDrawer: true)
    }

    // MARK: - Helpers

    private func canBuild(_ type: BuildableType, hand: ResourceCountMap) -> Bool {
        guard let me = selfPlayer else { return false }
        let isSpecial = game.subPhase == .specialBuild && game.specialBuildPlayerId == me.id
        let isMain = game.subPhase == .mainActions && game.activePlayerId == me.id
        guard isSpecial || isMain else { return false }
        guard let cost = CatanRules.buildingCosts[type], hand.canAfford(cost) else { return false }
        switch type {
        case .road: return me.remainingPieces.roads > 0 && !game.validMoves.roadEdgeIds.isEmpty
        case .settlement: return me.remainingPieces.settlements > 0 && !game.validMoves.settlementVertexIds.isEmpty
        case .city: return me.remainingPieces.cities > 0 && !game.validMoves.cityVertexIds.isEmpty
        case .devCard: return game.devDeckCount > 0 && game.validMoves.canBuyDevCard
        }
    }

    private func buildableShortName(_ mode: HoveredBuildMode) -> String {
        switch mode {
        case .road: return t.buildables[.road]?.shortName ?? "Road"
        case .settlement: return t.buildables[.settlement]?.shortName ?? "Settlement"
        case .city: return t.buildables[.city]?.shortName ?? "City"
        }
    }

    private func updateResourceDeltas(_ newHand: ResourceCountMap?) {
        guard let cur = newHand, game.phase == .playing else {
            prevHand = newHand
            return
        }
        if let prev = prevHand {
            var next: [ResourceType: Int] = [:]
            for r in ResourceType.allCases {
                let d = cur[r] - prev[r]
                if d != 0 { next[r] = d }
            }
            if !next.isEmpty {
                withAnimation(.spring(response: 0.25, dampingFraction: 0.72)) {
                    deltas = next
                }
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 1_250_000_000)
                    withAnimation(.easeOut(duration: 0.25)) {
                        deltas = [:]
                    }
                }
            }
        }
        prevHand = cur
    }
}
