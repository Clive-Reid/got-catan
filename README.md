# Realm of Westeros: Catan · 七大王國：卡坦島

> **Apple-Grade Native macOS & WebGL 2.0 Multiplayer Strategy Board Game (4–8 Players)**  
> **37 Non-Repeating 3D *Game of Thrones* Architectural Dioramas × Official *CATAN* 5th Edition & Extension Rules**  
> **5 Full Languages (`繁體中文` · `简体中文` · `English` · `日本語` · `한국어`)**

[![License: MIT](https://img.shields.io/badge/License-MIT-d4a857.svg)](./LICENSE)
[![Platform: macOS & Web](https://img.shields.io/badge/Platform-macOS%2013%2B%20%7C%20WebGL%202.0-111827.svg)](#1-native-macos-flagship-experience-westeroscatanapp)
[![Players: 4-8](https://img.shields.io/badge/Players-4%20to%208%20%2819%20%2F%2030%20%2F%2037%20Hexes%29-7c3aed.svg)](#2-selectable-48-player-adaptive-map-scales)
[![Languages: 5](https://img.shields.io/badge/i18n-%E7%B9%81%E4%B8%AD%20%7C%20%E7%AE%80%E4%B8%AD%20%7C%20EN%20%7C%20%E6%97%A5%E6%9C%AC%E8%AA%9E%20%7C%20%ED%95%9C%EA%B5%AD%EC%96%B4-2563eb.svg)](#6-five-language-localization--zero-obstruction-spatial-hud)

**Realm of Westeros: Catan（七大王國：卡坦島）** unites the tournament-accurate ruleset of **CATAN (5th Edition & 5–8 Player Extension)** with **37 individually sculpted, non-repeating 3D miniature dioramas** drawn from iconic landmarks across Westeros and Essos in *A Song of Ice and Fire* and *Game of Thrones*—crafted with luxury heirloom materials, a translucent glacier-jade Night King statue, brushed celestial brass, and unobstructed Apple frosted-glass UI.

Play natively in the **self-contained macOS application (`WesterosCatan.app`)** or across any modern browser over **real-time Wi-Fi LAN / WebSocket multiplayer**, **Solo vs. Strategic AI Great House Lords**, or **Pass-and-Play Hotseat**.

---

## Highlights · 核心特色

### 1. Native macOS Flagship Experience (`WesterosCatan.app`)
- **Pure AppKit + Metal `WKWebView` Universal Binary**: Compiled directly via `/usr/bin/swiftc` into a crisp, self-contained macOS Universal bundle (`arm64` + `x86_64`)—no bloated Electron runtime.
- **Borderless Full-Bleed Chrome + Subtle Hover-Revealed Native Drag Bar**: Full-bleed edge-to-edge `.fullSizeContentView` window with transparent hidden titlebar so the 3D ocean fills 100% of the frame, paired with an invisible-at-rest native AppKit `FloatingDragBarView` (`30px` top strip above `WKWebView`) that softly fades in a frosted grab pill on hover for 100% native WindowServer dragging (zero conflict with the 3D canvas/Astrolabe), auto-syncing `.aqua`/`.darkAqua` appearances, automatic WebKit process recovery, and a minimalist Apple Liquid-Glass **Iron Throne** squircle `AppIcon.icns`.
- **Automatic Embedded Multiplayer Server**: Automatically spawns and supervises the bundled WebSocket multiplayer server (`http://127.0.0.1:3456` + `0.0.0.0` LAN) on launch—or attaches seamlessly if a server is already running—with deterministic zero-orphan cleanup on `⌘Q` and POSIX `SIGTERM` / `SIGINT`.
- **Instant Multi-Window Multiplayer on One Mac (`⌘N`)**: Press **`⌘N`** repeatedly to open independent **Player #2, #3, … #8** windows backed by isolated `WKWebsiteDataStore.nonPersistent()` sessions—allowing multiple human seats to play or test side-by-side on one Mac with private hands hidden.
- **One-Click Wi-Fi LAN Invite (`⇧⌘C`)**: Copies your Mac's live LAN URL (`http://192.168.x.x:3456`) so friends on other Macs, iPads, iPhones, or PCs on the same Wi-Fi network can join immediately in Safari or Chrome.

### 2. Selectable 4–8 Player Adaptive Map Scales · 四至八人自選沙盤規模

| Map Scale | Players | Hexes | Topology | Harbors | Bank / Dev Deck | Special Rules |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Standard Westeros (`standard_19`)** | **4** *(or 3–4)* | **19** | 54 vertices · 72 edges | **9** (`4×3:1 + 5×2:1`) | 19/res · 25 Dev | Classic CATAN 5th Edition |
| **Extended Realm (`extended_30`)** | **5 – 6** | **30** | 80 vertices · 109 edges | **11** (`5×3:1 + 6×2:1`) | 24/res · 34 Dev | Official **Special Building Phase (`特殊建造階段`)** |
| **Grand Westeros & Essos (`grand_37`)** | **7 – 8** | **37** | 96 vertices · 132 edges | **12** (`6×3:1 + 6×2:1`) | 30/res · 44 Dev | Official **Special Building Phase (`特殊建造階段`)** |

### 3. 37 Non-Repeating 3D *Game of Thrones* Architectural Dioramas · 三十七座不重複微縮場景
Even on the maximum **37-hex 8-player Grand Map**, **zero terrain tiles ever repeat a scene**—every hex is a distinct procedural 3D architectural diorama:

| Terrain / Resource | Max Hexes | Core Westeros Scenes (19-Hex) | Grand Expansion Scenes (30-Hex & 37-Hex) |
| :--- | :---: | :--- | :--- |
| **Forest → Lumber (木材)** | **7** | • **Wolfswood & Godswood** (`wolfswood_godswood`)<br>• **Haunted Forest & Fist of the First Men** (`haunted_forest`)<br>• **Kingswood Royal Hunt** (`kingswood_hunt`)<br>• **Deepwood Motte** (`deepwood_motte`) | • **The Rainwood** (`rainwood_stormlands`)<br>• **The Whispering Wood** (`whispering_wood`)<br>• **Isle of Faces** (`isle_of_faces`) |
| **Pasture → Wool (羊毛)** | **7** | • **Dothraki Sea & Horse Gate** (`dothraki_sea`)<br>• **Highgarden & Mander Meadows** (`highgarden_meadows`)<br>• **Vale of Arryn & Alyssa's Tears** (`vale_alyssas_tears`)<br>• **Sapphire Downs of Tarth** (`tarth_sapphire_downs`) | • **Bear Island Moors** (`bear_island_moors`)<br>• **Horn Hill Downs** (`horn_hill_downs`)<br>• **Valleys of Lhazar** (`lhazar_lamb_valleys`) |
| **Fields → Grain (小麥)** | **7** | • **Goldengrove Windmills** (`reach_goldengrove`)<br>• **Riverrun & Trident Watermills** (`riverrun_watermills`)<br>• **Terraces of the Arbor** (`arbor_terraces`)<br>• **Blackwater Royal Granaries** (`blackwater_granaries`) | • **Tumbleton Market Fields** (`tumbleton_market`)<br>• **Castle Darry Plowlands** (`castle_darry_plowlands`)<br>• **Pentos Estates** (`pentos_velvet_estates`) |
| **Hills → Brick (磚塊)** | **7** | • **Prince's Pass of Dorne** (`dorne_princes_pass`)<br>• **Lannisport Clay Kilns** (`lannisport_kilns`)<br>• **Harrenhal & Gods Eye** (`harrenhal_godseye`) | • **Sunspear & Water Gardens** (`sunspear_water_gardens`)<br>• **Red Pyramids of Astapor** (`astapor_red_pyramids`)<br>• **Great Pyramid of Meereen** (`meereen_great_pyramid`)<br>• **Crimson Cliffs of the Red Keep** (`red_keep_crimson_cliffs`) |
| **Mountains → Ore (礦石)** | **7** | • **Casterly Rock Mines** (`casterly_rock_mines`)<br>• **Dragonmount Obsidian Peaks** (`dragonstone_obsidian`)<br>• **The Eyrie & Giant's Lance** (`eyrie_giants_lance`) | • **The Wall & Castle Black** (`the_wall_castle_black`)<br>• **The Golden Tooth** (`golden_tooth_mines`)<br>• **Great Wyk & Nagga's Hill** (`great_wyk_iron_crags`)<br>• **Fourteen Flames of Old Valyria** (`old_valyria_volcanoes`) |
| **Wasteland → Barren** | **2** | • **Lands of Always Winter** (`lands_of_always_winter`) | • **The Red Waste & Vaes Tolorro** (`red_waste_vaes_tolorro`) |

### 4. Luxury Heirloom Materials & Eight Great Houses · 八大家族傳世棋具與寒玉夜王
- **Translucent Ice-Jade Night King Statue (`冰種寒玉夜王雕像`)**: Sculpted with physically-based translucent glacier nephrite jade (`IOR 1.62`, subsurface cyan light attenuation, waxy clearcoat polish) atop a carved black-obsidian spiral plinth.
- **8 Faction-Unique Great House Piece Sets** (custom 3D Roads, Settlements & Cities):
  1. **House Stark (史塔克家族)** — Mutton-fat white alabaster, brushed pewter & crimson weirwood (*"Winter Is Coming"*).
  2. **House Lannister (蘭尼斯特家族)** — Cinnabar crimson lacquer & 24K burnished gold (*"Hear Me Roar!"*).
  3. **House Targaryen (坦格利安家族)** — Smoked volcanic dragonglass obsidian & glowing ember veins (*"Fire and Blood"*).
  4. **House Baratheon (拜拉席恩家族)** — Forged honey-brass & blackened storm-iron (*"Ours Is the Fury"*).
  5. **House Tyrell (提利爾家族)** — Translucent emerald jadeite, veined marble & golden roses (*"Growing Strong"*).
  6. **House Greyjoy (葛雷喬伊家族)** — Deep-sea aquamarine & patinated antique bronze (*"We Do Not Sow"*).
  7. **House Martell (馬泰爾家族)** — Sunstone terracotta & gilded Dornish spear-domes (*"Unbowed, Unbent, Unbroken"*).
  8. **House Arryn (艾林家族)** — Celestial lapis-sapphire & moon-ivory sky-towers (*"As High as Honor"*).

### 5. Tournament-Accurate CATAN Rules Engine & Strategic AI Lords
- **Red-Number Invariant**: High-probability **`6`** and **`8`** ivory-enamel medallions (`•••••`) never sit on adjacent hexes across 19-, 30-, and 37-hex boards.
- **Official Piece & Bank Scarcity Caps**: `5 Settlements`, `4 Cities` (upgrading returns the Settlement to your pool), `15 Roads` per player, and official bank-shortage payout rules.
- **Complete Development Deck**: `Knight`, `Hidden Victory Point` (instant win upon reaching `10 VP` on your turn), `Road Building`, `Year of Plenty`, and `Monopoly` (max 1 non-VP card per turn; newly bought cards locked until next turn; pre-roll Knight play supported).
- **Exact Longest Road & Largest Army**: Full DFS backtracking simple-path Longest Road solver (`≥ 5` continuous roads, **accurately broken when an opponent places a Settlement on an intermediate vertex**) and Largest Army (`≥ 3` Knights, transferring only on strictly higher count).
- **5–8 Player Special Building Phase**: Between turns on 5–8 player tables, eligible houses with affordable builds may construct Roads, Settlements, Cities, or buy Development Cards in clockwise order (automatically skipping players who cannot afford any build so turns stay brisk).

### 6. Five-Language Localization & Transparent Liquid-Glass Whisper HUD
- **5 Complete Idiomatic Localizations**: Instant live switching across **`繁體中文`**, **`简体中文`**, **`English`**, **`日本語`**, and **`한국어`** (via Landing pill, macOS Control Center popover, or native macOS Menu Bar), using canon *A Song of Ice and Fire* / HBO *Game of Thrones* and official *CATAN* terminology.
- **Script-Tailored Engraved Serif Fonts**: Pairs *Cinzel* & *Cormorant Garamond* with *Noto Serif TC*, *Noto Serif SC*, *Shippori Mincho*, and *Noto Serif KR* (with offline macOS serif fallbacks).
- **Apple visionOS Polarized Crystal Liquid-Glass HUD (>95% Open 3D Viewport)**: Borderless transparent polarized smoked-crystal glass with directional prism rim refraction and crisp luminous typography (`1` slim Turn Whisper capsule, `3` circular Control Center / Camera / Chronicle glass buttons, `56px` borderless House Medallion ribbon with hover popovers, setup-hidden context-aware Bottom Dock, Collector Tarot 3D-tilt Development Card Fan, direct 3D Harbor clicking with golden caravan trade arcs, a **grabbable full-board 1:1 turntable enameled-gold HBO Astrolabe bezel** with mechanical watch-detent audio, and 1-key **`H`** Zen Mode).

---

## Quick Start · 快速開始

### Prerequisites
- **macOS 13.0+** (Apple Silicon `arm64` or Intel `x86_64`) with Xcode Command Line Tools (`swiftc`, `iconutil`, `codesign`) for building `WesterosCatan.app`
- **Node.js 20+** and `npm`

### Option A: Build & Launch the Native macOS App (`WesterosCatan.app`) — Flagship

```bash
git clone https://github.com/Clive-Reid/got-catan.git
cd got-catan

# 1. Install dependencies & build production client + WebSocket server
npm install
npm run build

# 2. Package & ad-hoc sign the self-contained Universal macOS application bundle
bash macos/build_mac_app.sh

# 3. Launch WesterosCatan.app (or drag WesterosCatan.app into /Applications!)
open WesterosCatan.app
```

> **Tip — Instant Multi-Player on One Mac or Across Wi-Fi:**
> - Inside `WesterosCatan.app`, create a 4–8 Player Multiplayer Room (e.g., room code `WOLF`), then press **`⌘N`** to open an independent **Player #2 Window** right beside it and join room `WOLF`!
> - Or press **`⇧⌘C`** (*Multiplayer → Copy LAN Multiplayer URL…*) and share the `http://192.168.x.x:3456` link with friends on the same Wi-Fi (Mac, iPad, iPhone, Windows, Android).

### Option B: Run as a Web Multiplayer Server & Browser App

```bash
# Production multiplayer server (serves built WebGL app + WebSocket rooms on 0.0.0.0:3456)
npm run build
npm start
# Open http://127.0.0.1:3456 (or your LAN IP printed in the console)

# Development mode (hot-reloading Vite client + tsx WebSocket server)
npm run dev
```

### Verification & Automated Tests

```bash
npm run typecheck   # TypeScript strict verification (client + server + shared + i18n)
npm test            # Vitest suite (19/30/37 topology, Catan rules, Longest Road, AI games, WS server)
```

---

## macOS App Keyboard Shortcuts · 快捷鍵一覽

| Shortcut | Action | Description |
| :---: | :--- | :--- |
| **`⌘N`** | **Open Second Player Window** | Opens a new `NSWindow` with isolated `WKWebsiteDataStore.nonPersistent()` (preserves `?room=CODE` for 1-click seat join) |
| **`⇧⌘N`** | **New Clean Lobby Window** | Opens a fresh isolated player window at the main lobby |
| **`⇧⌘C`** | **Copy LAN Multiplayer URL…** | Copies Wi-Fi LAN multiplayer URL to clipboard & displays all network addresses |
| **`⇧⌘O`** | **Open in Default Browser** | Opens the active table/room URL in Safari or Chrome |
| **`⌘I`** | **Server & LAN Status…** | Shows embedded/attached Node server health, port, and active room count |
| **`⌘R`** | **Reload Table** | Refreshes the active game view (automatically reconnects to your seat) |
| **`⌃⌘F`** | **Toggle Full Screen** | Enters or exits native macOS Full Screen space |
| **`⌘0` / `⌘+` / `⌘-`** | **UI Zoom Reset / In / Out** | Adjusts interface scale cleanly |
| **`H`** | **Toggle Zen Mode (In-Game)** | Collapses/restores floating HUD panels for pure 3D diorama inspection |

---

## Project Architecture · 專案架構

```text
got-catan/
├── src/
│   ├── shared/           # Shared TypeScript contracts, 19/30/37-hex topologies, GoT lore & 5-locale i18n
│   │   └── i18n/         # Complete zh-TW, zh-CN, en, ja, ko dictionaries & dynamic log formatters
│   ├── engine/           # Pure deterministic Catan 5e + 5–8p rules engine, DFS Longest Road & AI Lords
│   ├── server/           # HTTP + WebSocket (/ws) room server, state sanitization & LAN discovery (/api/server-info)
│   └── client/
│       ├── net/          # Multi-mode game hook (LAN WebSocket rooms, Solo vs AI, Local Hotseat)
│       ├── scene/        # Three.js PBR BoardStage, 37 unique GoT hex dioramas, Ice-Jade Night King & 8 House sets
│       ├── ui/           # Apple frosted-glass spatial HUD, 4–8p Lobby, Trade Drawer, Diorama Inspector & Victory view
│       └── audio/        # Procedural Web Audio API tactile tabletop sound synthesizer
├── macos/
│   ├── WesterosCatanApp.swift  # Native AppKit + WKWebView macOS app, embedded server supervisor & menu bar
│   ├── generate_icon.swift     # CoreGraphics 1024x1024 Liquid-Glass Iron Throne squircle renderer -> AppIcon.icns
│   ├── Info.plist              # macOS bundle metadata, 5-locale declarations & local LAN ATS policy
│   └── build_mac_app.sh        # Reproducible Universal binary + self-contained WesterosCatan.app builder
└── tests/                # Vitest unit & WebSocket multi-client integration test suites
```

---

## License & Fan-Project Disclaimer · 開源授權與聲明

Released under the **[MIT License](./LICENSE)**.

All source code, procedural 3D geometry generators, materials, game rules logic, localization dictionaries, WebAudio synthesizers, and native macOS Swift wrapper code in this repository are original open-source software.

*Game of Thrones*, *A Song of Ice and Fire*, and related names are trademarks of Home Box Office, Inc. (HBO) and/or George R. R. Martin. *CATAN* is a trademark of Catan GmbH and Catan Studio. This non-commercial, educational open-source fan tribute contains zero ripped or copyrighted third-party media assets and is not affiliated with or endorsed by HBO, George R. R. Martin, or Catan GmbH.
