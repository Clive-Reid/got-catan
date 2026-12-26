import Foundation

// ============================================================================
// 1. Localization, Resources, Terrains & 37 Non-Repeating GoT Scenes
// ============================================================================

public enum LocaleId: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case zhTW = "zh-TW"
    case zhCN = "zh-CN"
    case en = "en"
    case ja = "ja"
    case ko = "ko"

    public var id: String { rawValue }
}

public enum ResourceType: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case lumber
    case wool
    case grain
    case brick
    case ore

    public var id: String { rawValue }

    public var terrain: TerrainType {
        switch self {
        case .lumber: return .forest
        case .wool: return .pasture
        case .grain: return .fields
        case .brick: return .hills
        case .ore: return .mountains
        }
    }
}

public enum TerrainType: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case forest
    case pasture
    case fields
    case hills
    case mountains
    case desert

    public var id: String { rawValue }

    public var resource: ResourceType? {
        switch self {
        case .forest: return .lumber
        case .pasture: return .wool
        case .fields: return .grain
        case .hills: return .brick
        case .mountains: return .ore
        case .desert: return nil
        }
    }
}

/// Exact 37 NON-REPEATING Game of Thrones miniature diorama scenes (19 Core + 18 Expansion).
public enum SceneId: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    // Core Forest (4)
    case wolfswoodGodswood = "wolfswood_godswood"
    case hauntedForest = "haunted_forest"
    case kingswoodHunt = "kingswood_hunt"
    case deepwoodMotte = "deepwood_motte"
    // Expansion Forest (3)
    case rainwoodStormlands = "rainwood_stormlands"
    case whisperingWood = "whispering_wood"
    case isleOfFaces = "isle_of_faces"

    // Core Pasture (4)
    case dothrakiSea = "dothraki_sea"
    case highgardenMeadows = "highgarden_meadows"
    case valeAlyssasTears = "vale_alyssas_tears"
    case tarthSapphireDowns = "tarth_sapphire_downs"
    // Expansion Pasture (3)
    case bearIslandMoors = "bear_island_moors"
    case hornHillDowns = "horn_hill_downs"
    case lhazarLambValleys = "lhazar_lamb_valleys"

    // Core Fields (4)
    case reachGoldengrove = "reach_goldengrove"
    case riverrunWatermills = "riverrun_watermills"
    case arborTerraces = "arbor_terraces"
    case blackwaterGranaries = "blackwater_granaries"
    // Expansion Fields (3)
    case tumbletonMarket = "tumbleton_market"
    case castleDarryPlowlands = "castle_darry_plowlands"
    case pentosVelvetEstates = "pentos_velvet_estates"

    // Core Hills (3)
    case dornePrincesPass = "dorne_princes_pass"
    case lannisportKilns = "lannisport_kilns"
    case harrenhalGodseye = "harrenhal_godseye"
    // Expansion Hills (4)
    case sunspearWaterGardens = "sunspear_water_gardens"
    case astaporRedPyramids = "astapor_red_pyramids"
    case meereenGreatPyramid = "meereen_great_pyramid"
    case redKeepCrimsonCliffs = "red_keep_crimson_cliffs"

    // Core Mountains (3)
    case casterlyRockMines = "casterly_rock_mines"
    case dragonstoneObsidian = "dragonstone_obsidian"
    case eyrieGiantsLance = "eyrie_giants_lance"
    // Expansion Mountains (4)
    case theWallCastleBlack = "the_wall_castle_black"
    case goldenToothMines = "golden_tooth_mines"
    case greatWykIronCrags = "great_wyk_iron_crags"
    case oldValyriaVolcanoes = "old_valyria_volcanoes"

    // Core Desert (1) + Expansion Desert (1)
    case landsOfAlwaysWinter = "lands_of_always_winter"
    case redWasteVaesTolorro = "red_waste_vaes_tolorro"

    public var id: String { rawValue }

    public var terrain: TerrainType {
        switch self {
        case .wolfswoodGodswood, .hauntedForest, .kingswoodHunt, .deepwoodMotte,
             .rainwoodStormlands, .whisperingWood, .isleOfFaces:
            return .forest
        case .dothrakiSea, .highgardenMeadows, .valeAlyssasTears, .tarthSapphireDowns,
             .bearIslandMoors, .hornHillDowns, .lhazarLambValleys:
            return .pasture
        case .reachGoldengrove, .riverrunWatermills, .arborTerraces, .blackwaterGranaries,
             .tumbletonMarket, .castleDarryPlowlands, .pentosVelvetEstates:
            return .fields
        case .dornePrincesPass, .lannisportKilns, .harrenhalGodseye,
             .sunspearWaterGardens, .astaporRedPyramids, .meereenGreatPyramid, .redKeepCrimsonCliffs:
            return .hills
        case .casterlyRockMines, .dragonstoneObsidian, .eyrieGiantsLance,
             .theWallCastleBlack, .goldenToothMines, .greatWykIronCrags, .oldValyriaVolcanoes:
            return .mountains
        case .landsOfAlwaysWinter, .redWasteVaesTolorro:
            return .desert
        }
    }

    public static let coreByTerrain: [TerrainType: [SceneId]] = [
        .forest: [.wolfswoodGodswood, .hauntedForest, .kingswoodHunt, .deepwoodMotte],
        .pasture: [.dothrakiSea, .highgardenMeadows, .valeAlyssasTears, .tarthSapphireDowns],
        .fields: [.reachGoldengrove, .riverrunWatermills, .arborTerraces, .blackwaterGranaries],
        .hills: [.dornePrincesPass, .lannisportKilns, .harrenhalGodseye],
        .mountains: [.casterlyRockMines, .dragonstoneObsidian, .eyrieGiantsLance],
        .desert: [.landsOfAlwaysWinter],
    ]

    public static let expansionByTerrain: [TerrainType: [SceneId]] = [
        .forest: [.rainwoodStormlands, .whisperingWood, .isleOfFaces],
        .pasture: [.bearIslandMoors, .hornHillDowns, .lhazarLambValleys],
        .fields: [.tumbletonMarket, .castleDarryPlowlands, .pentosVelvetEstates],
        .hills: [.sunspearWaterGardens, .astaporRedPyramids, .meereenGreatPyramid, .redKeepCrimsonCliffs],
        .mountains: [.theWallCastleBlack, .goldenToothMines, .greatWykIronCrags, .oldValyriaVolcanoes],
        .desert: [.redWasteVaesTolorro],
    ]

    /// Core 19 scenes first per terrain, followed by expansion scenes (7, 7, 7, 7, 7, 2 = 37).
    public static let byTerrain: [TerrainType: [SceneId]] = [
        .forest: (coreByTerrain[.forest] ?? []) + (expansionByTerrain[.forest] ?? []),
        .pasture: (coreByTerrain[.pasture] ?? []) + (expansionByTerrain[.pasture] ?? []),
        .fields: (coreByTerrain[.fields] ?? []) + (expansionByTerrain[.fields] ?? []),
        .hills: (coreByTerrain[.hills] ?? []) + (expansionByTerrain[.hills] ?? []),
        .mountains: (coreByTerrain[.mountains] ?? []) + (expansionByTerrain[.mountains] ?? []),
        .desert: (coreByTerrain[.desert] ?? []) + (expansionByTerrain[.desert] ?? []),
    ]

    public static let core19: [SceneId] = TerrainType.allCases.flatMap { coreByTerrain[$0] ?? [] }
    public static let expansion18: [SceneId] = TerrainType.allCases.flatMap { expansionByTerrain[$0] ?? [] }
}

// ============================================================================
// 2. 8 Great Houses, Map Scales, Harbors, Dev Cards & Official Catan Constants
// ============================================================================

public enum HouseId: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case stark
    case lannister
    case targaryen
    case baratheon
    case tyrell
    case greyjoy
    case martell
    case arryn

    public var id: String { rawValue }

    public var lore: HouseLore {
        GotLore.house(self)
    }

    public var primaryColorHex: String { lore.primaryColor }
    public var secondaryColorHex: String { lore.secondaryColor }
    public var accentColorHex: String { lore.accentColor }
    public var mottoEn: String { lore.wordsEn }
    public var mottoZhTW: String { lore.wordsZh }
}

