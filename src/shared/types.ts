/**
 * Realm of Westeros: Catan (維斯特洛：卡坦霸業)
 * Shared Core Domain, 19/30/37-Hex Topology, 4-8 Player Multiplayer Protocol & Frontend Contracts
 */

// ============================================================================
// 1. Localization, Resources, Terrains & 37 Non-Repeating Game of Thrones Scenes
// ============================================================================

export type Locale = 'zh-TW' | 'zh-CN' | 'en' | 'ja' | 'ko';

export const ALL_LOCALES: readonly Locale[] = [
  'zh-TW',
  'zh-CN',
  'en',
  'ja',
  'ko',
] as const;

export type ResourceType = 'lumber' | 'wool' | 'grain' | 'brick' | 'ore';

export const ALL_RESOURCES: readonly ResourceType[] = [
  'lumber',
  'wool',
  'grain',
  'brick',
  'ore',
] as const;

export type ResourceCountMap = Record<ResourceType, number>;

export type TerrainType =
  | 'forest'
  | 'pasture'
  | 'fields'
  | 'hills'
  | 'mountains'
  | 'desert';

export const ALL_TERRAINS: readonly TerrainType[] = [
  'forest',
  'pasture',
  'fields',
  'hills',
  'mountains',
  'desert',
] as const;

export const TERRAIN_TO_RESOURCE: Record<TerrainType, ResourceType | null> = {
  forest: 'lumber',
  pasture: 'wool',
  fields: 'grain',
  hills: 'brick',
  mountains: 'ore',
  desert: null,
};

/**
 * Core 19 + Expansion 18 = 37 NON-REPEATING Game of Thrones miniature diorama scenes.
 * Every generated board (19-hex, 30-hex, or 37-hex) uses distinct SceneIds with ZERO duplicates.
 */
export type CoreForestSceneId =
  | 'wolfswood_godswood'
  | 'haunted_forest'
  | 'kingswood_hunt'
  | 'deepwood_motte';

export type ExpansionForestSceneId =
  | 'rainwood_stormlands'
  | 'whispering_wood'
  | 'isle_of_faces';

export type ForestSceneId = CoreForestSceneId | ExpansionForestSceneId;

export type CorePastureSceneId =
  | 'dothraki_sea'
  | 'highgarden_meadows'
  | 'vale_alyssas_tears'
  | 'tarth_sapphire_downs';

export type ExpansionPastureSceneId =
  | 'bear_island_moors'
  | 'horn_hill_downs'
  | 'lhazar_lamb_valleys';

export type PastureSceneId = CorePastureSceneId | ExpansionPastureSceneId;

export type CoreFieldsSceneId =
  | 'reach_goldengrove'
  | 'riverrun_watermills'
  | 'arbor_terraces'
  | 'blackwater_granaries';

export type ExpansionFieldsSceneId =
  | 'tumbleton_market'
  | 'castle_darry_plowlands'
  | 'pentos_velvet_estates';

export type FieldsSceneId = CoreFieldsSceneId | ExpansionFieldsSceneId;

export type CoreHillsSceneId =
  | 'dorne_princes_pass'
  | 'lannisport_kilns'
  | 'harrenhal_godseye';

export type ExpansionHillsSceneId =
  | 'sunspear_water_gardens'
  | 'astapor_red_pyramids'
  | 'meereen_great_pyramid'
  | 'red_keep_crimson_cliffs';

export type HillsSceneId = CoreHillsSceneId | ExpansionHillsSceneId;

export type CoreMountainsSceneId =
  | 'casterly_rock_mines'
  | 'dragonstone_obsidian'
  | 'eyrie_giants_lance';

export type ExpansionMountainsSceneId =
  | 'the_wall_castle_black'
  | 'golden_tooth_mines'
  | 'great_wyk_iron_crags'
  | 'old_valyria_volcanoes';

export type MountainsSceneId = CoreMountainsSceneId | ExpansionMountainsSceneId;

export type CoreDesertSceneId = 'lands_of_always_winter';
export type ExpansionDesertSceneId = 'red_waste_vaes_tolorro';
export type DesertSceneId = CoreDesertSceneId | ExpansionDesertSceneId;

export type CoreSceneId =
  | CoreForestSceneId
  | CorePastureSceneId
  | CoreFieldsSceneId
  | CoreHillsSceneId
  | CoreMountainsSceneId
  | CoreDesertSceneId;

export type ExpansionSceneId =
  | ExpansionForestSceneId
  | ExpansionPastureSceneId
  | ExpansionFieldsSceneId
  | ExpansionHillsSceneId
  | ExpansionMountainsSceneId
  | ExpansionDesertSceneId;

export type SceneId = CoreSceneId | ExpansionSceneId;

