import Combine
import Foundation
import Network

// ============================================================================
// Pure Apple Native LAN WebSocket Client, Bonjour Discovery (`NWBrowser`),
// and `@MainActor ObservableObject` `GameSessionController`
// - Supports all 3 play modes seamlessly:
//   1. Solo vs AI Great House Lords (instant local `CatanEngine` + `CatanAI`)
//   2. Local Pass & Play Hotseat (2–8 players w/ automatic hand privacy lock)
//   3. LAN / Online Multiplayer (embedded `LanMultiplayerServer` + Bonjour
//      `_westeroscatan._tcp` discovery + `URLSessionWebSocketTask` w/ backoff)
// ============================================================================

// MARK: - Bonjour LAN Room Browser (`NWBrowser`)

@MainActor
public final class LanRoomDiscovery: ObservableObject {
    @Published public private(set) var rooms: [DiscoveredLanRoom] = []
    @Published public private(set) var isBrowsing: Bool = false

    private let browseQueue = DispatchQueue(label: "com.westeroscatan.lan-browser", qos: .utility)
    private var browser: NWBrowser?

    public init() {}

    deinit {
        browser?.cancel()
    }

    public func start() {
        stop()

        let descriptor = NWBrowser.Descriptor.bonjourWithTXTRecord(
            type: WesterosNetworkConstants.bonjourServiceType,
            domain: nil
        )
        let params = NWParameters()
        params.includePeerToPeer = true

        let newBrowser = NWBrowser(for: descriptor, using: params)
        browser = newBrowser
        isBrowsing = true

        newBrowser.stateUpdateHandler = { [weak self] state in
            Task { @MainActor [weak self] in
                guard let self else { return }
                switch state {
                case .ready:
                    self.isBrowsing = true
                case .failed, .cancelled:
                    self.isBrowsing = false
                default:
                    break
                }
            }
        }

        newBrowser.browseResultsChangedHandler = { [weak self] results, _ in
            let parsed = Self.parseBrowseResults(results)
            Task { @MainActor [weak self] in
                self?.rooms = parsed
            }
        }

        newBrowser.start(queue: browseQueue)
    }

    public func stop() {
        browser?.stateUpdateHandler = nil
        browser?.browseResultsChangedHandler = nil
        browser?.cancel()
        browser = nil
        isBrowsing = false
    }

    public func refresh() {
        start()
    }

    private nonisolated static func parseBrowseResults(_ results: Set<NWBrowser.Result>) -> [DiscoveredLanRoom] {
        var list: [DiscoveredLanRoom] = []
        for result in results {
            guard case let .service(name, _, _, _) = result.endpoint else { continue }

            var host = "127.0.0.1"
            var port = Int(WesterosNetworkConstants.defaultPort)
            var roomCode: String? = nil
            var displayName = name

            if case let .bonjour(txt) = result.metadata {
                if let ip = txt["host"], !ip.isEmpty {
                    host = ip
                }
                if let portStr = txt["port"], let parsedPort = Int(portStr), parsedPort > 0 {
                    port = parsedPort
                }
                if let code = txt["room"], !code.isEmpty {
                    roomCode = code.uppercased()
                }
                if let hostName = txt["hostName"], !hostName.isEmpty {
                    let seats = txt["seats"].map { " (\($0))" } ?? ""
                    if let code = roomCode {
                        displayName = "\(code) · \(hostName)\(seats)"
                    } else {
                        displayName = "\(hostName)\(seats)"
                    }
                }
            }

            let id = "\(host):\(port):\(roomCode ?? name)"
            list.append(
                DiscoveredLanRoom(
                    id: id,
                    name: displayName,
                    host: host,
                    port: port,
                    roomCode: roomCode
                )
            )
        }
        return list.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }
}

// MARK: - Native `URLSessionWebSocketTask` Client Transport

public final class LanWebSocketClient: NSObject, @unchecked Sendable {
    public var onStatusChange: (@Sendable (ConnectionStatus) -> Void)?
    public var onMessage: (@Sendable (ServerMessage) -> Void)?
    public var onError: (@Sendable (String) -> Void)?

    private let queue = DispatchQueue(label: "com.westeroscatan.lan-client", qos: .userInitiated)
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    private var urlSession: URLSession?
    private var webSocketTask: URLSessionWebSocketTask?
    private var targetURL: URL?
    private var pendingOutbound: [ClientMessage] = []
    private var isConnected = false
    private var shouldReconnect = false
    private var reconnectAttempt = 0
    private var reconnectWorkItem: DispatchWorkItem?
    private var pingTimer: DispatchSourceTimer?

    public override init() {
        super.init()
    }

    deinit {
        disconnect()
    }

    public func connect(to url: URL) {
        queue.async { [weak self] in
            guard let self else { return }
            self.cancelTimersLocked()
            self.teardownSocketLocked()

            self.targetURL = url
            self.shouldReconnect = true
            self.reconnectAttempt = 0
            self.openSocketLocked(url: url, status: .connecting)
        }
    }

    public func disconnect() {
        queue.sync {
            shouldReconnect = false
            pendingOutbound.removeAll()
            targetURL = nil
            cancelTimersLocked()
            teardownSocketLocked()
            isConnected = false
            emitStatus(.disconnected)
        }
    }

