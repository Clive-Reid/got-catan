import AppKit
import SwiftUI
import WesterosCatanKit

// ============================================================================
// Apple-Native Borderless Window Chrome & Hover-Revealed 30pt Drag Pill
// - Configures `.fullSizeContentView`, transparent titlebar, zero white flash,
//   minSize 1100x740, live `.aqua` / `.darkAqua` appearance sync
// - Stacked ABOVE the Metal canvas so 3D orbit drag NEVER drags the window
// - Honors macOS `AppleActionOnDoubleClick` (Minimize vs Zoom)
// ============================================================================

public struct NativeWindowConfigurator: NSViewRepresentable {
    public let lightingTheme: LightingTheme

    public init(lightingTheme: LightingTheme) {
        self.lightingTheme = lightingTheme
    }

    public func makeNSView(context: Context) -> WindowBinderView {
        let view = WindowBinderView()
        view.lightingTheme = lightingTheme
        return view
    }

    public func updateNSView(_ nsView: WindowBinderView, context: Context) {
        nsView.lightingTheme = lightingTheme
        nsView.applyToWindow()
    }

    public final class WindowBinderView: NSView {
        public var lightingTheme: LightingTheme = .citadelDay
        private var configured = false

        public override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            applyToWindow()
        }

        public func applyToWindow() {
            guard let window else { return }
            if !configured {
                configured = true
                window.styleMask.insert(.fullSizeContentView)
                window.titlebarAppearsTransparent = true
                window.titleVisibility = .hidden
                window.isMovableByWindowBackground = false
                window.minSize = NSSize(width: 1100, height: 740)
                window.isOpaque = true
                window.toolbar = nil
            }

            let isDark = (lightingTheme == .obsidianNight)
            window.appearance = NSAppearance(named: isDark ? .darkAqua : .aqua)
            window.backgroundColor = isDark
                ? NSColor(srgbRed: 0.063, green: 0.125, blue: 0.212, alpha: 1.0)
                : NSColor(srgbRed: 0.239, green: 0.408, blue: 0.502, alpha: 1.0)
        }
    }
}

public struct NativeHoverDragBar: NSViewRepresentable {
    public let isDark: Bool

    public init(isDark: Bool) {
        self.isDark = isDark
    }

    public func makeNSView(context: Context) -> FloatingDragBarNSView {
        let v = FloatingDragBarNSView()
        v.updateAppearance(isDark: isDark)
        return v
    }

    public func updateNSView(_ nsView: FloatingDragBarNSView, context: Context) {
        nsView.updateAppearance(isDark: isDark)
    }

    public final class FloatingDragBarNSView: NSView {
        private let pillEffect = NSVisualEffectView()
        private let grabLine = NSView()
        private var tracking: NSTrackingArea?

        public override init(frame frameRect: NSRect) {
            super.init(frame: frameRect)
            wantsLayer = true
            layer?.backgroundColor = NSColor.clear.cgColor

            pillEffect.blendingMode = .withinWindow
            pillEffect.material = .hudWindow
            pillEffect.state = .active
            pillEffect.wantsLayer = true
            pillEffect.layer?.cornerRadius = 10
            pillEffect.layer?.borderWidth = 0.75
            pillEffect.alphaValue = 0.0
            pillEffect.translatesAutoresizingMaskIntoConstraints = false
            addSubview(pillEffect)

            grabLine.wantsLayer = true
            grabLine.layer?.cornerRadius = 2
            grabLine.translatesAutoresizingMaskIntoConstraints = false
            pillEffect.addSubview(grabLine)

            NSLayoutConstraint.activate([
                pillEffect.centerXAnchor.constraint(equalTo: centerXAnchor),
                pillEffect.topAnchor.constraint(equalTo: topAnchor, constant: 5),
                pillEffect.widthAnchor.constraint(equalToConstant: 84),
                pillEffect.heightAnchor.constraint(equalToConstant: 20),

                grabLine.centerXAnchor.constraint(equalTo: pillEffect.centerXAnchor),
                grabLine.centerYAnchor.constraint(equalTo: pillEffect.centerYAnchor),
                grabLine.widthAnchor.constraint(equalToConstant: 36),
                grabLine.heightAnchor.constraint(equalToConstant: 3.5),
            ])
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) {
            fatalError("init(coder:) not supported")
        }

        public func updateAppearance(isDark: Bool) {
            pillEffect.appearance = NSAppearance(named: isDark ? .darkAqua : .aqua)
            pillEffect.layer?.borderColor = isDark
                ? NSColor(white: 1.0, alpha: 0.22).cgColor
                : NSColor(srgbRed: 0.54, green: 0.42, blue: 0.24, alpha: 0.36).cgColor
            grabLine.layer?.backgroundColor = isDark
                ? NSColor(white: 1.0, alpha: 0.48).cgColor
                : NSColor(srgbRed: 0.34, green: 0.26, blue: 0.16, alpha: 0.48).cgColor
        }

        public override func updateTrackingAreas() {
            super.updateTrackingAreas()
            if let existing = tracking {
                removeTrackingArea(existing)
            }
            let area = NSTrackingArea(
                rect: bounds,
                options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                owner: self,
                userInfo: nil
            )
            addTrackingArea(area)
            tracking = area
        }

        public override func mouseEntered(with event: NSEvent) {
            NSAnimationContext.runAnimationGroup { ctx in
                ctx.duration = 0.18
                pillEffect.animator().alphaValue = 1.0
            }
        }

        public override func mouseExited(with event: NSEvent) {
            NSAnimationContext.runAnimationGroup { ctx in
                ctx.duration = 0.24
                pillEffect.animator().alphaValue = 0.0
            }
        }

        public override func mouseDown(with event: NSEvent) {
            guard let window else { return }
            if event.clickCount == 2 {
                let action = UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") ?? "Maximize"
                if action == "Minimize" {
                    window.miniaturize(nil)
                } else {
                    window.zoom(nil)
                }
                return
            }
            window.performDrag(with: event)
        }
    }
}
