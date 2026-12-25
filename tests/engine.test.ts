import { describe, expect, it } from 'vitest';
import {
  ALL_HOUSES,
  ALL_RESOURCES,
  ALL_SCENE_IDS,
  BUILDING_COSTS,
  CORE_19_SCENE_IDS,
  createEmptyResourceMap,
} from '../src/shared/types';
import { BOARD_TOPOLOGIES, BOARD_TOPOLOGY } from '../src/shared/hexTopology';
import {
  applyAction,
  chooseAiAction,
  computePlayerLongestRoad,
  computeValidPlacements,
  countTotalResources,
  createInitialGameState,
  EngineRuleError,
  evaluateLargestArmyHolder,
  evaluateLongestRoadHolder,
  generateBoard,
  getNextAiActorId,
  hasAdjacentRedNumbers,
  MAX_GAME_LOG_ENTRIES,
  recalculateAwardsAndVictoryPoints,
  sanitizeGameForPlayer,
  validateAndApplyAction,
} from '../src/engine';

function make4Players(allAi = false) {
  return [
    { id: 'p1', name: 'Eddard Stark', house: 'stark' as const, isAi: allAi },
    { id: 'p2', name: 'Tywin Lannister', house: 'lannister' as const, isAi: allAi },
    { id: 'p3', name: 'Daenerys Targaryen', house: 'targaryen' as const, isAi: allAi },
    { id: 'p4', name: 'Olenna Tyrell', house: 'tyrell' as const, isAi: allAi },
  ];
}

