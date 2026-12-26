// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "NativeWesterosCatan",
    defaultLocalization: "en",
    platforms: [
        .macOS(.v13),
    ],
    products: [
        .library(
            name: "WesterosCatanKit",
            targets: ["WesterosCatanKit"]
        ),
        .executable(
            name: "WesterosCatan",
            targets: ["WesterosCatan"]
        ),
    ],
    targets: [
        // Unified module containing Core, Engine, Network, Metal, Audio, and UI so every
        // subsystem shares types cleanly without inter-module boilerplate or shadowing Apple
        // frameworks (Metal / Network), while bundling Resources/Assets & Resources/Cards.
        .target(
            name: "WesterosCatanKit",
            path: ".",
            exclude: [
                "Sources/App",
                "Tests",
                "Package.swift",
                "Sources/Metal/WatercolorShaders.metal",
            ],
            sources: [
                "Sources",
            ],
            resources: [
                .copy("Resources/Assets"),
                .copy("Resources/Cards"),
            ],
            linkerSettings: [
                .linkedFramework("AppKit"),
                .linkedFramework("SwiftUI"),
                .linkedFramework("SceneKit"),
                .linkedFramework("Metal"),
                .linkedFramework("MetalKit"),
                .linkedFramework("Network"),
                .linkedFramework("AVFoundation"),
                .linkedLibrary("compression"),
            ]
        ),
        .executableTarget(
            name: "WesterosCatan",
            dependencies: ["WesterosCatanKit"],
            path: "Sources/App",
            linkerSettings: [
                .linkedFramework("AppKit"),
                .linkedFramework("SwiftUI"),
                .linkedFramework("SceneKit"),
                .linkedFramework("Metal"),
            ]
        ),
    ]
)
