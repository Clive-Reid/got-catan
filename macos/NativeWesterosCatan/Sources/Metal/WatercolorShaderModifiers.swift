import Foundation
import Metal
import SceneKit
import simd

// ============================================================================
// Runtime-Compiled Apple Metal Watercolor Programs & SceneKit Shader Modifiers
// Zero `metallib` CLI dependency — compiles cleanly via MTLDevice.makeLibrary!
// ============================================================================

public enum WCMaterialPreset: UInt8, CaseIterable, Sendable {
    case none = 0
    case foliage = 1
    case stone = 2
    case wood = 3
    case terrain = 4
    case enamel = 5
    case metal = 6
    case water = 7
    case emissive = 8
    case iceJade = 9
    case contactShadow = 10
    case shoreRipple = 11
}

// MARK: - 16-Byte Aligned Metal Uniform Structs (1:1 with WatercolorShaders.metal)

public struct NarrowSeaUniforms {
    public var timeCoastBoardAlpha: SIMD4<Float>
    public var shallowColor: SIMD4<Float>
    public var midColor: SIMD4<Float>
    public var deepColor: SIMD4<Float>
    public var horizonColor: SIMD4<Float>
    public var rippleColor: SIMD4<Float>
    public var chartInkColor: SIMD4<Float>
    public var sunDir: SIMD4<Float>
    public var cameraPos: SIMD4<Float>

    public init(
        time: Float = 0,
        coastRadius: Float = 9.6,
        boardOuterRadius: Float = 11.45,
        chartAlpha: Float = 0.23,
        shallowColor: SIMD3<Float> = SIMD3(0.447, 0.639, 0.722),
        midColor: SIMD3<Float> = SIMD3(0.333, 0.525, 0.624),
        deepColor: SIMD3<Float> = SIMD3(0.243, 0.424, 0.522),
        horizonColor: SIMD3<Float> = SIMD3(0.239, 0.408, 0.502),
        rippleColor: SIMD3<Float> = SIMD3(0.953, 0.933, 0.878),
        chartInkColor: SIMD3<Float> = SIMD3(0.106, 0.169, 0.220),
        sunDir: SIMD3<Float> = simd_normalize(SIMD3(22, 20, 13.5)),
        cameraPos: SIMD3<Float> = SIMD3(0, 18, 16)
    ) {
        self.timeCoastBoardAlpha = SIMD4(time, coastRadius, boardOuterRadius, chartAlpha)
        self.shallowColor = SIMD4(shallowColor, 1)
        self.midColor = SIMD4(midColor, 1)
        self.deepColor = SIMD4(deepColor, 1)
        self.horizonColor = SIMD4(horizonColor, 1)
        self.rippleColor = SIMD4(rippleColor, 1)
        self.chartInkColor = SIMD4(chartInkColor, 1)
        self.sunDir = SIMD4(sunDir, 0)
        self.cameraPos = SIMD4(cameraPos, 1)
    }

    public func toData() -> Data {
        var copy = self
        return withUnsafeBytes(of: &copy) { Data($0) }
    }
}

public struct SkyDomeUniforms {
    public var horizonColor: SIMD4<Float>
    public var midSkyColor: SIMD4<Float>
    public var zenithColor: SIMD4<Float>
    public var horizonSheen: SIMD4<Float>

    public init(
        horizonColor: SIMD3<Float> = SIMD3(0.239, 0.408, 0.502),
        midSkyColor: SIMD3<Float> = SIMD3(0.196, 0.353, 0.443),
        zenithColor: SIMD3<Float> = SIMD3(0.153, 0.286, 0.369),
        horizonSheen: SIMD3<Float> = SIMD3(0.141, 0.243, 0.310)
    ) {
        self.horizonColor = SIMD4(horizonColor, 1)
        self.midSkyColor = SIMD4(midSkyColor, 1)
        self.zenithColor = SIMD4(zenithColor, 1)
        self.horizonSheen = SIMD4(horizonSheen, 1)
    }

    public func toData() -> Data {
        var copy = self
        return withUnsafeBytes(of: &copy) { Data($0) }
    }
}

public struct WeatherUniforms {
    public var timeNightFlags: SIMD4<Float>

    public init(time: Float = 0, isNight: Float = 0, isParticle: Float = 0) {
        self.timeNightFlags = SIMD4(time, isNight, isParticle, 0)
    }

    public func toData() -> Data {
        var copy = self
        return withUnsafeBytes(of: &copy) { Data($0) }
    }
}

// MARK: - Global 37-Hex Domain-Warped Voronoi Field Texture (64x2 RGBA32Float, Zero Recompiles!)

@MainActor
public final class GlobalHexFieldTexture {
    public static let shared = GlobalHexFieldTexture()

    private var defaultTexture: MTLTexture?
    private var defaultProperty: SCNMaterialProperty?

    private init() {}

    /// Always-valid fallback 64x2 RGBA32Float texture so SceneKit Metal never encounters an unbound `uHexFieldTex`.
    public func fallbackProperty(device: MTLDevice? = MTLCreateSystemDefaultDevice()) -> SCNMaterialProperty? {
        if let prop = defaultProperty { return prop }
        guard let dev = device ?? MTLCreateSystemDefaultDevice() else { return nil }
        guard let tex = makeEmptyTexture(device: dev) else { return nil }
        let prop = SCNMaterialProperty(contents: tex)
        prop.minificationFilter = .nearest
        prop.magnificationFilter = .nearest
        prop.mipFilter = .none
        prop.wrapS = .clamp
        prop.wrapT = .clamp
        defaultTexture = tex
        defaultProperty = prop
        return prop
    }

    public func makeEmptyTexture(device: MTLDevice) -> MTLTexture? {
        let desc = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .rgba32Float,
            width: 64,
            height: 2,
            mipmapped: false
        )
        desc.usage = .shaderRead
        desc.storageMode = .shared
        guard let tex = device.makeTexture(descriptor: desc) else { return nil }
        let zeros = [SIMD4<Float>](repeating: .zero, count: 64 * 2)
        zeros.withUnsafeBytes { raw in
            if let base = raw.baseAddress {
                tex.replace(
                    region: MTLRegionMake2D(0, 0, 64, 2),
                    mipmapLevel: 0,
                    withBytes: base,
                    bytesPerRow: 64 * MemoryLayout<SIMD4<Float>>.stride
                )
            }
        }
        return tex
    }

    /// Encodes all <= 37 active hexes into a 64x2 RGBA32Float Metal texture:
    ///   row 0: (cx, cz, biomeCode, hexRadius)
    ///   row 1: (rLinear, gLinear, bLinear, 1.0)
    public func makeProperty(
        positions: [SIMD4<Float>],
        linearColors: [SIMD4<Float>],
        device: MTLDevice? = MTLCreateSystemDefaultDevice()
    ) -> SCNMaterialProperty? {
        guard let dev = device ?? MTLCreateSystemDefaultDevice(),
              let tex = makeEmptyTexture(device: dev) else { return nil }
        var pixels = [SIMD4<Float>](repeating: .zero, count: 64 * 2)
        let n = min(37, min(positions.count, linearColors.count))
        for i in 0..<n {
            pixels[i] = positions[i]
            pixels[64 + i] = linearColors[i]
        }
        pixels.withUnsafeBytes { raw in
            if let base = raw.baseAddress {
                tex.replace(
                    region: MTLRegionMake2D(0, 0, 64, 2),
                    mipmapLevel: 0,
                    withBytes: base,
                    bytesPerRow: 64 * MemoryLayout<SIMD4<Float>>.stride
                )
            }
        }
        let prop = SCNMaterialProperty(contents: tex)
        prop.minificationFilter = .nearest
        prop.magnificationFilter = .nearest
        prop.mipFilter = .none
        prop.wrapS = .clamp
        prop.wrapT = .clamp
        return prop
    }
}

// MARK: - Runtime Metal Shader Library Manager

@MainActor
public final class WatercolorMetalPrograms {
    public static let shared = WatercolorMetalPrograms()

    private var cachedLibrary: MTLLibrary?
    private var cachedDeviceId: UInt64 = 0

    private init() {}

    public func metalLibrary(for device: MTLDevice? = MTLCreateSystemDefaultDevice()) -> MTLLibrary? {
        guard let device else { return nil }
        if let lib = cachedLibrary, cachedDeviceId == device.registryID {
            return lib
        }
        let source = Self.embeddedMetalSource
        do {
            let options = MTLCompileOptions()
            options.fastMathEnabled = true
            let lib = try device.makeLibrary(source: source, options: options)
            cachedLibrary = lib
            cachedDeviceId = device.registryID
            return lib
        } catch {
            NSLog("[WesterosMetal] Failed to compile WatercolorShaders.metal: %@", "\(error)")
            return nil
        }
    }

