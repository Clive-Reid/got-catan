import AppKit
import CoreGraphics
import Foundation

// MARK: - Realm of Westeros: Catan — Minimalist Liquid-Glass Iron Throne App Icon
// Apple HIG macOS / visionOS Liquid-Glass Craft:
// - 1024x1024 transparent canvas, 824x824 continuous-curvature superellipse centered at (100, 100)
// - Deep smoked-obsidian glass squircle with seamless studio top falloff & machined refractive rim
// - Sculptural simplified Iron Throne forged from 11 faceted translucent crystal sword blades
//   emerging cleanly from a unified frosted-glass throne seat, angled crystal armrests & stepped dais.

struct RGBA {
    let r: CGFloat
    let g: CGFloat
    let b: CGFloat
    let a: CGFloat

    init(_ hex: UInt32, alpha: CGFloat = 1.0) {
        self.r = CGFloat((hex >> 16) & 0xFF) / 255.0
        self.g = CGFloat((hex >> 8) & 0xFF) / 255.0
        self.b = CGFloat(hex & 0xFF) / 255.0
        self.a = alpha
    }

    var cgColor: CGColor {
        CGColor(srgbRed: r, green: g, blue: b, alpha: a)
    }
}

let sRGBSpace = CGColorSpace(name: CGColorSpace.sRGB)!

func makeGradient(_ stops: [(RGBA, CGFloat)]) -> CGGradient {
    let colors = stops.map { $0.0.cgColor } as CFArray
    var locations = stops.map { $0.1 }
    return CGGradient(colorsSpace: sRGBSpace, colors: colors, locations: &locations)!
}

/// Apple continuous-curvature superellipse (n = 5.0)
func createSquirclePath(center: CGPoint, halfSize: CGFloat, exponent n: CGFloat = 5.0, steps: Int = 360) -> CGPath {
    let path = CGMutablePath()
    let power = 2.0 / n
    for i in 0..<steps {
        let theta = (CGFloat(i) / CGFloat(steps)) * (.pi * 2.0)
        let cosT = cos(theta)
        let sinT = sin(theta)
        let sx: CGFloat = cosT >= 0 ? 1.0 : -1.0
        let sy: CGFloat = sinT >= 0 ? 1.0 : -1.0
        let x = center.x + halfSize * sx * pow(abs(cosT), power)
        let y = center.y + halfSize * sy * pow(abs(sinT), power)
        if i == 0 {
            path.move(to: CGPoint(x: x, y: y))
        } else {
            path.addLine(to: CGPoint(x: x, y: y))
        }
    }
    path.closeSubpath()
    return path
}

struct GlassSwordSpec {
    let baseX: CGFloat
    let baseY: CGFloat
    /// Positive tilts right (+X), negative tilts left (-X)
    let tiltDeg: CGFloat
    let length: CGFloat
    let baseWidth: CGFloat
    let tipShoulderRatio: CGFloat
    /// 0.55 back blades -> 1.0 hero crown blade
    let prominence: CGFloat
    /// Optional subtle crystal crossguard bar near lower portion of blade (makes sword silhouette unmistakable)
    let guardAtRatio: CGFloat?
}