export const CORE_SCENES_BY_TERRAIN: Record<TerrainType, readonly CoreSceneId[]> = {
  forest: [
    'wolfswood_godswood',
    'haunted_forest',
    'kingswood_hunt',
    'deepwood_motte',
  ],
  pasture: [
    'dothraki_sea',
    'highgarden_meadows',
    'vale_alyssas_tears',
    'tarth_sapphire_downs',
  ],
  fields: [
    'reach_goldengrove',
    'riverrun_watermills',
    'arbor_terraces',
    'blackwater_granaries',
  ],
  hills: ['dorne_princes_pass', 'lannisport_kilns', 'harrenhal_godseye'],
  mountains: [
    'casterly_rock_mines',
    'dragonstone_obsidian',
    'eyrie_giants_lance',
  ],
  desert: ['lands_of_always_winter'],
};

export const EXPANSION_SCENES_BY_TERRAIN: Record<
  TerrainType,
  readonly ExpansionSceneId[]
> = {
  forest: ['rainwood_stormlands', 'whispering_wood', 'isle_of_faces'],
  pasture: ['bear_island_moors', 'horn_hill_downs', 'lhazar_lamb_valleys'],
  fields: [
    'tumbleton_market',
    'castle_darry_plowlands',
    'pentos_velvet_estates',
  ],
  hills: [
    'sunspear_water_gardens',
    'astapor_red_pyramids',
    'meereen_great_pyramid',
    'red_keep_crimson_cliffs',
  ],
  mountains: [
    'the_wall_castle_black',
    'golden_tooth_mines',
    'great_wyk_iron_crags',
    'old_valyria_volcanoes',
  ],
  desert: ['red_waste_vaes_tolorro'],
};

/**
 * Full 37 unique scenes grouped by terrain (7 forest, 7 pasture, 7 fields, 7 hills, 7 mountains, 2 desert).
 * Core 19 scenes appear first in each terrain array so 19-hex boards naturally feature the core 19 landmarks.
 */
export const SCENES_BY_TERRAIN: Record<TerrainType, readonly SceneId[]> = {
  forest: [
    ...CORE_SCENES_BY_TERRAIN.forest,
    ...EXPANSION_SCENES_BY_TERRAIN.forest,
  ],
  pasture: [
    ...CORE_SCENES_BY_TERRAIN.pasture,
    ...EXPANSION_SCENES_BY_TERRAIN.pasture,
  ],
  fields: [
    ...CORE_SCENES_BY_TERRAIN.fields,
    ...EXPANSION_SCENES_BY_TERRAIN.fields,
  ],
  hills: [
    ...CORE_SCENES_BY_TERRAIN.hills,
    ...EXPANSION_SCENES_BY_TERRAIN.hills,
  ],
  mountains: [
    ...CORE_SCENES_BY_TERRAIN.mountains,
    ...EXPANSION_SCENES_BY_TERRAIN.mountains,
  ],
  desert: [
    ...CORE_SCENES_BY_TERRAIN.desert,
    ...EXPANSION_SCENES_BY_TERRAIN.desert,
  ],
};

export const CORE_19_SCENE_IDS: readonly CoreSceneId[] = [
  ...CORE_SCENES_BY_TERRAIN.forest,
  ...CORE_SCENES_BY_TERRAIN.pasture,
  ...CORE_SCENES_BY_TERRAIN.fields,
  ...CORE_SCENES_BY_TERRAIN.hills,
  ...CORE_SCENES_BY_TERRAIN.mountains,
  ...CORE_SCENES_BY_TERRAIN.desert,
] as const;

export const EXPANSION_18_SCENE_IDS: readonly ExpansionSceneId[] = [
  ...EXPANSION_SCENES_BY_TERRAIN.forest,
  ...EXPANSION_SCENES_BY_TERRAIN.pasture,
  ...EXPANSION_SCENES_BY_TERRAIN.fields,
  ...EXPANSION_SCENES_BY_TERRAIN.hills,
  ...EXPANSION_SCENES_BY_TERRAIN.mountains,
  ...EXPANSION_SCENES_BY_TERRAIN.desert,
] as const;

export const EXPANSION_SCENE_IDS = EXPANSION_18_SCENE_IDS;

export const ALL_SCENE_IDS: readonly SceneId[] = [
  ...SCENES_BY_TERRAIN.forest,
  ...SCENES_BY_TERRAIN.pasture,
  ...SCENES_BY_TERRAIN.fields,
  ...SCENES_BY_TERRAIN.hills,
  ...SCENES_BY_TERRAIN.mountains,
  ...SCENES_BY_TERRAIN.desert,
] as const;

// ============================================================================
// 2. 8 Great Houses, Map Scale Presets (19 / 30 / 37 Hexes) & Catan Constants
// ============================================================================

export type HouseId =
  | 'stark'
  | 'lannister'
  | 'targaryen'
  | 'baratheon'
  | 'tyrell'
  | 'greyjoy'
  | 'martell'
  | 'arryn';