public enum MapPresetId: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case standard19 = "standard_19"
    case extended30 = "extended_30"
    case grand37 = "grand_37"

    public var id: String { rawValue }

    public var config: MapPresetConfig {
        CatanRules.mapPresetConfigs[self] ?? CatanRules.standard19Config
    }

    public static func defaultPreset(forPlayerCount count: Int) -> MapPresetId {
        if count <= 4 { return .standard19 }
        if count <= 6 { return .extended30 }
        return .grand37
    }
}

public enum BoardSetupMode: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case balanced
    case classic
}

public enum PlayMode: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case solo
    case hotseat
    case online
}

public enum LightingTheme: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case citadelDay = "citadel-day"
    case obsidianNight = "obsidian-night"
}

public enum NumberDisplayMode: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case rim
    case pure
}

public enum BoardCameraPreset: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case tactical
    case diorama
    case cinematic
    case inspect
}

public enum HoveredBuildMode: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case road
    case settlement
    case city
}

public enum HarborType: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case generic
    case lumber
    case wool
    case grain
    case brick
    case ore

    public var ratio: Int {
        self == .generic ? 3 : 2
    }

    public var specificResource: ResourceType? {
        switch self {
        case .generic: return nil
        case .lumber: return .lumber
        case .wool: return .wool
        case .grain: return .grain
        case .brick: return .brick
        case .ore: return .ore
        }
    }
}

public enum WesterosPortId: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case braavosIronBank = "braavos_iron_bank"
    case oldtownCitadel = "oldtown_citadel"
    case lannisportGold = "lannisport_gold"
    case gulltownNarrowSea = "gulltown_narrow_sea"
    case arborVintners = "arbor_vintners"
    case kingsLandingBlackwater = "kings_landing_blackwater"
    case pykeIronFleet = "pyke_iron_fleet"
    case sunspearPlankytown = "sunspear_plankytown"
    case whiteHarbor = "white_harbor"

    public var id: String { rawValue }
}

public enum DevCardType: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case knight
    case victoryPoint = "victory_point"
    case roadBuilding = "road_building"
    case yearOfPlenty = "year_of_plenty"
    case monopoly

    public var id: String { rawValue }

    public var isPlayableActionCard: Bool {
        self != .victoryPoint
    }
}

public enum VpCardId: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case ironThrone = "iron_throne"
    case citadelLibrary = "citadel_library"
    case septOfBaelor = "sept_of_baelor"
    case harrenhalTourney = "harrenhal_tourney"
    case valyrianSteel = "valyrian_steel"

    public var id: String { rawValue }
}

public enum BuildableType: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable, Identifiable {
    case road
    case settlement
    case city
    case devCard = "dev_card"

    public var id: String { rawValue }
}

public enum BuildingType: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case settlement
    case city
}

public enum BlockedPlacementReason: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case distanceRule = "distance_rule"
    case noRoad = "no_road"
    case occupied = "occupied"
}

public enum PlacementKind: String, Codable, Hashable, Sendable {
    case vertex
    case edge
}

public struct BlockedPlacementEvent: Codable, Hashable, Sendable {
    public let kind: PlacementKind
    public let id: String
    public let reason: BlockedPlacementReason

    public init(kind: PlacementKind, id: String, reason: BlockedPlacementReason) {
        self.kind = kind
        self.id = id
        self.reason = reason
    }
}

public enum GamePhase: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case lobby
    case setupRound1 = "setup_round_1"
    case setupRound2 = "setup_round_2"
    case playing
    case finished
}

public enum TurnSubPhase: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case preRoll = "pre_roll"
    case discardOnSeven = "discard_on_seven"
    case moveRobber = "move_robber"
    case stealResource = "steal_resource"
    case mainActions = "main_actions"
    case roadBuilding1 = "road_building_1"
    case roadBuilding2 = "road_building_2"
    case specialBuild = "special_build"
}

public enum SetupPlacementStep: String, Codable, Hashable, Sendable {
    case settlement
    case road
}

public enum GameLogCategory: String, CaseIterable, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case system
    case setup
    case roll
    case build
    case devCard = "dev_card"
    case robber
    case trade
    case award
    case victory
    case chat
}

public enum ConnectionStatus: String, Codable, CodingKeyRepresentable, Hashable, Sendable {
    case disconnected
    case connecting
    case connected
    case reconnecting
}

public enum TradeOfferStatus: String, Codable, Hashable, Sendable {
    case open
    case completed
    case cancelled
}

// ============================================================================
// 3. ResourceCountMap & Core Value Structs
// ============================================================================

/// Strongly-typed 5-resource bundle with full JSON Codable parity (accepts partial JSON maps).
public struct ResourceCountMap: Codable, Hashable, Sendable {
    public var lumber: Int
    public var wool: Int
    public var grain: Int
    public var brick: Int
    public var ore: Int

    public init(lumber: Int = 0, wool: Int = 0, grain: Int = 0, brick: Int = 0, ore: Int = 0) {
        self.lumber = lumber
        self.wool = wool
        self.grain = grain
        self.brick = brick
        self.ore = ore
    }

    public static let zero = ResourceCountMap()

    public static func bank(cap: Int) -> ResourceCountMap {
        ResourceCountMap(lumber: cap, wool: cap, grain: cap, brick: cap, ore: cap)
    }

    public subscript(_ resource: ResourceType) -> Int {
        get {
            switch resource {
            case .lumber: return lumber
            case .wool: return wool
            case .grain: return grain
            case .brick: return brick
            case .ore: return ore
            }
        }
        set {
            switch resource {
            case .lumber: lumber = newValue
            case .wool: wool = newValue
            case .grain: grain = newValue
            case .brick: brick = newValue
            case .ore: ore = newValue
            }
        }
    }

    public var total: Int {
        lumber + wool + grain + brick + ore
    }

    public var isEmpty: Bool {
        total == 0
    }

    public func canAfford(_ cost: ResourceCountMap) -> Bool {
        lumber >= cost.lumber &&
        wool >= cost.wool &&
        grain >= cost.grain &&
        brick >= cost.brick &&
        ore >= cost.ore
    }

    public func adding(_ other: ResourceCountMap) -> ResourceCountMap {
        ResourceCountMap(
            lumber: lumber + other.lumber,
            wool: wool + other.wool,
            grain: grain + other.grain,
            brick: brick + other.brick,
            ore: ore + other.ore
        )
    }

    public func subtracting(_ other: ResourceCountMap) -> ResourceCountMap {
        ResourceCountMap(
            lumber: lumber - other.lumber,
            wool: wool - other.wool,
            grain: grain - other.grain,
            brick: brick - other.brick,
            ore: ore - other.ore
        )
    }

    private enum CodingKeys: String, CodingKey {
        case lumber, wool, grain, brick, ore
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.lumber = try c.decodeIfPresent(Int.self, forKey: .lumber) ?? 0
        self.wool = try c.decodeIfPresent(Int.self, forKey: .wool) ?? 0
        self.grain = try c.decodeIfPresent(Int.self, forKey: .grain) ?? 0
        self.brick = try c.decodeIfPresent(Int.self, forKey: .brick) ?? 0
        self.ore = try c.decodeIfPresent(Int.self, forKey: .ore) ?? 0
    }
}

public struct Vec2XZ: Codable, Hashable, Sendable {
    public var x: Double
    public var z: Double

    public init(x: Double, z: Double) {
        self.x = x
        self.z = z
    }
}

public struct AxialCoord: Codable, Hashable, Sendable {
    public var q: Int
    public var r: Int

    public init(q: Int, r: Int) {
        self.q = q
        self.r = r
    }
}

public struct MapPresetConfig: Codable, Hashable, Sendable {
    public let id: MapPresetId
    public let minPlayers: Int
    public let maxPlayers: Int
    public let hexCount: Int
    public let terrainCounts: [TerrainType: Int]
    public let numberTokens: [Int]
    public let harborTypes: [HarborType]
    public let bankResourceCap: Int
    public let devDeckCounts: [DevCardType: Int]
    public let specialBuildDefault: Bool

