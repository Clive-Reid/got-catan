# Realm of Westeros: Catan · 七大王國：卡坦島

> **100% Pure Native Swift 6 + SwiftUI + Apple Silicon Metal Universal macOS App (`WesterosCatan.app`) & WebGL 2.0 Multiplayer Strategy Board Game (4–8 Players)**  
> **37 Non-Repeating 3D *Game of Thrones* Hand-Inked Watercolor Dioramas × 6-Way Seamless Living-Continent Connections × Official *CATAN* 5th Edition & 5–8P Extension Rules**  
> **5 Full Languages (`繁體中文` · `简体中文` · `English` · `日本語` · `한국어`)**

[![License: MIT](https://img.shields.io/badge/License-MIT-d4a857.svg)](./LICENSE)
[![Platform: Pure Native macOS Metal & Web](https://img.shields.io/badge/Platform-macOS%2013%2B%20Swift%206%20%2B%20Metal%20Universal%20%7C%20WebGL%202.0-111827.svg)](#1-pure-native-swift-6--swiftui--apple-metal-macos-app-westeroscatanapp)
[![Players: 4-8](https://img.shields.io/badge/Players-4%20to%208%20%2819%20%2F%2030%20%2F%2037%20Hexes%29-7c3aed.svg)](#2-selectable-48-player-adaptive-map-scales)
[![Languages: 5](https://img.shields.io/badge/i18n-%E7%B9%81%E4%B8%AD%20%7C%20%E7%AE%80%E4%B8%AD%20%7C%20EN%20%7C%20%E6%97%A5%E6%9C%AC%E8%AA%9E%20%7C%20%ED%95%9C%EA%B5%AD%EC%96%B4-2563eb.svg)](#6-five-language-localization--frosted-alabaster-vellum-liquid-glass-ui)

**Realm of Westeros: Catan（七大王國：卡坦島）** unites the tournament-accurate ruleset of **CATAN (5th Edition & 5–8 Player Extension)** with **37 individually sculpted, non-repeating 3D hand-inked watercolor dioramas** woven into one seamless, non-hexagonal living continent—featuring **6-way cross-hex world connections**, **9 Embracing U-Shaped Sheltered Harbor Basins**, **Concept Sheet 09 organic country roads, 2-cottage storybook settlement hamlets & fortified Castle-Town Cities**, **30 bespoke Westeros watercolor Resource & Tarot Development Card paintings**, per-hex GPU micro-weather, and native `2×` Retina Apple Silicon Metal rendering.

Play in the **100% Pure Native Swift 6 + SwiftUI + Apple Metal Universal (`arm64` + `x86_64`) macOS application (`WesterosCatan.app`)** — with **zero `WKWebView`, zero Electron, and zero Node.js runtime** — or across any browser via the companion WebGL 2.0 multiplayer server.

---

## Highlights · 核心特色

### 1. Pure Native Swift 6 + SwiftUI + Apple Metal macOS App (`WesterosCatan.app`)
- **Zero `WKWebView` · Zero Node.js · Universal Binary (`arm64` + `x86_64`)**: Built cleanly with SwiftPM (`macos/NativeWesterosCatan`, ~29 MB self-contained `.app`), combining pure **SwiftUI Liquid Glass (`.ultraThinMaterial` / `.regularMaterial`)**, **SceneKit + Apple Metal Shaders**, **Apple `Network.framework` (`NWListener` + `NWProtocolWebSocket` + Bonjour `_westeroscatan._tcp`)**, **Apple `Compression`**, and **`AVFoundation` (`AVAudioEngine`)** procedural acoustic tabletop Foley.
- **Apple Silicon M-Series `2×` Retina Metal Visual Quality**:
  - **Khronos `AgX` Pastel Watercolor Calibration + Gentle `0.22` Hardware Metal SSAO**: Soft storybook crevice depth (`radius = 0.30, bias = 0.045`) with zero harsh dark rings, paired with `2×` Retina `2880×1800` backing scale, `4× MSAA`, and **`4096×4096` Tight Island-Fitted Soft Sun Shadows** (`16×` shadow sampling, cool slate-periwinkle shadow fill).
  - **Crisp Per-Pixel *Dorfromantik* Scalloped Biome Contours + *Tiny Glade* Ground Plots**: Razor-crisp organic wavy biome seams with warm-sepia ink hairlines (zero muddy Gaussian blur), wooden surveyor-stake Settlement plots, golden flagstone City halos, stepping-stone Road trails, and hover-only muted terracotta distance-rule markers.
  - **6-Way Seamless Living-Continent World Connections (`BoardWorldConnections.swift`)**: Dynamically built for ANY randomized `19` / `30` / `37`-hex board:
    1. **Continuous Cross-Hex Flowing Rivers & Harbor-Safe Bifurcated Estuarine Deltas**
    2. **Continuous Cross-Hex Country Roads** (Vaes Dothrak Horse-Gate Godsway, regional trails & landward trade access roads inland from every coastal Harbor)
    3. **Watertight Non-Hexagonal Organic Island Coastlines** (golden crescent sandy cove beaches `#EAD39C`, stratified coastal sea-cliffs, translucent pale-jade shallow cove water `#68BEB8` with 3 animated white curling wave arcs, and rugged offshore sea-stacks)
    4. **Cross-Hex Woodland Canopy Bridges** (`forest ↔ forest` & forest-meadow fringes)
    5. **Cross-Hex Mountain Ridge Spurs** (`mountains ↔ mountains / hills`)
    6. **Cross-Hex Pastoral Hedgerows, Mossy Dry-Stone Farm Walls & Miniature Hay Bales** (`pasture ↔ fields / pasture`)
  - **Lossless Full-`Float32` 3D Asset Pipeline (`WCM2`)**: All 74 sculpted 3D meshes (`37` unique GoT hex dioramas, `24` heirloom house pieces, Ice-Jade Night King statue, `9` Embracing U-Shaped Harbor Basins & Ships, and `3` organic Westeros/Essos coastlines — `1.06M` vertices) decoded natively via Apple `Compression`.
  - **Runtime-Compiled Metal Watercolor Shaders (`8/8` GPU functions, zero `metallib` CLI dependency)**: Warm-sepia pen-and-ink crease & silhouette linework (`dfdx`/`dfdy`), 3-band velvety gouache lighting, wet-on-wet Narrow Sea bathymetry with 4-quadrant 8-point cartographic Compass Roses, and per-hex GPU micro-weather (Rainwood fog + rain, Weirwood falling leaves, northern snow, volcanic embers, waterfall spray, desert sand wisps).
- **Borderless Full-Bleed Window + Hover-Revealed `30pt` Drag Pill**: Native `.fullSizeContentView` window with live `.aqua` / `.darkAqua` appearance sync, minimalist Apple Liquid-Glass **Iron Throne** squircle `AppIcon.icns`, and multi-window **`⌘N`** local multiplayer support (each window runs an independent `GameSessionController`).
- **Solo AI, Pass & Play Hotseat, and Zero-Config Bonjour LAN Multiplayer**: Hosting an Online room automatically boots the embedded Apple `Network.framework` (`NWListener`) WebSocket server and advertises on your local Wi-Fi via Bonjour (`_westeroscatan._tcp`), so other Macs on the same Wi-Fi see and join your table with **1 click** (or via direct `host:port` + 4-letter Westeros room code).

### 2. Selectable 4–8 Player Adaptive Map Scales · 四至八人自選沙盤規模

| Map Scale | Players | Hexes | Topology | Harbors | Bank / Dev Deck | Special Rules |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Standard Westeros (`standard_19`)** | **4** *(or 3–4)* | **19** | 54 vertices · 72 edges | **9** (`4×3:1 + 5×2:1`) | 19/res · 25 Dev | Classic CATAN 5th Edition |
| **Extended Realm (`extended_30`)** | **5 – 6** | **30** | 80 vertices · 109 edges | **11** (`5×3:1 + 6×2:1`) | 24/res · 34 Dev | Official **Special Building Phase (`特殊建造階段`)** |
| **Grand Westeros & Essos (`grand_37`)** | **7 – 8** | **37** | 96 vertices · 132 edges | **12** (`6×3:1 + 6×2:1`) | 30/res · 44 Dev | Official **Special Building Phase (`特殊建造階段`)** |

### 3. 37 Non-Repeating 3D *Game of Thrones* Architectural Dioramas · 三十七座不重複微縮場景
Even on the maximum **37-hex 8-player Grand Map**, **zero terrain tiles ever repeat a scene**—every hex is a distinct procedural 3D diorama with its own localized GPU micro-weather profile and recessed Front-Rim Engraved Antique-Bronze Number Plaque (`2..12`, auto-fading smoothly on close-up inspection or **`N`** Pure Diorama Mode):

| Terrain / Resource | Max Hexes | Core Westeros Scenes (19-Hex) | Grand Expansion Scenes (30-Hex & 37-Hex) |
| :--- | :---: | :--- | :--- |
| **Forest → Lumber (木材)** | **7** | • **Wolfswood & Godswood** (`wolfswood_godswood`)<br>• **Haunted Forest & Fist of the First Men** (`haunted_forest`)<br>• **Kingswood Royal Hunt** (`kingswood_hunt`)<br>• **Deepwood Motte** (`deepwood_motte`) | • **The Rainwood** (`rainwood_stormlands`)<br>• **The Whispering Wood** (`whispering_wood`)<br>• **Isle of Faces** (`isle_of_faces`) |
| **Pasture → Wool (羊毛)** | **7** | • **Dothraki Sea & Horse Gate** (`dothraki_sea`)<br>• **Highgarden & Mander Meadows** (`highgarden_meadows`)<br>• **Vale of Arryn & Alyssa's Tears** (`vale_alyssas_tears`)<br>• **Sapphire Downs of Tarth** (`tarth_sapphire_downs`) | • **Bear Island Moors** (`bear_island_moors`)<br>• **Horn Hill Downs** (`horn_hill_downs`)<br>• **Valleys of Lhazar** (`lhazar_lamb_valleys`) |
| **Fields → Grain (小麥)** | **7** | • **Goldengrove Windmills** (`reach_goldengrove`)<br>• **Riverrun & Trident Watermills** (`riverrun_watermills`)<br>• **Terraces of the Arbor** (`arbor_terraces`)<br>• **Blackwater Royal Granaries** (`blackwater_granaries`) | • **Tumbleton Market Fields** (`tumbleton_market`)<br>• **Castle Darry Plowlands** (`castle_darry_plowlands`)<br>• **Pentos Estates** (`pentos_velvet_estates`) |
| **Hills → Brick (磚塊)** | **7** | • **Prince's Pass of Dorne** (`dorne_princes_pass`)<br>• **Lannisport Clay Kilns** (`lannisport_kilns`)<br>• **Harrenhal & Gods Eye** (`harrenhal_godseye`) | • **Sunspear & Water Gardens** (`sunspear_water_gardens`)<br>• **Red Pyramids of Astapor** (`astapor_red_pyramids`)<br>• **Great Pyramid of Meereen** (`meereen_great_pyramid`)<br>• **Crimson Cliffs of the Red Keep** (`red_keep_crimson_cliffs`) |
| **Mountains → Ore (礦石)** | **7** | • **Casterly Rock Mines** (`casterly_rock_mines`)<br>• **Dragonmount Obsidian Peaks** (`dragonstone_obsidian`)<br>• **The Eyrie & Giant's Lance** (`eyrie_giants_lance`) | • **The Wall & Castle Black** (`the_wall_castle_black`)<br>• **The Golden Tooth** (`golden_tooth_mines`)<br>• **Great Wyk & Nagga's Hill** (`great_wyk_iron_crags`)<br>• **Fourteen Flames of Old Valyria** (`old_valyria_volcanoes`) |
| **Wasteland → Barren** | **2** | • **Lands of Always Winter** (`lands_of_always_winter`) | • **The Red Waste & Vaes Tolorro** (`red_waste_vaes_tolorro`) |

### 4. Concept Sheet 09 House Suites, 9 Embracing Sheltered Harbor Basins & 30 Watercolor Cards
- **Translucent Ice-Jade Night King Statue (`冰種寒玉夜王雕像`)** with smooth parabolic glide between robbed hexes and frosted bronze-plaque glaze.
- **8 Great House Suites (`Stark`, `Lannister`, `Targaryen`, `Baratheon`, `Tyrell`, `Greyjoy`, `Martell`, `Arryn`)**:
  - **Organic Stripe-Free Country Roads**: Ground-flush alpha-feathered warm-ochre dirt & irregular pale-sandstone cobble lanes with authentic regional roadside accents (Stark/Greyjoy split-rail timber fences, Lannister/Arryn mossy dry-stone verge walls, Targaryen/Baratheon glowing wrought-iron street lanterns, Tyrell/Martell flowering hedgerows) + upright heraldic House banner standards.
  - **Cozy 2-Cottage Storybook Settlement Hamlets**: Main Cottage + flanking angled Annex Cottage rising directly out of ground-flush feathered earthen clearings with glowing amber windows, hearth chimneys, garden walls, and House gate banners.
  - **Fortified Westeros Castle-Town Cities**: Iconic Great House Citadels wrapped by snug flanking town-houses, low crenellated town walls, and courtyard torches.
- **9 Embracing U-Shaped Sheltered Harbor Basins & Ships**: White Harbor Timber Mole, Sunspear Sandstone Quay, Gulltown Stone Breakwater, Oldtown Hightower Harbor, Pyke Basalt Sea-Walls, Braavos 5-Arch Marble Arcade, King's Landing Fortified Basin, Pentos Stepped Terrace, and Driftmark Curved Beacon Basin — each cradling its bespoke GoT vessel snugly **inside calm sheltered breakwater arms** with twin pierhead beacons and petite `0.255R` flush-inset medallions (auto-fading in Pure Mode `N`).
- **30 Non-Repeating Westeros Watercolor Paintings**: 15 regional Resource cards (stacked 1–3 deep with fan-on-hover in your hand!) + 15 double-bronze framed Tarot Development cards with 3D flip reveal and full 15-Card Deck Gallery.

### 5. Tournament-Accurate CATAN Rules Engine & Strategic AI Lords
- Implemented in **both** pure Swift 6 (`Sources/Engine/CatanEngine.swift`, `11/11` native tests passing, full 8P 37-hex AI match in `< 45 ms`) and TypeScript (`src/engine/`, `15/15` Vitest suites):
  - Red-Number Invariant (no adjacent `6`/`8`), Snake Draft setup, strict Distance Rule (hover-only muted terracotta markers & whisper), piece/bank scarcity caps, all 5 Dev Cards, bitmask DFS Longest Road (properly broken by opponent settlements), Largest Army, Maritime/Domestic trading, and 5–8P **Special Building Phase**.

### 6. Five-Language Localization & Frosted Alabaster-Vellum Liquid Glass UI
- Instant live switching across **`繁體中文`**, **`简体中文`**, **`English`**, **`日本語`**, and **`한국어`**.
- Dual **Sunlit Frosted Alabaster-Vellum Day** (`citadelDay`) and **Moonlit Smoked-Sapphire Night** (`obsidianNight`) pure SwiftUI Liquid Glass (`.ultraThinMaterial` / `.regularMaterial`) interfaces.

---

## Quick Start · 快速開始

### Option A: Launch or Build the Pure Native macOS App (`WesterosCatan.app`) — Flagship

```bash
git clone https://github.com/Clive-Reid/got-catan.git
cd got-catan

# Build & ad-hoc sign the 100% Pure Native Universal (arm64 + x86_64) Swift + Metal app
# (Pass --skip-export if you don't have Node/tsx installed and want to use the pre-exported .wcmesh.gz assets!)
bash macos/build_mac_app.sh

# Launch WesterosCatan.app (zero Node.js / zero browser required!)
open WesterosCatan.app
```

> **Instant Local or Wi-Fi Multiplayer:**
> - **Solo vs AI**: Pick your Great House, 4–8 seats, and launch immediately.
> - **Pass & Play Hotseat**: Built-in hand-privacy shield locks between human turns.
> - **Same-Mac Multi-Window (`⌘N`)**: Create a LAN room in Window #1, press **`⌘N`** to open Window #2, and join with 1 click via Bonjour discovery!
> - **Wi-Fi LAN**: Friends on other Macs on the same Wi-Fi see your room automatically in the LAN Discovery list or join via room code & LAN address.

### Option B: Run the Companion WebGL 2.0 Multiplayer Server & Browser App

```bash
npm install
npm run build
npm start
# Open http://127.0.0.1:3456 (or your LAN IP printed in the console)
```

### Verification & Automated Tests

```bash
# Pure Swift Engine Suite (11/11 tests including 4P/6P/8P full simulated matches)
cd macos/NativeWesterosCatan
swiftc -O -swift-version 6 -target arm64-apple-macosx13.0 -parse-as-library \
  Sources/Core/*.swift Sources/Engine/*.swift Tests/EngineTests.swift -o /tmp/wc_engine_tests \
  && /tmp/wc_engine_tests

# TypeScript / Web Engine & Server Verification
npm run typecheck
npm test
```

---

## macOS App Keyboard Shortcuts · 快捷鍵一覽

| Shortcut | Action | Description |
| :---: | :--- | :--- |
| **`⌘N`** | **New Player Window** | Opens an independent window with its own `GameSessionController` for instant side-by-side LAN multiplayer |
| **`N`** | **Rim Plaques / Pure Diorama** | Toggles Front-Rim Engraved Bronze Number Plaques vs unobstructed Pure Diorama mode |
| **`Space` (Hold)** | **Quick Plaque Peek** | Temporarily reveals all hex number plaques while held in Pure Diorama or close-up mode |
| **`⇧⌘L`** | **Day / Night Lighting** | Toggles Sunlit Alabaster-Vellum Day & Moonlit Sapphire Night across 3D Metal & SwiftUI glass |
| **`⌘1` / `⌘2` / `⌘3`** | **Camera Presets** | Switches between Diorama, Tactical Top, and Cinematic Orbit views |
| **`⇧⌘M`** | **Mute / Unmute Audio** | Toggles procedural `AVAudioEngine` tabletop Foley SFX |
| **`⌃⌘F`** | **Toggle Full Screen** | Enters or exits native macOS Full Screen space |

---

## Project Architecture · 專案架構

```text
got-catan/
├── macos/
│   ├── NativeWesterosCatan/        # 100% Pure Native Swift + SwiftUI + Apple Metal Package
│   │   ├── Package.swift           # SwiftPM manifest (WesterosCatanKit + WesterosCatan executable)
│   │   ├── Sources/
│   │   │   ├── Core/               # Models, 19/30/37 HexTopology, 37-Hex GotLore, 5-Language Localization
│   │   │   ├── Engine/             # Pure Swift CatanEngine (4-8P, DFS Longest Road, Special Build) & CatanAI
│   │   │   ├── Network/            # Network.framework NWListener WebSocket Server, Bonjour & GameSessionController
│   │   │   ├── Metal/              # WCMeshLoader (WCM2), WatercolorShaders.metal, BoardWorldConnections, SSAO/4096px Shadows, Plaques, Weather
│   │   │   ├── Audio/              # AVFoundation AVAudioEngine procedural tabletop Foley synthesizer
│   │   │   ├── UI/                 # 10 SwiftUI Liquid Glass views (Lobby, Spatial HUD, Tarot Cards, Trade, Almanac)
│   │   │   └── App/                # Native macOS App entrypoint, Menu Bar & borderless hover drag chrome
│   │   ├── Resources/
│   │   │   ├── Assets/             # 74 lossless Float32 .wcmesh.gz binary 3D dioramas, pieces, harbors & coastlines
│   │   │   └── Cards/              # 30 bundled Westeros watercolor Resource & Tarot Development card paintings
│   │   └── Tests/EngineTests.swift # Standalone Swift 6 11-suite Catan rules & 8P AI benchmark
│   ├── generate_icon.swift         # CoreGraphics 1024x1024 Liquid-Glass Iron Throne squircle renderer -> AppIcon.icns
│   ├── Info.plist                  # macOS 13.0+ bundle metadata, 5-locale declarations & Bonjour LAN permissions
│   └── build_mac_app.sh            # Universal (arm64 + x86_64) Pure Native WesterosCatan.app builder & codesigner
├── scripts/
│   └── export_native_assets.mjs    # Headless Three.js -> lossless Float32 WCM2 raw-DEFLATE `.wcmesh.gz` exporter
├── src/                            # Companion TypeScript / Three.js WebGL 2.0 Web Multiplayer Edition
└── tests/                          # Vitest web engine & server integration test suites
```

---

## License & Fan-Project Disclaimer · 開源授權與聲明

Released under the **[MIT License](./LICENSE)**.

All source code, procedural 3D geometry generators, Metal shaders, game rules logic, localization dictionaries, procedural audio synthesizers, and native SwiftUI macOS application code in this repository are original open-source software.

*Game of Thrones*, *A Song of Ice and Fire*, and related names are trademarks of Home Box Office, Inc. (HBO) and/or George R. R. Martin. *CATAN* is a trademark of Catan GmbH and Catan Studio. This non-commercial, educational open-source fan tribute contains zero ripped or copyrighted third-party media assets and is not affiliated with or endorsed by HBO, George R. R. Martin, or Catan GmbH.
