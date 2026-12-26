import AppKit
import SwiftUI

/// Discovered local Bonjour LAN room summary for 1-click joining
public struct DiscoveredLanRoom: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let host: String
    public let port: Int
    public let roomCode: String?

    public init(id: String, name: String, host: String, port: Int, roomCode: String? = nil) {
        self.id = id
        self.name = name
        self.host = host
        self.port = port
        self.roomCode = roomCode
    }
}

/// Plate 1 — Sunlit Frosted Alabaster-Vellum Floating Left Lobby Panel
/// Floats gracefully on the left (~382pt) while the live 120Hz Metal 3D Westeros island shines open on the right!
public struct LobbyView: View {
    public let locale: LocaleId
    public let lightingTheme: LightingTheme
    public let muted: Bool
    public let connectionStatus: ConnectionStatus
    public let roomLobby: RoomLobbyState?
    public let selfPlayerId: String?
    public let inviteUrl: String?
    public let lanInviteUrls: [String]
    public let publicRooms: [PublicRoomSummary]
    public let discoveredLanRooms: [DiscoveredLanRoom]
    public let errorMessage: String?

    public let onChangeLocale: (LocaleId) -> Void
    public let onToggleTheme: () -> Void
    public let onToggleMute: () -> Void
    public let onOpenAlmanac: () -> Void
    public let onStartSolo: (_ playerName: String, _ house: HouseId, _ playerCount: Int, _ mapPreset: MapPresetId, _ setupMode: BoardSetupMode) -> Void
    public let onStartHotseat: (_ seats: [HotseatPlayerSeatConfig], _ mapPreset: MapPresetId, _ setupMode: BoardSetupMode) -> Void
    public let onCreateOnlineRoom: (_ playerName: String, _ house: HouseId, _ maxPlayers: Int, _ mapPreset: MapPresetId, _ setupMode: BoardSetupMode) -> Void
    public let onJoinOnlineRoom: (_ hostAddress: String?, _ roomCode: String, _ playerName: String, _ house: HouseId) -> Void
    public let onSelectRoomHouse: (HouseId) -> Void
    public let onAddRoomAi: () -> Void
    public let onRemoveRoomAi: (Int) -> Void
    public let onStartRoomGame: () -> Void
    public let onLeaveRoom: () -> Void
    public let onRefreshRooms: () -> Void

    @State private var playMode: PlayMode = .solo
    @State private var playerCount: Int = 4
    @State private var mapPreset: MapPresetId = .standard19
    @State private var setupMode: BoardSetupMode = .balanced
    @State private var selectedHouse: HouseId = .stark
    @State private var playerName: String = ""
    @State private var showAdvanced: Bool = false

    // Online Join Sub-State
    @State private var onlineTab: OnlineSubTab = .create
    @State private var joinCode: String = ""
    @State private var joinHostAddress: String = ""
    @State private var copiedUrl: String? = nil

    // Hotseat Seats State
    @State private var hotseatSeats: [HotseatPlayerSeatConfig] = [
        HotseatPlayerSeatConfig(name: "Lord 1", house: .stark, isAi: false),
        HotseatPlayerSeatConfig(name: "Lord 2", house: .lannister, isAi: false),
        HotseatPlayerSeatConfig(name: "Lord 3", house: .targaryen, isAi: false),
        HotseatPlayerSeatConfig(name: "Lord 4", house: .baratheon, isAi: false),
    ]

    private enum OnlineSubTab: Hashable {
        case create
        case join
    }