/// Draws a single faceted Liquid-Glass sword blade with optical left/right bevel refraction,
/// subtle prismatic Fresnel rim, crisp spine highlight, and optional minimalist glass crossguard.
func drawLiquidGlassSword(in ctx: CGContext, spec: GlassSwordSpec) {
    let rad = -spec.tiltDeg * (.pi / 180.0)
    let L = spec.length
    let bw = spec.baseWidth * 0.5
    let sw = bw * 0.62
    let shoulderY = L * spec.tipShoulderRatio
    let p = spec.prominence

    // Tapered broadsword profile (clean diamond point)
    let fullPath = CGMutablePath()
    fullPath.move(to: CGPoint(x: -bw * 0.88, y: 0))
    fullPath.addLine(to: CGPoint(x: -bw, y: L * 0.16))
    fullPath.addLine(to: CGPoint(x: -sw, y: shoulderY))
    fullPath.addLine(to: CGPoint(x: 0, y: L))
    fullPath.addLine(to: CGPoint(x: sw, y: shoulderY))
    fullPath.addLine(to: CGPoint(x: bw, y: L * 0.16))
    fullPath.addLine(to: CGPoint(x: bw * 0.88, y: 0))
    fullPath.closeSubpath()

    // Left sunlit crystal bevel
    let leftFacet = CGMutablePath()
    leftFacet.move(to: CGPoint(x: -bw * 0.88, y: 0))
    leftFacet.addLine(to: CGPoint(x: -bw, y: L * 0.16))
    leftFacet.addLine(to: CGPoint(x: -sw, y: shoulderY))
    leftFacet.addLine(to: CGPoint(x: 0, y: L))
    leftFacet.addLine(to: CGPoint(x: 0, y: 0))
    leftFacet.closeSubpath()

    // Right refracted smoked-crystal bevel
    let rightFacet = CGMutablePath()
    rightFacet.move(to: CGPoint(x: 0, y: 0))
    rightFacet.addLine(to: CGPoint(x: 0, y: L))
    rightFacet.addLine(to: CGPoint(x: sw, y: shoulderY))
    rightFacet.addLine(to: CGPoint(x: bw, y: L * 0.16))
    rightFacet.addLine(to: CGPoint(x: bw * 0.88, y: 0))
    rightFacet.closeSubpath()

    ctx.saveGState()
    ctx.translateBy(x: spec.baseX, y: spec.baseY)
    ctx.rotate(by: rad)

    // 1. Inter-blade soft shadow for tactile layered crystal depth
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -7),
        blur: 18,
        color: RGBA(0x010308, alpha: 0.50 * p).cgColor
    )
    ctx.addPath(fullPath)
    ctx.setFillColor(RGBA(0x080E1A, alpha: 0.28 * p).cgColor)
    ctx.fillPath()
    ctx.restoreGState()

    // 2. Left luminous frosted-glass bevel (cool silver-white -> ice glass -> whisper of warm reflection)
    ctx.saveGState()
    ctx.addPath(leftFacet)
    ctx.clip()
    let leftGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: 0.64 * p), 0.0),
        (RGBA(0xE0F0FF, alpha: 0.36 * p), 0.34),
        (RGBA(0x9BC1EC, alpha: 0.18 * p), 0.72),
        (RGBA(0xE8D4BA, alpha: 0.15 * p), 1.0)
    ])
    ctx.drawLinearGradient(
        leftGrad,
        start: CGPoint(x: -sw, y: L),
        end: CGPoint(x: 0, y: 0),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    // 3. Right smoked-glass refracted bevel (deep glacier slate + translucent crystal body)
    ctx.saveGState()
    ctx.addPath(rightFacet)
    ctx.clip()
    let rightGrad = makeGradient([
        (RGBA(0xD8ECFF, alpha: 0.30 * p), 0.0),
        (RGBA(0x82ACD9, alpha: 0.20 * p), 0.40),
        (RGBA(0x476184, alpha: 0.14 * p), 0.78),
        (RGBA(0x28354B, alpha: 0.18 * p), 1.0)
    ])
    ctx.drawLinearGradient(
        rightGrad,
        start: CGPoint(x: sw, y: L),
        end: CGPoint(x: 0, y: 0),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    // 4. Diagonal optical glass specular catchlight across blade face
    ctx.saveGState()
    ctx.addPath(fullPath)
    ctx.clip()
    let sheenGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: 0.0), 0.0),
        (RGBA(0xFFFFFF, alpha: 0.38 * p), 0.48),
        (RGBA(0xD8EEFF, alpha: 0.10 * p), 0.62),
        (RGBA(0xFFFFFF, alpha: 0.0), 1.0)
    ])
    ctx.drawLinearGradient(
        sheenGrad,
        start: CGPoint(x: -bw * 2.0, y: L * 0.90),
        end: CGPoint(x: bw * 2.0, y: L * 0.34),
        options: []
    )
    ctx.restoreGState()

    // 5. Crisp central blade spine / fuller highlight
    ctx.saveGState()
    let spine = CGMutablePath()
    spine.move(to: CGPoint(x: 0, y: L * 0.10))
    spine.addLine(to: CGPoint(x: 0, y: L - 2.0))
    ctx.addPath(spine)
    ctx.setLineWidth(2.2 * (0.72 + 0.28 * p))
    ctx.setLineCap(.round)
    ctx.replacePathWithStrokedPath()
    ctx.clip()
    let spineGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: 0.92 * p), 0.0),
        (RGBA(0xDCF0FF, alpha: 0.48 * p), 0.50),
        (RGBA(0x98BEE8, alpha: 0.06 * p), 1.0)
    ])
    ctx.drawLinearGradient(
        spineGrad,
        start: CGPoint(x: 0, y: L),
        end: CGPoint(x: 0, y: 0),
        options: []
    )
    ctx.restoreGState()

    // 6. Luminous Fresnel outer glass rim (cool ice-white highlight on tip & sunlit edges)
    ctx.saveGState()
    ctx.addPath(fullPath)
    ctx.setLineWidth(2.4)
    ctx.setLineJoin(.miter)
    ctx.replacePathWithStrokedPath()
    ctx.clip()
    let rimGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: 0.92 * p), 0.0),
        (RGBA(0xD4EBFF, alpha: 0.54 * p), 0.36),
        (RGBA(0x8BB5E2, alpha: 0.24 * p), 0.78),
        (RGBA(0xFFE5C4, alpha: 0.14 * p), 1.0)
    ])
    ctx.drawLinearGradient(
        rimGrad,
        start: CGPoint(x: -bw, y: L),
        end: CGPoint(x: bw, y: 0),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    // 7. Minimalist sculpted crystal crossguard (subtly evokes forged swords without visual noise)
    if let gr = spec.guardAtRatio {
        let gy = L * gr
        let gw = spec.baseWidth * 1.48
        let gh: CGFloat = 10.0
        let guardPath = CGMutablePath()
        guardPath.move(to: CGPoint(x: -gw * 0.5, y: gy + gh * 0.25))
        guardPath.addLine(to: CGPoint(x: 0, y: gy + gh * 0.65))
        guardPath.addLine(to: CGPoint(x: gw * 0.5, y: gy + gh * 0.25))
        guardPath.addLine(to: CGPoint(x: gw * 0.42, y: gy - gh * 0.45))
        guardPath.addLine(to: CGPoint(x: 0, y: gy - gh * 0.20))
        guardPath.addLine(to: CGPoint(x: -gw * 0.42, y: gy - gh * 0.45))
        guardPath.closeSubpath()

        ctx.saveGState()
        ctx.addPath(guardPath)
        ctx.setFillColor(RGBA(0xEFF7FF, alpha: 0.34 * p).cgColor)
        ctx.fillPath()
        ctx.addPath(guardPath)
        ctx.setStrokeColor(RGBA(0xFFFFFF, alpha: 0.68 * p).cgColor)
        ctx.setLineWidth(1.6)
        ctx.strokePath()
        ctx.restoreGState()
    }

    ctx.restoreGState()
}

