import Cocoa
import Darwin
import Foundation
import WebKit

// MARK: - Server Info DTO

struct ServerInfoResponse: Decodable {
    let ok: Bool
    let port: Int?
    let lanUrls: [String]?
    let localUrl: String?
    let activeRooms: Int?
}

enum ServerBootError: LocalizedError {
    case serverEntryNotFound(searched: [String])
    case nodeBinaryNotFound
    case startupTimedOut(port: Int, logs: String)

    var errorDescription: String? {
        switch self {
        case .serverEntryNotFound(let searched):
            return "找不到內建的多人遊戲伺服器檔案 (dist-server/server/index.js)。\nSearched:\n" + searched.joined(separator: "\n")
        case .nodeBinaryNotFound:
            return "找不到 Node.js 執行環境 (node)。請安裝 Node.js 20+（例如：brew install node）。"
        case .startupTimedOut(let port, let logs):
            let tail = logs.isEmpty ? "(no stderr/stdout output)" : logs
            return "本地多人連線伺服器於連接埠 \(port) 啟動逾時。\n\n最近日誌：\n\(tail)"
        }
    }
}

// MARK: - Embedded / Local Multiplayer Server Supervisor

final class ServerSupervisor {
    static let shared = ServerSupervisor()

    private let lock = NSLock()
    private var serverProcess: Process?
    private var keepAliveStdinPipe: Pipe?
    private var stdoutPipe: Pipe?
    private var stderrPipe: Pipe?
    private var isManagedByThisApp = false
    private var isShuttingDown = false
    private var logLines: [String] = []

    private(set) var activePort: Int = Int(ProcessInfo.processInfo.environment["PORT"] ?? "3456") ?? 3456
    private(set) var latestServerInfo: ServerInfoResponse?
    private(set) var activeAppRootPath: String = ""

    var baseURL: URL {
        URL(string: "http://127.0.0.1:\(activePort)")!
    }

    var isManagedProcessRunning: Bool {
        lock.lock()
        defer { lock.unlock() }
        return isManagedByThisApp && (serverProcess?.isRunning == true)
    }

    var recentLogs: String {
        lock.lock()
        defer { lock.unlock() }
        return logLines.suffix(40).joined(separator: "\n")
    }

    private func appendLog(_ text: String) {
        let lines = text
            .split(whereSeparator: \.isNewline)
            .map(String.init)
            .filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
        guard !lines.isEmpty else { return }
        lock.lock()
        logLines.append(contentsOf: lines)
        if logLines.count > 120 {
            logLines.removeFirst(logLines.count - 120)
        }
        lock.unlock()
    }

    /// Locates bundled `Contents/Resources/app` first, then falls back to workspace root.
    private func locateAppRoot() -> Result<URL, ServerBootError> {
        let fm = FileManager.default
        var candidates: [URL] = []

        if let resURL = Bundle.main.resourceURL {
            candidates.append(resURL.appendingPathComponent("app", isDirectory: true))
        }
        let bundleParent = Bundle.main.bundleURL.deletingLastPathComponent()
        candidates.append(bundleParent)
        candidates.append(URL(fileURLWithPath: fm.currentDirectoryPath, isDirectory: true))

        var searchedPaths: [String] = []
        for dir in candidates {
            let serverEntry = dir.appendingPathComponent("dist-server/server/index.js")
            searchedPaths.append(serverEntry.path)
            if fm.fileExists(atPath: serverEntry.path) {
                return .success(dir)
            }
        }
        return .failure(.serverEntryNotFound(searched: searchedPaths))
    }

    /// Finds Node.js executable reliably even when launched from Finder/Dock with minimal PATH.
    private func locateNodeExecutable() -> (executableURL: URL, preArgs: [String])? {
        let fm = FileManager.default
        var directCandidates: [String] = []

        if let customNode = ProcessInfo.processInfo.environment["NODE_BINARY"], !customNode.isEmpty {
            directCandidates.append(customNode)
        }

        directCandidates.append(contentsOf: [
            "/opt/homebrew/opt/node@22/bin/node",
            "/opt/homebrew/opt/node@20/bin/node",
            "/opt/homebrew/bin/node",
            "/usr/local/opt/node@22/bin/node",
            "/usr/local/opt/node@20/bin/node",
            "/usr/local/bin/node",
            "/opt/local/bin/node"
        ])

        // Check ~/.nvm/versions/node/*/bin/node (newest version first)
        let home = fm.homeDirectoryForCurrentUser.path
        let nvmRoot = "\(home)/.nvm/versions/node"
        if let versions = try? fm.contentsOfDirectory(atPath: nvmRoot) {
            for ver in versions.sorted().reversed() {
                directCandidates.append("\(nvmRoot)/\(ver)/bin/node")
            }
        }

        // Check fnm installations
        let fnmRoot = "\(home)/Library/Application Support/fnm/node-versions"
        if let versions = try? fm.contentsOfDirectory(atPath: fnmRoot) {
            for ver in versions.sorted().reversed() {
                directCandidates.append("\(fnmRoot)/\(ver)/installation/bin/node")
            }
        }

        for path in directCandidates {
            if fm.isExecutableFile(atPath: path) {
                return (URL(fileURLWithPath: path), [])
            }
        }

        // Fallback to /usr/bin/env node if available on PATH
        let envPath = "/usr/bin/env"
        if fm.isExecutableFile(atPath: envPath) {
            let probe = Process()
            probe.executableURL = URL(fileURLWithPath: envPath)
            probe.arguments = ["node", "-v"]
            var env = ProcessInfo.processInfo.environment
            let extraPath = "/opt/homebrew/opt/node@20/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
            env["PATH"] = extraPath + ":" + (env["PATH"] ?? "")
            probe.environment = env
            probe.standardOutput = Pipe()
            probe.standardError = Pipe()
            if (try? probe.run()) != nil {
                probe.waitUntilExit()
                if probe.terminationStatus == 0 {
                    return (URL(fileURLWithPath: envPath), ["node"])
                }
            }
        }
        return nil
    }

    /// Checks whether a TCP port on 127.0.0.1 is currently unbound and free to listen on.
    private func isPortAvailable(_ port: Int) -> Bool {
        let sock = socket(AF_INET, SOCK_STREAM, 0)
        guard sock >= 0 else { return false }
        defer { close(sock) }

        var reuse: Int32 = 1
        setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, &reuse, socklen_t(MemoryLayout<Int32>.size))

        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = in_port_t(UInt16(port).bigEndian)
        addr.sin_addr.s_addr = inet_addr("127.0.0.1")