    public func makeOceanProgram(device: MTLDevice? = MTLCreateSystemDefaultDevice()) -> SCNProgram? {
        guard let lib = metalLibrary(for: device) else { return nil }
        let program = SCNProgram()
        program.library = lib
        program.vertexFunctionName = "narrowSeaVertex"
        program.fragmentFunctionName = "narrowSeaFragment"
        program.isOpaque = true
        return program
    }

    public func makeSkyDomeProgram(device: MTLDevice? = MTLCreateSystemDefaultDevice()) -> SCNProgram? {
        guard let lib = metalLibrary(for: device) else { return nil }
        let program = SCNProgram()
        program.library = lib
        program.vertexFunctionName = "skyDomeVertex"
        program.fragmentFunctionName = "skyDomeFragment"
        program.isOpaque = true
        return program
    }

    public func makeWeatherMistProgram(device: MTLDevice? = MTLCreateSystemDefaultDevice()) -> SCNProgram? {
        guard let lib = metalLibrary(for: device) else { return nil }
        let program = SCNProgram()
        program.library = lib
        program.vertexFunctionName = "weatherMistVertex"
        program.fragmentFunctionName = "weatherMistFragment"
        program.isOpaque = false
        return program
    }

    public func makeWeatherParticleProgram(device: MTLDevice? = MTLCreateSystemDefaultDevice()) -> SCNProgram? {
        guard let lib = metalLibrary(for: device) else { return nil }
        let program = SCNProgram()
        program.library = lib
        program.vertexFunctionName = "weatherParticleVertex"
        program.fragmentFunctionName = "weatherParticleFragment"
        program.isOpaque = false
        return program
    }

