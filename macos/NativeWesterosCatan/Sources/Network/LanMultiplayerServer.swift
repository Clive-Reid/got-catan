import Darwin
import Foundation
import Network
import Security

// ============================================================================
// Pure Apple Native `Network.framework` LAN / WebSocket Multiplayer Server
// - Zero Node.js, zero third-party packages (`NWListener` + `NWProtocolWebSocket`)
// - Bonjour advertisement (`_westeroscatan._tcp`) with live room TXT metadata
// - Native Darwin `getifaddrs` LAN IPv4 discovery for 1-click Wi-Fi invite links
// - Authoritative `CatanEngine` & paced `CatanAI` room manager (3–8 players,
//   8 Great Houses, 19/30/37-hex maps, strict per-player view sanitization)
// ============================================================================

public enum WesterosNetworkConstants {
    public static let defaultPort: UInt16 = 3456
    public static let bonjourServiceType: String = "_westeroscatan._tcp"
    public static let maxWebSocketMessageBytes: Int = 4 * 1024 * 1024
}

// MARK: - Native LAN IPv4 Address Discovery (`getifaddrs`)

public enum LanAddressDiscovery {
    private struct Candidate {
        let address: String
        let priority: Int
    }

    /// Detects active non-loopback IPv4 LAN addresses, prioritizing macOS Wi-Fi / Ethernet
    /// (`en0`/`en1`) and RFC 1918 subnets while suppressing virtual TUN / AWDL / link-local IPs.
    public static func getLanIPv4Addresses() -> [String] {
        var ifaddrPointer: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddrPointer) == 0, let firstAddr = ifaddrPointer else {
            return []
        }
        defer { freeifaddrs(ifaddrPointer) }

        var candidates: [Candidate] = []
        var cursor: UnsafeMutablePointer<ifaddrs>? = firstAddr

        while let ptr = cursor {
            defer { cursor = ptr.pointee.ifa_next }

            let flags = Int32(ptr.pointee.ifa_flags)
            let isUp = (flags & IFF_UP) != 0
            let isRunning = (flags & IFF_RUNNING) != 0
            let isLoopback = (flags & IFF_LOOPBACK) != 0
            guard isUp, isRunning, !isLoopback, let sa = ptr.pointee.ifa_addr else {
                continue
            }
            guard sa.pointee.sa_family == UInt8(AF_INET) else {
                continue
            }

            let ifName = String(cString: ptr.pointee.ifa_name)
            var hostnameBuffer = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            let result = getnameinfo(
                sa,
                socklen_t(sa.pointee.sa_len),
                &hostnameBuffer,
                socklen_t(hostnameBuffer.count),
                nil,
                0,
                NI_NUMERICHOST
            )
            guard result == 0 else { continue }
            let nulIdx = hostnameBuffer.firstIndex(of: 0) ?? hostnameBuffer.count
            let ip = String(
                decoding: hostnameBuffer[..<nulIdx].map { UInt8(bitPattern: $0) },
                as: UTF8.self
            )
            guard !ip.isEmpty, !ip.hasPrefix("127.") else { continue }

            let priority: Int
            if ip.hasPrefix("169.254.")
                || ip.hasPrefix("198.18.")
                || ip.hasPrefix("198.19.")
                || ifName.hasPrefix("utun")
                || ifName.hasPrefix("awdl")
                || ifName.hasPrefix("llw")
                || ifName.hasPrefix("bridge")
            {
                priority = 9
            } else if ifName == "en0" || ifName == "en1" {
                priority = 0
            } else if ip.hasPrefix("192.168.")
                || ip.hasPrefix("10.")
                || isPrivate172(ip)
            {
                priority = 1
            } else {
                priority = 3
            }

            candidates.append(Candidate(address: ip, priority: priority))
        }

        candidates.sort {
            if $0.priority != $1.priority { return $0.priority < $1.priority }
            return $0.address < $1.address
        }

        let hasRealLan = candidates.contains { $0.priority < 9 }
        let filtered = hasRealLan ? candidates.filter { $0.priority < 9 } : candidates

        var seen = Set<String>()
        var addresses: [String] = []
        for item in filtered {
            if seen.insert(item.address).inserted {
                addresses.append(item.address)
            }
        }
        return addresses
    }

    public static func lanWebSocketURLs(port: UInt16) -> [String] {
        getLanIPv4Addresses().map { "ws://\($0):\(port)/ws" }
    }

    public static func lanHostPortLabels(port: UInt16) -> [String] {
        getLanIPv4Addresses().map { "\($0):\(port)" }
    }

    private static func isPrivate172(_ ip: String) -> Bool {
        let parts = ip.split(separator: ".")
        guard parts.count == 4, parts[0] == "172", let second = Int(parts[1]) else {
            return false
        }
        return second >= 16 && second <= 31
    }
}

// MARK: - Server Errors & Options

public enum LanServerError: Error, LocalizedError, Sendable {
    case invalidPort(UInt16)
    case listenerFailed(String)
    case portUnavailable(UInt16)
    case stopped

    public var errorDescription: String? {
        switch self {
        case .invalidPort(let p):
            return "Invalid TCP port: \(p)."
        case .listenerFailed(let msg):
            return "Failed to start LAN WebSocket server: \(msg)"
        case .portUnavailable(let p):
            return "Port \(p) is unavailable."
        case .stopped:
            return "LAN server was stopped before becoming ready."
        }
    }
}

public struct LanServerOptions: Sendable {
    /// Preferred TCP port (`0` requests an ephemeral OS-assigned port).
    public var port: UInt16
    /// When `true` and `port > 0`, tries up to `maxFallbackAttempts` consecutive ports if busy.
    public var allowPortFallback: Bool
    public var maxFallbackAttempts: Int
    /// Advertise `_westeroscatan._tcp` via Bonjour for 1-click LAN discovery.
    public var enableBonjour: Bool
    /// Optional human-readable Bonjour service name prefix.
    public var serviceName: String
    /// Paced AI step delay window in milliseconds (default 550...850ms for natural watchability).
    public var aiStepDelayMs: ClosedRange<Int>
    /// Idle room GC delay after all human players disconnect (seconds).
    public var emptyRoomGcSeconds: TimeInterval
    /// Optional fixed seed for deterministic tests.
    public var deterministicSeed: UInt64?

    public init(
        port: UInt16 = WesterosNetworkConstants.defaultPort,
        allowPortFallback: Bool = true,
        maxFallbackAttempts: Int = 10,
        enableBonjour: Bool = true,
        serviceName: String = Host.current().localizedName ?? "Westeros Table",
        aiStepDelayMs: ClosedRange<Int> = 550...850,
        emptyRoomGcSeconds: TimeInterval = 600,
        deterministicSeed: UInt64? = nil
    ) {
        self.port = port
        self.allowPortFallback = allowPortFallback
        self.maxFallbackAttempts = maxFallbackAttempts
        self.enableBonjour = enableBonjour
        self.serviceName = serviceName
        self.aiStepDelayMs = aiStepDelayMs
        self.emptyRoomGcSeconds = emptyRoomGcSeconds
        self.deterministicSeed = deterministicSeed
    }
}