    public init(
        id: MapPresetId,
        minPlayers: Int,
        maxPlayers: Int,
        hexCount: Int,
        terrainCounts: [TerrainType: Int],
        numberTokens: [Int],
        harborTypes: [HarborType],
        bankResourceCap: Int,
        devDeckCounts: [DevCardType: Int],
        specialBuildDefault: Bool
    ) {
        self.id = id
        self.minPlayers = minPlayers
        self.maxPlayers = maxPlayers
        self.hexCount = hexCount
        self.terrainCounts = terrainCounts
        self.numberTokens = numberTokens
        self.harborTypes = harborTypes
        self.bankResourceCap = bankResourceCap
        self.devDeckCounts = devDeckCounts
        self.specialBuildDefault = specialBuildDefault
    }
}

public enum CatanRules {
    public static let selectablePlayerCounts: [Int] = [4, 5, 6, 7, 8]
    public static let winningVP = 10
    public static let minLongestRoad = 5
    public static let minLargestArmy = 3
    public static let maxHandBeforeDiscard = 7
    public static let bankResourceCapStandard = 19
    public static let maxLogEntries = 160

    public static let playerSupplyLimits = PlayerRemainingPieces(roads: 15, settlements: 5, cities: 4)

    public static let spiralNumberTokens: [Int] = [
        5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11,
    ]

    public static let tokenLetters: [String] = [
        "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R",
    ]

    public static let tokenPipCount: [Int: Int] = [
        2: 1, 3: 2, 4: 3, 5: 4, 6: 5,
        8: 5, 9: 4, 10: 3, 11: 2, 12: 1,
    ]

    public static func pips(for numberToken: Int?) -> Int {
        guard let token = numberToken else { return 0 }
        return tokenPipCount[token] ?? 0
    }

    public static let buildingCosts: [BuildableType: ResourceCountMap] = [
        .road: ResourceCountMap(lumber: 1, brick: 1),
        .settlement: ResourceCountMap(lumber: 1, wool: 1, grain: 1, brick: 1),
        .city: ResourceCountMap(grain: 2, ore: 3),
        .devCard: ResourceCountMap(wool: 1, grain: 1, ore: 1),
    ]

    public static let standard19Config = MapPresetConfig(
        id: .standard19,
        minPlayers: 3,
        maxPlayers: 4,
        hexCount: 19,
        terrainCounts: [
            .forest: 4, .pasture: 4, .fields: 4,
            .hills: 3, .mountains: 3, .desert: 1,
        ],
        numberTokens: spiralNumberTokens,
        harborTypes: [
            .generic, .grain, .ore, .generic, .wool,
            .generic, .generic, .brick, .lumber,
        ],
        bankResourceCap: 19,
        devDeckCounts: [
            .knight: 14, .victoryPoint: 5, .roadBuilding: 2,
            .yearOfPlenty: 2, .monopoly: 2,
        ],
        specialBuildDefault: false
    )

    public static let extended30Config = MapPresetConfig(
        id: .extended30,
        minPlayers: 5,
        maxPlayers: 6,
        hexCount: 30,
        terrainCounts: [
            .forest: 6, .pasture: 6, .fields: 6,
            .hills: 5, .mountains: 5, .desert: 2,
        ],
        numberTokens: [
            2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6,
            8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12,
        ],
        harborTypes: [
            .generic, .grain, .ore, .generic, .wool, .generic,
            .wool, .generic, .brick, .lumber, .generic,
        ],
        bankResourceCap: 24,
        devDeckCounts: [
            .knight: 20, .victoryPoint: 5, .roadBuilding: 3,
            .yearOfPlenty: 3, .monopoly: 3,
        ],
        specialBuildDefault: true
    )

    public static let grand37Config = MapPresetConfig(
        id: .grand37,
        minPlayers: 7,
        maxPlayers: 8,
        hexCount: 37,
        terrainCounts: [
            .forest: 7, .pasture: 7, .fields: 7,
            .hills: 7, .mountains: 7, .desert: 2,
        ],
        numberTokens: [
            2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
            8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 12, 12,
        ],
        harborTypes: [
            .generic, .grain, .generic, .ore, .generic, .wool,
            .generic, .brick, .generic, .lumber, .generic, .grain,
        ],
        bankResourceCap: 30,
        devDeckCounts: [
            .knight: 26, .victoryPoint: 6, .roadBuilding: 4,
            .yearOfPlenty: 4, .monopoly: 4,
        ],
        specialBuildDefault: true
    )

    public static let mapPresetConfigs: [MapPresetId: MapPresetConfig] = [
        .standard19: standard19Config,
        .extended30: extended30Config,
        .grand37: grand37Config,
    ]
}

// ============================================================================
// 4. Board & Match State Models
// ============================================================================

public struct DevCardInstance: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let type: DevCardType
    public let vpCardId: VpCardId?
    public let boughtOnTurn: Int
    public var played: Bool?
    public var playedOnTurn: Int?

    public init(
        id: String,
        type: DevCardType,
        vpCardId: VpCardId? = nil,
        boughtOnTurn: Int,
        played: Bool? = nil,
        playedOnTurn: Int? = nil
    ) {
        self.id = id
        self.type = type
        self.vpCardId = vpCardId
        self.boughtOnTurn = boughtOnTurn
        self.played = played
        self.playedOnTurn = playedOnTurn
    }
}

public struct HexTile: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let q: Int
    public let r: Int
    public let terrain: TerrainType
    public let resource: ResourceType?
    public let sceneId: SceneId
    public var numberToken: Int?
    public var tokenLetter: String?
    public var pips: Int
    public var hasRobber: Bool

    public init(
        id: String,
        q: Int,
        r: Int,
        terrain: TerrainType,
        resource: ResourceType?,
        sceneId: SceneId,
        numberToken: Int?,
        tokenLetter: String? = nil,
        pips: Int,
        hasRobber: Bool
    ) {
        self.id = id
        self.q = q
        self.r = r
        self.terrain = terrain
        self.resource = resource
        self.sceneId = sceneId
        self.numberToken = numberToken
        self.tokenLetter = tokenLetter
        self.pips = pips
        self.hasRobber = hasRobber
    }
}

public struct VertexBuilding: Codable, Hashable, Sendable {
    public let ownerId: String
    public let house: HouseId
    public var type: BuildingType

    public init(ownerId: String, house: HouseId, type: BuildingType) {
        self.ownerId = ownerId
        self.house = house
        self.type = type
    }
}

public struct VertexState: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public var building: VertexBuilding?
    public var harborId: String?

    public init(id: String, building: VertexBuilding? = nil, harborId: String? = nil) {
        self.id = id
        self.building = building
        self.harborId = harborId
    }
}

public struct EdgeRoad: Codable, Hashable, Sendable {
    public let ownerId: String
    public let house: HouseId

    public init(ownerId: String, house: HouseId) {
        self.ownerId = ownerId
        self.house = house
    }
}

public struct EdgeState: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public var road: EdgeRoad?

    public init(id: String, road: EdgeRoad? = nil) {
        self.id = id
        self.road = road
    }
}

public struct HarborSite: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let portId: WesterosPortId
    public let type: HarborType
    public let ratio: Int
    public let coastalEdgeId: String
    public let vertexIds: [String]
    public let oceanPos: Vec2XZ
    public let angleY: Double

    public init(
        id: String,
        portId: WesterosPortId,
        type: HarborType,
        ratio: Int,
        coastalEdgeId: String,
        vertexIds: [String],
        oceanPos: Vec2XZ,
        angleY: Double
    ) {
        self.id = id
        self.portId = portId
        self.type = type
        self.ratio = ratio
        self.coastalEdgeId = coastalEdgeId
        self.vertexIds = vertexIds
        self.oceanPos = oceanPos
        self.angleY = angleY
    }
}

public typealias HarborState = HarborSite

public struct PlayerRemainingPieces: Codable, Hashable, Sendable {
    public var roads: Int
    public var settlements: Int
    public var cities: Int

    public init(roads: Int = 15, settlements: Int = 5, cities: Int = 4) {
        self.roads = roads
        self.settlements = settlements
        self.cities = cities
    }

    public static let standard = PlayerRemainingPieces(roads: 15, settlements: 5, cities: 4)
}