    /// Embedded Metal source identical to `Sources/Metal/WatercolorShaders.metal` so runtime
    /// compilation works in SwiftPM, standalone `swiftc`, AND bundled `.app` builds with 0 file IO.
    public static let embeddedMetalSource: String = #"""
#include <metal_stdlib>

using namespace metal;

enum {
    SCNVertexSemanticPosition = 0,
    SCNVertexSemanticNormal = 1,
    SCNVertexSemanticTangent = 2,
    SCNVertexSemanticColor = 3,
    SCNVertexSemanticBoneIndices = 4,
    SCNVertexSemanticBoneWeights = 5,
    SCNVertexSemanticTexcoord0 = 6,
    SCNVertexSemanticTexcoord1 = 7,
    SCNVertexSemanticTexcoord2 = 8,
    SCNVertexSemanticTexcoord3 = 9,
};

struct SCNSceneBuffer {
    float4x4 viewTransform;
    float4x4 inverseViewTransform;
    float4x4 projectionTransform;
    float4x4 viewProjectionTransform;
    float4x4 viewToCubeTransform;
    float4x4 lastFrameViewProjectionTransform;
    float4   ambientLightingColor;
    float4   fogColor;
    float3   fogParameters;
    float2   inverseResolution;
    float    time;
    float    sinTime;
    float    cosTime;
    float    random01;
    float    motionBlurIntensity;
    float    environmentIntensity;
    float4x4 inverseProjectionTransform;
    float4x4 inverseViewProjectionTransform;
    float2   nearFar;
    float4   viewportSize;
    float4x4 inverseTransposeViewTransform;
    float4   clusterScale;
};

struct WCNodeBuffer {
    float4x4 modelTransform;
    float4x4 modelViewTransform;
    float4x4 modelViewProjectionTransform;
    float4x4 normalTransform;
};

struct NarrowSeaUniforms {
    float4 timeCoastBoardAlpha;
    float4 shallowColor;
    float4 midColor;
    float4 deepColor;
    float4 horizonColor;
    float4 rippleColor;
    float4 chartInkColor;
    float4 sunDir;
    float4 cameraPos;
};

struct OceanVertexIn {
    float3 position [[attribute(SCNVertexSemanticPosition)]];
    float2 texcoord [[attribute(SCNVertexSemanticTexcoord0)]];
};

struct OceanVertexOut {
    float4 position [[position]];
    float3 worldPos;
    float2 uv;
};

static inline float wcHash21(float2 p) {
    p = fract(p * float2(123.34f, 456.21f));
    p += dot(p, p + 45.32f);
    return fract(p.x * p.y);
}

static inline float wcVNoise(float2 p) {
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = f * f * (3.0f - 2.0f * f);
    float a = wcHash21(i);
    float b = wcHash21(i + float2(1.0f, 0.0f));
    float c = wcHash21(i + float2(0.0f, 1.0f));
    float d = wcHash21(i + float2(1.0f, 1.0f));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

static inline float wcWatercolorWash(float2 p) {
    float n1 = wcVNoise(p * 0.14f);
    float n2 = wcVNoise(p * 0.29f + float2(4.7f, -2.3f));
    float n3 = wcVNoise(p * 0.62f - float2(1.9f, 6.1f));
    return n1 * 0.54f + n2 * 0.30f + n3 * 0.16f;
}

static inline float wcEvalCompassRose(float2 p, float2 center, float roseR) {
    float2 d = p - center;
    float r = length(d);
    float ang = atan2(d.y, d.x);

    float rhumbAngle = abs(sin(ang * 8.0f));
    float rhumbWidth = 0.014f / max(0.32f, r / roseR);
    float rhumbLine = 1.0f - smoothstep(0.0f, rhumbWidth, rhumbAngle);
    float rhumbFade =
        smoothstep(roseR * 0.84f, roseR * 1.18f, r) *
        (1.0f - smoothstep(roseR * 3.0f, roseR * 8.0f, r));

    float ringOuter = 1.0f - smoothstep(0.0f, roseR * 0.048f, abs(r - roseR));
    float ringInner = 1.0f - smoothstep(0.0f, roseR * 0.04f, abs(r - roseR * 0.76f));

    float cardStar = pow(max(0.0001f, abs(cos(ang * 2.0f))), 16.0f);
    float interStar = pow(max(0.0001f, abs(sin(ang * 2.0f))), 18.0f);
    float starR = mix(roseR * 0.20f, roseR * 1.14f, cardStar) + interStar * roseR * 0.58f;
    float starFill =
        (1.0f - smoothstep(starR - roseR * 0.036f, starR + roseR * 0.036f, r)) *
        (0.42f + 0.58f * step(0.0f, sin(ang * 4.0f)));
    float starEdge = 1.0f - smoothstep(0.0f, roseR * 0.048f, abs(r - starR));

    float medallion = max(max(ringOuter, ringInner) * 0.92f, max(starFill * 0.70f, starEdge * 0.98f));
    return clamp(max(medallion, rhumbLine * rhumbFade * 0.65f), 0.0f, 1.0f);
}

vertex OceanVertexOut narrowSeaVertex(
    OceanVertexIn in [[stage_in]],
    constant WCNodeBuffer& scn_node [[buffer(1)]]
) {
    OceanVertexOut out;
    float4 wp = scn_node.modelTransform * float4(in.position, 1.0f);
    out.worldPos = wp.xyz;
    out.uv = in.texcoord;
    out.position = scn_node.modelViewProjectionTransform * float4(in.position, 1.0f);
    return out;
}

fragment float4 narrowSeaFragment(
    OceanVertexOut in [[stage_in]],
    constant NarrowSeaUniforms& uOcean [[buffer(2)]]
) {
    float uTime = uOcean.timeCoastBoardAlpha.x;
    float uCoastRadius = uOcean.timeCoastBoardAlpha.y;
    float uBoardOuterRadius = uOcean.timeCoastBoardAlpha.z;
    float uChartAlpha = uOcean.timeCoastBoardAlpha.w;

    float2 p = in.worldPos.xz;
    float distCenter = length(p);

    float wash = wcWatercolorWash(p + float2(uTime * 0.04f, -uTime * 0.03f));
    float washVar = (wash - 0.5f) * 0.24f;

    float shoalT = smoothstep(uCoastRadius * 0.75f, uBoardOuterRadius * 1.28f, distCenter);
    float deepT = smoothstep(uBoardOuterRadius * 1.15f, uBoardOuterRadius * 2.8f, distCenter);
    float3 color = mix(uOcean.shallowColor.rgb, uOcean.midColor.rgb, clamp(shoalT + washVar * 0.65f, 0.0f, 1.0f));
    color = mix(color, uOcean.deepColor.rgb, clamp(deepT + washVar * 0.45f, 0.0f, 1.0f));

    color *= (1.0f + washVar * 0.55f);

    float paperTooth =
        (wcVNoise(p * 3.8f) * 0.55f + wcVNoise(p * 9.5f + float2(3.1f, 7.4f)) * 0.45f - 0.5f) * 0.048f;
    color *= (1.0f + paperTooth);

    float2 waveCell = float2(p.x * 0.52f + uTime * 0.06f, p.y * 1.45f);
    float rowNoise = wcHash21(float2(floor(waveCell.y), floor(waveCell.x * 0.45f)));
    float dashY = abs(fract(waveCell.y) - 0.5f);
    float dashX = sin(waveCell.x * 3.14159265f + rowNoise * 6.2831853f);
    float waveStroke =
        (1.0f - smoothstep(0.02f, 0.095f, dashY)) *
        smoothstep(0.58f, 0.94f, dashX) *
        step(0.52f, rowNoise);
    float openSeaMask = smoothstep(uCoastRadius * 0.92f, uCoastRadius * 1.18f, distCenter);
    color = mix(color, uOcean.rippleColor.rgb, waveStroke * openSeaMask * 0.13f);

    float angCoast = atan2(p.y, p.x);
    float organicShore =
        uCoastRadius * 0.97f +
        0.24f * sin(angCoast * 6.0f + 0.35f) +
        0.11f * cos(angCoast * 12.0f - 0.8f) +
        0.032f * sin(uTime * 1.15f + angCoast * 3.0f);
    float dShore = distCenter - organicShore;
    float line1 = (1.0f - smoothstep(0.0f, 0.048f, abs(dShore - 0.16f))) * 0.52f;
    float line2 = (1.0f - smoothstep(0.0f, 0.044f, abs(dShore - 0.62f))) * 0.34f;
    float line3 = (1.0f - smoothstep(0.0f, 0.040f, abs(dShore - 1.12f))) * 0.18f;
    float islandRipples = clamp(max(line1, max(line2, line3)), 0.0f, 0.56f);
    color = mix(color, uOcean.rippleColor.rgb, islandRipples);

    float seaChartMask =
        smoothstep(uBoardOuterRadius * 0.96f, uBoardOuterRadius * 1.08f, distCenter) *
        (1.0f - smoothstep(uBoardOuterRadius * 2.9f, uBoardOuterRadius * 4.5f, distCenter));
    if (seaChartMask > 0.001f) {
        float roseR = uBoardOuterRadius * 0.125f;
        float rx = uBoardOuterRadius * 0.94f;
        float rz = uBoardOuterRadius * 0.84f;
        float cNE = wcEvalCompassRose(p, float2(rx, -rz), roseR);
        float cSE = wcEvalCompassRose(p, float2(rx, rz), roseR);
        float cSW = wcEvalCompassRose(p, float2(-rx, rz), roseR);
        float cNW = wcEvalCompassRose(p, float2(-rx, -rz), roseR);
        float trackR = length(float2(rx, rz));
        float trackArc = (1.0f - smoothstep(0.0f, uBoardOuterRadius * 0.0042f, abs(distCenter - trackR))) * 0.45f;
        float chartInk = clamp(max(max(max(cNE, cSE), max(cSW, cNW)), trackArc), 0.0f, 1.0f);
        color = mix(color, uOcean.chartInkColor.rgb, chartInk * seaChartMask * uChartAlpha);
    }

    float3 V = normalize(uOcean.cameraPos.xyz - in.worldPos);
    float3 L = normalize(uOcean.sunDir.xyz);
    float3 H = normalize(L + V);
    float softSheen = pow(max(H.y, 0.0f), 18.0f) * 0.065f;
    color += uOcean.rippleColor.rgb * softSheen;

    float fogFactor = smoothstep(uBoardOuterRadius * 2.5f, uBoardOuterRadius * 5.6f, distCenter);
    color = mix(color, uOcean.horizonColor.rgb, clamp(fogFactor, 0.0f, 1.0f));

    return float4(color, 1.0f);
}

struct SkyDomeUniforms {
    float4 horizonColor;
    float4 midSkyColor;
    float4 zenithColor;
    float4 horizonSheen;
};

struct SkyVertexIn {
    float3 position [[attribute(SCNVertexSemanticPosition)]];
};

struct SkyVertexOut {
    float4 position [[position]];
    float3 localDir;
};

vertex SkyVertexOut skyDomeVertex(
    SkyVertexIn in [[stage_in]],
    constant WCNodeBuffer& scn_node [[buffer(1)]]
) {
    SkyVertexOut out;
    out.localDir = normalize(in.position);
    out.position = scn_node.modelViewProjectionTransform * float4(in.position, 1.0f);
    return out;
}

fragment float4 skyDomeFragment(
    SkyVertexOut in [[stage_in]],
    constant SkyDomeUniforms& uSky [[buffer(2)]]
) {
    float y = in.localDir.y;
    float h = clamp(y, 0.0f, 1.0f);
    float3 col = mix(uSky.horizonColor.rgb, uSky.midSkyColor.rgb, smoothstep(0.0f, 0.24f, h));
    col = mix(col, uSky.zenithColor.rgb, smoothstep(0.20f, 0.80f, h));
    float mistBand = exp(-pow(max(y, 0.0f) / 0.085f, 2.0f)) * smoothstep(-0.06f, 0.01f, y);
    col += uSky.horizonSheen.rgb * mistBand;
    return float4(col, 1.0f);
}

struct WeatherUniforms {
    float4 timeNightFlags;
};

struct WeatherVertexIn {
    float3 position  [[attribute(SCNVertexSemanticPosition)]];
    float3 normal    [[attribute(SCNVertexSemanticNormal)]];
    float4 color     [[attribute(SCNVertexSemanticColor)]];
    float2 texcoord0 [[attribute(SCNVertexSemanticTexcoord0)]];
    float2 texcoord1 [[attribute(SCNVertexSemanticTexcoord1)]];
    float2 texcoord2 [[attribute(SCNVertexSemanticTexcoord2)]];
    float2 texcoord3 [[attribute(SCNVertexSemanticTexcoord3)]];
};

struct WeatherVertexOut {
    float4 position [[position]];
    float2 uv;
    float4 color;
    float modeFlag;
    float fade;
    float pulse;
};

vertex WeatherVertexOut weatherMistVertex(
    WeatherVertexIn in [[stage_in]],
    constant SCNSceneBuffer& scn_frame [[buffer(0)]],
    constant WCNodeBuffer& scn_node [[buffer(1)]],
    constant WeatherUniforms& uWeather [[buffer(2)]]
) {
    WeatherVertexOut out;
    float uTime = uWeather.timeNightFlags.x;

    float phase = fract(in.texcoord2.y + uTime * in.texcoord2.x);
    float bell = sin(phase * 3.14159265f);
    float lifeFade = smoothstep(0.0f, 0.30f, bell);

    float travel = phase - 0.5f;
    float wave = sin(uTime * 0.55f + in.texcoord2.y * 12.56637f) * 0.065f;
    float3 localCenter = in.position + in.normal * travel + float3(wave, bell * 0.045f, -wave * 0.65f);

    float edgeFade = 1.0f - smoothstep(1.24f, 1.58f, length(localCenter.xz));

    float4 mvCenter = scn_node.modelViewTransform * float4(localCenter, 1.0f);
    float camDist = length(mvCenter.xyz);
    float distFade = clamp(1.22f - camDist * 0.006f, 0.76f, 1.0f);

    float sPulse = 0.88f + 0.22f * bell;
    float2 corner = in.texcoord0 - float2(0.5f);
    mvCenter.xy += corner * in.texcoord1 * sPulse;

    out.position = scn_frame.projectionTransform * mvCenter;
    out.uv = in.texcoord0;
    out.color = in.color;
    out.modeFlag = in.texcoord3.x;
    out.fade = lifeFade * edgeFade * distFade;
    out.pulse = 1.0f;
    return out;
}

fragment float4 weatherMistFragment(
    WeatherVertexOut in [[stage_in]],
    constant WeatherUniforms& uWeather [[buffer(2)]]
) {
    float uNight = uWeather.timeNightFlags.y;
    float2 centered = (in.uv - 0.5f) * 2.0f;
    float m0 = smoothstep(1.0f, 0.14f, length(centered));
    float m1 = smoothstep(0.75f, 0.10f, length(centered - float2(-0.28f, -0.05f)));
    float m2 = smoothstep(0.72f, 0.10f, length(centered - float2(0.30f, 0.02f)));
    float m3 = smoothstep(0.68f, 0.10f, length(centered - float2(-0.04f, -0.22f)));
    float mask = clamp(m0 * 0.58f + (m1 + m2 + m3) * 0.28f, 0.0f, 1.0f) * m0;

    float alpha = in.color.a * mask * in.fade * 0.58f;
    if (alpha < 0.006f) {
        discard_fragment();
    }

    float3 col = in.color.rgb;
    if (in.modeFlag < 0.5f) {
        float3 nightMist = col * float3(0.74f, 0.87f, 1.18f);
        col = mix(col, nightMist, uNight);
    } else if (in.modeFlag < 1.5f) {
        float under = clamp(1.0f - in.uv.y, 0.0f, 1.0f);
        col = mix(col, col * 0.78f + float3(0.18f, 0.06f, 0.02f) * under, uNight);
    } else {
        col = mix(col, col * float3(0.68f, 0.78f, 1.04f), uNight);
    }

    float3 linearCol = pow(max(col, float3(0.0001f)), float3(2.2f));
    return float4(linearCol * alpha, alpha);
}

vertex WeatherVertexOut weatherParticleVertex(
    WeatherVertexIn in [[stage_in]],
    constant SCNSceneBuffer& scn_frame [[buffer(0)]],
    constant WCNodeBuffer& scn_node [[buffer(1)]],
    constant WeatherUniforms& uWeather [[buffer(2)]]
) {
    WeatherVertexOut out;
    float uTime = uWeather.timeNightFlags.x;
    float uNight = uWeather.timeNightFlags.y;
    float modeFlag = in.texcoord3.x;

    float phase = fract(in.texcoord2.y + uTime * in.texcoord2.x);
    float bell = sin(phase * 3.14159265f);
    float lifeFade = smoothstep(0.0f, 0.22f, bell);

    float travel = phase - 0.5f;
    float3 swirl = float3(0.0f);
    if (modeFlag >= 0.5f) {
        float f = uTime * (modeFlag > 2.5f ? 2.1f : 1.45f) + in.texcoord2.y * 18.8495f;
        float amp = (modeFlag > 1.5f && modeFlag < 2.5f) ? 0.095f : 0.055f;
        swirl = float3(sin(f) * amp, sin(f * 0.7f) * 0.02f, cos(f * 0.9f) * amp);
    }

    float3 localCenter = in.position + in.normal * travel + swirl;
    float edgeFade = 1.0f - smoothstep(1.28f, 1.58f, length(localCenter.xz));

    float4 mvCenter = scn_node.modelViewTransform * float4(localCenter, 1.0f);
    float2 corner = in.texcoord0 - float2(0.5f);
    float2 sizeXY = in.texcoord1;

    if (modeFlag < 0.5f) {
        float3 mvVel3 = (scn_node.modelViewTransform * float4(in.normal, 0.0f)).xyz;
        float2 mvVel = mvVel3.xy;
        float vLen = max(0.0001f, length(mvVel));
        float2 upDir = mvVel / vLen;
        float2 rightDir = float2(-upDir.y, upDir.x);
        mvCenter.xy += rightDir * (corner.x * sizeXY.x) + upDir * (corner.y * sizeXY.y);
    } else if (modeFlag > 1.5f && modeFlag < 2.5f) {
        float ang = uTime * 2.5f + in.texcoord2.y * 25.1327f;
        float c = cos(ang);
        float s = sin(ang);
        float flutter = 0.52f + 0.48f * abs(cos(ang * 0.75f));
        float2 p = float2(corner.x * sizeXY.x * flutter, corner.y * sizeXY.y);
        mvCenter.xy += float2(p.x * c - p.y * s, p.x * s + p.y * c);
    } else {
        float sc = modeFlag > 2.5f
            ? (0.85f + 0.30f * sin(uTime * 4.5f + in.texcoord2.y * 31.4f))
            : 1.0f;
        mvCenter.xy += corner * sizeXY * sc;
    }

    out.position = scn_frame.projectionTransform * mvCenter;
    out.uv = in.texcoord0;
    out.color = in.color;
    out.modeFlag = modeFlag;
    out.fade = lifeFade * edgeFade;
    out.pulse = modeFlag > 2.5f
        ? mix(1.12f, 1.85f, uNight) * (0.78f + 0.32f * sin(uTime * 5.0f + in.texcoord2.y * 28.0f))
        : mix(1.0f, 0.84f, uNight);
    return out;
}

fragment float4 weatherParticleFragment(
    WeatherVertexOut in [[stage_in]],
    constant WeatherUniforms& uWeather [[buffer(2)]]
) {
    float uNight = uWeather.timeNightFlags.y;
    float mask = 1.0f;
    if (in.modeFlag < 0.5f) {
        float dx = abs(in.uv.x - 0.5f) * 2.0f;
        float dy = abs(in.uv.y - 0.5f) * 2.0f;
        mask = smoothstep(1.0f, 0.15f, dx) * smoothstep(1.0f, 0.08f, dy);
    } else {
        float2 centered = (in.uv - 0.5f) * 2.0f;
        mask = smoothstep(1.0f, 0.12f, length(centered));
    }

    float alphaBoost = in.modeFlag > 2.5f ? mix(1.0f, 1.35f, uNight) : 1.0f;
    float alpha = clamp(in.color.a * mask * in.fade * alphaBoost, 0.0f, 0.96f);
    if (alpha < 0.012f) {
        discard_fragment();
    }

    float3 col = in.color.rgb * in.pulse;
    if (in.modeFlag < 0.5f) {
        col = mix(col, col * float3(0.80f, 0.90f, 1.15f), uNight);
    }
    float3 linearCol = pow(max(col, float3(0.0001f)), float3(2.2f));
    return float4(linearCol * alpha, alpha);
}
"""#
}

// MARK: - SceneKit Metal Fragment Shader Modifiers (Hand-Inked Watercolor & Gouache)

public enum WatercolorShaderModifiers {
    private struct PresetParams {
        let rimStrength: Float
        let grainAmp: Float
        let shadowLift: Float
        let groundAO: Float
        let vibrance: Float
        let sunWarmth: Float
        let inkStrength: Float
        let silStrength: Float
    }

    private static func params(for preset: WCMaterialPreset) -> PresetParams? {
        switch preset {
        case .foliage:
            return PresetParams(rimStrength: 0.24, grainAmp: 0.092, shadowLift: 1.0, groundAO: 0.20, vibrance: 0.22, sunWarmth: 1.0, inkStrength: 0.74, silStrength: 0.76)
        case .stone:
            return PresetParams(rimStrength: 0.14, grainAmp: 0.104, shadowLift: 0.90, groundAO: 0.24, vibrance: 0.08, sunWarmth: 0.96, inkStrength: 0.84, silStrength: 0.72)
        case .wood:
            return PresetParams(rimStrength: 0.14, grainAmp: 0.102, shadowLift: 0.86, groundAO: 0.23, vibrance: 0.09, sunWarmth: 0.98, inkStrength: 0.82, silStrength: 0.74)
        case .terrain:
            return PresetParams(rimStrength: 0.055, grainAmp: 0.086, shadowLift: 0.84, groundAO: 0.0, vibrance: 0.15, sunWarmth: 0.94, inkStrength: 0.44, silStrength: 0.0)
        case .enamel:
            return PresetParams(rimStrength: 0.20, grainAmp: 0.075, shadowLift: 0.85, groundAO: 0.18, vibrance: 0.14, sunWarmth: 0.96, inkStrength: 0.80, silStrength: 0.74)
        case .metal:
            return PresetParams(rimStrength: 0.18, grainAmp: 0.055, shadowLift: 0.68, groundAO: 0.14, vibrance: 0.06, sunWarmth: 0.88, inkStrength: 0.72, silStrength: 0.62)
        default:
            return nil
        }
    }

    /// Returns SceneKit Metal shader modifiers matching `applyPainterlyStyle` in `materials.ts` 1:1.
    public static func modifiers(for preset: WCMaterialPreset) -> [SCNShaderModifierEntryPoint: String]? {
        if preset == .water {
            return [.fragment: waterFragmentModifier]
        }
        if preset == .iceJade {
            return [.fragment: iceJadeFragmentModifier]
        }
        if preset == .shoreRipple {
            return [.fragment: shoreRippleFragmentModifier]
        }
        guard let p = params(for: preset) else { return nil }
        return [.fragment: buildPainterlyFragmentModifier(p, isFoliage: preset == .foliage, isTerrain: preset == .terrain)]
    }

    public static let oceanFragmentModifier: String = """
    #pragma arguments
    float uCoastRadius;
    float uBoardOuterRadius;
    float uPaintNight;

    #pragma declaration
    static inline float wcSeaHash21(float2 p) {
        p = fract(p * float2(123.34f, 456.21f));
        p += dot(p, p + 45.32f);
        return fract(p.x * p.y);
    }

    static inline float wcSeaVNoise(float2 p) {
        float2 i = floor(p);
        float2 f = fract(p);
        float2 u = f * f * (3.0f - 2.0f * f);
        float a = wcSeaHash21(i);
        float b = wcSeaHash21(i + float2(1.0f, 0.0f));
        float c = wcSeaHash21(i + float2(0.0f, 1.0f));
        float d = wcSeaHash21(i + float2(1.0f, 1.0f));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    static inline float wcSeaWash(float2 p) {
        float n1 = wcSeaVNoise(p * 0.14f);
        float n2 = wcSeaVNoise(p * 0.29f + float2(4.7f, -2.3f));
        float n3 = wcSeaVNoise(p * 0.62f - float2(1.9f, 6.1f));
        return n1 * 0.54f + n2 * 0.30f + n3 * 0.16f;
    }

    static inline float wcSeaCompassRose(float2 p, float2 center, float roseR) {
        float2 d = p - center;
        float r = length(d);
        float ang = atan2(d.y, d.x);

        float rhumbAngle = abs(sin(ang * 8.0f));
        float rhumbWidth = 0.014f / max(0.32f, r / roseR);
        float rhumbLine = 1.0f - smoothstep(0.0f, rhumbWidth, rhumbAngle);
        float rhumbFade =
            smoothstep(roseR * 0.84f, roseR * 1.18f, r) *
            (1.0f - smoothstep(roseR * 3.0f, roseR * 8.0f, r));

        float ringOuter = 1.0f - smoothstep(0.0f, roseR * 0.048f, abs(r - roseR));
        float ringInner = 1.0f - smoothstep(0.0f, roseR * 0.04f, abs(r - roseR * 0.76f));

        float cardStar = pow(max(0.0001f, abs(cos(ang * 2.0f))), 16.0f);
        float interStar = pow(max(0.0001f, abs(sin(ang * 2.0f))), 18.0f);
        float starR = mix(roseR * 0.20f, roseR * 1.14f, cardStar) + interStar * roseR * 0.58f;
        float starFill =
            (1.0f - smoothstep(starR - roseR * 0.036f, starR + roseR * 0.036f, r)) *
            (0.42f + 0.58f * step(0.0f, sin(ang * 4.0f)));
        float starEdge = 1.0f - smoothstep(0.0f, roseR * 0.048f, abs(r - starR));

        float medallion = max(max(ringOuter, ringInner) * 0.92f, max(starFill * 0.70f, starEdge * 0.98f));
        return clamp(max(medallion, rhumbLine * rhumbFade * 0.65f), 0.0f, 1.0f);
    }

    #pragma body
    {
        float3 worldPos = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float3 camPos = scn_frame.inverseViewTransform[3].xyz;
        float uTime = scn_frame.time;
        float coastR = max(6.0f, uCoastRadius);
        float boardR = max(8.0f, uBoardOuterRadius);

        // Sunlit pastel cerulean Narrow Sea matching v16_board_4p_day.png!
        float3 shallowCol = mix(float3(0.495f, 0.690f, 0.775f), float3(0.180f, 0.355f, 0.515f), uPaintNight);
        float3 midCol     = mix(float3(0.385f, 0.580f, 0.685f), float3(0.115f, 0.245f, 0.385f), uPaintNight);
        float3 deepCol    = mix(float3(0.285f, 0.470f, 0.575f), float3(0.075f, 0.165f, 0.280f), uPaintNight);
        float3 horizonCol = mix(float3(0.275f, 0.455f, 0.555f), float3(0.068f, 0.135f, 0.228f), uPaintNight);
        float3 rippleCol  = mix(float3(0.955f, 0.935f, 0.880f), float3(0.745f, 0.855f, 0.935f), uPaintNight);
        float3 chartInk   = mix(float3(0.125f, 0.195f, 0.255f), float3(0.486f, 0.635f, 0.792f), uPaintNight);
        float chartAlpha  = mix(0.21f, 0.18f, uPaintNight);

        float2 p = worldPos.xz;
        float distCenter = length(p);

        // 1. Wet-on-Wet Hand-Painted Watercolor Sea Pigment Bathymetry
        float wash = wcSeaWash(p + float2(uTime * 0.04f, -uTime * 0.03f));
        float washVar = (wash - 0.5f) * 0.24f;

        float shoalT = smoothstep(coastR * 0.75f, boardR * 1.28f, distCenter);
        float deepT = smoothstep(boardR * 1.15f, boardR * 2.8f, distCenter);
        float3 color = mix(shallowCol, midCol, clamp(shoalT + washVar * 0.65f, 0.0f, 1.0f));
        color = mix(color, deepCol, clamp(deepT + washVar * 0.45f, 0.0f, 1.0f));
        color *= (1.0f + washVar * 0.55f);

        float paperTooth =
            (wcSeaVNoise(p * 3.8f) * 0.55f + wcSeaVNoise(p * 9.5f + float2(3.1f, 7.4f)) * 0.45f - 0.5f) * 0.048f;
        color *= (1.0f + paperTooth);

        // 2. Delicate Hand-Drawn Horizontal Nautical Wave-Hatch Dashes
        float2 waveCell = float2(p.x * 0.52f + uTime * 0.06f, p.y * 1.45f);
        float rowNoise = wcSeaHash21(float2(floor(waveCell.y), floor(waveCell.x * 0.45f)));
        float dashY = abs(fract(waveCell.y) - 0.5f);
        float dashX = sin(waveCell.x * 3.14159265f + rowNoise * 6.2831853f);
        float waveStroke =
            (1.0f - smoothstep(0.02f, 0.095f, dashY)) *
            smoothstep(0.58f, 0.94f, dashX) *
            step(0.52f, rowNoise);
        float openSeaMask = smoothstep(coastR * 0.92f, coastR * 1.18f, distCenter);
        color = mix(color, rippleCol, waveStroke * openSeaMask * 0.13f);

        // 3. Crisp Fine Concentric Cartographic Shoreline Ripples around Westeros Island
        float angCoast = atan2(p.y, p.x);
        float organicShore =
            coastR * 0.97f +
            0.24f * sin(angCoast * 6.0f + 0.35f) +
            0.11f * cos(angCoast * 12.0f - 0.8f) +
            0.032f * sin(uTime * 1.15f + angCoast * 3.0f);
        float dShore = distCenter - organicShore;
        float line1 = (1.0f - smoothstep(0.0f, 0.048f, abs(dShore - 0.16f))) * 0.52f;
        float line2 = (1.0f - smoothstep(0.0f, 0.044f, abs(dShore - 0.62f))) * 0.34f;
        float line3 = (1.0f - smoothstep(0.0f, 0.040f, abs(dShore - 1.12f))) * 0.18f;
        float islandRipples = clamp(max(line1, max(line2, line3)), 0.0f, 0.56f);
        color = mix(color, rippleCol, islandRipples);

        // 4. 4-Quadrant 8-Point Cartographic Compass Roses & Fine Sepia Rhumb Lines
        float seaChartMask =
            smoothstep(boardR * 0.96f, boardR * 1.08f, distCenter) *
            (1.0f - smoothstep(boardR * 2.9f, boardR * 4.5f, distCenter));
        if (seaChartMask > 0.001f) {
            float roseR = boardR * 0.125f;
            float rx = boardR * 0.94f;
            float rz = boardR * 0.84f;
            float cNE = wcSeaCompassRose(p, float2(rx, -rz), roseR);
            float cSE = wcSeaCompassRose(p, float2(rx, rz), roseR);
            float cSW = wcSeaCompassRose(p, float2(-rx, rz), roseR);
            float cNW = wcSeaCompassRose(p, float2(-rx, -rz), roseR);
            float trackR = length(float2(rx, rz));
            float trackArc = (1.0f - smoothstep(0.0f, boardR * 0.0042f, abs(distCenter - trackR))) * 0.45f;
            float chartInkAmt = clamp(max(max(max(cNE, cSE), max(cSW, cNW)), trackArc), 0.0f, 1.0f);
            color = mix(color, chartInk, chartInkAmt * seaChartMask * chartAlpha);
        }

        // 5. Soft sunlit / moonlit watercolor sheen + seamless distant horizon blend
        float3 V = normalize(camPos - worldPos);
        float3 L = normalize(mix(float3(22.0f, 20.0f, 13.5f), float3(18.0f, 20.0f, 14.0f), uPaintNight));
        float3 H = normalize(L + V);
        color += rippleCol * (pow(max(H.y, 0.0f), 18.0f) * 0.065f);

        float fogFactor = smoothstep(boardR * 2.5f, boardR * 5.6f, distCenter);
        color = mix(color, horizonCol, clamp(fogFactor, 0.0f, 1.0f));

        // Convert sRGB palette to linear for SceneKit's HDR linear output pipeline!
        float3 linearCol = pow(max(color, float3(0.0001f)), float3(2.2f));
        _output.color = float4(linearCol, 1.0f);
    }
    """

    public static let skyDomeFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma body
    {
        float3 worldPos = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float3 dir = normalize(worldPos);
        float y = dir.y;
        float h = clamp(y, 0.0f, 1.0f);

        float3 horizonCol = mix(float3(0.239f, 0.408f, 0.502f), float3(0.063f, 0.125f, 0.212f), uPaintNight);
        float3 midSkyCol  = mix(float3(0.196f, 0.353f, 0.443f), float3(0.043f, 0.090f, 0.161f), uPaintNight);
        float3 zenithCol  = mix(float3(0.153f, 0.286f, 0.369f), float3(0.027f, 0.063f, 0.118f), uPaintNight);
        float3 sheenCol   = mix(float3(0.141f, 0.243f, 0.310f), float3(0.039f, 0.094f, 0.169f), uPaintNight);

        float3 col = mix(horizonCol, midSkyCol, smoothstep(0.0f, 0.24f, h));
        col = mix(col, zenithCol, smoothstep(0.20f, 0.80f, h));
        float mistBand = exp(-pow(max(y, 0.0f) / 0.085f, 2.0f)) * smoothstep(-0.06f, 0.01f, y);
        col += sheenCol * mistBand;

        float3 linearCol = pow(max(col, float3(0.0001f)), float3(2.2f));
        _output.color = float4(linearCol, 1.0f);
    }
    """

    private static let shoreRippleFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma transparent
    #pragma body
    {
        float3 worldPos = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float uTime = scn_frame.time;
        float vDist = _surface.diffuseTexcoord.x;
        if (vDist < -1.24f || vDist > 0.16f) {
            discard_fragment();
        }

        float wobble =
            0.025f * sin(worldPos.x * 0.56f + worldPos.z * 0.46f + uTime * 0.72f) +
            0.013f * cos(worldPos.z * 1.1f - worldPos.x * 0.86f - uTime * 0.54f) +
            0.007f * sin(worldPos.x * 1.9f - worldPos.z * 1.6f);
        float d = vDist + wobble;

        float shoalOuter = smoothstep(-1.14f, -0.04f, d);
        float shoalInner = 1.0f - smoothstep(0.01f, 0.12f, d);
        float shoalMask = shoalOuter * shoalInner;
        float coveGlow = smoothstep(-0.55f, -0.02f, d) * shoalInner;

        float breath1 = 0.86f + 0.14f * sin(worldPos.x * 0.85f + worldPos.z * 1.05f);
        float breath2 = 0.76f + 0.24f * cos(worldPos.x * 1.2f - worldPos.z * 0.85f + 1.2f);
        float breath3 = 0.64f + 0.36f * sin(worldPos.x * 1.4f + worldPos.z * 1.28f - 0.7f);

        float r1 = (1.0f - smoothstep(0.0f, 0.032f, abs(d + 0.13f))) * breath1;
        float r2 = (1.0f - smoothstep(0.0f, 0.028f, abs(d + 0.44f))) * 0.64f * breath2;
        float r3 = (1.0f - smoothstep(0.0f, 0.025f, abs(d + 0.82f))) * 0.36f * breath3;
        float rippleLine = clamp(max(r1, max(r2, r3)), 0.0f, 1.0f);

        float shoreInk = (1.0f - smoothstep(0.0f, 0.038f, abs(d - 0.008f))) * 0.74f;

        float3 shoalCol  = mix(float3(0.49f, 0.72f, 0.80f), float3(0.18f, 0.36f, 0.52f), uPaintNight);
        float3 rippleCol = mix(float3(0.95f, 0.93f, 0.88f), float3(0.74f, 0.85f, 0.93f), uPaintNight);
        float3 inkCol    = mix(float3(0.22f, 0.15f, 0.10f), float3(0.11f, 0.15f, 0.23f), uPaintNight);

        float shoalAlpha  = mix(0.26f, 0.20f, uPaintNight);
        float rippleAlpha = mix(0.56f, 0.44f, uPaintNight);

        float3 col = shoalCol;
        float alpha = (shoalMask * 0.62f + coveGlow * 0.38f) * shoalAlpha;

        col = mix(col, rippleCol, rippleLine * 0.94f);
        alpha = max(alpha, rippleLine * rippleAlpha);

        col = mix(col, inkCol, shoreInk * 0.92f);
        alpha = max(alpha, shoreInk * 0.62f);

        if (alpha < 0.01f) {
            discard_fragment();
        }
        float3 linearCol = pow(max(col, float3(0.0001f)), float3(2.2f));
        // Premultiplied alpha for SceneKit Metal `#pragma transparent` blending!
        _output.color = float4(linearCol * alpha, alpha);
    }
    """

    private static func buildPainterlyFragmentModifier(_ p: PresetParams, isFoliage: Bool = false, isTerrain: Bool = false) -> String {
        let rim = String(format: "%.4f", p.rimStrength)
        let grain = String(format: "%.4f", p.grainAmp)
        let lift = String(format: "%.4f", p.shadowLift)
        let ao = String(format: "%.4f", p.groundAO)
        let vib = String(format: "%.4f", p.vibrance)
        let warm = String(format: "%.4f", p.sunWarmth)
        let ink = String(format: "%.4f", p.inkStrength)
        let sil = String(format: "%.4f", p.silStrength)
        let extraArgs = isTerrain ? """
        float uHexCount;
        float4 uHexCenterRadius;
        float4 uSelfGroundCol;
        texture2d<float> uHexFieldTex;
        """ : ""
        let terrainSeamlessBlend = isTerrain ? """
            // TRUE GLOBAL WORLD-SPACE DOMAIN-WARPED VORONOI BIOME FIELD (#390/#392/#399 — 0.000% visible 60° hex borders!)
            // Mode 1 (uHexCenterRadius.w ≈ 1.0): Interior Hex Terrain Disks
            // Mode 2 (uHexCenterRadius.w ≈ 2.0): Land-Fused Harbor Terraces & 360° Organic Coastal Headlands (turf-top only!)
            float wcBorderInkFade = 1.0f;
            if (uHexCenterRadius.w > 0.5f) {
                bool wcIsCoastalTurfMode = (uHexCenterRadius.w > 1.5f);
                float wcHexD = 0.0f;
                if (!wcIsCoastalTurfMode) {
                    float2 wcRel = wcWorldPos.xz - uHexCenterRadius.xy;
                    float wcApothem = max(0.5f, uHexCenterRadius.z * 0.8660254f);
                    const float2 wcEdgeNormals[6] = {
                        float2( 0.5000000f,  0.8660254f),
                        float2(-0.5000000f,  0.8660254f),
                        float2(-1.0000000f,  0.0000000f),
                        float2(-0.5000000f, -0.8660254f),
                        float2( 0.5000000f, -0.8660254f),
                        float2( 1.0000000f,  0.0000000f)
                    };
                    for (int e = 0; e < 6; ++e) {
                        wcHexD = max(wcHexD, dot(wcRel, wcEdgeNormals[e]) / wcApothem);
                    }
                    // Fade pen-and-ink terrain creases cleanly to 0 before every shared interior edge!
                    wcBorderInkFade = smoothstep(0.86f, 0.64f, wcHexD);
                }

                int hexCount = int(uHexCount + 0.5f);
                if (hexCount > 0) {
                    float2 wp2 = wcWorldPos.xz;
                    // Sweeping 3-octave world-space FBM domain warp (±32–42% of hex radius -> ZERO 60° straight lines!)
                    float2 warp1 = float2(
                        wcNoise3(float3(wp2 * 0.38f, 11.3f)) - 0.5f,
                        wcNoise3(float3(wp2 * 0.38f, 37.9f)) - 0.5f
                    );
                    float2 warp2 = float2(
                        wcNoise3(float3(wp2 * 1.08f, 73.1f)) - 0.5f,
                        wcNoise3(float3(wp2 * 1.08f, 97.7f)) - 0.5f
                    );
                    float2 warp3 = float2(
                        wcNoise3(float3(wp2 * 3.15f, 141.7f)) - 0.5f,
                        wcNoise3(float3(wp2 * 3.15f, 193.3f)) - 0.5f
                    );
                    float2 pWarp = wp2 + warp1 * 1.48f + warp2 * 0.48f + warp3 * 0.16f;

                    // Pass 1: global minimum warped distance (gently protecting inner landmark sanctuary < 0.44 R)
                    float dMin = 1e9f;
                    for (int i = 0; i < 37; ++i) {
                        if (i >= hexCount) break;
                        float4 hp = uHexFieldTex.read(uint2(uint(i), 0u));
                        float rTrue = length(wp2 - hp.xy);
                        float rWarp = length(pWarp - hp.xy);
                        float corePull = smoothstep(hp.w * 0.56f, hp.w * 0.24f, rTrue);
                        float d = mix(rWarp, rTrue, corePull * 0.88f);
                        dMin = min(dMin, d);
                    }

                    // Pass 2: C∞ smooth watercolor softmax across nearby warped Voronoi cells (0 seams at 2-way & 3-way corners!)
                    float3 wcVorCol = float3(0.0f);
                    float wcVorW = 0.0f;
                    float wForest = 0.0f;
                    float wPasture = 0.0f;
                    float wField = 0.0f;
                    float wHill = 0.0f;
                    float wMtn = 0.0f;
                    float wSnow = 0.0f;

                    for (int i = 0; i < 37; ++i) {
                        if (i >= hexCount) break;
                        float4 hp = uHexFieldTex.read(uint2(uint(i), 0u));
                        float rTrue = length(wp2 - hp.xy);
                        float rWarp = length(pWarp - hp.xy);
                        float corePull = smoothstep(hp.w * 0.56f, hp.w * 0.24f, rTrue);
                        float d = mix(rWarp, rTrue, corePull * 0.88f);
                        float dd = d - dMin;
                        if (dd > 0.72f) continue;
                        float4 hc = uHexFieldTex.read(uint2(uint(i), 1u));
                        float3 cellCol = hc.rgb;
                        float bCode = hp.z;

                        // Concept Sheet 08 Unified Continental Fabric (#420/#423/#441):
                        // ~85% of the island shares cohesive sunlit olive-sage / warm meadow earth; localized terracotta
                        // clay, organically wind-feathered glacier frost, or red desert earth emerge ONLY gently inside r < 0.52 R!
                        float coreWarp = (wcNoise3(float3(wp2 * 1.45f, 83.2f)) - 0.5f) * hp.w * 0.26f;
                        float coreEarth = smoothstep(hp.w * 0.54f, hp.w * 0.18f, rTrue + coreWarp);
                        if (coreEarth > 0.005f) {
                            if (bCode > 3.5f && bCode < 4.5f) {
                                // Hills (brick): warm terracotta clay earth (#C48E63 linear) tightly beneath kilns/crags
                                cellCol = mix(cellCol, float3(0.555f, 0.268f, 0.125f), coreEarth * 0.54f);
                            } else if (bCode > 5.5f && bCode < 6.5f) {
                                // Winter: organically wind-feathered glacier frost (#D4E2EA linear) tightly beneath ice spires / Wall
                                cellCol = mix(cellCol, float3(0.655f, 0.762f, 0.825f), coreEarth * 0.58f);
                            } else if (bCode > 6.5f) {
                                // Red Waste: warm sunlit desert ochre (#CCA26B linear) tightly inside canyon core
                                cellCol = mix(cellCol, float3(0.610f, 0.360f, 0.145f), coreEarth * 0.52f);
                            } else if (bCode < 0.5f) {
                                // Deep Forest: subtle rich mossy canopy floor directly under central grove
                                cellCol *= mix(1.0f, 0.89f, coreEarth * 0.62f);
                            }
                        }

                        float w = exp(-dd / 0.185f);
                        wcVorCol += cellCol * w;
                        wcVorW += w;
                        if (bCode < 1.5f) wForest += w;
                        else if (bCode < 2.5f) wPasture += w;
                        else if (bCode < 3.5f) wField += w;
                        else if (bCode < 4.5f) wHill += w;
                        else if (bCode < 5.5f) wMtn += w;
                        else if (bCode < 6.5f) wSnow += w;
                    }

                    float invW = 1.0f / max(wcVorW, 0.0001f);
                    float3 globalBiomeCol = wcVorCol * invW;
                    wForest *= invW; wPasture *= invW; wField *= invW;
                    wHill *= invW; wMtn *= invW; wSnow *= invW;

                    // 100% Continuous World-Space Procedural Biome Micro-Detail (ZERO clipped directional UV stripes!)
                    float mMed = wcNoise3(float3(wp2 * 2.9f, 13.7f));
                    float mFine = wcNoise3(float3(wp2 * 7.4f, 4.1f));
                    float mSpec = wcNoise3(float3(wp2 * 14.8f, 29.3f));

                    float3 forestDetail = mix(float3(0.90f, 0.94f, 0.88f), float3(1.08f, 1.07f, 0.92f), mMed)
                                        * (0.96f + 0.08f * smoothstep(0.62f, 0.86f, mFine));
                    float3 pastureDetail = mix(float3(0.94f, 0.97f, 0.90f), float3(1.07f, 1.08f, 0.94f), mMed)
                                         + float3(0.065f, 0.058f, 0.022f) * smoothstep(0.85f, 0.96f, mSpec);
                    float3 fieldDetail = mix(float3(0.93f, 0.90f, 0.82f), float3(1.09f, 1.05f, 0.89f), mMed * 0.6f + mFine * 0.4f);
                    float3 hillDetail = mix(float3(0.90f, 0.86f, 0.82f), float3(1.08f, 1.03f, 0.95f), mFine);
                    float3 mtnDetail = mix(float3(0.88f, 0.90f, 0.92f), float3(1.08f, 1.08f, 1.05f), mFine * 0.7f + mSpec * 0.3f);
                    float3 snowDetail = mix(float3(0.94f, 0.96f, 1.00f), float3(1.05f, 1.06f, 1.08f), mMed)
                                      + float3(0.035f, 0.052f, 0.072f) * smoothstep(0.83f, 0.96f, mSpec);
                    float wRest = max(0.0f, 1.0f - (wForest + wPasture + wField + wHill + wMtn + wSnow));

                    float3 microMul = float3(1.0f) * wRest
                                    + forestDetail * wForest + pastureDetail * wPasture + fieldDetail * wField
                                    + hillDetail * wHill + mtnDetail * wMtn + snowDetail * wSnow;
                    globalBiomeCol *= microMul;

                    // Recover exact pre-albedo PBR lighting + 4096px shadows + 0.22 SSAO scalar directly from `_surface.diffuse.rgb`!
                    // Cancels out ANY baked vertex-color difference across hex rims, HarborLandwardTerrace & OrganicIslandCoast 100%!
                    float baseAlbedoLuma = max(0.03f, dot(_surface.diffuse.rgb, float3(0.2126f, 0.7152f, 0.0722f)));
                    float curShadedLuma = dot(_output.color.rgb, float3(0.2126f, 0.7152f, 0.0722f));
                    float exactLightScalar = clamp(curShadedLuma / baseAlbedoLuma, 0.25f, 2.40f);
                    float3 pureGlobalShaded = globalBiomeCol * exactLightScalar;

                    if (wcIsCoastalTurfMode) {
                        // Slope-blended Global Voronoi turf crest (#404/#407): 100% pixel-identical continental turf on
                        // flat/gentle headland tops & HarborLandwardTerrace aprons, transitioning organically along the
                        // noisy cliff lip into warm sunlit stratified sandstone sea-cliffs & golden cove beaches!
                        float coastLipNoise = (wcNoise3(float3(wp2 * 2.4f, 19.7f)) - 0.5f) * 0.014f;
                        float turfMask = smoothstep(0.55f, 0.80f, wcN.y) * smoothstep(0.012f, 0.032f, wcWorldPos.y + coastLipNoise);
                        if (turfMask > 0.005f) {
                            _output.color.rgb = mix(_output.color.rgb, pureGlobalShaded, turfMask);
                            wcBorderInkFade = mix(1.0f, 0.0f, turfMask);
                        }
                    } else {
                        // Preserve subtle inner landmark color modulation (< 0.56 R) while converging 100% bit-for-bit across all seams!
                        float3 selfLin = max(uSelfGroundCol.rgb, float3(0.025f));
                        float3 ratioShaded = _output.color.rgb * clamp(globalBiomeCol / selfLin, float3(0.14f), float3(9.0f));
                        float seamNormT = smoothstep(0.52f, 0.86f, wcHexD);
                        _output.color.rgb = mix(ratioShaded, pureGlobalShaded, seamNormT);
                    }
                }
            }
        """ : "float wcBorderInkFade = 1.0f;"
        let foliageCrownBoost = isFoliage ? """
            // Dorfromantik sunlit golden-chartreuse crown warmth vs rich cool pine-teal shadow!
            float wcCrownSun = smoothstep(0.38f, 0.88f, wcSunWrap) * (1.0f - uPaintNight);
            float wcDeepShade = (1.0f - smoothstep(0.10f, 0.52f, wcSunWrap)) * (1.0f - uPaintNight);
            _output.color.rgb *= mix(float3(1.0f), float3(1.14f, 1.16f, 0.88f), wcCrownSun * 0.55f);
            _output.color.rgb *= mix(float3(1.0f), float3(0.82f, 0.96f, 1.04f), wcDeepShade * 0.42f);
        """ : ""

        return """
        #pragma arguments
        float uPaintNight;
        \(extraArgs)

        #pragma declaration
        static inline float wcHash3(float3 p) {
            p = fract(p * 0.3183099f + 0.1f);
            p *= 17.0f;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        static inline float wcNoise3(float3 x) {
            float3 i = floor(x);
            float3 f = fract(x);
            f = f * f * (3.0f - 2.0f * f);
            return mix(
                mix(
                    mix(wcHash3(i + float3(0.0f, 0.0f, 0.0f)), wcHash3(i + float3(1.0f, 0.0f, 0.0f)), f.x),
                    mix(wcHash3(i + float3(0.0f, 1.0f, 0.0f)), wcHash3(i + float3(1.0f, 1.0f, 0.0f)), f.x),
                    f.y
                ),
                mix(
                    mix(wcHash3(i + float3(0.0f, 0.0f, 1.0f)), wcHash3(i + float3(1.0f, 0.0f, 1.0f)), f.x),
                    mix(wcHash3(i + float3(0.0f, 1.0f, 1.0f)), wcHash3(i + float3(1.0f, 1.0f, 1.0f)), f.x),
                    f.y
                ),
                f.z
            );
        }

        #pragma body
        {
            float3 wcWorldPos = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
            float3 wcN = normalize((scn_frame.inverseViewTransform * float4(_surface.normal, 0.0f)).xyz);
            float3 wcV = normalize((scn_frame.inverseViewTransform * float4(_surface.view, 0.0f)).xyz);
            float3 wcNV = normalize(_surface.normal);
            float3 wcViewDir = normalize(_surface.view);
            float3 wcSun = normalize(mix(float3(0.56f, 0.78f, 0.42f), float3(-0.36f, 0.74f, 0.56f), uPaintNight));
            float wcSunWrap = clamp(dot(wcN, wcSun) * 0.5f + 0.5f, 0.0f, 1.0f);

            // 1. Soft 3-Band Velvety Gouache Tonal Wash + Sunlit Warm vs Cool-Periwinkle Split (v16 pastel calibration)
            float wcGouacheStep = smoothstep(0.16f, 0.30f, wcSunWrap) * 0.46f + smoothstep(0.54f, 0.70f, wcSunWrap) * 0.54f;
            float wcBand = mix(smoothstep(0.14f, 0.86f, wcSunWrap), wcGouacheStep, 0.38f);

            float3 wcCoolTint = mix(float3(0.76f, 0.84f, 1.08f), float3(0.66f, 0.78f, 1.15f), uPaintNight);
            float3 wcWarmTint = mix(float3(1.10f, 1.05f, 0.93f), float3(0.96f, 1.05f, 1.14f), uPaintNight);
            float3 wcTint = mix(wcCoolTint, wcWarmTint, wcBand);
            _output.color.rgb *= mix(float3(1.0f), wcTint, \(warm)f);
            \(foliageCrownBoost)
            \(terrainSeamlessBlend)

            float3 wcShadowFill = mix(float3(0.032f, 0.048f, 0.076f), float3(0.015f, 0.026f, 0.054f), uPaintNight);
            _output.color.rgb += wcShadowFill * (1.0f - wcBand) * \(lift)f;

            // 2. Tri-Octave Analytical Cold-Pressed Watercolor Paper Tooth
            float wcN0 = wcNoise3(wcWorldPos * 2.4f);
            float wcN1 = wcNoise3(wcWorldPos * 6.8f);
            float wcN2 = wcNoise3(wcWorldPos * 21.5f);
            float wcBrush = (wcN0 * 0.34f + wcN1 * 0.40f + wcN2 * 0.26f) - 0.5f;
            _output.color.rgb *= (1.0f + wcBrush * (\(grain)f * 2.0f));
            float3 wcPigmentSplit = mix(float3(0.948f, 0.985f, 1.046f), float3(1.048f, 1.012f, 0.944f), clamp(wcBrush + 0.5f, 0.0f, 1.0f));
            _output.color.rgb *= wcPigmentSplit;

            // 3. Delicate Backlit Velvet Rim
            float wcFres = pow(max(0.0001f, 1.0f - max(dot(wcN, wcV), 0.0f)), 2.7f);
            float3 wcRimCol = mix(float3(1.0f, 0.94f, 0.78f), float3(0.68f, 0.86f, 1.0f), uPaintNight);
            _output.color.rgb += wcRimCol * wcFres * (0.25f + 0.75f * wcSunWrap) * \(rim)f;

            // 4. Warm-Sepia Grounded Base Contact-AO Footing
            float wcFootT = smoothstep(0.01f, 0.15f, wcWorldPos.y);
            float3 wcBaseTint = mix(float3(1.0f - \(ao)f, 1.0f - \(ao)f * 1.12f, 1.0f - \(ao)f * 1.24f), float3(1.0f), wcFootT);
            _output.color.rgb *= wcBaseTint;

            // 5. Storybook Watercolor Vibrance Lift
            float wcLuma = dot(_output.color.rgb, float3(0.2126f, 0.7152f, 0.0722f));
            _output.color.rgb = max(float3(0.0f), mix(float3(wcLuma), _output.color.rgb, 1.0f + \(vib)f));

            // 6. Real-Time Warm-Sepia Pen-and-Ink Crease & Silhouette Linework (floor 0.68)
            float3 wcNDelta = abs(dfdx(wcNV)) + abs(dfdy(wcNV));
            float wcNGrad = length(wcNDelta);
            float wcCreaseInk = smoothstep(0.21f, 0.62f, wcNGrad) * \(ink)f * wcBorderInkFade;
            float wcNdotV = clamp(abs(dot(wcNV, wcViewDir)), 0.0f, 1.0f);
            float wcSilInk = smoothstep(0.62f, 0.84f, 1.0f - wcNdotV) * \(sil)f;
            float wcInkFade = clamp(1.25f - length(_surface.position) * 0.011f, 0.68f, 1.0f);
            float wcInkAmt = clamp(max(wcCreaseInk, wcSilInk) * wcInkFade, 0.0f, 0.76f);
            float3 wcSepiaInk = mix(float3(0.062f, 0.040f, 0.026f), float3(0.024f, 0.026f, 0.044f), uPaintNight);
            float3 wcFinalInk = min(_output.color.rgb * 0.48f, wcSepiaInk);
            _output.color.rgb = mix(_output.color.rgb, wcFinalInk, wcInkAmt);

            // 7. Gentle Khronos AgX-Style Highlight Roll-Off (kills neon yellow/lime clipping, preserves creamy gouache!)
            float3 wcPeak = max(_output.color.rgb - float3(0.68f), float3(0.0f));
            _output.color.rgb = _output.color.rgb / (float3(1.0f) + wcPeak * 0.42f);
            float wcPostLuma = dot(_output.color.rgb, float3(0.2126f, 0.7152f, 0.0722f));
            float wcDesat = smoothstep(0.55f, 1.15f, wcPostLuma) * 0.24f;
            _output.color.rgb = mix(_output.color.rgb, float3(wcPostLuma), wcDesat);
        }
        """
    }

    private static let waterFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma body
    {
        // Calm Dorfromantik slate-cerulean recessed watercolor river/cove surface (zero neon plastic glare!)
        float3 wp = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0f)).xyz;
        float t = scn_frame.time;
        float r1 = sin(wp.x * 6.2f + wp.z * 4.4f + t * 1.45f);
        float r2 = cos(wp.x * 4.3f - wp.z * 7.1f - t * 1.15f);
        float ripple = (r1 * r2) * 0.5f + 0.5f;
        float3 calmTint = mix(float3(0.86f, 0.94f, 0.97f), float3(0.56f, 0.72f, 0.92f), uPaintNight);
        _output.color.rgb *= calmTint;
        float3 shimmerCol = mix(float3(0.94f, 0.95f, 0.88f), float3(0.64f, 0.82f, 0.98f), uPaintNight);
        float fres = pow(max(0.0001f, 1.0f - max(dot(normalize(_surface.normal), normalize(_surface.view)), 0.0f)), 2.5f);
        _output.color.rgb += shimmerCol * (smoothstep(0.76f, 0.97f, ripple) * 0.065f + fres * 0.09f);
    }
    """

    private static let iceJadeFragmentModifier: String = """
    #pragma arguments
    float uPaintNight;

    #pragma body
    {
        float3 nV = normalize(_surface.normal);
        float3 vDir = normalize(_surface.view);
        float fres = pow(max(0.0001f, 1.0f - max(dot(nV, vDir), 0.0f)), 2.3f);
        float3 frostRim = mix(float3(0.52f, 0.86f, 1.0f), float3(0.45f, 0.88f, 1.0f), uPaintNight);
        _output.color.rgb += frostRim * fres * mix(0.45f, 0.82f, uPaintNight);
    }
    """
}