    public func send(_ message: ClientMessage) {
        queue.async { [weak self] in
            guard let self else { return }
            if self.isConnected, let task = self.webSocketTask {
                self.sendNowLocked(message, on: task)
            } else {
                self.pendingOutbound.append(message)
            }
        }
    }

    // MARK: Internal Socket Lifecycle

    private func openSocketLocked(url: URL, status: ConnectionStatus) {
        emitStatus(status)

        let config = URLSessionConfiguration.default
        config.waitsForConnectivity = false
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 0

        let delegateQueue = OperationQueue()
        delegateQueue.maxConcurrentOperationCount = 1
        delegateQueue.underlyingQueue = queue

        let session = URLSession(configuration: config, delegate: self, delegateQueue: delegateQueue)
        let task = session.webSocketTask(with: url)
        task.maximumMessageSize = WesterosNetworkConstants.maxWebSocketMessageBytes

        urlSession = session
        webSocketTask = task
        task.resume()
        receiveLoopLocked(on: task)
    }

    private func teardownSocketLocked() {
        isConnected = false
        if let task = webSocketTask {
            task.cancel(with: .normalClosure, reason: nil)
            webSocketTask = nil
        }
        if let session = urlSession {
            session.invalidateAndCancel()
            urlSession = nil
        }
    }

    private func cancelTimersLocked() {
        reconnectWorkItem?.cancel()
        reconnectWorkItem = nil
        pingTimer?.cancel()
        pingTimer = nil
    }

    private func startKeepalivePingLocked() {
        pingTimer?.cancel()
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now() + .seconds(25), repeating: .seconds(25))
        timer.setEventHandler { [weak self] in
            guard let self, self.isConnected, let task = self.webSocketTask else { return }
            self.sendNowLocked(.ping, on: task)
        }
        timer.resume()
        pingTimer = timer
    }

    private func sendNowLocked(_ message: ClientMessage, on task: URLSessionWebSocketTask) {
        guard let data = try? encoder.encode(message),
              let text = String(data: data, encoding: .utf8)
        else { return }
        task.send(.string(text)) { [weak self] error in
            guard let self, let error else { return }
            self.queue.async {
                guard self.webSocketTask === task else { return }
                self.handleSocketClosedLocked(reason: error.localizedDescription)
            }
        }
    }

    private func receiveLoopLocked(on task: URLSessionWebSocketTask) {
        task.receive { [weak self] result in
            guard let self else { return }
            self.queue.async {
                guard self.webSocketTask === task else { return }
                switch result {
                case .success(let wsMessage):
                    let rawData: Data?
                    switch wsMessage {
                    case .string(let text):
                        rawData = text.data(using: .utf8)
                    case .data(let data):
                        rawData = data
                    @unknown default:
                        rawData = nil
                    }
                    if let rawData, let decoded = try? self.decoder.decode(ServerMessage.self, from: rawData) {
                        self.onMessage?(decoded)
                    }
                    self.receiveLoopLocked(on: task)
                case .failure(let error):
                    self.handleSocketClosedLocked(reason: error.localizedDescription)
                }
            }
        }
    }

    private func handleSocketClosedLocked(reason: String?) {
        let wasConnected = isConnected
        cancelTimersLocked()
        teardownSocketLocked()

        guard shouldReconnect, let url = targetURL else {
            emitStatus(.disconnected)
            return
        }

        if !wasConnected, let reason {
            onError?(reason)
        }

        let attempt = reconnectAttempt
        reconnectAttempt = min(attempt + 1, 6)
        let backoffMs = min(8000, Int(800.0 * pow(1.75, Double(attempt))))

        emitStatus(.reconnecting)
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.shouldReconnect else { return }
            self.reconnectWorkItem = nil
            self.openSocketLocked(url: url, status: .reconnecting)
        }
        reconnectWorkItem = work
        queue.asyncAfter(deadline: .now() + .milliseconds(backoffMs), execute: work)
    }

    private func emitStatus(_ status: ConnectionStatus) {
        onStatusChange?(status)
    }
}

extension LanWebSocketClient: URLSessionWebSocketDelegate {
    public func urlSession(
        _ session: URLSession,
        webSocketTask: URLSessionWebSocketTask,
        didOpenWithProtocol protocol: String?
    ) {
        queue.async { [weak self] in
            guard let self, self.webSocketTask === webSocketTask else { return }
            self.isConnected = true
            self.reconnectAttempt = 0
            self.emitStatus(.connected)
            self.startKeepalivePingLocked()

            while !self.pendingOutbound.isEmpty {
                let next = self.pendingOutbound.removeFirst()
                self.sendNowLocked(next, on: webSocketTask)
            }
        }
    }

    public func urlSession(
        _ session: URLSession,
        webSocketTask: URLSessionWebSocketTask,
        didCloseWith closeCode: URLSessionWebSocketTask.CloseCode,
        reason: Data?
    ) {
        queue.async { [weak self] in
            guard let self, self.webSocketTask === webSocketTask else { return }
            let text = reason.flatMap { String(data: $0, encoding: .utf8) }
            self.handleSocketClosedLocked(reason: text)
        }
    }
}

// MARK: - Unified `@MainActor` GameSessionController (Solo + Hotseat + LAN Online)