public struct PlayerState: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public var name: String
    public var house: HouseId
    public var seatIndex: Int
    public var isAi: Bool
    public var connected: Bool
    public var resources: ResourceCountMap
    public var devCards: [DevCardInstance]
    public var playedDevCards: [DevCardInstance]
    public var playedKnights: Int
    public var hasPlayedDevCardThisTurn: Bool
    public var remainingPieces: PlayerRemainingPieces
    public var longestRoadLength: Int
    public var hasLongestRoad: Bool
    public var hasLargestArmy: Bool
    public var publicVP: Int
    public var hiddenVP: Int
    public var totalVP: Int

    public init(
        id: String,
        name: String,
        house: HouseId,
        seatIndex: Int,
        isAi: Bool,
        connected: Bool = true,
        resources: ResourceCountMap = .zero,
        devCards: [DevCardInstance] = [],
        playedDevCards: [DevCardInstance] = [],
        playedKnights: Int = 0,
        hasPlayedDevCardThisTurn: Bool = false,
        remainingPieces: PlayerRemainingPieces = .standard,
        longestRoadLength: Int = 0,
        hasLongestRoad: Bool = false,
        hasLargestArmy: Bool = false,
        publicVP: Int = 0,
        hiddenVP: Int = 0,
        totalVP: Int = 0
    ) {
        self.id = id
        self.name = name
        self.house = house
        self.seatIndex = seatIndex
        self.isAi = isAi
        self.connected = connected
        self.resources = resources
        self.devCards = devCards
        self.playedDevCards = playedDevCards
        self.playedKnights = playedKnights
        self.hasPlayedDevCardThisTurn = hasPlayedDevCardThisTurn
        self.remainingPieces = remainingPieces
        self.longestRoadLength = longestRoadLength
        self.hasLongestRoad = hasLongestRoad
        self.hasLargestArmy = hasLargestArmy
        self.publicVP = publicVP
        self.hiddenVP = hiddenVP
        self.totalVP = totalVP
    }
}

/// Sanitized player projection sent over the wire: hides opponents' exact `hand`, `devCards`, and `totalVP` until match finish.
public struct PublicPlayerView: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let house: HouseId
    public let seatIndex: Int
    public let isAi: Bool
    public let connected: Bool
    public let isSelf: Bool
    public let resourceCount: Int
    public let devCardCount: Int
    public let playedKnights: Int
    public let playedDevCards: [DevCardInstance]
    public let hasPlayedDevCardThisTurn: Bool
    public let remainingPieces: PlayerRemainingPieces
    public let longestRoadLength: Int
    public let hasLongestRoad: Bool
    public let hasLargestArmy: Bool
    public let publicVP: Int
    public let hand: ResourceCountMap?
    public let devCards: [DevCardInstance]?
    public let totalVP: Int?
    public let revealedVpCards: [VpCardId]?

    public init(
        id: String,
        name: String,
        house: HouseId,
        seatIndex: Int,
        isAi: Bool,
        connected: Bool,
        isSelf: Bool,
        resourceCount: Int,
        devCardCount: Int,
        playedKnights: Int,
        playedDevCards: [DevCardInstance],
        hasPlayedDevCardThisTurn: Bool,
        remainingPieces: PlayerRemainingPieces,
        longestRoadLength: Int,
        hasLongestRoad: Bool,
        hasLargestArmy: Bool,
        publicVP: Int,
        hand: ResourceCountMap? = nil,
        devCards: [DevCardInstance]? = nil,
        totalVP: Int? = nil,
        revealedVpCards: [VpCardId]? = nil
    ) {
        self.id = id
        self.name = name
        self.house = house
        self.seatIndex = seatIndex
        self.isAi = isAi
        self.connected = connected
        self.isSelf = isSelf
        self.resourceCount = resourceCount
        self.devCardCount = devCardCount
        self.playedKnights = playedKnights
        self.playedDevCards = playedDevCards
        self.hasPlayedDevCardThisTurn = hasPlayedDevCardThisTurn
        self.remainingPieces = remainingPieces
        self.longestRoadLength = longestRoadLength
        self.hasLongestRoad = hasLongestRoad
        self.hasLargestArmy = hasLargestArmy
        self.publicVP = publicVP
        self.hand = hand
        self.devCards = devCards
        self.totalVP = totalVP
        self.revealedVpCards = revealedVpCards
    }
}

public struct TradeOffer: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let fromPlayerId: String
    public let targetPlayerId: String?
    public let give: ResourceCountMap
    public let want: ResourceCountMap
    public var status: TradeOfferStatus
    public var acceptedBy: [String]
    public var declinedBy: [String]
    public let createdAtTurn: Int

    public init(
        id: String,
        fromPlayerId: String,
        targetPlayerId: String? = nil,
        give: ResourceCountMap,
        want: ResourceCountMap,
        status: TradeOfferStatus = .open,
        acceptedBy: [String] = [],
        declinedBy: [String] = [],
        createdAtTurn: Int
    ) {
        self.id = id
        self.fromPlayerId = fromPlayerId
        self.targetPlayerId = targetPlayerId
        self.give = give
        self.want = want
        self.status = status
        self.acceptedBy = acceptedBy
        self.declinedBy = declinedBy
        self.createdAtTurn = createdAtTurn
    }
}

public struct DiceRollEvent: Codable, Hashable, Sendable {
    public let die1: Int
    public let die2: Int
    public let total: Int
    public let rollerId: String
    public let seq: Int

    public init(die1: Int, die2: Int, total: Int? = nil, rollerId: String, seq: Int) {
        self.die1 = die1
        self.die2 = die2
        self.total = total ?? (die1 + die2)
        self.rollerId = rollerId
        self.seq = seq
    }
}

public enum LogParamValue: Codable, Hashable, Sendable {
    case string(String)
    case int(Int)
    case double(Double)
    case bool(Bool)
    case resources(ResourceCountMap)
    case null

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() {
            self = .null
        } else if let b = try? container.decode(Bool.self) {
            self = .bool(b)
        } else if let i = try? container.decode(Int.self) {
            self = .int(i)
        } else if let d = try? container.decode(Double.self) {
            self = .double(d)
        } else if let s = try? container.decode(String.self) {
            self = .string(s)
        } else if let r = try? container.decode(ResourceCountMap.self) {
            self = .resources(r)
        } else {
            self = .null
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let s): try container.encode(s)
        case .int(let i): try container.encode(i)
        case .double(let d): try container.encode(d)
        case .bool(let b): try container.encode(b)
        case .resources(let r): try container.encode(r)
        case .null: try container.encodeNil()
        }
    }
}

public struct LogEntry: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let seq: Int
    public let timestamp: Int64
    public let turnNumber: Int
    public let playerId: String?
    public let playerName: String?
    public let house: HouseId?
    public let category: GameLogCategory
    public let key: String?
    public let params: [String: LogParamValue]?
    public let message: String
    public let messageEn: String?

    public init(
        id: String,
        seq: Int,
        timestamp: Int64,
        turnNumber: Int,
        playerId: String? = nil,
        playerName: String? = nil,
        house: HouseId? = nil,
        category: GameLogCategory,
        key: String? = nil,
        params: [String: LogParamValue]? = nil,
        message: String,
        messageEn: String? = nil
    ) {
        self.id = id
        self.seq = seq
        self.timestamp = timestamp
        self.turnNumber = turnNumber
        self.playerId = playerId
        self.playerName = playerName
        self.house = house
        self.category = category
        self.key = key
        self.params = params
        self.message = message
        self.messageEn = messageEn
    }
}

public typealias GameLogEntry = LogEntry

public struct ValidPlacements: Codable, Hashable, Sendable {
    public var settlementVertexIds: [String]
    public var cityVertexIds: [String]
    public var roadEdgeIds: [String]
    public var robberHexIds: [String]
    public var stealVictimIds: [String]
    public var canRollDice: Bool
    public var canBuyDevCard: Bool
    public var playableDevCards: [DevCardType]
    public var canTrade: Bool
    public var canEndTurn: Bool
    public var canEndSpecialBuild: Bool
    public var mustDiscardCount: Int
    public var maritimeRates: [ResourceType: Int]