// MARK: - Embedded Native `NWListener` WebSocket Multiplayer Server

public final class LanMultiplayerServer: @unchecked Sendable {
    private static let westerosRoomWords: [String] = [
        "WOLF", "FIRE", "IRON", "ROSE", "STAG", "LION", "GOLD", "VALE",
        "SUNS", "SNOW", "WALL", "KING", "KEEP", "SALT", "CROW", "EYRE",
        "PYKE", "DORN", "MIST", "OATH", "LORD", "WINE", "HORN", "STAR",
        "BEAR", "HIGH", "GREY", "ROCK", "SAND", "TIDE",
    ]
    private static let fallbackAlphabet = Array("ABCDEFGHJKLMNPQRSTUVWXYZ")
    private static let maxChatHistory = 100
    private static let maxPlayerNameLen = 28
    private static let maxChatLen = 280

    private final class ClientPeer: @unchecked Sendable {
        let id: UUID
        let connection: NWConnection
        var isClosed = false

        init(id: UUID = UUID(), connection: NWConnection) {
            self.id = id
            self.connection = connection
        }
    }

    private final class StartContinuationBox: @unchecked Sendable {
        private var continuation: CheckedContinuation<UInt16, Error>?

        init(_ continuation: CheckedContinuation<UInt16, Error>) {
            self.continuation = continuation
        }

        func resume(_ result: Result<UInt16, Error>) {
            guard let c = continuation else { return }
            continuation = nil
            c.resume(with: result)
        }
    }

    private struct SeatBinding {
        let roomCode: String
        let playerId: String
    }

    private struct InternalSeat {
        var seatIndex: Int
        var playerId: String?
        var playerToken: String?
        var name: String?
        var house: HouseId?
        var isAi: Bool
        var isHost: Bool
        var connected: Bool
        var peerId: UUID?

        static func empty(_ index: Int) -> InternalSeat {
            InternalSeat(
                seatIndex: index,
                playerId: nil,
                playerToken: nil,
                name: nil,
                house: nil,
                isAi: false,
                isHost: false,
                connected: false,
                peerId: nil
            )
        }
    }

    private final class InternalRoom: @unchecked Sendable {
        let roomCode: String
        var hostPlayerId: String
        var maxPlayers: Int
        var mapPreset: MapPresetId
        var setupMode: BoardSetupMode
        var status: RoomStatus
        var seats: [InternalSeat]
        var chat: [ChatMessage]
        var game: GameState?
        var aiWorkItem: DispatchWorkItem?
        var gcWorkItem: DispatchWorkItem?
        let createdAt: Int64

        init(
            roomCode: String,
            hostPlayerId: String,
            maxPlayers: Int,
            mapPreset: MapPresetId,
            setupMode: BoardSetupMode,
            seats: [InternalSeat],
            createdAt: Int64
        ) {
            self.roomCode = roomCode
            self.hostPlayerId = hostPlayerId
            self.maxPlayers = maxPlayers
            self.mapPreset = mapPreset
            self.setupMode = setupMode
            self.status = .lobby
            self.seats = seats
            self.chat = []
            self.game = nil
            self.createdAt = createdAt
        }
    }

    private let queue = DispatchQueue(label: "com.westeroscatan.lan-server", qos: .userInitiated)
    private let options: LanServerOptions
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    private var listener: NWListener?
    private var peers: [UUID: ClientPeer] = [:]
    private var bindings: [UUID: SeatBinding] = [:]
    private var rooms: [String: InternalRoom] = [:]
    private var boundPortValue: UInt16 = 0
    private var isRunningFlag = false
    private var matchCounter: UInt64 = 0

    /// Optional callback fired whenever public room list changes (e.g. for local host UI sync).
    public var onRoomsChanged: (@Sendable ([PublicRoomSummary]) -> Void)?

    public init(options: LanServerOptions = LanServerOptions()) {
        self.options = options
    }

    deinit {
        stop()
    }

    // MARK: Public Lifecycle API

    public var isRunning: Bool {
        queue.sync { isRunningFlag }
    }

    public var boundPort: UInt16 {
        queue.sync { boundPortValue }
    }

    /// Starts the native `NWListener` WebSocket server and returns the bound TCP port.
    public func start() async throws -> UInt16 {
        let candidatePorts: [UInt16]
        if options.port == 0 {
            candidatePorts = [0]
        } else if options.allowPortFallback {
            let maxOffset = max(0, options.maxFallbackAttempts)
            candidatePorts = (0...maxOffset).compactMap { offset in
                let raw = Int(options.port) + offset
                return raw <= Int(UInt16.max) ? UInt16(raw) : nil
            }
        } else {
            candidatePorts = [options.port]
        }

        var lastError: Error = LanServerError.portUnavailable(options.port)
        for port in candidatePorts {
            do {
                let actualPort = try await attemptStart(on: port)
                return actualPort
            } catch {
                lastError = error
            }
        }
        throw lastError
    }

    /// Immediately stops accepting connections, closes all active WebSockets, cancels all
    /// AI & GC timers, and releases the listening port cleanly with zero lingering threads.
    public func stop() {
        queue.sync {
            stopLocked()
        }
    }

    public func activeRoomCount() -> Int {
        queue.sync { rooms.count }
    }

    public func publicRoomSummaries() -> [PublicRoomSummary] {
        queue.sync { makePublicRoomSummariesLocked() }
    }

    public func serverInfo() -> ServerInfoResponse {
        queue.sync {
            let port = Int(boundPortValue)
            let lanUrls = boundPortValue > 0 ? LanAddressDiscovery.lanWebSocketURLs(port: boundPortValue) : []
            return ServerInfoResponse(
                ok: isRunningFlag && boundPortValue > 0,
                port: port,
                localUrl: "ws://127.0.0.1:\(port)/ws",
                lanUrls: lanUrls,
                activeRooms: rooms.count
            )
        }
    }

    // MARK: Listener Boot & Teardown

    private func makeWebSocketParameters() -> NWParameters {
        let parameters = NWParameters.tcp
        parameters.allowLocalEndpointReuse = true
        let wsOptions = NWProtocolWebSocket.Options()
        wsOptions.autoReplyPing = true
        wsOptions.maximumMessageSize = WesterosNetworkConstants.maxWebSocketMessageBytes
        parameters.defaultProtocolStack.applicationProtocols.insert(wsOptions, at: 0)
        return parameters
    }