/// Renders a polished frosted Liquid-Glass architectural tier or sculpted throne element
func drawGlassMonolithPath(
    in ctx: CGContext,
    path: CGPath,
    bounds: CGRect,
    topAlpha: CGFloat,
    bottomAlpha: CGFloat,
    warmAccent: CGFloat = 0.0,
    rimAlpha: CGFloat = 0.88
) {
    // Elevation drop shadow
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -10),
        blur: 22,
        color: RGBA(0x010307, alpha: 0.62).cgColor
    )
    ctx.addPath(path)
    ctx.setFillColor(RGBA(0x0A0F1A, alpha: 0.52).cgColor)
    ctx.fillPath()
    ctx.restoreGState()

    // Smoked translucent frosted-glass body
    ctx.saveGState()
    ctx.addPath(path)
    ctx.clip()

    let bodyGrad = makeGradient([
        (RGBA(0xF5FAFF, alpha: topAlpha), 0.0),
        (RGBA(0xAECDF0, alpha: (topAlpha + bottomAlpha) * 0.52), 0.44),
        (RGBA(0x3E5372, alpha: bottomAlpha), 1.0)
    ])
    ctx.drawLinearGradient(
        bodyGrad,
        start: CGPoint(x: bounds.midX, y: bounds.maxY),
        end: CGPoint(x: bounds.midX, y: bounds.minY),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )

    // Subtle warm champagne refraction caustics inside the glass
    if warmAccent > 0.001 {
        let warmGrad = makeGradient([
            (RGBA(0xFFDEB0, alpha: 0.24 * warmAccent), 0.0),
            (RGBA(0xFFDEB0, alpha: 0.0), 1.0)
        ])
        ctx.drawRadialGradient(
            warmGrad,
            startCenter: CGPoint(x: bounds.midX, y: bounds.maxY),
            startRadius: 0,
            endCenter: CGPoint(x: bounds.midX, y: bounds.maxY),
            endRadius: bounds.width * 0.58,
            options: [.drawsBeforeStartLocation]
        )
    }

    // Top optical liquid-glass specular bevel lip
    let lipH = min(bounds.height * 0.36, 13.0)
    let lipGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: 0.52), 0.0),
        (RGBA(0xFFFFFF, alpha: 0.0), 1.0)
    ])
    ctx.drawLinearGradient(
        lipGrad,
        start: CGPoint(x: bounds.midX, y: bounds.maxY),
        end: CGPoint(x: bounds.midX, y: bounds.maxY - lipH),
        options: []
    )
    ctx.restoreGState()

    // Luminous top-lit glass perimeter rim
    ctx.saveGState()
    ctx.addPath(path)
    ctx.setLineWidth(2.4)
    ctx.setLineJoin(.round)
    ctx.replacePathWithStrokedPath()
    ctx.clip()
    let borderGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: rimAlpha), 0.0),
        (RGBA(0xC9E3FF, alpha: rimAlpha * 0.44), 0.42),
        (RGBA(0x7BA2CE, alpha: rimAlpha * 0.18), 1.0)
    ])
    ctx.drawLinearGradient(
        borderGrad,
        start: CGPoint(x: bounds.midX, y: bounds.maxY),
        end: CGPoint(x: bounds.midX, y: bounds.minY),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()
}

