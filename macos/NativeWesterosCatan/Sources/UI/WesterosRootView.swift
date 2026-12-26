import SwiftUI

/// Unified Pure Native SwiftUI + Metal Root Tabletop View (Plates 1, 2 & 3)
/// Composes the full-bleed 120Hz `WesterosBoardView` beneath our frosted alabaster-vellum
/// Lobby, In-Game Spatial HUD, 15-Card Tarot Gallery, Trade Drawer, Hex Inspector,
/// Chronicle Log, Rules Almanac, Discard/Steal/Victory Modals, and Hotseat Privacy Shield!
public struct WesterosRootView: View {
    public let game: ClientGameView?
    public let roomLobby: RoomLobbyState?
    public let selfPlayerId: String?
    public let connectionStatus: ConnectionStatus
    public let roomCode: String?
    public let inviteUrl: String?
    public let lanInviteUrls: [String]
    public let publicRooms: [PublicRoomSummary]
    public let discoveredLanRooms: [DiscoveredLanRoom]
    public let chatMessages: [ChatMessage]
    public let hotseatNextPlayer: (name: String, house: HouseId)?
    public let errorMessage: String?

    @Binding public var locale: LocaleId
    @Binding public var lightingTheme: LightingTheme
    @Binding public var cameraPreset: BoardCameraPreset
    @Binding public var numberDisplayMode: NumberDisplayMode

    public let onAction: (ClientAction) -> Void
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
    public let onSendChat: ((String) -> Void)?
    public let onUnlockHotseat: () -> Void
    public let onRematch: () -> Void
    public let onLeaveMatch: () -> Void

    @ObservedObject private var audio = TabletopAudioEngine.shared

    @State private var lobbyPreviewPreset: MapPresetId = .standard19
    @State private var activeBuildMode: HoveredBuildMode? = nil
    @State private var activeSheet: ActiveHudSheet? = nil
    @State private var selectedHexId: String? = nil
    @State private var focusedHarborId: String? = nil
    @State private var blockedPlacement: BlockedPlacementEvent? = nil
    @State private var zenMode: Bool = false
    @State private var dismissVictoryOverlay: Bool = false
    @State private var tradeFxSeq: Int = 0
    @State private var latestTradeFx: TradeFxTrigger? = nil
    @State private var productionSeq: Int = 0
    @State private var latestProductionBurst: ProductionBurstEvent? = nil

    public init(
        game: ClientGameView?,
        roomLobby: RoomLobbyState? = nil,
        selfPlayerId: String? = nil,
        connectionStatus: ConnectionStatus = .disconnected,
        roomCode: String? = nil,
        inviteUrl: String? = nil,
        lanInviteUrls: [String] = [],
        publicRooms: [PublicRoomSummary] = [],
        discoveredLanRooms: [DiscoveredLanRoom] = [],
        chatMessages: [ChatMessage] = [],
        hotseatNextPlayer: (name: String, house: HouseId)? = nil,
        errorMessage: String? = nil,
        locale: Binding<LocaleId>,
        lightingTheme: Binding<LightingTheme>,
        cameraPreset: Binding<BoardCameraPreset>,
        numberDisplayMode: Binding<NumberDisplayMode>,
        onAction: @escaping (ClientAction) -> Void,
        onStartSolo: @escaping (String, HouseId, Int, MapPresetId, BoardSetupMode) -> Void,
        onStartHotseat: @escaping ([HotseatPlayerSeatConfig], MapPresetId, BoardSetupMode) -> Void,
        onCreateOnlineRoom: @escaping (String, HouseId, Int, MapPresetId, BoardSetupMode) -> Void,
        onJoinOnlineRoom: @escaping (String?, String, String, HouseId) -> Void,
        onSelectRoomHouse: @escaping (HouseId) -> Void,
        onAddRoomAi: @escaping () -> Void,
        onRemoveRoomAi: @escaping (Int) -> Void,
        onStartRoomGame: @escaping () -> Void,
        onLeaveRoom: @escaping () -> Void,
        onRefreshRooms: @escaping () -> Void = {},
        onSendChat: ((String) -> Void)? = nil,
        onUnlockHotseat: @escaping () -> Void = {},
        onRematch: @escaping () -> Void = {},
        onLeaveMatch: @escaping () -> Void = {}
    ) {
        self.game = game
        self.roomLobby = roomLobby
        self.selfPlayerId = selfPlayerId
        self.connectionStatus = connectionStatus
        self.roomCode = roomCode
        self.inviteUrl = inviteUrl
        self.lanInviteUrls = lanInviteUrls
        self.publicRooms = publicRooms
        self.discoveredLanRooms = discoveredLanRooms
        self.chatMessages = chatMessages
        self.hotseatNextPlayer = hotseatNextPlayer
        self.errorMessage = errorMessage
        self._locale = locale
        self._lightingTheme = lightingTheme
        self._cameraPreset = cameraPreset
        self._numberDisplayMode = numberDisplayMode
        self.onAction = onAction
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
        self.onSendChat = onSendChat
        self.onUnlockHotseat = onUnlockHotseat
        self.onRematch = onRematch
        self.onLeaveMatch = onLeaveMatch
    }

