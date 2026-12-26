import AppKit
import CoreGraphics
import Foundation

// ============================================================================
// Seamless Procedural Watercolor & Gouache PBR Texture Library (0 KB on Disk)
// Generates and caches all 14 seamless textures matching `TEXTURE_MAP` in
// `scripts/export_native_assets.mjs` plus GPU weather mist & particle sprites.
// ============================================================================

public enum WCProceduralTextureId: UInt8, CaseIterable, Sendable {
    case none = 0
    case foliage = 1
    case stone = 2
    case stucco = 3
    case bark = 4
    case shingle = 5
    case terracotta = 6
    case meadow = 7
    case wheat = 8
    case rock = 9
    case sand = 10
    case ice = 11
    case coastline = 12
    case contactShadow = 13
    case wood = 14
    case roadDecal = 15
    case courtyardDecal = 16
    case roadDirtTrack = 17   // Outlanders worn packed-earth dirt track w/ soft cart ruts (Stark / Greyjoy)
    case roadFlagstone = 18   // Smooth fitted honey-limestone paving lane (Lannister / Arryn)
    case roadSlatePave = 19   // Smooth weathered ash-slate Crownlands road (Targaryen / Baratheon)
    case roadGardenLane = 20  // Sunlit terracotta-sandstone & packed-ochre garden lane (Tyrell / Martell)

    public var isGroundDecal: Bool {
        switch self {
        case .roadDecal, .courtyardDecal, .roadDirtTrack, .roadFlagstone, .roadSlatePave, .roadGardenLane:
            return true
        default:
            return false
        }
    }
}

@MainActor
public final class ProceduralTextureLibrary {
    public static let shared = ProceduralTextureLibrary()

    private var textures: [WCProceduralTextureId: NSImage] = [:]
    private var cachedMistSprite: NSImage?
    private var cachedParticleSprite: NSImage?

    private init() {}

    public func texture(for id: WCProceduralTextureId) -> NSImage? {
        guard id != .none else { return nil }
        if let existing = textures[id] {
            return existing
        }
        let generated = generateTexture(for: id)
        textures[id] = generated
        return generated
    }

    public func mistWispImage() -> NSImage {
        if let cached = cachedMistSprite { return cached }
        let img = renderMistWispTexture()
        cachedMistSprite = img
        return img
    }

    public func particleSpriteImage() -> NSImage {
        if let cached = cachedParticleSprite { return cached }
        let img = renderParticleSpriteTexture()
        cachedParticleSprite = img
        return img
    }

    // MARK: - Deterministic Seeded PRNG (SplitMix64)

    private struct SeededRNG {
        var state: UInt64

        init(seed: UInt64) {
            self.state = seed &+ 0x9E37_79B9_7F4A_7C15
        }

        mutating func nextUInt64() -> UInt64 {
            state &+= 0x9E37_79B9_7F4A_7C15
            var z = state
            z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
            z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
            return z ^ (z >> 31)
        }

        mutating func nextCGFloat() -> CGFloat {
            CGFloat(nextUInt64() & 0x00FF_FFFF) / CGFloat(0x0100_0000)
        }

        mutating func range(_ lo: CGFloat, _ hi: CGFloat) -> CGFloat {
            lo + (hi - lo) * nextCGFloat()
        }
    }

    // MARK: - CoreGraphics Canvas Helper

    private func makeImage(size: Int, draw: (CGContext, CGFloat) -> Void) -> NSImage {
        let s = CGFloat(size)
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        let bitmapInfo = CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
        guard let ctx = CGContext(
            data: nil,
            width: size,
            height: size,
            bitsPerComponent: 8,
            bytesPerRow: size * 4,
            space: colorSpace,
            bitmapInfo: bitmapInfo
        ) else {
            return NSImage(size: NSSize(width: s, height: s))
        }
        ctx.setAllowsAntialiasing(true)
        ctx.setShouldAntialias(true)
        draw(ctx, s)
        guard let cgImage = ctx.makeImage() else {
            return NSImage(size: NSSize(width: s, height: s))
        }
        return NSImage(cgImage: cgImage, size: NSSize(width: s, height: s))
    }

