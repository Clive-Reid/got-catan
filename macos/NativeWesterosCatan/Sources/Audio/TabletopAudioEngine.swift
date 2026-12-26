import AVFoundation
import Foundation

// ============================================================================
// Pure Native Apple AVFoundation Procedural Tabletop Foley Audio Engine
// Zero external audio files — synthesizes warm acoustic tabletop SFX in PCM!
// ============================================================================

public enum TabletopSoundEffect: String, CaseIterable, Sendable {
    case diceRoll
    case buildRoad
    case buildSettlement
    case buildCity
    case cardFlip
    case invalidTap
    case robberHorn
    case tradeChime
    case turnBell
    case victoryFanfare
    case uiClick
}

@MainActor
public final class TabletopAudioEngine: ObservableObject {
    public static let shared = TabletopAudioEngine()

    @Published public var isMuted: Bool {
        didSet {
            UserDefaults.standard.set(isMuted, forKey: "WesterosCatan.isMuted")
        }
    }

    private let sampleRate: Double = 44_100
    private var engine: AVAudioEngine?
    private var players: [AVAudioPlayerNode] = []
    private var nextPlayerIndex = 0
    private var buffers: [TabletopSoundEffect: AVAudioPCMBuffer] = [:]
    private var audioFormat: AVAudioFormat?
    private var isEngineStarted = false

    private init() {
        self.isMuted = UserDefaults.standard.bool(forKey: "WesterosCatan.isMuted")
    }

    public func toggleMute() {
        isMuted.toggle()
        if !isMuted {
            play(.uiClick)
        }
    }

    public func play(_ effect: TabletopSoundEffect, volume: Float = 0.72) {
        guard !isMuted else { return }
        ensureEngineReady()
        guard isEngineStarted, !players.isEmpty else { return }

        let buffer: AVAudioPCMBuffer
        if let cached = buffers[effect] {
            buffer = cached
        } else {
            guard let built = synthesizeBuffer(for: effect) else { return }
            buffers[effect] = built
            buffer = built
        }

        let player = players[nextPlayerIndex % players.count]
        nextPlayerIndex += 1
        player.stop()
        player.volume = max(0.0, min(1.0, volume))
        player.scheduleBuffer(buffer, at: nil, options: [])
        player.play()
    }

    // MARK: - AVAudioEngine Lifecycle

    private func ensureEngineReady() {
        if isEngineStarted { return }
        guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 2) else {
            return
        }
        audioFormat = format

        let eng = AVAudioEngine()
        var pool: [AVAudioPlayerNode] = []
        for _ in 0..<6 {
            let node = AVAudioPlayerNode()
            eng.attach(node)
            eng.connect(node, to: eng.mainMixerNode, format: format)
            pool.append(node)
        }
        eng.mainMixerNode.outputVolume = 0.85