@MainActor
public final class GameSessionController: ObservableObject {
    // Published state for SwiftUI Lobby, HUD & Metal BoardView
    @Published public private(set) var mode: PlayMode = .solo
    @Published public private(set) var connectionStatus: ConnectionStatus = .disconnected
    @Published public private(set) var errorCode: String? = nil
    @Published public private(set) var errorMessage: String? = nil
    @Published public private(set) var blockedPlacement: BlockedPlacementEvent? = nil

    @Published public private(set) var roomCode: String? = nil
    @Published public private(set) var selfPlayerId: String? = nil
    @Published public private(set) var lobby: RoomLobbyState? = nil
    @Published public private(set) var game: ClientGameView? = nil
    @Published public private(set) var chatMessages: [ChatMessage] = []

    @Published public private(set) var serverInfo: ServerInfoResponse? = nil
    @Published public private(set) var publicRooms: [PublicRoomSummary] = []
    @Published public private(set) var discoveredLanRooms: [DiscoveredLanRoom] = []
    @Published public private(set) var inviteUrl: String? = nil
    @Published public private(set) var lanInviteUrls: [String] = []

    // Live FX triggers for Metal BoardView & TabletopAudioEngine
    @Published public private(set) var lastDiceRoll: DiceRollEvent? = nil
    @Published public private(set) var productionBurst: ProductionBurstEvent? = nil
    @Published public private(set) var tradeFx: TradeFxTrigger? = nil

    // Local Pass-and-Play Hotseat privacy shield
    @Published public private(set) var hotseatPrivacyLocked: Bool = false
    @Published public private(set) var hotseatPendingPlayer: PublicPlayerView? = nil

    // Remembered player profile
    @Published public var playerName: String
    @Published public var preferredHouse: HouseId

    public var selfPlayer: PublicPlayerView? {
        guard let game, let pid = selfPlayerId else { return nil }
        return game.players.first(where: { $0.id == pid })
    }

    public var isHost: Bool {
        if mode != .online { return true }
        guard let lobby, let pid = selfPlayerId else { return false }
        return lobby.hostPlayerId == pid
    }

    // Internal local engine & network instances
    private struct LocalMatchConfig {
        let mode: PlayMode
        let players: [CreateGamePlayerInput]
        let setupMode: BoardSetupMode
        let mapPreset: MapPresetId
    }

    private struct ActiveRoomSession {
        let serverURL: URL
        let roomCode: String
        let playerId: String
        let playerToken: String
    }

    private static let profileNameKey = "westeros_catan.playerName"
    private static let profileHouseKey = "westeros_catan.preferredHouse"

    private let discovery = LanRoomDiscovery()
    private let wsClient = LanWebSocketClient()
    private var hostedServer: LanMultiplayerServer?
    private var activeSession: ActiveRoomSession?
    private var discoveryCancellable: AnyCancellable?

    private var localGameState: GameState?
    private var localMatchConfig: LocalMatchConfig?
    private var lastHotseatHumanId: String?
    private var localAiTask: Task<Void, Never>?
    private var blockedClearTask: Task<Void, Never>?
    private var fxSeq: Int = 0
    private let localAiDelayRangeMs: ClosedRange<Int>

    public init(
        startLanDiscoveryOnInit: Bool = true,
        localAiDelayRangeMs: ClosedRange<Int> = 550...820
    ) {
        self.localAiDelayRangeMs = localAiDelayRangeMs
        self.playerName = UserDefaults.standard.string(forKey: Self.profileNameKey) ?? "Westeros Lord"
        if let rawHouse = UserDefaults.standard.string(forKey: Self.profileHouseKey),
           let parsedHouse = HouseId(rawValue: rawHouse)
        {
            self.preferredHouse = parsedHouse
        } else {
            self.preferredHouse = .stark
        }

        wireWebSocketCallbacks()
        discoveryCancellable = discovery.$rooms.sink { [weak self] rooms in
            self?.discoveredLanRooms = rooms
        }

        if startLanDiscoveryOnInit {
            discovery.start()
        }
    }

    deinit {
        localAiTask?.cancel()
        blockedClearTask?.cancel()
        wsClient.disconnect()
        hostedServer?.stop()
    }

    // MARK: Profile, Discovery & Utility Controls

    public func setPlayerProfile(name: String, house: HouseId? = nil) {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if !clean.isEmpty {
            playerName = String(clean.prefix(28))
            UserDefaults.standard.set(playerName, forKey: Self.profileNameKey)
        }
        if let house {
            preferredHouse = house
            UserDefaults.standard.set(house.rawValue, forKey: Self.profileHouseKey)
        }
    }

    public func clearError() {
        errorCode = nil
        errorMessage = nil
    }

    public func clearBlockedPlacement() {
        blockedClearTask?.cancel()
        blockedClearTask = nil
        blockedPlacement = nil
    }

    public func startLanDiscovery() {
        discovery.start()
    }

    public func stopLanDiscovery() {
        discovery.stop()
    }

    public func refreshRooms() {
        discovery.refresh()
        if let hosted = hostedServer {
            publicRooms = hosted.publicRoomSummaries()
            serverInfo = hosted.serverInfo()
            updateInviteURLs()
        }
    }

    /// Cleanly tears down network sockets, Bonjour discovery, AI tasks, and any embedded server.
    public func shutdown() {
        localAiTask?.cancel()
        localAiTask = nil
        blockedClearTask?.cancel()
        blockedClearTask = nil
        discovery.stop()
        wsClient.disconnect()
        hostedServer?.stop()
        hostedServer = nil
        activeSession = nil
        serverInfo = nil
        publicRooms = []
    }