func drawIconMaster(in ctx: CGContext, pixelSize: Int) {
    let scale = CGFloat(pixelSize) / 1024.0
    ctx.saveGState()
    ctx.scaleBy(x: scale, y: scale)

    let center = CGPoint(x: 512, y: 512)
    let squircleHalf: CGFloat = 412.0 // 824x824 centered inside 1024x1024 (Apple HIG 100px margin)
    let squirclePath = createSquirclePath(center: center, halfSize: squircleHalf, exponent: 5.0)

    // 1. Apple HIG Exterior Elevation Drop Shadow
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -14),
        blur: 30,
        color: RGBA(0x000000, alpha: 0.48).cgColor
    )
    ctx.addPath(squirclePath)
    ctx.setFillColor(RGBA(0x080B12).cgColor)
    ctx.fillPath()
    ctx.restoreGState()

    // 2. Clip inside Squircle Body
    ctx.saveGState()
    ctx.addPath(squirclePath)
    ctx.clip()

    // Seamless Deep Smoked-Obsidian Liquid-Glass Background (NO dated glossy arc line!)
    let bgGrad = makeGradient([
        (RGBA(0x20293B), 0.0),
        (RGBA(0x131926), 0.36),
        (RGBA(0x0A0E16), 0.74),
        (RGBA(0x05070B), 1.0)
    ])
    ctx.drawLinearGradient(
        bgGrad,
        start: CGPoint(x: 512, y: 924),
        end: CGPoint(x: 512, y: 100),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )

    // Soft Top-Center Studio Sky Illumination (subtle modern Apple depth)
    let topLight = makeGradient([
        (RGBA(0xD8EAFF, alpha: 0.14), 0.0),
        (RGBA(0x7EA8DA, alpha: 0.04), 0.52),
        (RGBA(0x000000, alpha: 0.0), 1.0)
    ])
    ctx.drawRadialGradient(
        topLight,
        startCenter: CGPoint(x: 512, y: 890),
        startRadius: 0,
        endCenter: CGPoint(x: 512, y: 890),
        endRadius: 480,
        options: [.drawsBeforeStartLocation]
    )

    // Atmospheric Backlit Crystal Halo centered directly behind the Iron Throne fan
    let haloGrad = makeGradient([
        (RGBA(0xC6E4FF, alpha: 0.34), 0.0),
        (RGBA(0x76B0ED, alpha: 0.16), 0.40),
        (RGBA(0x2E4F7D, alpha: 0.04), 0.76),
        (RGBA(0x000000, alpha: 0.0), 1.0)
    ])
    ctx.drawRadialGradient(
        haloGrad,
        startCenter: CGPoint(x: 512, y: 548),
        startRadius: 0,
        endCenter: CGPoint(x: 512, y: 548),
        endRadius: 365,
        options: [.drawsBeforeStartLocation]
    )

    // Whisper of Warm Champagne-Dragonfire Refraction right behind the Throne Seat
    let seatWarmth = makeGradient([
        (RGBA(0xFFD5A0, alpha: 0.20), 0.0),
        (RGBA(0xD98E4E, alpha: 0.06), 0.55),
        (RGBA(0x000000, alpha: 0.0), 1.0)
    ])
    ctx.drawRadialGradient(
        seatWarmth,
        startCenter: CGPoint(x: 512, y: 378),
        startRadius: 0,
        endCenter: CGPoint(x: 512, y: 378),
        endRadius: 230,
        options: [.drawsBeforeStartLocation]
    )

    // 3. Soft Elliptical Floor Caustic Pool beneath Throne Dais (smooth, zero hard edge!)
    ctx.saveGState()
    ctx.translateBy(x: 512, y: 242)
    ctx.scaleBy(x: 1.0, y: 0.24)
    let floorPool = makeGradient([
        (RGBA(0xB8DCFF, alpha: 0.24), 0.0),
        (RGBA(0x7BAEE4, alpha: 0.09), 0.48),
        (RGBA(0x000000, alpha: 0.0), 1.0)
    ])
    ctx.drawRadialGradient(
        floorPool,
        startCenter: .zero,
        startRadius: 0,
        endCenter: .zero,
        endRadius: 260,
        options: [.drawsBeforeStartLocation]
    )
    ctx.restoreGState()

    // 4. Sculpted Liquid-Glass Iron Throne — 11 Faceted Crystal Swords (Clipped Cleanly Above Seat Base!)
    // Clip above y = 348 so blade stems merge cleanly behind the frosted-glass throne chassis
    ctx.saveGState()
    ctx.clip(to: CGRect(x: 100, y: 348, width: 824, height: 580))

    let fanOriginY: CGFloat = 354.0
    let swords: [GlassSwordSpec] = [
        // Outermost sweeping throne wing blades
        GlassSwordSpec(baseX: 438, baseY: fanOriginY,      tiltDeg: -31.5, length: 332, baseWidth: 42, tipShoulderRatio: 0.77, prominence: 0.56, guardAtRatio: nil),
        GlassSwordSpec(baseX: 586, baseY: fanOriginY,      tiltDeg:  31.5, length: 332, baseWidth: 42, tipShoulderRatio: 0.77, prominence: 0.56, guardAtRatio: nil),

        // Lower flanking wing blades emerging cleanly behind the angled armrests
        GlassSwordSpec(baseX: 426, baseY: fanOriginY + 2,  tiltDeg: -43.5, length: 230, baseWidth: 36, tipShoulderRatio: 0.75, prominence: 0.62, guardAtRatio: nil),
        GlassSwordSpec(baseX: 598, baseY: fanOriginY + 2,  tiltDeg:  43.5, length: 230, baseWidth: 36, tipShoulderRatio: 0.75, prominence: 0.62, guardAtRatio: nil),

        // Outer-tall vaulted fan swords
        GlassSwordSpec(baseX: 456, baseY: fanOriginY + 4,  tiltDeg: -22.2, length: 396, baseWidth: 46, tipShoulderRatio: 0.78, prominence: 0.72, guardAtRatio: nil),
        GlassSwordSpec(baseX: 568, baseY: fanOriginY + 4,  tiltDeg:  22.2, length: 396, baseWidth: 46, tipShoulderRatio: 0.78, prominence: 0.72, guardAtRatio: nil),

        // Mid-inner soaring swords
        GlassSwordSpec(baseX: 474, baseY: fanOriginY + 8,  tiltDeg: -13.6, length: 436, baseWidth: 50, tipShoulderRatio: 0.79, prominence: 0.84, guardAtRatio: nil),
        GlassSwordSpec(baseX: 550, baseY: fanOriginY + 8,  tiltDeg:  13.6, length: 436, baseWidth: 50, tipShoulderRatio: 0.79, prominence: 0.84, guardAtRatio: nil),

        // Inner flanking twin royal blades
        GlassSwordSpec(baseX: 493, baseY: fanOriginY + 12, tiltDeg: -6.1,  length: 466, baseWidth: 54, tipShoulderRatio: 0.80, prominence: 0.93, guardAtRatio: nil),
        GlassSwordSpec(baseX: 531, baseY: fanOriginY + 12, tiltDeg:  6.1,  length: 466, baseWidth: 54, tipShoulderRatio: 0.80, prominence: 0.93, guardAtRatio: nil),

        // Hero Sovereign Center Sword (tallest luminous crystalline apex)
        GlassSwordSpec(baseX: 512, baseY: fanOriginY + 16, tiltDeg:  0.0,  length: 492, baseWidth: 64, tipShoulderRatio: 0.80, prominence: 1.00, guardAtRatio: nil)
    ]

    for sword in swords {
        drawLiquidGlassSword(in: ctx, spec: sword)
    }
    ctx.restoreGState()

    // 5. Unified Architectural Liquid-Glass Throne Seat, Sculpted Angled Armrests & 2 Stepped Dais Tiers
    // Sleek sculpted dark smoked-glass inner seat back cavity (anchors the fan cleanly into the throne!)
    let seatCavityRect = CGRect(x: 394, y: 382, width: 236, height: 78)
    let seatCavity = CGMutablePath()
    seatCavity.move(to: CGPoint(x: 400, y: 384))
    seatCavity.addLine(to: CGPoint(x: 416, y: 454))
    seatCavity.addQuadCurve(to: CGPoint(x: 512, y: 468), control: CGPoint(x: 462, y: 468))
    seatCavity.addQuadCurve(to: CGPoint(x: 608, y: 454), control: CGPoint(x: 562, y: 468))
    seatCavity.addLine(to: CGPoint(x: 624, y: 384))
    seatCavity.closeSubpath()

    ctx.saveGState()
    ctx.addPath(seatCavity)
    ctx.clip()
    let cavityGrad = makeGradient([
        (RGBA(0x1B273D, alpha: 0.56), 0.0),
        (RGBA(0x0B101B, alpha: 0.76), 1.0)
    ])
    ctx.drawLinearGradient(
        cavityGrad,
        start: CGPoint(x: 512, y: seatCavityRect.maxY),
        end: CGPoint(x: 512, y: seatCavityRect.minY),
        options: []
    )
    ctx.restoreGState()

    // Subtle crisp glass rim along the curved backrest arch
    ctx.saveGState()
    let archEdge = CGMutablePath()
    archEdge.move(to: CGPoint(x: 416, y: 454))
    archEdge.addQuadCurve(to: CGPoint(x: 512, y: 468), control: CGPoint(x: 462, y: 468))
    archEdge.addQuadCurve(to: CGPoint(x: 608, y: 454), control: CGPoint(x: 562, y: 468))
    ctx.addPath(archEdge)
    ctx.setStrokeColor(RGBA(0xE8F4FF, alpha: 0.42).cgColor)
    ctx.setLineWidth(1.8)
    ctx.setLineCap(.round)
    ctx.strokePath()
    ctx.restoreGState()

    // Left Sculpted Angled Liquid-Glass Armrest (slightly flared outward like forged Iron Throne arms)
    let leftArmPath = CGMutablePath()
    leftArmPath.move(to: CGPoint(x: 344, y: 378))
    leftArmPath.addLine(to: CGPoint(x: 332, y: 468))
    leftArmPath.addQuadCurve(to: CGPoint(x: 346, y: 484), control: CGPoint(x: 333, y: 482))
    leftArmPath.addLine(to: CGPoint(x: 386, y: 472))
    leftArmPath.addQuadCurve(to: CGPoint(x: 396, y: 458), control: CGPoint(x: 396, y: 470))
    leftArmPath.addLine(to: CGPoint(x: 402, y: 378))
    leftArmPath.closeSubpath()
    drawGlassMonolithPath(
        in: ctx,
        path: leftArmPath,
        bounds: CGRect(x: 332, y: 378, width: 70, height: 106),
        topAlpha: 0.48,
        bottomAlpha: 0.22,
        warmAccent: 0.25,
        rimAlpha: 0.86
    )

    // Right Sculpted Angled Liquid-Glass Armrest (mirror symmetry)
    let rightArmPath = CGMutablePath()
    rightArmPath.move(to: CGPoint(x: 680, y: 378))
    rightArmPath.addLine(to: CGPoint(x: 692, y: 468))
    rightArmPath.addQuadCurve(to: CGPoint(x: 678, y: 484), control: CGPoint(x: 691, y: 482))
    rightArmPath.addLine(to: CGPoint(x: 638, y: 472))
    rightArmPath.addQuadCurve(to: CGPoint(x: 628, y: 458), control: CGPoint(x: 628, y: 470))
    rightArmPath.addLine(to: CGPoint(x: 622, y: 378))
    rightArmPath.closeSubpath()
    drawGlassMonolithPath(
        in: ctx,
        path: rightArmPath,
        bounds: CGRect(x: 622, y: 378, width: 70, height: 106),
        topAlpha: 0.40,
        bottomAlpha: 0.19,
        warmAccent: 0.18,
        rimAlpha: 0.80
    )

    // Hero Throne Seat Glass Slab (unites both armrests seamlessly)
    let seatRect = CGRect(x: 344, y: 344, width: 336, height: 46)
    let seatPath = CGPath(roundedRect: seatRect, cornerWidth: 14, cornerHeight: 14, transform: nil)
    drawGlassMonolithPath(
        in: ctx,
        path: seatPath,
        bounds: seatRect,
        topAlpha: 0.56,
        bottomAlpha: 0.24,
        warmAccent: 0.42,
        rimAlpha: 0.92
    )

    // Upper Architectural Stepped Dais Tier
    let step1Rect = CGRect(x: 310, y: 294, width: 404, height: 38)
    let step1Path = CGPath(roundedRect: step1Rect, cornerWidth: 12, cornerHeight: 12, transform: nil)
    drawGlassMonolithPath(
        in: ctx,
        path: step1Path,
        bounds: step1Rect,
        topAlpha: 0.42,
        bottomAlpha: 0.19,
        warmAccent: 0.28,
        rimAlpha: 0.82
    )

    // Lower Grand Architectural Stepped Dais Tier
    let step2Rect = CGRect(x: 274, y: 248, width: 476, height: 36)
    let step2Path = CGPath(roundedRect: step2Rect, cornerWidth: 12, cornerHeight: 12, transform: nil)
    drawGlassMonolithPath(
        in: ctx,
        path: step2Path,
        bounds: step2Rect,
        topAlpha: 0.34,
        bottomAlpha: 0.14,
        warmAccent: 0.16,
        rimAlpha: 0.74
    )

    // Crisp specular light catchline along the top center of the throne seat
    ctx.saveGState()
    let seatSpecular = CGMutablePath()
    seatSpecular.move(to: CGPoint(x: 384, y: 388))
    seatSpecular.addLine(to: CGPoint(x: 640, y: 388))
    ctx.addPath(seatSpecular)
    ctx.setStrokeColor(RGBA(0xFFFFFF, alpha: 0.84).cgColor)
    ctx.setLineWidth(2.6)
    ctx.setLineCap(.round)
    ctx.strokePath()
    ctx.restoreGState()

    // 6. Machined Apple Liquid-Glass Outer Squircle Specular Bevel Rim
    let innerSquircle = createSquirclePath(center: center, halfSize: squircleHalf - 2.2, exponent: 5.0)
    ctx.saveGState()
    ctx.addPath(innerSquircle)
    ctx.setLineWidth(4.5)
    ctx.replacePathWithStrokedPath()
    ctx.clip()
    let squircleRimGrad = makeGradient([
        (RGBA(0xFFFFFF, alpha: 0.62), 0.0),
        (RGBA(0xC2DFFF, alpha: 0.24), 0.30),
        (RGBA(0x5A7496, alpha: 0.09), 0.72),
        (RGBA(0xD2E6FF, alpha: 0.28), 1.0)
    ])
    ctx.drawLinearGradient(
        squircleRimGrad,
        start: CGPoint(x: 512, y: 924),
        end: CGPoint(x: 512, y: 100),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    ctx.restoreGState() // end squircle clip
    ctx.restoreGState() // end scale
}