export const ALL_HOUSES: readonly HouseId[] = [
  'stark',
  'lannister',
  'targaryen',
  'baratheon',
  'tyrell',
  'greyjoy',
  'martell',
  'arryn',
] as const;

export type MaxPlayerCount = 3 | 4 | 5 | 6 | 7 | 8;

export const SELECTABLE_PLAYER_COUNTS: readonly (4 | 5 | 6 | 7 | 8)[] = [
  4, 5, 6, 7, 8,
] as const;

export type MapPresetId = 'standard_19' | 'extended_30' | 'grand_37';

export const ALL_MAP_PRESETS: readonly MapPresetId[] = [
  'standard_19',
  'extended_30',
  'grand_37',
] as const;

export type DevCardType =
  | 'knight'
  | 'victory_point'
  | 'road_building'
  | 'year_of_plenty'
  | 'monopoly';

export type PlayableDevCardType = Exclude<DevCardType, 'victory_point'>;

export type VpCardId =
  | 'iron_throne'
  | 'citadel_library'
  | 'sept_of_baelor'
  | 'harrenhal_tourney'
  | 'valyrian_steel';

export const ALL_VP_CARD_IDS: readonly VpCardId[] = [
  'iron_throne',
  'citadel_library',
  'sept_of_baelor',
  'harrenhal_tourney',
  'valyrian_steel',
] as const;

export interface DevCardInstance {
  id: string;
  type: DevCardType;
  vpCardId?: VpCardId;
  boughtOnTurn: number;
  played?: boolean;
  playedOnTurn?: number;
}

export type HarborType = 'generic' | ResourceType;

export type WesterosPortId =
  | 'braavos_iron_bank'
  | 'white_harbor'
  | 'oldtown_citadel'
  | 'lannisport_gold'
  | 'arbor_vintners'
  | 'gulltown_narrow_sea'
  | 'kings_landing_blackwater'
  | 'pyke_iron_fleet'
  | 'sunspear_plankytown';

export const ALL_WESTEROS_PORT_IDS: readonly WesterosPortId[] = [
  'braavos_iron_bank',
  'oldtown_citadel',
  'lannisport_gold',
  'gulltown_narrow_sea',
  'arbor_vintners',
  'kings_landing_blackwater',
  'pyke_iron_fleet',
  'sunspear_plankytown',
  'white_harbor',
] as const;

export const CATAN_TERRAIN_COUNTS: Record<TerrainType, number> = {
  forest: 4,
  pasture: 4,
  fields: 4,
  hills: 3,
  mountains: 3,
  desert: 1,
};

/**
 * Official Catan 5th Edition alphabetical spiral token sequence (A through R, 18 tokens).
 * Placed along the 19-hex inward spiral, skipping the desert tile.
 */
export const CATAN_SPIRAL_NUMBER_TOKENS: readonly number[] = [
  5, // A
  2, // B
  6, // C (Red)
  3, // D
  8, // E (Red)
  10, // F
  9, // G
  12, // H
  11, // I
  4, // J
  8, // K (Red)
  10, // L
  9, // M/N
  4, // O
  5, // P
  6, // Q (Red)
  3, // R1
  11, // R2
] as const;

export const CATAN_TOKEN_LETTERS: readonly string[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
] as const;

export const TOKEN_PIP_COUNT: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

/**
 * Official Catan 5th Edition 9 harbors: four 3:1 generic harbors + five 2:1 resource harbors.
 */
export const CATAN_HARBOR_TYPES: readonly HarborType[] = [
  'generic',
  'grain',
  'ore',
  'generic',
  'wool',
  'generic',
  'generic',
  'brick',
  'lumber',
] as const;

export const CATAN_DEV_DECK_COUNTS: Record<DevCardType, number> = {
  knight: 14,
  victory_point: 5,
  road_building: 2,
  year_of_plenty: 2,
  monopoly: 2,
};

export interface MapPresetConfig {
  id: MapPresetId;
  minPlayers: number;
  maxPlayers: number;
  hexCount: number;
  terrainCounts: Record<TerrainType, number>;
  numberTokens: readonly number[];
  harborTypes: readonly HarborType[];
  bankResourceCap: number;
  devDeckCounts: Record<DevCardType, number>;
  /** Official Catan Special Building Phase enabled automatically when 5+ players play */
  specialBuildDefault: boolean;
}

