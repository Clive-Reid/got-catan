import AppKit
import SwiftUI
import WesterosCatanKit

// ============================================================================
// Pure Native macOS SwiftUI + Metal App Entrypoint (`WesterosCatan.app`)
// Zero WKWebView, zero Node.js — 100% Swift, SwiftUI, SceneKit, Metal,
// Network.framework & AVFoundation!
// ============================================================================

@MainActor
final class NativeAppState: ObservableObject {
    @Published var lightingTheme: LightingTheme = .citadelDay
    @Published var cameraPreset: BoardCameraPreset = .diorama
    @Published var numberDisplayMode: NumberDisplayMode = .rim
    @Published var locale: LocaleId = Localization.detectDefaultLocale()
}

final class WesterosNativeAppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        NSWindow.allowsAutomaticWindowTabbing = false
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }
}

@main
struct WesterosCatanNativeApp: App {
    @NSApplicationDelegateAdaptor(WesterosNativeAppDelegate.self) private var appDelegate
    @StateObject private var appState = NativeAppState()
    @ObservedObject private var audio = TabletopAudioEngine.shared

    var body: some Scene {
        WindowGroup("Realm of Westeros: Catan") {
            NativeWindowHostView(appState: appState)
                .frame(minWidth: 1100, minHeight: 740)
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 1480, height: 940)
        .commands {
            CommandMenu("Tabletop") {
                Button(appState.lightingTheme == .citadelDay ? "Switch to Moonlit Night" : "Switch to Sunlit Day") {
                    appState.lightingTheme = (appState.lightingTheme == .citadelDay) ? .obsidianNight : .citadelDay
                    audio.play(.uiClick)
                }
                .keyboardShortcut("l", modifiers: [.command, .shift])

                Button(appState.numberDisplayMode == .rim ? "Pure Diorama Mode" : "Show Front-Rim Plaques") {
                    appState.numberDisplayMode = (appState.numberDisplayMode == .rim) ? .pure : .rim
                    audio.play(.uiClick)
                }
                .keyboardShortcut("n", modifiers: [])

                Divider()

                Button("Diorama View") { appState.cameraPreset = .diorama }
                    .keyboardShortcut("1", modifiers: .command)
                Button("Tactical Top View") { appState.cameraPreset = .tactical }
                    .keyboardShortcut("2", modifiers: .command)
                Button("Cinematic Orbit") { appState.cameraPreset = .cinematic }
                    .keyboardShortcut("3", modifiers: .command)

                Divider()

                Button(audio.isMuted ? "Unmute Tabletop Audio" : "Mute Tabletop Audio") {
                    audio.toggleMute()
                }
                .keyboardShortcut("m", modifiers: [.command, .shift])
            }

            CommandMenu("Language") {
                ForEach(LocaleId.allCases) { loc in
                    Button(loc.rawValue) {
                        appState.locale = loc
                        Localization.saveLocalePreference(loc)
                    }
                }
            }
        }
    }
}

/// Per-window host giving each `⌘N` window its own independent `GameSessionController`
/// (instant multi-window LAN multiplayer testing right on one Mac!), full Plates 1–3 SwiftUI
/// Liquid Glass UI + live 120Hz Metal `WesterosBoardView` + borderless hover drag pill!
struct NativeWindowHostView: View {
    @ObservedObject var appState: NativeAppState
    @StateObject private var session = GameSessionController()

    var body: some View {
        ZStack {
            // 1. Complete Pure Native SwiftUI Liquid Glass + 120Hz Metal Tabletop
            WesterosSessionRootView(
                session: session,
                locale: $appState.locale,
                lightingTheme: $appState.lightingTheme,
                cameraPreset: $appState.cameraPreset,
                numberDisplayMode: $appState.numberDisplayMode
            )

            // 2. Invisible AppKit Window Appearance & Borderless Chrome Synchronizer
            NativeWindowConfigurator(lightingTheme: appState.lightingTheme)
                .frame(width: 0, height: 0)

            // 3. Top-Center 30pt Hover-Revealed Native Window Drag Strip
            VStack(spacing: 0) {
                NativeHoverDragBar(isDark: appState.lightingTheme == .obsidianNight)
                    .frame(height: 30)
                Spacer()
            }
            .ignoresSafeArea(.container, edges: .top)
        }
        .onDisappear {
            session.shutdown()
        }
    }
}
