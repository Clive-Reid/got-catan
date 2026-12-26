import AppKit
import SwiftUI

// MARK: - Color Hex Utility

public extension Color {
    init(hex: UInt32, alpha: Double = 1.0) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }

    init(hexString: String, alpha: Double = 1.0) {
        let cleaned = hexString.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        self.init(hex: UInt32(value & 0xFFFFFF), alpha: alpha)
    }
}

// MARK: - Refined Typography (SF Pro + Classical Serif Accent)

public enum WCFonts {
    public static func serif(_ size: CGFloat, weight: Font.Weight = .bold) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }

    public static func sans(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .default)
    }

    public static func monoDigits(_ size: CGFloat, weight: Font.Weight = .bold) -> Font {
        .system(size: size, weight: weight, design: .rounded).monospacedDigit()
    }
}

// MARK: - Dual Theme Palette (Sunlit Frosted Alabaster-Vellum Day & Moonlit Sapphire Night)

public struct VellumPalette: Sendable {
    public let isDark: Bool

    // Translucent Glass Tints
    public let glassTint: Color
    public let glassElevatedTint: Color
    public let glassDrawerTint: Color
    public let surface: Color
    public let surfaceHover: Color

    // Sunlit Ivory / Vellum Card Paper
    public let cardIvory: Color
    public let cardIvoryHover: Color
    public let cardIvoryBorder: Color
    public let tarotPaperTop: Color
    public let tarotPaperBottom: Color
    public let tarotBorder: Color
    public let tarotFiligree: Color
    public let tarotInk: Color
    public let tarotSubInk: Color

    // Hairline Borders & Rim Highlights
    public let border: Color
    public let borderSubtle: Color
    public let borderGold: Color
    public let innerSpecular: Color

    // Typography Ink
    public let text: Color
    public let textSecondary: Color
    public let textTertiary: Color

    // Warm Antique Gold & Heraldic Accents
    public let gold: Color
    public let goldBright: Color
    public let goldMuted: Color
    public let ctaTop: Color
    public let ctaMid: Color
    public let ctaBottom: Color
    public let ctaText: Color
    public let ctaBorder: Color

    // Semantic Accents
    public let success: Color
    public let successBg: Color
    public let danger: Color
    public let dangerBg: Color
    public let ice: Color
    public let iceBg: Color
    public let shadowColor: Color
    public let scrim: Color

    // Sculpted Ceramic Dice Dish
    public let dishOuterTop: Color
    public let dishOuterBottom: Color
    public let dishWellTop: Color
    public let dishWellBottom: Color
    public let dieTop: Color
    public let dieBottom: Color
    public let diePip: Color
    public let diePipGarnet: Color

    /// Sunlit Frosted Alabaster-Vellum Liquid Glass (Matches UI Concept Plates 1–3!)
    public static let citadelDay = VellumPalette(
        isDark: false,
        glassTint: Color(hex: 0xFAF6EE, alpha: 0.78),
        glassElevatedTint: Color(hex: 0xFDFBF6, alpha: 0.88),
        glassDrawerTint: Color(hex: 0xFAF5EB, alpha: 0.92),
        surface: Color(hex: 0x523F28, alpha: 0.065),
        surfaceHover: Color(hex: 0x523F28, alpha: 0.115),
        cardIvory: Color(hex: 0xFAF6EE, alpha: 0.96),
        cardIvoryHover: Color(hex: 0xFFFEFA, alpha: 0.99),
        cardIvoryBorder: Color(hex: 0x8C6B3B, alpha: 0.34),
        tarotPaperTop: Color(hex: 0xFCF9F1),
        tarotPaperBottom: Color(hex: 0xEFE6D1),
        tarotBorder: Color(hex: 0xA68654, alpha: 0.82),
        tarotFiligree: Color(hex: 0xB3935E, alpha: 0.68),
        tarotInk: Color(hex: 0x2B2118),
        tarotSubInk: Color(hex: 0x5E4E3D),
        border: Color(hex: 0x8A6D42, alpha: 0.32),
        borderSubtle: Color(hex: 0x8A6D42, alpha: 0.16),
        borderGold: Color(hex: 0xB08234, alpha: 0.78),
        innerSpecular: Color.white.opacity(0.74),
        text: Color(hex: 0x2B2118),
        textSecondary: Color(hex: 0x5C4C3C),
        textTertiary: Color(hex: 0x85735F),
        gold: Color(hex: 0x9C7535),
        goldBright: Color(hex: 0x7A5720),
        goldMuted: Color(hex: 0xB88B3E, alpha: 0.16),
        ctaTop: Color(hex: 0xC9A769),
        ctaMid: Color(hex: 0xB38D4D),
        ctaBottom: Color(hex: 0x947036),
        ctaText: Color(hex: 0xFFFDF8),
        ctaBorder: Color(hex: 0x7D5C28, alpha: 0.55),
        success: Color(hex: 0x1E6B45),
        successBg: Color(hex: 0x1E6B45, alpha: 0.14),
        danger: Color(hex: 0x9E2424),
        dangerBg: Color(hex: 0x9E2424, alpha: 0.13),
        ice: Color(hex: 0x24678A),
        iceBg: Color(hex: 0x24678A, alpha: 0.14),
        shadowColor: Color(hex: 0x18222E, alpha: 0.18),
        scrim: Color(hex: 0x19202B, alpha: 0.32),
        dishOuterTop: Color(hex: 0xFAF6EC),
        dishOuterBottom: Color(hex: 0xE2D7C1),
        dishWellTop: Color(hex: 0xD7CBB3),
        dishWellBottom: Color(hex: 0xF5EFE0),
        dieTop: Color(hex: 0xFFFDF7),
        dieBottom: Color(hex: 0xECE1C8),
        diePip: Color(hex: 0x3A2E22),
        diePipGarnet: Color(hex: 0xA82424)
    )