    private func attemptStart(on requestedPort: UInt16) async throws -> UInt16 {
        try await withCheckedThrowingContinuation { continuation in
            queue.async { [weak self] in
                guard let self else {
                    continuation.resume(throwing: LanServerError.stopped)
                    return
                }

                self.stopLocked()

                let params = self.makeWebSocketParameters()
                let newListener: NWListener
                do {
                    if requestedPort == 0 {
                        newListener = try NWListener(using: params)
                    } else if let nwPort = NWEndpoint.Port(rawValue: requestedPort) {
                        newListener = try NWListener(using: params, on: nwPort)
                    } else {
                        continuation.resume(throwing: LanServerError.invalidPort(requestedPort))
                        return
                    }
                } catch {
                    continuation.resume(throwing: LanServerError.listenerFailed(error.localizedDescription))
                    return
                }

                let box = StartContinuationBox(continuation)

                self.listener = newListener

                newListener.stateUpdateHandler = { [weak self, weak newListener] state in
                    guard let self, let activeListener = newListener, self.listener === activeListener else {
                        return
                    }
                    switch state {
                    case .ready:
                        let port = activeListener.port?.rawValue ?? requestedPort
                        self.boundPortValue = port
                        self.isRunningFlag = true
                        self.refreshBonjourAdvertisementLocked()
                        box.resume(.success(port))
                    case .failed(let error):
                        self.isRunningFlag = false
                        self.boundPortValue = 0
                        activeListener.cancel()
                        if self.listener === activeListener {
                            self.listener = nil
                        }
                        box.resume(.failure(LanServerError.listenerFailed(error.localizedDescription)))
                    case .cancelled:
                        self.isRunningFlag = false
                        self.boundPortValue = 0
                        box.resume(.failure(LanServerError.stopped))
                    default:
                        break
                    }
                }

                newListener.newConnectionHandler = { [weak self] connection in
                    self?.acceptConnectionLocked(connection)
                }

                newListener.start(queue: self.queue)
            }
        }
    }

    private func stopLocked() {
        isRunningFlag = false
        boundPortValue = 0

        for room in rooms.values {
            room.aiWorkItem?.cancel()
            room.aiWorkItem = nil
            room.gcWorkItem?.cancel()
            room.gcWorkItem = nil
        }
        rooms.removeAll()
        bindings.removeAll()

        for peer in peers.values {
            peer.isClosed = true
            peer.connection.stateUpdateHandler = nil
            peer.connection.cancel()
        }
        peers.removeAll()

        if let existing = listener {
            existing.stateUpdateHandler = nil
            existing.newConnectionHandler = nil
            existing.service = nil
            existing.cancel()
            listener = nil
        }
    }

    // MARK: Bonjour Advertisement (`_westeroscatan._tcp`)

    private func refreshBonjourAdvertisementLocked() {
        guard options.enableBonjour, let listener, isRunningFlag, boundPortValue > 0 else {
            return
        }

        // Advertise the primary joinable room (or active room) in Bonjour TXT record
        let primaryRoom = rooms.values
            .sorted { a, b in
                if a.status == .lobby && b.status != .lobby { return true }
                if a.status != .lobby && b.status == .lobby { return false }
                return a.createdAt < b.createdAt
            }
            .first

        guard let room = primaryRoom else {
            // Only broadcast on LAN when there is at least one active room
            listener.service = nil
            return
        }

        let filled = room.seats.filter { $0.playerId != nil }.count
        let hostName = room.seats.first(where: { $0.playerId == room.hostPlayerId })?.name ?? "Host"
        let primaryIp = LanAddressDiscovery.getLanIPv4Addresses().first ?? "127.0.0.1"

        var txt = NWTXTRecord()
        txt["app"] = "WesterosCatan"
        txt["v"] = "1"
        txt["room"] = room.roomCode
        txt["host"] = primaryIp
        txt["port"] = "\(boundPortValue)"
        txt["hostName"] = String(hostName.prefix(24))
        txt["seats"] = "\(filled)/\(room.maxPlayers)"
        txt["map"] = room.mapPreset.rawValue
        txt["status"] = room.status.rawValue

        let svcName = "\(options.serviceName) (\(room.roomCode))"
        listener.service = NWListener.Service(
            name: svcName,
            type: WesterosNetworkConstants.bonjourServiceType,
            domain: nil,
            txtRecord: txt
        )
    }

    // MARK: Connection Management & WebSocket Frame I/O

    private func acceptConnectionLocked(_ connection: NWConnection) {
        let peer = ClientPeer(connection: connection)
        peers[peer.id] = peer

        connection.stateUpdateHandler = { [weak self] state in
            guard let self else { return }
            switch state {
            case .ready:
                self.receiveNextMessageLocked(from: peer)
            case .failed, .cancelled:
                self.handlePeerDisconnectLocked(peerId: peer.id)
            default:
                break
            }
        }

        connection.start(queue: queue)
    }

    private func receiveNextMessageLocked(from peer: ClientPeer) {
        guard !peer.isClosed, peers[peer.id] != nil else { return }

        peer.connection.receiveMessage { [weak self] data, context, _, error in
            guard let self else { return }

            if let error {
                _ = error
                self.handlePeerDisconnectLocked(peerId: peer.id)
                return
            }

            if let wsMeta = context?.protocolMetadata(definition: NWProtocolWebSocket.definition)
                as? NWProtocolWebSocket.Metadata
            {
                switch wsMeta.opcode {
                case .close:
                    self.handlePeerDisconnectLocked(peerId: peer.id)
                    return
                case .text, .binary:
                    if let payload = data, !payload.isEmpty {
                        self.handleIncomingPayloadLocked(payload, from: peer)
                    }
                default:
                    break
                }
            } else if let payload = data, !payload.isEmpty {
                self.handleIncomingPayloadLocked(payload, from: peer)
            }

            if !peer.isClosed, self.peers[peer.id] != nil {
                self.receiveNextMessageLocked(from: peer)
            }
        }
    }

