import SwiftUI

// MARK: - Bespoke Crisp Vector Heraldry for All 8 Great Houses (Zero Emojis!)

public enum HeraldicBadgeStyle: Sendable {
    /// Open sunlit watercolor crest (Plate 1 Lobby 4x2 ivory tile grid)
    case watercolor
    /// Heraldic heater shield (Plate 2 Left-edge House VP pills)
    case shield
}

public struct HouseHeraldicPalette: Sendable {
    public let primary: Color
    public let secondary: Color
    public let shieldFill: Color
    public let accent: Color

    public static func forHouseKey(_ key: String) -> HouseHeraldicPalette {
        switch key.lowercased() {
        case "stark":
            return HouseHeraldicPalette(
                primary: Color(hex: 0x4E5D6C),
                secondary: Color(hex: 0x2F3B47),
                shieldFill: Color(hex: 0xDCE3EA),
                accent: Color(hex: 0x6B8299)
            )
        case "lannister":
            return HouseHeraldicPalette(
                primary: Color(hex: 0x9C1F1F),
                secondary: Color(hex: 0xD4A23A),
                shieldFill: Color(hex: 0x8F1D1D),
                accent: Color(hex: 0xE5B952)
            )
        case "targaryen":
            return HouseHeraldicPalette(
                primary: Color(hex: 0xB82121),
                secondary: Color(hex: 0x1D1A1C),
                shieldFill: Color(hex: 0x1F1A1C),
                accent: Color(hex: 0xD63333)
            )
        case "baratheon":
            return HouseHeraldicPalette(
                primary: Color(hex: 0xC6921E),
                secondary: Color(hex: 0x262018),
                shieldFill: Color(hex: 0xE2B84A),
                accent: Color(hex: 0x2E251A)
            )
        case "tyrell":
            return HouseHeraldicPalette(
                primary: Color(hex: 0x2E6B3E),
                secondary: Color(hex: 0xD9A938),
                shieldFill: Color(hex: 0x2B5E38),
                accent: Color(hex: 0xE8BE54)
            )
        case "greyjoy":
            return HouseHeraldicPalette(
                primary: Color(hex: 0x3A4552),
                secondary: Color(hex: 0xC49A3D),
                shieldFill: Color(hex: 0x232B34),
                accent: Color(hex: 0xD9AE4E)
            )
        case "martell":
            return HouseHeraldicPalette(
                primary: Color(hex: 0xC4491D),
                secondary: Color(hex: 0xD99E26),
                shieldFill: Color(hex: 0xC85322),
                accent: Color(hex: 0xF0BE49)
            )
        case "arryn":
            return HouseHeraldicPalette(
                primary: Color(hex: 0x2A5B8C),
                secondary: Color(hex: 0xE8EFF7),
                shieldFill: Color(hex: 0x2B5C8F),
                accent: Color(hex: 0xF5F8FC)
            )
        default:
            return HouseHeraldicPalette(
                primary: Color(hex: 0x8C6B3B),
                secondary: Color(hex: 0xD4B06A),
                shieldFill: Color(hex: 0xE8DFCE),
                accent: Color(hex: 0x9C7535)
            )
        }
    }
}

/// Hand-crafted geometric SwiftUI Canvas heraldic crests for all 8 Great Houses
public struct HouseCrestView: View {
    public let houseKey: String
    public let style: HeraldicBadgeStyle
    public let size: CGFloat

    public init(houseKey: String, style: HeraldicBadgeStyle = .watercolor, size: CGFloat = 28) {
        self.houseKey = houseKey
        self.style = style
        self.size = size
    }

    public init(house: HouseId, style: HeraldicBadgeStyle = .watercolor, size: CGFloat = 28) {
        self.houseKey = house.rawValue
        self.style = style
        self.size = size
    }

