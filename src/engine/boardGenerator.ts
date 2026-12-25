/**
 * Official Catan 5th Edition & 4-8 Player Westeros Board Generator
 * - Supports all 3 map presets: 'standard_19' (19 hexes), 'extended_30' (30 hexes), 'grand_37' (37 hexes)
 * - Guarantees ZERO duplicate GoT SceneIds across the entire generated board
 * - Enforces strict Red Number Rule: 6 and 8 NEVER sit on adjacent hexes in any mode
 * - Supports both 'balanced' (randomized variable terrains, harbors & non-adjacent 6/8 tokens)
 *   and 'classic' (standard harbors + A-R spiral token placement respecting non-adjacent 6/8)
 * - Places The Night King Statue initially on 'lands_of_always_winter'
 */

import {
  ALL_RESOURCES,
  ALL_TERRAINS,
  ALL_VP_CARD_IDS,
  BoardSetupMode,
  BoardTopology,
  CATAN_SPIRAL_NUMBER_TOKENS,
  CATAN_TOKEN_LETTERS,
  CORE_SCENES_BY_TERRAIN,
  DevCardInstance,
  DevCardType,
  EdgeState,
  getTokenPips,
  HarborState,
  HarborType,
  HexTile,
  MAP_PRESET_CONFIGS,
  MapPresetId,
  ResourceCountMap,
  SceneId,
  SCENES_BY_TERRAIN,
  TERRAIN_TO_RESOURCE,
  TerrainType,
  VertexState,
} from '../shared/types';
import { BOARD_TOPOLOGIES } from '../shared/hexTopology';
import { getPortIdForHarborType } from '../shared/gotLore';

export type RngFn = () => number;

/**
 * Deterministic 32-bit Mulberry32 PRNG returning floats in [0, 1).
 */