    private func handleIncomingPayloadLocked(_ data: Data, from peer: ClientPeer) {
        let msg: ClientMessage
        do {
            msg = try decoder.decode(ClientMessage.self, from: data)
        } catch {
            sendErrorLocked(
                to: peer,
                code: "INVALID_JSON",
                message: "Invalid ClientMessage JSON: \(error.localizedDescription)"
            )
            return
        }

        switch msg {
        case .ping:
            sendLocked(.pong, to: peer)
        case .createRoom(let playerName, let house, let maxSeats, let maxPlayers, let mapPreset, let setupMode):
            handleCreateRoomLocked(
                peer: peer,
                playerName: playerName,
                house: house,
                maxPlayersRaw: maxPlayers ?? maxSeats,
                mapPreset: mapPreset,
                setupMode: setupMode
            )
        case .joinRoom(let roomCode, let playerName, let house, let playerToken):
            handleJoinRoomLocked(
                peer: peer,
                roomCode: roomCode,
                playerName: playerName,
                house: house,
                playerToken: playerToken
            )
        case .reconnectRoom(let roomCode, let playerToken):
            handleReconnectRoomLocked(peer: peer, roomCode: roomCode, playerToken: playerToken)
        case .leaveRoom:
            detachPeerFromCurrentRoomLocked(peerId: peer.id, explicitLeave: true)
        case .selectHouse(let house):
            handleSelectHouseLocked(peer: peer, house: house)
        case .updateRoomSettings(let maxSeats, let maxPlayers, let mapPreset, let setupMode):
            handleUpdateRoomSettingsLocked(
                peer: peer,
                maxPlayersRaw: maxPlayers ?? maxSeats,
                mapPreset: mapPreset,
                setupMode: setupMode
            )
        case .addAi(let seatIndex, let house):
            handleAddAiLocked(peer: peer, requestedSeatIndex: seatIndex, requestedHouse: house)
        case .removeAi(let seatIndex):
            handleRemoveAiLocked(peer: peer, seatIndex: seatIndex)
        case .startGame:
            handleStartGameLocked(peer: peer)
        case .rematch(let setupMode, let mapPreset):
            handleRematchLocked(peer: peer, setupMode: setupMode, mapPreset: mapPreset)
        case .gameAction(let action):
            handleGameActionLocked(peer: peer, action: action)
        case .sendChat(let text):
            handleSendChatLocked(peer: peer, rawText: text)
        }
    }

    private func handlePeerDisconnectLocked(peerId: UUID) {
        if let peer = peers.removeValue(forKey: peerId) {
            peer.isClosed = true
            peer.connection.stateUpdateHandler = nil
            peer.connection.cancel()
        }

        guard let binding = bindings.removeValue(forKey: peerId),
              let room = rooms[binding.roomCode],
              let idx = room.seats.firstIndex(where: { $0.playerId == binding.playerId })
        else {
            return
        }

        // Ignore stale disconnect if seat already rebound to a newer peer
        guard room.seats[idx].peerId == peerId else { return }

        room.seats[idx].peerId = nil
        room.seats[idx].connected = false

        if var game = room.game,
           let gpIdx = game.players.firstIndex(where: { $0.id == binding.playerId })
        {
            game.players[gpIdx].connected = false
            room.game = game
        }

        broadcastLobbyStateLocked(room)
        if room.game != nil {
            broadcastGameStateLocked(room)
        }
        scheduleEmptyRoomGcIfNeededLocked(room)
        notifyRoomsChangedLocked()
    }

    // MARK: Room Lifecycle Handlers

    private func handleCreateRoomLocked(
        peer: ClientPeer,
        playerName: String,
        house: HouseId,
        maxPlayersRaw: Int?,
        mapPreset: MapPresetId?,
        setupMode: BoardSetupMode?
    ) {
        detachPeerFromCurrentRoomLocked(peerId: peer.id, explicitLeave: true)

        let maxPlayers = clampMaxPlayers(maxPlayersRaw ?? 4)
        let resolvedPreset = Self.resolveMapPreset(forPlayerCount: maxPlayers, requested: mapPreset)
        let resolvedSetup = setupMode ?? .balanced
        let cleanName = sanitizeDisplayName(playerName, fallback: "Westeros Host")

        let roomCode = generateUniqueRoomCodeLocked()
        let playerId = generateId(prefix: "p")
        let playerToken = generateId(prefix: "tok")

        var seats = (0..<maxPlayers).map { InternalSeat.empty($0) }
        seats[0] = InternalSeat(
            seatIndex: 0,
            playerId: playerId,
            playerToken: playerToken,
            name: cleanName,
            house: house,
            isAi: false,
            isHost: true,
            connected: true,
            peerId: peer.id
        )

        let room = InternalRoom(
            roomCode: roomCode,
            hostPlayerId: playerId,
            maxPlayers: maxPlayers,
            mapPreset: resolvedPreset,
            setupMode: resolvedSetup,
            seats: seats,
            createdAt: nowEpochMs()
        )

        rooms[roomCode] = room
        bindings[peer.id] = SeatBinding(roomCode: roomCode, playerId: playerId)

        sendLocked(
            .roomJoined(
                roomCode: roomCode,
                playerId: playerId,
                playerToken: playerToken,
                lobby: toPublicLobbyLocked(room),
                game: nil
            ),
            to: peer
        )
        refreshBonjourAdvertisementLocked()
        notifyRoomsChangedLocked()
    }

    private func handleJoinRoomLocked(
        peer: ClientPeer,
        roomCode rawCode: String,
        playerName: String,
        house: HouseId?,
        playerToken: String?
    ) {
        let code = rawCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard let room = rooms[code] else {
            sendErrorLocked(to: peer, code: "ROOM_NOT_FOUND", message: "Room '\(code)' was not found.")
            return
        }

        // Seamless token-based reconnect via join_room
        if let token = playerToken?.trimmingCharacters(in: .whitespacesAndNewlines), !token.isEmpty,
           let seatIdx = room.seats.firstIndex(where: { !$0.isAi && $0.playerToken == token }),
           room.seats[seatIdx].playerId != nil
        {
            attachPeerToExistingSeatLocked(peer: peer, room: room, seatIndex: seatIdx)
            return
        }

        guard room.status == .lobby else {
            sendErrorLocked(
                to: peer,
                code: "GAME_ALREADY_STARTED",
                message: "This match has already begun. Reconnect with your seat token to rejoin."
            )
            return
        }

        detachPeerFromCurrentRoomLocked(peerId: peer.id, explicitLeave: true)

        guard let openIdx = room.seats.firstIndex(where: { $0.playerId == nil }) else {
            sendErrorLocked(to: peer, code: "ROOM_FULL", message: "All seats in this room are filled.")
            return
        }

        let usedHouses = usedHousesLocked(in: room)
        let chosenHouse: HouseId = {
            if let req = house, !usedHouses.contains(req) { return req }
            return HouseId.allCases.first(where: { !usedHouses.contains($0) }) ?? .stark
        }()

        let playerId = generateId(prefix: "p")
        let token = generateId(prefix: "tok")
        let cleanName = sanitizeDisplayName(playerName, fallback: "Lord \(openIdx + 1)")

        room.seats[openIdx] = InternalSeat(
            seatIndex: openIdx,
            playerId: playerId,
            playerToken: token,
            name: cleanName,
            house: chosenHouse,
            isAi: false,
            isHost: false,
            connected: true,
            peerId: peer.id
        )

        cancelEmptyRoomGcLocked(room)
        bindings[peer.id] = SeatBinding(roomCode: room.roomCode, playerId: playerId)

        let lobby = toPublicLobbyLocked(room)
        sendLocked(
            .roomJoined(
                roomCode: room.roomCode,
                playerId: playerId,
                playerToken: token,
                lobby: lobby,
                game: nil
            ),
            to: peer
        )
        broadcastLobbyStateLocked(room, excludePlayerId: playerId)
        refreshBonjourAdvertisementLocked()
        notifyRoomsChangedLocked()
    }

