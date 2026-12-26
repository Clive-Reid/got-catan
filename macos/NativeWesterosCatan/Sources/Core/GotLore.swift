import Foundation

// ============================================================================
// Game of Thrones Lore Catalog: 37 Unique Scenes, 8 Great Houses, 9 Ports,
// The Night King, Dev Cards, VP Relics, Building Costs & 30 Watercolor Cards
// ============================================================================

public struct ResourceLore: Codable, Hashable, Sendable, Identifiable {
    public let id: ResourceType
    public let nameZh: String
    public let shortNameZh: String
    public let nameEn: String
    public let catanNameEn: String
    public let terrain: TerrainType
    public let colorHex: String
    public let accentHex: String
    public let descriptionZh: String
    public let descriptionEn: String
}

public struct TerrainLore: Codable, Hashable, Sendable, Identifiable {
    public let id: TerrainType
    public let nameZh: String
    public let nameEn: String
    public let resource: ResourceType?
    public let tileCount: Int
    public let colorHex: String
}

public struct SceneLore: Codable, Hashable, Sendable, Identifiable {
    public let id: SceneId
    public let terrain: TerrainType
    public let resource: ResourceType?
    public let resourceLabelZh: String
    public let resourceLabelEn: String
    public let titleZh: String
    public let subtitleEn: String
    public let regionZh: String
    public let regionEn: String
    public let narrativeZh: String
    public let narrativeEn: String
    public let landmarksZh: [String]
    public let landmarksEn: [String]
}

public struct HouseArchitectureLore: Codable, Hashable, Sendable {
    public let roadNameZh: String
    public let roadNameEn: String
    public let roadDescZh: String
    public let settlementNameZh: String
    public let settlementNameEn: String
    public let settlementDescZh: String
    public let cityNameZh: String
    public let cityNameEn: String
    public let cityDescZh: String
}

public struct HouseLore: Codable, Hashable, Sendable, Identifiable {
    public let id: HouseId
    public let nameZh: String
    public let shortNameZh: String
    public let nameEn: String
    public let seatZh: String
    public let seatEn: String
    public let sigilZh: String
    public let sigilEn: String
    public let wordsZh: String
    public let wordsEn: String
    public let aiLordNameZh: String
    public let aiLordNameEn: String
    public let aiLordTitleZh: String
    public let primaryColor: String
    public let secondaryColor: String
    public let accentColor: String
    public let architecture: HouseArchitectureLore

    public var primaryRGB: (r: Double, g: Double, b: Double) {
        GotLore.parseHexRGB(primaryColor)
    }

    public var secondaryRGB: (r: Double, g: Double, b: Double) {
        GotLore.parseHexRGB(secondaryColor)
    }

    public var accentRGB: (r: Double, g: Double, b: Double) {
        GotLore.parseHexRGB(accentColor)
    }
}

public struct NightKingLore: Codable, Hashable, Sendable {
    public let nameZh: String
    public let titleZh: String
    public let nameEn: String
    public let subtitleEn: String
    public let narrativeZh: String
    public let narrativeEn: String
    public let mechanicsZh: String
    public let mechanicsEn: String
}

public struct PortLore: Codable, Hashable, Sendable, Identifiable {
    public let id: WesterosPortId
    public let nameZh: String
    public let nameEn: String
    public let regionZh: String
    public let defaultType: HarborType
    public let ratioLabel: String
    public let descriptionZh: String
    public let descriptionEn: String
}

public struct DevCardLore: Codable, Hashable, Sendable {
    public let type: DevCardType
    public let deckCount: Int
    public let nameZh: String
    public let nameEn: String
    public let shortDescZh: String
    public let rulesZh: String
    public let rulesEn: String
}

public struct VpCardLore: Codable, Hashable, Sendable, Identifiable {
    public let id: VpCardId
    public let nameZh: String
    public let nameEn: String
    public let descriptionZh: String
}

public struct BuildableLore: Codable, Hashable, Sendable, Identifiable {
    public let id: BuildableType
    public let nameZh: String
    public let nameEn: String
    public let vpLabelZh: String
    public let supplyLimit: Int?
    public let cost: ResourceCountMap
    public let descriptionZh: String
}

public struct SpecialAwardEntryLore: Codable, Hashable, Sendable {
    public let nameZh: String
    public let nameEn: String
    public let vp: Int
    public let minCount: Int
    public let descriptionZh: String
}

public struct SpecialAwardsLore: Codable, Hashable, Sendable {
    public let longestRoad: SpecialAwardEntryLore
    public let largestArmy: SpecialAwardEntryLore
}

public struct CardArtVariant: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    /// Bundled asset filename inside Resources/Cards/ (e.g. "res_lumber_1.jpg", "dev_knight_1.jpg")
    public let filename: String
    public let title: [LocaleId: String]
    public let shortTitle: [LocaleId: String]?

    public init(id: String, filename: String, title: [LocaleId: String], shortTitle: [LocaleId: String]? = nil) {
        self.id = id
        self.filename = filename
        self.title = title
        self.shortTitle = shortTitle
    }

    public func localizedTitle(for locale: LocaleId) -> String {
        title[locale] ?? title[.en] ?? id
    }

    public func localizedShortTitle(for locale: LocaleId) -> String {
        shortTitle?[locale] ?? shortTitle?[.en] ?? localizedTitle(for: locale)
    }
}

private struct GotLorePayload: Codable, Sendable {
    let resources: [ResourceType: ResourceLore]
    let terrains: [TerrainType: TerrainLore]
    let scenes: [SceneId: SceneLore]
    let houses: [HouseId: HouseLore]
    let nightKing: NightKingLore
    let ports: [WesterosPortId: PortLore]
    let devCards: [DevCardType: DevCardLore]
    let vpRelics: [VpCardId: VpCardLore]
    let buildables: [BuildableType: BuildableLore]
    let specialAwards: SpecialAwardsLore
    let resourceCardVariants: [ResourceType: [CardArtVariant]]
    let devCardVariants: [DevCardType: [CardArtVariant]]
}

public enum GotLore {
    private static let payload: GotLorePayload = {
        let data = Data(rawLoreJSON.utf8)
        do {
            return try JSONDecoder().decode(GotLorePayload.self, from: data)
        } catch {
            fatalError("Failed to decode embedded GotLorePayload: \(error)")
        }
    }()

    public static var resources: [ResourceType: ResourceLore] { payload.resources }
    public static var terrains: [TerrainType: TerrainLore] { payload.terrains }
    public static var scenes: [SceneId: SceneLore] { payload.scenes }
    public static var houses: [HouseId: HouseLore] { payload.houses }
    public static var nightKing: NightKingLore { payload.nightKing }
    public static var ports: [WesterosPortId: PortLore] { payload.ports }
    public static var devCards: [DevCardType: DevCardLore] { payload.devCards }
    public static var vpRelics: [VpCardId: VpCardLore] { payload.vpRelics }
    public static var buildables: [BuildableType: BuildableLore] { payload.buildables }
    public static var specialAwards: SpecialAwardsLore { payload.specialAwards }

    public static func house(_ id: HouseId) -> HouseLore {
        payload.houses[id]!
    }

    public static func scene(_ id: SceneId) -> SceneLore {
        payload.scenes[id]!
    }

    public static func port(_ id: WesterosPortId) -> PortLore {
        payload.ports[id]!
    }

    public static func resource(_ id: ResourceType) -> ResourceLore {
        payload.resources[id]!
    }

    private static let genericPortIds: [WesterosPortId] = [
        .braavosIronBank,
        .gulltownNarrowSea,
        .kingsLandingBlackwater,
        .pykeIronFleet,
    ]

    public static func portId(for type: HarborType, genericOrdinal: Int = 0) -> WesterosPortId {
        switch type {
        case .generic:
            let idx = abs(genericOrdinal) % genericPortIds.count
            return genericPortIds[idx]
        case .lumber: return .whiteHarbor
        case .wool: return .arborVintners
        case .grain: return .oldtownCitadel
        case .brick: return .sunspearPlankytown
        case .ore: return .lannisportGold
        }
    }

    public static func parseHexRGB(_ hex: String) -> (r: Double, g: Double, b: Double) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        guard cleaned.count == 6, let value = UInt64(cleaned, radix: 16) else {
            return (0.85, 0.78, 0.65)
        }
        let r = Double((value >> 16) & 0xFF) / 255.0
        let g = Double((value >> 8) & 0xFF) / 255.0
        let b = Double(value & 0xFF) / 255.0
        return (r, g, b)
    }

    fileprivate static var resourceCardVariantsPayload: [ResourceType: [CardArtVariant]] {
        payload.resourceCardVariants
    }

    fileprivate static var devCardVariantsPayload: [DevCardType: [CardArtVariant]] {
        payload.devCardVariants
    }
}

/// All 30 Non-Repeating Westeros Watercolor Card Definitions (15 Resource + 15 Development).
public enum CardArtworkCatalog {
    public static var resourceVariants: [ResourceType: [CardArtVariant]] {
        GotLore.resourceCardVariantsPayload
    }

    public static var devCardVariants: [DevCardType: [CardArtVariant]] {
        GotLore.devCardVariantsPayload
    }

    public static let vpRelicToVariantIndex: [VpCardId: Int] = [
        .harrenhalTourney: 0, // Storm's End Bastion
        .septOfBaelor: 1,     // Great Sept of Baelor
        .citadelLibrary: 2,   // Citadel & Hightower
        .ironThrone: 3,       // Red Keep Iron Throne
        .valyrianSteel: 4,    // Winterfell Godswood
    ]

    public static var all30CardVariants: [CardArtVariant] {
        let res = ResourceType.allCases.flatMap { resourceVariants[$0] ?? [] }
        let dev = DevCardType.allCases.flatMap { devCardVariants[$0] ?? [] }
        return res + dev
    }

    public static func resourceVariant(for resource: ResourceType, index: Int = 0) -> CardArtVariant {
        let list = resourceVariants[resource] ?? []
        let safeIdx = ((index % list.count) + list.count) % list.count
        return list[safeIdx]
    }

    public static func devCardVariant(
        for type: DevCardType,
        variantIndex: Int = 0,
        vpCardId: VpCardId? = nil
    ) -> CardArtVariant {
        let list = devCardVariants[type] ?? []
        if type == .victoryPoint, let vpId = vpCardId, variantIndex < 0 {
            let mapped = vpRelicToVariantIndex[vpId] ?? 0
            return list[mapped % list.count]
        }
        let safeIdx = ((variantIndex % list.count) + list.count) % list.count
        return list[safeIdx]
    }

    private static func stableHash(_ input: String) -> UInt32 {
        var h: UInt32 = 2166136261
        for unit in input.utf16 {
            h ^= UInt32(unit)
            h = h &* 16777619
        }
        return h
    }