export const MAP_PRESET_CONFIGS: Record<MapPresetId, MapPresetConfig> = {
  standard_19: {
    id: 'standard_19',
    minPlayers: 3,
    maxPlayers: 4,
    hexCount: 19,
    terrainCounts: {
      forest: 4,
      pasture: 4,
      fields: 4,
      hills: 3,
      mountains: 3,
      desert: 1,
    },
    numberTokens: CATAN_SPIRAL_NUMBER_TOKENS,
    harborTypes: CATAN_HARBOR_TYPES,
    bankResourceCap: 19,
    devDeckCounts: {
      knight: 14,
      victory_point: 5,
      road_building: 2,
      year_of_plenty: 2,
      monopoly: 2,
    },
    specialBuildDefault: false,
  },
  extended_30: {
    id: 'extended_30',
    minPlayers: 5,
    maxPlayers: 6,
    hexCount: 30,
    terrainCounts: {
      forest: 6,
      pasture: 6,
      fields: 6,
      hills: 5,
      mountains: 5,
      desert: 2,
    },
    numberTokens: [
      2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10,
      11, 11, 11, 12, 12,
    ],
    harborTypes: [
      'generic',
      'grain',
      'ore',
      'generic',
      'wool',
      'generic',
      'wool',
      'generic',
      'brick',
      'lumber',
      'generic',
    ],
    bankResourceCap: 24,
    devDeckCounts: {
      knight: 20,
      victory_point: 5,
      road_building: 3,
      year_of_plenty: 3,
      monopoly: 3,
    },
    specialBuildDefault: true,
  },
  grand_37: {
    id: 'grand_37',
    minPlayers: 7,
    maxPlayers: 8,
    hexCount: 37,
    terrainCounts: {
      forest: 7,
      pasture: 7,
      fields: 7,
      hills: 7,
      mountains: 7,
      desert: 2,
    },
    numberTokens: [
      2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 8, 8, 8, 8, 9, 9, 9,
      9, 10, 10, 10, 10, 11, 11, 11, 12, 12,
    ],
    harborTypes: [
      'generic',
      'grain',
      'generic',
      'ore',
      'generic',
      'wool',
      'generic',
      'brick',
      'generic',
      'lumber',
      'generic',
      'grain',
    ],
    bankResourceCap: 30,
    devDeckCounts: {
      knight: 26,
      victory_point: 6,
      road_building: 4,
      year_of_plenty: 4,
      monopoly: 4,
    },
    specialBuildDefault: true,
  },
};

export function getDefaultMapPresetForPlayerCount(
  playerCount: number
): MapPresetId {
  if (playerCount <= 4) return 'standard_19';
  if (playerCount <= 6) return 'extended_30';
  return 'grand_37';
}

export const CATAN_PLAYER_SUPPLY_LIMITS = {
  roads: 15,
  settlements: 5,
  cities: 4,
} as const;

export const CATAN_BANK_RESOURCE_CAP = 19;
export const CATAN_WINNING_VP = 10;
export const CATAN_MIN_LONGEST_ROAD = 5;
export const CATAN_MIN_LARGEST_ARMY = 3;
export const CATAN_MAX_HAND_BEFORE_DISCARD = 7;

export type BuildableType = 'road' | 'settlement' | 'city' | 'dev_card';

export const BUILDING_COSTS: Record<BuildableType, ResourceCountMap> = {
  road: { lumber: 1, wool: 0, grain: 0, brick: 1, ore: 0 },
  settlement: { lumber: 1, wool: 1, grain: 1, brick: 1, ore: 0 },
  city: { lumber: 0, wool: 0, grain: 2, brick: 0, ore: 3 },
  dev_card: { lumber: 0, wool: 1, grain: 1, brick: 0, ore: 1 },
};

export function createEmptyResourceMap(): ResourceCountMap {
  return { lumber: 0, wool: 0, grain: 0, brick: 0, ore: 0 };
}

export function getTokenPips(numberToken: number | null | undefined): number {
  if (!numberToken) return 0;
  return TOKEN_PIP_COUNT[numberToken] ?? 0;
}

// ============================================================================
// 3. Mathematical Board Topology Contracts (Implemented in hexTopology.ts)
// ============================================================================

export interface Vec2XZ {
  x: number;
  z: number;
}

export interface AxialCoord {
  q: number;
  r: number;
}

export interface HexTopologyNode {
  id: string;
  index: number;
  ring: 'outer' | 'middle' | 'inner' | 'center';
  spiralOrder: number;
  q: number;
  r: number;
  center: Vec2XZ;
  /** 6 corner vertex IDs ordered around the hex: N, NE, SE, S, SW, NW */
  vertexIds: [string, string, string, string, string, string];
  /** 6 perimeter edge IDs where edgeIds[i] connects vertexIds[i] -> vertexIds[(i + 1) % 6] */
  edgeIds: [string, string, string, string, string, string];
  /** Neighboring hex IDs that share an edge with this hex */
  adjacentHexIds: string[];
}

export interface VertexTopologyNode {
  id: string;
  index: number;
  pos: Vec2XZ;
  adjacentHexIds: string[];
  adjacentVertexIds: string[];
  incidentEdgeIds: string[];
  isCoastal: boolean;
  harborId: string | null;
}