    private func handleReconnectRoomLocked(
        peer: ClientPeer,
        roomCode rawCode: String,
        playerToken: String
    ) {
        let code = rawCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard let room = rooms[code] else {
            sendErrorLocked(to: peer, code: "ROOM_NOT_FOUND", message: "Room '\(code)' no longer exists.")
            return
        }

        guard let seatIdx = room.seats.firstIndex(where: {
            !$0.isAi && $0.playerToken != nil && $0.playerToken == playerToken
        }), room.seats[seatIdx].playerId != nil else {
            sendErrorLocked(to: peer, code: "INVALID_TOKEN", message: "Seat token is invalid or expired.")
            return
        }

        attachPeerToExistingSeatLocked(peer: peer, room: room, seatIndex: seatIdx)
    }

    private func attachPeerToExistingSeatLocked(
        peer: ClientPeer,
        room: InternalRoom,
        seatIndex: Int
    ) {
        guard let playerId = room.seats[seatIndex].playerId,
              let playerToken = room.seats[seatIndex].playerToken
        else { return }

        if let existingBinding = bindings[peer.id],
           (existingBinding.roomCode != room.roomCode || existingBinding.playerId != playerId)
        {
            detachPeerFromCurrentRoomLocked(peerId: peer.id, explicitLeave: true)
        }

        // Cleanly close any stale previous peer bound to this seat
        if let oldPeerId = room.seats[seatIndex].peerId, oldPeerId != peer.id {
            bindings.removeValue(forKey: oldPeerId)
            if let oldPeer = peers.removeValue(forKey: oldPeerId) {
                oldPeer.isClosed = true
                oldPeer.connection.stateUpdateHandler = nil
                oldPeer.connection.cancel()
            }
        }

        room.seats[seatIndex].peerId = peer.id
        room.seats[seatIndex].connected = true
        cancelEmptyRoomGcLocked(room)
        bindings[peer.id] = SeatBinding(roomCode: room.roomCode, playerId: playerId)

        if var game = room.game,
           let gpIdx = game.players.firstIndex(where: { $0.id == playerId })
        {
            game.players[gpIdx].connected = true
            room.game = game
        }

        let lobby = toPublicLobbyLocked(room)
        let sanitized = room.game.map { CatanEngine.sanitizeGameForPlayer($0, viewerPlayerId: playerId) }

        sendLocked(
            .roomJoined(
                roomCode: room.roomCode,
                playerId: playerId,
                playerToken: playerToken,
                lobby: lobby,
                game: sanitized
            ),
            to: peer
        )
        broadcastLobbyStateLocked(room, excludePlayerId: playerId)
        if room.game != nil {
            broadcastGameStateLocked(room, excludePlayerId: playerId)
        }
        notifyRoomsChangedLocked()
    }

    private func detachPeerFromCurrentRoomLocked(peerId: UUID, explicitLeave: Bool) {
        guard let binding = bindings.removeValue(forKey: peerId),
              let room = rooms[binding.roomCode],
              let idx = room.seats.firstIndex(where: { $0.playerId == binding.playerId })
        else { return }

        if room.seats[idx].peerId == peerId {
            room.seats[idx].peerId = nil
        }

        if room.status == .lobby && explicitLeave {
            let wasHost = room.seats[idx].isHost
            room.seats[idx] = InternalSeat.empty(idx)

            let remainingHumans = room.seats.indices.filter {
                room.seats[$0].playerId != nil && !room.seats[$0].isAi
            }
            if remainingHumans.isEmpty {
                destroyRoomLocked(room, reason: "All human players left the lobby.")
                return
            }

            if wasHost {
                let nextHostIdx =
                    remainingHumans.first(where: { room.seats[$0].connected }) ?? remainingHumans[0]
                room.seats[nextHostIdx].isHost = true
                room.hostPlayerId = room.seats[nextHostIdx].playerId!
            }

            broadcastLobbyStateLocked(room)
            refreshBonjourAdvertisementLocked()
            notifyRoomsChangedLocked()
            return
        }

        room.seats[idx].connected = false
        if var game = room.game,
           let gpIdx = game.players.firstIndex(where: { $0.id == binding.playerId })
        {
            game.players[gpIdx].connected = false
            room.game = game
        }

        broadcastLobbyStateLocked(room)
        if room.game != nil {
            broadcastGameStateLocked(room)
        }
        scheduleEmptyRoomGcIfNeededLocked(room)
        notifyRoomsChangedLocked()
    }

    // MARK: Lobby Settings & AI Lords

    private func handleSelectHouseLocked(peer: ClientPeer, house: HouseId) {
        guard let (room, seatIdx) = requireSeatedPeerLocked(peer) else { return }
        guard room.status == .lobby else {
            sendErrorLocked(to: peer, code: "GAME_ALREADY_STARTED", message: "Cannot change House after match start.")
            return
        }

        let playerId = room.seats[seatIdx].playerId
        let taken = room.seats.contains { $0.playerId != nil && $0.playerId != playerId && $0.house == house }
        if taken {
            sendErrorLocked(to: peer, code: "HOUSE_TAKEN", message: "That Great House is already sworn to another lord.")
            return
        }

        room.seats[seatIdx].house = house
        broadcastLobbyStateLocked(room)
    }

    private func handleUpdateRoomSettingsLocked(
        peer: ClientPeer,
        maxPlayersRaw: Int?,
        mapPreset: MapPresetId?,
        setupMode: BoardSetupMode?
    ) {
        guard let (room, _) = requireHostPeerLocked(peer) else { return }
        guard room.status == .lobby else {
            sendErrorLocked(to: peer, code: "GAME_ALREADY_STARTED", message: "Cannot change settings mid-match.")
            return
        }

        let nextMax = maxPlayersRaw.map(clampMaxPlayers) ?? room.maxPlayers
        if nextMax < room.maxPlayers {
            let humanSeats = room.seats.filter { $0.playerId != nil && !$0.isAi }
            if humanSeats.count > nextMax {
                sendErrorLocked(
                    to: peer,
                    code: "SEATS_OCCUPIED",
                    message: "Cannot reduce seats to \(nextMax) while \(humanSeats.count) human players are seated."
                )
                return
            }
            let aiSeats = room.seats.filter { $0.playerId != nil && $0.isAi }
            let kept = humanSeats + Array(aiSeats.prefix(max(0, nextMax - humanSeats.count)))
            room.seats = (0..<nextMax).map { idx in
                if idx < kept.count {
                    var seat = kept[idx]
                    seat.seatIndex = idx
                    return seat
                }
                return InternalSeat.empty(idx)
            }
        } else if nextMax > room.maxPlayers {
            for idx in room.maxPlayers..<nextMax {
                room.seats.append(InternalSeat.empty(idx))
            }
        }

        let countChanged = nextMax != room.maxPlayers
        room.maxPlayers = nextMax

        if let mapPreset {
            room.mapPreset = Self.resolveMapPreset(forPlayerCount: nextMax, requested: mapPreset)
        } else if countChanged {
            room.mapPreset = MapPresetId.defaultPreset(forPlayerCount: nextMax)
        }

        if let setupMode {
            room.setupMode = setupMode
        }

        broadcastLobbyStateLocked(room)
        refreshBonjourAdvertisementLocked()
        notifyRoomsChangedLocked()
    }