    private var palette: VellumPalette { lightingTheme.vellumPalette }

    private var selfPlayer: PublicPlayerView? {
        guard let game else { return nil }
        if let pid = game.selfPlayerId ?? selfPlayerId {
            return game.players.first(where: { $0.id == pid })
        }
        return game.players.first(where: { $0.isSelf })
    }

    private var activeTopology: BoardTopology {
        BoardTopology.forPreset(game?.mapPreset ?? roomLobby?.mapPreset ?? lobbyPreviewPreset)
    }

    public var body: some View {
        ZStack {
            // 1. Live Full-Bleed 120Hz Apple Metal Watercolor 3D Westeros Board
            WesterosBoardView(
                topology: activeTopology,
                game: game,
                lightingTheme: lightingTheme,
                cameraPreset: game == nil ? .cinematic : cameraPreset,
                numberDisplayMode: numberDisplayMode,
                selectedHexId: selectedHexId,
                hoveredBuildMode: activeBuildMode,
                producingHexIds: game?.producingHexIds ?? [],
                tradeFx: latestTradeFx,
                productionBurst: latestProductionBurst,
                onSelectHex: handleHexSelection,
                onClickVertex: handleVertexClick,
                onClickBlockedVertex: handleBlockedVertexClick,
                onClickEdge: handleEdgeClick,
                onClickHarbor: handleHarborClick
            )
            .ignoresSafeArea()

            // 2. Plate 1 Floating Left Lobby OR Plate 2–3 Live In-Game Spatial HUD
            if let game {
                inGameOverlayLayer(game)
            } else {
                LobbyView(
                    locale: locale,
                    lightingTheme: lightingTheme,
                    muted: audio.isMuted,
                    connectionStatus: connectionStatus,
                    roomLobby: roomLobby,
                    selfPlayerId: selfPlayerId,
                    inviteUrl: inviteUrl,
                    lanInviteUrls: lanInviteUrls,
                    publicRooms: publicRooms,
                    discoveredLanRooms: discoveredLanRooms,
                    errorMessage: errorMessage,
                    onChangeLocale: { newLoc in
                        locale = newLoc
                        Localization.saveLocalePreference(newLoc)
                        audio.play(.uiClick)
                    },
                    onToggleTheme: {
                        lightingTheme = (lightingTheme == .citadelDay) ? .obsidianNight : .citadelDay
                        audio.play(.uiClick)
                    },
                    onToggleMute: { audio.toggleMute() },
                    onOpenAlmanac: {
                        audio.play(.uiClick)
                        activeSheet = .almanac
                    },
                    onStartSolo: { name, house, count, preset, mode in
                        lobbyPreviewPreset = preset
                        audio.play(.turnBell)
                        onStartSolo(name, house, count, preset, mode)
                    },
                    onStartHotseat: { seats, preset, mode in
                        lobbyPreviewPreset = preset
                        audio.play(.turnBell)
                        onStartHotseat(seats, preset, mode)
                    },
                    onCreateOnlineRoom: { name, house, count, preset, mode in
                        lobbyPreviewPreset = preset
                        audio.play(.uiClick)
                        onCreateOnlineRoom(name, house, count, preset, mode)
                    },
                    onJoinOnlineRoom: { host, code, name, house in
                        audio.play(.uiClick)
                        onJoinOnlineRoom(host, code, name, house)
                    },
                    onSelectRoomHouse: { h in
                        audio.play(.uiClick)
                        onSelectRoomHouse(h)
                    },
                    onAddRoomAi: {
                        audio.play(.uiClick)
                        onAddRoomAi()
                    },
                    onRemoveRoomAi: { idx in
                        audio.play(.uiClick)
                        onRemoveRoomAi(idx)
                    },
                    onStartRoomGame: {
                        audio.play(.turnBell)
                        onStartRoomGame()
                    },
                    onLeaveRoom: {
                        audio.play(.uiClick)
                        onLeaveRoom()
                    },
                    onRefreshRooms: onRefreshRooms
                )
            }

            // 3. Shared Rules Almanac Modal (accessible from both Lobby & In-Game)
            if activeSheet == .almanac {
                AlmanacModalView(locale: locale, palette: palette) {
                    audio.play(.uiClick)
                    activeSheet = nil
                }
                .zIndex(50)
            }
        }
        .onChange(of: game?.lastDiceRoll?.seq) { _ in
            guard let game, let roll = game.lastDiceRoll else { return }
            if roll.total == 7 {
                audio.play(.robberHorn)
            } else if !game.producingHexIds.isEmpty {
                productionSeq += 1
                latestProductionBurst = ProductionBurstEvent(hexIds: game.producingHexIds, seq: productionSeq)
            }
        }
        .onChange(of: game?.phase) { newPhase in
            if newPhase == .finished {
                dismissVictoryOverlay = false
                audio.play(.victoryFanfare)
            } else {
                dismissVictoryOverlay = false
            }
        }
        .onChange(of: game?.turnNumber) { _ in
            activeBuildMode = nil
        }
    }