    /// Deterministically assigns a DISTINCT watercolor variant index to each Development Card
    /// in a player's hand so identical card types never repeat their painting in hand.
    public static func assignDevCardVariantIndices(_ cards: [DevCardInstance]) -> [String: Int] {
        var result: [String: Int] = [:]
        var byType: [DevCardType: [DevCardInstance]] = [:]
        for card in cards {
            byType[card.type, default: []].append(card)
        }

        for (type, group) in byType {
            let variants = devCardVariants[type] ?? []
            guard !variants.isEmpty else { continue }
            let sorted = group.sorted { $0.id < $1.id }

            if type == .victoryPoint {
                var used: Set<Int> = []
                for card in sorted {
                    var idx: Int
                    if let vpId = card.vpCardId, let mapped = vpRelicToVariantIndex[vpId] {
                        idx = mapped
                    } else {
                        idx = Int(stableHash(card.id)) % variants.count
                    }
                    if used.contains(idx) {
                        for offset in 1..<variants.count {
                            let candidate = (idx + offset) % variants.count
                            if !used.contains(candidate) {
                                idx = candidate
                                break
                            }
                        }
                    }
                    used.insert(idx)
                    result[card.id] = idx
                }
            } else {
                let baseOffset = sorted.isEmpty ? 0 : Int(stableHash(sorted[0].id)) % variants.count
                for (rank, card) in sorted.enumerated() {
                    result[card.id] = (baseOffset + rank) % variants.count
                }
            }
        }
        return result
    }
}