    private func handleAddAiLocked(peer: ClientPeer, requestedSeatIndex: Int?, requestedHouse: HouseId?) {
        guard let (room, _) = requireHostPeerLocked(peer) else { return }
        guard room.status == .lobby else {
            sendErrorLocked(to: peer, code: "GAME_ALREADY_STARTED", message: "Cannot add AI Lords after match start.")
            return
        }

        let targetIdx: Int?
        if let idx = requestedSeatIndex,
           room.seats.indices.contains(idx),
           room.seats[idx].playerId == nil
        {
            targetIdx = idx
        } else {
            targetIdx = room.seats.firstIndex(where: { $0.playerId == nil })
        }

        guard let idx = targetIdx else {
            sendErrorLocked(to: peer, code: "ROOM_FULL", message: "No open seats remaining for an AI Lord.")
            return
        }

        let used = usedHousesLocked(in: room)
        let house: HouseId = {
            if let req = requestedHouse, !used.contains(req) { return req }
            return HouseId.allCases.first(where: { !used.contains($0) }) ?? .stark
        }()

        room.seats[idx] = InternalSeat(
            seatIndex: idx,
            playerId: generateId(prefix: "ai"),
            playerToken: nil,
            name: GotLore.house(house).aiLordNameZh,
            house: house,
            isAi: true,
            isHost: false,
            connected: true,
            peerId: nil
        )

        broadcastLobbyStateLocked(room)
        refreshBonjourAdvertisementLocked()
        notifyRoomsChangedLocked()
    }

    private func handleRemoveAiLocked(peer: ClientPeer, seatIndex: Int) {
        guard let (room, _) = requireHostPeerLocked(peer) else { return }
        guard room.status == .lobby else {
            sendErrorLocked(to: peer, code: "GAME_ALREADY_STARTED", message: "Cannot remove AI Lords after match start.")
            return
        }
        guard room.seats.indices.contains(seatIndex) else {
            sendErrorLocked(to: peer, code: "INVALID_SEAT", message: "Invalid seat index.")
            return
        }
        guard room.seats[seatIndex].playerId != nil && room.seats[seatIndex].isAi else {
            sendErrorLocked(to: peer, code: "NOT_AN_AI_SEAT", message: "Selected seat does not contain an AI Lord.")
            return
        }

        room.seats[seatIndex] = InternalSeat.empty(seatIndex)
        broadcastLobbyStateLocked(room)
        refreshBonjourAdvertisementLocked()
        notifyRoomsChangedLocked()
    }

    // MARK: Match Start, Rematch & Authoritative Action Dispatch

    private func handleStartGameLocked(peer: ClientPeer) {
        guard let (room, _) = requireHostPeerLocked(peer) else { return }
        guard room.status == .lobby else {
            sendErrorLocked(to: peer, code: "GAME_ALREADY_STARTED", message: "Match has already started.")
            return
        }

        let filled = room.seats.filter { $0.playerId != nil }
        guard filled.count >= 2 else {
            sendErrorLocked(
                to: peer,
                code: "NOT_ENOUGH_PLAYERS",
                message: "At least 2 players (or AI Great House Lords) are required to start."
            )
            return
        }

        launchMatchLocked(room: room, setupMode: room.setupMode, mapPreset: room.mapPreset)
    }

    private func handleRematchLocked(peer: ClientPeer, setupMode: BoardSetupMode?, mapPreset: MapPresetId?) {
        guard let (room, _) = requireHostPeerLocked(peer) else { return }
        if room.status == .lobby {
            handleStartGameLocked(peer: peer)
            return
        }

        let filledCount = room.seats.filter { $0.playerId != nil }.count
        let nextSetup = setupMode ?? room.setupMode
        let nextMap = mapPreset.map { Self.resolveMapPreset(forPlayerCount: filledCount, requested: $0) } ?? room.mapPreset
        launchMatchLocked(room: room, setupMode: nextSetup, mapPreset: nextMap)
    }

    private func launchMatchLocked(
        room: InternalRoom,
        setupMode: BoardSetupMode,
        mapPreset: MapPresetId
    ) {
        clearAiWorkItemLocked(room)

        let filledSeats = room.seats.filter { $0.playerId != nil }
        let resolvedPreset = Self.resolveMapPreset(forPlayerCount: filledSeats.count, requested: mapPreset)
        room.setupMode = setupMode
        room.mapPreset = resolvedPreset
        room.status = .inGame

        matchCounter &+= 1
        let seed: UInt64 = options.deterministicSeed.map { $0 &+ matchCounter }
            ?? UInt64.random(in: 1...UInt64(Int32.max))

        let playerInputs = filledSeats.enumerated().map { idx, seat in
            let assignedHouse = seat.house ?? HouseId.allCases[idx % HouseId.allCases.count]
            return CreateGamePlayerInput(
                id: seat.playerId!,
                name: seat.name ?? GotLore.house(assignedHouse).aiLordNameZh,
                house: assignedHouse,
                isAi: seat.isAi,
                connected: seat.isAi ? true : seat.connected,
                seatIndex: idx
            )
        }

        do {
            let game = try CatanEngine.createInitialGameState(
                roomCode: room.roomCode,
                players: playerInputs,
                setupMode: setupMode,
                mapPreset: resolvedPreset,
                maxPlayers: clampMaxPlayers(filledSeats.count),
                seed: seed,
                now: nowEpochMs()
            )
            room.game = game
            broadcastGameStateLocked(room, includeLobby: true)
            refreshBonjourAdvertisementLocked()
            notifyRoomsChangedLocked()
            scheduleAiTurnIfNeededLocked(room)
        } catch {
            room.status = .lobby
            if let hostPeer = room.seats.first(where: { $0.playerId == room.hostPlayerId })?.peerId.flatMap({ peers[$0] }) {
                sendErrorLocked(to: hostPeer, code: "START_FAILED", message: error.localizedDescription)
            }
        }
    }