export interface EdgeTopologyNode {
  id: string;
  index: number;
  vertexIds: [string, string];
  adjacentHexIds: string[];
  midpoint: Vec2XZ;
  /** Unit vector from vertexIds[0] toward vertexIds[1] in XZ world space */
  direction: Vec2XZ;
  length: number;
  /**
   * Precomputed Three.js Y-axis rotation (`mesh.rotation.y` in radians)
   * aligning a road mesh built along its local +X axis onto this edge.
   */
  angleY: number;
  isCoastal: boolean;
}

export interface HarborSlotTopology {
  id: string;
  index: number;
  coastalEdgeId: string;
  adjacentHexId: string;
  vertexIds: [string, string];
  edgeMidpoint: Vec2XZ;
  outwardNormal: Vec2XZ;
  oceanPos: Vec2XZ;
  /** Three.js Y-axis rotation facing from oceanPos back toward the coastal edge / island */
  angleY: number;
  defaultType: HarborType;
  defaultPortId: WesterosPortId;
}

export interface BoardTopology {
  mapPreset: MapPresetId;
  hexRadius: number;
  /** Maximum distance from board origin (0,0) to outermost coastal vertex/harbor for adaptive camera & astrolabe framing */
  boardRadius: number;
  hexes: HexTopologyNode[];
  vertices: VertexTopologyNode[];
  edges: EdgeTopologyNode[];
  harborSlots: HarborSlotTopology[];
  coastalEdgeIds: string[];
  hexById: Record<string, HexTopologyNode>;
  vertexById: Record<string, VertexTopologyNode>;
  edgeById: Record<string, EdgeTopologyNode>;
  harborSlotById: Record<string, HarborSlotTopology>;
}

// ============================================================================
// 4. Board & Match State Models
// ============================================================================

export type BoardSetupMode = 'balanced' | 'classic';
export type BuildingType = 'settlement' | 'city';

export interface HexTile {
  id: string;
  q: number;
  r: number;
  terrain: TerrainType;
  resource: ResourceType | null;
  sceneId: SceneId;
  numberToken: number | null;
  tokenLetter?: string | null;
  pips: number;
  hasRobber: boolean;
}

export interface VertexBuilding {
  ownerId: string;
  house: HouseId;
  type: BuildingType;
}

export interface VertexState {
  id: string;
  building: VertexBuilding | null;
  harborId: string | null;
}

export interface EdgeRoad {
  ownerId: string;
  house: HouseId;
}

export interface EdgeState {
  id: string;
  road: EdgeRoad | null;
}

export interface HarborState {
  id: string;
  portId: WesterosPortId;
  type: HarborType;
  ratio: 2 | 3;
  coastalEdgeId: string;
  vertexIds: [string, string];
  oceanPos: Vec2XZ;
  angleY: number;
}

export interface PlayerRemainingPieces {
  roads: number;
  settlements: number;
  cities: number;
}

export interface PlayerState {
  id: string;
  name: string;
  house: HouseId;
  seatIndex: number;
  isAi: boolean;
  connected: boolean;
  resources: ResourceCountMap;
  devCards: DevCardInstance[];
  playedDevCards: DevCardInstance[];
  playedKnights: number;
  hasPlayedDevCardThisTurn: boolean;
  remainingPieces: PlayerRemainingPieces;
  longestRoadLength: number;
  hasLongestRoad: boolean;
  hasLargestArmy: boolean;
  publicVP: number;
  hiddenVP: number;
  totalVP: number;
}

/**
 * Sanitized player view sent to clients.
 * Opponents' exact `hand`, unplayed `devCards`, and `totalVP` are omitted during active play
 * so private information cannot leak over the WebSocket wire.
 */
export interface PublicPlayerView {
  id: string;
  name: string;
  house: HouseId;
  seatIndex: number;
  isAi: boolean;
  connected: boolean;
  isSelf: boolean;
  resourceCount: number;
  devCardCount: number;
  playedKnights: number;
  playedDevCards: DevCardInstance[];
  hasPlayedDevCardThisTurn: boolean;
  remainingPieces: PlayerRemainingPieces;
  longestRoadLength: number;
  hasLongestRoad: boolean;
  hasLargestArmy: boolean;
  publicVP: number;
  /** Present ONLY when `isSelf === true` or `game.phase === 'finished'` */
  hand?: ResourceCountMap;
  /** Present ONLY when `isSelf === true` or `game.phase === 'finished'` */
  devCards?: DevCardInstance[];
  /** Present ONLY when `isSelf === true` or `game.phase === 'finished'` */
  totalVP?: number;
  /** Revealed on match finish (`phase === 'finished'`) */
  revealedVpCards?: VpCardId[];
}

export type TradeOfferStatus = 'open' | 'completed' | 'cancelled';

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  targetPlayerId?: string | null;
  give: ResourceCountMap;
  want: ResourceCountMap;
  status: TradeOfferStatus;
  acceptedBy: string[];
  declinedBy: string[];
  createdAtTurn: number;
}