    /// Draws wrapped 3x3 tiled dabs so textures tile seamlessly across hexes & roofs.
    private func drawTiled(size: CGFloat, body: (CGFloat, CGFloat) -> Void) {
        for ox in [-size, 0, size] {
            for oy in [-size, 0, size] {
                body(ox, oy)
            }
        }
    }

    private func fillPaperWash(
        _ ctx: CGContext,
        size: CGFloat,
        base: (CGFloat, CGFloat, CGFloat),
        variance: CGFloat,
        rng: inout SeededRNG
    ) {
        ctx.setFillColor(CGColor(srgbRed: base.0, green: base.1, blue: base.2, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))

        // Soft wet-on-wet gouache blotches
        for _ in 0..<75 {
            let x = rng.range(0, size)
            let y = rng.range(0, size)
            let r = rng.range(size * 0.05, size * 0.18)
            let delta = rng.range(-variance, variance)
            let cr = max(0, min(1, base.0 + delta))
            let cg = max(0, min(1, base.1 + delta * 0.95))
            let cb = max(0, min(1, base.2 + delta * 0.88))
            let alpha = rng.range(0.08, 0.22)
            ctx.setFillColor(CGColor(srgbRed: cr, green: cg, blue: cb, alpha: alpha))
            drawTiled(size: size) { ox, oy in
                ctx.fillEllipse(in: CGRect(x: x + ox - r, y: y + oy - r, width: r * 2, height: r * 2))
            }
        }

        // Fine cold-pressed cotton paper tooth speckles
        for _ in 0..<420 {
            let x = rng.range(0, size)
            let y = rng.range(0, size)
            let w = rng.range(1.2, 3.2)
            let light = rng.nextCGFloat() > 0.5
            ctx.setFillColor(
                CGColor(
                    srgbRed: light ? 1.0 : 0.16,
                    green: light ? 0.98 : 0.12,
                    blue: light ? 0.92 : 0.09,
                    alpha: rng.range(0.03, 0.08)
                )
            )
            ctx.fill(CGRect(x: x, y: y, width: w, height: w))
        }
    }

    // MARK: - 14 Material Textures

    private func generateTexture(for id: WCProceduralTextureId) -> NSImage {
        let texSize = id == .contactShadow ? 256 : 768
        var rng = SeededRNG(seed: UInt64(id.rawValue) &* 7919 &+ 42)

        switch id {
        case .none:
            return NSImage(size: NSSize(width: 4, height: 4))

        case .contactShadow:
            return makeImage(size: texSize) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let center = CGPoint(x: s * 0.5, y: s * 0.5)
                let colors = [
                    CGColor(srgbRed: 0.16, green: 0.11, blue: 0.08, alpha: 0.54),
                    CGColor(srgbRed: 0.18, green: 0.13, blue: 0.10, alpha: 0.28),
                    CGColor(srgbRed: 0.18, green: 0.13, blue: 0.10, alpha: 0.0),
                ] as CFArray
                let locs: [CGFloat] = [0.0, 0.55, 1.0]
                if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: locs) {
                    ctx.drawRadialGradient(
                        grad,
                        startCenter: center,
                        startRadius: 0,
                        endCenter: center,
                        endRadius: s * 0.48,
                        options: []
                    )
                }
            }