    public init(
        locale: LocaleId,
        lightingTheme: LightingTheme,
        muted: Bool,
        connectionStatus: ConnectionStatus = .disconnected,
        roomLobby: RoomLobbyState? = nil,
        selfPlayerId: String? = nil,
        inviteUrl: String? = nil,
        lanInviteUrls: [String] = [],
        publicRooms: [PublicRoomSummary] = [],
        discoveredLanRooms: [DiscoveredLanRoom] = [],
        errorMessage: String? = nil,
        onChangeLocale: @escaping (LocaleId) -> Void,
        onToggleTheme: @escaping () -> Void,
        onToggleMute: @escaping () -> Void,
        onOpenAlmanac: @escaping () -> Void,
        onStartSolo: @escaping (String, HouseId, Int, MapPresetId, BoardSetupMode) -> Void,
        onStartHotseat: @escaping ([HotseatPlayerSeatConfig], MapPresetId, BoardSetupMode) -> Void,
        onCreateOnlineRoom: @escaping (String, HouseId, Int, MapPresetId, BoardSetupMode) -> Void,
        onJoinOnlineRoom: @escaping (String?, String, String, HouseId) -> Void,
        onSelectRoomHouse: @escaping (HouseId) -> Void,
        onAddRoomAi: @escaping () -> Void,
        onRemoveRoomAi: @escaping (Int) -> Void,
        onStartRoomGame: @escaping () -> Void,
        onLeaveRoom: @escaping () -> Void,
        onRefreshRooms: @escaping () -> Void = {}
    ) {
        self.locale = locale
        self.lightingTheme = lightingTheme
        self.muted = muted
        self.connectionStatus = connectionStatus
        self.roomLobby = roomLobby
        self.selfPlayerId = selfPlayerId
        self.inviteUrl = inviteUrl
        self.lanInviteUrls = lanInviteUrls
        self.publicRooms = publicRooms
        self.discoveredLanRooms = discoveredLanRooms
        self.errorMessage = errorMessage
        self.onChangeLocale = onChangeLocale
        self.onToggleTheme = onToggleTheme
        self.onToggleMute = onToggleMute
        self.onOpenAlmanac = onOpenAlmanac
        self.onStartSolo = onStartSolo
        self.onStartHotseat = onStartHotseat
        self.onCreateOnlineRoom = onCreateOnlineRoom
        self.onJoinOnlineRoom = onJoinOnlineRoom
        self.onSelectRoomHouse = onSelectRoomHouse
        self.onAddRoomAi = onAddRoomAi
        self.onRemoveRoomAi = onRemoveRoomAi
        self.onStartRoomGame = onStartRoomGame
        self.onLeaveRoom = onLeaveRoom
        self.onRefreshRooms = onRefreshRooms
    }

    private var palette: VellumPalette { lightingTheme.vellumPalette }
    private var t: TranslationBundle { Localization.bundle(for: locale) }

    private var effectivePlayerName: String {
        let trimmed = playerName.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? t.lobby.defaultPlayerName : trimmed
    }

    public var body: some View {
        ZStack(alignment: .topLeading) {
            // Subtle edge framing vignette leaving the 3D Metal island completely crisp
            LinearGradient(
                colors: [
                    palette.isDark ? Color(hex: 0x050912, alpha: 0.42) : Color(hex: 0xF7F1E4, alpha: 0.16),
                    Color.clear,
                    Color.clear,
                ],
                startPoint: .leading,
                endPoint: .trailing
            )
            .ignoresSafeArea()
            .allowsHitTesting(false)

            VStack(spacing: 0) {
                // Top Bar with 30pt borderless window drag safe zone + Right Utility Capsule
                topUtilityBar
                    .padding(.top, 34)
                    .padding(.horizontal, 18)

                // Floating Left Frosted Alabaster-Vellum Panel beside Open Live 3D Board
                HStack(alignment: .center, spacing: 0) {
                    ScrollView(.vertical, showsIndicators: false) {
                        if let lobby = roomLobby {
                            onlineCouncilRoomPanel(lobby)
                        } else {
                            mainSetupPanel
                        }
                    }
                    .frame(width: 382)
                    .frame(maxHeight: 740)
                    .fixedSize(horizontal: false, vertical: true)
                    .vellumGlass(palette, cornerRadius: 22, elevated: true)
                    .padding(.leading, 24)
                    .padding(.vertical, 16)

                    Spacer(minLength: 0)
                }
                .frame(maxHeight: .infinity)
            }
        }
        .onChange(of: playerCount) { newCount in
            mapPreset = MapPresetId.defaultPreset(forPlayerCount: newCount)
            syncHotseatSeatCount(to: newCount)
        }
    }

    // MARK: - Top Right Utility Capsule (Almanac + 5 Languages + Theme + Mute)