    public init(
        settlementVertexIds: [String] = [],
        cityVertexIds: [String] = [],
        roadEdgeIds: [String] = [],
        robberHexIds: [String] = [],
        stealVictimIds: [String] = [],
        canRollDice: Bool = false,
        canBuyDevCard: Bool = false,
        playableDevCards: [DevCardType] = [],
        canTrade: Bool = false,
        canEndTurn: Bool = false,
        canEndSpecialBuild: Bool = false,
        mustDiscardCount: Int = 0,
        maritimeRates: [ResourceType: Int] = [
            .lumber: 4, .wool: 4, .grain: 4, .brick: 4, .ore: 4,
        ]
    ) {
        self.settlementVertexIds = settlementVertexIds
        self.cityVertexIds = cityVertexIds
        self.roadEdgeIds = roadEdgeIds
        self.robberHexIds = robberHexIds
        self.stealVictimIds = stealVictimIds
        self.canRollDice = canRollDice
        self.canBuyDevCard = canBuyDevCard
        self.playableDevCards = playableDevCards
        self.canTrade = canTrade
        self.canEndTurn = canEndTurn
        self.canEndSpecialBuild = canEndSpecialBuild
        self.mustDiscardCount = mustDiscardCount
        self.maritimeRates = maritimeRates
    }

    public static let empty = ValidPlacements()
}

public struct GameState: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public var roomCode: String
    public var mapPreset: MapPresetId
    public var maxPlayers: Int
    public var setupMode: BoardSetupMode
    public var seed: UInt64
    public var phase: GamePhase
    public var subPhase: TurnSubPhase
    public var setupStep: SetupPlacementStep?
    public var turnNumber: Int
    public var activePlayerIndex: Int
    public var activePlayerId: String
    public var specialBuildPlayerId: String?
    public var specialBuildQueue: [String]
    public var setupOrder: [String]
    public var setupCursor: Int
    public var hexes: [String: HexTile]
    public var hexOrder: [String]
    public var vertices: [String: VertexState]
    public var edges: [String: EdgeState]
    public var harbors: [HarborSite]
    public var robberHexId: String
    public var players: [PlayerState]
    public var bank: ResourceCountMap
    public var devDeck: [DevCardInstance]
    public var longestRoadHolderId: String?
    public var largestArmyHolderId: String?
    public var pendingDiscardByPlayerId: [String: Int]
    public var stealCandidates: [String]
    public var robberMovedFromKnight: Bool
    public var freeRoadsRemaining: Int
    public var activeTrade: TradeOffer?
    public var lastPlacedSettlementVertexId: String?
    public var lastDiceRoll: DiceRollEvent?
    public var producingHexIds: [String]
    public var rollHistory: [Int]
    public var winnerId: String?
    public var log: [LogEntry]
    public var createdAt: Int64
    public var updatedAt: Int64

    public init(
        id: String,
        roomCode: String,
        mapPreset: MapPresetId,
        maxPlayers: Int,
        setupMode: BoardSetupMode,
        seed: UInt64,
        phase: GamePhase,
        subPhase: TurnSubPhase,
        setupStep: SetupPlacementStep?,
        turnNumber: Int,
        activePlayerIndex: Int,
        activePlayerId: String,
        specialBuildPlayerId: String? = nil,
        specialBuildQueue: [String] = [],
        setupOrder: [String],
        setupCursor: Int,
        hexes: [String: HexTile],
        hexOrder: [String],
        vertices: [String: VertexState],
        edges: [String: EdgeState],
        harbors: [HarborSite],
        robberHexId: String,
        players: [PlayerState],
        bank: ResourceCountMap,
        devDeck: [DevCardInstance],
        longestRoadHolderId: String? = nil,
        largestArmyHolderId: String? = nil,
        pendingDiscardByPlayerId: [String: Int] = [:],
        stealCandidates: [String] = [],
        robberMovedFromKnight: Bool = false,
        freeRoadsRemaining: Int = 0,
        activeTrade: TradeOffer? = nil,
        lastPlacedSettlementVertexId: String? = nil,
        lastDiceRoll: DiceRollEvent? = nil,
        producingHexIds: [String] = [],
        rollHistory: [Int] = [],
        winnerId: String? = nil,
        log: [LogEntry] = [],
        createdAt: Int64,
        updatedAt: Int64
    ) {
        self.id = id
        self.roomCode = roomCode
        self.mapPreset = mapPreset
        self.maxPlayers = maxPlayers
        self.setupMode = setupMode
        self.seed = seed
        self.phase = phase
        self.subPhase = subPhase
        self.setupStep = setupStep
        self.turnNumber = turnNumber
        self.activePlayerIndex = activePlayerIndex
        self.activePlayerId = activePlayerId
        self.specialBuildPlayerId = specialBuildPlayerId
        self.specialBuildQueue = specialBuildQueue
        self.setupOrder = setupOrder
        self.setupCursor = setupCursor
        self.hexes = hexes
        self.hexOrder = hexOrder
        self.vertices = vertices
        self.edges = edges
        self.harbors = harbors
        self.robberHexId = robberHexId
        self.players = players
        self.bank = bank
        self.devDeck = devDeck
        self.longestRoadHolderId = longestRoadHolderId
        self.largestArmyHolderId = largestArmyHolderId
        self.pendingDiscardByPlayerId = pendingDiscardByPlayerId
        self.stealCandidates = stealCandidates
        self.robberMovedFromKnight = robberMovedFromKnight
        self.freeRoadsRemaining = freeRoadsRemaining
        self.activeTrade = activeTrade
        self.lastPlacedSettlementVertexId = lastPlacedSettlementVertexId
        self.lastDiceRoll = lastDiceRoll
        self.producingHexIds = producingHexIds
        self.rollHistory = rollHistory
        self.winnerId = winnerId
        self.log = log
        self.createdAt = createdAt
        self.updatedAt = updatedAt
    }
}

public struct ClientGameView: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let roomCode: String
    public let mapPreset: MapPresetId
    public let maxPlayers: Int
    public let setupMode: BoardSetupMode
    public let phase: GamePhase
    public let subPhase: TurnSubPhase
    public let setupStep: SetupPlacementStep?
    public let turnNumber: Int
    public let activePlayerIndex: Int
    public let activePlayerId: String
    public let specialBuildPlayerId: String?
    public let selfPlayerId: String?
    public let hexes: [String: HexTile]
    public let hexOrder: [String]
    public let vertices: [String: VertexState]
    public let edges: [String: EdgeState]
    public let harbors: [HarborSite]
    public let robberHexId: String
    public let players: [PublicPlayerView]
    public let bank: ResourceCountMap
    public let devDeckCount: Int
    public let longestRoadHolderId: String?
    public let largestArmyHolderId: String?
    public let pendingDiscardByPlayerId: [String: Int]
    public let stealCandidates: [String]
    public let freeRoadsRemaining: Int
    public let activeTrade: TradeOffer?
    public let lastPlacedSettlementVertexId: String?
    public let lastDiceRoll: DiceRollEvent?
    public let producingHexIds: [String]
    public let rollHistory: [Int]
    public let winnerId: String?
    public let validMoves: ValidPlacements
    public let log: [LogEntry]
    public let updatedAt: Int64

    public init(
        id: String,
        roomCode: String,
        mapPreset: MapPresetId,
        maxPlayers: Int,
        setupMode: BoardSetupMode,
        phase: GamePhase,
        subPhase: TurnSubPhase,
        setupStep: SetupPlacementStep?,
        turnNumber: Int,
        activePlayerIndex: Int,
        activePlayerId: String,
        specialBuildPlayerId: String? = nil,
        selfPlayerId: String?,
        hexes: [String: HexTile],
        hexOrder: [String],
        vertices: [String: VertexState],
        edges: [String: EdgeState],
        harbors: [HarborSite],
        robberHexId: String,
        players: [PublicPlayerView],
        bank: ResourceCountMap,
        devDeckCount: Int,
        longestRoadHolderId: String? = nil,
        largestArmyHolderId: String? = nil,
        pendingDiscardByPlayerId: [String: Int] = [:],
        stealCandidates: [String] = [],
        freeRoadsRemaining: Int = 0,
        activeTrade: TradeOffer? = nil,
        lastPlacedSettlementVertexId: String? = nil,
        lastDiceRoll: DiceRollEvent? = nil,
        producingHexIds: [String] = [],
        rollHistory: [Int] = [],
        winnerId: String? = nil,
        validMoves: ValidPlacements,
        log: [LogEntry],
        updatedAt: Int64
    ) {
        self.id = id
        self.roomCode = roomCode
        self.mapPreset = mapPreset
        self.maxPlayers = maxPlayers
        self.setupMode = setupMode
        self.phase = phase
        self.subPhase = subPhase
        self.setupStep = setupStep
        self.turnNumber = turnNumber
        self.activePlayerIndex = activePlayerIndex
        self.activePlayerId = activePlayerId
        self.specialBuildPlayerId = specialBuildPlayerId
        self.selfPlayerId = selfPlayerId
        self.hexes = hexes
        self.hexOrder = hexOrder
        self.vertices = vertices
        self.edges = edges
        self.harbors = harbors
        self.robberHexId = robberHexId
        self.players = players
        self.bank = bank
        self.devDeckCount = devDeckCount
        self.longestRoadHolderId = longestRoadHolderId
        self.largestArmyHolderId = largestArmyHolderId
        self.pendingDiscardByPlayerId = pendingDiscardByPlayerId
        self.stealCandidates = stealCandidates
        self.freeRoadsRemaining = freeRoadsRemaining
        self.activeTrade = activeTrade
        self.lastPlacedSettlementVertexId = lastPlacedSettlementVertexId
        self.lastDiceRoll = lastDiceRoll
        self.producingHexIds = producingHexIds
        self.rollHistory = rollHistory
        self.winnerId = winnerId
        self.validMoves = validMoves
        self.log = log
        self.updatedAt = updatedAt
    }
}