    // MARK: - Live In-Game Spatial HUD & Plate 3 Overlays

    @ViewBuilder
    private func inGameOverlayLayer(_ game: ClientGameView) -> some View {
        ZStack {
            // Plate 2 Main Spatial HUD
            GameHudOverlay(
                game: game,
                selfPlayer: selfPlayer,
                activeBuildMode: activeBuildMode,
                blockedPlacement: blockedPlacement,
                cameraPreset: cameraPreset,
                lightingTheme: lightingTheme,
                numberDisplayMode: numberDisplayMode,
                muted: audio.isMuted,
                zenMode: zenMode,
                locale: locale,
                activeSheet: activeSheet,
                roomCode: roomCode ?? game.roomCode,
                inviteUrl: inviteUrl,
                lanInviteUrls: lanInviteUrls,
                onSetBuildMode: { mode in
                    audio.play(.uiClick)
                    activeBuildMode = mode
                },
                onAction: dispatchActionWithAudio,
                onChangeCamera: { preset in
                    audio.play(.uiClick)
                    cameraPreset = preset
                },
                onToggleNumberDisplayMode: {
                    audio.play(.uiClick)
                    numberDisplayMode = (numberDisplayMode == .rim) ? .pure : .rim
                },
                onToggleTheme: {
                    audio.play(.uiClick)
                    lightingTheme = (lightingTheme == .citadelDay) ? .obsidianNight : .citadelDay
                },
                onToggleMute: { audio.toggleMute() },
                onToggleZen: {
                    audio.play(.uiClick)
                    zenMode.toggle()
                },
                onToggleSheet: { sheet in
                    audio.play(.uiClick)
                    if activeSheet == sheet {
                        activeSheet = nil
                    } else {
                        if sheet == .inspector && selectedHexId == nil {
                            selectedHexId = game.hexOrder.first
                        }
                        activeSheet = sheet
                    }
                },
                onChangeLocale: { newLoc in
                    audio.play(.uiClick)
                    locale = newLoc
                    Localization.saveLocalePreference(newLoc)
                },
                onLeaveGame: {
                    audio.play(.uiClick)
                    activeSheet = nil
                    activeBuildMode = nil
                    onLeaveMatch()
                }
            )

            // Right-Docked Floating Overlays (Hex Inspector / Trade Drawer / Chronicle)
            if !zenMode {
                HStack {
                    Spacer(minLength: 0)
                    VStack(alignment: .trailing, spacing: 10) {
                        if activeSheet == .inspector, let hexId = selectedHexId ?? game.hexOrder.first {
                            HexInspectorCard(
                                game: game,
                                selectedHexId: hexId,
                                selfPlayer: selfPlayer,
                                locale: locale,
                                palette: palette,
                                onSelectHex: { nextId in
                                    audio.play(.uiClick)
                                    selectedHexId = nextId
                                },
                                onAction: dispatchActionWithAudio,
                                onClose: {
                                    audio.play(.uiClick)
                                    activeSheet = nil
                                }
                            )
                        } else if activeSheet == .trade {
                            TradePopoverView(
                                game: game,
                                selfPlayer: selfPlayer,
                                focusedHarborId: focusedHarborId,
                                locale: locale,
                                palette: palette,
                                onAction: dispatchActionWithAudio,
                                onClose: {
                                    audio.play(.uiClick)
                                    focusedHarborId = nil
                                    activeSheet = nil
                                }
                            )
                        } else if activeSheet == .chronicle {
                            ChronicleDrawerView(
                                game: game,
                                chatMessages: chatMessages,
                                locale: locale,
                                palette: palette,
                                onSendChat: onSendChat,
                                onClose: {
                                    audio.play(.uiClick)
                                    activeSheet = nil
                                }
                            )
                        }

                        // Incoming Trade Toast for Non-Active Human Players
                        if let trade = game.activeTrade,
                           trade.status == .open,
                           let me = selfPlayer,
                           trade.fromPlayerId != me.id,
                           (trade.targetPlayerId == nil || trade.targetPlayerId == me.id),
                           !trade.acceptedBy.contains(me.id),
                           !trade.declinedBy.contains(me.id) {
                            IncomingTradeToastView(
                                offer: trade,
                                game: game,
                                selfPlayer: me,
                                locale: locale,
                                palette: palette,
                                onAction: dispatchActionWithAudio
                            )
                        }

                        Spacer(minLength: 0)
                    }
                    .padding(.top, 82)
                    .padding(.trailing, 16)
                }
            }

            // Plate 3 Collector Tarot Development Card Fan & 15-Card Gallery
            if activeSheet == .devCards {
                TarotDevCardSheet(
                    game: game,
                    selfPlayer: selfPlayer,
                    locale: locale,
                    palette: palette,
                    onAction: dispatchActionWithAudio,
                    onClose: {
                        audio.play(.uiClick)
                        activeSheet = nil
                    }
                )
                .zIndex(42)
            }

            // 7-Roll Discard & Robber Steal Modals
            DiscardModalSheet(
                game: game,
                selfPlayer: selfPlayer,
                locale: locale,
                palette: palette,
                onAction: dispatchActionWithAudio
            )
            .zIndex(44)

            StealVictimModalSheet(
                game: game,
                selfPlayer: selfPlayer,
                locale: locale,
                palette: palette,
                onAction: dispatchActionWithAudio
            )
            .zIndex(45)

            // Cinematic Iron Throne Victory Coronation Modal
            if game.phase == .finished && !dismissVictoryOverlay {
                VictoryCoronationModal(
                    game: game,
                    locale: locale,
                    palette: palette,
                    onRematch: {
                        audio.play(.turnBell)
                        onRematch()
                    },
                    onInspectRealm: {
                        audio.play(.uiClick)
                        dismissVictoryOverlay = true
                    },
                    onBackToLobby: {
                        audio.play(.uiClick)
                        onLeaveMatch()
                    }
                )
                .zIndex(46)
            }

            // Hotseat Turn Hand-Privacy Shield
            if let next = hotseatNextPlayer {
                HotseatPrivacyShieldOverlay(
                    nextPlayerName: next.name,
                    nextHouse: next.house,
                    locale: locale,
                    palette: palette,
                    onUnlock: {
                        audio.play(.cardFlip)
                        onUnlockHotseat()
                    }
                )
                .zIndex(48)
            }
        }
    }