func renderIconPNG(pixelSize: Int, to outputURL: URL) throws {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: pixelSize,
        pixelsHigh: pixelSize,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .calibratedRGB,
        bitmapFormat: [],
        bytesPerRow: pixelSize * 4,
        bitsPerPixel: 32
    ) else {
        throw NSError(domain: "IconGen", code: 1, userInfo: [NSLocalizedDescriptionKey: "Failed to allocate bitmap"])
    }

    NSGraphicsContext.saveGraphicsState()
    guard let nsCtx = NSGraphicsContext(bitmapImageRep: rep) else {
        NSGraphicsContext.restoreGraphicsState()
        throw NSError(domain: "IconGen", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to create NSGraphicsContext"])
    }
    NSGraphicsContext.current = nsCtx
    let cgCtx = nsCtx.cgContext
    cgCtx.setAllowsAntialiasing(true)
    cgCtx.setShouldAntialias(true)
    cgCtx.interpolationQuality = .high

    cgCtx.clear(CGRect(x: 0, y: 0, width: pixelSize, height: pixelSize))
    drawIconMaster(in: cgCtx, pixelSize: pixelSize)
    nsCtx.flushGraphics()
    NSGraphicsContext.restoreGraphicsState()

    guard let pngData = rep.representation(using: .png, properties: [:]) else {
        throw NSError(domain: "IconGen", code: 3, userInfo: [NSLocalizedDescriptionKey: "Failed to encode PNG"])
    }
    try pngData.write(to: outputURL, options: .atomic)
}

// MARK: - CLI Entrypoint
// Usage: swift generate_icon.swift <output.iconset_dir> [optional_preview_512.png]
let args = CommandLine.arguments
let outputDirPath = args.count > 1 ? args[1] : "/tmp/WesterosCatan_AppIcon.iconset"
let outputDir = URL(fileURLWithPath: outputDirPath, isDirectory: true)

try FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)

let iconSpecs: [(String, Int)] = [
    ("icon_16x16.png", 16),
    ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32),
    ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128),
    ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256),
    ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512),
    ("icon_512x512@2x.png", 1024)
]

for (filename, px) in iconSpecs {
    let fileURL = outputDir.appendingPathComponent(filename)
    try renderIconPNG(pixelSize: px, to: fileURL)
}

if args.count > 2 {
    let previewURL = URL(fileURLWithPath: args[2])
    try FileManager.default.createDirectory(at: previewURL.deletingLastPathComponent(), withIntermediateDirectories: true)
    try renderIconPNG(pixelSize: 512, to: previewURL)
}

print("Generated 10 Liquid-Glass Iron Throne macOS iconset PNGs in \(outputDir.path)")