// ============================================================================
// 5. ClientAction — 100% JSON Wire Parity with TypeScript Discriminated Union
// ============================================================================

public enum ClientAction: Codable, Hashable, Sendable {
    case rollDice
    case buildRoad(edgeId: String)
    case buildSettlement(vertexId: String)
    case buildCity(vertexId: String)
    case buyDevCard
    case playKnight(cardId: String? = nil)
    case playRoadBuilding(cardId: String? = nil)
    case playYearOfPlenty(resources: [ResourceType], cardId: String? = nil)
    case playMonopoly(resource: ResourceType, cardId: String? = nil)
    case discardResources(resources: ResourceCountMap)
    case moveRobber(hexId: String)
    case stealFromPlayer(targetPlayerId: String)
    case proposeTrade(give: ResourceCountMap, want: ResourceCountMap, targetPlayerId: String? = nil)
    case respondTrade(accept: Bool, tradeId: String? = nil)
    case acceptTradePartner(partnerPlayerId: String, tradeId: String? = nil)
    case cancelTrade(tradeId: String? = nil)
    case maritimeTrade(giveResource: ResourceType, wantResource: ResourceType, giveAmount: Int? = nil)
    case endTurn
    case endSpecialBuild

    private enum CodingKeys: String, CodingKey {
        case type
        case edgeId, vertexId, cardId, resources, resource, hexId
        case targetPlayerId, give, want, accept, tradeId, partnerPlayerId
        case giveResource, wantResource, giveAmount
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let type = try c.decode(String.self, forKey: .type)
        switch type {
        case "roll_dice":
            self = .rollDice
        case "build_road":
            self = .buildRoad(edgeId: try c.decode(String.self, forKey: .edgeId))
        case "build_settlement":
            self = .buildSettlement(vertexId: try c.decode(String.self, forKey: .vertexId))
        case "build_city":
            self = .buildCity(vertexId: try c.decode(String.self, forKey: .vertexId))
        case "buy_dev_card":
            self = .buyDevCard
        case "play_knight":
            self = .playKnight(cardId: try c.decodeIfPresent(String.self, forKey: .cardId))
        case "play_road_building":
            self = .playRoadBuilding(cardId: try c.decodeIfPresent(String.self, forKey: .cardId))
        case "play_year_of_plenty":
            self = .playYearOfPlenty(
                resources: try c.decode([ResourceType].self, forKey: .resources),
                cardId: try c.decodeIfPresent(String.self, forKey: .cardId)
            )
        case "play_monopoly":
            self = .playMonopoly(
                resource: try c.decode(ResourceType.self, forKey: .resource),
                cardId: try c.decodeIfPresent(String.self, forKey: .cardId)
            )
        case "discard_resources":
            self = .discardResources(resources: try c.decode(ResourceCountMap.self, forKey: .resources))
        case "move_robber":
            self = .moveRobber(hexId: try c.decode(String.self, forKey: .hexId))
        case "steal_from_player":
            self = .stealFromPlayer(targetPlayerId: try c.decode(String.self, forKey: .targetPlayerId))
        case "propose_trade":
            self = .proposeTrade(
                give: try c.decode(ResourceCountMap.self, forKey: .give),
                want: try c.decode(ResourceCountMap.self, forKey: .want),
                targetPlayerId: try c.decodeIfPresent(String.self, forKey: .targetPlayerId)
            )
        case "respond_trade":
            self = .respondTrade(
                accept: try c.decode(Bool.self, forKey: .accept),
                tradeId: try c.decodeIfPresent(String.self, forKey: .tradeId)
            )
        case "accept_trade_partner":
            self = .acceptTradePartner(
                partnerPlayerId: try c.decode(String.self, forKey: .partnerPlayerId),
                tradeId: try c.decodeIfPresent(String.self, forKey: .tradeId)
            )
        case "cancel_trade":
            self = .cancelTrade(tradeId: try c.decodeIfPresent(String.self, forKey: .tradeId))
        case "maritime_trade":
            self = .maritimeTrade(
                giveResource: try c.decode(ResourceType.self, forKey: .giveResource),
                wantResource: try c.decode(ResourceType.self, forKey: .wantResource),
                giveAmount: try c.decodeIfPresent(Int.self, forKey: .giveAmount)
            )
        case "end_turn":
            self = .endTurn
        case "end_special_build":
            self = .endSpecialBuild
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .type,
                in: c,
                debugDescription: "Unknown ClientAction type: \(type)"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .rollDice:
            try c.encode("roll_dice", forKey: .type)
        case .buildRoad(let edgeId):
            try c.encode("build_road", forKey: .type)
            try c.encode(edgeId, forKey: .edgeId)
        case .buildSettlement(let vertexId):
            try c.encode("build_settlement", forKey: .type)
            try c.encode(vertexId, forKey: .vertexId)
        case .buildCity(let vertexId):
            try c.encode("build_city", forKey: .type)
            try c.encode(vertexId, forKey: .vertexId)
        case .buyDevCard:
            try c.encode("buy_dev_card", forKey: .type)
        case .playKnight(let cardId):
            try c.encode("play_knight", forKey: .type)
            try c.encodeIfPresent(cardId, forKey: .cardId)
        case .playRoadBuilding(let cardId):
            try c.encode("play_road_building", forKey: .type)
            try c.encodeIfPresent(cardId, forKey: .cardId)
        case .playYearOfPlenty(let resources, let cardId):
            try c.encode("play_year_of_plenty", forKey: .type)
            try c.encode(resources, forKey: .resources)
            try c.encodeIfPresent(cardId, forKey: .cardId)
        case .playMonopoly(let resource, let cardId):
            try c.encode("play_monopoly", forKey: .type)
            try c.encode(resource, forKey: .resource)
            try c.encodeIfPresent(cardId, forKey: .cardId)
        case .discardResources(let resources):
            try c.encode("discard_resources", forKey: .type)
            try c.encode(resources, forKey: .resources)
        case .moveRobber(let hexId):
            try c.encode("move_robber", forKey: .type)
            try c.encode(hexId, forKey: .hexId)
        case .stealFromPlayer(let targetPlayerId):
            try c.encode("steal_from_player", forKey: .type)
            try c.encode(targetPlayerId, forKey: .targetPlayerId)
        case .proposeTrade(let give, let want, let targetPlayerId):
            try c.encode("propose_trade", forKey: .type)
            try c.encode(give, forKey: .give)
            try c.encode(want, forKey: .want)
            try c.encodeIfPresent(targetPlayerId, forKey: .targetPlayerId)
        case .respondTrade(let accept, let tradeId):
            try c.encode("respond_trade", forKey: .type)
            try c.encode(accept, forKey: .accept)
            try c.encodeIfPresent(tradeId, forKey: .tradeId)
        case .acceptTradePartner(let partnerPlayerId, let tradeId):
            try c.encode("accept_trade_partner", forKey: .type)
            try c.encode(partnerPlayerId, forKey: .partnerPlayerId)
            try c.encodeIfPresent(tradeId, forKey: .tradeId)
        case .cancelTrade(let tradeId):
            try c.encode("cancel_trade", forKey: .type)
            try c.encodeIfPresent(tradeId, forKey: .tradeId)
        case .maritimeTrade(let giveResource, let wantResource, let giveAmount):
            try c.encode("maritime_trade", forKey: .type)
            try c.encode(giveResource, forKey: .giveResource)
            try c.encode(wantResource, forKey: .wantResource)
            try c.encodeIfPresent(giveAmount, forKey: .giveAmount)
        case .endTurn:
            try c.encode("end_turn", forKey: .type)
        case .endSpecialBuild:
            try c.encode("end_special_build", forKey: .type)
        }
    }
}