    private var topUtilityBar: some View {
        HStack(spacing: 10) {
            Spacer(minLength: 0)

            // 1-Click Rules Almanac Pill
            Button(action: onOpenAlmanac) {
                HStack(spacing: 6) {
                    Image(systemName: "book.closed")
                        .font(.system(size: 12.5, weight: .semibold))
                    Text(t.hud.almanacBtn)
                        .font(WCFonts.sans(12, weight: .semibold))
                }
                .foregroundStyle(palette.text)
                .frame(height: 34)
                .padding(.horizontal, 13)
                .vellumGlass(palette, cornerRadius: 17)
            }
            .buttonStyle(.plain)

            // 5-Language + Theme + Mute Floating Utility Capsule
            HStack(spacing: 4) {
                ForEach(LocaleId.allCases) { code in
                    let active = code == locale
                    Button {
                        onChangeLocale(code)
                    } label: {
                        Text(compactLocaleSymbol(code))
                            .font(WCFonts.sans(11.5, weight: active ? .bold : .medium))
                            .foregroundStyle(active ? palette.goldBright : palette.textSecondary)
                            .frame(minWidth: 26, minHeight: 26)
                            .padding(.horizontal, 4)
                            .background {
                                if active {
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .fill(palette.cardIvory)
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                                .strokeBorder(palette.borderGold, lineWidth: 0.7)
                                        }
                                }
                            }
                    }
                    .buttonStyle(.plain)
                }

                Divider()
                    .frame(height: 16)
                    .overlay(palette.borderSubtle)
                    .padding(.horizontal, 3)

                Button(action: onToggleTheme) {
                    Image(systemName: lightingTheme == .citadelDay ? "moon.stars" : "sun.max")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(palette.text)
                        .frame(width: 28, height: 28)
                }
                .buttonStyle(.plain)
                .help(t.hud.themes[lightingTheme]?.tooltip ?? "")

                Button(action: onToggleMute) {
                    Image(systemName: muted ? "speaker.slash" : "speaker.wave.2")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(muted ? palette.textTertiary : palette.text)
                        .frame(width: 28, height: 28)
                }
                .buttonStyle(.plain)
                .help(muted ? t.hud.soundOffTooltip : t.hud.soundOnTooltip)
            }
            .padding(.horizontal, 8)
            .frame(height: 34)
            .vellumGlass(palette, cornerRadius: 17)
        }
    }

    // MARK: - Main Floating Left Setup Panel (Plate 1)

    private var mainSetupPanel: some View {
        VStack(alignment: .leading, spacing: 14) {
            // Engraved Serif Header + Selected Great House Crest Hairline Divider
            VStack(spacing: 4) {
                Text(locale == .en ? "Realm of Westeros" : t.app.title)
                    .font(WCFonts.serif(22, weight: .bold))
                    .foregroundStyle(palette.goldBright)
                    .tracking(1.1)
                    .multilineTextAlignment(.center)

                Text(locale == .en ? "CATAN" : t.app.subtitle)
                    .font(WCFonts.sans(11.5, weight: .semibold))
                    .foregroundStyle(palette.gold)
                    .tracking(locale == .en ? 3.2 : 1.0)

                HStack(spacing: 10) {
                    Rectangle()
                        .fill(
                            LinearGradient(
                                colors: [.clear, palette.border, .clear],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .frame(height: 1)

                    HouseCrestView(house: selectedHouse, style: .watercolor, size: 22)

                    Rectangle()
                        .fill(
                            LinearGradient(
                                colors: [.clear, palette.border, .clear],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .frame(height: 1)
                }
                .padding(.horizontal, 24)
                .padding(.top, 4)
            }
            .frame(maxWidth: .infinity)

            if let err = errorMessage, !err.isEmpty {
                HStack(spacing: 8) {
                    Image(systemName: "exclamationmark.triangle.fill")
                        .foregroundStyle(palette.danger)
                    Text(Localization.formatErrorMessage(err, locale: locale))
                        .font(WCFonts.sans(11.5, weight: .medium))
                        .foregroundStyle(palette.danger)
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(palette.dangerBg, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }

            // PLAY MODE Segmented Pill
            VStack(alignment: .leading, spacing: 6) {
                Text(t.expansion.playModeEyebrow.uppercased())
                    .font(WCFonts.sans(10, weight: .bold))
                    .tracking(0.9)
                    .foregroundStyle(palette.textSecondary)

                VellumSegmentedPicker(
                    options: [PlayMode.solo, .hotseat, .online],
                    selection: $playMode,
                    palette: palette
                ) { mode in
                    t.lobby.modes[mode]?.shortLabel ?? mode.rawValue
                }
            }

            // PLAYER COUNT (4–8 Houses) Segmented Pill
            if playMode != .online || onlineTab == .create {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(t.lobby.playerCountLabel.uppercased())
                            .font(WCFonts.sans(10, weight: .bold))
                            .tracking(0.8)
                            .foregroundStyle(palette.textSecondary)
                        Spacer()
                        Text(t.lobby.mapPresets[mapPreset]?.hexBadge ?? "")
                            .font(WCFonts.sans(10.5, weight: .semibold))
                            .foregroundStyle(palette.gold)
                    }

                    VellumSegmentedPicker(
                        options: CatanRules.selectablePlayerCounts,
                        selection: $playerCount,
                        palette: palette
                    ) { count in
                        "\(count)"
                    }
                }
            }

            // Mode-specific configuration
            switch playMode {
            case .solo:
                houseSelectionGrid
                collapsibleAdvancedSection
                primaryCtaRow(title: t.lobby.solo.startSoloBtn) {
                    onStartSolo(effectivePlayerName, selectedHouse, playerCount, mapPreset, setupMode)
                }

            case .hotseat:
                hotseatRosterSection
                collapsibleAdvancedSection
                primaryCtaRow(title: t.lobby.hotseat.startHotseatBtn) {
                    onStartHotseat(hotseatSeats, mapPreset, setupMode)
                }

            case .online:
                onlineSetupSection
            }
        }
        .padding(.horizontal, 22)
        .padding(.vertical, 20)
    }

    // MARK: - Plate 1 Signature 4 × 2 Sunlit Ivory Watercolor Great House Grid

    private var houseSelectionGrid: some View {
        let houseInfo = t.house(selectedHouse)
        return VStack(alignment: .leading, spacing: 7) {
            HStack {
                Text(t.lobby.chooseHouseTitle.uppercased())
                    .font(WCFonts.sans(10, weight: .bold))
                    .tracking(0.8)
                    .foregroundStyle(palette.textSecondary)
                    .lineLimit(1)
                Spacer()
                Text(houseInfo.seat)
                    .font(WCFonts.sans(10.5, weight: .semibold))
                    .foregroundStyle(palette.gold)
            }

            LazyVGrid(
                columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4),
                spacing: 8
            ) {
                ForEach(HouseId.allCases) { house in
                    let isSelected = house == selectedHouse
                    let label = t.house(house).shortName
                    Button {
                        withAnimation(.spring(response: 0.22, dampingFraction: 0.78)) {
                            selectedHouse = house
                        }
                    } label: {
                        VStack(spacing: 4) {
                            HouseCrestView(house: house, style: .watercolor, size: 28)
                            Text(label)
                                .font(WCFonts.sans(10.5, weight: isSelected ? .bold : .semibold))
                                .foregroundStyle(isSelected ? palette.goldBright : palette.text)
                                .lineLimit(1)
                                .minimumScaleFactor(0.76)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .padding(.horizontal, 4)
                        .background {
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .fill(isSelected ? palette.cardIvoryHover : palette.cardIvory)
                                .overlay {
                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                        .strokeBorder(
                                            isSelected ? palette.borderGold : palette.cardIvoryBorder,
                                            lineWidth: isSelected ? 1.5 : 0.7
                                        )
                                }
                                .shadow(
                                    color: isSelected ? palette.gold.opacity(0.26) : palette.shadowColor.opacity(0.35),
                                    radius: isSelected ? 6 : 2,
                                    x: 0,
                                    y: 2
                                )
                        }
                    }
                    .buttonStyle(.plain)
                }
            }

            // Whisper House Motto Line
            HStack(spacing: 6) {
                Text("“\(houseInfo.words)”")
                    .font(WCFonts.serif(11, weight: .medium))
                    .italic()
                    .foregroundStyle(palette.textSecondary)
                Spacer()
                Text(houseInfo.sigil)
                    .font(WCFonts.sans(10, weight: .medium))
                    .foregroundStyle(palette.textTertiary)
            }
            .padding(.top, 1)
        }
    }

    // MARK: - Collapsible Advanced Options (Lord Name, Board Mode, Map Scale)

    private var collapsibleAdvancedSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            if showAdvanced {
                VStack(alignment: .leading, spacing: 10) {
                    if playMode != .hotseat {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(t.lobby.playerNameLabel)
                                .font(WCFonts.sans(10.5, weight: .semibold))
                                .foregroundStyle(palette.textSecondary)
                            TextField(t.lobby.playerNamePlaceholder, text: $playerName)
                                .textFieldStyle(.plain)
                                .font(WCFonts.sans(13))
                                .foregroundStyle(palette.text)
                                .padding(.horizontal, 10)
                                .frame(height: 34)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 9, style: .continuous)
                                        .strokeBorder(palette.border, lineWidth: 0.7)
                                }
                        }
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        Text(t.lobby.online.boardModeLabel)
                            .font(WCFonts.sans(10.5, weight: .semibold))
                            .foregroundStyle(palette.textSecondary)
                        VellumSegmentedPicker(
                            options: [BoardSetupMode.balanced, .classic],
                            selection: $setupMode,
                            palette: palette
                        ) { mode in
                            t.lobby.setupModes[mode]?.shortLabel ?? mode.rawValue
                        }
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        Text(t.lobby.mapScaleLabel)
                            .font(WCFonts.sans(10.5, weight: .semibold))
                            .foregroundStyle(palette.textSecondary)
                        VellumSegmentedPicker(
                            options: MapPresetId.allCases,
                            selection: $mapPreset,
                            palette: palette
                        ) { preset in
                            t.expansion.mapScales[preset]?.hexCountLabel ?? preset.rawValue
                        }
                    }

                    if playerCount >= 5 {
                        HStack(spacing: 6) {
                            Image(systemName: "sparkles")
                                .font(.system(size: 10.5))
                                .foregroundStyle(palette.gold)
                            Text(t.lobby.specialBuildEnabledBadge)
                                .font(WCFonts.sans(10.5, weight: .medium))
                                .foregroundStyle(palette.goldBright)
                        }
                    }
                }
                .padding(11)
                .background(palette.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }

    private func primaryCtaRow(title: String, action: @escaping () -> Void) -> some View {
        HStack(spacing: 12) {
            Button(action: action) {
                Text(title)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 42, cornerRadius: 13))

            Button {
                withAnimation(.spring(response: 0.24, dampingFraction: 0.8)) {
                    showAdvanced.toggle()
                }
            } label: {
                HStack(spacing: 4) {
                    Text(t.expansion.advancedOptions)
                        .font(WCFonts.sans(12, weight: .semibold))
                    Image(systemName: showAdvanced ? "chevron.up" : "chevron.down")
                        .font(.system(size: 10, weight: .bold))
                }
                .foregroundStyle(palette.textSecondary)
            }
            .buttonStyle(.plain)
        }
        .padding(.top, 2)
    }

    // MARK: - Hotseat Roster Configuration

    private var hotseatRosterSection: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(t.lobby.hotseat.seatsTitle.uppercased())
                .font(WCFonts.sans(10, weight: .bold))
                .tracking(0.8)
                .foregroundStyle(palette.textSecondary)

            VStack(spacing: 6) {
                ForEach(hotseatSeats.indices, id: \.self) { idx in
                    HStack(spacing: 8) {
                        Button {
                            cycleHotseatHouse(at: idx)
                        } label: {
                            HouseCrestView(house: hotseatSeats[idx].house, style: .shield, size: 24)
                        }
                        .buttonStyle(.plain)
                        .help(t.house(hotseatSeats[idx].house).name)

                        TextField(
                            Localization.interpolate(t.lobby.hotseat.playerPlaceholder, params: ["index": "\(idx + 1)"]),
                            text: $hotseatSeats[idx].name
                        )
                        .textFieldStyle(.plain)
                        .font(WCFonts.sans(12, weight: .medium))
                        .foregroundStyle(palette.text)
                        .padding(.horizontal, 8)
                        .frame(height: 30)
                        .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(palette.cardIvoryBorder, lineWidth: 0.6)
                        }

                        if idx > 0 {
                            Button {
                                hotseatSeats[idx].isAi.toggle()
                            } label: {
                                Text(hotseatSeats[idx].isAi ? t.lobby.hotseat.aiSeatTag : t.lobby.hotseat.humanSeatTag)
                                    .font(WCFonts.sans(10, weight: .semibold))
                                    .foregroundStyle(hotseatSeats[idx].isAi ? palette.textSecondary : palette.goldBright)
                                    .padding(.horizontal, 8)
                                    .frame(height: 26)
                                    .background(
                                        hotseatSeats[idx].isAi ? palette.surface : palette.goldMuted,
                                        in: Capsule()
                                    )
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

            Text(t.lobby.hotseat.privacyHint)
                .font(WCFonts.sans(10.5))
                .foregroundStyle(palette.textTertiary)
        }
    }

    // MARK: - Online / LAN Create & Join Section

    private var onlineSetupSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            VellumSegmentedPicker(
                options: [OnlineSubTab.create, .join],
                selection: $onlineTab,
                palette: palette
            ) { sub in
                sub == .create ? t.lobby.online.createTab : t.lobby.online.joinTab
            }

            if onlineTab == .create {
                houseSelectionGrid
                collapsibleAdvancedSection
                primaryCtaRow(title: t.lobby.online.createRoomBtn) {
                    onCreateOnlineRoom(effectivePlayerName, selectedHouse, playerCount, mapPreset, setupMode)
                }
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    Text(t.lobby.online.roomCodeLabel)
                        .font(WCFonts.sans(10.5, weight: .semibold))
                        .foregroundStyle(palette.textSecondary)

                    HStack(spacing: 8) {
                        TextField(t.lobby.online.roomCodePlaceholder, text: $joinCode)
                            .textFieldStyle(.plain)
                            .font(WCFonts.monoDigits(15, weight: .bold))
                            .foregroundStyle(palette.text)
                            .padding(.horizontal, 10)
                            .frame(height: 36)
                            .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                            .overlay {
                                RoundedRectangle(cornerRadius: 9, style: .continuous)
                                    .strokeBorder(palette.border, lineWidth: 0.7)
                            }

                        Button(t.lobby.online.joinRoomBtn) {
                            let cleanCode = joinCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
                            let host = joinHostAddress.trimmingCharacters(in: .whitespacesAndNewlines)
                            onJoinOnlineRoom(host.isEmpty ? nil : host, cleanCode, effectivePlayerName, selectedHouse)
                        }
                        .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 36, cornerRadius: 9))
                        .disabled(joinCode.trimmingCharacters(in: .whitespacesAndNewlines).count < 3)
                    }

                    TextField("LAN Host (e.g. 192.168.1.42:3456 — optional)", text: $joinHostAddress)
                        .textFieldStyle(.plain)
                        .font(WCFonts.sans(11.5))
                        .foregroundStyle(palette.text)
                        .padding(.horizontal, 10)
                        .frame(height: 32)
                        .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(palette.borderSubtle, lineWidth: 0.6)
                        }

                    // Live Bonjour Discovered Mac LAN Rooms + Public Rooms
                    HStack {
                        Text(t.lobby.online.publicRoomsTitle)
                            .font(WCFonts.sans(10.5, weight: .semibold))
                            .foregroundStyle(palette.textSecondary)
                        Spacer()
                        Button(action: onRefreshRooms) {
                            Image(systemName: "arrow.clockwise")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(palette.gold)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 4)

                    if discoveredLanRooms.isEmpty && publicRooms.isEmpty {
                        Text(t.lobby.online.noPublicRooms)
                            .font(WCFonts.sans(11))
                            .foregroundStyle(palette.textTertiary)
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(palette.surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    } else {
                        VStack(spacing: 6) {
                            ForEach(discoveredLanRooms) { lan in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(lan.name)
                                            .font(WCFonts.sans(12, weight: .semibold))
                                            .foregroundStyle(palette.text)
                                        Text("\(lan.host):\(lan.port)")
                                            .font(WCFonts.monoDigits(10, weight: .medium))
                                            .foregroundStyle(palette.textSecondary)
                                    }
                                    Spacer()
                                    Button(t.lobby.online.joinListedRoomBtn) {
                                        onJoinOnlineRoom(
                                            "\(lan.host):\(lan.port)",
                                            lan.roomCode ?? joinCode.uppercased(),
                                            effectivePlayerName,
                                            selectedHouse
                                        )
                                    }
                                    .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true, height: 28, cornerRadius: 8))
                                }
                                .padding(8)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }

                            ForEach(publicRooms) { room in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("\(room.roomCode) · \(room.hostName)")
                                            .font(WCFonts.sans(12, weight: .semibold))
                                            .foregroundStyle(palette.text)
                                        Text("\(room.filledSeats)/\(room.maxPlayers) · \(t.lobby.mapPresets[room.mapPreset]?.shortLabel ?? "")")
                                            .font(WCFonts.sans(10.5))
                                            .foregroundStyle(palette.textSecondary)
                                    }
                                    Spacer()
                                    Button(t.lobby.online.joinListedRoomBtn) {
                                        onJoinOnlineRoom(nil, room.roomCode, effectivePlayerName, selectedHouse)
                                    }
                                    .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true, height: 28, cornerRadius: 8))
                                }
                                .padding(8)
                                .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                        }
                    }
                }
            }
        }
    }

    // MARK: - Active Online / LAN Council Room Panel

    private func onlineCouncilRoomPanel(_ lobby: RoomLobbyState) -> some View {
        let isHost = selfPlayerId == lobby.hostPlayerId
        let filledCount = lobby.seats.filter { $0.playerId != nil }.count
        let uniqueUrls = Array(Set(([inviteUrl].compactMap { $0 } + lanInviteUrls).filter { !$0.isEmpty })).sorted()

        return VStack(alignment: .leading, spacing: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(t.lobby.online.roomCouncilTitle)
                        .font(WCFonts.serif(17, weight: .bold))
                        .foregroundStyle(palette.goldBright)
                    Text(Localization.interpolate(t.lobby.online.roomCodeBadge, params: ["code": lobby.roomCode]))
                        .font(WCFonts.monoDigits(13, weight: .bold))
                        .foregroundStyle(palette.text)
                }
                Spacer()
                Button(t.lobby.online.leaveRoomBtn, action: onLeaveRoom)
                    .buttonStyle(VellumPillButtonStyle(palette: palette, height: 28, cornerRadius: 8))
            }

            // Copyable LAN / Invite URLs
            if !uniqueUrls.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t.lobby.online.lanUrlsLabel)
                        .font(WCFonts.sans(10.5, weight: .semibold))
                        .foregroundStyle(palette.textSecondary)
                    ForEach(uniqueUrls, id: \.self) { url in
                        HStack(spacing: 6) {
                            Text(url)
                                .font(WCFonts.monoDigits(10.5, weight: .medium))
                                .foregroundStyle(palette.text)
                                .lineLimit(1)
                                .truncationMode(.middle)
                            Spacer()
                            Button {
                                NSPasteboard.general.clearContents()
                                NSPasteboard.general.setString(url, forType: .string)
                                copiedUrl = url
                            } label: {
                                Text(copiedUrl == url ? t.common.copied : t.common.copy)
                                    .font(WCFonts.sans(10.5, weight: .semibold))
                            }
                            .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: copiedUrl == url, height: 24, cornerRadius: 7))
                        }
                        .padding(.horizontal, 9)
                        .padding(.vertical, 6)
                        .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                    }
                }
            }

            // Seats List
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("\(t.lobby.online.seatsTitle) (\(filledCount)/\(lobby.maxPlayers))")
                        .font(WCFonts.sans(10.5, weight: .bold))
                        .foregroundStyle(palette.textSecondary)
                    Spacer()
                    if isHost && filledCount < lobby.maxPlayers {
                        Button(t.lobby.online.addAiBtn, action: onAddRoomAi)
                            .buttonStyle(VellumPillButtonStyle(palette: palette, isActive: true, height: 24, cornerRadius: 7))
                    }
                }

                ForEach(lobby.seats) { seat in
                    HStack(spacing: 8) {
                        if let h = seat.house {
                            HouseCrestView(house: h, style: .shield, size: 22)
                        } else {
                            Circle()
                                .strokeBorder(palette.border, style: StrokeStyle(lineWidth: 1, dash: [3]))
                                .frame(width: 22, height: 22)
                        }
                        VStack(alignment: .leading, spacing: 1) {
                            Text(seat.name ?? t.lobby.online.emptySeat)
                                .font(WCFonts.sans(12, weight: .semibold))
                                .foregroundStyle(seat.playerId != nil ? palette.text : palette.textTertiary)
                            if let h = seat.house {
                                Text(t.house(h).name)
                                    .font(WCFonts.sans(10))
                                    .foregroundStyle(palette.textSecondary)
                            }
                        }
                        Spacer()
                        if seat.isHost {
                            Text(t.common.host)
                                .font(WCFonts.sans(9.5, weight: .bold))
                                .foregroundStyle(palette.goldBright)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(palette.goldMuted, in: Capsule())
                        } else if seat.isAi && isHost {
                            Button(t.lobby.online.removeAiBtn) {
                                onRemoveRoomAi(seat.seatIndex)
                            }
                            .buttonStyle(VellumPillButtonStyle(palette: palette, height: 24, cornerRadius: 7))
                        }
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 7)
                    .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
            }

            // House Picker inside Room
            HStack(spacing: 6) {
                ForEach(HouseId.allCases) { h in
                    let taken = lobby.seats.contains { $0.house == h && $0.playerId != selfPlayerId }
                    Button {
                        onSelectRoomHouse(h)
                    } label: {
                        HouseCrestView(house: h, style: .watercolor, size: 22)
                            .opacity(taken ? 0.3 : 1.0)
                            .frame(width: 34, height: 34)
                            .background(palette.cardIvory, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .disabled(taken)
                }
            }

            if isHost {
                Button(action: onStartRoomGame) {
                    Text(t.lobby.online.startGameBtn)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 42, cornerRadius: 12))
                .disabled(filledCount < 3)
            } else {
                Text(t.lobby.online.waitingForHostBtn)
                    .font(WCFonts.sans(12, weight: .medium))
                    .foregroundStyle(palette.textSecondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(palette.surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .padding(.horizontal, 22)
        .padding(.vertical, 20)
    }

    // MARK: - Helpers

    private func compactLocaleSymbol(_ code: LocaleId) -> String {
        switch code {
        case .zhTW: return "繁"
        case .zhCN: return "简"
        case .en: return "EN"
        case .ja: return "日"
        case .ko: return "한"
        }
    }

    private func syncHotseatSeatCount(to count: Int) {
        while hotseatSeats.count < count {
            let idx = hotseatSeats.count
            let used = Set(hotseatSeats.map(\.house))
            let nextHouse = HouseId.allCases.first(where: { !used.contains($0) }) ?? HouseId.allCases[idx % HouseId.allCases.count]
            hotseatSeats.append(HotseatPlayerSeatConfig(name: "Lord \(idx + 1)", house: nextHouse, isAi: false))
        }
        if hotseatSeats.count > count {
            hotseatSeats = Array(hotseatSeats.prefix(count))
        }
    }

    private func cycleHotseatHouse(at idx: Int) {
        let current = hotseatSeats[idx].house
        let all = HouseId.allCases
        guard let curIdx = all.firstIndex(of: current) else { return }
        let usedByOthers = Set(hotseatSeats.enumerated().filter { $0.offset != idx }.map(\.element.house))
        for step in 1...all.count {
            let candidate = all[(curIdx + step) % all.count]
            if !usedByOthers.contains(candidate) {
                hotseatSeats[idx].house = candidate
                return
            }
        }
    }
}

// MARK: - Pass & Play Privacy Hand-Shield Overlay

public struct HotseatPrivacyShieldOverlay: View {
    public let nextPlayerName: String
    public let nextHouse: HouseId
    public let locale: LocaleId
    public let palette: VellumPalette
    public let onUnlock: () -> Void

    public init(
        nextPlayerName: String,
        nextHouse: HouseId,
        locale: LocaleId,
        palette: VellumPalette,
        onUnlock: @escaping () -> Void
    ) {
        self.nextPlayerName = nextPlayerName
        self.nextHouse = nextHouse
        self.locale = locale
        self.palette = palette
        self.onUnlock = onUnlock
    }

    public var body: some View {
        let t = Localization.bundle(for: locale)
        let houseName = t.house(nextHouse).name
        ZStack {
            palette.scrim
                .ignoresSafeArea()

            VStack(spacing: 16) {
                Text(t.lobby.hotseatPrivacy.badge.uppercased())
                    .font(WCFonts.sans(10.5, weight: .bold))
                    .tracking(1.2)
                    .foregroundStyle(palette.gold)

                HouseCrestView(house: nextHouse, style: .shield, size: 64)

                Text(t.lobby.hotseatPrivacy.title)
                    .font(WCFonts.serif(22, weight: .bold))
                    .foregroundStyle(palette.text)

                Text(Localization.interpolate(t.lobby.hotseatPrivacy.passPrompt, params: [
                    "player": nextPlayerName,
                    "house": houseName,
                ]))
                .font(WCFonts.sans(14, weight: .semibold))
                .foregroundStyle(palette.goldBright)

                Text(t.lobby.hotseatPrivacy.subtitle)
                    .font(WCFonts.sans(12))
                    .foregroundStyle(palette.textSecondary)
                    .multilineTextAlignment(.center)

                Button(action: onUnlock) {
                    Text(Localization.interpolate(t.lobby.hotseatPrivacy.unlockBtn, params: ["player": nextPlayerName]))
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(BurnishedGoldButtonStyle(palette: palette, height: 44, cornerRadius: 13))
                .padding(.top, 4)
            }
            .padding(28)
            .frame(maxWidth: 420)
            .vellumGlass(palette, cornerRadius: 24, isDrawer: true)
        }
    }
}