        case .foliage:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.86, 0.89, 0.82), variance: 0.10, rng: &rng)
                for _ in 0..<260 {
                    let x = rng.range(0, s)
                    let y = rng.range(0, s)
                    let rx = rng.range(5, 16)
                    let ry = rng.range(3, 10)
                    let shade = rng.range(0.70, 1.04)
                    ctx.setFillColor(
                        CGColor(
                            srgbRed: min(1, 0.80 * shade),
                            green: min(1, 0.88 * shade),
                            blue: min(1, 0.76 * shade),
                            alpha: rng.range(0.24, 0.50)
                        )
                    )
                    drawTiled(size: s) { ox, oy in
                        ctx.fillEllipse(in: CGRect(x: x + ox - rx, y: y + oy - ry, width: rx * 2, height: ry * 2))
                    }
                }
            }

        case .stone:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.86, 0.84, 0.80), variance: 0.08, rng: &rng)
                let rows = 8
                let rowH = s / CGFloat(rows)
                for r in 0..<rows {
                    let y = CGFloat(r) * rowH
                    let cols = 4
                    let colW = s / CGFloat(cols)
                    let offset = (r % 2 == 0) ? 0 : colW * 0.5
                    for c in -1...cols {
                        let x = CGFloat(c) * colW + offset
                        let tone = rng.range(0.78, 0.97)
                        ctx.setFillColor(
                            CGColor(
                                srgbRed: tone,
                                green: tone * 0.98,
                                blue: tone * 0.94,
                                alpha: 0.55
                            )
                        )
                        let rect = CGRect(x: x + 2, y: y + 2, width: colW - 4, height: rowH - 4)
                        ctx.fill(rect)
                        ctx.setStrokeColor(CGColor(srgbRed: 0.34, green: 0.28, blue: 0.23, alpha: 0.42))
                        ctx.setLineWidth(1.6)
                        ctx.stroke(rect)
                    }
                }
            }

        case .stucco:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.94, 0.91, 0.84), variance: 0.06, rng: &rng)
                for _ in 0..<110 {
                    let x = rng.range(0, s)
                    let y = rng.range(0, s)
                    let w = rng.range(18, 46)
                    let h = rng.range(8, 22)
                    let tone = rng.range(0.86, 0.99)
                    ctx.setFillColor(CGColor(srgbRed: tone, green: tone * 0.97, blue: tone * 0.90, alpha: 0.18))
                    drawTiled(size: s) { ox, oy in
                        ctx.fillEllipse(in: CGRect(x: x + ox, y: y + oy, width: w, height: h))
                    }
                }
            }

        case .bark, .wood:
            let baseRGB: (CGFloat, CGFloat, CGFloat) = id == .wood ? (0.88, 0.82, 0.74) : (0.80, 0.75, 0.69)
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: baseRGB, variance: 0.08, rng: &rng)
                let lines = id == .wood ? 52 : 68
                for i in 0..<lines {
                    let x = (CGFloat(i) / CGFloat(lines)) * s + rng.range(-2.5, 2.5)
                    let dark = rng.nextCGFloat() > 0.35
                    ctx.setStrokeColor(
                        CGColor(
                            srgbRed: dark ? 0.36 : 0.94,
                            green: dark ? 0.26 : 0.89,
                            blue: dark ? 0.18 : 0.80,
                            alpha: rng.range(0.14, 0.34)
                        )
                    )
                    ctx.setLineWidth(rng.range(1.0, 2.8))
                    ctx.beginPath()
                    ctx.move(to: CGPoint(x: x, y: 0))
                    ctx.addCurve(
                        to: CGPoint(x: x, y: s),
                        control1: CGPoint(x: x + rng.range(-5, 5), y: s * 0.33),
                        control2: CGPoint(x: x + rng.range(-5, 5), y: s * 0.67)
                    )
                    ctx.strokePath()
                }
            }

        case .shingle, .terracotta:
            let isTerra = id == .terracotta
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(
                    ctx,
                    size: s,
                    base: isTerra ? (0.91, 0.84, 0.78) : (0.84, 0.85, 0.87),
                    variance: 0.08,
                    rng: &rng
                )
                let rows = 10
                let cols = 8
                let rowH = s / CGFloat(rows)
                let colW = s / CGFloat(cols)
                for r in 0..<rows {
                    let y = CGFloat(r) * rowH
                    let shift = (r % 2 == 0) ? 0 : colW * 0.5
                    for c in -1...cols {
                        let x = CGFloat(c) * colW + shift
                        let shade = rng.range(0.76, 0.98)
                        ctx.setFillColor(
                            CGColor(
                                srgbRed: shade * (isTerra ? 1.0 : 0.94),
                                green: shade * (isTerra ? 0.92 : 0.96),
                                blue: shade * (isTerra ? 0.86 : 1.0),
                                alpha: 0.55
                            )
                        )
                        let rect = CGRect(x: x + 1.5, y: y + 1.5, width: colW - 3, height: rowH - 2)
                        ctx.fill(rect)
                        ctx.setStrokeColor(CGColor(srgbRed: 0.25, green: 0.19, blue: 0.15, alpha: 0.45))
                        ctx.setLineWidth(1.4)
                        ctx.stroke(rect)
                    }
                }
            }

        case .meadow:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.89, 0.92, 0.84), variance: 0.08, rng: &rng)
                for _ in 0..<240 {
                    let x = rng.range(0, s)
                    let y = rng.range(0, s)
                    let len = rng.range(6, 16)
                    let tilt = rng.range(-4, 4)
                    ctx.setStrokeColor(
                        CGColor(
                            srgbRed: rng.range(0.62, 0.82),
                            green: rng.range(0.74, 0.92),
                            blue: rng.range(0.55, 0.72),
                            alpha: rng.range(0.22, 0.42)
                        )
                    )
                    ctx.setLineWidth(rng.range(1.0, 2.2))
                    ctx.beginPath()
                    ctx.move(to: CGPoint(x: x, y: y))
                    ctx.addLine(to: CGPoint(x: x + tilt, y: y + len))
                    ctx.strokePath()
                }
            }

        case .wheat:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.94, 0.90, 0.78), variance: 0.08, rng: &rng)
                for row in 0..<18 {
                    let y = (CGFloat(row) / 18.0) * s
                    ctx.setStrokeColor(CGColor(srgbRed: 0.76, green: 0.64, blue: 0.36, alpha: 0.30))
                    ctx.setLineWidth(2.4)
                    ctx.beginPath()
                    ctx.move(to: CGPoint(x: 0, y: y))
                    ctx.addLine(to: CGPoint(x: s, y: y + rng.range(-3, 3)))
                    ctx.strokePath()
                }
                for _ in 0..<220 {
                    let x = rng.range(0, s)
                    let y = rng.range(0, s)
                    ctx.setFillColor(CGColor(srgbRed: 0.98, green: 0.91, blue: 0.68, alpha: 0.35))
                    ctx.fillEllipse(in: CGRect(x: x, y: y, width: 6, height: 2.5))
                }
            }

        case .rock:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.84, 0.83, 0.81), variance: 0.11, rng: &rng)
                for _ in 0..<95 {
                    let x = rng.range(0, s)
                    let y = rng.range(0, s)
                    let dx = rng.range(18, 64)
                    let dy = rng.range(-18, 18)
                    ctx.setStrokeColor(CGColor(srgbRed: 0.28, green: 0.24, blue: 0.21, alpha: rng.range(0.14, 0.32)))
                    ctx.setLineWidth(rng.range(1.2, 3.0))
                    ctx.beginPath()
                    ctx.move(to: CGPoint(x: x, y: y))
                    ctx.addLine(to: CGPoint(x: x + dx, y: y + dy))
                    ctx.strokePath()
                }
            }

        case .sand:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.94, 0.89, 0.78), variance: 0.06, rng: &rng)
                for i in 0..<14 {
                    let y = (CGFloat(i) / 14.0) * s
                    ctx.setStrokeColor(CGColor(srgbRed: 0.78, green: 0.66, blue: 0.48, alpha: 0.26))
                    ctx.setLineWidth(3.2)
                    ctx.beginPath()
                    ctx.move(to: CGPoint(x: 0, y: y))
                    ctx.addCurve(
                        to: CGPoint(x: s, y: y),
                        control1: CGPoint(x: s * 0.33, y: y + 9),
                        control2: CGPoint(x: s * 0.67, y: y - 9)
                    )
                    ctx.strokePath()
                }
            }

        case .ice:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.90, 0.95, 0.99), variance: 0.07, rng: &rng)
                for _ in 0..<70 {
                    let x = rng.range(0, s)
                    let y = rng.range(0, s)
                    let dx = rng.range(-36, 36)
                    let dy = rng.range(-36, 36)
                    ctx.setStrokeColor(CGColor(srgbRed: 0.68, green: 0.85, blue: 0.96, alpha: rng.range(0.18, 0.40)))
                    ctx.setLineWidth(rng.range(0.9, 2.2))
                    ctx.beginPath()
                    ctx.move(to: CGPoint(x: x, y: y))
                    ctx.addLine(to: CGPoint(x: x + dx, y: y + dy))
                    ctx.strokePath()
                }
            }

        case .coastline:
            return makeImage(size: texSize) { ctx, s in
                fillPaperWash(ctx, size: s, base: (0.91, 0.89, 0.83), variance: 0.09, rng: &rng)
            }

        case .roadDecal, .roadDirtTrack:
            // Outlanders-Style Worn Packed-Earth Dirt Track (#B99669 / #C2A476):
            // Warm beaten earth + subtle twin dark-earth cart-wheel ruts + soft feathered verges — ZERO polka-dot pebbles!
            let isWorldLane = (id == .roadDecal)
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()

                // 1. Organic wavy-verge warm packed-earth soil bed (melts invisibly into olive meadow!)
                let baseR: CGFloat = isWorldLane ? 0.761 : 0.725
                let baseG: CGFloat = isWorldLane ? 0.643 : 0.588
                let baseB: CGFloat = isWorldLane ? 0.463 : 0.412
                for i in 0..<56 {
                    let t = CGFloat(i) / 55.0
                    let cx = t * s
                    let sway = sin(t * .pi * 2.0) * (s * 0.032) + cos(t * .pi * 4.0) * (s * 0.015)
                    let cy = s * 0.5 + sway + rng.range(-5, 5)
                    let rad = rng.range(s * 0.25, s * 0.32)
                    let colors = [
                        CGColor(srgbRed: baseR, green: baseG, blue: baseB, alpha: 0.44),
                        CGColor(srgbRed: baseR * 0.94, green: baseG * 0.93, blue: baseB * 0.90, alpha: 0.24),
                        CGColor(srgbRed: baseR * 0.88, green: baseG * 0.88, blue: baseB * 0.84, alpha: 0.0),
                    ] as CFArray
                    if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 0.56, 1.0]) {
                        let pt = CGPoint(x: cx, y: cy)
                        ctx.drawRadialGradient(grad, startCenter: pt, startRadius: 4, endCenter: pt, endRadius: rad, options: [])
                    }
                }

                // 2. Subtle warm sunlit center crown + soft twin darker beaten cart-wheel ruts (#9D7B50)
                let crownColors = [
                    CGColor(srgbRed: 0.83, green: 0.73, blue: 0.55, alpha: 0.0),
                    CGColor(srgbRed: 0.83, green: 0.73, blue: 0.55, alpha: 0.34),
                    CGColor(srgbRed: 0.83, green: 0.73, blue: 0.55, alpha: 0.0),
                ] as CFArray
                if let cGrad = CGGradient(colorsSpace: cs, colors: crownColors, locations: [0.36, 0.50, 0.64]) {
                    ctx.drawLinearGradient(cGrad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: 0, y: s), options: [])
                }
                for rutOffset in [-0.115 as CGFloat, 0.115 as CGFloat] {
                    ctx.beginPath()
                    for step in 0...32 {
                        let t = CGFloat(step) / 32.0
                        let x = t * s
                        let sway = sin(t * .pi * 2.0) * (s * 0.032) + cos(t * .pi * 4.0) * (s * 0.015)
                        let y = s * (0.5 + rutOffset) + sway
                        if step == 0 { ctx.move(to: CGPoint(x: x, y: y)) }
                        else { ctx.addLine(to: CGPoint(x: x, y: y)) }
                    }
                    ctx.setStrokeColor(CGColor(srgbRed: 0.54, green: 0.42, blue: 0.27, alpha: 0.28))
                    ctx.setLineWidth(s * 0.045)
                    ctx.setLineCap(.round)
                    ctx.strokePath()
                }

                // 3. Soft organic soil grain washes (NO polka-dot stones!)
                for _ in 0..<110 {
                    let cx = rng.range(s * 0.04, s * 0.96)
                    let cy = s * 0.5 + rng.range(-s * 0.22, s * 0.22)
                    let rw = rng.range(10, 26)
                    let rh = rng.range(4, 11)
                    let warm = rng.nextCGFloat() > 0.48
                    ctx.setFillColor(
                        CGColor(
                            srgbRed: warm ? 0.84 : 0.58,
                            green: warm ? 0.74 : 0.47,
                            blue: warm ? 0.56 : 0.33,
                            alpha: rng.range(0.08, 0.17)
                        )
                    )
                    ctx.fillEllipse(in: CGRect(x: cx - rw * 0.5, y: cy - rh * 0.5, width: rw, height: rh))
                }

                // 4. Soft feathered ends so roads blend seamlessly into villages & cross-hex lanes
                ctx.setBlendMode(.destinationIn)
                let endColors = [
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                ] as CFArray
                if let eGrad = CGGradient(colorsSpace: cs, colors: endColors, locations: [0.0, 0.09, 0.91, 1.0]) {
                    ctx.drawLinearGradient(eGrad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: s, y: 0), options: [])
                }
            }

        case .roadFlagstone:
            // Outlanders Smooth Fitted Honey-Limestone Paving Lane (#D4C29A, Lannister / Arryn — ZERO polka-dot pebbles!)
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()

                // Soft warm earth verge fading out to grass
                let verge = [
                    CGColor(srgbRed: 0.76, green: 0.69, blue: 0.53, alpha: 0.0),
                    CGColor(srgbRed: 0.81, green: 0.74, blue: 0.58, alpha: 0.82),
                    CGColor(srgbRed: 0.84, green: 0.77, blue: 0.61, alpha: 0.96),
                    CGColor(srgbRed: 0.81, green: 0.74, blue: 0.58, alpha: 0.82),
                    CGColor(srgbRed: 0.76, green: 0.69, blue: 0.53, alpha: 0.0),
                ] as CFArray
                if let g = CGGradient(colorsSpace: cs, colors: verge, locations: [0.10, 0.26, 0.50, 0.74, 0.90]) {
                    ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: 0), end: CGPoint(x: 0, y: s), options: [])
                }

                // Continuous flush fitted warm sandstone slabs with whisper-fine warm mortar hairlines (zero dark polka dots!)
                let rows = 3
                let slabBandTop = s * 0.26
                let slabBandH = s * 0.48
                let rowH = slabBandH / CGFloat(rows)
                for r in 0..<rows {
                    let y = slabBandTop + CGFloat(r) * rowH
                    var x: CGFloat = (r % 2 == 0) ? 0 : -28
                    while x < s {
                        let w = rng.range(54, 86)
                        let tone = rng.range(0.95, 1.03)
                        ctx.setFillColor(CGColor(srgbRed: min(1, 0.84 * tone), green: min(1, 0.77 * tone), blue: min(1, 0.61 * tone), alpha: 0.62))
                        let rect = CGRect(x: x + 2, y: y + 2, width: w - 4, height: rowH - 4)
                        ctx.fill(rect)
                        ctx.setStrokeColor(CGColor(srgbRed: 0.56, green: 0.48, blue: 0.34, alpha: 0.24))
                        ctx.setLineWidth(1.8)
                        ctx.stroke(rect)
                        x += w
                    }
                }

                ctx.setBlendMode(.destinationIn)
                let endColors = [
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                ] as CFArray
                if let eGrad = CGGradient(colorsSpace: cs, colors: endColors, locations: [0.0, 0.09, 0.91, 1.0]) {
                    ctx.drawLinearGradient(eGrad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: s, y: 0), options: [])
                }
            }

        case .roadSlatePave:
            // Outlanders Smooth Weathered Ash-Slate Crownlands Road (#9E988C w/ warm ochre earth verges, Targaryen / Baratheon)
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()

                // Warm ochre earth shoulders transitioning smoothly into weathered ash-slate center paving
                let verge = [
                    CGColor(srgbRed: 0.72, green: 0.64, blue: 0.50, alpha: 0.0),
                    CGColor(srgbRed: 0.73, green: 0.65, blue: 0.52, alpha: 0.76),
                    CGColor(srgbRed: 0.63, green: 0.61, blue: 0.56, alpha: 0.95),
                    CGColor(srgbRed: 0.65, green: 0.63, blue: 0.58, alpha: 0.96),
                    CGColor(srgbRed: 0.63, green: 0.61, blue: 0.56, alpha: 0.95),
                    CGColor(srgbRed: 0.73, green: 0.65, blue: 0.52, alpha: 0.76),
                    CGColor(srgbRed: 0.72, green: 0.64, blue: 0.50, alpha: 0.0),
                ] as CFArray
                if let g = CGGradient(colorsSpace: cs, colors: verge, locations: [0.09, 0.24, 0.34, 0.50, 0.66, 0.76, 0.91]) {
                    ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: 0), end: CGPoint(x: 0, y: s), options: [])
                }

                // Subtle fitted ash-slate ashlar seams (zero scattered pebble dots!)
                let rows = 3
                let top = s * 0.29
                let rowH = (s * 0.42) / CGFloat(rows)
                for r in 0..<rows {
                    let y = top + CGFloat(r) * rowH
                    var x: CGFloat = (r % 2 == 0) ? 0 : -34
                    while x < s {
                        let w = rng.range(58, 94)
                        let tone = rng.range(0.94, 1.05)
                        ctx.setFillColor(CGColor(srgbRed: 0.63 * tone, green: 0.61 * tone, blue: 0.56 * tone, alpha: 0.55))
                        let rect = CGRect(x: x + 1.5, y: y + 1.5, width: w - 3, height: rowH - 3)
                        ctx.fill(rect)
                        ctx.setStrokeColor(CGColor(srgbRed: 0.42, green: 0.39, blue: 0.35, alpha: 0.22))
                        ctx.setLineWidth(1.6)
                        ctx.stroke(rect)
                        x += w
                    }
                }

                ctx.setBlendMode(.destinationIn)
                let endColors = [
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                ] as CFArray
                if let eGrad = CGGradient(colorsSpace: cs, colors: endColors, locations: [0.0, 0.09, 0.91, 1.0]) {
                    ctx.drawLinearGradient(eGrad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: s, y: 0), options: [])
                }
            }

        case .roadGardenLane:
            // Outlanders Sunlit Warm Terracotta-Sandstone & Packed-Ochre Garden Lane (#D6B784, Tyrell / Martell)
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()

                for i in 0..<52 {
                    let t = CGFloat(i) / 51.0
                    let cx = t * s
                    let sway = sin(t * .pi * 2.0) * (s * 0.03)
                    let cy = s * 0.5 + sway + rng.range(-5, 5)
                    let rad = rng.range(s * 0.24, s * 0.31)
                    let colors = [
                        CGColor(srgbRed: 0.84, green: 0.72, blue: 0.52, alpha: 0.45),
                        CGColor(srgbRed: 0.78, green: 0.65, blue: 0.46, alpha: 0.25),
                        CGColor(srgbRed: 0.74, green: 0.61, blue: 0.43, alpha: 0.0),
                    ] as CFArray
                    if let g = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 0.58, 1.0]) {
                        let pt = CGPoint(x: cx, y: cy)
                        ctx.drawRadialGradient(g, startCenter: pt, startRadius: 4, endCenter: pt, endRadius: rad, options: [])
                    }
                }
                // Warm sunlit fine sandstone dust washes along the garden walk
                for _ in 0..<95 {
                    let cx = rng.range(s * 0.05, s * 0.95)
                    let cy = s * 0.5 + rng.range(-s * 0.20, s * 0.20)
                    let rw = rng.range(14, 30)
                    let rh = rng.range(6, 13)
                    ctx.setFillColor(CGColor(srgbRed: 0.90, green: 0.80, blue: 0.62, alpha: rng.range(0.10, 0.22)))
                    ctx.fillEllipse(in: CGRect(x: cx - rw * 0.5, y: cy - rh * 0.5, width: rw, height: rh))
                }

                ctx.setBlendMode(.destinationIn)
                let endColors = [
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                ] as CFArray
                if let eGrad = CGGradient(colorsSpace: cs, colors: endColors, locations: [0.0, 0.09, 0.91, 1.0]) {
                    ctx.drawLinearGradient(eGrad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: s, y: 0), options: [])
                }
            }

        case .courtyardDecal:
            // Soft warm sunlit packed-earth Outlanders village courtyard (ZERO bright white circle or noisy dots!)
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()
                let center = CGPoint(x: s * 0.5, y: s * 0.5)
                let colors = [
                    CGColor(srgbRed: 0.77, green: 0.67, blue: 0.51, alpha: 0.86),
                    CGColor(srgbRed: 0.73, green: 0.63, blue: 0.47, alpha: 0.66),
                    CGColor(srgbRed: 0.68, green: 0.60, blue: 0.45, alpha: 0.24),
                    CGColor(srgbRed: 0.66, green: 0.59, blue: 0.44, alpha: 0.0),
                ] as CFArray
                if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 0.44, 0.76, 1.0]) {
                    ctx.drawRadialGradient(grad, startCenter: center, startRadius: 8, endCenter: center, endRadius: s * 0.47, options: [])
                }
                for _ in 0..<45 {
                    let ang = rng.range(0, .pi * 2)
                    let rad = sqrt(rng.nextCGFloat()) * s * 0.32
                    let cx = center.x + cos(ang) * rad
                    let cy = center.y + sin(ang) * rad
                    let rw = rng.range(16, 32)
                    let rh = rng.range(12, 24)
                    let fade = max(0.18, 1.0 - (rad / (s * 0.36)))
                    ctx.setFillColor(CGColor(srgbRed: 0.82, green: 0.74, blue: 0.58, alpha: 0.24 * fade))
                    ctx.fillEllipse(in: CGRect(x: cx - rw * 0.5, y: cy - rh * 0.5, width: rw, height: rh))
                }
            }
        }
    }

    // MARK: - GPU Micro-Weather Sprite Textures (64x64 Mist + 32x32 Particle)

    private func renderMistWispTexture() -> NSImage {
        makeImage(size: 64) { ctx, s in
            ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
            let lobes: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
                (32, 33, 27, 0.56),
                (22, 31, 21, 0.44),
                (43, 32, 20, 0.42),
                (31, 25, 19, 0.36),
                (35, 39, 18, 0.30),
            ]
            let cs = CGColorSpaceCreateDeviceRGB()
            for (cx, cy, r, a) in lobes {
                let colors = [
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: a),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: a * 0.48),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                ] as CFArray
                let locs: [CGFloat] = [0.0, 0.52, 1.0]
                if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: locs) {
                    let pt = CGPoint(x: cx, y: cy)
                    ctx.drawRadialGradient(grad, startCenter: pt, startRadius: 1, endCenter: pt, endRadius: r, options: [])
                }
            }
        }
    }

    private func renderParticleSpriteTexture() -> NSImage {
        makeImage(size: 32) { ctx, s in
            ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
            let pt = CGPoint(x: s * 0.5, y: s * 0.5)
            let colors = [
                CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.85),
                CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.22),
                CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
            ] as CFArray
            let locs: [CGFloat] = [0.0, 0.45, 0.82, 1.0]
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: locs) {
                ctx.drawRadialGradient(grad, startCenter: pt, startRadius: 1, endCenter: pt, endRadius: 14, options: [])
            }
        }
    }
}
