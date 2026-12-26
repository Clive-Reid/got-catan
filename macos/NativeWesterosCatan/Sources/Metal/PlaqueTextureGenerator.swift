import AppKit
import CoreGraphics
import Foundation
import SceneKit

// ============================================================================
// Front-Rim Engraved Antique-Bronze Number Plaque & Harbor Ratio Badge Factory
// - Zero-glare matte 512x320 CoreGraphics vellum plaque face (cached globally)
// - 0.62 x 0.39 x 0.036 burnished bronze escutcheon tilted 22 deg (0.38 rad)
//   at (0, 0.068, +1.573) on south inner limestone rim ledge
// - Smooth per-hex `tokenOpacity` auto-fade (0..1) + Night King frost glaze veil
// - Crisp 512x512 matte antique-vellum circular Harbor Ratio Badges (2:1 / 3:1)
// ============================================================================

@MainActor
public final class PlaqueTextureGenerator {
    public static let shared = PlaqueTextureGenerator()

    private var plaqueFaceCache: [String: NSImage] = [:]
    private var harborBadgeCache: [String: NSImage] = [:]

    private init() {}

    // MARK: - 512x320 Matte Antique-Vellum Front-Rim Number Plaque Face

    public func plaqueFaceImage(
        number: Int,
        pips: Int,
        resource: ResourceType?,
        letter: String?
    ) -> NSImage {
        let key = "\(number)_\(pips)_\(resource?.rawValue ?? "none")_\(letter ?? "")"
        if let cached = plaqueFaceCache[key] { return cached }

        let width = 512
        let height = 320
        let w = CGFloat(width)
        let h = CGFloat(height)
        let isHot = (number == 6 || number == 8)

        let cs = CGColorSpaceCreateDeviceRGB()
        let img = NSImage(size: NSSize(width: w, height: h), flipped: true) { _ in
            guard let ctx = NSGraphicsContext.current?.cgContext else { return false }
            ctx.setAllowsAntialiasing(true)
            ctx.setShouldAntialias(true)

            // 1. Warm Matte Antique-Vellum Parchment Gradient (calibrated for zero HDR Day glare!)
            let bgColors = [
                CGColor(srgbRed: 0.918, green: 0.882, blue: 0.808, alpha: 1.0),
                CGColor(srgbRed: 0.852, green: 0.802, blue: 0.706, alpha: 1.0),
            ] as CFArray
            if let grad = CGGradient(colorsSpace: cs, colors: bgColors, locations: [0.0, 1.0]) {
                ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: 0, y: h), options: [])
            }

            let vigColors = [
                CGColor(srgbRed: 0.56, green: 0.43, blue: 0.25, alpha: 0.0),
                CGColor(srgbRed: 0.46, green: 0.34, blue: 0.19, alpha: 0.14),
            ] as CFArray
            if let vig = CGGradient(colorsSpace: cs, colors: vigColors, locations: [0.55, 1.0]) {
                let center = CGPoint(x: w * 0.5, y: h * 0.5)
                ctx.drawRadialGradient(vig, startCenter: center, startRadius: w * 0.2, endCenter: center, endRadius: w * 0.58, options: [.drawsAfterEndLocation])
            }

            // 2. Double Hand-Inked Antique Bronze / Ruby-Crimson Frame
            let outerInk = isHot
                ? CGColor(srgbRed: 0.62, green: 0.15, blue: 0.14, alpha: 0.92)
                : CGColor(srgbRed: 0.45, green: 0.33, blue: 0.18, alpha: 0.88)
            let innerInk = isHot
                ? CGColor(srgbRed: 0.72, green: 0.22, blue: 0.18, alpha: 0.58)
                : CGColor(srgbRed: 0.58, green: 0.44, blue: 0.24, alpha: 0.52)

            let outerPath = CGPath(roundedRect: CGRect(x: 14, y: 14, width: w - 28, height: h - 28), cornerWidth: 20, cornerHeight: 20, transform: nil)
            ctx.addPath(outerPath)
            ctx.setStrokeColor(outerInk)
            ctx.setLineWidth(5.5)
            ctx.strokePath()