// ============================================================================
// 6. Multiplayer Room, Lobby & WebSocket Wire Protocol
// ============================================================================

public enum RoomStatus: String, Codable, Hashable, Sendable {
    case lobby
    case inGame = "in_game"
    case finished
}

public struct RoomSeat: Codable, Hashable, Sendable, Identifiable {
    public let seatIndex: Int
    public var playerId: String?
    public var name: String?
    public var house: HouseId?
    public var isAi: Bool
    public var isHost: Bool
    public var connected: Bool

    public var id: Int { seatIndex }

    public init(
        seatIndex: Int,
        playerId: String? = nil,
        name: String? = nil,
        house: HouseId? = nil,
        isAi: Bool = false,
        isHost: Bool = false,
        connected: Bool = false
    ) {
        self.seatIndex = seatIndex
        self.playerId = playerId
        self.name = name
        self.house = house
        self.isAi = isAi
        self.isHost = isHost
        self.connected = connected
    }
}

public struct ChatMessage: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let senderId: String
    public let senderName: String
    public let house: HouseId?
    public let text: String
    public let timestamp: Int64

    public init(
        id: String,
        senderId: String,
        senderName: String,
        house: HouseId? = nil,
        text: String,
        timestamp: Int64
    ) {
        self.id = id
        self.senderId = senderId
        self.senderName = senderName
        self.house = house
        self.text = text
        self.timestamp = timestamp
    }
}

public struct RoomLobbyState: Codable, Hashable, Sendable {
    public let roomCode: String
    public var hostPlayerId: String
    public var maxSeats: Int
    public var maxPlayers: Int
    public var mapPreset: MapPresetId
    public var setupMode: BoardSetupMode
    public var status: RoomStatus
    public var seats: [RoomSeat]
    public var chat: [ChatMessage]
    public let createdAt: Int64

    public init(
        roomCode: String,
        hostPlayerId: String,
        maxSeats: Int,
        maxPlayers: Int? = nil,
        mapPreset: MapPresetId,
        setupMode: BoardSetupMode,
        status: RoomStatus = .lobby,
        seats: [RoomSeat],
        chat: [ChatMessage] = [],
        createdAt: Int64
    ) {
        self.roomCode = roomCode
        self.hostPlayerId = hostPlayerId
        self.maxSeats = maxSeats
        self.maxPlayers = maxPlayers ?? maxSeats
        self.mapPreset = mapPreset
        self.setupMode = setupMode
        self.status = status
        self.seats = seats
        self.chat = chat
        self.createdAt = createdAt
    }
}

public struct PublicRoomSummary: Codable, Hashable, Sendable, Identifiable {
    public let roomCode: String
    public let hostName: String
    public let maxSeats: Int
    public let maxPlayers: Int
    public let mapPreset: MapPresetId
    public let filledSeats: Int
    public let humanCount: Int
    public let aiCount: Int
    public let setupMode: BoardSetupMode
    public let status: RoomStatus

    public var id: String { roomCode }

    public init(
        roomCode: String,
        hostName: String,
        maxSeats: Int,
        maxPlayers: Int? = nil,
        mapPreset: MapPresetId,
        filledSeats: Int,
        humanCount: Int,
        aiCount: Int,
        setupMode: BoardSetupMode,
        status: RoomStatus
    ) {
        self.roomCode = roomCode
        self.hostName = hostName
        self.maxSeats = maxSeats
        self.maxPlayers = maxPlayers ?? maxSeats
        self.mapPreset = mapPreset
        self.filledSeats = filledSeats
        self.humanCount = humanCount
        self.aiCount = aiCount
        self.setupMode = setupMode
        self.status = status
    }
}

public struct ServerInfoResponse: Codable, Hashable, Sendable {
    public let ok: Bool
    public let port: Int
    public let localUrl: String
    public let lanUrls: [String]
    public let activeRooms: Int

    public init(ok: Bool, port: Int, localUrl: String, lanUrls: [String], activeRooms: Int) {
        self.ok = ok
        self.port = port
        self.localUrl = localUrl
        self.lanUrls = lanUrls
        self.activeRooms = activeRooms
    }
}

public struct HotseatPlayerSeatConfig: Codable, Hashable, Sendable {
    public var name: String
    public var house: HouseId
    public var isAi: Bool

    public init(name: String, house: HouseId, isAi: Bool = false) {
        self.name = name
        self.house = house
        self.isAi = isAi
    }
}

public enum ClientMessage: Codable, Hashable, Sendable {
    case createRoom(
        playerName: String,
        house: HouseId,
        maxSeats: Int? = nil,
        maxPlayers: Int? = nil,
        mapPreset: MapPresetId? = nil,
        setupMode: BoardSetupMode? = nil
    )
    case joinRoom(roomCode: String, playerName: String, house: HouseId? = nil, playerToken: String? = nil)
    case reconnectRoom(roomCode: String, playerToken: String)
    case leaveRoom
    case selectHouse(house: HouseId)
    case updateRoomSettings(
        maxSeats: Int? = nil,
        maxPlayers: Int? = nil,
        mapPreset: MapPresetId? = nil,
        setupMode: BoardSetupMode? = nil
    )
    case addAi(seatIndex: Int? = nil, house: HouseId? = nil)
    case removeAi(seatIndex: Int)
    case startGame
    case rematch(setupMode: BoardSetupMode? = nil, mapPreset: MapPresetId? = nil)
    case gameAction(action: ClientAction)
    case sendChat(text: String)
    case ping