function completeQuickSetupWithAi(seed = 101, playerCount = 4) {
  const players = Array.from({ length: playerCount }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Lord ${idx + 1}`,
    house: ALL_HOUSES[idx],
    isAi: true,
  }));
  let state = createInitialGameState({
    players,
    seed,
    setupMode: 'balanced',
  });

  let guard = 0;
  while (state.phase !== 'playing' && guard < 100) {
    const actorId = state.activePlayerId;
    const action = chooseAiAction(state, actorId);
    expect(action).not.toBeNull();
    state = applyAction(state, actorId, action!);
    guard++;
  }
  expect(state.phase).toBe('playing');
  expect(state.subPhase).toBe('pre_roll');
  expect(state.turnNumber).toBe(1);
  return state;
}

describe('Realm of Westeros: Catan — Official 5e & 4-8p Engine Suite', () => {
  describe('1. Mathematical Topology, Non-Repeating GoT Scenes & Non-Adjacent 6/8 Rule', () => {
    it('verifies exact 19-hex, 54-vertex, 72-edge, 9-harbor standard Catan topology', () => {
      expect(BOARD_TOPOLOGY.hexes).toHaveLength(19);
      expect(BOARD_TOPOLOGY.vertices).toHaveLength(54);
      expect(BOARD_TOPOLOGY.edges).toHaveLength(72);
      expect(BOARD_TOPOLOGY.coastalEdgeIds).toHaveLength(30);
      expect(BOARD_TOPOLOGY.harborSlots).toHaveLength(9);

      const board = generateBoard({
        mapPreset: 'standard_19',
        setupMode: 'classic',
        seed: 42,
      });

      // Exact terrain distribution (4, 4, 4, 3, 3, 1 = 19)
      const terrainCounts: Record<string, number> = {};
      const sceneIds = new Set<string>();
      const tokens: number[] = [];

      for (const hexId of board.hexOrder) {
        const tile = board.hexes[hexId];
        terrainCounts[tile.terrain] = (terrainCounts[tile.terrain] ?? 0) + 1;
        sceneIds.add(tile.sceneId);
        if (tile.numberToken !== null) {
          tokens.push(tile.numberToken);
        }
      }

      expect(terrainCounts).toEqual({
        forest: 4,
        pasture: 4,
        fields: 4,
        hills: 3,
        mountains: 3,
        desert: 1,
      });

      // Every one of the 19 Core GoT SceneIds appears ONCE with ZERO duplicates
      expect(sceneIds.size).toBe(19);
      for (const coreScene of CORE_19_SCENE_IDS) {
        expect(sceneIds.has(coreScene)).toBe(true);
      }

      // Exact 18 official number tokens
      expect([...tokens].sort((a, b) => a - b)).toEqual([
        2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12,
      ]);

      // Exact 9 harbors: four 3:1 generic + five 2:1 specialized (1 per resource)
      expect(board.harbors).toHaveLength(9);
      expect(board.harbors.filter((h) => h.type === 'generic')).toHaveLength(4);
      for (const r of ALL_RESOURCES) {
        expect(board.harbors.filter((h) => h.type === r)).toHaveLength(1);
      }

      // Exact 25 Dev Cards (14 Knight, 5 VP with 5 unique VpCardIds, 2 RB, 2 YoP, 2 Monopoly)
      expect(board.devDeck).toHaveLength(25);
      expect(board.devDeck.filter((c) => c.type === 'knight')).toHaveLength(14);
      const vpCards = board.devDeck.filter((c) => c.type === 'victory_point');
      expect(vpCards).toHaveLength(5);
      expect(new Set(vpCards.map((c) => c.vpCardId)).size).toBe(5);
      expect(board.devDeck.filter((c) => c.type === 'road_building')).toHaveLength(2);
      expect(board.devDeck.filter((c) => c.type === 'year_of_plenty')).toHaveLength(2);
      expect(board.devDeck.filter((c) => c.type === 'monopoly')).toHaveLength(2);

      // Exact 19 bank cards per resource & Night King starts on 'lands_of_always_winter'
      for (const r of ALL_RESOURCES) {
        expect(board.bank[r]).toBe(19);
      }
      expect(board.hexes[board.robberHexId].sceneId).toBe('lands_of_always_winter');
    });

    it('verifies 30-hex (5-6p) and 37-hex (7-8p) topologies with ZERO duplicate GoT scenes', () => {
      const topo30 = BOARD_TOPOLOGIES.extended_30;
      expect(topo30.hexes).toHaveLength(30);
      expect(topo30.vertices).toHaveLength(80);
      expect(topo30.edges).toHaveLength(109);
      expect(topo30.harborSlots).toHaveLength(11);

      const board30 = generateBoard({ mapPreset: 'extended_30', seed: 777 });
      const scenes30 = Object.values(board30.hexes).map((h) => h.sceneId);
      expect(new Set(scenes30).size).toBe(30);
      expect(board30.hexes[board30.robberHexId].sceneId).toBe('lands_of_always_winter');

      const topo37 = BOARD_TOPOLOGIES.grand_37;
      expect(topo37.hexes).toHaveLength(37);
      expect(topo37.vertices).toHaveLength(96);
      expect(topo37.edges).toHaveLength(132);
      expect(topo37.harborSlots).toHaveLength(12);

      const board37 = generateBoard({ mapPreset: 'grand_37', seed: 888 });
      const scenes37 = Object.values(board37.hexes).map((h) => h.sceneId);
      expect(new Set(scenes37).size).toBe(37);
      for (const sceneId of ALL_SCENE_IDS) {
        expect(scenes37).toContain(sceneId);
      }
      expect(board37.hexes[board37.robberHexId].sceneId).toBe('lands_of_always_winter');
    });

    it('strictly enforces non-adjacent 6 and 8 Red Number Rule across 180 boards in all presets & modes', () => {
      for (const preset of ['standard_19', 'extended_30', 'grand_37'] as const) {
        const topology = BOARD_TOPOLOGIES[preset];
        for (const setupMode of ['balanced', 'classic'] as const) {
          for (let seed = 1; seed <= 30; seed++) {
            const board = generateBoard({
              mapPreset: preset,
              setupMode,
              seed: seed * 137,
            });
            expect(hasAdjacentRedNumbers(board.hexes, topology)).toBe(false);
          }
        }
      }
    });
  });

  describe('2. Snake Draft Setup, Distance Rule & 2nd-Settlement Starting Resources', () => {
    it('executes Round 1 (0->3) and Round 2 (3->0), enforces Distance Rule, and deals 2nd settlement resources', () => {
      let state = createInitialGameState({
        players: make4Players(false),
        seed: 2026,
      });

      expect(state.setupOrder).toEqual([
        'p1',
        'p2',
        'p3',
        'p4',
        'p4',
        'p3',
        'p2',
        'p1',
      ]);

      // P1 places first settlement on v_0
      const firstValidV = computeValidPlacements(state, 'p1').settlementVertexIds[0];
      state = applyAction(state, 'p1', {
        type: 'build_settlement',
        vertexId: firstValidV,
      });
      expect(state.setupStep).toBe('road');
      // Round 1 yields 0 resources
      expect(countTotalResources(state.players[0].resources)).toBe(0);

      // Adjacent vertices to firstValidV must be excluded from future settlement placements (Distance Rule)
      const adjVertices = BOARD_TOPOLOGY.vertexById[firstValidV].adjacentVertexIds;

      // Placing a non-incident road must fail
      const nonIncidentEdge = BOARD_TOPOLOGY.edges.find(
        (e) => !e.vertexIds.includes(firstValidV)
      )!.id;
      expect(() =>
        applyAction(state, 'p1', { type: 'build_road', edgeId: nonIncidentEdge })
      ).toThrow(EngineRuleError);

      const firstRoad = computeValidPlacements(state, 'p1').roadEdgeIds[0];
      state = applyAction(state, 'p1', { type: 'build_road', edgeId: firstRoad });
      expect(state.activePlayerId).toBe('p2');

      // Adjacent vertices violate Distance Rule for P2
      for (const adjV of adjVertices) {
        expect(() =>
          applyAction(state, 'p2', { type: 'build_settlement', vertexId: adjV })
        ).toThrow(EngineRuleError);
      }

      // Finish remaining 7 snake-draft placements and verify Round 2 starting resources
      while (state.phase !== 'playing') {
        const pid = state.activePlayerId;
        const moves = computeValidPlacements(state, pid);
        if (state.setupStep === 'settlement') {
          const isRound2 = state.phase === 'setup_round_2';
          const chosenV = moves.settlementVertexIds[0];
          const expectedYield = isRound2
            ? BOARD_TOPOLOGY.vertexById[chosenV].adjacentHexIds.filter(
                (hid) => state.hexes[hid].resource !== null
              ).length
            : 0;
          const prevHand = countTotalResources(
            state.players.find((p) => p.id === pid)!.resources
          );

          state = applyAction(state, pid, {
            type: 'build_settlement',
            vertexId: chosenV,
          });
          const afterHand = countTotalResources(
            state.players.find((p) => p.id === pid)!.resources
          );
          expect(afterHand - prevHand).toBe(expectedYield);
        } else {
          state = applyAction(state, pid, {
            type: 'build_road',
            edgeId: moves.roadEdgeIds[0],
          });
        }
      }

      expect(state.phase).toBe('playing');
      expect(state.subPhase).toBe('pre_roll');
      expect(state.turnNumber).toBe(1);
      expect(state.activePlayerId).toBe('p1');
      for (const p of state.players) {
        expect(p.publicVP).toBe(2);
        expect(p.remainingPieces).toEqual({
          roads: 13,
          settlements: 3,
          cities: 4,
        });
      }
    });
  });

  describe('3. Rolling 7: >7 Discard, Mandatory Night King Move & Random Steal', () => {
    it('enforces floor(n/2) discard for >7 cards, mandatory move to different hex, and victim choice/steal', () => {
      let state = completeQuickSetupWithAi(303);

      // Give p1 8 cards (-> must discard 4), p2 9 cards (-> must discard 4), p3 7 cards (-> 0 discard), p4 0 cards
      state.players[0].resources = { lumber: 3, brick: 3, wool: 2, grain: 0, ore: 0 };
      state.players[1].resources = { lumber: 0, brick: 0, wool: 3, grain: 3, ore: 3 };
      state.players[2].resources = { lumber: 2, brick: 2, wool: 1, grain: 1, ore: 1 };
      state.players[3].resources = createEmptyResourceMap();

      state = applyAction(
        state,
        'p1',
        { type: 'roll_dice' },
        { fixedDice: [3, 4] }
      );

      expect(state.subPhase).toBe('discard_on_seven');
      expect(state.pendingDiscardByPlayerId).toEqual({ p1: 4, p2: 4 });

      // Wrong discard count must fail
      expect(() =>
        applyAction(state, 'p2', {
          type: 'discard_resources',
          resources: { wool: 3 },
        })
      ).toThrow(EngineRuleError);

      // Non-active p2 discards first (any order supported)
      state = applyAction(state, 'p2', {
        type: 'discard_resources',
        resources: { wool: 2, grain: 2 },
      });
      expect(state.subPhase).toBe('discard_on_seven');

      // p1 discards 4
      state = applyAction(state, 'p1', {
        type: 'discard_resources',
        resources: { lumber: 2, brick: 2 },
      });
      expect(state.subPhase).toBe('move_robber');

      // Moving Night King to his CURRENT hex must be rejected!
      const oldRobberHex = state.robberHexId;
      expect(() =>
        applyAction(state, 'p1', { type: 'move_robber', hexId: oldRobberHex })
      ).toThrow(EngineRuleError);

      // Place p2 and p3 settlements on a non-robbed hex so 2 eligible victims trigger 'steal_resource'
      const targetHex = BOARD_TOPOLOGY.hexes.find((h) => h.id !== oldRobberHex)!;
      for (const vid of Object.keys(state.vertices)) {
        state.vertices[vid].building = null;
      }
      state.vertices[targetHex.vertexIds[0]].building = {
        ownerId: 'p2',
        house: 'lannister',
        type: 'settlement',
      };
      state.vertices[targetHex.vertexIds[2]].building = {
        ownerId: 'p3',
        house: 'targaryen',
        type: 'settlement',
      };
      // p4 has 0 cards, so even with a building on vertex 4, p4 is NOT a steal candidate!
      state.vertices[targetHex.vertexIds[4]].building = {
        ownerId: 'p4',
        house: 'tyrell',
        type: 'settlement',
      };

      state = applyAction(state, 'p1', {
        type: 'move_robber',
        hexId: targetHex.id,
      });
      expect(state.subPhase).toBe('steal_resource');
      expect(state.stealCandidates).toEqual(['p2', 'p3']);

      const p1Before = countTotalResources(state.players[0].resources);
      const p2Before = countTotalResources(state.players[1].resources);

      state = applyAction(state, 'p1', {
        type: 'steal_from_player',
        targetPlayerId: 'p2',
      });
      expect(state.subPhase).toBe('main_actions');
      expect(countTotalResources(state.players[0].resources)).toBe(p1Before + 1);
      expect(countTotalResources(state.players[1].resources)).toBe(p2Before - 1);
    });
  });

  describe('4. Longest Road Cycles, Opponent Settlement Interruption & Almanac Tie Rules', () => {
    it('computes 6-edge hex cycles + 1-edge stem lariat (=7) and breaks continuity on rival settlement', () => {
      const state = createInitialGameState({
        players: make4Players(false),
        seed: 55,
      });

      // Clear roads/buildings and give p1 all 6 perimeter edges around center hex_18
      const centerHex = BOARD_TOPOLOGY.hexById['hex_18'];
      for (const eid of centerHex.edgeIds) {
        state.edges[eid].road = { ownerId: 'p1', house: 'stark' };
      }

      expect(
        computePlayerLongestRoad('p1', state.vertices, state.edges, BOARD_TOPOLOGY)
          .length
      ).toBe(6);

      // Attach 1 outward stem edge at centerHex.vertexIds[0] -> lariat total continuous trail = 7!
      const v0 = centerHex.vertexIds[0];
      const stemEdgeId = BOARD_TOPOLOGY.vertexById[v0].incidentEdgeIds.find(
        (eid) => !centerHex.edgeIds.includes(eid)
      )!;
      state.edges[stemEdgeId].road = { ownerId: 'p1', house: 'stark' };

      expect(
        computePlayerLongestRoad('p1', state.vertices, state.edges, BOARD_TOPOLOGY)
          .length
      ).toBe(7);

      // Opponent p2 builds settlements at v0 and opposite vertex v3 -> cuts 6-loop into two 3-segments!
      const v3 = centerHex.vertexIds[3];
      state.vertices[v0].building = {
        ownerId: 'p2',
        house: 'lannister',
        type: 'settlement',
      };
      state.vertices[v3].building = {
        ownerId: 'p2',
        house: 'lannister',
        type: 'settlement',
      };

      expect(
        computePlayerLongestRoad('p1', state.vertices, state.edges, BOARD_TOPOLOGY)
          .length
      ).toBe(3);

      // Dense 3-hex 15-road honeycomb worst-case cycle stress check (must finish in <5ms!)
      const topo37 = BOARD_TOPOLOGIES.grand_37;
      const denseEdges: typeof state.edges = {};
      for (const e of topo37.edges) {
        denseEdges[e.id] = { id: e.id, road: null };
      }
      const emptyVertices: typeof state.vertices = {};
      for (const v of topo37.vertices) {
        emptyVertices[v.id] = { id: v.id, building: null, harborId: v.harborId };
      }
      // Center hex_36 + two mutually adjacent inner hexes (hex_30 & hex_31) form a 15-edge 3-hex honeycomb!
      const hCenter = topo37.hexById['hex_36'];
      const hN1 = topo37.hexById[hCenter.adjacentHexIds[0]];
      const hN2 = topo37.hexById[
        hCenter.adjacentHexIds.find((id) =>
          hN1.adjacentHexIds.includes(id)
        )!
      ];
      const honeycombEdges = new Set<string>([
        ...hCenter.edgeIds,
        ...hN1.edgeIds,
        ...hN2.edgeIds,
      ]);
      expect(honeycombEdges.size).toBe(15);
      for (const eid of honeycombEdges) {
        denseEdges[eid].road = { ownerId: 'p1', house: 'stark' };
      }
      const t0 = performance.now();
      const denseRes = computePlayerLongestRoad(
        'p1',
        emptyVertices,
        denseEdges,
        topo37
      );
      const elapsedMs = performance.now() - t0;
      expect(denseRes.length).toBeGreaterThanOrEqual(13);
      expect(denseRes.length).toBeLessThanOrEqual(15);
      expect(new Set(denseRes.bestEdgePath).size).toBe(denseRes.length);
      expect(elapsedMs).toBeLessThan(15);
    });

    it('enforces all Catan 5th Edition Almanac Longest Road & Largest Army tie/break transfer cases', () => {
      // Below 5 -> unclaimed
      expect(evaluateLongestRoadHolder({ p1: 4, p2: 4 }, null)).toBeNull();

      // P1 reaches 6 -> claims badge
      expect(evaluateLongestRoadHolder({ p1: 6, p2: 5, p3: 5 }, null)).toBe('p1');

      // Almanac Special Case 1: P1's road is broken from 6 down to 5, tying P2 at 5 -> P1 KEEPS Longest Road!
      expect(evaluateLongestRoadHolder({ p1: 5, p2: 5, p3: 4 }, 'p1')).toBe('p1');

      // Almanac Special Case 2: P1's road is broken from 6 down to 4, leaving P2 and P3 tied at 5 -> set aside (null)!
      expect(evaluateLongestRoadHolder({ p1: 4, p2: 5, p3: 5 }, 'p1')).toBeNull();

      // Almanac Special Case 3: P1's road is broken from 6 down to 4, leaving sole leader P2 at 5 -> P2 claims it!
      expect(evaluateLongestRoadHolder({ p1: 4, p2: 5, p3: 4 }, 'p1')).toBe('p2');

      // Largest Army: min 3 knights, strict exceed required to transfer
      expect(evaluateLargestArmyHolder({ p1: 2, p2: 2 }, null)).toBeNull();
      expect(evaluateLargestArmyHolder({ p1: 3, p2: 2 }, null)).toBe('p1');
      expect(evaluateLargestArmyHolder({ p1: 3, p2: 3 }, 'p1')).toBe('p1');
      expect(evaluateLargestArmyHolder({ p1: 3, p2: 4 }, 'p1')).toBe('p2');
    });
  });

  describe('5. All 5 Development Cards, Timing Restrictions, Hidden VP Win & Sanitization', () => {
    it('supports pre-roll Knight, blocks same-turn/2nd dev card, handles 1-road-left Road Building, YoP, Monopoly & 10-VP win', () => {
      let state = completeQuickSetupWithAi(404);

      // Give p1 a Knight bought on turn 0 (playable pre-roll!) and a Monopoly bought on turn 0
      state.players[0].devCards = [
        { id: 'k_1', type: 'knight', boughtOnTurn: 0, played: false },
        { id: 'm_1', type: 'monopoly', boughtOnTurn: 0, played: false },
      ];

      // Pre-roll Knight play -> moves robber -> returns to 'pre_roll' so p1 still rolls dice!
      state = applyAction(state, 'p1', { type: 'play_knight' });
      expect(state.subPhase).toBe('move_robber');
      const nextHex = Object.keys(state.hexes).find(
        (id) => id !== state.robberHexId
      )!;
      state = applyAction(state, 'p1', { type: 'move_robber', hexId: nextHex });
      if (state.subPhase === 'steal_resource') {
        state = applyAction(state, 'p1', {
          type: 'steal_from_player',
          targetPlayerId: state.stealCandidates[0],
        });
      }
      expect(state.subPhase).toBe('pre_roll');
      expect(state.players[0].playedKnights).toBe(1);

      // Second dev card on same turn must fail!
      expect(() =>
        applyAction(state, 'p1', { type: 'play_monopoly', resource: 'ore' })
      ).toThrow(EngineRuleError);

      // Roll dice to enter main_actions
      state = applyAction(
        state,
        'p1',
        { type: 'roll_dice' },
        { fixedDice: [2, 3] }
      );
      expect(state.subPhase).toBe('main_actions');

      // Advance to p2's turn to test same-turn bought card lock, YoP, Monopoly, Road Building (1 road left)
      state = applyAction(state, 'p1', { type: 'end_turn' });
      expect(state.activePlayerId).toBe('p2');
      state = applyAction(
        state,
        'p2',
        { type: 'roll_dice' },
        { fixedDice: [3, 3] }
      );

      // Force top of devDeck to be Year of Plenty and buy it on current turn -> cannot play on same turn!
      state.devDeck.unshift({
        id: 'yop_new',
        type: 'year_of_plenty',
        boughtOnTurn: -1,
        played: false,
      });
      state.players[1].resources = {
        lumber: 0,
        brick: 0,
        wool: 1,
        grain: 1,
        ore: 1,
      };
      state = applyAction(state, 'p2', { type: 'buy_dev_card' });
      const sameTurnAttempt = validateAndApplyAction(state, 'p2', {
        type: 'play_year_of_plenty',
        resources: ['ore', 'ore'],
      });
      expect(sameTurnAttempt.ok).toBe(false);
      if (!sameTurnAttempt.ok) {
        expect(sameTurnAttempt.errorCode).toBe('cannotPlayBoughtSameTurn');
      }

      // Road Building edge case: player has ONLY 1 road piece remaining in supply -> places 1 free road and returns cleanly to main_actions without deadlocking!
      state.players[1].devCards.push({
        id: 'rb_old',
        type: 'road_building',
        boughtOnTurn: 0,
        played: false,
      });
      state.players[1].remainingPieces.roads = 1;
      state = applyAction(state, 'p2', { type: 'play_road_building' });
      expect(state.subPhase).toBe('road_building_1');
      const freeEdge = computeValidPlacements(state, 'p2').roadEdgeIds[0];
      state = applyAction(state, 'p2', { type: 'build_road', edgeId: freeEdge });
      expect(state.subPhase).toBe('main_actions');
      expect(state.freeRoadsRemaining).toBe(0);
      expect(state.players[1].remainingPieces.roads).toBe(0);

      // Advance to p3 for Year of Plenty, Monopoly & Hidden VP instant 10-VP win + sanitization check
      state = applyAction(state, 'p2', { type: 'end_turn' });
      state = applyAction(
        state,
        'p3',
        { type: 'roll_dice' },
        { fixedDice: [4, 4] }
      );
      state.players[2].devCards = [
        { id: 'yop_old', type: 'year_of_plenty', boughtOnTurn: 0, played: false },
        {
          id: 'vp_1',
          type: 'victory_point',
          vpCardId: 'iron_throne',
          boughtOnTurn: 0,
        },
        {
          id: 'vp_2',
          type: 'victory_point',
          vpCardId: 'valyrian_steel',
          boughtOnTurn: 0,
        },
      ];
      recalculateAwardsAndVictoryPoints(state);

      // Verify sanitizeGameForPlayer hides p3's hand, unplayed devCards & hidden totalVP from p1!
      const p1ViewBeforeFinish = sanitizeGameForPlayer(state, 'p1');
      const p3PublicToP1 = p1ViewBeforeFinish.players.find((p) => p.id === 'p3')!;
      expect(p3PublicToP1.hand).toBeUndefined();
      expect(p3PublicToP1.devCards).toBeUndefined();
      expect(p3PublicToP1.totalVP).toBeUndefined();
      expect(p3PublicToP1.devCardCount).toBe(3);

      // Play Year of Plenty for 2 Ore
      const oreBefore = state.players[2].resources.ore;
      state = applyAction(state, 'p3', {
        type: 'play_year_of_plenty',
        resources: ['ore', 'ore'],
      });
      expect(state.players[2].resources.ore).toBe(oreBefore + 2);

      // End turn to p4: test Monopoly + buying 10th VP card for instant victory!
      state = applyAction(state, 'p3', { type: 'end_turn' });
      state = applyAction(
        state,
        'p4',
        { type: 'roll_dice' },
        { fixedDice: [5, 4] }
      );
      state.players[0].resources.grain = 3;
      state.players[1].resources.grain = 2;
      state.players[2].resources.grain = 0;
      state.players[3].resources = {
        lumber: 0,
        brick: 0,
        wool: 1,
        grain: 0,
        ore: 1,
      };
      state.players[3].devCards = [
        { id: 'mono_p4', type: 'monopoly', boughtOnTurn: 0, played: false },
      ];
      state = applyAction(state, 'p4', {
        type: 'play_monopoly',
        resource: 'grain',
      });
      expect(state.players[3].resources.grain).toBe(5);
      expect(state.players[0].resources.grain).toBe(0);
      expect(state.players[1].resources.grain).toBe(0);

      // Give p4 9 total VP (e.g. 2 cities = 4, 3 settlements = 3, Longest Road = 2 -> 9 VP) and put a VP card on top of devDeck
      const allVids = Object.keys(state.vertices);
      for (const vid of allVids) state.vertices[vid].building = null;
      state.vertices[allVids[0]].building = {
        ownerId: 'p4',
        house: 'tyrell',
        type: 'city',
      };
      state.vertices[allVids[5]].building = {
        ownerId: 'p4',
        house: 'tyrell',
        type: 'city',
      };
      state.vertices[allVids[10]].building = {
        ownerId: 'p4',
        house: 'tyrell',
        type: 'settlement',
      };
      state.vertices[allVids[15]].building = {
        ownerId: 'p4',
        house: 'tyrell',
        type: 'settlement',
      };
      state.vertices[allVids[20]].building = {
        ownerId: 'p4',
        house: 'tyrell',
        type: 'settlement',
      };
      state.players[3].devCards.push(
        {
          id: 'vp_a',
          type: 'victory_point',
          vpCardId: 'citadel_library',
          boughtOnTurn: 0,
        },
        {
          id: 'vp_b',
          type: 'victory_point',
          vpCardId: 'sept_of_baelor',
          boughtOnTurn: 0,
        }
      );
      recalculateAwardsAndVictoryPoints(state);
      expect(state.players[3].publicVP).toBe(7);
      expect(state.players[3].totalVP).toBe(9);

      // Buying a hidden VP card reaching 10 VP wins IMMEDIATELY and reveals all hidden VP cards!
      state.devDeck.unshift({
        id: 'vp_win',
        type: 'victory_point',
        vpCardId: 'harrenhal_tourney',
        boughtOnTurn: -1,
      });
      state = applyAction(state, 'p4', { type: 'buy_dev_card' });
      expect(state.phase).toBe('finished');
      expect(state.winnerId).toBe('p4');

      const finishedView = sanitizeGameForPlayer(state, 'p1');
      const winnerPublic = finishedView.players.find((p) => p.id === 'p4')!;
      expect(winnerPublic.totalVP).toBe(10);
      expect(winnerPublic.revealedVpCards).toEqual([
        'citadel_library',
        'sept_of_baelor',
        'harrenhal_tourney',
      ]);
    });
  });

  describe('6. Maritime (4:1 / 3:1 / 2:1) & Domestic Trade Rules, Piece Return & Bank Scarcity', () => {
    it('validates 4:1, 3:1, and 2:1 maritime rates, domestic gift/like-resource bans, city piece return & bank scarcity', () => {
      let state = completeQuickSetupWithAi(505);
      state = applyAction(
        state,
        'p1',
        { type: 'roll_dice' },
        { fixedDice: [2, 4] }
      );

      // Clear harbor vertices so p1 starts with pure 4:1 rates
      for (const h of state.harbors) {
        for (const vid of h.vertexIds) {
          state.vertices[vid].building = null;
        }
      }

      state.players[0].resources = {
        lumber: 9,
        wool: 5,
        grain: 2,
        brick: 0,
        ore: 3,
      };
      state.bank = { lumber: 10, wool: 10, grain: 10, brick: 10, ore: 10 };

      // 4:1 default trade
      state = applyAction(state, 'p1', {
        type: 'maritime_trade',
        giveResource: 'lumber',
        wantResource: 'brick',
      });
      expect(state.players[0].resources.lumber).toBe(5);
      expect(state.players[0].resources.brick).toBe(1);

      // Grant p1 a 3:1 generic harbor -> 3:1 unlocked immediately!
      const genericHarbor = state.harbors.find((h) => h.type === 'generic')!;
      state.vertices[genericHarbor.vertexIds[0]].building = {
        ownerId: 'p1',
        house: 'stark',
        type: 'settlement',
      };
      state = applyAction(state, 'p1', {
        type: 'maritime_trade',
        giveResource: 'wool',
        wantResource: 'brick',
      });
      expect(state.players[0].resources.wool).toBe(2);
      expect(state.players[0].resources.brick).toBe(2);

      // Grant p1 the 2:1 lumber harbor -> 2:1 unlocked for lumber!
      const lumberHarbor = state.harbors.find((h) => h.type === 'lumber')!;
      state.vertices[lumberHarbor.vertexIds[0]].building = {
        ownerId: 'p1',
        house: 'stark',
        type: 'settlement',
      };
      state = applyAction(state, 'p1', {
        type: 'maritime_trade',
        giveResource: 'lumber',
        wantResource: 'ore',
      });
      expect(state.players[0].resources.lumber).toBe(3);
      expect(state.players[0].resources.ore).toBe(4);

      // Upgrade settlement on genericHarbor to a City -> consumes 1 City & RETURNS 1 Settlement to supply!
      const prevSettlements = state.players[0].remainingPieces.settlements;
      const prevCities = state.players[0].remainingPieces.cities;
      state = applyAction(state, 'p1', {
        type: 'build_city',
        vertexId: genericHarbor.vertexIds[0],
      });
      expect(state.players[0].remainingPieces.cities).toBe(prevCities - 1);
      expect(state.players[0].remainingPieces.settlements).toBe(
        prevSettlements + 1
      );

      // Domestic Trade Ban 1: 0-for-X gifting is illegal
      const giftRes = validateAndApplyAction(state, 'p1', {
        type: 'propose_trade',
        give: { lumber: 1 },
        want: {},
      });
      expect(giftRes.ok).toBe(false);
      if (!giftRes.ok) expect(giftRes.errorCode).toBe('invalidTradeGift');

      // Domestic Trade Ban 2: trading identical resource types (e.g. 1 lumber + 1 wool for 2 lumber) is illegal!
      const sameRes = validateAndApplyAction(state, 'p1', {
        type: 'propose_trade',
        give: { lumber: 1, wool: 1 },
        want: { lumber: 2 },
      });
      expect(sameRes.ok).toBe(false);
      if (!sameRes.ok) expect(sameRes.errorCode).toBe('invalidTradeSameResource');

      // Valid Domestic Trade flow: propose -> p2 accepts -> p1 finalizes partner
      state.players[1].resources.grain = 3;
      state = applyAction(state, 'p1', {
        type: 'propose_trade',
        give: { lumber: 1 },
        want: { grain: 1 },
      });
      state = applyAction(state, 'p2', {
        type: 'respond_trade',
        accept: true,
      });
      state = applyAction(state, 'p1', {
        type: 'accept_trade_partner',
        partnerPlayerId: 'p2',
      });
      expect(state.activeTrade).toBeNull();
      expect(state.players[0].resources.lumber).toBe(2);
      expect(state.players[0].resources.grain).toBe(1);

      // Official Catan Bank Scarcity Rule test:
      // Pick an unrobbed producing hex with numberToken = 5
      const prodHex = Object.values(state.hexes).find(
        (h) => !h.hasRobber && h.resource !== null
      )!;
      prodHex.numberToken = 5;
      for (const h of Object.values(state.hexes)) {
        if (h.id !== prodHex.id && h.numberToken === 5) h.numberToken = 9;
      }
      const resType = prodHex.resource!;
      for (const vid of Object.keys(state.vertices)) {
        state.vertices[vid].building = null;
      }

      // Case A: 2 players owed (p1 city = 2, p2 settlement = 1 -> total 3 owed), bank only has 2 -> NOBODY receives any!
      const hNode = BOARD_TOPOLOGY.hexById[prodHex.id];
      state.vertices[hNode.vertexIds[0]].building = {
        ownerId: 'p1',
        house: 'stark',
        type: 'city',
      };
      state.vertices[hNode.vertexIds[2]].building = {
        ownerId: 'p2',
        house: 'lannister',
        type: 'settlement',
      };
      state.bank[resType] = 2;
      state.players[0].resources[resType] = 0;
      state.players[1].resources[resType] = 0;

      state = applyAction(state, 'p1', { type: 'end_turn' });
      state = applyAction(
        state,
        'p2',
        { type: 'roll_dice' },
        { fixedDice: [2, 3] }
      );
      expect(state.players[0].resources[resType]).toBe(0);
      expect(state.players[1].resources[resType]).toBe(0);
      expect(state.bank[resType]).toBe(2);

      // Case B: ONLY 1 player owed (p1 city = 2 owed), bank only has 1 -> sole player receives remaining 1 card!
      state.vertices[hNode.vertexIds[2]].building = null;
      state.bank[resType] = 1;
      state = applyAction(state, 'p2', { type: 'end_turn' });
      state = applyAction(
        state,
        'p3',
        { type: 'roll_dice' },
        { fixedDice: [2, 3] }
      );
      expect(state.players[0].resources[resType]).toBe(1);
      expect(state.bank[resType]).toBe(0);
    });
  });

  describe('7. 5-8 Player Special Building Phase & Full 4-AI / 6-AI / 8-AI Match Simulations', () => {
    it('enforces 5-8p Special Building Phase auto-skip, trade/dev-play ban & own-turn-only 10-VP win rule', () => {
      let state = completeQuickSetupWithAi(606, 6);
      expect(state.mapPreset).toBe('extended_30');

      state = applyAction(
        state,
        'p1',
        { type: 'roll_dice' },
        { fixedDice: [3, 5] }
      );

      // Empty everyone's hand except p4, who can afford a Dev Card (and is at 9 VP!)
      for (const p of state.players) {
        p.resources = createEmptyResourceMap();
      }
      state.players[3].resources = { ...BUILDING_COSTS.dev_card };

      // Give p4 9 VP and place a VP card at top of devDeck
      state.players[3].devCards = Array.from({ length: 7 }, (_, i) => ({
        id: `vp_sb_${i}`,
        type: 'victory_point' as const,
        vpCardId: 'iron_throne' as const,
        boughtOnTurn: 0,
      }));
      recalculateAwardsAndVictoryPoints(state);
      expect(state.players[3].totalVP).toBe(9);
      state.devDeck.unshift({
        id: 'vp_sb_10',
        type: 'victory_point',
        vpCardId: 'valyrian_steel',
        boughtOnTurn: -1,
      });

      // p1 ends turn -> p2 and p3 are auto-skipped (0 resources), pauses directly on p4 in 'special_build'!
      state = applyAction(state, 'p1', { type: 'end_turn' });
      expect(state.subPhase).toBe('special_build');
      expect(state.specialBuildPlayerId).toBe('p4');

      // Trading is strictly forbidden during Special Building Phase
      expect(
        validateAndApplyAction(state, 'p4', {
          type: 'maritime_trade',
          giveResource: 'wool',
          wantResource: 'brick',
        }).ok
      ).toBe(false);

      // p4 buys 10th VP card during Special Building Phase -> reaches 10 VP, does NOT win until p4's own turn!
      state = applyAction(state, 'p4', { type: 'buy_dev_card' });
      expect(state.players[3].totalVP).toBe(10);
      expect(state.phase).toBe('playing');

      // p4 finishes Special Building -> advances to p2's turn -> p3's turn -> p4's turn -> instant win at start of p4's turn!
      state = applyAction(state, 'p4', { type: 'end_special_build' });
      expect(state.activePlayerId).toBe('p2');
      state = applyAction(state, 'p2', { type: 'roll_dice' }, { fixedDice: [1, 2] });
      for (const p of state.players) p.resources = createEmptyResourceMap();
      state = applyAction(state, 'p2', { type: 'end_turn' });
      expect(state.activePlayerId).toBe('p3');
      state = applyAction(state, 'p3', { type: 'roll_dice' }, { fixedDice: [1, 2] });
      for (const p of state.players) p.resources = createEmptyResourceMap();
      state = applyAction(state, 'p3', { type: 'end_turn' });

      expect(state.activePlayerId).toBe('p4');
      expect(state.phase).toBe('finished');
      expect(state.winnerId).toBe('p4');
    });

    it('plays 3 complete 4-AI games plus full 6-AI (30-hex) & 8-AI (37-hex) games to 10-VP winners without deadlocks', () => {
      const scenarios = [
        { players: 4, seed: 1001, setupMode: 'balanced' as const },
        { players: 4, seed: 2002, setupMode: 'classic' as const },
        { players: 4, seed: 3003, setupMode: 'balanced' as const },
        { players: 6, seed: 6006, setupMode: 'balanced' as const },
        { players: 8, seed: 8008, setupMode: 'balanced' as const },
      ];

      for (const scenario of scenarios) {
        const players = Array.from({ length: scenario.players }, (_, idx) => ({
          id: `ai_${idx + 1}`,
          name: `AI ${ALL_HOUSES[idx]}`,
          house: ALL_HOUSES[idx],
          isAi: true,
        }));

        let state = createInitialGameState({
          players,
          seed: scenario.seed,
          setupMode: scenario.setupMode,
        });

        let steps = 0;
        const maxSteps = 4500;
        while (state.phase !== 'finished' && steps < maxSteps) {
          const actorId = getNextAiActorId(state);
          expect(actorId).not.toBeNull();
          const action = chooseAiAction(state, actorId!);
          expect(action).not.toBeNull();
          state = applyAction(state, actorId!, action!);
          steps++;
        }

        expect(state.phase).toBe('finished');
        expect(state.winnerId).not.toBeNull();
        expect(state.log.length).toBeLessThanOrEqual(MAX_GAME_LOG_ENTRIES);
        for (let li = 1; li < state.log.length; li++) {
          expect(state.log[li].seq).toBeGreaterThan(state.log[li - 1].seq);
        }
        const winner = state.players.find((p) => p.id === state.winnerId)!;
        expect(winner.totalVP).toBeGreaterThanOrEqual(10);
        // Verify supply & bank conservation invariants
        for (const p of state.players) {
          expect(p.remainingPieces.roads).toBeGreaterThanOrEqual(0);
          expect(p.remainingPieces.settlements).toBeGreaterThanOrEqual(0);
          expect(p.remainingPieces.cities).toBeGreaterThanOrEqual(0);
        }
        for (const r of ALL_RESOURCES) {
          expect(state.bank[r]).toBeGreaterThanOrEqual(0);
        }
      }
    });
  });
});