    /// Luminous Moonlit Smoked-Sapphire Night Glass
    public static let obsidianNight = VellumPalette(
        isDark: true,
        glassTint: Color(hex: 0x101B2C, alpha: 0.78),
        glassElevatedTint: Color(hex: 0x15243A, alpha: 0.88),
        glassDrawerTint: Color(hex: 0x0F1A2B, alpha: 0.92),
        surface: Color.white.opacity(0.075),
        surfaceHover: Color.white.opacity(0.13),
        cardIvory: Color(hex: 0x1B2B42, alpha: 0.90),
        cardIvoryHover: Color(hex: 0x223654, alpha: 0.96),
        cardIvoryBorder: Color(hex: 0xDDA958, alpha: 0.32),
        tarotPaperTop: Color(hex: 0xF7F1E2),
        tarotPaperBottom: Color(hex: 0xE7DBC2),
        tarotBorder: Color(hex: 0xC69F59, alpha: 0.86),
        tarotFiligree: Color(hex: 0xB8914E, alpha: 0.66),
        tarotInk: Color(hex: 0x261D15),
        tarotSubInk: Color(hex: 0x574838),
        border: Color(hex: 0xC8D8EC, alpha: 0.20),
        borderSubtle: Color(hex: 0xC8D8EC, alpha: 0.11),
        borderGold: Color(hex: 0xDDA958, alpha: 0.76),
        innerSpecular: Color.white.opacity(0.22),
        text: Color(hex: 0xF4ECD8),
        textSecondary: Color(hex: 0xC2C9D6),
        textTertiary: Color(hex: 0x8997AD),
        gold: Color(hex: 0xDDA958),
        goldBright: Color(hex: 0xF3CB82),
        goldMuted: Color(hex: 0xDDA958, alpha: 0.20),
        ctaTop: Color(hex: 0xDFB161),
        ctaMid: Color(hex: 0xC59445),
        ctaBottom: Color(hex: 0x9F722C),
        ctaText: Color(hex: 0x1A130B),
        ctaBorder: Color(hex: 0xF3CB82, alpha: 0.55),
        success: Color(hex: 0x5BD296),
        successBg: Color(hex: 0x22C55E, alpha: 0.18),
        danger: Color(hex: 0xF87171),
        dangerBg: Color(hex: 0xEF4444, alpha: 0.18),
        ice: Color(hex: 0x7DD3FC),
        iceBg: Color(hex: 0x38BDF8, alpha: 0.18),
        shadowColor: Color.black.opacity(0.42),
        scrim: Color(hex: 0x050912, alpha: 0.50),
        dishOuterTop: Color(hex: 0x2A3950),
        dishOuterBottom: Color(hex: 0x172234),
        dishWellTop: Color(hex: 0x101826),
        dishWellBottom: Color(hex: 0x22324A),
        dieTop: Color(hex: 0xF9F4E8),
        dieBottom: Color(hex: 0xDFD4BC),
        diePip: Color(hex: 0x2A2118),
        diePipGarnet: Color(hex: 0xB52828)
    )
}