    private func handleGameActionLocked(peer: ClientPeer, action: ClientAction) {
        guard let (room, seatIdx) = requireSeatedPeerLocked(peer) else { return }
        guard let currentGame = room.game, room.status != .lobby else {
            sendErrorLocked(to: peer, code: "GAME_NOT_STARTED", message: "The match has not started yet.")
            return
        }
        guard let actorId = room.seats[seatIdx].playerId else { return }

        let result = CatanEngine.validateAndApplyAction(
            currentGame,
            actorPlayerId: actorId,
            action: action,
            now: nowEpochMs()
        )

        guard result.ok else {
            sendErrorLocked(
                to: peer,
                code: result.errorCode ?? "genericError",
                message: result.errorMessage ?? "Invalid move."
            )
            return
        }

        let wasFinished = room.status == .finished
        room.game = result.state
        if result.state.phase == .finished {
            room.status = .finished
            clearAiWorkItemLocked(room)
        }

        if let diceRoll = result.diceRoll {
            broadcastLocked(
                .diceRolled(roll: diceRoll, producingHexIds: result.producingHexIds),
                in: room
            )
        }

        let includeLobby = !wasFinished && room.status == .finished
        broadcastGameStateLocked(room, includeLobby: includeLobby)

        if includeLobby {
            refreshBonjourAdvertisementLocked()
            notifyRoomsChangedLocked()
        }

        if result.state.phase != .finished {
            scheduleAiTurnIfNeededLocked(room)
        }
    }

    // MARK: Paced AI Turn Scheduler

    private func scheduleAiTurnIfNeededLocked(_ room: InternalRoom) {
        guard isRunningFlag,
              let game = room.game,
              game.phase != .finished,
              CatanAI.getNextAiActorId(game) != nil
        else {
            clearAiWorkItemLocked(room)
            return
        }

        if room.aiWorkItem != nil {
            return
        }

        let minDelay = max(0, options.aiStepDelayMs.lowerBound)
        let maxDelay = max(minDelay, options.aiStepDelayMs.upperBound)
        let delayMs = minDelay == maxDelay ? minDelay : Int.random(in: minDelay...maxDelay)

        let workItem = DispatchWorkItem { [weak self, weak room] in
            guard let self, let room else { return }
            room.aiWorkItem = nil
            self.executeAiStepLocked(room)
        }
        room.aiWorkItem = workItem
        queue.asyncAfter(deadline: .now() + .milliseconds(delayMs), execute: workItem)
    }

    private func executeAiStepLocked(_ room: InternalRoom) {
        guard isRunningFlag,
              let game = room.game,
              game.phase != .finished,
              let aiId = CatanAI.getNextAiActorId(game)
        else {
            return
        }

        guard let chosen = CatanAI.chooseAiAction(game, aiPlayerId: aiId) else {
            return
        }

        var result = CatanEngine.validateAndApplyAction(
            game,
            actorPlayerId: aiId,
            action: chosen,
            now: nowEpochMs()
        )

        // Defensive fallback so an AI seat can never stall a multiplayer match
        if !result.ok {
            if game.subPhase == .specialBuild {
                result = CatanEngine.validateAndApplyAction(
                    game,
                    actorPlayerId: aiId,
                    action: .endSpecialBuild,
                    now: nowEpochMs()
                )
            } else if game.subPhase == .mainActions {
                result = CatanEngine.validateAndApplyAction(
                    game,
                    actorPlayerId: aiId,
                    action: .endTurn,
                    now: nowEpochMs()
                )
            }
        }

        guard result.ok else { return }

        let wasFinished = room.status == .finished
        room.game = result.state
        if result.state.phase == .finished {
            room.status = .finished
            clearAiWorkItemLocked(room)
        }

        if let diceRoll = result.diceRoll {
            broadcastLocked(
                .diceRolled(roll: diceRoll, producingHexIds: result.producingHexIds),
                in: room
            )
        }

        let includeLobby = !wasFinished && room.status == .finished
        broadcastGameStateLocked(room, includeLobby: includeLobby)

        if includeLobby {
            refreshBonjourAdvertisementLocked()
            notifyRoomsChangedLocked()
        }

        if result.state.phase != .finished {
            scheduleAiTurnIfNeededLocked(room)
        }
    }

    // MARK: Live Ravens Scroll Chat

    private func handleSendChatLocked(peer: ClientPeer, rawText: String) {
        guard let (room, seatIdx) = requireSeatedPeerLocked(peer),
              let playerId = room.seats[seatIdx].playerId
        else { return }

        let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        let clipped = String(trimmed.prefix(Self.maxChatLen))

        let message = ChatMessage(
            id: generateId(prefix: "msg"),
            senderId: playerId,
            senderName: room.seats[seatIdx].name ?? "Lord",
            house: room.seats[seatIdx].house,
            text: clipped,
            timestamp: nowEpochMs()
        )

        room.chat.append(message)
        if room.chat.count > Self.maxChatHistory {
            room.chat.removeFirst(room.chat.count - Self.maxChatHistory)
        }

        broadcastLocked(.chatMessage(message: message), in: room)
    }

    // MARK: Projection, Broadcast & Room Helpers

    private func requireSeatedPeerLocked(_ peer: ClientPeer) -> (InternalRoom, Int)? {
        guard let binding = bindings[peer.id] else {
            sendErrorLocked(to: peer, code: "NOT_IN_ROOM", message: "You are not currently in a room.")
            return nil
        }
        guard let room = rooms[binding.roomCode] else {
            bindings.removeValue(forKey: peer.id)
            sendErrorLocked(to: peer, code: "ROOM_NOT_FOUND", message: "Room no longer exists.")
            return nil
        }
        guard let seatIdx = room.seats.firstIndex(where: { $0.playerId == binding.playerId }) else {
            bindings.removeValue(forKey: peer.id)
            sendErrorLocked(to: peer, code: "NOT_IN_ROOM", message: "Seat not found in room.")
            return nil
        }
        return (room, seatIdx)
    }

    private func requireHostPeerLocked(_ peer: ClientPeer) -> (InternalRoom, Int)? {
        guard let (room, seatIdx) = requireSeatedPeerLocked(peer) else { return nil }
        guard room.seats[seatIdx].playerId == room.hostPlayerId else {
            sendErrorLocked(to: peer, code: "HOST_ONLY", message: "Only the room host can perform this action.")
            return nil
        }
        return (room, seatIdx)
    }

    private func toPublicLobbyLocked(_ room: InternalRoom) -> RoomLobbyState {
        let publicSeats = room.seats.map { seat in
            RoomSeat(
                seatIndex: seat.seatIndex,
                playerId: seat.playerId,
                name: seat.name,
                house: seat.house,
                isAi: seat.isAi,
                isHost: seat.isHost,
                connected: seat.connected
            )
        }
        return RoomLobbyState(
            roomCode: room.roomCode,
            hostPlayerId: room.hostPlayerId,
            maxSeats: room.maxPlayers,
            maxPlayers: room.maxPlayers,
            mapPreset: room.mapPreset,
            setupMode: room.setupMode,
            status: room.status,
            seats: publicSeats,
            chat: room.chat,
            createdAt: room.createdAt
        )
    }