        do {
            try eng.start()
            engine = eng
            players = pool
            isEngineStarted = true
        } catch {
            // Gracefully silent on headless CI machines with no audio device
            isEngineStarted = false
        }
    }

    // MARK: - Procedural Acoustic Tabletop Foley Synthesis

    private func synthesizeBuffer(for effect: TabletopSoundEffect) -> AVAudioPCMBuffer? {
        guard let format = audioFormat else { return nil }
        let sr = Float(sampleRate)

        let durationSec: Float = {
            switch effect {
            case .uiClick: return 0.055
            case .invalidTap: return 0.20
            case .cardFlip: return 0.14
            case .buildRoad: return 0.24
            case .buildSettlement: return 0.36
            case .buildCity: return 0.54
            case .diceRoll: return 0.56
            case .tradeChime: return 0.62
            case .turnBell: return 0.52
            case .robberHorn: return 1.05
            case .victoryFanfare: return 1.55
            }
        }()

        let frameCount = AVAudioFrameCount(durationSec * sr)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frameCount) else {
            return nil
        }
        buffer.frameLength = frameCount
        guard let left = buffer.floatChannelData?[0], let right = buffer.floatChannelData?[1] else {
            return nil
        }

        var rng: UInt64 = UInt64(effect.rawValue.hashValue & 0x7FFF_FFFF) ^ 0x517C_C1B7_2722_0A95
        func noise() -> Float {
            rng &+= 0x9E37_79B9_7F4A_7C15
            var z = rng
            z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
            z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
            z ^= (z >> 31)
            return (Float(z & 0xFFFF) / 32768.0) - 1.0
        }

        func woodStrike(t: Float, t0: Float, pitch: Float, amp: Float, decay: Float) -> Float {
            let dt = t - t0
            guard dt >= 0 else { return 0 }
            let env = exp(-dt * decay)
            let body = sin(2 * .pi * pitch * dt) * 0.65 + sin(2 * .pi * pitch * 2.38 * dt) * 0.35
            let click = noise() * exp(-dt * 115.0) * 0.55
            return (body + click) * env * amp
        }

        func bellTone(t: Float, t0: Float, freq: Float, amp: Float, decay: Float) -> Float {
            let dt = t - t0
            guard dt >= 0 else { return 0 }
            let attack = min(1.0, dt * 160.0)
            let env = attack * exp(-dt * decay)
            let s = sin(2 * .pi * freq * dt) * 0.60
                + sin(2 * .pi * freq * 2.0 * dt) * 0.24 * exp(-dt * 2.2)
                + sin(2 * .pi * freq * 3.01 * dt) * 0.16 * exp(-dt * 4.0)
            return s * env * amp
        }

        var lpNoise: Float = 0
        for i in 0..<Int(frameCount) {
            let t = Float(i) / sr
            var sampleL: Float = 0
            var sampleR: Float = 0

            switch effect {
            case .uiClick:
                let v = woodStrike(t: t, t0: 0, pitch: 980, amp: 0.24, decay: 95)
                sampleL = v; sampleR = v

            case .invalidTap:
                // Quiet rosewood double-knock for Distance-Rule blocked tap
                let v = woodStrike(t: t, t0: 0.0, pitch: 310, amp: 0.36, decay: 46)
                    + woodStrike(t: t, t0: 0.078, pitch: 260, amp: 0.30, decay: 52)
                sampleL = v; sampleR = v

            case .cardFlip:
                // Soft crisp vellum parchment slide
                let raw = noise()
                lpNoise = lpNoise * 0.72 + raw * 0.28
                let hp = raw - lpNoise
                let env = sin(min(1.0, t / durationSec) * .pi) * exp(-t * 14.0)
                let v = hp * env * 0.44
                sampleL = v * 0.94; sampleR = v * 1.06

            case .buildRoad:
                // Tactile walnut road rail thock
                let v = woodStrike(t: t, t0: 0.0, pitch: 245, amp: 0.54, decay: 26)
                    + woodStrike(t: t, t0: 0.032, pitch: 410, amp: 0.24, decay: 42)
                sampleL = v; sampleR = v

            case .buildSettlement:
                // Solid carved limestone & timber seat thud + warm fifth overtone
                let thud = woodStrike(t: t, t0: 0.0, pitch: 155, amp: 0.62, decay: 18)
                let settle = bellTone(t: t, t0: 0.025, freq: 392, amp: 0.18, decay: 9.5)
                sampleL = thud + settle * 0.95
                sampleR = thud + settle * 1.05

            case .buildCity:
                // Citadel stone placement + gilded bronze triad
                let thud = woodStrike(t: t, t0: 0.0, pitch: 122, amp: 0.65, decay: 14)
                let c1 = bellTone(t: t, t0: 0.02, freq: 293.66, amp: 0.22, decay: 5.5)
                let c2 = bellTone(t: t, t0: 0.06, freq: 440.00, amp: 0.20, decay: 5.8)
                let c3 = bellTone(t: t, t0: 0.11, freq: 587.33, amp: 0.18, decay: 6.2)
                sampleL = thud + c1 + c2 * 0.9 + c3 * 1.1
                sampleR = thud + c1 + c2 * 1.1 + c3 * 0.9

            case .diceRoll:
                // Authentic twin ivory dice tumbling in wooden ceramic dish
                let hits: [(Float, Float, Float, Float)] = [
                    (0.00, 1280, 0.34, 65),
                    (0.055, 1460, 0.42, 72),
                    (0.115, 1140, 0.38, 60),
                    (0.185, 1520, 0.36, 68),
                    (0.265, 1220, 0.30, 58),
                    (0.350, 1380, 0.22, 62),
                    (0.425, 1160, 0.14, 70),
                ]
                var vL: Float = 0
                var vR: Float = 0
                for (idx, h) in hits.enumerated() {
                    let s = woodStrike(t: t, t0: h.0, pitch: h.1, amp: h.2, decay: h.3)
                    let pan: Float = (idx % 2 == 0) ? 0.35 : 0.65
                    vL += s * (1.0 - pan * 0.4)
                    vR += s * (0.6 + pan * 0.4)
                }
                sampleL = vL; sampleR = vR

            case .tradeChime:
                // Harbor ship bell + warm gold coin clink
                let c1 = bellTone(t: t, t0: 0.0, freq: 659.25, amp: 0.28, decay: 5.0)
                let c2 = bellTone(t: t, t0: 0.085, freq: 987.77, amp: 0.26, decay: 5.6)
                let coin = bellTone(t: t, t0: 0.17, freq: 1567.98, amp: 0.16, decay: 8.5)
                sampleL = c1 + c2 * 0.9 + coin
                sampleR = c1 + c2 * 1.1 + coin

            case .turnBell:
                // Soft warm antique chime
                let b1 = bellTone(t: t, t0: 0.0, freq: 523.25, amp: 0.24, decay: 5.4)
                let b2 = bellTone(t: t, t0: 0.07, freq: 783.99, amp: 0.18, decay: 6.2)
                sampleL = b1 + b2; sampleR = b1 + b2

            case .robberHorn:
                // Haunting low Northern ice-horn fifth (D2 + A2) with icy wind breath
                let attack = min(1.0, t / 0.14)
                let release = max(0.0, 1.0 - max(0.0, (t - 0.58) / 0.47))
                let env = attack * release
                let f0: Float = 98.0 + sin(t * 5.0) * 0.9
                let horn = (sin(2 * .pi * f0 * t) * 0.52
                    + sin(2 * .pi * f0 * 1.5 * t) * 0.30
                    + sin(2 * .pi * f0 * 2.0 * t) * 0.18
                    + sin(2 * .pi * f0 * 3.0 * t) * 0.10)
                let wind = (noise() * 0.18) * env
                lpNoise = lpNoise * 0.90 + wind * 0.10
                let v = (tanh(horn * 1.35) * 0.36 + lpNoise) * env
                sampleL = v; sampleR = v

            case .victoryFanfare:
                // Regal D-major Westeros coronation brass & harp arpeggio
                let notes: [(Float, Float)] = [
                    (0.00, 293.66), // D4
                    (0.14, 369.99), // F#4
                    (0.28, 440.00), // A4
                    (0.44, 587.33), // D5
                    (0.58, 739.99), // F#5
                    (0.74, 880.00), // A5
                ]
                var accL: Float = 0
                var accR: Float = 0
                for (idx, n) in notes.enumerated() {
                    let s = bellTone(t: t, t0: n.0, freq: n.1, amp: 0.22, decay: 2.4)
                    let tilt: Float = (idx % 2 == 0) ? 0.92 : 1.08
                    accL += s * tilt
                    accR += s * (2.0 - tilt)
                }
                sampleL = accL; sampleR = accR
            }

            left[i] = max(-0.95, min(0.95, sampleL))
            right[i] = max(-0.95, min(0.95, sampleR))
        }

        return buffer
    }
}