        let bindResult = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                Darwin.bind(sock, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        return bindResult == 0
    }

    func fetchServerInfo(port: Int, timeout: TimeInterval = 0.65, completion: @escaping (ServerInfoResponse?) -> Void) {
        guard let url = URL(string: "http://127.0.0.1:\(port)/api/server-info") else {
            completion(nil)
            return
        }
        var req = URLRequest(url: url)
        req.timeoutInterval = timeout
        req.cachePolicy = .reloadIgnoringLocalCacheData

        URLSession.shared.dataTask(with: req) { data, response, error in
            guard error == nil,
                  let http = response as? HTTPURLResponse,
                  http.statusCode == 200,
                  let data = data,
                  let decoded = try? JSONDecoder().decode(ServerInfoResponse.self, from: data),
                  decoded.ok else {
                completion(nil)
                return
            }
            completion(decoded)
        }.resume()
    }

    func ensureServerRunning(completion: @escaping (Result<URL, Error>) -> Void) {
        let preferredPort = activePort

        // 1. Check if Westeros Catan server is already running on preferredPort (e.g. 3456)
        fetchServerInfo(port: preferredPort, timeout: 0.55) { [weak self] existingInfo in
            guard let self = self else { return }
            if let info = existingInfo {
                self.latestServerInfo = info
                self.activePort = preferredPort
                DispatchQueue.main.async {
                    completion(.success(self.baseURL))
                }
                return
            }
            self.spawnManagedServer(preferredPort: preferredPort, completion: completion)
        }
    }

    private func spawnManagedServer(preferredPort: Int, completion: @escaping (Result<URL, Error>) -> Void) {
        let appRoot: URL
        switch locateAppRoot() {
        case .success(let dir):
            appRoot = dir
        case .failure(let err):
            DispatchQueue.main.async { completion(.failure(err)) }
            return
        }

        guard let nodeSpec = locateNodeExecutable() else {
            DispatchQueue.main.async { completion(.failure(ServerBootError.nodeBinaryNotFound)) }
            return
        }

        // Prefer 3456; only pick fallback port 3457..3465 if an unrelated service occupies 3456
        var chosenPort = preferredPort
        if !isPortAvailable(preferredPort) {
            for candidate in (preferredPort + 1)...(preferredPort + 9) where isPortAvailable(candidate) {
                chosenPort = candidate
                break
            }
        }
        self.activePort = chosenPort
        self.activeAppRootPath = appRoot.path

        let proc = Process()
        proc.executableURL = nodeSpec.executableURL
        proc.currentDirectoryURL = appRoot

        let serverEntryPath = appRoot.appendingPathComponent("dist-server/server/index.js").path
        // Lifecycle guard: if parent Mac app exits for ANY reason (even SIGKILL), EOF on stdin exits child Node cleanly!
        let stdinGuardModule = "data:text/javascript,process.stdin.resume();process.stdin.on('end',()=>process.exit(0));"
        proc.arguments = nodeSpec.preArgs + ["--import", stdinGuardModule, serverEntryPath]

        var env = ProcessInfo.processInfo.environment
        let extraPath = "/opt/homebrew/opt/node@22/bin:/opt/homebrew/opt/node@20/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        env["PATH"] = extraPath + ":" + (env["PATH"] ?? "")
        env["PORT"] = "\(chosenPort)"
        env["NODE_ENV"] = "production"
        proc.environment = env

        let stdinPipe = Pipe()
        let outPipe = Pipe()
        let errPipe = Pipe()
        proc.standardInput = stdinPipe
        proc.standardOutput = outPipe
        proc.standardError = errPipe

        outPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty {
                handle.readabilityHandler = nil
                return
            }
            if let str = String(data: data, encoding: .utf8) {
                self?.appendLog(str)
            }
        }

        errPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty {
                handle.readabilityHandler = nil
                return
            }
            if let str = String(data: data, encoding: .utf8) {
                self?.appendLog("[stderr] " + str)
            }
        }

        do {
            try proc.run()
        } catch {
            DispatchQueue.main.async { completion(.failure(error)) }
            return
        }

        lock.lock()
        self.serverProcess = proc
        self.keepAliveStdinPipe = stdinPipe
        self.stdoutPipe = outPipe
        self.stderrPipe = errPipe
        self.isManagedByThisApp = true
        lock.unlock()

        pollUntilHealthy(port: chosenPort, remainingAttempts: 55, completion: completion)
    }

    private func pollUntilHealthy(port: Int, remainingAttempts: Int, completion: @escaping (Result<URL, Error>) -> Void) {
        fetchServerInfo(port: port, timeout: 0.45) { [weak self] info in
            guard let self = self else { return }
            if let info = info {
                self.latestServerInfo = info
                DispatchQueue.main.async {
                    completion(.success(self.baseURL))
                }
                return
            }

            if remainingAttempts <= 1 || (self.serverProcess?.isRunning == false) {
                let err = ServerBootError.startupTimedOut(port: port, logs: self.recentLogs)
                DispatchQueue.main.async {
                    completion(.failure(err))
                }
                return
            }

            DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + 0.11) {
                self.pollUntilHealthy(port: port, remainingAttempts: remainingAttempts - 1, completion: completion)
            }
        }
    }

    /// Synchronously & deterministically stops the managed Node child process (never kills external servers).
    func stopManagedServerSync() {
        lock.lock()
        if isShuttingDown || !isManagedByThisApp {
            lock.unlock()
            return
        }
        isShuttingDown = true
        let proc = serverProcess
        let stdinPipe = keepAliveStdinPipe
        let outPipe = stdoutPipe
        let errPipe = stderrPipe
        serverProcess = nil
        keepAliveStdinPipe = nil
        stdoutPipe = nil
        stderrPipe = nil
        isManagedByThisApp = false
        lock.unlock()

        outPipe?.fileHandleForReading.readabilityHandler = nil
        errPipe?.fileHandleForReading.readabilityHandler = nil

        // Closing write end delivers instant EOF to Node's stdin guard
        try? stdinPipe?.fileHandleForWriting.close()

        guard let proc = proc, proc.isRunning else { return }
        let pid = proc.processIdentifier
        proc.terminate()

        // Wait up to 450ms for clean exit, then force SIGKILL if needed
        for _ in 0..<18 {
            if !proc.isRunning { return }
            usleep(25_000)
        }
        if proc.isRunning && pid > 0 {
            kill(pid, SIGKILL)
        }
    }
}