export type GamePhase =
  | 'lobby'
  | 'setup_round_1'
  | 'setup_round_2'
  | 'playing'
  | 'finished';

export type TurnSubPhase =
  | 'pre_roll'
  | 'discard_on_seven'
  | 'move_robber'
  | 'steal_resource'
  | 'main_actions'
  | 'road_building_1'
  | 'road_building_2'
  | 'special_build';

export type SetupPlacementStep = 'settlement' | 'road' | null;

export interface DiceRollEvent {
  die1: number;
  die2: number;
  total: number;
  rollerId: string;
  seq: number;
}

export type GameLogCategory =
  | 'system'
  | 'setup'
  | 'roll'
  | 'build'
  | 'dev_card'
  | 'robber'
  | 'trade'
  | 'award'
  | 'victory'
  | 'chat';

export type GameLogParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Partial<ResourceCountMap>;

export type GameLogParams = Record<string, GameLogParamValue>;

export interface GameLogEntry {
  id: string;
  seq: number;
  timestamp: number;
  turnNumber: number;
  playerId?: string | null;
  playerName?: string | null;
  house?: HouseId | null;
  category: GameLogCategory;
  /** Optional i18n key for live 5-language formatting */
  key?: string;
  /** Optional structured parameters for live i18n formatting across zh-TW, zh-CN, en, ja, ko */
  params?: GameLogParams;
  message: string;
  messageEn?: string;
}

export interface ValidPlacements {
  settlementVertexIds: string[];
  cityVertexIds: string[];
  roadEdgeIds: string[];
  robberHexIds: string[];
  stealVictimIds: string[];
  canRollDice: boolean;
  canBuyDevCard: boolean;
  playableDevCards: PlayableDevCardType[];
  canTrade: boolean;
  canEndTurn: boolean;
  canEndSpecialBuild?: boolean;
  mustDiscardCount: number;
  maritimeRates: Record<ResourceType, 2 | 3 | 4>;
}