            let innerPath = CGPath(roundedRect: CGRect(x: 24, y: 24, width: w - 48, height: h - 48), cornerWidth: 14, cornerHeight: 14, transform: nil)
            ctx.addPath(innerPath)
            ctx.setStrokeColor(innerInk)
            ctx.setLineWidth(2.2)
            ctx.strokePath()

            // 3. Whisper-Quiet Corner Resource Micro-Watermark
            if let res = resource {
                self.drawResourceWatermark(ctx: ctx, resource: res, center: CGPoint(x: w - 76, y: 78), scale: 0.52, alpha: 0.08)
            }

            // 4. Oversized Extra-Bold Serif Numeral (~62% Plaque Height)
            let numeralColor = isHot
                ? NSColor(srgbRed: 0.64, green: 0.12, blue: 0.11, alpha: 1.0)
                : NSColor(srgbRed: 0.14, green: 0.095, blue: 0.06, alpha: 1.0)

            let numFont = NSFont(name: "Georgia-Bold", size: 192)
                ?? NSFont.systemFont(ofSize: 188, weight: .heavy)
            let numStr = NSAttributedString(
                string: "\(number)",
                attributes: [
                    .font: numFont,
                    .foregroundColor: numeralColor,
                    .kern: number >= 10 ? -6.0 : 0.0,
                ]
            )
            let numSize = numStr.size()
            numStr.draw(at: CGPoint(x: (w - numSize.width) * 0.5, y: 22))

            if let letter, !letter.isEmpty {
                let letterFont = NSFont(name: "Georgia-Bold", size: 32)
                    ?? NSFont.systemFont(ofSize: 30, weight: .semibold)
                let letterColor = NSColor(srgbRed: 0.42, green: 0.33, blue: 0.22, alpha: 0.62)
                let letterStr = NSAttributedString(
                    string: letter,
                    attributes: [.font: letterFont, .foregroundColor: letterColor]
                )
                letterStr.draw(at: CGPoint(x: 40, y: 34))
            }