// MARK: - Weak Script Message Handler Wrapper (Prevents WKUserContentController Retain Cycles)

final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

// MARK: - Native Obsidian Boot Splash Overlay (Zero White Flash)

final class BootSplashView: NSView {
    private let statusLabel = NSTextField(labelWithString: "正在點燃學城星盤與七大王國連線伺服器…")
    private let spinner = NSProgressIndicator()

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = NSColor(srgbRed: 0.043, green: 0.055, blue: 0.082, alpha: 1.0).cgColor

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false

        let iconView = NSImageView()
        iconView.image = NSApp.applicationIconImage
        iconView.imageScaling = .scaleProportionallyUpOrDown
        iconView.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            iconView.widthAnchor.constraint(equalToConstant: 96),
            iconView.heightAnchor.constraint(equalToConstant: 96)
        ])

        let titleLabel = NSTextField(labelWithString: "")
        titleLabel.attributedStringValue = NSAttributedString(
            string: "WESTEROS · CATAN",
            attributes: [
                .font: NSFont.systemFont(ofSize: 15, weight: .medium),
                .foregroundColor: NSColor(srgbRed: 0.94, green: 0.96, blue: 0.99, alpha: 0.92),
                .kern: 3.2
            ]
        )

        let subtitleLabel = NSTextField(labelWithString: "七大王國：卡坦島")
        subtitleLabel.font = NSFont.systemFont(ofSize: 12.5, weight: .regular)
        subtitleLabel.textColor = NSColor(srgbRed: 0.78, green: 0.84, blue: 0.92, alpha: 0.64)

        spinner.style = .spinning
        spinner.controlSize = .small
        spinner.appearance = NSAppearance(named: .darkAqua)
        spinner.startAnimation(nil)

        statusLabel.font = NSFont.systemFont(ofSize: 12, weight: .regular)
        statusLabel.textColor = NSColor(srgbRed: 0.65, green: 0.70, blue: 0.78, alpha: 0.68)

        stack.addArrangedSubview(iconView)
        stack.addArrangedSubview(titleLabel)
        stack.addArrangedSubview(subtitleLabel)
        stack.setCustomSpacing(20, after: subtitleLabel)
        stack.addArrangedSubview(spinner)
        stack.addArrangedSubview(statusLabel)

        addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: centerYAnchor)
        ])
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func updateStatus(_ message: String) {
        statusLabel.stringValue = message
    }

    func fadeOut() {
        spinner.stopAnimation(nil)
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.26
            ctx.timingFunction = CAMediaTimingFunction(name: .easeOut)
            self.animator().alphaValue = 0.0
        }, completionHandler: {
            self.isHidden = true
            self.removeFromSuperview()
        })
    }
}

// MARK: - Native Hover-Revealed Top Window Drag Bar (Zero Canvas / Astrolabe Leak)

final class FloatingDragBarView: NSView {
    private let visualStrip = NSVisualEffectView()
    private let hairlineView = NSView()
    private let grabPillView = NSView()
    private var hoverTrackingArea: NSTrackingArea?
    private var isDayTheme: Bool = true
    private var isPointerInside: Bool = false

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = NSColor.clear.cgColor

        visualStrip.material = .hudWindow
        visualStrip.blendingMode = .withinWindow
        visualStrip.state = .active
        visualStrip.alphaValue = 0.0
        visualStrip.translatesAutoresizingMaskIntoConstraints = false
        addSubview(visualStrip)

        hairlineView.wantsLayer = true
        hairlineView.translatesAutoresizingMaskIntoConstraints = false
        visualStrip.addSubview(hairlineView)

        grabPillView.wantsLayer = true
        grabPillView.layer?.cornerRadius = 2.0
        grabPillView.translatesAutoresizingMaskIntoConstraints = false
        visualStrip.addSubview(grabPillView)

        NSLayoutConstraint.activate([
            visualStrip.leadingAnchor.constraint(equalTo: leadingAnchor),
            visualStrip.trailingAnchor.constraint(equalTo: trailingAnchor),
            visualStrip.topAnchor.constraint(equalTo: topAnchor),
            visualStrip.bottomAnchor.constraint(equalTo: bottomAnchor),

            hairlineView.leadingAnchor.constraint(equalTo: visualStrip.leadingAnchor),
            hairlineView.trailingAnchor.constraint(equalTo: visualStrip.trailingAnchor),
            hairlineView.bottomAnchor.constraint(equalTo: visualStrip.bottomAnchor),
            hairlineView.heightAnchor.constraint(equalToConstant: 0.5),

            grabPillView.centerXAnchor.constraint(equalTo: visualStrip.centerXAnchor),
            grabPillView.centerYAnchor.constraint(equalTo: visualStrip.centerYAnchor),
            grabPillView.widthAnchor.constraint(equalToConstant: 44.0),
            grabPillView.heightAnchor.constraint(equalToConstant: 4.0)
        ])

        applyTheme(isDay: true)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override var mouseDownCanMoveWindow: Bool {
        true
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool {
        true
    }

    func applyTheme(isDay: Bool) {
        self.isDayTheme = isDay
        visualStrip.appearance = NSAppearance(named: isDay ? .aqua : .darkAqua)
        if isDay {
            hairlineView.layer?.backgroundColor = NSColor(srgbRed: 0.06, green: 0.09, blue: 0.16, alpha: 0.16).cgColor
            // 0.78 * 0.62 strip alpha ≈ 0.48 subtle Apple grab pill
            grabPillView.layer?.backgroundColor = NSColor(srgbRed: 0.08, green: 0.12, blue: 0.20, alpha: 0.78).cgColor
        } else {
            hairlineView.layer?.backgroundColor = NSColor(srgbRed: 1.0, green: 1.0, blue: 1.0, alpha: 0.18).cgColor
            grabPillView.layer?.backgroundColor = NSColor(srgbRed: 1.0, green: 1.0, blue: 1.0, alpha: 0.78).cgColor
        }
    }

    func setRevealed(_ revealed: Bool, animated: Bool = true) {
        let targetAlpha: CGFloat = revealed ? 0.62 : 0.0
        if !animated {
            visualStrip.alphaValue = targetAlpha
            return
        }
        NSAnimationContext.runAnimationGroup { ctx in
            ctx.duration = 0.18
            ctx.timingFunction = CAMediaTimingFunction(name: .easeOut)
            self.visualStrip.animator().alphaValue = targetAlpha
        }
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let existing = hoverTrackingArea {
            removeTrackingArea(existing)
        }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        hoverTrackingArea = area
    }

    override func resetCursorRects() {
        super.resetCursorRects()
        addCursorRect(bounds, cursor: .openHand)
    }

    override func mouseEntered(with event: NSEvent) {
        super.mouseEntered(with: event)
        isPointerInside = true
        setRevealed(true, animated: true)
        NSCursor.openHand.set()
    }

    override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        isPointerInside = false
        setRevealed(false, animated: true)
        NSCursor.arrow.set()
    }