    // MARK: - 3D Metal Board Interaction Handlers

    private func handleHexSelection(_ hexId: String?) {
        guard let game else {
            selectedHexId = hexId
            return
        }
        guard let hexId else {
            selectedHexId = nil
            if activeSheet == .inspector { activeSheet = nil }
            return
        }
        // Direct click to move Night King during Robber sub-phase!
        if game.subPhase == .moveRobber,
           selfPlayer != nil,
           game.activePlayerId == selfPlayer?.id,
           game.validMoves.robberHexIds.contains(hexId) {
            dispatchActionWithAudio(.moveRobber(hexId: hexId))
            return
        }
        audio.play(.uiClick, volume: 0.45)
        selectedHexId = hexId
        activeSheet = .inspector
    }

    private func handleVertexClick(_ vertexId: String) {
        guard let game else { return }
        let isSetupSettlement = (game.phase == .setupRound1 || game.phase == .setupRound2) && game.setupStep == .settlement
        if isSetupSettlement || activeBuildMode == .settlement {
            if game.validMoves.settlementVertexIds.contains(vertexId) {
                dispatchActionWithAudio(.buildSettlement(vertexId: vertexId))
                activeBuildMode = nil
            }
        } else if activeBuildMode == .city {
            if game.validMoves.cityVertexIds.contains(vertexId) {
                dispatchActionWithAudio(.buildCity(vertexId: vertexId))
                activeBuildMode = nil
            }
        } else if game.validMoves.cityVertexIds.contains(vertexId) {
            dispatchActionWithAudio(.buildCity(vertexId: vertexId))
        } else if game.validMoves.settlementVertexIds.contains(vertexId) {
            dispatchActionWithAudio(.buildSettlement(vertexId: vertexId))
        }
    }