    // MARK: Mode 1 — Solo vs AI Great House Lords

    public func startSoloGame(
        playerName: String,
        house: HouseId,
        playerCount: Int = 4,
        mapPreset: MapPresetId? = nil,
        setupMode: BoardSetupMode = .balanced
    ) {
        clearError()
        clearBlockedPlacement()
        setPlayerProfile(name: playerName, house: house)
        teardownOnlineSessionIfNeeded()

        let totalPlayers = min(8, max(3, playerCount))
        let resolvedPreset = LanMultiplayerServer.resolveMapPreset(
            forPlayerCount: totalPlayers,
            requested: mapPreset
        )

        let humanId = "local_human_0"
        let remainingHouses = HouseId.allCases.filter { $0 != house }
        var inputs: [CreateGamePlayerInput] = [
            CreateGamePlayerInput(
                id: humanId,
                name: self.playerName,
                house: house,
                isAi: false,
                connected: true,
                seatIndex: 0
            )
        ]
        for (offset, aiHouse) in remainingHouses.prefix(totalPlayers - 1).enumerated() {
            inputs.append(
                CreateGamePlayerInput(
                    id: "local_ai_\(offset + 1)",
                    name: GotLore.house(aiHouse).aiLordNameZh,
                    house: aiHouse,
                    isAi: true,
                    connected: true,
                    seatIndex: offset + 1
                )
            )
        }

        do {
            let state = try CatanEngine.createInitialGameState(
                roomCode: "SOLO",
                players: inputs,
                setupMode: setupMode,
                mapPreset: resolvedPreset,
                maxPlayers: totalPlayers
            )
            mode = .solo
            roomCode = nil
            lobby = nil
            chatMessages = []
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            lastHotseatHumanId = nil
            selfPlayerId = humanId
            localMatchConfig = LocalMatchConfig(
                mode: .solo,
                players: inputs,
                setupMode: setupMode,
                mapPreset: resolvedPreset
            )
            localGameState = state
            refreshLocalGameProjection()
            scheduleLocalAiTurnIfNeeded()
        } catch {
            errorCode = "genericError"
            errorMessage = error.localizedDescription
        }
    }

    // MARK: Mode 2 — Local Pass & Play Hotseat (2–8 Players w/ Hand Privacy Shield)

    public func startHotseatGame(
        seats: [HotseatPlayerSeatConfig],
        mapPreset: MapPresetId? = nil,
        setupMode: BoardSetupMode = .balanced
    ) {
        guard seats.count >= 2 && seats.count <= 8 else {
            errorCode = "genericError"
            errorMessage = "Hotseat mode requires 2 to 8 players."
            return
        }

        clearError()
        clearBlockedPlacement()
        teardownOnlineSessionIfNeeded()

        var usedHouses = Set<HouseId>()
        let inputs: [CreateGamePlayerInput] = seats.enumerated().map { idx, cfg in
            let assignedHouse: HouseId
            if !usedHouses.contains(cfg.house) {
                assignedHouse = cfg.house
            } else {
                assignedHouse = HouseId.allCases.first(where: { !usedHouses.contains($0) })
                    ?? HouseId.allCases[idx % HouseId.allCases.count]
            }
            usedHouses.insert(assignedHouse)

            let clean = cfg.name.trimmingCharacters(in: .whitespacesAndNewlines)
            let resolvedName = clean.isEmpty
                ? (cfg.isAi ? GotLore.house(assignedHouse).aiLordNameZh : "Player \(idx + 1)")
                : String(clean.prefix(28))

            return CreateGamePlayerInput(
                id: "hotseat_\(idx)",
                name: resolvedName,
                house: assignedHouse,
                isAi: cfg.isAi,
                connected: true,
                seatIndex: idx
            )
        }

        let resolvedPreset = LanMultiplayerServer.resolveMapPreset(
            forPlayerCount: inputs.count,
            requested: mapPreset
        )

        do {
            let state = try CatanEngine.createInitialGameState(
                roomCode: "PASS",
                players: inputs,
                setupMode: setupMode,
                mapPreset: resolvedPreset,
                maxPlayers: min(8, max(3, inputs.count))
            )
            mode = .hotseat
            roomCode = nil
            lobby = nil
            chatMessages = []
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            localMatchConfig = LocalMatchConfig(
                mode: .hotseat,
                players: inputs,
                setupMode: setupMode,
                mapPreset: resolvedPreset
            )
            localGameState = state
            let firstHuman = activeHotseatHumanId(in: state)
                ?? inputs.first(where: { !$0.isAi })?.id
                ?? inputs.first?.id
            lastHotseatHumanId = firstHuman
            selfPlayerId = firstHuman
            refreshLocalGameProjection()
            scheduleLocalAiTurnIfNeeded()
        } catch {
            errorCode = "genericError"
            errorMessage = error.localizedDescription
        }
    }

    public func unlockHotseatHand() {
        guard mode == .hotseat else { return }
        hotseatPrivacyLocked = false
        hotseatPendingPlayer = nil
        refreshLocalGameProjection()
    }

    // MARK: Mode 3 — Native LAN / Online Multiplayer