export function createSeededRng(seed: number): RngFn {
  let state = (Math.floor(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleArray<T>(
  items: readonly T[],
  rng: RngFn = Math.random
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function isRedNumber(token: number | null | undefined): boolean {
  return token === 6 || token === 8;
}

/**
 * Checks whether any two adjacent hexes on the board both hold red number tokens (6 or 8).
 */
export function hasAdjacentRedNumbers(
  hexes: Record<string, HexTile>,
  topology: BoardTopology
): boolean {
  for (const hexNode of topology.hexes) {
    const tile = hexes[hexNode.id];
    if (!tile || !isRedNumber(tile.numberToken)) continue;
    for (const neighborId of hexNode.adjacentHexIds) {
      const neighbor = hexes[neighborId];
      if (neighbor && isRedNumber(neighbor.numberToken)) {
        return true;
      }
    }
  }
  return false;
}

function hasAdjacentRedInTokenMap(
  tokensByHexId: Record<string, number | null>,
  topology: BoardTopology
): boolean {
  for (const hexNode of topology.hexes) {
    const tok = tokensByHexId[hexNode.id];
    if (!isRedNumber(tok)) continue;
    for (const neighborId of hexNode.adjacentHexIds) {
      if (isRedNumber(tokensByHexId[neighborId])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Generates the 12 official Catan 5e corner spiral hex orders on the standard 19-hex island
 * (6 outer corner starting positions x clockwise/counter-clockwise inward spiral walks).
 */
function getStandard19CornerSpirals(): string[][] {
  const spirals: string[][] = [];
  for (let corner = 0; corner < 6; corner++) {
    // Clockwise from outer corner (2 * corner)
    const cw: string[] = [];
    for (let j = 0; j < 12; j++) {
      cw.push(`hex_${(2 * corner + j) % 12}`);
    }
    for (let j = 0; j < 6; j++) {
      cw.push(`hex_${12 + ((corner + j) % 6)}`);
    }
    cw.push('hex_18');
    spirals.push(cw);

    // Counter-clockwise from outer corner (2 * corner)
    const ccw: string[] = [];
    for (let j = 0; j < 12; j++) {
      ccw.push(`hex_${(2 * corner - j + 12) % 12}`);
    }
    for (let j = 0; j < 6; j++) {
      ccw.push(`hex_${12 + ((corner - j + 6) % 6)}`);
    }
    ccw.push('hex_18');
    spirals.push(ccw);
  }
  return spirals;
}

/**
 * Two-stage constrained token solver guaranteeing 100% non-adjacent 6 & 8 tokens
 * across 19-hex, 30-hex, and 37-hex topologies with balanced vertex pip distribution.
 */
function assignBalancedTokens(
  nonDesertHexIds: string[],
  numberTokens: readonly number[],
  topology: BoardTopology,
  rng: RngFn,
  deterministicOrder: boolean = false
): {
  tokensByHexId: Record<string, number | null>;
  lettersByHexId: Record<string, string | null>;
} {
  const redTokens = deterministicOrder
    ? numberTokens.filter((n) => isRedNumber(n))
    : shuffleArray(
        numberTokens.filter((n) => isRedNumber(n)),
        rng
      );
  const otherTokens = deterministicOrder
    ? numberTokens.filter((n) => !isRedNumber(n))
    : shuffleArray(
        numberTokens.filter((n) => !isRedNumber(n)),
        rng
      );

  const nonDesertSet = new Set(nonDesertHexIds);
  const chosenRedHexIds: string[] = [];
  const blockedForRed = new Set<string>();

  const candidateHexes = deterministicOrder
    ? [...nonDesertHexIds]
    : shuffleArray(nonDesertHexIds, rng);

  // Backtracking solver placing all 6/8 red tokens on mutually non-adjacent hexes
  function placeRedRecursive(redIdx: number, startCursor: number): boolean {
    if (redIdx >= redTokens.length) {
      return true;
    }
    const remainingNeeded = redTokens.length - redIdx;
    for (
      let i = startCursor;
      i <= candidateHexes.length - remainingNeeded;
      i++
    ) {
      const hexId = candidateHexes[i];
      if (blockedForRed.has(hexId)) continue;

      // Verify none of already chosen red hexes is adjacent to hexId
      const adj = topology.hexById[hexId].adjacentHexIds;
      let conflict = false;
      for (const nId of adj) {
        if (chosenRedHexIds.includes(nId)) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      const newlyBlocked: string[] = [hexId];
      blockedForRed.add(hexId);
      for (const nId of adj) {
        if (nonDesertSet.has(nId) && !blockedForRed.has(nId)) {
          blockedForRed.add(nId);
          newlyBlocked.push(nId);
        }
      }
      chosenRedHexIds.push(hexId);

      if (placeRedRecursive(redIdx + 1, i + 1)) {
        return true;
      }

      chosenRedHexIds.pop();
      for (const bId of newlyBlocked) {
        blockedForRed.delete(bId);
      }
    }
    return false;
  }

  const placed = placeRedRecursive(0, 0);
  if (!placed) {
    throw new Error(
      `Failed to assign non-adjacent 6/8 tokens on preset ${topology.mapPreset}`
    );
  }

  const redHexSet = new Set(chosenRedHexIds);
  const remainingHexIds = nonDesertHexIds.filter((id) => !redHexSet.has(id));

  // Sample several candidate fills for non-red tokens to minimize vertex pip clumping & same-number adjacency
  let bestTokensByHexId: Record<string, number | null> = {};
  let bestPenalty = Number.POSITIVE_INFINITY;
  const trials = deterministicOrder ? 1 : 12;

  for (let attempt = 0; attempt < trials; attempt++) {
    const trialOthers =
      attempt === 0 ? otherTokens : shuffleArray(otherTokens, rng);
    const trialMap: Record<string, number | null> = {};
    for (const h of topology.hexes) {
      trialMap[h.id] = null;
    }
    for (let i = 0; i < chosenRedHexIds.length; i++) {
      trialMap[chosenRedHexIds[i]] = redTokens[i];
    }
    for (let i = 0; i < remainingHexIds.length; i++) {
      trialMap[remainingHexIds[i]] = trialOthers[i];
    }

    // Score balance penalty: avoid >13 pip vertices and adjacent identical numbers
    let penalty = 0;
    for (const h of topology.hexes) {
      const tA = trialMap[h.id];
      if (!tA) continue;
      for (const nId of h.adjacentHexIds) {
        if (nId > h.id && trialMap[nId] === tA) {
          penalty += 8;
        }
      }
    }
    for (const v of topology.vertices) {
      let pipSum = 0;
      for (const hId of v.adjacentHexIds) {
        pipSum += getTokenPips(trialMap[hId]);
      }
      if (pipSum >= 14) penalty += (pipSum - 13) * 20;
      else if (pipSum === 13) penalty += 6;
      else if (v.adjacentHexIds.length === 3 && pipSum <= 4) penalty += 4;
    }

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestTokensByHexId = trialMap;
      if (penalty === 0) break;
    }
  }

  // Assign letter labels A..R (and A2.. for larger maps) along spiral order
  const lettersByHexId: Record<string, string | null> = {};
  let letterCursor = 0;
  for (const h of topology.hexes) {
    if (bestTokensByHexId[h.id] === null) {
      lettersByHexId[h.id] = null;
    } else {
      const baseLetter =
        CATAN_TOKEN_LETTERS[letterCursor % CATAN_TOKEN_LETTERS.length];
      const cycle = Math.floor(letterCursor / CATAN_TOKEN_LETTERS.length);
      lettersByHexId[h.id] =
        cycle === 0 ? baseLetter : `${baseLetter}${cycle + 1}`;
      letterCursor++;
    }
  }

  return { tokensByHexId: bestTokensByHexId, lettersByHexId };
}

/**
 * Assigns tokens for 'classic' setup mode:
 * - On 'standard_19', uses official Catan 5e A-R spiral token sequence from a valid outer corner
 *   that strictly satisfies the non-adjacent 6/8 Red Number Rule.
 * - On 'extended_30' / 'grand_37', interleaves tokens cleanly while strictly enforcing non-adjacent 6/8.
 */
function assignClassicTokens(
  nonDesertHexIds: string[],
  numberTokens: readonly number[],
  topology: BoardTopology,
  rng: RngFn
): {
  tokensByHexId: Record<string, number | null>;
  lettersByHexId: Record<string, string | null>;
} {
  if (
    topology.mapPreset === 'standard_19' &&
    numberTokens.length === CATAN_SPIRAL_NUMBER_TOKENS.length
  ) {
    const nonDesertSet = new Set(nonDesertHexIds);
    const spirals = shuffleArray(getStandard19CornerSpirals(), rng);

    for (const spiralOrder of spirals) {
      const trialMap: Record<string, number | null> = {};
      const letterMap: Record<string, string | null> = {};
      let cursor = 0;
      for (const hexId of spiralOrder) {
        if (!nonDesertSet.has(hexId)) {
          trialMap[hexId] = null;
          letterMap[hexId] = null;
        } else {
          trialMap[hexId] = CATAN_SPIRAL_NUMBER_TOKENS[cursor];
          letterMap[hexId] = CATAN_TOKEN_LETTERS[cursor];
          cursor++;
        }
      }
      if (!hasAdjacentRedInTokenMap(trialMap, topology)) {
        return { tokensByHexId: trialMap, lettersByHexId: letterMap };
      }
    }
  }

  return assignBalancedTokens(
    nonDesertHexIds,
    numberTokens,
    topology,
    rng,
    false
  );
}

/**
 * Builds and shuffles the official Development Card deck for the selected map preset:
 * - standard_19 (25 cards): 14 Knight, 5 VP, 2 Road Building, 2 Year of Plenty, 2 Monopoly
 * - extended_30 (34 cards): 20 Knight, 5 VP, 3 Road Building, 3 Year of Plenty, 3 Monopoly
 * - grand_37    (44 cards): 26 Knight, 6 VP, 4 Road Building, 4 Year of Plenty, 4 Monopoly
 */
export function buildDevelopmentDeck(
  mapPreset: MapPresetId = 'standard_19',
  rng: RngFn = Math.random
): DevCardInstance[] {
  const counts = MAP_PRESET_CONFIGS[mapPreset].devDeckCounts;
  const rawTypes: { type: DevCardType; vpIdx?: number }[] = [];

  let vpCounter = 0;
  const orderedTypes: DevCardType[] = [
    'knight',
    'victory_point',
    'road_building',
    'year_of_plenty',
    'monopoly',
  ];

  for (const type of orderedTypes) {
    const count = counts[type];
    for (let i = 0; i < count; i++) {
      if (type === 'victory_point') {
        rawTypes.push({ type, vpIdx: vpCounter++ });
      } else {
        rawTypes.push({ type });
      }
    }
  }

  const shuffled = shuffleArray(rawTypes, rng);
  return shuffled.map((entry, idx) => {
    const card: DevCardInstance = {
      id: `dev_${idx + 1}`,
      type: entry.type,
      boughtOnTurn: -1,
      played: false,
    };
    if (entry.type === 'victory_point' && entry.vpIdx !== undefined) {
      card.vpCardId = ALL_VP_CARD_IDS[entry.vpIdx % ALL_VP_CARD_IDS.length];
    }
    return card;
  });
}

export function createInitialBank(
  mapPreset: MapPresetId = 'standard_19'
): ResourceCountMap {
  const cap = MAP_PRESET_CONFIGS[mapPreset].bankResourceCap;
  const bank = {
    lumber: cap,
    wool: cap,
    grain: cap,
    brick: cap,
    ore: cap,
  };
  for (const r of ALL_RESOURCES) {
    bank[r] = cap;
  }
  return bank;
}

export interface GenerateBoardOptions {
  mapPreset?: MapPresetId;
  setupMode?: BoardSetupMode;
  seed?: number;
  rng?: RngFn;
  topology?: BoardTopology;
}

export interface GeneratedBoard {
  mapPreset: MapPresetId;
  topology: BoardTopology;
  hexes: Record<string, HexTile>;
  hexOrder: string[];
  vertices: Record<string, VertexState>;
  edges: Record<string, EdgeState>;
  harbors: HarborState[];
  robberHexId: string;
  bank: ResourceCountMap;
  devDeck: DevCardInstance[];
}

export function generateBoard(
  options: GenerateBoardOptions = {}
): GeneratedBoard {
  const mapPreset: MapPresetId =
    options.mapPreset ?? options.topology?.mapPreset ?? 'standard_19';
  const setupMode: BoardSetupMode = options.setupMode ?? 'balanced';
  const rng: RngFn =
    options.rng ??
    (options.seed !== undefined ? createSeededRng(options.seed) : Math.random);
  const topology: BoardTopology =
    options.topology ?? BOARD_TOPOLOGIES[mapPreset];
  const presetConfig = MAP_PRESET_CONFIGS[mapPreset];

  // 1. Build terrain pool matching exact tile counts for this map preset
  const terrainPool: TerrainType[] = [];
  for (const terrain of ALL_TERRAINS) {
    const count = presetConfig.terrainCounts[terrain];
    for (let i = 0; i < count; i++) {
      terrainPool.push(terrain);
    }
  }

  if (terrainPool.length !== topology.hexes.length) {
    throw new Error(
      `Terrain count (${terrainPool.length}) does not match topology hex count (${topology.hexes.length})`
    );
  }

  const shuffledTerrains = shuffleArray(terrainPool, rng);

  // 2. Build non-repeating SceneId queues per terrain (ZERO duplicates across entire board!)
  const sceneQueuesByTerrain: Record<TerrainType, SceneId[]> = {
    forest: [],
    pasture: [],
    fields: [],
    hills: [],
    mountains: [],
    desert: [],
  };

  for (const terrain of ALL_TERRAINS) {
    const needed = presetConfig.terrainCounts[terrain];
    const corePool = CORE_SCENES_BY_TERRAIN[terrain];
    const fullPool = SCENES_BY_TERRAIN[terrain];

    if (needed > fullPool.length) {
      throw new Error(
        `Insufficient unique GoT scenes for terrain ${terrain}: needed ${needed}, available ${fullPool.length}`
      );
    }

    if (terrain === 'desert') {
      // Ensure 'lands_of_always_winter' is ALWAYS included first in the pool before shuffling
      const selectedDeserts = fullPool.slice(0, needed);
      sceneQueuesByTerrain.desert = shuffleArray(selectedDeserts, rng);
    } else if (needed <= corePool.length) {
      // On 19-hex standard board, use all 19 core iconic landmarks once each!
      const shuffledCore = shuffleArray(corePool, rng);
      sceneQueuesByTerrain[terrain] = shuffledCore.slice(0, needed);
    } else {
      // On 30-hex / 37-hex boards, draw `needed` distinct scenes without replacement!
      const shuffledAll = shuffleArray(fullPool, rng);
      sceneQueuesByTerrain[terrain] = shuffledAll.slice(0, needed);
    }
  }

  // 3. Assign terrains & unique scenes to hexes, identifying non-desert hexes
  const rawHexMeta: {
    id: string;
    q: number;
    r: number;
    terrain: TerrainType;
    resource: ReturnType<typeof createInitialBank> extends never
      ? never
      : (typeof TERRAIN_TO_RESOURCE)[TerrainType];
    sceneId: SceneId;
  }[] = [];
  const nonDesertHexIds: string[] = [];

  topology.hexes.forEach((hexNode, idx) => {
    const terrain = shuffledTerrains[idx];
    const resource = TERRAIN_TO_RESOURCE[terrain];
    const sceneId = sceneQueuesByTerrain[terrain].pop()!;
    if (terrain !== 'desert') {
      nonDesertHexIds.push(hexNode.id);
    }
    rawHexMeta.push({
      id: hexNode.id,
      q: hexNode.q,
      r: hexNode.r,
      terrain,
      resource,
      sceneId,
    });
  });

  // 4. Assign number tokens enforcing strict non-adjacent 6 & 8 Red Number Rule
  const { tokensByHexId, lettersByHexId } =
    setupMode === 'classic'
      ? assignClassicTokens(
          nonDesertHexIds,
          presetConfig.numberTokens,
          topology,
          rng
        )
      : assignBalancedTokens(
          nonDesertHexIds,
          presetConfig.numberTokens,
          topology,
          rng
        );

  // 5. Place Night King Robber initially on 'lands_of_always_winter' (or desert fallback)
  const nightKingStartHex =
    rawHexMeta.find((h) => h.sceneId === 'lands_of_always_winter') ??
    rawHexMeta.find((h) => h.terrain === 'desert') ??
    rawHexMeta[0];
  const robberHexId = nightKingStartHex.id;

  const hexes: Record<string, HexTile> = {};
  const hexOrder: string[] = [];

  for (const meta of rawHexMeta) {
    const numberToken = tokensByHexId[meta.id] ?? null;
    const tokenLetter = lettersByHexId[meta.id] ?? null;
    hexOrder.push(meta.id);
    hexes[meta.id] = {
      id: meta.id,
      q: meta.q,
      r: meta.r,
      terrain: meta.terrain,
      resource: meta.resource,
      sceneId: meta.sceneId,
      numberToken,
      tokenLetter,
      pips: getTokenPips(numberToken),
      hasRobber: meta.id === robberHexId,
    };
  }

  // Final defensive invariant assertion on Red Number Rule
  if (hasAdjacentRedNumbers(hexes, topology)) {
    throw new Error('Invariant violation: adjacent 6/8 tokens detected');
  }

  // 6. Initialize coastal harbors ('classic' keeps canonical order; 'balanced' shuffles types)
  const harborTypes: HarborType[] =
    setupMode === 'classic'
      ? [...presetConfig.harborTypes]
      : shuffleArray(presetConfig.harborTypes, rng);

  let genericOrdinal = 0;
  const harbors: HarborState[] = topology.harborSlots.map((slot, idx) => {
    const type = harborTypes[idx % harborTypes.length];
    const portId = getPortIdForHarborType(
      type,
      type === 'generic' ? genericOrdinal++ : 0
    );
    return {
      id: slot.id,
      portId,
      type,
      ratio: type === 'generic' ? 3 : 2,
      coastalEdgeId: slot.coastalEdgeId,
      vertexIds: [slot.vertexIds[0], slot.vertexIds[1]],
      oceanPos: { x: slot.oceanPos.x, z: slot.oceanPos.z },
      angleY: slot.angleY,
    };
  });

  // 7. Initialize empty vertices and edges
  const vertices: Record<string, VertexState> = {};
  for (const vNode of topology.vertices) {
    vertices[vNode.id] = {
      id: vNode.id,
      building: null,
      harborId: vNode.harborId,
    };
  }

  const edges: Record<string, EdgeState> = {};
  for (const eNode of topology.edges) {
    edges[eNode.id] = {
      id: eNode.id,
      road: null,
    };
  }

  // 8. Initialize bank and 25/34/44-card development deck
  const bank = createInitialBank(mapPreset);
  const devDeck = buildDevelopmentDeck(mapPreset, rng);

  return {
    mapPreset,
    topology,
    hexes,
    hexOrder,
    vertices,
    edges,
    harbors,
    robberHexId,
    bank,
    devDeck,
  };
}
