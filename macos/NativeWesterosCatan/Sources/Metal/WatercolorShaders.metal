#include <metal_stdlib>

using namespace metal;

// Inline SceneKit Metal definitions so MTLDevice.makeLibrary(source:) compiles
// cleanly at runtime on every macOS machine without requiring Xcode SDK headers.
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

// ============================================================================
// Pure Apple Metal Watercolor Shaders for Realm of Westeros: Catan
// Compiled at runtime via MTLDevice.makeLibrary(source:options:) — zero
// external `metallib` CLI dependency!
//
// Includes:
//   1. Narrow Sea Wet-on-Wet Watercolor Cartographic Ocean + 3 Concentric
//      Shoreline Ripples + 4-Quadrant 8-Point Compass Roses & 16 Rhumb Lines
//   2. Atmospheric Coastal Horizon Sky Dome (seamless Day/Night ocean match)
//   3. Per-Hex GPU Localized Micro-Weather Mist & Particle Shaders
// ============================================================================

struct WCNodeBuffer {
    float4x4 modelTransform;
    float4x4 modelViewTransform;
    float4x4 modelViewProjectionTransform;
    float4x4 normalTransform;
};

// ============================================================================
// 1. NARROW SEA WATERCOLOR CARTOGRAPHIC OCEAN
// ============================================================================

struct NarrowSeaUniforms {
    float4 timeCoastBoardAlpha;  // x=uTime, y=uCoastRadius, z=uBoardOuterRadius, w=uChartAlpha
    float4 shallowColor;         // rgb + pad
    float4 midColor;             // rgb + pad
    float4 deepColor;            // rgb + pad
    float4 horizonColor;         // rgb + pad
    float4 rippleColor;          // rgb + pad
    float4 chartInkColor;        // rgb + pad
    float4 sunDir;               // xyz normalized + pad
    float4 cameraPos;            // xyz world camera position + pad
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

    // 1. Soft Hand-Painted Watercolor Sea Pigment Bathymetry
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

    // 2. Delicate Hand-Drawn Horizontal Nautical Wave-Hatch Dashes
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

    // 3. Crisp Fine Concentric Cartographic Shoreline Ripple Contour Lines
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

    // 4. Crisp 8-Point Cartographic Compass Roses & Fine Sepia-Ink Rhumb Lines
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

    // 5. Gentle sunlit / moonlit watercolor surface sheen
    float3 V = normalize(uOcean.cameraPos.xyz - in.worldPos);
    float3 L = normalize(uOcean.sunDir.xyz);
    float3 H = normalize(L + V);
    float softSheen = pow(max(H.y, 0.0f), 18.0f) * 0.065f;
    color += uOcean.rippleColor.rgb * softSheen;

    // Seamless distant horizon blend into atmospheric sky dome
    float fogFactor = smoothstep(uBoardOuterRadius * 2.5f, uBoardOuterRadius * 5.6f, distCenter);
    color = mix(color, uOcean.horizonColor.rgb, clamp(fogFactor, 0.0f, 1.0f));

    return float4(color, 1.0f);
}

// ============================================================================
// 2. ATMOSPHERIC COASTAL HORIZON SKY DOME
// ============================================================================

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

// ============================================================================
// 3. PER-HEX GPU LOCALIZED MICRO-WEATHER (MIST + PARTICLES)
// ============================================================================

struct WeatherUniforms {
    float4 timeNightFlags;  // x=uWeatherTime, y=uWeatherNight, z=isParticle, w=pad
};

struct WeatherVertexIn {
    float3 position  [[attribute(SCNVertexSemanticPosition)]];   // anchor xyz
    float3 normal    [[attribute(SCNVertexSemanticNormal)]];     // motion xyz
    float4 color     [[attribute(SCNVertexSemanticColor)]];      // rgba
    float2 texcoord0 [[attribute(SCNVertexSemanticTexcoord0)]];  // quad uv (0..1)
    float2 texcoord1 [[attribute(SCNVertexSemanticTexcoord1)]];  // sizeX, sizeY
    float2 texcoord2 [[attribute(SCNVertexSemanticTexcoord2)]];  // speed, phaseOffset
    float2 texcoord3 [[attribute(SCNVertexSemanticTexcoord3)]];  // styleOrModeFlag, pad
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

    // Strict interior hex radial containment (r <= 0.72 * 2.2 = 1.584)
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
    // Soft multi-lobe painterly cloud mask (0 extra texture sampler dependencies!)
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

    // Premultiplied alpha for SceneKit Metal alpha-blended SCNProgram!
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
        // Slanted rain streak aligned with true 3D screen-projected fall velocity
        float3 mvVel3 = (scn_node.modelViewTransform * float4(in.normal, 0.0f)).xyz;
        float2 mvVel = mvVel3.xy;
        float vLen = max(0.0001f, length(mvVel));
        float2 upDir = mvVel / vLen;
        float2 rightDir = float2(-upDir.y, upDir.x);
        mvCenter.xy += rightDir * (corner.x * sizeXY.x) + upDir * (corner.y * sizeXY.y);
    } else if (modeFlag > 1.5f && modeFlag < 2.5f) {
        // Tumbling Weirwood / Autumn leaf flutter
        float ang = uTime * 2.5f + in.texcoord2.y * 25.1327f;
        float c = cos(ang);
        float s = sin(ang);
        float flutter = 0.52f + 0.48f * abs(cos(ang * 0.75f));
        float2 p = float2(corner.x * sizeXY.x * flutter, corner.y * sizeXY.y);
        mvCenter.xy += float2(p.x * c - p.y * s, p.x * s + p.y * c);
    } else {
        // Crisp snow, spray, pollen, embers & fireflies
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