    override func mouseDown(with event: NSEvent) {
        guard let win = window else { return }

        if event.clickCount == 2 {
            let action = UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") ?? "Maximize"
            if action == "Minimize" {
                win.performMiniaturize(nil)
            } else if action != "None" {
                win.performZoom(nil)
            }
            return
        }

        setRevealed(true, animated: false)
        NSCursor.closedHand.set()
        win.performDrag(with: event)

        // Restore hover state cleanly after WindowServer drag completes
        let pt = convert(win.mouseLocationOutsideOfEventStream, from: nil)
        let stillInside = bounds.contains(pt)
        isPointerInside = stillInside
        if stillInside {
            NSCursor.openHand.set()
            setRevealed(true, animated: true)
        } else {
            NSCursor.arrow.set()
            setRevealed(false, animated: true)
        }
    }
}

// MARK: - Game Window Controller (Supports Primary Persistent + Independent Non-Persistent ⌘N Windows)

final class GameWindowController: NSWindowController, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    let playerSlot: Int
    let isIsolatedSession: Bool
    let webView: WKWebView
    private let contentContainer: NSView
    private let floatingDragBar = FloatingDragBarView(frame: .zero)
    private let splashView = BootSplashView(frame: .zero)
    private var initialURL: URL?
    private var recoveryTimestamps: [Date] = []
    var onWindowClosed: ((GameWindowController) -> Void)?

    init(playerSlot: Int, isolatedSession: Bool, initialURL: URL?, cascadeFrom anchorWindow: NSWindow?) {
        self.playerSlot = playerSlot
        self.isIsolatedSession = isolatedSession
        self.initialURL = initialURL

        // Configure WKWebView with isolated or persistent dataStore
        let config = WKWebViewConfiguration()
        config.websiteDataStore = isolatedSession ? .nonPersistent() : .default()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        if #available(macOS 12.3, *) {
            config.preferences.isElementFullscreenEnabled = true
        }

        let contentController = WKUserContentController()
        let bootstrapJS = """
        (function() {
          const root = document.documentElement;
          root.classList.add('is-macos-app');
          root.dataset.macosApp = 'true';
          root.dataset.playerWindowSlot = '\(playerSlot)';
          root.style.setProperty('--macos-titlebar-inset', '32px');
          root.style.setProperty('--macos-traffic-lights-width', '82px');
          window.__WESTEROS_MAC_APP__ = {
            isMacApp: true,
            playerSlot: \(playerSlot),
            isolatedSession: \(isolatedSession ? "true" : "false"),
            setTheme: function(theme) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.westerosNative) {
                window.webkit.messageHandlers.westerosNative.postMessage({ type: 'setTheme', theme: String(theme || '') });
              }
            },
            copyText: function(text) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.westerosNative) {
                window.webkit.messageHandlers.westerosNative.postMessage({ type: 'copyText', text: String(text || '') });
              }
            },
            openSecondPlayerWindow: function(urlOrRoom) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.westerosNative) {
                window.webkit.messageHandlers.westerosNative.postMessage({ type: 'openSecondWindow', payload: String(urlOrRoom || '') });
              }
            },
            openExternal: function(url) {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.westerosNative) {
                window.webkit.messageHandlers.westerosNative.postMessage({ type: 'openExternal', url: String(url || '') });
              }
            }
          };
        })();
        """
        contentController.addUserScript(
            WKUserScript(source: bootstrapJS, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        config.userContentController = contentController

        let defaultRect = NSRect(x: 0, y: 0, width: 1480, height: 940)
        // Let WebKit own its native Metal Retina backing layer directly (no manual wantsLayer/drawsBackground override)
        self.webView = WKWebView(frame: defaultRect, configuration: config)
        self.webView.allowsMagnification = false
        let initialDayColor = NSColor(srgbRed: 0.118, green: 0.212, blue: 0.290, alpha: 1.0)
        if #available(macOS 12.0, *) {
            self.webView.underPageBackgroundColor = initialDayColor
        }

        // Borderless full-bleed window chrome; native FloatingDragBarView above WKWebView owns top-30px dragging
        let win = NSWindow(
            contentRect: defaultRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        win.appearance = NSAppearance(named: .aqua)
        win.backgroundColor = initialDayColor
        win.titlebarAppearsTransparent = true
        win.titleVisibility = .hidden
        win.isMovableByWindowBackground = false
        win.minSize = NSSize(width: 1100, height: 740)
        win.collectionBehavior = [.fullScreenPrimary]
        win.isReleasedWhenClosed = false

        if playerSlot == 1 {
            win.title = "Westeros · Catan"
        } else {
            win.title = "Westeros · Catan — Player #\(playerSlot)"
        }

        // Crisp plain NSView root container (zero extra full-window NSVisualEffectView compositor pass over WebGL)
        let container = NSView(frame: defaultRect)
        container.wantsLayer = true
        container.layer?.backgroundColor = initialDayColor.cgColor
        self.contentContainer = container

        super.init(window: win)
        win.delegate = self

        contentController.add(WeakScriptMessageHandler(delegate: self), name: "westerosNative")
        webView.navigationDelegate = self
        webView.uiDelegate = self

        win.contentView = container

        webView.translatesAutoresizingMaskIntoConstraints = false
        floatingDragBar.translatesAutoresizingMaskIntoConstraints = false
        splashView.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(webView)
        container.addSubview(floatingDragBar)
        container.addSubview(splashView)

        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            webView.topAnchor.constraint(equalTo: container.topAnchor),
            webView.bottomAnchor.constraint(equalTo: container.bottomAnchor),

            floatingDragBar.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            floatingDragBar.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            floatingDragBar.topAnchor.constraint(equalTo: container.topAnchor),
            floatingDragBar.heightAnchor.constraint(equalToConstant: 30.0),

            splashView.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            splashView.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            splashView.topAnchor.constraint(equalTo: container.topAnchor),
            splashView.bottomAnchor.constraint(equalTo: container.bottomAnchor)
        ])

        if playerSlot == 1 {
            if !win.setFrameUsingName("WesterosCatanMainWindow") {
                win.center()
            }
            win.setFrameAutosaveName("WesterosCatanMainWindow")
        } else if let anchor = anchorWindow {
            var cascadedFrame = anchor.frame
            cascadedFrame.origin.x += 28
            cascadedFrame.origin.y -= 28
            win.setFrame(cascadedFrame, display: true)
        } else {
            win.center()
        }

        syncBackingScaleToWindow(notifyWebView: false)

        if let url = initialURL {
            loadGameURL(url)
        }
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func loadGameURL(_ url: URL) {
        self.initialURL = url
        splashView.updateStatus("正在載入維斯特洛 3D 微縮沙盤…")
        let req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        webView.load(req)
    }

    func showBootError(_ message: String) {
        splashView.updateStatus("伺服器啟動失敗")
        guard let win = window else { return }
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = "無法啟動七大王國多人連線引擎"
        alert.informativeText = message
        alert.addButton(withTitle: "重試啟動")
        alert.addButton(withTitle: "結束應用程式")
        alert.beginSheetModal(for: win) { response in
            if response == .alertFirstButtonReturn {
                (NSApp.delegate as? AppDelegate)?.retryBoot(for: self)
            } else {
                NSApp.terminate(nil)
            }
        }
    }

    func switchLanguage(_ localeCode: String) {
        let js = """
        (function() {
          const target = '\(localeCode)';
          try {
            localStorage.setItem('westeros-catan.locale', target);
            window.dispatchEvent(new CustomEvent('westeros-set-locale', { detail: target }));
          } catch (_) {}
          setTimeout(function() {
            if (document.documentElement.dataset.locale === target) return;
            try {
              const btns = Array.from(document.querySelectorAll('button, [data-locale-option], [data-locale]'));
              const match = btns.find(function(el) {
                return el.getAttribute('data-locale-option') === target ||
                       el.getAttribute('data-locale') === target;
              });
              if (match) { match.click(); return; }
            } catch (_) {}
            if (document.documentElement.dataset.locale !== target) {
              window.location.reload();
            }
          }, 90);
        })();
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func applyNativeTheme(_ theme: String) {
        let isDay = (theme == "citadel-day")
        let appearance = NSAppearance(named: isDay ? .aqua : .darkAqua)
        let bgColor = isDay
            ? NSColor(srgbRed: 0.118, green: 0.212, blue: 0.290, alpha: 1.0)
            : NSColor(srgbRed: 0.055, green: 0.102, blue: 0.176, alpha: 1.0)
        window?.appearance = appearance
        window?.backgroundColor = bgColor
        contentContainer.layer?.backgroundColor = bgColor.cgColor
        if #available(macOS 12.0, *) {
            webView.underPageBackgroundColor = bgColor
        }
        floatingDragBar.applyTheme(isDay: isDay)
    }

    private func syncBackingScaleToWindow(notifyWebView: Bool = true) {
        guard let win = window else { return }
        let scale = max(1.0, win.backingScaleFactor)
        contentContainer.layer?.contentsScale = scale
        floatingDragBar.layer?.contentsScale = scale
        splashView.layer?.contentsScale = scale
        if notifyWebView {
            let js = "window.dispatchEvent(new CustomEvent('westeros-dpr-change', { detail: \(scale) }));"
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    // MARK: NSWindowDelegate

    func windowDidChangeBackingProperties(_ notification: Notification) {
        syncBackingScaleToWindow(notifyWebView: true)
    }

    func windowDidChangeScreen(_ notification: Notification) {
        syncBackingScaleToWindow(notifyWebView: true)
    }

    func windowWillEnterFullScreen(_ notification: Notification) {
        floatingDragBar.setRevealed(false, animated: false)
        floatingDragBar.isHidden = true
        let js = """
        document.documentElement.classList.add('is-macos-fullscreen');
        document.documentElement.style.setProperty('--macos-titlebar-inset', '0px');
        document.documentElement.style.setProperty('--macos-traffic-lights-width', '0px');
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func windowDidEnterFullScreen(_ notification: Notification) {
        floatingDragBar.setRevealed(false, animated: false)
        floatingDragBar.isHidden = true
        let js = """
        document.documentElement.classList.add('is-macos-fullscreen');
        document.documentElement.style.setProperty('--macos-titlebar-inset', '0px');
        document.documentElement.style.setProperty('--macos-traffic-lights-width', '0px');
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func windowWillExitFullScreen(_ notification: Notification) {
        floatingDragBar.isHidden = false
        floatingDragBar.setRevealed(false, animated: false)
        let js = """
        document.documentElement.classList.remove('is-macos-fullscreen');
        document.documentElement.style.setProperty('--macos-titlebar-inset', '32px');
        document.documentElement.style.setProperty('--macos-traffic-lights-width', '82px');
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func windowDidExitFullScreen(_ notification: Notification) {
        floatingDragBar.isHidden = false
        let js = """
        document.documentElement.classList.remove('is-macos-fullscreen');
        document.documentElement.style.setProperty('--macos-titlebar-inset', '32px');
        document.documentElement.style.setProperty('--macos-traffic-lights-width', '82px');
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func windowWillClose(_ notification: Notification) {
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "westerosNative")
        onWindowClosed?(self)
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if !splashView.isHidden {
            splashView.fadeOut()
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        let now = Date()
        recoveryTimestamps = recoveryTimestamps.filter { now.timeIntervalSince($0) < 30.0 }
        let reloadURL = webView.url ?? initialURL ?? ServerSupervisor.shared.baseURL

        if recoveryTimestamps.count < 3 {
            recoveryTimestamps.append(now)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { [weak self] in
                guard let self = self else { return }
                let req = URLRequest(url: reloadURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
                self.webView.load(req)
            }
            return
        }

        // Guard against rapid crash loop: let user recover explicitly
        guard let win = window else { return }
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = "3D 渲染引擎已重新啟動"
        alert.informativeText = "偵測到 WebKit 繪圖記憶體壓力過高而中斷。點擊「重新載入沙盤」即可自動恢復連線與對局。"
        alert.addButton(withTitle: "重新載入沙盤")
        alert.addButton(withTitle: "結束應用程式")
        alert.beginSheetModal(for: win) { [weak self] resp in
            guard let self = self else { return }
            if resp == .alertFirstButtonReturn {
                self.recoveryTimestamps.removeAll()
                let req = URLRequest(url: reloadURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
                self.webView.load(req)
            } else {
                NSApp.terminate(nil)
            }
        }
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        if let host = url.host?.lowercased(),
           let scheme = url.scheme?.lowercased(),
           (scheme == "http" || scheme == "https"),
           host != "127.0.0.1" && host != "localhost" {
            // Open external web links (e.g. GitHub repo) in user's default browser
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    // MARK: WKUIDelegate

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            if let host = url.host?.lowercased(), host == "127.0.0.1" || host == "localhost" {
                (NSApp.delegate as? AppDelegate)?.openIndependentPlayerWindow(targetURL: url)
            } else {
                NSWorkspace.shared.open(url)
            }
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = "七大王國：卡坦島"
        alert.informativeText = message
        alert.addButton(withTitle: "確定")
        if let win = webView.window {
            alert.beginSheetModal(for: win) { _ in completionHandler() }
        } else {
            alert.runModal()
            completionHandler()
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = "七大王國：卡坦島"
        alert.informativeText = message
        alert.addButton(withTitle: "確定")
        alert.addButton(withTitle: "取消")
        if let win = webView.window {
            alert.beginSheetModal(for: win) { resp in
                completionHandler(resp == .alertFirstButtonReturn)
            }
        } else {
            let resp = alert.runModal()
            completionHandler(resp == .alertFirstButtonReturn)
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.addButton(withTitle: "確定")
        alert.addButton(withTitle: "取消")
        if let win = webView.window {
            alert.beginSheetModal(for: win) { resp in
                completionHandler(resp == .alertFirstButtonReturn ? input.stringValue : nil)
            }
        } else {
            let resp = alert.runModal()
            completionHandler(resp == .alertFirstButtonReturn ? input.stringValue : nil)
        }
    }

    // MARK: WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "westerosNative",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        switch type {
        case "setTheme":
            if let theme = body["theme"] as? String {
                applyNativeTheme(theme)
            }
        case "copyText":
            if let text = body["text"] as? String, !text.isEmpty {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
            }
        case "openSecondWindow":
            let payload = (body["payload"] as? String) ?? ""
            var target = ServerSupervisor.shared.baseURL
            if payload.hasPrefix("http://") || payload.hasPrefix("https://"), let u = URL(string: payload) {
                target = u
            } else if !payload.isEmpty {
                var comps = URLComponents(url: target, resolvingAgainstBaseURL: false)
                comps?.queryItems = [URLQueryItem(name: "room", value: payload)]
                if let u = comps?.url { target = u }
            }
            (NSApp.delegate as? AppDelegate)?.openIndependentPlayerWindow(targetURL: target)
        case "openExternal":
            if let raw = body["url"] as? String, let u = URL(string: raw) {
                NSWorkspace.shared.open(u)
            }
        default:
            break
        }
    }
}

// MARK: - macOS Application Delegate & Menu Bar

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var windowControllers: [GameWindowController] = []
    private var nextPlayerSlot: Int = 2
    private var signalSources: [DispatchSourceSignal] = []

    private var activeGameWindowController: GameWindowController? {
        if let keyWin = NSApp.keyWindow,
           let match = windowControllers.first(where: { $0.window === keyWin }) {
            return match
        }
        return windowControllers.first
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        installPosixSignalHandlers()
        buildNativeMenuBar()

        let primaryController = GameWindowController(
            playerSlot: 1,
            isolatedSession: false,
            initialURL: nil,
            cascadeFrom: nil
        )
        registerWindowController(primaryController)
        primaryController.showWindow(nil)
        primaryController.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        ServerSupervisor.shared.ensureServerRunning { [weak primaryController] result in
            switch result {
            case .success(let baseURL):
                primaryController?.loadGameURL(baseURL)
            case .failure(let error):
                primaryController?.showBootError(error.localizedDescription)
            }
        }
    }

    func retryBoot(for controller: GameWindowController) {
        ServerSupervisor.shared.ensureServerRunning { result in
            switch result {
            case .success(let baseURL):
                controller.loadGameURL(baseURL)
            case .failure(let error):
                controller.showBootError(error.localizedDescription)
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            if let first = windowControllers.first {
                first.window?.makeKeyAndOrderFront(nil)
            } else {
                openIndependentPlayerWindow(targetURL: ServerSupervisor.shared.baseURL, forcePrimary: true)
            }
        }
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        ServerSupervisor.shared.stopManagedServerSync()
    }

    /// Ensures SIGTERM / SIGINT / SIGHUP cleanly shut down the managed Node child server with zero orphans.
    private func installPosixSignalHandlers() {
        for sig in [SIGTERM, SIGINT, SIGHUP] {
            signal(sig, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: sig, queue: .main)
            source.setEventHandler {
                ServerSupervisor.shared.stopManagedServerSync()
                exit(0)
            }
            source.resume()
            signalSources.append(source)
        }
    }

    private func registerWindowController(_ controller: GameWindowController) {
        controller.onWindowClosed = { [weak self] closed in
            self?.windowControllers.removeAll { $0 === closed }
        }
        windowControllers.append(controller)
    }

    // MARK: Multiplayer & Window Actions

    func openIndependentPlayerWindow(targetURL: URL?, forcePrimary: Bool = false) {
        let slot = forcePrimary ? 1 : nextPlayerSlot
        if !forcePrimary { nextPlayerSlot += 1 }

        let resolvedURL = targetURL ?? resolveInviteAwareURLFromActiveWindow()
        let controller = GameWindowController(
            playerSlot: slot,
            isolatedSession: !forcePrimary,
            initialURL: resolvedURL,
            cascadeFrom: activeGameWindowController?.window
        )
        registerWindowController(controller)
        controller.showWindow(nil)
        controller.window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    /// Preserves `?room=XXXX` query param if the current window is inside a room URL, making ⌘N instant!
    private func resolveInviteAwareURLFromActiveWindow() -> URL {
        if let activeURL = activeGameWindowController?.webView.url,
           let comps = URLComponents(url: activeURL, resolvingAgainstBaseURL: false),
           let roomItem = comps.queryItems?.first(where: { $0.name == "room" }),
           let code = roomItem.value, !code.isEmpty {
            var inviteComps = URLComponents(url: ServerSupervisor.shared.baseURL, resolvingAgainstBaseURL: false)
            inviteComps?.queryItems = [URLQueryItem(name: "room", value: code)]
            if let u = inviteComps?.url { return u }
        }
        return ServerSupervisor.shared.baseURL
    }

    @objc private func actionOpenSecondPlayerWindow(_ sender: Any?) {
        openIndependentPlayerWindow(targetURL: nil)
    }

    @objc private func actionOpenCleanLobbyWindow(_ sender: Any?) {
        openIndependentPlayerWindow(targetURL: ServerSupervisor.shared.baseURL)
    }

    @objc private func actionOpenInDefaultBrowser(_ sender: Any?) {
        let url = resolveInviteAwareURLFromActiveWindow()
        NSWorkspace.shared.open(url)
    }

    @objc private func actionCopyLanMultiplayerURL(_ sender: Any?) {
        let port = ServerSupervisor.shared.activePort
        ServerSupervisor.shared.fetchServerInfo(port: port, timeout: 1.2) { [weak self] info in
            DispatchQueue.main.async {
                guard let self = self else { return }
                let lanUrls = info?.lanUrls ?? []
                let localUrl = info?.localUrl ?? ServerSupervisor.shared.baseURL.absoluteString
                let activeRooms = info?.activeRooms ?? 0

                // Preserve active ?room=CODE if present
                var roomSuffix = ""
                if let activeURL = self.activeGameWindowController?.webView.url,
                   let comps = URLComponents(url: activeURL, resolvingAgainstBaseURL: false),
                   let code = comps.queryItems?.first(where: { $0.name == "room" })?.value,
                   !code.isEmpty {
                    roomSuffix = "?room=\(code)"
                }

                let primaryCopy = (lanUrls.first ?? localUrl) + roomSuffix
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(primaryCopy, forType: .string)

                let alert = NSAlert()
                alert.alertStyle = .informational
                alert.messageText = "已複製區域網路多人連線網址 · LAN Multiplayer URL Copied"

                var lines: [String] = []
                lines.append("已複製到剪貼簿：\n\(primaryCopy)\n")
                if !lanUrls.isEmpty {
                    lines.append("同一個 Wi-Fi / 區域網路下的 Mac、iPad、iPhone 或瀏覽器皆可直接連線：")
                    for u in lanUrls {
                        lines.append("  • \(u)\(roomSuffix)")
                    }
                } else {
                    lines.append("目前未偵測到外部 Wi-Fi IPv4 介面，可使用本機網址多視窗遊玩：")
                }
                lines.append("  • \(localUrl)\(roomSuffix) (本機 Localhost)")
                lines.append("\n提示：在本 Mac 按下 ⌘N 即可開啟獨立 Session 的「第 2 位玩家視窗」同螢幕對戰！（活躍房間數：\(activeRooms)）")

                alert.informativeText = lines.joined(separator: "\n")
                alert.addButton(withTitle: "完成")
                alert.addButton(withTitle: "在預設瀏覽器開啟")

                let handler: (NSApplication.ModalResponse) -> Void = { resp in
                    if resp == .alertSecondButtonReturn, let u = URL(string: primaryCopy) {
                        NSWorkspace.shared.open(u)
                    }
                }

                if let win = self.activeGameWindowController?.window {
                    alert.beginSheetModal(for: win, completionHandler: handler)
                } else {
                    handler(alert.runModal())
                }
            }
        }
    }

    @objc private func actionShowServerStatus(_ sender: Any?) {
        let port = ServerSupervisor.shared.activePort
        ServerSupervisor.shared.fetchServerInfo(port: port, timeout: 1.0) { [weak self] info in
            DispatchQueue.main.async {
                let managed = ServerSupervisor.shared.isManagedProcessRunning ? "內建託管 Node 伺服器 (Managed Child Process)" : "已連接現有本地伺服器 (Attached Local Server)"
                let lanList = (info?.lanUrls ?? []).joined(separator: "\n  • ")
                let rooms = info?.activeRooms ?? 0

                let alert = NSAlert()
                alert.alertStyle = .informational
                alert.messageText = "七大王國：卡坦島 · 連線引擎狀態"
                alert.informativeText = """
                模式：\(managed)
                本機位址：http://127.0.0.1:\(port)
                活躍房間數：\(rooms)
                區域網路位址：
                  • \(lanList.isEmpty ? "(無外部 Wi-Fi 介面)" : lanList)
                資源路徑：\(ServerSupervisor.shared.activeAppRootPath.isEmpty ? Bundle.main.bundlePath : ServerSupervisor.shared.activeAppRootPath)
                """
                alert.addButton(withTitle: "確定")
                if let win = self?.activeGameWindowController?.window {
                    alert.beginSheetModal(for: win, completionHandler: nil)
                } else {
                    alert.runModal()
                }
            }
        }
    }

    @objc private func actionShowAboutPanel(_ sender: Any?) {
        let credits = NSAttributedString(
            string: "七大王國：卡坦島 (Realm of Westeros: Catan)\n" +
                    "支援 4–8 人自選規模（19 / 30 / 37 地塊）· 37 座不重複《權力遊戲》3D 微縮場景\n" +
                    "八大家族傳世材質棋具 · 冰種寒玉夜王雕像 · 正統卡坦島規則與特殊建造階段\n" +
                    "支援繁中 · 简中 · English · 日本語 · 한국어 即時切換與區域網路多人對戰\n\n" +
                    "Open-Source MIT Tribute · github.com/Clive-Reid/got-catan",
            attributes: [
                .font: NSFont.systemFont(ofSize: 11.5),
                .foregroundColor: NSColor.secondaryLabelColor
            ]
        )
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "Realm of Westeros: Catan",
            .applicationVersion: "1.0.0",
            .version: "macOS Native (AppKit + Metal WebGL 2.0)",
            .credits: credits
        ])
    }

    @objc private func actionReloadTable(_ sender: Any?) {
        activeGameWindowController?.webView.reload()
    }

    @objc private func actionActualSize(_ sender: Any?) {
        activeGameWindowController?.webView.pageZoom = 1.0
    }

    @objc private func actionZoomIn(_ sender: Any?) {
        guard let wv = activeGameWindowController?.webView else { return }
        wv.pageZoom = min(1.6, wv.pageZoom + 0.1)
    }

    @objc private func actionZoomOut(_ sender: Any?) {
        guard let wv = activeGameWindowController?.webView else { return }
        wv.pageZoom = max(0.75, wv.pageZoom - 0.1)
    }

    @objc private func actionSwitchLanguage(_ sender: NSMenuItem) {
        guard let code = sender.representedObject as? String else { return }
        for controller in windowControllers {
            controller.switchLanguage(code)
        }
    }

    // MARK: Native macOS Menu Bar Construction

    private func buildNativeMenuBar() {
        let mainMenu = NSMenu()

        // 1. Application Menu
        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenuItem.submenu = appMenu

        appMenu.addItem(withTitle: "關於 Realm of Westeros: Catan", action: #selector(actionShowAboutPanel(_:)), keyEquivalent: "")
        let statusItem = NSMenuItem(title: "多人連線伺服器狀態…", action: #selector(actionShowServerStatus(_:)), keyEquivalent: "i")
        statusItem.keyEquivalentModifierMask = [.command]
        appMenu.addItem(statusItem)
        appMenu.addItem(.separator())

        let servicesItem = NSMenuItem(title: "服務", action: nil, keyEquivalent: "")
        let servicesMenu = NSMenu(title: "服務")
        servicesItem.submenu = servicesMenu
        NSApp.servicesMenu = servicesMenu
        appMenu.addItem(servicesItem)
        appMenu.addItem(.separator())

        appMenu.addItem(withTitle: "隱藏 Westeros Catan", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = NSMenuItem(title: "隱藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(withTitle: "顯示全部", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "結束 Westeros Catan", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        // 2. Multiplayer / Game Menu
        let gameMenuItem = NSMenuItem()
        mainMenu.addItem(gameMenuItem)
        let gameMenu = NSMenu(title: "多人遊戲")
        gameMenuItem.submenu = gameMenu

        let secondWinItem = NSMenuItem(
            title: "開啟獨立第 2 玩家視窗 (Open Second Player Window)",
            action: #selector(actionOpenSecondPlayerWindow(_:)),
            keyEquivalent: "n"
        )
        secondWinItem.keyEquivalentModifierMask = [.command]
        gameMenu.addItem(secondWinItem)

        let cleanLobbyWinItem = NSMenuItem(
            title: "開啟全新大廳視窗 (New Clean Lobby Window)",
            action: #selector(actionOpenCleanLobbyWindow(_:)),
            keyEquivalent: "N"
        )
        cleanLobbyWinItem.keyEquivalentModifierMask = [.command, .shift]
        gameMenu.addItem(cleanLobbyWinItem)

        gameMenu.addItem(.separator())

        let copyLanItem = NSMenuItem(
            title: "複製區域網路多人連線網址… (Copy LAN Multiplayer URL…)",
            action: #selector(actionCopyLanMultiplayerURL(_:)),
            keyEquivalent: "C"
        )
        copyLanItem.keyEquivalentModifierMask = [.command, .shift]
        gameMenu.addItem(copyLanItem)

        let openBrowserItem = NSMenuItem(
            title: "在預設瀏覽器開啟 (Open in Safari / Chrome)",
            action: #selector(actionOpenInDefaultBrowser(_:)),
            keyEquivalent: "O"
        )
        openBrowserItem.keyEquivalentModifierMask = [.command, .shift]
        gameMenu.addItem(openBrowserItem)

        gameMenu.addItem(.separator())

        // 5-Language Submenu
        let langSubmenuItem = NSMenuItem(title: "語言切換 (Language)", action: nil, keyEquivalent: "")
        let langMenu = NSMenu(title: "語言切換 (Language)")
        let locales: [(String, String)] = [
            ("繁體中文 (Traditional Chinese)", "zh-TW"),
            ("简体中文 (Simplified Chinese)", "zh-CN"),
            ("English", "en"),
            ("日本語 (Japanese)", "ja"),
            ("한국어 (Korean)", "ko")
        ]
        for (title, code) in locales {
            let item = NSMenuItem(title: title, action: #selector(actionSwitchLanguage(_:)), keyEquivalent: "")
            item.representedObject = code
            langMenu.addItem(item)
        }
        langSubmenuItem.submenu = langMenu
        gameMenu.addItem(langSubmenuItem)

        gameMenu.addItem(.separator())

        let reloadItem = NSMenuItem(title: "重新載入沙盤 (Reload Table)", action: #selector(actionReloadTable(_:)), keyEquivalent: "r")
        reloadItem.keyEquivalentModifierMask = [.command]
        gameMenu.addItem(reloadItem)

        let closeItem = NSMenuItem(title: "關閉視窗", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        closeItem.keyEquivalentModifierMask = [.command]
        gameMenu.addItem(closeItem)

        // 3. Edit Menu (Enables standard ⌘C / ⌘V / ⌘X / ⌘A inside WKWebView text fields!)
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "編輯")
        editMenuItem.submenu = editMenu

        editMenu.addItem(withTitle: "還原", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = NSMenuItem(title: "重做", action: Selector(("redo:")), keyEquivalent: "Z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(redoItem)
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪下", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷貝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "貼上", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全選", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        // 4. View Menu
        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "顯示方式")
        viewMenuItem.submenu = viewMenu

        viewMenu.addItem(withTitle: "實際大小 (Actual Size)", action: #selector(actionActualSize(_:)), keyEquivalent: "0")
        viewMenu.addItem(withTitle: "放大 (Zoom In)", action: #selector(actionZoomIn(_:)), keyEquivalent: "=")
        viewMenu.addItem(withTitle: "縮小 (Zoom Out)", action: #selector(actionZoomOut(_:)), keyEquivalent: "-")
        viewMenu.addItem(.separator())
        let fullScreenItem = NSMenuItem(title: "切換全螢幕 (Toggle Full Screen)", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreenItem.keyEquivalentModifierMask = [.command, .control]
        viewMenu.addItem(fullScreenItem)

        // 5. Window Menu
        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "視窗")
        windowMenuItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "縮放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(.separator())
        windowMenu.addItem(withTitle: "將所有視窗移至最前", action: #selector(NSApplication.arrangeInFront(_:)), keyEquivalent: "")
        NSApp.windowsMenu = windowMenu

        NSApp.mainMenu = mainMenu
    }
}

// MARK: - Main Entrypoint

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