public extension LightingTheme {
    var vellumPalette: VellumPalette {
        self == .obsidianNight ? .obsidianNight : .citadelDay
    }
}

// MARK: - Native macOS NSVisualEffectView Frosted Vibrancy Layer

public struct NSVisualEffectBackdrop: NSViewRepresentable {
    public let material: NSVisualEffectView.Material
    public let isDark: Bool

    public init(material: NSVisualEffectView.Material = .hudWindow, isDark: Bool) {
        self.material = material
        self.isDark = isDark
    }

    public func makeNSView(context: Context) -> NSVisualEffectView {
        let view = NSVisualEffectView()
        view.blendingMode = .withinWindow
        view.state = .active
        view.material = material
        view.appearance = NSAppearance(named: isDark ? .darkAqua : .aqua)
        return view
    }

    public func updateNSView(_ nsView: NSVisualEffectView, context: Context) {
        nsView.material = material
        nsView.appearance = NSAppearance(named: isDark ? .darkAqua : .aqua)
    }
}

// MARK: - Native Borderless Window Drag Strip (30pt Hover Titlebar Safe Zone)

public struct BorderlessWindowDragBar: NSViewRepresentable {
    public init() {}

    public func makeNSView(context: Context) -> WindowDragNSView {
        WindowDragNSView()
    }

    public func updateNSView(_ nsView: WindowDragNSView, context: Context) {}

    public final class WindowDragNSView: NSView {
        public override var mouseDownCanMoveWindow: Bool { true }

        public override func mouseDown(with event: NSEvent) {
            if event.clickCount == 2 {
                window?.zoom(nil)
            } else {
                window?.performDrag(with: event)
            }
        }
    }
}

// MARK: - Vellum Liquid Glass Surface Modifier

public struct VellumGlassModifier: ViewModifier {
    public let palette: VellumPalette
    public let cornerRadius: CGFloat
    public let elevated: Bool
    public let isDrawer: Bool
    public let goldHalo: Bool

    public func body(content: Content) -> some View {
        let tint = isDrawer
            ? palette.glassDrawerTint
            : (elevated ? palette.glassElevatedTint : palette.glassTint)

        content
            .background {
                ZStack {
                    if isDrawer {
                        Rectangle().fill(.regularMaterial)
                    } else {
                        Rectangle().fill(.ultraThinMaterial)
                    }
                    tint
                }
                .environment(\.colorScheme, palette.isDark ? .dark : .light)
                .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            }
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(
                        LinearGradient(
                            colors: goldHalo
                                ? [palette.borderGold, palette.gold.opacity(0.45), palette.borderGold]
                                : [palette.innerSpecular, palette.borderSubtle, palette.border],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        ),
                        lineWidth: goldHalo ? 1.5 : 0.85
                    )
            }
            .shadow(
                color: goldHalo ? palette.gold.opacity(0.36) : palette.shadowColor,
                radius: goldHalo ? 14 : (isDrawer ? 22 : 14),
                x: 0,
                y: goldHalo ? 4 : 8
            )
    }
}

public extension View {
    func vellumGlass(
        _ palette: VellumPalette,
        cornerRadius: CGFloat = 18,
        elevated: Bool = false,
        isDrawer: Bool = false,
        goldHalo: Bool = false
    ) -> some View {
        modifier(
            VellumGlassModifier(
                palette: palette,
                cornerRadius: cornerRadius,
                elevated: elevated,
                isDrawer: isDrawer,
                goldHalo: goldHalo
            )
        )
    }
}

// MARK: - Tactile Apple Spring Button Styles

public struct BurnishedGoldButtonStyle: ButtonStyle {
    public let palette: VellumPalette
    public let height: CGFloat
    public let cornerRadius: CGFloat