    /// Boots an embedded `LanMultiplayerServer` (if not already running), connects over loopback
    /// WebSocket, creates the room, and publishes Bonjour + Wi-Fi LAN invite links.
    public func createOnlineRoom(
        playerName: String,
        house: HouseId,
        maxPlayers: Int = 4,
        mapPreset: MapPresetId? = nil,
        setupMode: BoardSetupMode = .balanced,
        preferredPort: UInt16 = WesterosNetworkConstants.defaultPort
    ) {
        clearError()
        clearBlockedPlacement()
        setPlayerProfile(name: playerName, house: house)
        stopLocalMatchState()

        let clampedPlayers = min(8, max(3, maxPlayers))
        let resolvedPreset = LanMultiplayerServer.resolveMapPreset(
            forPlayerCount: clampedPlayers,
            requested: mapPreset
        )
        let hostName = self.playerName

        mode = .online

        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                let server: LanMultiplayerServer
                let boundPort: UInt16

                if let existing = self.hostedServer, existing.isRunning, existing.boundPort > 0 {
                    server = existing
                    boundPort = existing.boundPort
                } else {
                    self.hostedServer?.stop()
                    let newServer = LanMultiplayerServer(
                        options: LanServerOptions(
                            port: preferredPort,
                            allowPortFallback: true,
                            enableBonjour: true
                        )
                    )
                    newServer.onRoomsChanged = { [weak self] summaries in
                        Task { @MainActor [weak self] in
                            self?.publicRooms = summaries
                        }
                    }
                    boundPort = try await newServer.start()
                    self.hostedServer = newServer
                    server = newServer
                }

                self.serverInfo = server.serverInfo()
                self.publicRooms = server.publicRoomSummaries()

                guard let wsURL = URL(string: "ws://127.0.0.1:\(boundPort)/ws") else {
                    self.errorCode = "genericError"
                    self.errorMessage = "Invalid local server URL."
                    return
                }

                self.activeSession = nil
                self.wsClient.connect(to: wsURL)
                self.wsClient.send(
                    .createRoom(
                        playerName: hostName,
                        house: house,
                        maxSeats: clampedPlayers,
                        maxPlayers: clampedPlayers,
                        mapPreset: resolvedPreset,
                        setupMode: setupMode
                    )
                )
            } catch {
                self.errorCode = "SERVER_START_FAILED"
                self.errorMessage = error.localizedDescription
            }
        }
    }

    /// Joins a LAN/Online room by optional `hostAddress` (`192.168.1.42:3456`, full `ws://.../?room=WOLF`
    /// URL, or `nil` for local `127.0.0.1:3456`) and 4-letter room code.
    public func joinOnlineRoom(
        hostAddress: String?,
        roomCode rawCode: String,
        playerName: String,
        house: HouseId? = nil
    ) {
        clearError()
        clearBlockedPlacement()
        setPlayerProfile(name: playerName, house: house)
        stopLocalMatchState()

        let parsed = Self.parseJoinTarget(hostAddress: hostAddress, fallbackRoomCode: rawCode)
        guard !parsed.roomCode.isEmpty else {
            errorCode = "INVALID_ROOM_CODE"
            errorMessage = "Please enter a 4-letter Room Code."
            return
        }

        mode = .online

        let matchingToken: String? = {
            if let saved = activeSession,
               saved.roomCode == parsed.roomCode,
               saved.serverURL == parsed.url
            {
                return saved.playerToken
            }
            return nil
        }()

        wsClient.connect(to: parsed.url)
        wsClient.send(
            .joinRoom(
                roomCode: parsed.roomCode,
                playerName: self.playerName,
                house: house ?? preferredHouse,
                playerToken: matchingToken
            )
        )
    }

    public func joinDiscoveredRoom(
        _ room: DiscoveredLanRoom,
        playerName: String,
        house: HouseId? = nil
    ) {
        joinOnlineRoom(
            hostAddress: "\(room.host):\(room.port)",
            roomCode: room.roomCode ?? "",
            playerName: playerName,
            house: house
        )
    }

    public func selectHouse(_ house: HouseId) {
        setPlayerProfile(name: playerName, house: house)
        guard mode == .online else { return }
        wsClient.send(.selectHouse(house: house))
    }

    public func updateRoomSettings(
        maxPlayers: Int? = nil,
        mapPreset: MapPresetId? = nil,
        setupMode: BoardSetupMode? = nil
    ) {
        guard mode == .online else { return }
        wsClient.send(
            .updateRoomSettings(
                maxSeats: maxPlayers,
                maxPlayers: maxPlayers,
                mapPreset: mapPreset,
                setupMode: setupMode
            )
        )
    }

    public func addAiLord(seatIndex: Int? = nil, house: HouseId? = nil) {
        guard mode == .online else { return }
        wsClient.send(.addAi(seatIndex: seatIndex, house: house))
    }

    public func removeAiLord(seatIndex: Int) {
        guard mode == .online else { return }
        wsClient.send(.removeAi(seatIndex: seatIndex))
    }

    public func startRoomGame() {
        guard mode == .online else { return }
        wsClient.send(.startGame)
    }

    public func leaveRoom() {
        clearError()
        clearBlockedPlacement()

        if mode == .online, roomCode != nil {
            wsClient.send(.leaveRoom)
        }
        teardownOnlineSessionIfNeeded()
        stopLocalMatchState()

        roomCode = nil
        selfPlayerId = nil
        lobby = nil
        game = nil
        chatMessages = []
        inviteUrl = nil
        lanInviteUrls = []
        mode = .solo
    }

    // MARK: Gameplay Actions, Chat & Rematch

    public func dispatchAction(_ action: ClientAction) {
        clearError()
        clearBlockedPlacement()

        if mode == .online {
            wsClient.send(.gameAction(action: action))
            return
        }

        guard let currentState = localGameState else { return }
        if mode == .hotseat && hotseatPrivacyLocked {
            errorCode = "HOTSEAT_LOCKED"
            errorMessage = "Please reveal the active player's hand before acting."
            return
        }

        let actorId: String? = (mode == .solo)
            ? selfPlayerId
            : (activeHotseatHumanId(in: currentState) ?? selfPlayerId)
        guard let actorId else { return }

        let result = CatanEngine.validateAndApplyAction(
            currentState,
            actorPlayerId: actorId,
            action: action
        )

        guard result.ok else {
            errorCode = result.errorCode
            errorMessage = result.errorMessage
            if let blocked = result.blockedEvent {
                emitBlockedPlacement(blocked)
            }
            return
        }

        applyLocalStateTransition(
            nextState: result.state,
            diceRoll: result.diceRoll,
            producingHexIds: result.producingHexIds,
            action: action,
            actorId: actorId
        )
    }

    public func sendChat(_ rawText: String) {
        let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        let text = String(trimmed.prefix(280))

        if mode == .online {
            wsClient.send(.sendChat(text: text))
            return
        }

        let actorId = (mode == .hotseat && localGameState != nil)
            ? (activeHotseatHumanId(in: localGameState!) ?? selfPlayerId)
            : selfPlayerId
        let actor = localGameState?.players.first(where: { $0.id == actorId })

        let localMsg = ChatMessage(
            id: "local_msg_\(UUID().uuidString.prefix(8))",
            senderId: actor?.id ?? "local",
            senderName: actor?.name ?? playerName,
            house: actor?.house ?? preferredHouse,
            text: text,
            timestamp: Int64(Date().timeIntervalSince1970 * 1000)
        )
        chatMessages.append(localMsg)
        if chatMessages.count > 100 {
            chatMessages.removeFirst(chatMessages.count - 100)
        }
    }

    public func rematch(setupMode: BoardSetupMode? = nil, mapPreset: MapPresetId? = nil) {
        clearError()
        clearBlockedPlacement()

        if mode == .online {
            wsClient.send(.rematch(setupMode: setupMode, mapPreset: mapPreset))
            return
        }

        guard let config = localMatchConfig else { return }
        let nextSetup = setupMode ?? config.setupMode
        let nextPreset = LanMultiplayerServer.resolveMapPreset(
            forPlayerCount: config.players.count,
            requested: mapPreset ?? config.mapPreset
        )

        do {
            let state = try CatanEngine.createInitialGameState(
                roomCode: config.mode == .solo ? "SOLO" : "PASS",
                players: config.players,
                setupMode: nextSetup,
                mapPreset: nextPreset,
                maxPlayers: min(8, max(3, config.players.count))
            )
            localMatchConfig = LocalMatchConfig(
                mode: config.mode,
                players: config.players,
                setupMode: nextSetup,
                mapPreset: nextPreset
            )
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            localGameState = state
            if config.mode == .hotseat {
                let firstHuman = activeHotseatHumanId(in: state)
                    ?? config.players.first(where: { !$0.isAi })?.id
                lastHotseatHumanId = firstHuman
                selfPlayerId = firstHuman
            }
            refreshLocalGameProjection()
            scheduleLocalAiTurnIfNeeded()
        } catch {
            errorCode = "genericError"
            errorMessage = error.localizedDescription
        }
    }

    // MARK: URL / Host Parser

    public static func parseJoinTarget(
        hostAddress rawHost: String?,
        fallbackRoomCode: String
    ) -> (url: URL, roomCode: String) {
        var resolvedCode = fallbackRoomCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        let trimmed = (rawHost ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

        if trimmed.isEmpty {
            let url = URL(string: "ws://127.0.0.1:\(WesterosNetworkConstants.defaultPort)/ws")!
            return (url, resolvedCode)
        }

        var normalized = trimmed
        if normalized.lowercased().hasPrefix("http://") {
            normalized = "ws://" + normalized.dropFirst("http://".count)
        } else if normalized.lowercased().hasPrefix("https://") {
            normalized = "wss://" + normalized.dropFirst("https://".count)
        } else if !normalized.lowercased().hasPrefix("ws://") && !normalized.lowercased().hasPrefix("wss://") {
            normalized = "ws://" + normalized
        }

        if var components = URLComponents(string: normalized) {
            if resolvedCode.isEmpty,
               let roomParam = components.queryItems?.first(where: { $0.name.lowercased() == "room" })?.value
            {
                resolvedCode = roomParam.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
            }
            if components.port == nil {
                components.port = Int(WesterosNetworkConstants.defaultPort)
            }
            if components.path.isEmpty || components.path == "/" {
                components.path = "/ws"
            }
            components.queryItems = nil
            if let url = components.url {
                return (url, resolvedCode)
            }
        }

        let fallback = URL(string: "ws://127.0.0.1:\(WesterosNetworkConstants.defaultPort)/ws")!
        return (fallback, resolvedCode)
    }

    // MARK: Private WebSocket Wiring

    private func wireWebSocketCallbacks() {
        wsClient.onStatusChange = { [weak self] status in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.connectionStatus = status
                if status == .connected, let saved = self.activeSession, self.mode == .online {
                    self.wsClient.send(
                        .reconnectRoom(roomCode: saved.roomCode, playerToken: saved.playerToken)
                    )
                }
            }
        }

        wsClient.onError = { [weak self] message in
            Task { @MainActor [weak self] in
                guard let self, self.mode == .online else { return }
                self.errorCode = "CONNECTION_ERROR"
                self.errorMessage = message
            }
        }

        wsClient.onMessage = { [weak self] message in
            Task { @MainActor [weak self] in
                self?.handleServerMessage(message)
            }
        }
    }

    private func handleServerMessage(_ message: ServerMessage) {
        switch message {
        case .roomJoined(let code, let pid, let token, let newLobby, let newGame):
            let serverURL = activeSession?.serverURL
                ?? URL(string: "ws://127.0.0.1:\(hostedServer?.boundPort ?? WesterosNetworkConstants.defaultPort)/ws")!
            activeSession = ActiveRoomSession(
                serverURL: serverURL,
                roomCode: code,
                playerId: pid,
                playerToken: token
            )
            mode = .online
            roomCode = code
            selfPlayerId = pid
            lobby = newLobby
            game = newGame
            chatMessages = newLobby.chat
            clearError()
            updateInviteURLs()

        case .lobbyState(let newLobby):
            lobby = newLobby
            chatMessages = newLobby.chat
            updateInviteURLs()

        case .gameState(let newGame, let updatedLobby):
            game = newGame
            if let updatedLobby {
                lobby = updatedLobby
            }
            if let roll = newGame.lastDiceRoll, roll.seq != lastDiceRoll?.seq {
                lastDiceRoll = roll
                if !newGame.producingHexIds.isEmpty {
                    fxSeq += 1
                    productionBurst = ProductionBurstEvent(hexIds: newGame.producingHexIds, seq: fxSeq)
                }
            }

        case .diceRolled(let roll, let producingHexIds):
            lastDiceRoll = roll
            if !producingHexIds.isEmpty {
                fxSeq += 1
                productionBurst = ProductionBurstEvent(hexIds: producingHexIds, seq: fxSeq)
            }

        case .chatMessage(let msg):
            if !chatMessages.contains(where: { $0.id == msg.id }) {
                chatMessages.append(msg)
                if chatMessages.count > 100 {
                    chatMessages.removeFirst(chatMessages.count - 100)
                }
            }

        case .roomClosed(let reason):
            activeSession = nil
            roomCode = nil
            selfPlayerId = nil
            lobby = nil
            game = nil
            inviteUrl = nil
            lanInviteUrls = []
            errorCode = "ROOM_CLOSED"
            errorMessage = reason

        case .error(let code, let msg):
            errorCode = code
            errorMessage = msg
            if code == "ROOM_NOT_FOUND" || code == "INVALID_TOKEN" {
                activeSession = nil
                roomCode = nil
                lobby = nil
                game = nil
                inviteUrl = nil
                lanInviteUrls = []
            }

        case .pong:
            break
        }
    }

    private func updateInviteURLs() {
        guard let code = roomCode else {
            inviteUrl = nil
            lanInviteUrls = []
            return
        }

        let port = hostedServer?.boundPort ?? UInt16(serverInfo?.port ?? Int(WesterosNetworkConstants.defaultPort))
        let lanIPs = LanAddressDiscovery.getLanIPv4Addresses()
        let urls = lanIPs.map { "ws://\($0):\(port)/?room=\(code)" }

        if urls.isEmpty {
            let local = "ws://127.0.0.1:\(port)/?room=\(code)"
            lanInviteUrls = [local]
            inviteUrl = local
        } else {
            lanInviteUrls = urls
            inviteUrl = urls[0]
        }
    }

    private func teardownOnlineSessionIfNeeded() {
        wsClient.disconnect()
        activeSession = nil
        if let hosted = hostedServer {
            hosted.stop()
            hostedServer = nil
            serverInfo = nil
            publicRooms = []
        }
    }

    private func stopLocalMatchState() {
        localAiTask?.cancel()
        localAiTask = nil
        localGameState = nil
        localMatchConfig = nil
        hotseatPrivacyLocked = false
        hotseatPendingPlayer = nil
        lastHotseatHumanId = nil
    }

    // MARK: Local State Projection, Hotseat Privacy & Paced AI

    private func applyLocalStateTransition(
        nextState: GameState,
        diceRoll: DiceRollEvent?,
        producingHexIds: [String],
        action: ClientAction,
        actorId: String
    ) {
        if let diceRoll {
            lastDiceRoll = diceRoll
            if !producingHexIds.isEmpty {
                fxSeq += 1
                productionBurst = ProductionBurstEvent(hexIds: producingHexIds, seq: fxSeq)
            }
        }

        if case let .maritimeTrade(giveRes, wantRes, _) = action {
            fxSeq += 1
            tradeFx = TradeFxTrigger(
                harborId: nil,
                playerId: actorId,
                give: giveRes,
                receive: wantRes,
                seq: fxSeq
            )
        }

        localGameState = nextState
        evaluateHotseatPrivacyTransition(nextState)
        refreshLocalGameProjection()
        scheduleLocalAiTurnIfNeeded()
    }

    private func evaluateHotseatPrivacyTransition(_ state: GameState) {
        guard mode == .hotseat else {
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            return
        }

        if state.phase == .finished {
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            return
        }

        let humanCount = state.players.filter { !$0.isAi }.count
        let nextHumanId = activeHotseatHumanId(in: state)
        if humanCount <= 1 {
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            if let nextHumanId {
                lastHotseatHumanId = nextHumanId
                selfPlayerId = nextHumanId
            }
            return
        }

        if let nextHumanId {
            if let prev = lastHotseatHumanId, prev != nextHumanId {
                hotseatPrivacyLocked = true
            }
            lastHotseatHumanId = nextHumanId
            selfPlayerId = nextHumanId
        }
    }

    private func refreshLocalGameProjection() {
        guard let state = localGameState else {
            game = nil
            hotseatPendingPlayer = nil
            return
        }

        if mode == .solo {
            game = CatanEngine.sanitizeGameForPlayer(state, viewerPlayerId: selfPlayerId)
            hotseatPendingPlayer = nil
            return
        }

        if state.phase == .finished {
            game = CatanEngine.sanitizeGameForPlayer(state, viewerPlayerId: nil, revealAll: true)
            hotseatPrivacyLocked = false
            hotseatPendingPlayer = nil
            return
        }

        let activeHuman = activeHotseatHumanId(in: state)
        if hotseatPrivacyLocked {
            let masked = CatanEngine.sanitizeGameForPlayer(state, viewerPlayerId: nil)
            game = masked
            hotseatPendingPlayer = activeHuman.flatMap { hid in
                masked.players.first(where: { $0.id == hid })
            }
        } else {
            game = CatanEngine.sanitizeGameForPlayer(state, viewerPlayerId: activeHuman)
            hotseatPendingPlayer = nil
        }
    }

    private func scheduleLocalAiTurnIfNeeded() {
        localAiTask?.cancel()
        localAiTask = nil

        guard (mode == .solo || mode == .hotseat),
              let state = localGameState,
              state.phase != .finished,
              CatanAI.getNextAiActorId(state) != nil
        else { return }

        let minDelay = max(0, localAiDelayRangeMs.lowerBound)
        let maxDelay = max(minDelay, localAiDelayRangeMs.upperBound)
        let delayMs = minDelay == maxDelay ? minDelay : Int.random(in: minDelay...maxDelay)

        localAiTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delayMs) * 1_000_000)
            guard !Task.isCancelled, let self else { return }
            self.executeLocalAiStep()
        }
    }

    private func executeLocalAiStep() {
        guard (mode == .solo || mode == .hotseat),
              let state = localGameState,
              state.phase != .finished,
              let aiId = CatanAI.getNextAiActorId(state),
              let chosen = CatanAI.chooseAiAction(state, aiPlayerId: aiId)
        else { return }

        var result = CatanEngine.validateAndApplyAction(state, actorPlayerId: aiId, action: chosen)
        if !result.ok {
            if state.subPhase == .specialBuild {
                result = CatanEngine.validateAndApplyAction(state, actorPlayerId: aiId, action: .endSpecialBuild)
            } else if state.subPhase == .mainActions {
                result = CatanEngine.validateAndApplyAction(state, actorPlayerId: aiId, action: .endTurn)
            }
        }

        guard result.ok else { return }
        applyLocalStateTransition(
            nextState: result.state,
            diceRoll: result.diceRoll,
            producingHexIds: result.producingHexIds,
            action: chosen,
            actorId: aiId
        )
    }

    private func activeHotseatHumanId(in state: GameState) -> String? {
        guard state.phase != .lobby && state.phase != .finished else { return nil }

        // 1. Out-of-turn 7-roll discards
        if state.phase == .playing && state.subPhase == .discardOnSeven {
            return state.players.first(where: {
                !$0.isAi && (state.pendingDiscardByPlayerId[$0.id] ?? 0) > 0
            })?.id
        }

        // 2. 5–8 Player Special Building Phase
        if state.phase == .playing && state.subPhase == .specialBuild {
            guard let sbId = state.specialBuildPlayerId,
                  let sbPlayer = state.players.first(where: { $0.id == sbId }),
                  !sbPlayer.isAi
            else { return nil }
            return sbPlayer.id
        }

        // 3. Incoming open Domestic Trade awaiting another human's response
        if state.phase == .playing,
           state.subPhase == .mainActions,
           let offer = state.activeTrade,
           offer.status == .open
        {
            for p in state.players {
                if p.isAi || p.id == offer.fromPlayerId { continue }
                if let target = offer.targetPlayerId, target != p.id { continue }
                if !offer.acceptedBy.contains(p.id) && !offer.declinedBy.contains(p.id) {
                    return p.id
                }
            }
        }

        // 4. Current turn owner
        let currentActorId = (state.phase == .playing && state.subPhase == .specialBuild)
            ? (state.specialBuildPlayerId ?? state.activePlayerId)
            : state.activePlayerId
        if let actor = state.players.first(where: { $0.id == currentActorId }), !actor.isAi {
            return actor.id
        }
        return nil
    }

    private func emitBlockedPlacement(_ event: BlockedPlacementEvent) {
        blockedClearTask?.cancel()
        blockedPlacement = event
        blockedClearTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            guard !Task.isCancelled else { return }
            self?.blockedPlacement = nil
        }
    }
}