export interface GameState {
  id: string;
  roomCode: string;
  mapPreset: MapPresetId;
  maxPlayers: MaxPlayerCount;
  setupMode: BoardSetupMode;
  seed: number;
  phase: GamePhase;
  subPhase: TurnSubPhase;
  setupStep: SetupPlacementStep;
  turnNumber: number;
  activePlayerIndex: number;
  activePlayerId: string;
  /** In 5-8 player games, player currently acting during 'special_build' subPhase (null otherwise) */
  specialBuildPlayerId?: string | null;
  /** Remaining eligible playerIds queued for Special Building Phase before next main turn */
  specialBuildQueue?: string[];
  setupOrder: string[];
  setupCursor: number;
  hexes: Record<string, HexTile>;
  hexOrder: string[];
  vertices: Record<string, VertexState>;
  edges: Record<string, EdgeState>;
  harbors: HarborState[];
  robberHexId: string;
  players: PlayerState[];
  bank: ResourceCountMap;
  devDeck: DevCardInstance[];
  longestRoadHolderId: string | null;
  largestArmyHolderId: string | null;
  /** Map of playerId -> number of resource cards that player must still discard on a 7 roll */
  pendingDiscardByPlayerId: Record<string, number>;
  /** Eligible opponent playerIds adjacent to the robber hex during 'steal_resource' */
  stealCandidates: string[];
  robberMovedFromKnight: boolean;
  freeRoadsRemaining: number;
  activeTrade: TradeOffer | null;
  lastPlacedSettlementVertexId: string | null;
  lastDiceRoll: DiceRollEvent | null;
  producingHexIds: string[];
  rollHistory: number[];
  winnerId: string | null;
  log: GameLogEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface ClientGameView {
  id: string;
  roomCode: string;
  mapPreset: MapPresetId;
  maxPlayers: MaxPlayerCount;
  setupMode: BoardSetupMode;
  phase: GamePhase;
  subPhase: TurnSubPhase;
  setupStep: SetupPlacementStep;
  turnNumber: number;
  activePlayerIndex: number;
  activePlayerId: string;
  /** In 5-8 player games, player currently acting during 'special_build' subPhase (null otherwise) */
  specialBuildPlayerId?: string | null;
  selfPlayerId: string | null;
  hexes: Record<string, HexTile>;
  hexOrder: string[];
  vertices: Record<string, VertexState>;
  edges: Record<string, EdgeState>;
  harbors: HarborState[];
  robberHexId: string;
  players: PublicPlayerView[];
  bank: ResourceCountMap;
  devDeckCount: number;
  longestRoadHolderId: string | null;
  largestArmyHolderId: string | null;
  pendingDiscardByPlayerId: Record<string, number>;
  stealCandidates: string[];
  freeRoadsRemaining: number;
  activeTrade: TradeOffer | null;
  lastPlacedSettlementVertexId: string | null;
  lastDiceRoll: DiceRollEvent | null;
  producingHexIds: string[];
  rollHistory: number[];
  winnerId: string | null;
  validMoves: ValidPlacements;
  log: GameLogEntry[];
  updatedAt: number;
}

// ============================================================================
// 5. Client Gameplay Actions (Discriminated Union)
// ============================================================================

export type ClientAction =
  | { type: 'roll_dice' }
  | { type: 'build_road'; edgeId: string }
  | { type: 'build_settlement'; vertexId: string }
  | { type: 'build_city'; vertexId: string }
  | { type: 'buy_dev_card' }
  | { type: 'play_knight'; cardId?: string }
  | { type: 'play_road_building'; cardId?: string }
  | {
      type: 'play_year_of_plenty';
      resources: [ResourceType, ResourceType];
      cardId?: string;
    }
  | { type: 'play_monopoly'; resource: ResourceType; cardId?: string }
  | { type: 'discard_resources'; resources: Partial<ResourceCountMap> }
  | { type: 'move_robber'; hexId: string }
  | { type: 'steal_from_player'; targetPlayerId: string }
  | {
      type: 'propose_trade';
      give: Partial<ResourceCountMap>;
      want: Partial<ResourceCountMap>;
      targetPlayerId?: string | null;
    }
  | { type: 'respond_trade'; accept: boolean; tradeId?: string }
  | {
      type: 'accept_trade_partner';
      partnerPlayerId: string;
      tradeId?: string;
    }
  | { type: 'cancel_trade'; tradeId?: string }
  | {
      type: 'maritime_trade';
      giveResource: ResourceType;
      wantResource: ResourceType;
      giveAmount?: number;
    }
  | { type: 'end_turn' }
  | { type: 'end_special_build' };

// ============================================================================
// 6. Multiplayer Room, HTTP & WebSocket Protocol (Supports 3 to 8 Players!)
// ============================================================================

export type PlayMode = 'online' | 'solo' | 'hotseat';

export interface RoomSeat {
  seatIndex: number;
  playerId: string | null;
  name: string | null;
  house: HouseId | null;
  isAi: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  house: HouseId | null;
  text: string;
  timestamp: number;
}

export interface RoomLobbyState {
  roomCode: string;
  hostPlayerId: string;
  maxSeats: MaxPlayerCount;
  maxPlayers: MaxPlayerCount;
  mapPreset: MapPresetId;
  setupMode: BoardSetupMode;
  status: 'lobby' | 'in_game' | 'finished';
  seats: RoomSeat[];
  chat: ChatMessage[];
  createdAt: number;
}

export interface PublicRoomSummary {
  roomCode: string;
  hostName: string;
  maxSeats: MaxPlayerCount;
  maxPlayers: MaxPlayerCount;
  mapPreset: MapPresetId;
  filledSeats: number;
  humanCount: number;
  aiCount: number;
  setupMode: BoardSetupMode;
  status: 'lobby' | 'in_game' | 'finished';
}

export interface ServerInfoResponse {
  ok: boolean;
  port: number;
  localUrl: string;
  lanUrls: string[];
  activeRooms: number;
}

export type ClientMessage =
  | {
      type: 'create_room';
      playerName: string;
      house: HouseId;
      maxSeats?: MaxPlayerCount;
      maxPlayers?: MaxPlayerCount;
      mapPreset?: MapPresetId;
      setupMode?: BoardSetupMode;
    }
  | {
      type: 'join_room';
      roomCode: string;
      playerName: string;
      house?: HouseId;
      playerToken?: string;
    }
  | {
      type: 'reconnect_room';
      roomCode: string;
      playerToken: string;
    }
  | { type: 'leave_room' }
  | { type: 'select_house'; house: HouseId }
  | {
      type: 'update_room_settings';
      maxSeats?: MaxPlayerCount;
      maxPlayers?: MaxPlayerCount;
      mapPreset?: MapPresetId;
      setupMode?: BoardSetupMode;
    }
  | { type: 'add_ai'; seatIndex?: number; house?: HouseId }
  | { type: 'remove_ai'; seatIndex: number }
  | { type: 'start_game' }
  | { type: 'rematch'; setupMode?: BoardSetupMode; mapPreset?: MapPresetId }
  | { type: 'game_action'; action: ClientAction }
  | { type: 'send_chat'; text: string }
  | { type: 'ping' };

export type ServerMessage =
  | {
      type: 'room_joined';
      roomCode: string;
      playerId: string;
      playerToken: string;
      lobby: RoomLobbyState;
      game: ClientGameView | null;
    }
  | { type: 'lobby_state'; lobby: RoomLobbyState }
  | { type: 'game_state'; game: ClientGameView; lobby?: RoomLobbyState }
  | {
      type: 'dice_rolled';
      roll: DiceRollEvent;
      producingHexIds: string[];
    }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'room_closed'; reason: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong' };

// ============================================================================
// 7. Frontend 3D Stage, Diorama & Client Controller Contracts
// ============================================================================

export type BoardCameraPreset = 'tactical' | 'diorama' | 'cinematic' | 'inspect';
export type LightingTheme = 'citadel-day' | 'obsidian-night';
export type HoveredBuildMode = 'road' | 'settlement' | 'city' | null;
export type NumberDisplayMode = 'rim' | 'pure';

export interface TradeFxTrigger {
  harborId?: string | null;
  playerId: string;
  give: ResourceType;
  receive: ResourceType;
  seq: number;
}

export interface ProductionBurstEvent {
  hexIds: string[];
  seq: number;
}

export type BlockedPlacementReason = 'distance_rule' | 'no_road' | 'occupied';

export interface BlockedPlacementEvent {
  kind: 'vertex' | 'edge';
  id: string;
  reason: BlockedPlacementReason;
}

export interface BoardStageProps {
  game: ClientGameView;
  topology: BoardTopology;
  validVertexIds: string[];
  validEdgeIds: string[];
  validRobberHexIds: string[];
  selectedHexId: string | null;
  hoveredBuildMode: HoveredBuildMode;
  cameraPreset: BoardCameraPreset;
  lightingTheme: LightingTheme;
  numberDisplayMode?: NumberDisplayMode;
  locale?: Locale;
  lastDiceRoll: { die1: number; die2: number; seq: number } | null;
  producingHexIds: string[];
  onSelectVertex: (vertexId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  onSelectHex: (hexId: string) => void;
  onSelectHarbor?: (harborId: string) => void;
  onBlockedPlacementClick?: (event: BlockedPlacementEvent) => void;
  onBlockedPlacementHover?: (event: BlockedPlacementEvent | null) => void;
  tradeFxTrigger?: TradeFxTrigger | null;
  productionBurst?: ProductionBurstEvent | null;
}

export interface HexDioramaUpdateState {
  isRobbed: boolean;
  isSelected: boolean;
  isProducing: boolean;
  /** Optional target plaque opacity in [0, 1] (default 1) for auto-fade on zoom/inspect and Pure Diorama mode */
  tokenOpacity?: number;
}

export interface HexDioramaHandle<TGroup = any> {
  group: TGroup;
  update(elapsedSec: number, state: HexDioramaUpdateState): void;
  dispose(): void;
}

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface HotseatPlayerSeatConfig {
  name: string;
  house: HouseId;
  isAi?: boolean;
}

export interface GameClientController {
  mode: PlayMode;
  connectionStatus: ConnectionStatus;
  error: string | null;
  clearError: () => void;
  serverInfo: ServerInfoResponse | null;
  publicRooms: PublicRoomSummary[];
  refreshRooms: () => Promise<void>;

