import AppKit
import SwiftUI

/// Fast in-memory image cache for all 30 bundled Westeros watercolor card plates
/// (`Resources/Cards/res_*_{1,2,3}.jpg` and `dev_*_{1..5}.jpg`)
@MainActor
public final class CardImageCache {
    public static let shared = CardImageCache()

    private var cache: [String: NSImage] = [:]

    private init() {}

    /// Loads a card watercolor image by filename stem (e.g. `"res_lumber_1"` or `"dev_vp_4"`).
    public func image(named stem: String) -> NSImage? {
        let cleanStem = stem.hasSuffix(".jpg") ? String(stem.dropLast(4)) : stem
        if let existing = cache[cleanStem] {
            return existing
        }

        let searchBundles = candidateBundles()
        let subdirs: [String?] = ["Cards", "Resources/Cards", nil]

        for bundle in searchBundles {
            for sub in subdirs {
                if let url = bundle.url(forResource: cleanStem, withExtension: "jpg", subdirectory: sub),
                   let img = NSImage(contentsOf: url) {
                    cache[cleanStem] = img
                    return img
                }
            }
        }

        // Fallback for direct `swift run` development directory layout
        let devFallback = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
            .appendingPathComponent("Resources/Cards/\(cleanStem).jpg")
        if let img = NSImage(contentsOf: devFallback) {
            cache[cleanStem] = img
            return img
        }

        return nil
    }

    private func candidateBundles() -> [Bundle] {
        var result: [Bundle] = [Bundle.main]
        #if SWIFT_PACKAGE
        result.insert(Bundle.module, at: 0)
        #endif
        for b in Bundle.allBundles where !result.contains(b) {
            result.append(b)
        }
        return result
    }
}

/// Crisp SwiftUI view displaying a bundled Westeros watercolor card artwork with graceful fallback
public struct WatercolorCardImageView: View {
    public let stem: String

    public init(stem: String) {
        self.stem = stem
    }

    public var body: some View {
        if let nsImg = CardImageCache.shared.image(named: stem) {
            Image(nsImage: nsImg)
                .resizable()
                .aspectRatio(contentMode: .fill)
        } else {
            LinearGradient(
                colors: [Color(hex: 0xEDE4CE), Color(hex: 0xD8C9AA)],
                startPoint: .top,
                endPoint: .bottom
            )
            .overlay {
                Image(systemName: "photo.artframe")
                    .font(.system(size: 18))
                    .foregroundStyle(Color(hex: 0x8A6D42, alpha: 0.45))
            }
        }
    }
}