            // 5. Crisp Centered Probability Pips (1..5) along bottom edge
            let pipCount = max(1, min(5, pips))
            let pipRadius: CGFloat = isHot ? 12.0 : 10.5
            let pipSpacing: CGFloat = isHot ? 32.0 : 28.0
            let totalW = CGFloat(pipCount - 1) * pipSpacing
            let startX = w * 0.5 - totalW * 0.5
            let pipY = h - 50.0
            ctx.setFillColor(
                isHot
                    ? CGColor(srgbRed: 0.65, green: 0.13, blue: 0.12, alpha: 0.96)
                    : CGColor(srgbRed: 0.18, green: 0.12, blue: 0.08, alpha: 0.92)
            )
            for i in 0..<pipCount {
                let px = startX + CGFloat(i) * pipSpacing
                ctx.fillEllipse(in: CGRect(x: px - pipRadius, y: pipY - pipRadius, width: pipRadius * 2, height: pipRadius * 2))
            }
            return true
        }
        let result = rasterizeToCGImage(img, width: width, height: height)
        plaqueFaceCache[key] = result
        return result
    }

    // MARK: - 512x416 Petite Upright Antique-Parchment Harbor Trade Signpost Plaque (`2:1` / `3:1`, #433!)

    public func harborSignpostImage(type: HarborType) -> NSImage {
        let key = "signpost_\(type.rawValue)"
        if let cached = harborBadgeCache[key] { return cached }

        let w: CGFloat = 512
        let h: CGFloat = 416
        let cs = CGColorSpaceCreateDeviceRGB()
        let accent = harborAccentColor(for: type)

        let img = NSImage(size: NSSize(width: w, height: h), flipped: true) { _ in
            guard let ctx = NSGraphicsContext.current?.cgContext else { return false }
            ctx.setAllowsAntialiasing(true)
            ctx.setShouldAntialias(true)

            let rect = CGRect(x: 6, y: 6, width: w - 12, height: h - 12)
            let path = CGPath(roundedRect: rect, cornerWidth: 26, cornerHeight: 26, transform: nil)
            ctx.addPath(path)
            ctx.clip()

            // Warm weathered antique-parchment board (#E5D7B8 -> #C6B28B, zero glare!)
            let bgColors = [
                CGColor(srgbRed: 0.898, green: 0.843, blue: 0.722, alpha: 1.0),
                CGColor(srgbRed: 0.776, green: 0.698, blue: 0.545, alpha: 1.0),
            ] as CFArray
            if let grad = CGGradient(colorsSpace: cs, colors: bgColors, locations: [0.0, 1.0]) {
                ctx.drawLinearGradient(grad, start: CGPoint(x: w * 0.5, y: 0), end: CGPoint(x: w * 0.5, y: h), options: [])
            }

            // Oxidized-bronze double frame + tiny corner rivets
            let outerFrame = CGPath(roundedRect: CGRect(x: 16, y: 16, width: w - 32, height: h - 32), cornerWidth: 18, cornerHeight: 18, transform: nil)
            ctx.setStrokeColor(accent)
            ctx.setLineWidth(11)
            ctx.addPath(outerFrame)
            ctx.strokePath()

            let innerFrame = CGPath(roundedRect: CGRect(x: 32, y: 32, width: w - 64, height: h - 64), cornerWidth: 12, cornerHeight: 12, transform: nil)
            ctx.setStrokeColor(CGColor(srgbRed: 0.40, green: 0.30, blue: 0.18, alpha: 0.55))
            ctx.setLineWidth(3.5)
            ctx.addPath(innerFrame)
            ctx.strokePath()

            ctx.setFillColor(CGColor(srgbRed: 0.36, green: 0.27, blue: 0.16, alpha: 0.85))
            for (rx, ry) in [(44.0, 44.0), (w - 44.0, 44.0), (44.0, h - 44.0), (w - 44.0, h - 44.0)] {
                ctx.fillEllipse(in: CGRect(x: rx - 7, y: ry - 7, width: 14, height: 14))
            }

            if let res = type.specificResource {
                self.drawResourceWatermark(ctx: ctx, resource: res, center: CGPoint(x: w * 0.5, y: h * 0.33), scale: 0.96, alpha: 0.92)
            } else {
                self.drawAnchorCrest(ctx: ctx, center: CGPoint(x: w * 0.5, y: h * 0.33), color: accent)
            }

            let ratioText = type == .generic ? "3:1" : "2:1"
            let font = NSFont(name: "Georgia-Bold", size: 132) ?? NSFont.systemFont(ofSize: 128, weight: .heavy)
            let str = NSAttributedString(
                string: ratioText,
                attributes: [
                    .font: font,
                    .foregroundColor: NSColor(srgbRed: 0.141, green: 0.102, blue: 0.063, alpha: 1.0),
                ]
            )
            let sz = str.size()
            str.draw(at: CGPoint(x: (w - sz.width) * 0.5, y: h * 0.53))
            return true
        }
        harborBadgeCache[key] = img
        return img
    }

    // MARK: - 512x512 Matte Circular Harbor Ratio Badge (`2:1` / `3:1`)

    public func harborBadgeImage(type: HarborType) -> NSImage {
        let key = type.rawValue
        if let cached = harborBadgeCache[key] { return cached }

        let size = 512
        let s = CGFloat(size)
        let cs = CGColorSpaceCreateDeviceRGB()
        let accent = harborAccentColor(for: type)
        let center = CGPoint(x: s * 0.5, y: s * 0.5)

        let img = NSImage(size: NSSize(width: s, height: s), flipped: true) { _ in
            guard let ctx = NSGraphicsContext.current?.cgContext else { return false }
            ctx.setAllowsAntialiasing(true)
            ctx.setShouldAntialias(true)

            ctx.addEllipse(in: CGRect(x: 8, y: 8, width: s - 16, height: s - 16))
            ctx.clip()

            // Deepened sunlit matte parchment (~#DFD3BA -> #C9B99A) so 2:1 / 3:1 medallions never blow out under HDR Day!
            let bgColors = [
                CGColor(srgbRed: 0.875, green: 0.827, blue: 0.729, alpha: 1.0),
                CGColor(srgbRed: 0.788, green: 0.725, blue: 0.604, alpha: 1.0),
            ] as CFArray
            if let grad = CGGradient(colorsSpace: cs, colors: bgColors, locations: [0.0, 1.0]) {
                ctx.drawRadialGradient(grad, startCenter: center, startRadius: 20, endCenter: center, endRadius: s * 0.5, options: [.drawsAfterEndLocation])
            }

            ctx.setStrokeColor(accent)
            ctx.setLineWidth(14)
            ctx.strokeEllipse(in: CGRect(x: 24, y: 24, width: s - 48, height: s - 48))
            ctx.setStrokeColor(CGColor(srgbRed: 0.45, green: 0.34, blue: 0.19, alpha: 0.55))
            ctx.setLineWidth(4)
            ctx.strokeEllipse(in: CGRect(x: 42, y: 42, width: s - 84, height: s - 84))

            if let res = type.specificResource {
                self.drawResourceWatermark(ctx: ctx, resource: res, center: CGPoint(x: s * 0.5, y: s * 0.34), scale: 1.05, alpha: 0.90)
            } else {
                self.drawAnchorCrest(ctx: ctx, center: CGPoint(x: s * 0.5, y: s * 0.34), color: accent)
            }

            let ratioText = type == .generic ? "3:1" : "2:1"
            let font = NSFont(name: "Georgia-Bold", size: 136) ?? NSFont.systemFont(ofSize: 132, weight: .heavy)
            let str = NSAttributedString(
                string: ratioText,
                attributes: [
                    .font: font,
                    .foregroundColor: NSColor(srgbRed: 0.14, green: 0.10, blue: 0.06, alpha: 1.0),
                ]
            )
            let sz = str.size()
            str.draw(at: CGPoint(x: (s - sz.width) * 0.5, y: s * 0.53))
            return true
        }
        let result = rasterizeToCGImage(img, width: size, height: size)
        harborBadgeCache[key] = result
        return result
    }

    private func rasterizeToCGImage(_ image: NSImage, width: Int, height: Int) -> NSImage {
        // Render at 2x Apple Silicon Retina resolution (1024x640 plaques / 1024x1024 harbor badges)
        let hiW = width * 2
        let hiH = height * 2
        let cs = CGColorSpaceCreateDeviceRGB()
        let info = CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
        if let ctx = CGContext(data: nil, width: hiW, height: hiH, bitsPerComponent: 8, bytesPerRow: hiW * 4, space: cs, bitmapInfo: info) {
            ctx.scaleBy(x: 2.0, y: 2.0)
            let prev = NSGraphicsContext.current
            NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
            image.draw(in: NSRect(x: 0, y: 0, width: width, height: height))
            NSGraphicsContext.current = prev
            if let cg = ctx.makeImage() {
                return NSImage(cgImage: cg, size: NSSize(width: hiW, height: hiH))
            }
        }
        var rect = CGRect(x: 0, y: 0, width: width, height: height)
        if let cg = image.cgImage(forProposedRect: &rect, context: nil, hints: nil) {
            return NSImage(cgImage: cg, size: NSSize(width: width, height: height))
        }
        return image
    }

    // MARK: - 3D Front-Rim Antique-Bronze Number Plaque Node Builder

    public final class PlaqueNodeHandle {
        public let rootNode: SCNNode
        private let bodyNode: SCNNode
        private let faceMaterial: SCNMaterial
        private let bronzeMaterial: SCNMaterial
        private let frostMaterial: SCNMaterial
        private let baseY: Float
        private var currentOpacity: Float = 1.0

        init(
            rootNode: SCNNode,
            bodyNode: SCNNode,
            faceMaterial: SCNMaterial,
            bronzeMaterial: SCNMaterial,
            frostMaterial: SCNMaterial,
            baseY: Float
        ) {
            self.rootNode = rootNode
            self.bodyNode = bodyNode
            self.faceMaterial = faceMaterial
            self.bronzeMaterial = bronzeMaterial
            self.frostMaterial = frostMaterial
            self.baseY = baseY
        }

        public func update(
            elapsedSec: Float,
            dt: Float,
            isRobbed: Bool,
            isProducing: Bool,
            targetOpacity: Float
        ) {
            let lerpRate = 1.0 - exp(-dt * 8.5)
            currentOpacity += (targetOpacity - currentOpacity) * lerpRate
            if targetOpacity <= 0.001 && currentOpacity < 0.015 {
                currentOpacity = 0.0
            } else if targetOpacity >= 0.999 && currentOpacity > 0.985 {
                currentOpacity = 1.0
            }

            rootNode.isHidden = currentOpacity <= 0.01
            if rootNode.isHidden { return }

            rootNode.opacity = CGFloat(currentOpacity)

            let bounce: Float = isProducing ? (0.045 + 0.030 * abs(sin(elapsedSec * 5.2))) : 0.0
            bodyNode.position.y = CGFloat(baseY + bounce)
            let s: Float = isProducing ? (1.08 + 0.05 * sin(elapsedSec * 6.0)) : 1.0
            bodyNode.scale = SCNVector3(s, s, s)

            frostMaterial.transparency = isRobbed ? 0.56 : 0.0
            if isProducing {
                bronzeMaterial.emission.contents = NSColor(srgbRed: 0.72, green: 0.52, blue: 0.16, alpha: 1.0)
                bronzeMaterial.emission.intensity = CGFloat(0.45 + 0.25 * sin(elapsedSec * 6.0))
            } else {
                bronzeMaterial.emission.contents = NSColor.black
                bronzeMaterial.emission.intensity = 0.0
            }
        }
    }

    public func makeFrontRimPlaque(
        hexId: String,
        numberToken: Int,
        pips: Int,
        resource: ResourceType?,
        tokenLetter: String?,
        hexRadius: Double = HEX_RADIUS
    ) -> PlaqueNodeHandle {
        let s = Float(hexRadius / 2.2)
        let root = SCNNode()
        root.name = "FrontRimPlaque_\(hexId)"
        root.position = SCNVector3(0, 0.068 * s, 0.715 * Float(hexRadius))

        // Weathered mossy limestone waystone wedge nestled organically into seamless living ground
        let bronzeMat = SCNMaterial()
        bronzeMat.lightingModel = .physicallyBased
        bronzeMat.diffuse.contents = NSColor(srgbRed: 0.50, green: 0.37, blue: 0.20, alpha: 1.0)
        bronzeMat.roughness.contents = NSNumber(value: 0.42)
        bronzeMat.metalness.contents = NSNumber(value: 0.74)

        let waystoneMat = SCNMaterial()
        waystoneMat.lightingModel = .physicallyBased
        waystoneMat.diffuse.contents = NSColor(srgbRed: 0.62, green: 0.61, blue: 0.54, alpha: 1.0)
        waystoneMat.roughness.contents = NSNumber(value: 0.90)
        waystoneMat.metalness.contents = NSNumber(value: 0.0)

        let cradleGeo = SCNBox(
            width: CGFloat(0.56 * s),
            height: CGFloat(0.082 * s),
            length: CGFloat(0.30 * s),
            chamferRadius: CGFloat(0.028 * s)
        )
        cradleGeo.materials = [waystoneMat]
        let cradleNode = SCNNode(geometry: cradleGeo)
        cradleNode.position = SCNVector3(0, 0.002 * s, 0.01 * s)
        cradleNode.castsShadow = false
        root.addChildNode(cradleNode)

        // Tilted 22 deg (0.38 rad) engraved antique-bronze escutcheon body
        let bodyNode = SCNNode()
        let baseY = 0.056 * s
        bodyNode.position = SCNVector3(0, baseY, 0)
        bodyNode.eulerAngles = SCNVector3(0.38, 0, 0)

        let frameGeo = SCNBox(
            width: CGFloat(0.68 * s),
            height: CGFloat(0.036 * s),
            length: CGFloat(0.43 * s),
            chamferRadius: CGFloat(0.012 * s)
        )
        frameGeo.materials = [bronzeMat]
        let frameNode = SCNNode(geometry: frameGeo)
        frameNode.castsShadow = false
        bodyNode.addChildNode(frameNode)

        // Zero-glare matte antique-vellum nameplate face (512x320)
        let faceMat = SCNMaterial()
        faceMat.lightingModel = .physicallyBased
        faceMat.diffuse.contents = plaqueFaceImage(
            number: numberToken,
            pips: pips,
            resource: resource,
            letter: tokenLetter
        )
        faceMat.roughness.contents = NSNumber(value: 0.96)
        faceMat.metalness.contents = NSNumber(value: 0.0)
        faceMat.diffuse.maxAnisotropy = 16

        let facePlane = SCNPlane(width: CGFloat(0.596 * s), height: CGFloat(0.372 * s))
        facePlane.cornerRadius = CGFloat(0.024 * s)
        facePlane.materials = [faceMat]
        let faceNode = SCNNode(geometry: facePlane)
        faceNode.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
        faceNode.position = SCNVector3(0, 0.0195 * s, 0)
        faceNode.castsShadow = false
        bodyNode.addChildNode(faceNode)

        // Night King winter frost veil over face when robbed
        let frostMat = SCNMaterial()
        frostMat.lightingModel = .constant
        frostMat.diffuse.contents = NSColor(srgbRed: 0.68, green: 0.88, blue: 0.99, alpha: 1.0)
        frostMat.transparency = 0.0
        frostMat.writesToDepthBuffer = false

        let frostPlane = SCNPlane(width: CGFloat(0.542 * s), height: CGFloat(0.340 * s))
        frostPlane.cornerRadius = CGFloat(0.025 * s)
        frostPlane.materials = [frostMat]
        let frostNode = SCNNode(geometry: frostPlane)
        frostNode.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
        frostNode.position = SCNVector3(0, 0.021 * s, 0)
        frostNode.castsShadow = false
        bodyNode.addChildNode(frostNode)

        root.addChildNode(bodyNode)

        return PlaqueNodeHandle(
            rootNode: root,
            bodyNode: bodyNode,
            faceMaterial: faceMat,
            bronzeMaterial: bronzeMat,
            frostMaterial: frostMat,
            baseY: baseY
        )
    }

    // MARK: - Private Vector Glyph Helpers

    private func harborAccentColor(for type: HarborType) -> CGColor {
        switch type {
        case .lumber: return CGColor(srgbRed: 0.18, green: 0.44, blue: 0.25, alpha: 0.92)
        case .brick: return CGColor(srgbRed: 0.68, green: 0.27, blue: 0.16, alpha: 0.92)
        case .wool: return CGColor(srgbRed: 0.40, green: 0.54, blue: 0.25, alpha: 0.92)
        case .grain: return CGColor(srgbRed: 0.76, green: 0.56, blue: 0.15, alpha: 0.92)
        case .ore: return CGColor(srgbRed: 0.29, green: 0.36, blue: 0.46, alpha: 0.92)
        case .generic: return CGColor(srgbRed: 0.56, green: 0.42, blue: 0.20, alpha: 0.92)
        }
    }

    private func drawAnchorCrest(ctx: CGContext, center: CGPoint, color: CGColor) {
        ctx.saveGState()
        ctx.translateBy(x: center.x, y: center.y)
        ctx.setStrokeColor(color)
        ctx.setLineWidth(12)
        ctx.setLineCap(.round)
        ctx.setLineJoin(.round)

        // Vertical shaft & ring
        ctx.strokeEllipse(in: CGRect(x: -16, y: -74, width: 32, height: 32))
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 0, y: -42))
        ctx.addLine(to: CGPoint(x: 0, y: 58))
        // Crossbar
        ctx.move(to: CGPoint(x: -36, y: -18))
        ctx.addLine(to: CGPoint(x: 36, y: -18))
        ctx.strokePath()

        // Curved flukes
        ctx.beginPath()
        ctx.addArc(center: CGPoint(x: 0, y: 12), radius: 52, startAngle: .pi * 0.16, endAngle: .pi * 0.84, clockwise: false)
        ctx.strokePath()
        ctx.restoreGState()
    }

    private func drawResourceWatermark(
        ctx: CGContext,
        resource: ResourceType,
        center: CGPoint,
        scale: CGFloat,
        alpha: CGFloat
    ) {
        ctx.saveGState()
        ctx.translateBy(x: center.x, y: center.y)
        ctx.scaleBy(x: scale, y: scale)

        let col: (CGFloat, CGFloat, CGFloat) = {
            switch resource {
            case .lumber: return (0.18, 0.44, 0.25)
            case .wool: return (0.38, 0.50, 0.24)
            case .grain: return (0.76, 0.56, 0.15)
            case .brick: return (0.68, 0.27, 0.16)
            case .ore: return (0.30, 0.37, 0.46)
            }
        }()
        ctx.setFillColor(CGColor(srgbRed: col.0, green: col.1, blue: col.2, alpha: alpha))
        ctx.setStrokeColor(CGColor(srgbRed: col.0, green: col.1, blue: col.2, alpha: min(1, alpha * 1.15)))
        ctx.setLineWidth(6)
        ctx.setLineJoin(.round)
        ctx.setLineCap(.round)

        switch resource {
        case .lumber:
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 0, y: -68))
            ctx.addLine(to: CGPoint(x: 38, y: -20))
            ctx.addLine(to: CGPoint(x: 18, y: -20))
            ctx.addLine(to: CGPoint(x: 52, y: 22))
            ctx.addLine(to: CGPoint(x: 24, y: 22))
            ctx.addLine(to: CGPoint(x: 60, y: 54))
            ctx.addLine(to: CGPoint(x: -60, y: 54))
            ctx.addLine(to: CGPoint(x: -24, y: 22))
            ctx.addLine(to: CGPoint(x: -52, y: 22))
            ctx.addLine(to: CGPoint(x: -18, y: -20))
            ctx.addLine(to: CGPoint(x: -38, y: -20))
            ctx.closePath()
            ctx.fillPath()
            ctx.fill(CGRect(x: -10, y: 54, width: 20, height: 22))

        case .wool:
            let puffs: [(CGFloat, CGFloat, CGFloat)] = [
                (0, -24, 28), (-30, -4, 26), (30, -4, 26),
                (-28, 22, 24), (28, 22, 24), (0, 28, 28),
            ]
            for (x, y, r) in puffs {
                ctx.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
            }

        case .grain:
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 0, y: 66))
            ctx.addLine(to: CGPoint(x: 0, y: -62))
            ctx.strokePath()
            for i in 0..<4 {
                let y = CGFloat(30 - i * 24)
                ctx.fillEllipse(in: CGRect(x: -38, y: y - 9, width: 32, height: 15))
                ctx.fillEllipse(in: CGRect(x: 6, y: y - 9, width: 32, height: 15))
            }

        case .brick:
            let rects = [
                CGRect(x: -54, y: -38, width: 50, height: 22),
                CGRect(x: 4, y: -38, width: 50, height: 22),
                CGRect(x: -64, y: -10, width: 38, height: 22),
                CGRect(x: -19, y: -10, width: 38, height: 22),
                CGRect(x: 26, y: -10, width: 38, height: 22),
                CGRect(x: -54, y: 18, width: 50, height: 22),
                CGRect(x: 4, y: 18, width: 50, height: 22),
            ]
            for r in rects {
                let p = CGPath(roundedRect: r, cornerWidth: 4, cornerHeight: 4, transform: nil)
                ctx.addPath(p)
                ctx.fillPath()
            }

        case .ore:
            ctx.beginPath()
            ctx.move(to: CGPoint(x: -64, y: 52))
            ctx.addLine(to: CGPoint(x: -14, y: -56))
            ctx.addLine(to: CGPoint(x: 16, y: 10))
            ctx.addLine(to: CGPoint(x: 34, y: -26))
            ctx.addLine(to: CGPoint(x: 66, y: 52))
            ctx.closePath()
            ctx.fillPath()
        }

        ctx.restoreGState()
    }
}