private let rawLoreJSON: String = ###"""
{"resources":{"lumber":{"id":"lumber","nameZh":"北境硬木","shortNameZh":"木材","nameEn":"Northern Timber","catanNameEn":"Lumber","terrain":"forest","colorHex":"#2E6F40","accentHex":"#6EE7B7","descriptionZh":"採自狼林、御林與深林堡的堅韌鐵木與松杉，是修築王道與封地廳堂的根基。","descriptionEn":"Seasoned ironwood, pine, and oak harvested from the Wolfswood, Kingswood, and Deepwood Motte."},"wool":{"id":"wool","nameZh":"高地牧絨","shortNameZh":"羊毛","nameEn":"Highland Fleece","catanNameEn":"Wool","terrain":"pasture","colorHex":"#65A30D","accentHex":"#BEF264","descriptionZh":"來自高庭草甸、谷地高山與塔斯海崖的豐厚羊毛與織絨，供養封地與招募軍備。","descriptionEn":"Rich fleece and textiles from Highgarden meadows, the Vale pastures, Tarth, and the great steppes."},"grain":{"id":"grain","nameZh":"河灣麥糧","shortNameZh":"麥糧","nameEn":"Golden Harvest Grain","catanNameEn":"Grain","terrain":"fields","colorHex":"#D97706","accentHex":"#FDE047","descriptionZh":"金樹城、奔流城與青亭島沃土孕育的黃金小麥與大麥，足以養活王都與大軍。","descriptionEn":"Sun-ripened wheat and barley from the fertile breadbaskets of the Reach, Riverlands, and Arbor."},"brick":{"id":"brick","nameZh":"赤紅窯磚","shortNameZh":"紅磚","nameEn":"Fired Red Clay Brick","catanNameEn":"Brick","terrain":"hills","colorHex":"#C2410C","accentHex":"#FDBA74","descriptionZh":"取自多恩赤紅山脈、蘭尼斯特港磚窯與神眼湖紅土燒製的堅固城磚，鋪設大道與城垣。","descriptionEn":"Kiln-fired terracotta and red clay masonry from Prince’s Pass, Lannisport quarries, and the Gods Eye."},"ore":{"id":"ore","nameZh":"龍晶與精鐵","shortNameZh":"礦石","nameEn":"Iron, Gold & Dragonglass Ore","catanNameEn":"Ore","terrain":"mountains","colorHex":"#475569","accentHex":"#93C5FD","descriptionZh":"開採自凱岩城礦脈、龍石島火山黑曜石與明月山脈的精鐵與龍晶，鍛造宏偉主城與騎士武裝。","descriptionEn":"Deep-mined iron, gold veins, and volcanic dragonglass from Casterly Rock, Dragonstone, and the Vale."}},"terrains":{"forest":{"id":"forest","nameZh":"古木森林","nameEn":"Ancient Forests","resource":"lumber","tileCount":4,"colorHex":"#1E4D2B"},"pasture":{"id":"pasture","nameZh":"豐饒牧原","nameEn":"Verdant Pastures","resource":"wool","tileCount":4,"colorHex":"#4D7C0F"},"fields":{"id":"fields","nameZh":"黃金麥田","nameEn":"Golden Fields","resource":"grain","tileCount":4,"colorHex":"#CA8A04"},"hills":{"id":"hills","nameZh":"赤土丘陵","nameEn":"Red Clay Hills","resource":"brick","tileCount":3,"colorHex":"#9A3412"},"mountains":{"id":"mountains","nameZh":"險峻礦山","nameEn":"Ore Mountains","resource":"ore","tileCount":3,"colorHex":"#334155"},"desert":{"id":"desert","nameZh":"永冬荒原","nameEn":"Frozen Wastes","resource":null,"tileCount":1,"colorHex":"#67E8F9"}},"scenes":{"wolfswood_godswood":{"id":"wolfswood_godswood","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 北境硬木","resourceLabelEn":"Lumber · Northern Timber","titleZh":"狼林神木林","subtitleEn":"The Wolfswood & Godswood","regionZh":"北境 · 臨冬城外","regionEn":"The North · Outside Winterfell","narrativeZh":"千年蒼白魚梁木佇立於黑曜石般靜謐的寒潭之畔，五指赤葉隨北風低語，見證先民與舊神的不朽盟約。","narrativeEn":"An ancient bone-white Weirwood heart tree watches over a dark mirror pool amid dense northern pines and granite.","landmarksZh":["刻有泣血人臉的蒼白魚梁木心樹與赤紅樹冠","黑曜石鏡面神木寒潭","北境花崗巨岩與蒼鬱冷杉林"],"landmarksEn":["Carved bone-white Weirwood heart tree with crimson five-pointed canopy","Reflective dark Godswood pool","Northern granite boulders & dense dark pines"]},"haunted_forest":{"id":"haunted_forest","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 塞外鐵杉","resourceLabelEn":"Lumber · Sentinel Pine","titleZh":"鬼影森林與先民拳峰","subtitleEn":"The Haunted Forest & Fist of the First Men","regionZh":"絕境長城以北 · 塞外","regionEn":"Beyond the Wall","narrativeZh":"覆雪哨兵松環繞著遠古先民築起的環形亂石古壘，守夜人烽火盆在凜冽寒霧中閃爍微光。","narrativeEn":"Snow-draped sentinel pines encircle the ancient ringfort of the Fist of the First Men and a blazing Night’s Watch brazier.","landmarksZh":["先民拳峰遠古環形石牆古壘","守夜人中央青銅烽火盆","覆雪哨兵松與冰藍凍岩"],"landmarksEn":["Ancient circular stone ringwall of the Fist of the First Men","Central Night’s Watch watchfire brazier","Snow-laden sentinel pines & frost boulders"]},"kingswood_hunt":{"id":"kingswood_hunt","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 御林橡木","resourceLabelEn":"Lumber · Royal Oak","titleZh":"御林皇家獵場","subtitleEn":"The Kingswood Royal Hunt","regionZh":"王領 · 黑水河南岸","regionEn":"The Crownlands · South of the Blackwater","narrativeZh":"金秋橡木林間豎立著紅金相間的王室狩獵御帳，林間清溪潺潺流過覆滿青苔的巨木。","narrativeEn":"Golden autumn oaks canopy a crimson-and-gold royal hunting pavilion pitched beside a clear woodland brook.","landmarksZh":["紅金條紋王室狩獵御帳與飄揚旌旗","金秋橡木與紅褐色闊葉林","林間清溪與覆苔倒木"],"landmarksEn":["Crimson-and-gold striped royal hunting pavilion with pennant","Autumn golden & russet oak canopy","Woodland brook & moss-covered fallen logs"]},"deepwood_motte":{"id":"deepwood_motte","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 深林圓木","resourceLabelEn":"Lumber · Deepwood Cedar","titleZh":"深林堡木造山城","subtitleEn":"Deepwood Motte Timber Stronghold","regionZh":"北境西岸 · 葛洛佛家族領地","regionEn":"Western North · Seat of House Glover","narrativeZh":"高聳土丘之上矗立著傳統北境原木柵牆與方形木造瞭望塔，四周被濃密翠綠的雪松與冷杉簇擁。","narrativeEn":"House Glover’s timber palisade and square wooden watchtower crown a wooded earthen hill overlooking emerald cedars.","landmarksZh":["夯土山丘上的北境原木柵牆與木造瞭望塔","濃密翠綠的雪松與冷杉林群","蜿蜒林間伐木小徑"],"landmarksEn":["Earthen motte crowned by timber palisade & square wooden watchtower","Dense emerald cedar and fir cluster","Winding forest logging trail"]},"dothraki_sea":{"id":"dothraki_sea","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 草原牧群","resourceLabelEn":"Wool · Steppe Herds","titleZh":"多斯拉克草海與雙馬門","subtitleEn":"The Dothraki Sea & Horse Gate","regionZh":"厄斯索斯內陸 · 維斯·多斯拉克","regionEn":"Central Essos · Vaes Dothrak","narrativeZh":"兩尊躍起的青銅駿馬巨像在聖城入口凌空相迎，無垠金綠草原上點綴著圓頂氈帳與馳騁牧群。","narrativeEn":"Twin rearing bronze stallions arch over the road into Vaes Dothrak amid sweeping golden-olive steppes and yurts.","landmarksZh":["維斯·多斯拉克凌空對躍的雙駿青銅巨門","金綠交織的無垠草原丘陵與圓頂氈帳","自由放牧的草原駿馬與畜群"],"landmarksEn":["Twin rearing cast-bronze horse statues of the Horse Gate","Sweeping golden-olive steppe mounds & woven domed yurts","Grazing steppe horses & herds"]},"highgarden_meadows":{"id":"highgarden_meadows","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 河灣細絨","resourceLabelEn":"Wool · Reach Fleece","titleZh":"高庭玫瑰迷宮牧場","subtitleEn":"Highgarden Rose-Labyrinth Meadows","regionZh":"河灣地 · 曼德河畔","regionEn":"The Reach · Along the Mander","narrativeZh":"潔白大理石八角涼亭坐落於同心圓綠籬迷宮中央，金花果樹與如茵碧草間綿羊成群。","narrativeEn":"A white-marble octagonal rose pavilion sits within concentric hedge-labyrinth rings surrounded by grazing sheep.","landmarksZh":["白色大理石八角玫瑰涼亭與同心綠籬迷宮","碧綠起伏草甸與盛開金花果樹","潔白綿羊牧群"],"landmarksEn":["White marble octagonal rose pavilion & concentric hedge labyrinth","Rolling emerald meadows & golden-blossom trees","Flock of grazing white sheep"]},"vale_alyssas_tears":{"id":"vale_alyssas_tears","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 高山厚絨","resourceLabelEn":"Wool · Alpine Fleece","titleZh":"谷地艾麗莎之淚高山牧場","subtitleEn":"Vale Pastures & Alyssa's Tears","regionZh":"艾林谷 · 巨人之槍西麓","regionEn":"The Vale of Arryn · Slopes of Giant’s Lance","narrativeZh":"銀白飛瀑自峭壁傾瀉化作漫天水霧，高山碧草間築有乾砌石羊圈與艾林獵鷹石柱。","narrativeEn":"A silver cliffside waterfall cascades into mist beside an alpine sheep corral and a pale stone falcon pillar.","landmarksZh":["峭壁飛流化霧的「艾麗莎之淚」銀白瀑布","高山乾砌石羊圈與山地綿羊群","艾林家族蒼白獵鷹瞭望石柱"],"landmarksEn":["Cliffside silver waterfall & mist basin of Alyssa’s Tears","Dry-stone alpine sheep corral & mountain flock","Pale stone Arryn falcon watch-pillar"]},"tarth_sapphire_downs":{"id":"tarth_sapphire_downs","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 海島綿絨","resourceLabelEn":"Wool · Island Fleece","titleZh":"塔斯藍寶石島海崖牧原","subtitleEn":"Sapphire Downs of Tarth","regionZh":"風暴地東岸 · 狹海明珠","regionEn":"The Stormlands · Narrow Sea","narrativeZh":"潔白白堊海崖俯瞰澄澈如藍寶石的海灣，板岩屋頂牧羊石屋與迎風海松守望著海岸羊群。","narrativeEn":"White chalk bluffs meet a sapphire-turquoise cove beneath a slate-roofed shepherd cottage and coastal sheep.","landmarksZh":["白堊海岸峭壁與澄澈藍寶石海灣","板岩斜頂牧羊人石屋與海風松","海崖高地綿羊群"],"landmarksEn":["White chalk coastal bluff & sapphire-turquoise cove inlet","Slate-roofed stone shepherd cottage & wind-sculpted coastal pines","Highland coastal sheep flock"]},"reach_goldengrove":{"id":"reach_goldengrove","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 金樹小麥","resourceLabelEn":"Grain · Goldengrove Wheat","titleZh":"金樹城風車麥海","subtitleEn":"Goldengrove Windmills of the Reach","regionZh":"河灣地北境 · 羅宛家族領地","regionEn":"Northern Reach · Seat of House Rowan","narrativeZh":"層層金色麥浪隨風起伏，石木結構的中世紀風車緩緩轉動木格風帆，旁立圓形石造穀倉與草捆。","narrativeEn":"Rows of golden wheat surround a medieval stone-and-timber windmill with rotating lattice sails and a stone grain silo.","landmarksZh":["格柵風帆隨風旋轉的石木風車與圓形石穀倉","整齊雕刻的黃金小麥田壟","豐收乾草捆堆"],"landmarksEn":["Stone-and-timber medieval windmill with rotating lattice sails & grain silo","Sculpted rows of golden wheat","Stacked harvest hay bales"]},"riverrun_watermills":{"id":"riverrun_watermills","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 三叉戟大麥","resourceLabelEn":"Grain · Trident Barley","titleZh":"奔流城三叉戟水車農莊","subtitleEn":"Riverrun Trident Watermills","regionZh":"河間地 · 紅叉河與騰石河交匯","regionEn":"The Riverlands · Forks of the Trident","narrativeZh":"湛藍河道在紅砂岩三角水閘堡壘前分流，巨大木製水車日夜旋轉，灌溉兩岸豐茂的金黃大麥。","narrativeEn":"Forked sapphire river channels meet at a red-sandstone triangular bastion with turning wooden waterwheels.","landmarksZh":["紅砂岩三角水閘堡壘與拱橋","隨急流轉動的木造大水車與雙岔藍河","河岸灌溉金黃大麥田帶"],"landmarksEn":["Red-sandstone triangular sluice bastion & bridge","Turning wooden waterwheels along forked sapphire river channels","Irrigated golden barley strips"]},"arbor_terraces":{"id":"arbor_terraces","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 青亭陽光穀物","resourceLabelEn":"Grain · Arbor Estate Harvest","titleZh":"青亭島陽光梯田莊園","subtitleEn":"Sunlit Terraces of the Arbor","regionZh":"河灣地西南外海 · 雷德溫家族領地","regionEn":"Southwest Reach · Seat of House Redwyne","narrativeZh":"暖白石灰岩莊園俯瞰層層疊疊的地中海式陽光石砌梯田，金色麥穗與翠綠葡萄藤架交相輝映。","narrativeEn":"Multi-tiered sunny limestone terraces alternate golden grain and trellised vineyards below a cream-stone Arbor villa.","landmarksZh":["多層石砌陽光梯田（金麥與翠綠藤架交錯）","青亭島暖白石灰岩莊園別墅","修長柏樹列"],"landmarksEn":["Multi-tiered stone terraces alternating golden grain & green vineyard rows","Warm cream-limestone Arbor estate villa","Slender Mediterranean cypress trees"]},"blackwater_granaries":{"id":"blackwater_granaries","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 王室黑麥","resourceLabelEn":"Grain · Royal Tithe Grain","titleZh":"黑水河王室什一穀倉","subtitleEn":"Blackwater Royal Tithe Granaries","regionZh":"王領 · 玫瑰大道沿線","regionEn":"The Crownlands · Along the Roseroad","narrativeZh":"高聳陡斜屋頂的王室木構什一稅大穀倉前停靠著滿載糧袋的木輪馬車，綠籬環繞著井然有序的麥田。","narrativeEn":"A high-pitched timber-framed Royal Tithe Barn stands beside hedged wheat plots, a stone well, and a loaded harvest wagon.","landmarksZh":["陡斜屋頂的王室木構什一稅大穀倉","滿載麻布糧袋的木製運糧車與石井","綠籬圍繞的整齊黑麥與小麥田"],"landmarksEn":["High-pitched timber-framed Royal Tithe Barn","Wooden harvest wagon, plump grain sacks & courtyard stone well","Neat hedged rye and wheat plots"]},"dorne_princes_pass":{"id":"dorne_princes_pass","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 多恩赤砂磚","resourceLabelEn":"Brick · Dornish Terracotta","titleZh":"多恩親王隘口紅砂峽谷","subtitleEn":"Prince's Pass of the Red Mountains","regionZh":"多恩 · 赤紅山脈關隘","regionEn":"Dorne · Red Mountains","narrativeZh":"層疊赤陶與鐵鏽紅砂岩台地夾峙著蜿蜒峽谷通道，多恩洋蔥金頂瞭望塔與綠洲棕櫚守衛著南境門戶。","narrativeEn":"Layered terracotta sandstone mesas frame a canyon pass guarded by an onion-domed Dornish watchtower and oasis palms.","landmarksZh":["金尖洋蔥圓頂的多恩砂岩瞭望塔","層疊赤紅砂岩台地與蜿蜒峽谷關道","綠洲棕櫚樹叢與日曬紅磚垛"],"landmarksEn":["Dornish onion-domed sandstone watchtower with gilded spire","Layered terracotta & rust-red sandstone mesas framing a canyon pass","Oasis palm cluster & sun-baked brick stacks"]},"lannisport_kilns":{"id":"lannisport_kilns","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 西境窯燒磚","resourceLabelEn":"Brick · Lannisport Kiln Brick","titleZh":"蘭尼斯特港蜂巢磚窯場","subtitleEn":"Lannisport Clay Quarries & Brick Kilns","regionZh":"西境海岸 · 蘭尼斯特港郊外","regionEn":"The Westerlands Coast · Outside Lannisport","narrativeZh":"階梯狀赭紅黏土採掘場中央矗立著兩座爐口透出暖紅火光的蜂巢磚窯，木構起重架旁整齊碼放著赤紅城磚。","narrativeEn":"Stepped ochre-red clay quarries feed twin glowing beehive brick kilns beside a timber derrick crane and brick pallets.","landmarksZh":["爐口閃耀暖紅炭火的雙座蜂巢磚窯","階梯狀赭紅黏土採石場與 A 字木構起重架","整齊碼放的赤紅窯磚托盤"],"landmarksEn":["Twin beehive brick kilns with warm glowing ember mouths","Stepped ochre-red clay quarry amphitheater & timber A-frame crane derrick","Neat pallets of fired red clay bricks"]},"harrenhal_godseye":{"id":"harrenhal_godseye","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 神眼湖紅土磚","resourceLabelEn":"Brick · Gods Eye Clay Brick","titleZh":"赫倫堡焦熔殘塔與神眼湖","subtitleEn":"Ruins of Harrenhal & the Gods Eye","regionZh":"河間地 · 神眼湖北岸","regionEn":"The Riverlands · North Shore of the Gods Eye","narrativeZh":"曾遭黑死神龍焰焚燒的巨型黑岩殘塔如融燭般垂落於赤紅黏土崖上，腳下神眼湖蘆葦灣波光粼粼。","narrativeEn":"Colossal blackened towers melted like candle wax by dragonfire loom atop rust-red clay bluffs beside the Gods Eye lake.","landmarksZh":["如蠟燭般焦黑垂融的赫倫堡巨型殘塔群","神眼湖波光蘆葦水灣","赤紅黏土斷崖與採泥磚坑"],"landmarksEn":["Dragonfire-melted blackened colossal ruined towers of Harrenhal","Glimmering Gods Eye reed-lined cove","Rust-red clay bluffs & brick pits"]},"casterly_rock_mines":{"id":"casterly_rock_mines","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 凱岩金鐵礦","resourceLabelEn":"Ore · Casterly Gold & Iron","titleZh":"凱岩城獅口金鐵礦脈","subtitleEn":"Golden & Iron Mines of Casterly Rock","regionZh":"西境 · 日落海峭壁","regionEn":"The Westerlands · Sunset Sea Cliffs","narrativeZh":"巍峨淡金石灰岩峭壁如雄獅昂首，獅口坑道內鐵軌延伸、礦車滿載閃耀金鐵晶石，崖頂高聳蘭尼斯特尖塔。","narrativeEn":"A soaring pale-gold limestone promontory houses the glowing Lion’s Mouth mine portal, iron ore rails, and cliff-top keep.","landmarksZh":["淡金石灰岩「獅口」峭壁與發光礦坑木門","延伸出坑道的鐵軌、礦車與閃耀金鐵晶脈","崖頂蘭尼斯特堡壘高塔"],"landmarksEn":["Soaring pale-gold limestone Lion’s Mouth cliff & glowing mine entrance","Iron rail tracks, ore cart & glinting gold/iron crystal veins","Cliff-top Lannister keep spire"]},"dragonstone_obsidian":{"id":"dragonstone_obsidian","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 龍山黑曜石","resourceLabelEn":"Ore · Dragonglass Obsidian","titleZh":"龍石島龍山黑曜石礦","subtitleEn":"Dragonmount Obsidian Peaks","regionZh":"黑水灣 · 龍石島火山","regionEn":"Blackwater Bay · Dragonstone","narrativeZh":"漆黑嶙峋的龍山玄武岩火山峰裂開橘紅熔岩縫隙，半透明黑曜石（龍晶）鋒芒簇擁著蜿蜒石階。","narrativeEn":"Jagged black basalt peaks of Dragonmount glow with magma fissures and clusters of glossy translucent dragonglass shards.","landmarksZh":["滲出橘紅熔岩微光的龍山漆黑玄武岩主峰","晶瑩銳利的黑曜石（龍晶）結晶簇","盤山古老石階"],"landmarksEn":["Jagged volcanic basalt peak of Dragonmount with glowing magma fissures","Clusters of glossy black translucent dragonglass crystal shards","Serpentine carved stone stair"]},"eyrie_giants_lance":{"id":"eyrie_giants_lance","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 明月山精鐵","resourceLabelEn":"Ore · Vale Mountain Iron","titleZh":"鷹巢城與巨人之槍絕峰","subtitleEn":"The Eyrie & Giant's Lance","regionZh":"艾林谷 · 明月山脈最高峰","regionEn":"The Vale · Mountains of the Moon","narrativeZh":"覆雪青灰岩針峰直刺雲霄，純白大理石雕琢的鷹巢城雙塔高懸絕頂，以纖巧石拱天橋凌空相連。","narrativeEn":"Towering snow-capped slate needle peaks lift gleaming white-marble Eyrie towers linked by an arched sky-bridge above iron seams.","landmarksZh":["直入雲霄的巨人之槍覆雪岩峰與裸露精鐵礦層","純白大理石鷹巢城高塔群","凌空橫跨深淵的石拱天橋"],"landmarksEn":["Snow-capped slate needle peaks of Giant’s Lance & exposed iron ore seams","Gleaming white-marble Eyrie towers","Delicate arched stone sky-bridge spanning the chasm"]},"lands_of_always_winter":{"id":"lands_of_always_winter","terrain":"desert","resource":null,"resourceLabelZh":"荒蕪永冬 · 無資源產出","resourceLabelEn":"Frozen Waste · No Resource Yield","titleZh":"永冬之地異鬼冰晶祭壇","subtitleEn":"Lands of Always Winter","regionZh":"極北未知冰原 · 夜王王域","regionEn":"Far North Beyond the Wall","narrativeZh":"寸草不生的幽藍冰川荒原上，七座半透明寒冰巨石呈異鬼神秘螺旋陣列環繞著枯死冰封的魚梁木殘根，夜王自此啟程。","narrativeEn":"Seven jagged translucent cyan ice monoliths spiral around a frozen dead Weirwood stump across a barren glacial waste.","landmarksZh":["排列成異鬼螺旋圖騰的七座半透明青藍冰晶巨石","冰封枯死的遠古魚梁木殘樁","幽暗霜霧與裂紋冰川底座"],"landmarksEn":["Seven jagged translucent cyan ice monoliths in the White Walker spiral","Frozen dead Weirwood stump at the altar center","Glacial pale-ice & dark-frost waste"]},"rainwood_stormlands":{"id":"rainwood_stormlands","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 雨林古橡","resourceLabelEn":"Lumber · Rainwood Oak & Cypress","titleZh":"風暴地雨林古哨塔","subtitleEn":"The Rainwood of the Stormlands","regionZh":"風暴地東北部 · 破船灣南岸","regionEn":"Northeastern Stormlands · South of Shipbreaker Bay","narrativeZh":"終年海霧與風雨滋養的蒼翠古橡與覆苔柏木林深處，濕潤板岩古哨塔亮起暖珀色風燈。","narrativeEn":"Misty storm-bent ancient oaks and moss-draped cypresses surround a rain-slicked slate watchtower glowing with amber lanterns.","landmarksZh":["海風吹拂的覆苔古橡與雨林柏木群","濕潤青灰板岩古瞭望塔遺跡","迷霧林徑中的暖琥珀色防風燈籠"],"landmarksEn":["Storm-bent ancient oaks & moss-draped cypresses","Rain-slicked slate watchtower ruin","Warm amber storm lanterns along the misty trail"]},"whispering_wood":{"id":"whispering_wood","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 河間白樺與松木","resourceLabelEn":"Lumber · Silver Birch & Pine","titleZh":"囁語森林伏擊溪谷","subtitleEn":"The Whispering Wood","regionZh":"河間地 · 奔流城西北山谷","regionEn":"The Riverlands · Northwest of Riverrun","narrativeZh":"銀白樺木與蒼松掩映的幽深溪谷中清流奔湧，少狼主伏擊雄獅大軍的北境戰旗在林影間若隱若現。","narrativeEn":"A steep wooded ravine where a rushing silver stream winds beneath silver birches, dark pines, and hidden Stark ambush banners.","landmarksZh":["陡峭林谷間奔流不息的銀白山溪","密布的白樺與深綠松林樹冠","林間隱蔽的史塔克奔狼伏擊戰旗與鹿砦"],"landmarksEn":["Steep wooded ravine with rushing silver stream","Dense silver-birch & northern pine canopy","Concealed Stark direwolf ambush banners"]},"isle_of_faces":{"id":"isle_of_faces","terrain":"forest","resource":"lumber","resourceLabelZh":"木材 · 聖嶼靈木","resourceLabelEn":"Lumber · Sacred Weirwood Grove","titleZh":"千面嶼舊神聖林","subtitleEn":"The Isle of Faces","regionZh":"河間地 · 神眼湖中央聖島","regionEn":"The Riverlands · Center of the Gods Eye","narrativeZh":"碧藍神眼湖環抱的神秘孤島上，成圈刻有古老面孔的潔白魚梁木赤葉如火，守護先民與森林之子的千古盟誓。","narrativeEn":"Encircled by the tranquil waters of the Gods Eye, a sacred ring of carved bone-white Weirwoods blazes with crimson leaves.","landmarksZh":["環列成陣的多株刻臉潔白魚梁木聖林","神眼湖澄澈環島碧水與薄霧","森林之子遠古盟約石碑"],"landmarksEn":["Sacred ring of multiple carved bone-white Weirwood trees","Tranquil Gods Eye waters encircling the island","Ancient Pact standing stones"]},"bear_island_moors":{"id":"bear_island_moors","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 北境長毛絨","resourceLabelEn":"Wool · Northern Highland Fleece","titleZh":"熊島石楠苔原牧場","subtitleEn":"Moors of Bear Island","regionZh":"北境冰灣 · 莫爾蒙家族領地","regionEn":"Bay of Ice · Seat of House Mormont","narrativeZh":"蒼翠石楠苔原之上矗立著雕有黑熊門楣的圓木長廳，耐寒厚毛北境羊群在海風草坡間悠然覓食。","narrativeEn":"Rugged heather-green moors surround House Mormont’s timber longhall with its carved bear gate and shaggy highland flock.","landmarksZh":["雕有咆哮黑熊門徽的莫爾蒙圓木長廳","蒼翠起伏的北境石楠苔原草坡","耐寒厚毛高地綿羊群"],"landmarksEn":["Mormont log longhall with carved bear-crest gate","Rugged northern heather-green moors","Shaggy northern highland sheep flock"]},"horn_hill_downs":{"id":"horn_hill_downs","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 角陵細絨","resourceLabelEn":"Wool · Horn Hill Downs Wool","titleZh":"角陵獵手碧茵牧原","subtitleEn":"Horn Hill Downs","regionZh":"河灣地南麓 · 塔利家族領地","regionEn":"Dornish Marches of the Reach · Seat of House Tarly","narrativeZh":"層疊翠綠丘陵間坐落著雅緻石造莊園露台與獵手涼亭，成群潔白綿羊點綴於豐美牧場之上。","narrativeEn":"Terraced emerald downs of the Reach feature a noble stone balustrade, Huntsman pavilion, and grazing white sheep.","landmarksZh":["塔利家族石造莊園雕花露台與獵手華蓋亭","層次分明的翠綠河灣牧草丘陵","成群潔白良種綿羊"],"landmarksEn":["Noble stone manor balustrade & Huntsman pavilion","Terraced emerald Reach downs","Flock of white grazing sheep"]},"lhazar_lamb_valleys":{"id":"lhazar_lamb_valleys","terrain":"pasture","resource":"wool","resourceLabelZh":"羊毛 · 拉札林羔羊毛","resourceLabelEn":"Wool · Lhazareen Lambswool","titleZh":"拉札林陽光牧羊谷","subtitleEn":"Shepherd Valleys of Lhazar","regionZh":"厄斯索斯南方 · 羊人之地","regionEn":"Southern Essos · Lands of the Lamb Men","narrativeZh":"溫暖金綠河谷間散落著粉白泥磚圓頂牧舍與木柵羊欄，「羊人」悉心照料著厄斯索斯最豐盛的綿羊牧群。","narrativeEn":"Warm sunlit golden-green valleys dotted with whitewashed mud-brick shepherd domes, wooden corrals, and dense flocks.","landmarksZh":["粉白與赭土交錯的泥磚圓頂牧人村舍","原木圍欄羊圈與密集潔白羊群","金綠交織的溫暖河谷牧草地"],"landmarksEn":["Mud-brick & whitewashed shepherd domes","Wooden corrals & dense Lhazareen sheep flocks","Warm golden-green sunlit pasture valley"]},"tumbleton_market":{"id":"tumbleton_market","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 曼德河集市糧產","resourceLabelEn":"Grain · Tumbleton Market Grain","titleZh":"騰石鎮集市豐收麥田","subtitleEn":"Tumbleton Market & Wheatfields","regionZh":"河灣地東北重鎮 · 曼德河源頭","regionEn":"Northeastern Reach · Headwaters of the Mander","narrativeZh":"金黃麥田毗鄰繁華的河畔商貿集市，五彩中世紀商帳、木造河埠碼頭與運糧馬車絡繹不絕。","narrativeEn":"Golden wheat strips border colorful medieval market pavilions, a bustling river dock, and laden grain carts.","landmarksZh":["色彩鮮明的中世紀集市商帳與旗幟","曼德河木造裝卸小碼頭與運糧馬車","飽滿金黃的河灣小麥田壟"],"landmarksEn":["Colorful medieval market & tourney pavilions","River dock & laden wooden grain carts","Ripe golden wheat strips"]},"castle_darry_plowlands":{"id":"castle_darry_plowlands","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 戴瑞沃土小麥","resourceLabelEn":"Grain · Darry Heartland Wheat","titleZh":"戴瑞城農夫沃土莊園","subtitleEn":"Plowlands of Castle Darry","regionZh":"河間地東境 · 國王大道沿線","regionEn":"Eastern Riverlands · Along the Kingsroad","narrativeZh":"深褐肥沃犁溝與成熟金麥交錯延伸，紅磚農夫方塔守望著耕牛與高聳草垛。","narrativeEn":"Furrowed rich loam and ripe golden grain surround House Darry’s red-brick plowman keep, oxen, and stacked hayricks.","landmarksZh":["戴瑞家族紅磚農夫方塔堡壘","深褐肥沃犁溝與金黃成熟麥浪","耕作役牛與圓錐乾草垛"],"landmarksEn":["Red-brick plowman keep tower of House Darry","Furrowed rich loam & ripe golden grain rows","Plow oxen & tall conical hayricks"]},"pentos_velvet_estates":{"id":"pentos_velvet_estates","terrain":"fields","resource":"grain","resourceLabelZh":"麥糧 · 潘托斯莊園穀物","resourceLabelEn":"Grain · Pentoshi Estate Grain","titleZh":"潘托斯總督陽光農莊","subtitleEn":"Sunlit Estates of Pentos","regionZh":"狹海東岸 · 自由貿易城邦潘托斯","regionEn":"Western Essos · Free City of Pentos","narrativeZh":"暖白牆垣與赤陶瓦頂的總督莊園設有大理石拱廊中庭，外圍環繞著金黃麥田與修長橄欖柏木大道。","narrativeEn":"A cream-and-terracotta Free Cities villa with marble colonnades overlooks golden grain fields and cypress avenues.","landmarksZh":["赤陶瓦頂與大理石拱廊的潘托斯貴族莊園","陽光普照的黃金麥田區塊","修長絲柏與橄欖樹林蔭道"],"landmarksEn":["Cream-and-terracotta Free Cities villa & marble colonnade","Sun-drenched golden grain fields","Olive & Mediterranean cypress avenues"]},"sunspear_water_gardens":{"id":"sunspear_water_gardens","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 多恩琉璃釉磚","resourceLabelEn":"Brick · Dornish Glazed Terracotta","titleZh":"陽戟城流水花園赤陶宮","subtitleEn":"Sunspear & the Water Gardens","regionZh":"多恩東南海岸 · 馬泰爾夏宮","regionEn":"Southeastern Dorne · Seat of House Martell","narrativeZh":"窯燒釉面赤陶穹頂與砂岩連拱倒映在碧綠大理石清池之中，熱帶棕櫚簇擁著多恩精緻磚石工藝。","narrativeEn":"Kiln-glazed terracotta Dornish domes and sandstone arches shimmer across turquoise marble reflection pools and palms.","landmarksZh":["窯燒釉面赤陶圓頂宮閣與雕花砂岩拱廊","澄澈碧綠的大理石倒影水池","海濱棕櫚樹叢與彩陶磚階"],"landmarksEn":["Kiln-glazed terracotta Dornish domes & sandstone arches","Turquoise marble reflection pools","Coastal palm groves & tiled courtyards"]},"astapor_red_pyramids":{"id":"astapor_red_pyramids","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 阿斯塔波赤紅階磚","resourceLabelEn":"Brick · Astapori Crimson Brick","titleZh":"阿斯塔波紅磚階梯金字塔","subtitleEn":"Red Brick Pyramids of Astapor","regionZh":"奴隸灣南岸 · 紅磚之城","regionEn":"Slaver’s Bay · The Red City of Astapor","narrativeZh":"完全由千萬塊赤紅窯磚堆砌的宏偉階梯金字塔拔地而起，青銅鷹身女妖雕像俯瞰著紅磚廣場。","narrativeEn":"A monumental stepped crimson-brick ziggurat pyramid rises behind a cast-bronze harpy crest and brick-paved plaza.","landmarksZh":["層層內收的赤紅磚砌階梯金字塔","展翅青銅鷹身女妖巨像","紅磚鋪砌的列陣廣場與磚窯煙囪"],"landmarksEn":["Monumental stepped crimson-brick ziggurat pyramid","Cast-bronze Harpy statue crest","Red-brick paved plaza & kiln stacks"]},"meereen_great_pyramid":{"id":"meereen_great_pyramid","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 彌林彩陶磚","resourceLabelEn":"Brick · Meereenese Fired Clay","titleZh":"彌林大金字塔彩陶丘陵","subtitleEn":"Great Pyramid of Meereen","regionZh":"奴隸灣北端 · 斯卡札丹河口","regionEn":"Northern Slaver’s Bay · Mouth of the Skahazadhan","narrativeZh":"赭黃與赤陶彩磚交織的摩天大金字塔屹立於紅土斷崖之上，俯瞰層疊磚窯與河口紅泥台地。","narrativeEn":"A soaring multi-tiered ochre-and-terracotta Great Pyramid crowns red clay bluffs overlooking active brick kilns.","landmarksZh":["高聳入雲的多層赭紅彩陶大金字塔","紅土斷崖下的拱形磚窯群","彩色釉磚露台與烽火塔頂"],"landmarksEn":["Soaring multi-tiered ochre-and-terracotta Great Pyramid","Red clay bluffs & arched brick kilns","Glazed-brick terraces & summit brazier spire"]},"red_keep_crimson_cliffs":{"id":"red_keep_crimson_cliffs","terrain":"hills","resource":"brick","resourceLabelZh":"紅磚 · 君臨赤紅城磚","resourceLabelEn":"Brick · Pale-Red Keep Masonry","titleZh":"君臨紅堡赤岩海崖","subtitleEn":"Crimson Cliffs of the Red Keep","regionZh":"王領首都 · 伊耿高丘東崖","regionEn":"King’s Landing · Aegon’s High Hill","narrativeZh":"鐵鏽紅海岸岩崖之上矗立著梅葛樓淡紅磚石城垣與圓筒角塔，俯瞰黑水灣洶湧波濤。","narrativeEn":"Rust-red coastal bluffs are crowned by pale-red brick curtain walls and drum towers of Maegor’s Holdfast.","landmarksZh":["淡紅城磚砌築的紅堡圓筒塔樓與雉堞城垣","伊耿高丘鐵鏽紅海岸斷崖","皇家修城紅磚工坊與起重吊臂"],"landmarksEn":["Pale-red brick curtain walls & drum towers of the Red Keep","Rust-red coastal bluffs of Aegon’s High Hill","Royal masonry brickworks"]},"the_wall_castle_black":{"id":"the_wall_castle_black","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 北境寒鐵礦","resourceLabelEn":"Ore · Castle Black Forged Iron","titleZh":"絕境長城與黑城堡絞盤","subtitleEn":"The Wall & Castle Black","regionZh":"北境極北邊疆 · 守夜人總部","regionEn":"Northern Frontier · Headquarters of the Night’s Watch","narrativeZh":"橫絕天地的半透明冰藍絕境長城拔起於幽暗鐵礦岩峰之上，壁下黑城堡木石塔樓與升降絞盤吊籠清晰可見。","narrativeEn":"A sheer monumental translucent ice cliff cuts across dark iron-stone crags above Castle Black’s towers and wooden winch-cage.","landmarksZh":["晶瑩半透明冰藍絕境長城垂直冰壁","幽暗玄鐵礦岩山脊與黑城堡塔樓群","沿冰壁攀升的守夜人木造升降絞盤吊籠"],"landmarksEn":["Sheer monumental translucent pale-blue ice cliff of the Wall","Dark iron-stone crags & Castle Black towers","Ascending wooden Night’s Watch winch-cage elevator"]},"golden_tooth_mines":{"id":"golden_tooth_mines","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 金牙城黃金礦脈","resourceLabelEn":"Ore · Golden Tooth Gold & Iron","titleZh":"金牙城西境金礦山隘","subtitleEn":"The Golden Tooth Mountain Pass","regionZh":"西境東門戶 · 萊佛德家族要塞","regionEn":"Eastern Westerlands Border · Seat of House Lefford","narrativeZh":"險峻裂谷隘口由覆蓋鎏金屋頂的懸崖要塞鎮守，岩壁間裸露著璀璨耀眼的天然黃金與精鐵礦脈。","narrativeEn":"A dramatic cleft mountain pass guarded by a gilded-roof cliff fortress perched directly above gleaming gold-ore veins.","landmarksZh":["閃耀鎏金尖頂的金牙城懸崖關隘要塞","險峻山谷岩壁上裸露的璀璨黃金與鐵礦脈","木石支撐的深山採金坑道口"],"landmarksEn":["Gilded-roof cliff fortress guarding the cleft pass","Gleaming exposed gold and iron ore veins","Timber-shored mountain mine adits"]},"great_wyk_iron_crags":{"id":"great_wyk_iron_crags","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 鐵群島黑鐵礦","resourceLabelEn":"Ore · Ironborn Black Iron","titleZh":"鐵群島黑鐵岩峰與娜迦巨骨","subtitleEn":"Iron Crags & Nagga's Rib Arches","regionZh":"鐵群島聖山 · 選王會遺址","regionEn":"The Iron Islands · Sacred Hill of Nagga","narrativeZh":"富含黑鐵礦脈的嶙峋海崖之巔，遠古海龍娜迦巨大的象牙白化石肋骨如拱門般聳立於灰王大廳遺址。","narrativeEn":"Dark jagged iron-ore sea cliffs crowned by giant fossilized ivory sea-dragon rib arches of the Grey King’s Hall.","landmarksZh":["如巨型白玉拱門聳立的海龍娜迦化石肋骨群","富含黑鐵與鉛礦的嶙峋海島岩峰","選王會石階與鐵民青銅火盆"],"landmarksEn":["Giant fossilized ivory sea-dragon rib arches of Nagga’s Hill","Dark jagged iron-ore sea cliffs","Kingsmoot stone steps & iron braziers"]},"old_valyria_volcanoes":{"id":"old_valyria_volcanoes","terrain":"mountains","resource":"ore","resourceLabelZh":"礦石 · 古瓦雷利亞秘銀熔礦","resourceLabelEn":"Ore · Valyrian Volcanic Ore","titleZh":"古瓦雷利亞十四火峰遺跡","subtitleEn":"Fourteen Flames of Old Valyria","regionZh":"厄斯索斯南端 · 煙海廢墟半島","regionEn":"Valyrian Peninsula · The Smoking Sea","narrativeZh":"斷裂的古瓦雷利亞熔石高架拱橋橫跨冒煙黑曜岩火山群峰，赤金熔岩裂隙映照出神秘金屬礦藏。","narrativeEn":"Shattered Valyrian viaduct arches span smoking obsidian-and-ore volcanic peaks laced with glowing molten veins.","landmarksZh":["冒煙的十四火峰火山群與赤金熔岩裂脈","橫跨深淵的古瓦雷利亞斷裂高架石拱橋","閃耀金屬光澤的黑曜岩與秘銀礦晶"],"landmarksEn":["Smoking volcanic peaks with glowing molten veins","Shattered ancient Valyrian viaduct arches","Metallic volcanic ore & obsidian crystal clusters"]},"red_waste_vaes_tolorro":{"id":"red_waste_vaes_tolorro","terrain":"desert","resource":null,"resourceLabelZh":"荒蕪赤漠 · 無資源產出","resourceLabelEn":"Barren Red Waste · No Resource Yield","titleZh":"紅色荒原白骨之城","subtitleEn":"The Red Waste & Vaes Tolorro","regionZh":"厄斯索斯東南部 · 魁爾斯以北荒漠","regionEn":"Southeastern Essos · North of Qarth","narrativeZh":"狂風席捲的赭紅沙丘深處，被烈日漂白的「白骨之城」維斯·托洛羅殘破白石拱門靜立於死寂荒漠（無資源產出）。","narrativeEn":"Windswept crimson-ochre desert dunes embrace the sun-bleached white ruin arches of Vaes Tolorro, the City of Bones.","landmarksZh":["被烈日漂白的維斯·托洛羅殘破白石拱門與斷柱","風紋起伏的赤紅與赭橘荒漠沙丘","枯乾荒漠骸骨與風化碎石"],"landmarksEn":["Sun-bleached white ruin arches of Vaes Tolorro (City of Bones)","Windswept crimson-ochre desert sand dunes","Arid desert scrub & weathered white stones"]}},"houses":{"stark":{"id":"stark","nameZh":"史塔克家族","shortNameZh":"史塔克","nameEn":"House Stark","seatZh":"臨冬城","seatEn":"Winterfell","sigilZh":"冰原奔狼","sigilEn":"Grey Direwolf","wordsZh":"凜冬將至","wordsEn":"Winter Is Coming","aiLordNameZh":"艾德·史塔克","aiLordNameEn":"Lord Eddard Stark","aiLordTitleZh":"北境守護 · 臨冬城公爵","primaryColor":"#E5E7EB","secondaryColor":"#475569","accentColor":"#94A3B8","architecture":{"roadNameZh":"北境花崗王道","roadNameEn":"Northern Granite Causeway","roadDescZh":"灰白花崗石鋪砌大道，兩側立有防禦原木樁與冰原狼戰旗柱。","settlementNameZh":"北境石木封地廳","settlementNameEn":"Northern Timber & Stone Hall","settlementDescZh":"陡斜屋頂石木大廳、圓形瞭望塔與庭園微型赤葉魚梁木。","cityNameZh":"臨冬城雙牆要塞","cityNameEn":"Winterfell Double-Walled Keep","cityDescZh":"雙層雉堞花崗岩城牆環抱主堡高塔與透出暖霧的藍玻璃溫室花房。"}},"lannister":{"id":"lannister","nameZh":"蘭尼斯特家族","shortNameZh":"蘭尼斯特","nameEn":"House Lannister","seatZh":"凱岩城","seatEn":"Casterly Rock","sigilZh":"黃金雄獅","sigilEn":"Golden Lion","wordsZh":"聽我怒吼","wordsEn":"Hear Me Roar!","aiLordNameZh":"泰溫·蘭尼斯特","aiLordNameEn":"Lord Tywin Lannister","aiLordTitleZh":"西境守護 · 凱岩城公爵","primaryColor":"#B91C1C","secondaryColor":"#F59E0B","accentColor":"#FDE68A","architecture":{"roadNameZh":"西境黃金大道","roadNameEn":"Imperial Goldroad","roadDescZh":"紅砂岩皇家馳道，鑲嵌鎏金雄獅路柱與緋紅錦旗。","settlementNameZh":"蘭尼斯特港柱廊莊園","settlementNameEn":"Lannisport Colonnaded Villa","settlementDescZh":"緋紅斜頂貴族柱廊別墅，飾以純金簷口與採光燈籠穹頂。","cityNameZh":"凱岩金獅衛城","cityNameEn":"Crimson & Gold Lion Citadel","cityDescZh":"矗立岩座之上的多層緋紅鎏金巨堡，四角高聳金獅尖塔與中央王座主樓。"}},"targaryen":{"id":"targaryen","nameZh":"坦格利安家族","shortNameZh":"坦格利安","nameEn":"House Targaryen","seatZh":"龍石島","seatEn":"Dragonstone","sigilZh":"三頭火龍","sigilEn":"Three-Headed Dragon","wordsZh":"血火同源","wordsEn":"Fire and Blood","aiLordNameZh":"丹妮莉絲·坦格利安","aiLordNameEn":"Daenerys Targaryen","aiLordTitleZh":"龍石島公主 · 龍之母","primaryColor":"#1C1926","secondaryColor":"#EF4444","accentColor":"#F97316","architecture":{"roadNameZh":"瓦雷利亞熔岩龍道","roadNameEn":"Valyrian Fused-Stone Dragonroad","roadDescZh":"無縫熔鑄黑曜岩大道，暗藏餘燼微光脈絡與雙翼龍首方尖碑。","settlementNameZh":"龍石玄武岩尖塔","settlementNameEn":"Dragonstone Basalt Spire","settlementDescZh":"哥德式漆黑玄武岩高塔，配以龍翼飛扶壁與烈焰火盆。","cityNameZh":"龍石島三塔黑曜巨城","cityNameEn":"Dragonstone Tri-Tower Citadel","cityDescZh":"三座龍翼胸牆黑曜石巨塔拱衛肋拱龍穴穹頂，緋紅三頭龍旌旗迎風獵獵。"}},"baratheon":{"id":"baratheon","nameZh":"拜拉席恩家族","shortNameZh":"拜拉席恩","nameEn":"House Baratheon","seatZh":"風息堡","seatEn":"Storm's End","sigilZh":"寶冠雄鹿","sigilEn":"Crowned Black Stag","wordsZh":"怒火燎原","wordsEn":"Ours Is the Fury","aiLordNameZh":"史坦尼斯·拜拉席恩","aiLordNameEn":"Stannis Baratheon","aiLordTitleZh":"風息堡公爵 · 狹海統帥","primaryColor":"#EAB308","secondaryColor":"#1F2937","accentColor":"#FEF08A","architecture":{"roadNameZh":"風暴巨石馳道","roadNameEn":"Stormland Cyclopean Causeway","roadDescZh":"厚重抗風巨石鋪就的大道，立有鍛鐵火炬與寶冠雄鹿軍旗。","settlementNameZh":"風暴地圓鼓石堡","settlementNameEn":"Fortified Drum Holdfast","settlementDescZh":"敦實圓筒石造防禦塔樓，外懸木構戰廊與金黃錐頂。","cityNameZh":"風息堡巨型圓鼓主城","cityNameEn":"Storm's End Colossal Drum-Keep","cityDescZh":"無畏狂濤的巨型弧面圓鼓主堡與折角海牆稜堡，頂端燃燒金色鹿角烽火。"}},"tyrell":{"id":"tyrell","nameZh":"提利爾家族","shortNameZh":"提利爾","nameEn":"House Tyrell","seatZh":"高庭","seatEn":"Highgarden","sigilZh":"黃金玫瑰","sigilEn":"Golden Rose","wordsZh":"生生不息","wordsEn":"Growing Strong","aiLordNameZh":"奧蓮娜·提利爾","aiLordNameEn":"Lady Olenna Tyrell","aiLordTitleZh":"荊棘女王 · 高庭主母","primaryColor":"#10B981","secondaryColor":"#FDE047","accentColor":"#A7F3D0","architecture":{"roadNameZh":"高庭白石花拱大道","roadNameEn":"Highgarden Rose-Trellis Causeway","roadDescZh":"潔白大理石庭園大道，跨立黃金玫瑰花架拱門與修剪整齊的翠綠樹籬。","settlementNameZh":"翠頂大理石莊園亭閣","settlementNameEn":"Emerald-Domed Marble Manor","settlementDescZh":"優雅白大理石莊園閣樓，覆以翡翠琉璃穹頂與金玫瑰塔尖。","cityNameZh":"高庭翡翠花園王宮","cityNameEn":"Highgarden Marble & Emerald Palace","cityDescZh":"層疊純白大理石宮殿群、翡翠穹頂、柱廊中庭、絲柏花園與黃金玫瑰主塔。"}},"greyjoy":{"id":"greyjoy","nameZh":"葛雷喬伊家族","shortNameZh":"葛雷喬伊","nameEn":"House Greyjoy","seatZh":"派克城","seatEn":"Pyke","sigilZh":"黃金海怪","sigilEn":"Golden Kraken","wordsZh":"強取勝於苦耕","wordsEn":"We Do Not Sow","aiLordNameZh":"攸倫·葛雷喬伊","aiLordNameEn":"Euron Greyjoy","aiLordTitleZh":"鐵群島之王 · 寧靜號船長","primaryColor":"#0EA5E9","secondaryColor":"#64748B","accentColor":"#38BDF8","architecture":{"roadNameZh":"鐵群島懸崖鐵索棧道","roadNameEn":"Ironborn Sea-Cliff Chain Causeway","roadDescZh":"險峻海岩與粗重錨鏈構築的棧道，點綴鑄鐵海怪火盆。","settlementNameZh":"覆船頂鐵民長廳","settlementNameEn":"Longship-Roofed Ironborn Hall","settlementDescZh":"以倒扣維京長船為屋頂的黑石大廳，外鑲青銅圓盾牆飾。","cityNameZh":"派克城海蝕柱連橋要塞","cityNameEn":"Pyke Sea-Stack Bridge Fortress","cityDescZh":"三座矗立驚濤之上的險峻海蝕岩高塔，以凌空石拱與索橋相連，懸掛海怪戰旗。"}},"martell":{"id":"martell","nameZh":"馬泰爾家族","shortNameZh":"馬泰爾","nameEn":"House Martell","seatZh":"陽戟城","seatEn":"Sunspear","sigilZh":"金槍貫日","sigilEn":"Gold Spear Piercing Red Sun","wordsZh":"不屈不撓","wordsEn":"Unbowed, Unbent, Unbroken","aiLordNameZh":"奧柏倫·馬泰爾","aiLordNameEn":"Prince Oberyn Martell","aiLordTitleZh":"多恩親王 · 紅毒蛇","primaryColor":"#EA580C","secondaryColor":"#FACC15","accentColor":"#FDBA74","architecture":{"roadNameZh":"多恩赤砂烈陽馳道","roadNameEn":"Dornish Sunstone Causeway","roadDescZh":"暖橘赤砂岩鑲嵌黃金太陽紋章磚的大道，立有金槍立柱與紅日旌旗。","settlementNameZh":"流水花園彩陶圓頂閣","settlementNameEn":"Water Gardens Terracotta Pavilion","settlementDescZh":"釉面赤陶洋蔥金頂閣樓，配以雕花砂岩連拱與清泉水院。","cityNameZh":"陽戟城金槍塔與太陽王宮","cityNameEn":"Sunspear Spear-Tower & Sun Palace","cityDescZh":"高聳入雲的鎏金巨槍主塔與赤陶金頂三重城垣，閃耀多恩烈陽鋒芒。"}},"arryn":{"id":"arryn","nameZh":"艾林家族","shortNameZh":"艾林","nameEn":"House Arryn","seatZh":"鷹巢城","seatEn":"The Eyrie","sigilZh":"新月獵鷹","sigilEn":"Moon and Falcon","wordsZh":"高如榮耀","wordsEn":"As High as Honor","aiLordNameZh":"瓊恩·艾林","aiLordNameEn":"Lord Jon Arryn","aiLordTitleZh":"東境守護 · 艾林谷公爵","primaryColor":"#2563EB","secondaryColor":"#F8FAFC","accentColor":"#93C5FD","architecture":{"roadNameZh":"明月山脈白石天棧","roadNameEn":"Mountains of the Moon Sky-Bridge","roadDescZh":"純白大理石拱橋棧道，鑲嵌青金石新月浮雕與天藍獵鷹旗柱。","settlementNameZh":"血門獵鷹白石哨堡","settlementNameEn":"Bloody Gate Falcon Bastion","settlementDescZh":"修長純白大理石雙塔關堡，覆以青金琉璃尖頂與銀白新月徽記。","cityNameZh":"鷹巢城雲端大理石聖殿","cityNameEn":"The Eyrie Cloud-Marble Citadel","cityDescZh":"七座纖秀純白大理石高塔環繞月門廳堂，凌空天橋與青金穹頂高聳入雲。"}}},"nightKing":{"nameZh":"夜王雕像","titleZh":"夜王 · 凜冬死神","nameEn":"The Night King","subtitleEn":"Harbinger of the Long Night","narrativeZh":"頭戴寒冰尖角王冠、手持扭曲冰晶長矛的遠古異鬼之王。凡其踏足之領地皆被凜冬霜霧冰封，一切資源產出盡數斷絕。","narrativeEn":"Crowned in jagged glacial horns and wielding a twisted crystalline ice spear, the Night King freezes any hex he occupies, halting all production.","mechanicsZh":"擲出 7 點或打出「守夜人/鐵衛騎士」卡時，必須將夜王雕像移至另一塊領地：封鎖該領地的資源產出，並隨機奪取該領地旁任一敵方家族的 1 張資源手牌。","mechanicsEn":"On a roll of 7 or when playing a Knight, move the Night King to a new hex to freeze its resource yield and steal 1 random resource from an adjacent rival House."},"ports":{"braavos_iron_bank":{"id":"braavos_iron_bank","nameZh":"布拉佛斯鐵金庫港","nameEn":"Braavos Iron Bank Port","regionZh":"狹海彼岸 · 自由貿易城邦","defaultType":"generic","ratioLabel":"3:1","descriptionZh":"泰坦巨像守望的自由城邦商港，可將任意 3 張相同資源兌換為 1 張所需資源。","descriptionEn":"3:1 Generic Harbor — Trade any 3 identical resources for 1 resource of choice."},"oldtown_citadel":{"id":"oldtown_citadel","nameZh":"舊鎮學城糧港","nameEn":"Oldtown Citadel Grain Port","regionZh":"河灣地南端 · 蜜酒河口","defaultType":"grain","ratioLabel":"2:1","descriptionZh":"參天塔燈火指引的古老大港，可將 2 張麥糧兌換為 1 張任意資源。","descriptionEn":"2:1 Grain Harbor — Trade 2 Grain for 1 resource of choice."},"lannisport_gold":{"id":"lannisport_gold","nameZh":"蘭尼斯特金鐵港","nameEn":"Lannisport Ore & Gold Port","regionZh":"西境 · 日落海西岸","defaultType":"ore","ratioLabel":"2:1","descriptionZh":"西境最富庶的深水良港，可將 2 張礦石兌換為 1 張任意資源。","descriptionEn":"2:1 Ore Harbor — Trade 2 Ore for 1 resource of choice."},"gulltown_narrow_sea":{"id":"gulltown_narrow_sea","nameZh":"海鷗鎮狹海商港","nameEn":"Gulltown Narrow Sea Port","regionZh":"艾林谷東岸 · 狹海","defaultType":"generic","ratioLabel":"3:1","descriptionZh":"谷地通往狹海的繁忙貿易門戶，提供 3:1 通用跨海貿易。","descriptionEn":"3:1 Generic Harbor — Bustling Vale port offering 3:1 maritime trade."},"arbor_vintners":{"id":"arbor_vintners","nameZh":"青亭島牧絨商港","nameEn":"Arbor Merchant Fleet Port","regionZh":"河灣地西南海島","defaultType":"wool","ratioLabel":"2:1","descriptionZh":"雷德溫龐大商船隊母港，可將 2 張羊毛兌換為 1 張任意資源。","descriptionEn":"2:1 Wool Harbor — Trade 2 Wool for 1 resource of choice."},"kings_landing_blackwater":{"id":"kings_landing_blackwater","nameZh":"君臨黑水灣王港","nameEn":"King's Landing Blackwater Port","regionZh":"王領首都 · 黑水河口","defaultType":"generic","ratioLabel":"3:1","descriptionZh":"七大王國首都的皇家碼頭，提供 3:1 通用皇家貿易特權。","descriptionEn":"3:1 Generic Harbor — Royal docks of the capital offering 3:1 maritime trade."},"pyke_iron_fleet":{"id":"pyke_iron_fleet","nameZh":"派克城鐵群島錨地","nameEn":"Pyke Iron Fleet Anchorage","regionZh":"鐵群島 · 鐵民灣","defaultType":"generic","ratioLabel":"3:1","descriptionZh":"縱橫日落海的鐵艦隊深水錨地，提供 3:1 通用海上交易。","descriptionEn":"3:1 Generic Harbor — Iron Fleet anchorage offering 3:1 maritime trade."},"sunspear_plankytown":{"id":"sunspear_plankytown","nameZh":"陽戟城木板鎮紅磚港","nameEn":"Sunspear Planky Town Brick Port","regionZh":"多恩東岸 · 綠血河口","defaultType":"brick","ratioLabel":"2:1","descriptionZh":"綠血河口的浮木商埠，可將 2 張紅磚兌換為 1 張任意資源。","descriptionEn":"2:1 Brick Harbor — Trade 2 Brick for 1 resource of choice."},"white_harbor":{"id":"white_harbor","nameZh":"白港北境木材港","nameEn":"White Harbor Timber Port","regionZh":"北境東岸 · 白刃河口","defaultType":"lumber","ratioLabel":"2:1","descriptionZh":"曼德勒家族鎮守的北境第一商港，可將 2 張木材兌換為 1 張任意資源。","descriptionEn":"2:1 Lumber Harbor — Trade 2 Lumber for 1 resource of choice."}},"devCards":{"knight":{"type":"knight","deckCount":14,"nameZh":"守夜人與鐵衛騎士","nameEn":"Night's Watch & Kingsguard Knight","shortDescZh":"移動夜王雕像並奪取 1 張手牌；累積 3 名可奪取「最強軍團」(+2 VP)。","rulesZh":"可於擲骰前或主行動階段打出（每回合限打 1 張非勝利點發展卡，不可打出本回合剛購入的卡）。將夜王雕像移至新領地並隨機抽取該處任一對手 1 張資源。","rulesEn":"Move the Night King to a different hex and steal 1 random resource from an adjacent rival. Counts toward Largest Army (3+ Knights = +2 VP)."},"victory_point":{"type":"victory_point","deckCount":5,"nameZh":"王國傳世聖物 (+1 VP)","nameEn":"Relic of the Realm (+1 VP)","shortDescZh":"隱藏 +1 勝利點，無需手動打出；輪到你時總分達 10 點即刻獲勝並揭曉！","rulesZh":"抽到後對其他玩家保密，計入你的實際總勝利點。當你的回合內總勝利點（含隱藏聖物）達到 10 點時，立即贏得鐵王座霸業！","rulesEn":"Kept hidden from opponents (+1 VP). Automatically triggers instant victory on your turn as soon as your total VP reaches 10."},"road_building":{"type":"road_building","deckCount":2,"nameZh":"國王大道詔令","nameEn":"Royal Kingsroad Decree","shortDescZh":"立即免費修築 2 條合法相連的家族道路。","rulesZh":"無需消耗木材與紅磚，立即依序在版圖上免費修築最多 2 條與你路網相連的家族道路（受剩餘道路配件上限限制）。","rulesEn":"Immediately place up to 2 free roads connected to your network (subject to your remaining 15-road supply)."},"year_of_plenty":{"type":"year_of_plenty","deckCount":2,"nameZh":"高庭豐饒之年","nameEn":"Year of Highgarden Plenty","shortDescZh":"立即從王國國庫免費領取任意 2 張資源卡。","rulesZh":"立即從銀行國庫任選 2 張資源卡（可選相同或不同種類）加入手牌，本回合即可用於建設。","rulesEn":"Immediately take any 2 resource cards of your choice from the bank into your hand."},"monopoly":{"type":"monopoly","deckCount":2,"nameZh":"鐵金庫徵收令","nameEn":"Iron Bank Monopoly Decree","shortDescZh":"指定 1 種資源，所有敵方家族必須交出手中該資源的全部卡牌！","rulesZh":"宣告 1 種資源類型；場上所有其他玩家必須將手牌中持有的所有該種資源悉數交予你。","rulesEn":"Announce 1 resource type; every other player must immediately hand over all cards of that resource from their hand."}},"vpRelics":{"iron_throne":{"id":"iron_throne","nameZh":"鐵王座正統詔書","nameEn":"The Iron Throne","descriptionZh":"以千柄敗者之劍與龍焰鍛造的七國至高王座（+1 勝利點）。"},"citadel_library":{"id":"citadel_library","nameZh":"舊鎮學城大圖書館","nameEn":"Grand Library of the Citadel","descriptionZh":"匯聚維斯特洛千年歷史、星象與治國典籍的學士聖殿（+1 勝利點）。"},"sept_of_baelor":{"id":"sept_of_baelor","nameZh":"貝勒大聖堂","nameEn":"Great Sept of Baelor","descriptionZh":"維桑尼亞山丘上七座水晶高塔輝映的信仰中樞（+1 勝利點）。"},"harrenhal_tourney":{"id":"harrenhal_tourney","nameZh":"赫倫堡比武盛會","nameEn":"Great Tourney at Harrenhal","descriptionZh":"七大王國名門騎士齊聚神眼湖畔的傳奇盛典（+1 勝利點）。"},"valyrian_steel":{"id":"valyrian_steel","nameZh":"瓦雷利亞鋼傳家寶劍","nameEn":"Ancestral Valyrian Steel Blade","descriptionZh":"削鐵如泥、水波暗紋流轉的千年家族鎮族神兵（+1 勝利點）。"}},"buildables":{"road":{"id":"road","nameZh":"修築王道","nameEn":"Build Kingsroad","vpLabelZh":"滿 5 連通奪「最長王道」+2 VP","supplyLimit":15,"cost":{"lumber":1,"wool":0,"grain":0,"brick":1,"ore":0},"descriptionZh":"連接家族封地與沿海港口；最長且達 5 段以上者獲得「最長王道」2 點勝利點（敵方在中間節點建城將截斷路網！）。"},"settlement":{"id":"settlement","nameZh":"建立封地","nameEn":"Build Holdfast","vpLabelZh":"+1 VP · 每次產出 1 張資源","supplyLimit":5,"cost":{"lumber":1,"wool":1,"grain":1,"brick":1,"ore":0},"descriptionZh":"必須與己方道路相連，且與任何既有建築至少間隔 2 段邊（距離規則）；相鄰領地擲中點數時獲得 1 張資源。"},"city":{"id":"city","nameZh":"升級主城","nameEn":"Upgrade Great Seat","vpLabelZh":"+2 VP · 每次產出 2 張資源","supplyLimit":4,"cost":{"lumber":0,"wool":0,"grain":2,"brick":0,"ore":3},"descriptionZh":"將己方既有封地升級為宏偉家族主城（原封地配件退回個人庫存），勝利點提升為 2 點且資源產出翻倍！"},"dev_card":{"id":"dev_card","nameZh":"招募發展卡","nameEn":"Recruit Realm Decree","vpLabelZh":"騎士 / 進展詔令 / 隱藏聖物","supplyLimit":25,"cost":{"lumber":0,"wool":1,"grain":1,"brick":0,"ore":1},"descriptionZh":"從 25 張王國牌庫抽取 1 張（14 騎士、5 傳世聖物 VP、2 國王大道、2 豐饒之年、2 鐵金庫徵收令）。"}},"specialAwards":{"longestRoad":{"nameZh":"最長王道","nameEn":"Longest Kingsroad","vp":2,"minCount":5,"descriptionZh":"率先修築至少 5 段連續未被打斷的家族道路即可獲得 +2 VP；唯有他人超越當前長度（或截斷持有者道路）時才會易主。"},"largestArmy":{"nameZh":"最強軍團","nameEn":"Largest Realm Army","vp":2,"minCount":3,"descriptionZh":"率先打出至少 3 張騎士卡即可獲得 +2 VP；唯有他人打出嚴格更多張騎士卡時才會易主。"}},"resourceCardVariants":{"lumber":[{"id":"res_lumber_1","filename":"res_lumber_1.jpg","title":{"zh-TW":"狼林神木原木","zh-CN":"狼林神木原木","en":"Wolfswood Weirwood Timber","ja":"狼林のウィアウッド原木","ko":"늑대숲 위어우드 원목"},"shortTitle":{"zh-TW":"狼林神木","zh-CN":"狼林神木","en":"Wolfswood","ja":"狼林の巨木","ko":"늑대숲"}},{"id":"res_lumber_2","filename":"res_lumber_2.jpg","title":{"zh-TW":"御林秋橡","zh-CN":"御林秋橡","en":"Kingswood Royal Oaks","ja":"キングズウッドの秋楢","ko":"왕의 숲 가을 참나무"},"shortTitle":{"zh-TW":"御林秋橡","zh-CN":"御林秋橡","en":"Kingswood","ja":"御林の秋楢","ko":"왕의 숲"}},{"id":"res_lumber_3","filename":"res_lumber_3.jpg","title":{"zh-TW":"鬼影雪杉","zh-CN":"鬼影雪杉","en":"Haunted Forest Snow-Firs","ja":"幽霊の森の雪杉","ko":"유령숲 눈전나무"},"shortTitle":{"zh-TW":"鬼影雪杉","zh-CN":"鬼影雪杉","en":"Haunted Wood","ja":"幽霊の森","ko":"유령숲"}}],"brick":[{"id":"res_brick_1","filename":"res_brick_1.jpg","title":{"zh-TW":"紅堡窯磚","zh-CN":"红堡窑砖","en":"Red Keep Crimson Kilns","ja":"レッドキープの紅窯煉瓦","ko":"레드 킵 붉은 가마 벽돌"},"shortTitle":{"zh-TW":"紅堡窯磚","zh-CN":"红堡窑砖","en":"Red Keep","ja":"紅堡の窯磚","ko":"레드 킵"}},{"id":"res_brick_2","filename":"res_brick_2.jpg","title":{"zh-TW":"多恩紅砂岩","zh-CN":"多恩红砂岩","en":"Dorne Sun-Baked Terracotta","ja":"ドーンの赤砂岩","ko":"도른 붉은 테라코타"},"shortTitle":{"zh-TW":"多恩紅岩","zh-CN":"多恩红岩","en":"Dorne Clay","ja":"ドーン赤岩","ko":"도른 점토"}},{"id":"res_brick_3","filename":"res_brick_3.jpg","title":{"zh-TW":"奔流城紅石砌","zh-CN":"奔流城红石砌","en":"Riverrun Red Riverstone","ja":"リヴァーランの紅川石","ko":"리버런 붉은 강돌"},"shortTitle":{"zh-TW":"奔流城石","zh-CN":"奔流城石","en":"Riverrun","ja":"奔流城石","ko":"리버런"}}],"wool":[{"id":"res_wool_1","filename":"res_wool_1.jpg","title":{"zh-TW":"高庭玫瑰牧場","zh-CN":"高庭玫瑰牧场","en":"Highgarden Rose-Maze Flock","ja":"ハイガーデン薔薇迷宮の羊群","ko":"하이가든 장미 미로 양 떼"},"shortTitle":{"zh-TW":"高庭牧場","zh-CN":"高庭牧场","en":"Highgarden","ja":"高庭の牧羊","ko":"하이가든"}},{"id":"res_wool_2","filename":"res_wool_2.jpg","title":{"zh-TW":"艾林谷高地羊","zh-CN":"艾林谷高地羊","en":"Vale Highland Flock","ja":"アリンの谷の高地羊","ko":"베일 고원 양 떼"},"shortTitle":{"zh-TW":"艾林高地","zh-CN":"艾林高地","en":"Vale Flock","ja":"艾林の高地","ko":"베일 고원"}},{"id":"res_wool_3","filename":"res_wool_3.jpg","title":{"zh-TW":"熊島紫石南羊","zh-CN":"熊岛紫石南羊","en":"Bear Island Moor Ram","ja":"熊の島のヒース羊","ko":"곰섬 황야 숫양"},"shortTitle":{"zh-TW":"熊島荒原","zh-CN":"熊岛荒原","en":"Bear Island","ja":"熊の島","ko":"곰섬 양"}}],"grain":[{"id":"res_grain_1","filename":"res_grain_1.jpg","title":{"zh-TW":"河灣地金麥磨坊","zh-CN":"河湾地金麦磨坊","en":"Reach Goldengrove Windmill","ja":"リーチ黄金林の麦風車","ko":"리치 골든그로브 풍차"},"shortTitle":{"zh-TW":"河灣磨坊","zh-CN":"河湾磨坊","en":"Goldengrove","ja":"黄金林磨坊","ko":"골든그로브"}},{"id":"res_grain_2","filename":"res_grain_2.jpg","title":{"zh-TW":"青亭島梯田大麥","zh-CN":"青亭岛梯田大麦","en":"Arbor Terraced Barley","ja":"アーバーの段々大麦","ko":"아버 계단식 보리"},"shortTitle":{"zh-TW":"青亭梯田","zh-CN":"青亭梯田","en":"Arbor Fields","ja":"青亭の大麦","ko":"아버 보리"}},{"id":"res_grain_3","filename":"res_grain_3.jpg","title":{"zh-TW":"黑水河糧倉","zh-CN":"黑水河粮仓","en":"Blackwater Royal Granary","ja":"ブラックウォーター王室穀倉","ko":"블랙워터 왕실 곡창"},"shortTitle":{"zh-TW":"黑水糧倉","zh-CN":"黑水粮仓","en":"Blackwater","ja":"黒水穀倉","ko":"블랙워터"}}],"ore":[{"id":"res_ore_1","filename":"res_ore_1.jpg","title":{"zh-TW":"鐵群島派克城鐵礦","zh-CN":"铁群岛派克城铁矿","en":"Pyke Sea-Bridge Iron Ore","ja":"パイク城海橋の鉄鉱石","ko":"파이크 해안교 철광석"},"shortTitle":{"zh-TW":"派克鐵礦","zh-CN":"派克铁矿","en":"Pyke Ore","ja":"パイク鉄鉱","ko":"파이크 철광"}},{"id":"res_ore_2","filename":"res_ore_2.jpg","title":{"zh-TW":"龍石島龍晶","zh-CN":"龙石岛龙晶","en":"Dragonstone Dragonglass","ja":"ドラゴンストーンの黒曜石","ko":"드래곤스톤 드래곤글라스"},"shortTitle":{"zh-TW":"龍石龍晶","zh-CN":"龙石龙晶","en":"Dragonstone","ja":"龍石島龍晶","ko":"드래곤스톤"}},{"id":"res_ore_3","filename":"res_ore_3.jpg","title":{"zh-TW":"凱岩城金脈礦","zh-CN":"凯岩城金脉矿","en":"Casterly Rock Gold-Vein","ja":"キャスタリーロック金脈","ko":"캐스털리 록 금맥"},"shortTitle":{"zh-TW":"凱岩金脈","zh-CN":"凯岩金脉","en":"Casterly Rock","ja":"凱岩城金脈","ko":"캐스털리 록"}}]},"devCardVariants":{"knight":[{"id":"dev_knight_1","filename":"dev_knight_1.jpg","title":{"zh-TW":"御林鐵衛白騎士","zh-CN":"御林铁卫白骑士","en":"Kingsguard White Cloak","ja":"王の盾の白騎士","ko":"킹스가드 백색 망토"}},{"id":"dev_knight_2","filename":"dev_knight_2.jpg","title":{"zh-TW":"北境冰原狼騎兵","zh-CN":"北境冰原狼骑兵","en":"Winterfell Wolf-Rider","ja":"ウィンターフェル狼騎兵","ko":"윈터펠 늑대 기수"}},{"id":"dev_knight_3","filename":"dev_knight_3.jpg","title":{"zh-TW":"多恩太陽長矛手","zh-CN":"多恩太阳长矛手","en":"Dornish Sun-Spear Lancer","ja":"ドーンの太陽槍騎兵","ko":"도른 태양창 기병"}},{"id":"dev_knight_4","filename":"dev_knight_4.jpg","title":{"zh-TW":"守夜人長城遊騎兵","zh-CN":"守夜人长城游骑兵","en":"Night's Watch Ranger","ja":"冥夜の守人レンジャー","ko":"나이트 워치 정찰대"}}],"victory_point":[{"id":"dev_vp_1","filename":"dev_vp_1.jpg","title":{"zh-TW":"風息堡海崖要塞","zh-CN":"风息堡海崖要塞","en":"Storm's End Bastion","ja":"ストームズエンド要塞","ko":"스톰즈 엔드 해안 요새"}},{"id":"dev_vp_2","filename":"dev_vp_2.jpg","title":{"zh-TW":"貝勒大聖堂","zh-CN":"贝勒大圣堂","en":"Great Sept of Baelor","ja":"ベイラー大聖堂","ko":"베일러 대성당"}},{"id":"dev_vp_3","filename":"dev_vp_3.jpg","title":{"zh-TW":"舊鎮學城燈塔","zh-CN":"旧镇学城灯塔","en":"Citadel & Hightower","ja":"オールドタウン学城灯台","ko":"시타델과 하이타워"}},{"id":"dev_vp_4","filename":"dev_vp_4.jpg","title":{"zh-TW":"紅堡鐵王座廳","zh-CN":"红堡铁王座厅","en":"Red Keep Iron Throne","ja":"レッドキープ鉄の玉座","ko":"레드 킵 철왕좌 홀"}},{"id":"dev_vp_5","filename":"dev_vp_5.jpg","title":{"zh-TW":"臨冬城神木林","zh-CN":"临冬城神木林","en":"Winterfell Godswood","ja":"ウィンターフェル神々の森","ko":"윈터펠 신의 숲"}}],"road_building":[{"id":"dev_road_1","filename":"dev_road_1.jpg","title":{"zh-TW":"國王大道石拱橋","zh-CN":"国王大道石拱桥","en":"Kingsroad Stone Bridge","ja":"王の道の石造アーチ橋","ko":"왕의 길 석조 아치교"}},{"id":"dev_road_2","filename":"dev_road_2.jpg","title":{"zh-TW":"玫瑰大道海崖官道","zh-CN":"玫瑰大道海崖官道","en":"Rose Road Cliff Highway","ja":"バラの道の断崖街道","ko":"장미의 길 해안 가도"}}],"monopoly":[{"id":"dev_monopoly_1","filename":"dev_monopoly_1.jpg","title":{"zh-TW":"布拉佛斯鐵金庫","zh-CN":"布拉佛斯铁金库","en":"Iron Bank of Braavos","ja":"ブレーヴォスの鉄の銀行","ko":"브라보스의 강철 은행"}},{"id":"dev_monopoly_2","filename":"dev_monopoly_2.jpg","title":{"zh-TW":"財政大臣金龍寶庫","zh-CN":"财政大臣金龙宝库","en":"Master of Coin Treasury","ja":"大蔵大臣の金貨宝物庫","ko":"재무대신의 황금 보고"}}],"year_of_plenty":[{"id":"dev_plenty_1","filename":"dev_plenty_1.jpg","title":{"zh-TW":"河灣地豐收盛宴","zh-CN":"河湾地丰收盛宴","en":"Reach Autumn Harvest","ja":"リーチの秋収穫祭","ko":"리치 가을 대풍년"}},{"id":"dev_plenty_2","filename":"dev_plenty_2.jpg","title":{"zh-TW":"青亭島黃金佳釀","zh-CN":"青亭岛黄金佳酿","en":"Arbor Golden Vintage","ja":"アーバーの黄金葡萄醸造","ko":"아버 황금 빈티지"}}]}}
"""###
