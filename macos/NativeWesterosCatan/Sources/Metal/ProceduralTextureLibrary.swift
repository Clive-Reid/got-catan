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

        case .roadDecal:
            // Concept Sheet 09: Organic sunlit warm-ochre country dirt lane & irregular pale-sandstone flagstones
            // (ZERO parallel railway tracks or painted stripes — melts seamlessly into grass, wheat & snow!)
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()

                // 1. Organic wavy-verge warm sunlit earthen base (overlapping soft radial soil puffs along lane)
                for i in 0..<42 {
                    let t = CGFloat(i) / 41.0
                    let cx = t * s
                    let sway = sin(t * .pi * 3.0) * (s * 0.045) + cos(t * .pi * 5.0) * (s * 0.022)
                    let cy = s * 0.5 + sway + rng.range(-10, 10)
                    let rad = rng.range(s * 0.24, s * 0.34)
                    let colors = [
                        CGColor(srgbRed: 0.85, green: 0.77, blue: 0.59, alpha: 0.42),
                        CGColor(srgbRed: 0.78, green: 0.69, blue: 0.51, alpha: 0.22),
                        CGColor(srgbRed: 0.72, green: 0.63, blue: 0.46, alpha: 0.0),
                    ] as CFArray
                    if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 0.58, 1.0]) {
                        let pt = CGPoint(x: cx, y: cy)
                        ctx.drawRadialGradient(grad, startCenter: pt, startRadius: 4, endCenter: pt, endRadius: rad, options: [])
                    }
                }

                // 2. Irregular asymmetric pale-sandstone & cream-limestone flagstones (Concept Sheet 09!)
                for _ in 0..<72 {
                    let cx = rng.range(s * 0.07, s * 0.93)
                    let t = cx / s
                    let sway = sin(t * .pi * 3.0) * (s * 0.04)
                    let cy = s * 0.5 + sway + rng.range(-s * 0.19, s * 0.19)
                    let edgeDist = abs(cy - (s * 0.5 + sway)) / (s * 0.22)
                    let rw = rng.range(18, 36)
                    let rh = rng.range(13, 25)
                    let rot = rng.range(-0.35, 0.35)
                    let tone = rng.range(0.82, 0.96)
                    let alpha = max(0.28, (1.0 - edgeDist * 0.55) * 0.84)

                    ctx.saveGState()
                    ctx.translateBy(x: cx, y: cy)
                    ctx.rotate(by: rot)
                    let r = CGRect(x: -rw * 0.5, y: -rh * 0.5, width: rw, height: rh)
                    let path = CGPath(roundedRect: r, cornerWidth: min(rw, rh) * 0.32, cornerHeight: min(rw, rh) * 0.32, transform: nil)
                    ctx.setFillColor(CGColor(srgbRed: tone, green: tone * 0.95, blue: tone * 0.84, alpha: alpha))
                    ctx.addPath(path)
                    ctx.fillPath()
                    ctx.setStrokeColor(CGColor(srgbRed: 0.44, green: 0.35, blue: 0.25, alpha: alpha * 0.32))
                    ctx.setLineWidth(1.4)
                    ctx.addPath(path)
                    ctx.strokePath()
                    ctx.restoreGState()
                }

                // 3. Soft pebbles & dusty sunlit highlights
                for _ in 0..<90 {
                    let cx = rng.range(s * 0.06, s * 0.94)
                    let cy = s * 0.5 + rng.range(-s * 0.25, s * 0.25)
                    let rad = rng.range(3, 8)
                    let light = rng.nextCGFloat() > 0.4
                    ctx.setFillColor(
                        CGColor(
                            srgbRed: light ? 0.92 : 0.56,
                            green: light ? 0.86 : 0.48,
                            blue: light ? 0.72 : 0.36,
                            alpha: rng.range(0.18, 0.34)
                        )
                    )
                    ctx.fillEllipse(in: CGRect(x: cx - rad, y: cy - rad, width: rad * 2, height: rad * 2))
                }

                // 4. Softly feather left & right ends so lanes join hamlets & cross-hex roads invisibly
                ctx.setBlendMode(.destinationIn)
                let endColors = [
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1.0),
                    CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 0.0),
                ] as CFArray
                if let eGrad = CGGradient(colorsSpace: cs, colors: endColors, locations: [0.0, 0.12, 0.88, 1.0]) {
                    ctx.drawLinearGradient(eGrad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: s, y: 0), options: [])
                }
            }

        case .courtyardDecal:
            // Organic irregular alpha-feathered earthen & flagstone village courtyard decal fading to alpha=0!
            return makeImage(size: 512) { ctx, s in
                ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))
                let cs = CGColorSpaceCreateDeviceRGB()
                let center = CGPoint(x: s * 0.5, y: s * 0.5)
                let colors = [
                    CGColor(srgbRed: 0.76, green: 0.70, blue: 0.58, alpha: 0.94),
                    CGColor(srgbRed: 0.71, green: 0.64, blue: 0.51, alpha: 0.76),
                    CGColor(srgbRed: 0.64, green: 0.58, blue: 0.45, alpha: 0.28),
                    CGColor(srgbRed: 0.64, green: 0.58, blue: 0.45, alpha: 0.0),
                ] as CFArray
                if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0.0, 0.48, 0.78, 1.0]) {
                    ctx.drawRadialGradient(grad, startCenter: center, startRadius: 10, endCenter: center, endRadius: s * 0.48, options: [])
                }
                // Warm flagstone paving stones clustered around center fading toward periphery
                for _ in 0..<58 {
                    let ang = rng.range(0, .pi * 2)
                    let rad = sqrt(rng.nextCGFloat()) * s * 0.34
                    let cx = center.x + cos(ang) * rad
                    let cy = center.y + sin(ang) * rad
                    let rw = rng.range(16, 30)
                    let rh = rng.range(14, 24)
                    let fade = max(0.22, 1.0 - (rad / (s * 0.38)))
                    let tone = rng.range(0.78, 0.94)
                    ctx.setFillColor(CGColor(srgbRed: tone, green: tone * 0.97, blue: tone * 0.90, alpha: 0.72 * fade))
                    let rect = CGRect(x: cx - rw * 0.5, y: cy - rh * 0.5, width: rw, height: rh)
                    ctx.addPath(CGPath(roundedRect: rect, cornerWidth: 6, cornerHeight: 6, transform: nil))
                    ctx.fillPath()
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