    private func handleBlockedVertexClick(_ event: BlockedPlacementEvent) {
        audio.play(.invalidTap)
        withAnimation(.spring(response: 0.22, dampingFraction: 0.8)) {
            blockedPlacement = event
        }
        let capturedId = event.id
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            if blockedPlacement?.id == capturedId {
                withAnimation(.easeOut(duration: 0.22)) {
                    blockedPlacement = nil
                }
            }
        }
    }

    private func handleEdgeClick(_ edgeId: String) {
        guard let game else { return }
        if game.validMoves.roadEdgeIds.contains(edgeId) {
            dispatchActionWithAudio(.buildRoad(edgeId: edgeId))
            activeBuildMode = nil
        }
    }

    private func handleHarborClick(_ harbor: HarborSite) {
        guard game != nil else { return }
        audio.play(.uiClick)
        focusedHarborId = harbor.id
        activeSheet = .trade
    }

    private func dispatchActionWithAudio(_ action: ClientAction) {
        switch action {
        case .rollDice:
            audio.play(.diceRoll)
        case .buildRoad:
            audio.play(.buildRoad)
        case .buildSettlement:
            audio.play(.buildSettlement)
        case .buildCity:
            audio.play(.buildCity)
        case .buyDevCard, .playRoadBuilding, .playYearOfPlenty, .playMonopoly:
            audio.play(.cardFlip)
        case .playKnight, .moveRobber:
            audio.play(.robberHorn)
        case .maritimeTrade(let give, let want, _):
            audio.play(.tradeChime)
            if let pid = selfPlayer?.id {
                tradeFxSeq += 1
                latestTradeFx = TradeFxTrigger(harborId: focusedHarborId, playerId: pid, give: give, receive: want, seq: tradeFxSeq)
            }
        case .acceptTradePartner, .respondTrade(true, _):
            audio.play(.tradeChime)
        case .endTurn, .endSpecialBuild:
            audio.play(.turnBell, volume: 0.55)
        default:
            audio.play(.uiClick)
        }
        onAction(action)
    }
}