    public init(palette: VellumPalette, height: CGFloat = 40, cornerRadius: CGFloat = 12) {
        self.palette = palette
        self.height = height
        self.cornerRadius = cornerRadius
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(WCFonts.sans(height >= 40 ? 14 : 12.5, weight: .semibold))
            .foregroundStyle(palette.ctaText)
            .frame(height: height)
            .padding(.horizontal, height >= 40 ? 18 : 14)
            .background {
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(
                        LinearGradient(
                            colors: [palette.ctaTop, palette.ctaMid, palette.ctaBottom],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .overlay {
                        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                            .strokeBorder(
                                LinearGradient(
                                    colors: [Color.white.opacity(0.45), palette.ctaBorder],
                                    startPoint: .top,
                                    endPoint: .bottom
                                ),
                                lineWidth: 0.75
                            )
                    }
            }
            .shadow(color: palette.gold.opacity(0.34), radius: configuration.isPressed ? 3 : 8, x: 0, y: configuration.isPressed ? 1 : 4)
            .scaleEffect(configuration.isPressed ? 0.96 : 1.0)
            .animation(.spring(response: 0.22, dampingFraction: 0.72), value: configuration.isPressed)
    }
}

public struct VellumPillButtonStyle: ButtonStyle {
    public let palette: VellumPalette
    public let isActive: Bool
    public let height: CGFloat
    public let cornerRadius: CGFloat

    public init(
        palette: VellumPalette,
        isActive: Bool = false,
        height: CGFloat = 34,
        cornerRadius: CGFloat = 10
    ) {
        self.palette = palette
        self.isActive = isActive
        self.height = height
        self.cornerRadius = cornerRadius
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(WCFonts.sans(12, weight: .semibold))
            .foregroundStyle(isActive ? palette.goldBright : palette.text)
            .frame(height: height)
            .padding(.horizontal, 11)
            .background {
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(isActive ? palette.goldMuted : palette.cardIvory)
                    .overlay {
                        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                            .strokeBorder(
                                isActive ? palette.borderGold : palette.cardIvoryBorder,
                                lineWidth: isActive ? 1.0 : 0.65
                            )
                    }
            }
            .scaleEffect(configuration.isPressed ? 0.95 : 1.0)
            .animation(.spring(response: 0.20, dampingFraction: 0.74), value: configuration.isPressed)
    }
}

public struct VellumCircleButtonStyle: ButtonStyle {
    public let palette: VellumPalette
    public let isActive: Bool
    public let diameter: CGFloat

    public init(palette: VellumPalette, isActive: Bool = false, diameter: CGFloat = 36) {
        self.palette = palette
        self.isActive = isActive
        self.diameter = diameter
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(isActive ? palette.goldBright : palette.text)
            .frame(width: diameter, height: diameter)
            .background {
                ZStack {
                    Circle().fill(.ultraThinMaterial)
                    isActive ? palette.glassElevatedTint : palette.glassTint
                }
                .environment(\.colorScheme, palette.isDark ? .dark : .light)
                .clipShape(Circle())
            }
            .overlay {
                Circle()
                    .strokeBorder(
                        isActive ? palette.borderGold : palette.border,
                        lineWidth: isActive ? 1.25 : 0.8
                    )
            }
            .shadow(color: palette.shadowColor, radius: 8, x: 0, y: 4)
            .scaleEffect(configuration.isPressed ? 0.90 : 1.0)
            .animation(.spring(response: 0.22, dampingFraction: 0.70), value: configuration.isPressed)
    }
}

// MARK: - Native macOS Alabaster-Vellum Segmented Control (Plate 1)

public struct VellumSegmentedPicker<Option: Hashable>: View {
    public let options: [Option]
    @Binding public var selection: Option
    public let palette: VellumPalette
    public let label: (Option) -> String

    public init(
        options: [Option],
        selection: Binding<Option>,
        palette: VellumPalette,
        label: @escaping (Option) -> String
    ) {
        self.options = options
        self._selection = selection
        self.palette = palette
        self.label = label
    }

    public var body: some View {
        HStack(spacing: 3) {
            ForEach(options, id: \.self) { option in
                let isSelected = option == selection
                Button {
                    withAnimation(.spring(response: 0.24, dampingFraction: 0.8)) {
                        selection = option
                    }
                } label: {
                    Text(label(option))
                        .font(WCFonts.sans(12.5, weight: isSelected ? .semibold : .medium))
                        .foregroundStyle(isSelected ? palette.text : palette.textSecondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.82)
                        .frame(maxWidth: .infinity)
                        .frame(height: 30)
                        .background {
                            if isSelected {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .fill(palette.cardIvory)
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                                            .strokeBorder(palette.cardIvoryBorder, lineWidth: 0.65)
                                    }
                                    .shadow(color: palette.shadowColor.opacity(0.65), radius: 3, x: 0, y: 1)
                            }
                        }
                }
                .buttonStyle(.plain)
            }
        }
        .padding(3)
        .background {
            RoundedRectangle(cornerRadius: 11, style: .continuous)
                .fill(palette.surface)
                .overlay {
                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                        .strokeBorder(palette.borderSubtle, lineWidth: 0.6)
                }
        }
    }
}