    private enum CodingKeys: String, CodingKey {
        case type
        case playerName, house, maxSeats, maxPlayers, mapPreset, setupMode
        case roomCode, playerToken, seatIndex, action, text
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let type = try c.decode(String.self, forKey: .type)
        switch type {
        case "create_room":
            self = .createRoom(
                playerName: try c.decode(String.self, forKey: .playerName),
                house: try c.decode(HouseId.self, forKey: .house),
                maxSeats: try c.decodeIfPresent(Int.self, forKey: .maxSeats),
                maxPlayers: try c.decodeIfPresent(Int.self, forKey: .maxPlayers),
                mapPreset: try c.decodeIfPresent(MapPresetId.self, forKey: .mapPreset),
                setupMode: try c.decodeIfPresent(BoardSetupMode.self, forKey: .setupMode)
            )
        case "join_room":
            self = .joinRoom(
                roomCode: try c.decode(String.self, forKey: .roomCode),
                playerName: try c.decode(String.self, forKey: .playerName),
                house: try c.decodeIfPresent(HouseId.self, forKey: .house),
                playerToken: try c.decodeIfPresent(String.self, forKey: .playerToken)
            )
        case "reconnect_room":
            self = .reconnectRoom(
                roomCode: try c.decode(String.self, forKey: .roomCode),
                playerToken: try c.decode(String.self, forKey: .playerToken)
            )
        case "leave_room":
            self = .leaveRoom
        case "select_house":
            self = .selectHouse(house: try c.decode(HouseId.self, forKey: .house))
        case "update_room_settings":
            self = .updateRoomSettings(
                maxSeats: try c.decodeIfPresent(Int.self, forKey: .maxSeats),
                maxPlayers: try c.decodeIfPresent(Int.self, forKey: .maxPlayers),
                mapPreset: try c.decodeIfPresent(MapPresetId.self, forKey: .mapPreset),
                setupMode: try c.decodeIfPresent(BoardSetupMode.self, forKey: .setupMode)
            )
        case "add_ai":
            self = .addAi(
                seatIndex: try c.decodeIfPresent(Int.self, forKey: .seatIndex),
                house: try c.decodeIfPresent(HouseId.self, forKey: .house)
            )
        case "remove_ai":
            self = .removeAi(seatIndex: try c.decode(Int.self, forKey: .seatIndex))
        case "start_game":
            self = .startGame
        case "rematch":
            self = .rematch(
                setupMode: try c.decodeIfPresent(BoardSetupMode.self, forKey: .setupMode),
                mapPreset: try c.decodeIfPresent(MapPresetId.self, forKey: .mapPreset)
            )
        case "game_action":
            self = .gameAction(action: try c.decode(ClientAction.self, forKey: .action))
        case "send_chat":
            self = .sendChat(text: try c.decode(String.self, forKey: .text))
        case "ping":
            self = .ping
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .type,
                in: c,
                debugDescription: "Unknown ClientMessage type: \(type)"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .createRoom(let playerName, let house, let maxSeats, let maxPlayers, let mapPreset, let setupMode):
            try c.encode("create_room", forKey: .type)
            try c.encode(playerName, forKey: .playerName)
            try c.encode(house, forKey: .house)
            try c.encodeIfPresent(maxSeats, forKey: .maxSeats)
            try c.encodeIfPresent(maxPlayers, forKey: .maxPlayers)
            try c.encodeIfPresent(mapPreset, forKey: .mapPreset)
            try c.encodeIfPresent(setupMode, forKey: .setupMode)
        case .joinRoom(let roomCode, let playerName, let house, let playerToken):
            try c.encode("join_room", forKey: .type)
            try c.encode(roomCode, forKey: .roomCode)
            try c.encode(playerName, forKey: .playerName)
            try c.encodeIfPresent(house, forKey: .house)
            try c.encodeIfPresent(playerToken, forKey: .playerToken)
        case .reconnectRoom(let roomCode, let playerToken):
            try c.encode("reconnect_room", forKey: .type)
            try c.encode(roomCode, forKey: .roomCode)
            try c.encode(playerToken, forKey: .playerToken)
        case .leaveRoom:
            try c.encode("leave_room", forKey: .type)
        case .selectHouse(let house):
            try c.encode("select_house", forKey: .type)
            try c.encode(house, forKey: .house)
        case .updateRoomSettings(let maxSeats, let maxPlayers, let mapPreset, let setupMode):
            try c.encode("update_room_settings", forKey: .type)
            try c.encodeIfPresent(maxSeats, forKey: .maxSeats)
            try c.encodeIfPresent(maxPlayers, forKey: .maxPlayers)
            try c.encodeIfPresent(mapPreset, forKey: .mapPreset)
            try c.encodeIfPresent(setupMode, forKey: .setupMode)
        case .addAi(let seatIndex, let house):
            try c.encode("add_ai", forKey: .type)
            try c.encodeIfPresent(seatIndex, forKey: .seatIndex)
            try c.encodeIfPresent(house, forKey: .house)
        case .removeAi(let seatIndex):
            try c.encode("remove_ai", forKey: .type)
            try c.encode(seatIndex, forKey: .seatIndex)
        case .startGame:
            try c.encode("start_game", forKey: .type)
        case .rematch(let setupMode, let mapPreset):
            try c.encode("rematch", forKey: .type)
            try c.encodeIfPresent(setupMode, forKey: .setupMode)
            try c.encodeIfPresent(mapPreset, forKey: .mapPreset)
        case .gameAction(let action):
            try c.encode("game_action", forKey: .type)
            try c.encode(action, forKey: .action)
        case .sendChat(let text):
            try c.encode("send_chat", forKey: .type)
            try c.encode(text, forKey: .text)
        case .ping:
            try c.encode("ping", forKey: .type)
        }
    }
}

public enum ServerMessage: Codable, Hashable, Sendable {
    case roomJoined(
        roomCode: String,
        playerId: String,
        playerToken: String,
        lobby: RoomLobbyState,
        game: ClientGameView?
    )
    case lobbyState(lobby: RoomLobbyState)
    case gameState(game: ClientGameView, lobby: RoomLobbyState? = nil)
    case diceRolled(roll: DiceRollEvent, producingHexIds: [String])
    case chatMessage(message: ChatMessage)
    case roomClosed(reason: String)
    case error(code: String, message: String)
    case pong

    private enum CodingKeys: String, CodingKey {
        case type
        case roomCode, playerId, playerToken, lobby, game
        case roll, producingHexIds, message, reason, code
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let type = try c.decode(String.self, forKey: .type)
        switch type {
        case "room_joined":
            self = .roomJoined(
                roomCode: try c.decode(String.self, forKey: .roomCode),
                playerId: try c.decode(String.self, forKey: .playerId),
                playerToken: try c.decode(String.self, forKey: .playerToken),
                lobby: try c.decode(RoomLobbyState.self, forKey: .lobby),
                game: try c.decodeIfPresent(ClientGameView.self, forKey: .game)
            )
        case "lobby_state":
            self = .lobbyState(lobby: try c.decode(RoomLobbyState.self, forKey: .lobby))
        case "game_state":
            self = .gameState(
                game: try c.decode(ClientGameView.self, forKey: .game),
                lobby: try c.decodeIfPresent(RoomLobbyState.self, forKey: .lobby)
            )
        case "dice_rolled":
            self = .diceRolled(
                roll: try c.decode(DiceRollEvent.self, forKey: .roll),
                producingHexIds: try c.decode([String].self, forKey: .producingHexIds)
            )
        case "chat_message":
            self = .chatMessage(message: try c.decode(ChatMessage.self, forKey: .message))
        case "room_closed":
            self = .roomClosed(reason: try c.decode(String.self, forKey: .reason))
        case "error":
            self = .error(
                code: try c.decode(String.self, forKey: .code),
                message: try c.decode(String.self, forKey: .message)
            )
        case "pong":
            self = .pong
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .type,
                in: c,
                debugDescription: "Unknown ServerMessage type: \(type)"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .roomJoined(let roomCode, let playerId, let playerToken, let lobby, let game):
            try c.encode("room_joined", forKey: .type)
            try c.encode(roomCode, forKey: .roomCode)
            try c.encode(playerId, forKey: .playerId)
            try c.encode(playerToken, forKey: .playerToken)
            try c.encode(lobby, forKey: .lobby)
            try c.encode(game, forKey: .game)
        case .lobbyState(let lobby):
            try c.encode("lobby_state", forKey: .type)
            try c.encode(lobby, forKey: .lobby)
        case .gameState(let game, let lobby):
            try c.encode("game_state", forKey: .type)
            try c.encode(game, forKey: .game)
            try c.encodeIfPresent(lobby, forKey: .lobby)
        case .diceRolled(let roll, let producingHexIds):
            try c.encode("dice_rolled", forKey: .type)
            try c.encode(roll, forKey: .roll)
            try c.encode(producingHexIds, forKey: .producingHexIds)
        case .chatMessage(let message):
            try c.encode("chat_message", forKey: .type)
            try c.encode(message, forKey: .message)
        case .roomClosed(let reason):
            try c.encode("room_closed", forKey: .type)
            try c.encode(reason, forKey: .reason)
        case .error(let code, let message):
            try c.encode("error", forKey: .type)
            try c.encode(code, forKey: .code)
            try c.encode(message, forKey: .message)
        case .pong:
            try c.encode("pong", forKey: .type)
        }
    }
}

// ============================================================================
// 7. Visual FX Event Payloads (Shared by Metal BoardView & SwiftUI HUD)
// ============================================================================

public struct TradeFxTrigger: Codable, Hashable, Sendable {
    public let harborId: String?
    public let playerId: String
    public let give: ResourceType
    public let receive: ResourceType
    public let seq: Int

    public init(harborId: String? = nil, playerId: String, give: ResourceType, receive: ResourceType, seq: Int) {
        self.harborId = harborId
        self.playerId = playerId
        self.give = give
        self.receive = receive
        self.seq = seq
    }
}

public struct ProductionBurstEvent: Codable, Hashable, Sendable {
    public let hexIds: [String]
    public let seq: Int

    public init(hexIds: [String], seq: Int) {
        self.hexIds = hexIds
        self.seq = seq
    }
}