/// Zero-Boilerplate Stateful Entrypoint Binding `GameSessionController` to `WesterosRootView`
/// Mount this directly inside `WesterosCatanNativeApp.swift` for full Solo AI, Pass & Play Hotseat,
/// and Bonjour LAN / WebSocket Multiplayer!
public struct WesterosSessionRootView: View {
    @ObservedObject public var session: GameSessionController
    @Binding public var locale: LocaleId
    @Binding public var lightingTheme: LightingTheme
    @Binding public var cameraPreset: BoardCameraPreset
    @Binding public var numberDisplayMode: NumberDisplayMode

    public init(
        session: GameSessionController,
        locale: Binding<LocaleId>,
        lightingTheme: Binding<LightingTheme>,
        cameraPreset: Binding<BoardCameraPreset>,
        numberDisplayMode: Binding<NumberDisplayMode>
    ) {
        self.session = session
        self._locale = locale
        self._lightingTheme = lightingTheme
        self._cameraPreset = cameraPreset
        self._numberDisplayMode = numberDisplayMode
    }

    public var body: some View {
        let hotseatPrompt: (name: String, house: HouseId)? = {
            guard session.hotseatPrivacyLocked, let pending = session.hotseatPendingPlayer else {
                return nil
            }
            return (pending.name, pending.house)
        }()

        WesterosRootView(
            game: session.game,
            roomLobby: session.lobby,
            selfPlayerId: session.selfPlayerId,
            connectionStatus: session.connectionStatus,
            roomCode: session.roomCode,
            inviteUrl: session.inviteUrl,
            lanInviteUrls: session.lanInviteUrls,
            publicRooms: session.publicRooms,
            discoveredLanRooms: session.discoveredLanRooms,
            chatMessages: session.chatMessages,
            hotseatNextPlayer: hotseatPrompt,
            errorMessage: session.errorMessage ?? session.errorCode,
            locale: $locale,
            lightingTheme: $lightingTheme,
            cameraPreset: $cameraPreset,
            numberDisplayMode: $numberDisplayMode,
            onAction: { session.dispatchAction($0) },
            onStartSolo: { name, house, count, preset, mode in
                session.startSoloGame(
                    playerName: name,
                    house: house,
                    playerCount: count,
                    mapPreset: preset,
                    setupMode: mode
                )
            },
            onStartHotseat: { seats, preset, mode in
                session.startHotseatGame(seats: seats, mapPreset: preset, setupMode: mode)
            },
            onCreateOnlineRoom: { name, house, count, preset, mode in
                session.createOnlineRoom(
                    playerName: name,
                    house: house,
                    maxPlayers: count,
                    mapPreset: preset,
                    setupMode: mode
                )
            },
            onJoinOnlineRoom: { host, code, name, house in
                session.joinOnlineRoom(
                    hostAddress: host,
                    roomCode: code,
                    playerName: name,
                    house: house
                )
            },
            onSelectRoomHouse: { session.selectHouse($0) },
            onAddRoomAi: { session.addAiLord() },
            onRemoveRoomAi: { session.removeAiLord(seatIndex: $0) },
            onStartRoomGame: { session.startRoomGame() },
            onLeaveRoom: { session.leaveRoom() },
            onRefreshRooms: { session.refreshRooms() },
            onSendChat: session.mode == .online ? { session.sendChat($0) } : nil,
            onUnlockHotseat: { session.unlockHotseatHand() },
            onRematch: { session.rematch() },
            onLeaveMatch: { session.leaveRoom() }
        )
        .onAppear {
            session.startLanDiscovery()
        }
        .onDisappear {
            session.stopLanDiscovery()
        }
    }
}