    private func makePublicRoomSummariesLocked() -> [PublicRoomSummary] {
        var summaries: [PublicRoomSummary] = []
        for room in rooms.values {
            let filled = room.seats.filter { $0.playerId != nil }
            let humans = filled.filter { !$0.isAi }
            let ais = filled.filter { $0.isAi }
            if room.status == .lobby && humans.allSatisfy({ !$0.connected }) {
                continue
            }
            let hostName = room.seats.first(where: { $0.playerId == room.hostPlayerId })?.name
                ?? humans.first?.name
                ?? "Host"
            summaries.append(
                PublicRoomSummary(
                    roomCode: room.roomCode,
                    hostName: hostName,
                    maxSeats: room.maxPlayers,
                    maxPlayers: room.maxPlayers,
                    mapPreset: room.mapPreset,
                    filledSeats: filled.count,
                    humanCount: humans.count,
                    aiCount: ais.count,
                    setupMode: room.setupMode,
                    status: room.status
                )
            )
        }
        return summaries.sorted { a, b in
            if a.status == .lobby && b.status != .lobby { return true }
            if a.status != .lobby && b.status == .lobby { return false }
            return a.roomCode < b.roomCode
        }
    }

    private func notifyRoomsChangedLocked() {
        guard let callback = onRoomsChanged else { return }
        let snapshot = makePublicRoomSummariesLocked()
        DispatchQueue.main.async {
            callback(snapshot)
        }
    }

    private func broadcastLobbyStateLocked(_ room: InternalRoom, excludePlayerId: String? = nil) {
        let lobby = toPublicLobbyLocked(room)
        for seat in room.seats {
            guard let pid = seat.playerId,
                  pid != excludePlayerId,
                  let peerId = seat.peerId,
                  let peer = peers[peerId]
            else { continue }
            sendLocked(.lobbyState(lobby: lobby), to: peer)
        }
    }

    private func broadcastGameStateLocked(
        _ room: InternalRoom,
        excludePlayerId: String? = nil,
        includeLobby: Bool = false
    ) {
        guard let game = room.game else { return }
        let lobby = includeLobby ? toPublicLobbyLocked(room) : nil
        for seat in room.seats {
            guard let pid = seat.playerId,
                  pid != excludePlayerId,
                  let peerId = seat.peerId,
                  let peer = peers[peerId]
            else { continue }
            let sanitized = CatanEngine.sanitizeGameForPlayer(game, viewerPlayerId: pid)
            sendLocked(.gameState(game: sanitized, lobby: lobby), to: peer)
        }
    }

    private func broadcastLocked(_ message: ServerMessage, in room: InternalRoom) {
        for seat in room.seats {
            guard let peerId = seat.peerId, let peer = peers[peerId] else { continue }
            sendLocked(message, to: peer)
        }
    }

    private func sendErrorLocked(to peer: ClientPeer, code: String, message: String) {
        sendLocked(.error(code: code, message: message), to: peer)
    }

    private func sendLocked(_ message: ServerMessage, to peer: ClientPeer) {
        guard !peer.isClosed else { return }
        guard let data = try? encoder.encode(message) else { return }
        let metadata = NWProtocolWebSocket.Metadata(opcode: .text)
        let context = NWConnection.ContentContext(identifier: "ws-text", metadata: [metadata])
        peer.connection.send(
            content: data,
            contentContext: context,
            isComplete: true,
            completion: .contentProcessed { [weak self, peerId = peer.id] error in
                if error != nil {
                    self?.handlePeerDisconnectLocked(peerId: peerId)
                }
            }
        )
    }

    private func usedHousesLocked(in room: InternalRoom) -> Set<HouseId> {
        Set(room.seats.compactMap { $0.playerId != nil ? $0.house : nil })
    }

    private func generateUniqueRoomCodeLocked() -> String {
        for word in Self.westerosRoomWords.shuffled() where rooms[word] == nil {
            return word
        }
        for _ in 0..<200 {
            let code = String((0..<4).map { _ in Self.fallbackAlphabet.randomElement()! })
            if rooms[code] == nil { return code }
        }
        return String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(4)).uppercased()
    }

    private func generateId(prefix: String) -> String {
        var bytes = [UInt8](repeating: 0, count: 8)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        if status == errSecSuccess {
            let hex = bytes.map { String(format: "%02x", $0) }.joined()
            return "\(prefix)_\(hex)"
        }
        return "\(prefix)_\(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16).lowercased())"
    }

    private func clearAiWorkItemLocked(_ room: InternalRoom) {
        room.aiWorkItem?.cancel()
        room.aiWorkItem = nil
    }

    private func cancelEmptyRoomGcLocked(_ room: InternalRoom) {
        room.gcWorkItem?.cancel()
        room.gcWorkItem = nil
    }

    private func scheduleEmptyRoomGcIfNeededLocked(_ room: InternalRoom) {
        let anyConnectedHuman = room.seats.contains { $0.playerId != nil && !$0.isAi && $0.connected }
        if anyConnectedHuman {
            cancelEmptyRoomGcLocked(room)
            return
        }
        guard room.gcWorkItem == nil else { return }

        let workItem = DispatchWorkItem { [weak self, weak room] in
            guard let self, let room else { return }
            room.gcWorkItem = nil
            let stillEmpty = !room.seats.contains { $0.playerId != nil && !$0.isAi && $0.connected }
            if stillEmpty {
                self.destroyRoomLocked(room, reason: "Room expired due to inactivity.")
            }
        }
        room.gcWorkItem = workItem
        queue.asyncAfter(deadline: .now() + options.emptyRoomGcSeconds, execute: workItem)
    }

    private func destroyRoomLocked(_ room: InternalRoom, reason: String) {
        clearAiWorkItemLocked(room)
        cancelEmptyRoomGcLocked(room)

        for seat in room.seats {
            guard let peerId = seat.peerId else { continue }
            bindings.removeValue(forKey: peerId)
            if let peer = peers[peerId] {
                sendLocked(.roomClosed(reason: reason), to: peer)
            }
        }

        rooms.removeValue(forKey: room.roomCode)
        refreshBonjourAdvertisementLocked()
        notifyRoomsChangedLocked()
    }

    private func clampMaxPlayers(_ value: Int) -> Int {
        min(8, max(3, value))
    }

    private func sanitizeDisplayName(_ raw: String, fallback: String) -> String {
        let collapsed = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .split(whereSeparator: \.isWhitespace)
            .joined(separator: " ")
        guard !collapsed.isEmpty else { return fallback }
        return String(collapsed.prefix(Self.maxPlayerNameLen))
    }

    private func nowEpochMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    public static func resolveMapPreset(
        forPlayerCount count: Int,
        requested: MapPresetId?
    ) -> MapPresetId {
        let minimum = MapPresetId.defaultPreset(forPlayerCount: count)
        guard let requested else { return minimum }
        return presetRank(requested) >= presetRank(minimum) ? requested : minimum
    }

    private static func presetRank(_ preset: MapPresetId) -> Int {
        switch preset {
        case .standard19: return 0
        case .extended30: return 1
        case .grand37: return 2
        }
    }
}