    public var body: some View {
        let pal = HouseHeraldicPalette.forHouseKey(houseKey)
        Canvas { ctx, canvasSize in
            let w = canvasSize.width
            let h = canvasSize.height
            let s = min(w, h) / 48.0

            func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
                CGPoint(x: x * s, y: y * s)
            }

            if style == .shield {
                var shield = Path()
                shield.move(to: pt(8, 5))
                shield.addLine(to: pt(40, 5))
                shield.addLine(to: pt(40, 23))
                shield.addQuadCurve(to: pt(24, 44), control: pt(40, 36))
                shield.addQuadCurve(to: pt(8, 23), control: pt(8, 36))
                shield.closeSubpath()
                ctx.fill(shield, with: .color(pal.shieldFill))
                ctx.stroke(shield, with: .color(Color(hex: 0xA68654, alpha: 0.85)), lineWidth: 1.5 * s)
            }

            let fgColor: Color = {
                if style == .watercolor {
                    return pal.primary
                }
                switch houseKey.lowercased() {
                case "stark", "baratheon":
                    return pal.secondary
                case "targaryen":
                    return pal.accent
                default:
                    return pal.accent
                }
            }()

            let detailColor: Color = style == .watercolor ? pal.secondary : pal.shieldFill

            switch houseKey.lowercased() {
            case "stark":
                // Geometric Direwolf profile
                var wolf = Path()
                wolf.move(to: pt(14, 34))
                wolf.addLine(to: pt(15, 22))
                wolf.addLine(to: pt(13, 13))
                wolf.addLine(to: pt(20, 17))
                wolf.addLine(to: pt(25, 11))
                wolf.addLine(to: pt(28, 18))
                wolf.addLine(to: pt(37, 22))
                wolf.addLine(to: pt(34, 27))
                wolf.addLine(to: pt(29, 27))
                wolf.addLine(to: pt(32, 33))
                wolf.addLine(to: pt(23, 35))
                wolf.closeSubpath()
                ctx.fill(wolf, with: .color(fgColor))
                // Eye glint
                let eye = Path(ellipseIn: CGRect(x: 24.5 * s, y: 20.5 * s, width: 2.6 * s, height: 2.6 * s))
                ctx.fill(eye, with: .color(detailColor))

            case "lannister":
                // Heraldic Lion Mane & Crown
                var mane = Path()
                for i in 0..<10 {
                    let angle = Double(i) * (.pi * 2.0 / 10.0) - .pi / 2.0
                    let rOuter: CGFloat = 14.0
                    let rInner: CGFloat = 10.2
                    let ox = 24 + cos(angle) * rOuter
                    let oy = 25 + sin(angle) * rOuter
                    let midAngle = angle + .pi / 10.0
                    let ix = 24 + cos(midAngle) * rInner
                    let iy = 25 + sin(midAngle) * rInner
                    if i == 0 { mane.move(to: pt(ox, oy)) } else { mane.addLine(to: pt(ox, oy)) }
                    mane.addLine(to: pt(ix, iy))
                }
                mane.closeSubpath()
                ctx.fill(mane, with: .color(style == .watercolor ? Color(hex: 0xC6932E) : fgColor))
                let face = Path(ellipseIn: CGRect(x: 17 * s, y: 18 * s, width: 14 * s, height: 14 * s))
                ctx.fill(face, with: .color(style == .watercolor ? pal.primary : pal.shieldFill.opacity(0.25)))
                // Crown
                var crown = Path()
                crown.move(to: pt(17, 14))
                crown.addLine(to: pt(19, 9))
                crown.addLine(to: pt(24, 12))
                crown.addLine(to: pt(29, 9))
                crown.addLine(to: pt(31, 14))
                crown.closeSubpath()
                ctx.fill(crown, with: .color(fgColor))

            case "targaryen":
                // Coiled Crimson Dragon Wings & Crest
                var wings = Path()
                wings.move(to: pt(24, 12))
                wings.addCurve(to: pt(10, 21), control1: pt(16, 12), control2: pt(11, 15))
                wings.addLine(to: pt(15, 25))
                wings.addLine(to: pt(11, 31))
                wings.addLine(to: pt(24, 38))
                wings.addLine(to: pt(37, 31))
                wings.addLine(to: pt(33, 25))
                wings.addLine(to: pt(38, 21))
                wings.addCurve(to: pt(24, 12), control1: pt(37, 15), control2: pt(32, 12))
                wings.closeSubpath()
                ctx.fill(wings, with: .color(fgColor))
                // Inner spire & eye
                var core = Path()
                core.move(to: pt(24, 17))
                core.addLine(to: pt(28, 26))
                core.addLine(to: pt(24, 34))
                core.addLine(to: pt(20, 26))
                core.closeSubpath()
                ctx.fill(core, with: .color(detailColor.opacity(0.65)))

            case "baratheon":
                // Crowned Stag Head & Antlers
                var antlers = Path()
                antlers.move(to: pt(21, 20))
                antlers.addCurve(to: pt(11, 11), control1: pt(15, 19), control2: pt(12, 15))
                antlers.move(to: pt(16, 17))
                antlers.addLine(to: pt(16, 11))
                antlers.move(to: pt(27, 20))
                antlers.addCurve(to: pt(37, 11), control1: pt(33, 19), control2: pt(36, 15))
                antlers.move(to: pt(32, 17))
                antlers.addLine(to: pt(32, 11))
                ctx.stroke(antlers, with: .color(fgColor), style: StrokeStyle(lineWidth: 2.4 * s, lineCap: .round))

                var head = Path()
                head.move(to: pt(19, 20))
                head.addLine(to: pt(29, 20))
                head.addLine(to: pt(27, 35))
                head.addLine(to: pt(24, 38))
                head.addLine(to: pt(21, 35))
                head.closeSubpath()
                ctx.fill(head, with: .color(fgColor))

                var crown = Path()
                crown.move(to: pt(20, 17))
                crown.addLine(to: pt(21, 13))
                crown.addLine(to: pt(24, 15))
                crown.addLine(to: pt(27, 13))
                crown.addLine(to: pt(28, 17))
                crown.closeSubpath()
                ctx.fill(crown, with: .color(style == .watercolor ? Color(hex: 0xD4A23A) : Color(hex: 0x9E2424)))

            case "tyrell":
                // Golden Rose of Highgarden
                for i in 0..<6 {
                    let angle = Double(i) * (.pi / 3.0)
                    let cx = 24 + cos(angle) * 7.2
                    let cy = 24 + sin(angle) * 7.2
                    let petal = Path(ellipseIn: CGRect(x: (cx - 5.2) * s, y: (cy - 5.2) * s, width: 10.4 * s, height: 10.4 * s))
                    ctx.fill(petal, with: .color(style == .watercolor ? Color(hex: 0xD9A938) : fgColor))
                    ctx.stroke(petal, with: .color(pal.primary), lineWidth: 1.0 * s)
                }
                let center = Path(ellipseIn: CGRect(x: 19 * s, y: 19 * s, width: 10 * s, height: 10 * s))
                ctx.fill(center, with: .color(pal.primary))
                let pip = Path(ellipseIn: CGRect(x: 22 * s, y: 22 * s, width: 4 * s, height: 4 * s))
                ctx.fill(pip, with: .color(Color(hex: 0xF5D97E)))

            case "greyjoy":
                // Ironborn Kraken Silhouette & Tentacles
                var mantle = Path()
                mantle.move(to: pt(24, 10))
                mantle.addCurve(to: pt(31, 22), control1: pt(30, 12), control2: pt(32, 18))
                mantle.addLine(to: pt(17, 22))
                mantle.addCurve(to: pt(24, 10), control1: pt(16, 18), control2: pt(18, 12))
                mantle.closeSubpath()
                ctx.fill(mantle, with: .color(fgColor))
                var tentacles = Path()
                for offset in [-9.0, -4.5, 0.0, 4.5, 9.0] {
                    tentacles.move(to: pt(24 + offset * 0.5, 22))
                    tentacles.addQuadCurve(
                        to: pt(24 + offset * 1.35, 37),
                        control: pt(24 + offset * 1.5, 29)
                    )
                }
                ctx.stroke(tentacles, with: .color(fgColor), style: StrokeStyle(lineWidth: 2.2 * s, lineCap: .round))

            case "martell":
                // Dornish Radiant Sun Pierced by Golden Spear
                var rays = Path()
                for i in 0..<8 {
                    let a = Double(i) * (.pi / 4.0)
                    let ox = 24 + cos(a) * 14
                    let oy = 24 + sin(a) * 14
                    let a1 = a - 0.18
                    let a2 = a + 0.18
                    rays.move(to: pt(24 + cos(a1) * 7.5, 24 + sin(a1) * 7.5))
                    rays.addLine(to: pt(ox, oy))
                    rays.addLine(to: pt(24 + cos(a2) * 7.5, 24 + sin(a2) * 7.5))
                    rays.closeSubpath()
                }
                ctx.fill(rays, with: .color(fgColor))
                let disc = Path(ellipseIn: CGRect(x: 17 * s, y: 17 * s, width: 14 * s, height: 14 * s))
                ctx.fill(disc, with: .color(style == .watercolor ? Color(hex: 0xD99E26) : pal.accent))
                var spear = Path()
                spear.move(to: pt(11, 37))
                spear.addLine(to: pt(37, 11))
                ctx.stroke(spear, with: .color(style == .watercolor ? Color(hex: 0x7E2514) : Color.white), style: StrokeStyle(lineWidth: 2.3 * s, lineCap: .round))

            case "arryn":
                // Soaring Falcon & Crescent Moon
                var moon = Path()
                moon.addArc(center: pt(24, 25), radius: 11 * s, startAngle: .degrees(30), endAngle: .degrees(260), clockwise: false)
                ctx.stroke(moon, with: .color(fgColor), style: StrokeStyle(lineWidth: 2.8 * s, lineCap: .round))
                var falcon = Path()
                falcon.move(to: pt(14, 21))
                falcon.addQuadCurve(to: pt(24, 23), control: pt(19, 15))
                falcon.addQuadCurve(to: pt(35, 17), control: pt(29, 15))
                falcon.addQuadCurve(to: pt(25, 29), control: pt(31, 26))
                falcon.addLine(to: pt(22, 34))
                falcon.addLine(to: pt(21, 27))
                falcon.closeSubpath()
                ctx.fill(falcon, with: .color(fgColor))

            default:
                let circle = Path(ellipseIn: CGRect(x: 14 * s, y: 14 * s, width: 20 * s, height: 20 * s))
                ctx.fill(circle, with: .color(fgColor))
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// MARK: - Crisp Vector Resource Emblem Icon

public struct ResourceGlyphView: View {
    public let resourceKey: String
    public let size: CGFloat

    public init(resourceKey: String, size: CGFloat = 18) {
        self.resourceKey = resourceKey
        self.size = size
    }

    public init(resource: ResourceType, size: CGFloat = 18) {
        self.resourceKey = resource.rawValue
        self.size = size
    }

    private var tint: Color {
        switch resourceKey.lowercased() {
        case "lumber": return Color(hex: 0x2F6B3E)
        case "brick": return Color(hex: 0xB34A2F)
        case "wool": return Color(hex: 0x6F8C42)
        case "grain": return Color(hex: 0xC9952C)
        case "ore": return Color(hex: 0x4E5C6E)
        default: return Color(hex: 0x9C7535)
        }
    }

    private var sfSymbol: String {
        switch resourceKey.lowercased() {
        case "lumber": return "tree.fill"
        case "brick": return "square.grid.2x2.fill"
        case "wool": return "cloud.fill"
        case "grain": return "leaf.fill"
        case "ore": return "mountain.2.fill"
        default: return "circle.fill"
        }
    }

    public var body: some View {
        ZStack {
            Circle()
                .fill(tint.opacity(0.18))
                .overlay {
                    Circle().strokeBorder(tint.opacity(0.55), lineWidth: 0.75)
                }
            Image(systemName: sfSymbol)
                .font(.system(size: size * 0.52, weight: .semibold))
                .foregroundStyle(tint)
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Sculpted Bone-Ivory Die Face (Plate 2 Ceramic Dice Dish)

public struct SculptedDieView: View {
    public let value: Int
    public let palette: VellumPalette
    public let size: CGFloat

    public init(value: Int, palette: VellumPalette, size: CGFloat = 26) {
        self.value = max(1, min(6, value))
        self.palette = palette
        self.size = size
    }

    private var pips: [(CGFloat, CGFloat)] {
        switch value {
        case 1: return [(0.5, 0.5)]
        case 2: return [(0.28, 0.28), (0.72, 0.72)]
        case 3: return [(0.26, 0.26), (0.5, 0.5), (0.74, 0.74)]
        case 4: return [(0.28, 0.28), (0.72, 0.28), (0.28, 0.72), (0.72, 0.72)]
        case 5: return [(0.27, 0.27), (0.73, 0.27), (0.5, 0.5), (0.27, 0.73), (0.73, 0.73)]
        default: return [(0.28, 0.24), (0.72, 0.24), (0.28, 0.5), (0.72, 0.5), (0.28, 0.76), (0.72, 0.76)]
        }
    }

    public var body: some View {
        let isGarnet = value == 1 || value == 4
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.24, style: .continuous)
                .fill(
                    LinearGradient(
                        colors: [palette.dieTop, palette.dieBottom],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .overlay {
                    RoundedRectangle(cornerRadius: size * 0.24, style: .continuous)
                        .strokeBorder(Color(hex: 0xA68654, alpha: 0.45), lineWidth: 0.7)
                }
                .shadow(color: Color.black.opacity(0.24), radius: 3, x: 0, y: 2)

            Canvas { ctx, s in
                let r = (value == 1 ? 0.13 : 0.095) * min(s.width, s.height)
                let color = isGarnet ? palette.diePipGarnet : palette.diePip
                for (nx, ny) in pips {
                    let rect = CGRect(x: nx * s.width - r, y: ny * s.height - r, width: r * 2, height: r * 2)
                    ctx.fill(Path(ellipseIn: rect), with: .color(color))
                }
            }
        }
        .frame(width: size, height: size)
    }
}

// MARK: - Iron Throne Embossed Emblem (Tarot Card Back)

public struct IronThroneEmblemView: View {
    public let size: CGFloat
    public let color: Color

    public init(size: CGFloat = 56, color: Color = Color(hex: 0x9C7535)) {
        self.size = size
        self.color = color
    }

    public var body: some View {
        Canvas { ctx, s in
            let k = min(s.width, s.height) / 64.0
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * k, y: y * k) }
            // Radiant fan of forged swords forming the Iron Throne silhouette
            let blades: [(CGFloat, CGFloat, CGFloat)] = [
                (32, 6, 46), (26, 10, 46), (38, 10, 46),
                (20, 15, 48), (44, 15, 48), (15, 22, 50), (49, 22, 50)
            ]
            var path = Path()
            for (x, topY, botY) in blades {
                path.move(to: p(x, topY))
                path.addLine(to: p(x, botY))
            }
            ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 2.1 * k, lineCap: .round))

            // Seat & stepped dais
            var seat = Path()
            seat.move(to: p(18, 38))
            seat.addLine(to: p(46, 38))
            seat.addLine(to: p(52, 56))
            seat.addLine(to: p(12, 56))
            seat.closeSubpath()
            ctx.fill(seat, with: .color(color.opacity(0.24)))
            ctx.stroke(seat, with: .color(color), lineWidth: 1.8 * k)
        }
        .frame(width: size, height: size)
    }
}