  roomCode: string | null;
  playerId: string | null;
  playerName: string;
  preferredHouse: HouseId;
  setPlayerProfile: (name: string, house?: HouseId) => void;
  lobby: RoomLobbyState | null;
  isHost: boolean;
  inviteUrl: string | null;
  lanInviteUrls: string[];

  game: ClientGameView | null;
  chatMessages: ChatMessage[];
  /** True between local human turns in 'hotseat' mode so hands remain private */
  hotseatPrivacyLocked: boolean;
  hotseatPendingPlayer: PublicPlayerView | null;
  unlockHotseatHand: () => void;

  createRoom: (options: {
    playerName: string;
    house: HouseId;
    maxSeats?: MaxPlayerCount;
    maxPlayers?: MaxPlayerCount;
    mapPreset?: MapPresetId;
    setupMode?: BoardSetupMode;
  }) => void;
  joinRoom: (options: {
    roomCode: string;
    playerName: string;
    house?: HouseId;
  }) => void;
  leaveRoom: () => void;
  selectHouse: (house: HouseId) => void;
  updateRoomSettings: (settings: {
    maxSeats?: MaxPlayerCount;
    maxPlayers?: MaxPlayerCount;
    mapPreset?: MapPresetId;
    setupMode?: BoardSetupMode;
  }) => void;
  addAiLord: (seatIndex?: number, house?: HouseId) => void;
  removeAiLord: (seatIndex: number) => void;
  startGame: () => void;

  startSoloGame: (options: {
    playerName: string;
    house: HouseId;
    aiCount?: 2 | 3 | 4 | 5 | 6 | 7;
    maxPlayers?: MaxPlayerCount;
    mapPreset?: MapPresetId;
    setupMode?: BoardSetupMode;
  }) => void;
  startHotseatGame: (options: {
    players: HotseatPlayerSeatConfig[];
    mapPreset?: MapPresetId;
    setupMode?: BoardSetupMode;
  }) => void;

  dispatchAction: (action: ClientAction) => void;
  sendChat: (text: string) => void;
  rematch: (setupMode?: BoardSetupMode, mapPreset?: MapPresetId) => void;
}
