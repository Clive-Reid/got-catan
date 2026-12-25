import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import {
  ALL_RESOURCES,
  ClientGameView,
  ClientMessage,
  DiceRollEvent,
  PublicRoomSummary,
  ResourceType,
  RoomLobbyState,
  ServerInfoResponse,
  ServerMessage,
} from '../src/shared/types';
import { BOARD_TOPOLOGY } from '../src/shared/hexTopology';
import { startServer, WesterosServerHandle } from '../src/server/index';

/**
 * Lightweight stateful WebSocket test client capturing ordered server frames
 * and providing promise-based waiters with clear timeout diagnostics.
 */
class TestWsClient {
  public readonly ws: WebSocket;
  public readonly messages: ServerMessage[] = [];
  public playerId: string | null = null;
  public playerToken: string | null = null;
  public roomCode: string | null = null;
  public lobby: RoomLobbyState | null = null;
  public game: ClientGameView | null = null;
  public diceEvents: { roll: DiceRollEvent; producingHexIds: string[] }[] = [];
  private waiters: {
    predicate: (msg: ServerMessage) => boolean;
    resolve: (msg: ServerMessage) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8')) as ServerMessage;
      this.messages.push(msg);

      if (msg.type === 'room_joined') {
        this.roomCode = msg.roomCode;
        this.playerId = msg.playerId;
        this.playerToken = msg.playerToken;
        this.lobby = msg.lobby;
        if (msg.game) this.game = msg.game;
      } else if (msg.type === 'lobby_state') {
        this.lobby = msg.lobby;
      } else if (msg.type === 'game_state') {
        this.game = msg.game;
        if (msg.lobby) this.lobby = msg.lobby;
      } else if (msg.type === 'dice_rolled') {
        this.diceEvents.push({
          roll: msg.roll,
          producingHexIds: msg.producingHexIds,
        });
      }

      const remaining: typeof this.waiters = [];
      for (const waiter of this.waiters) {
        if (waiter.predicate(msg)) {
          clearTimeout(waiter.timer);
          waiter.resolve(msg);
        } else {
          remaining.push(waiter);
        }
      }
      this.waiters = remaining;
    });
  }

  public static async connect(url: string): Promise<TestWsClient> {
    const ws = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', (err) => reject(err));
    });
    return new TestWsClient(ws);
  }

  public send(msg: ClientMessage): void {
    this.ws.send(JSON.stringify(msg));
  }

  public waitFor(
    predicate: (msg: ServerMessage) => boolean,
    label = 'server message',
    timeoutMs = 5000
  ): Promise<ServerMessage> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w.timer !== timer);
        reject(
          new Error(
            `Timed out waiting for ${label} (received ${this.messages.length} msgs, last=${this.messages[this.messages.length - 1]?.type ?? 'none'})`
          )
        );
      }, timeoutMs);
      this.waiters.push({ predicate, resolve, reject, timer });
    });
  }

  public waitForCondition(
    check: () => boolean,
    label = 'condition',
    timeoutMs = 5000
  ): Promise<void> {
    if (check()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w.timer !== timer);
        reject(new Error(`Timed out waiting for condition: ${label}`));
      }, timeoutMs);
      this.waiters.push({
        predicate: () => check(),
        resolve: () => resolve(),
        reject,
        timer,
      });
    });
  }

  public async close(): Promise<void> {
    for (const w of this.waiters) {
      clearTimeout(w.timer);
    }
    this.waiters = [];
    if (
      this.ws.readyState === WebSocket.OPEN ||
      this.ws.readyState === WebSocket.CONNECTING
    ) {
      await new Promise<void>((resolve) => {
        this.ws.once('close', () => resolve());
        this.ws.close();
      });
    }
  }
}

function getFirstResourceInHand(
  game: ClientGameView,
  playerId: string,
  exclude?: ResourceType
): ResourceType | null {
  const self = game.players.find((p) => p.id === playerId);
  if (!self?.hand) return null;
  for (const r of ALL_RESOURCES) {
    if (r !== exclude && self.hand[r] > 0) {
      return r;
    }
  }
  return null;
}

describe('Westeros Catan HTTP + WebSocket Multiplayer Server', () => {
  let handle: WesterosServerHandle;
  let baseUrl: string;
  let wsUrl: string;
  const openClients: TestWsClient[] = [];

  async function connectClient(): Promise<TestWsClient> {
    const client = await TestWsClient.connect(wsUrl);
    openClients.push(client);
    return client;
  }

  beforeAll(async () => {
    handle = await startServer({
      port: 0,
      host: '127.0.0.1',
      aiStepDelayMs: [20, 40],
      heartbeatIntervalMs: 0,
    });
    baseUrl = `http://127.0.0.1:${handle.port}`;
    wsUrl = `ws://127.0.0.1:${handle.port}/ws`;
  });

  afterAll(async () => {
    await Promise.all(openClients.map((c) => c.close()));
    await handle.close();
  });

  it('serves /api/server-info with bound port & LAN URLs and /api/rooms', async () => {
    const infoRes = await fetch(`${baseUrl}/api/server-info`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as ServerInfoResponse;

    expect(info.ok).toBe(true);
    expect(info.port).toBe(handle.port);
    expect(info.localUrl).toBe(`http://127.0.0.1:${handle.port}`);
    expect(Array.isArray(info.lanUrls)).toBe(true);
    expect(info.activeRooms).toBe(0);

    const roomsRes = await fetch(`${baseUrl}/api/rooms`);
    expect(roomsRes.status).toBe(200);
    const roomsJson = (await roomsRes.json()) as {
      ok: boolean;
      rooms: PublicRoomSummary[];
    };
    expect(roomsJson.ok).toBe(true);
    expect(roomsJson.rooms).toEqual([]);
  });

  it('runs a full 3-human + 1-AI match: room setup, house switch, sanitized views, snake draft, dice roll, domestic trade, and reconnect', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();

    // 1. Create room (Host = c1, House Stark, 4 seats)
    const c1JoinedP = c1.waitFor((m) => m.type === 'room_joined', 'c1 room_joined');
    c1.send({
      type: 'create_room',
      playerName: 'Eddard',
      house: 'stark',
      maxSeats: 4,
      setupMode: 'balanced',
    });
    const c1Joined = await c1JoinedP;
    expect(c1Joined.type).toBe('room_joined');
    expect(c1.roomCode).toMatch(/^[A-Z0-9]{4}$/);
    expect(c1.playerId).toBeTruthy();
    expect(c1.playerToken).toBeTruthy();

    const roomCode = c1.roomCode!;

    // Verify /api/rooms shows the new room
    const roomsRes = await fetch(`${baseUrl}/api/rooms`);
    const roomsBody = (await roomsRes.json()) as {
      ok: boolean;
      rooms: PublicRoomSummary[];
    };
    expect(roomsBody.rooms.some((r) => r.roomCode === roomCode)).toBe(true);

    // 2. Join room as c2 (Lannister) and c3 (Targaryen)
    const c2JoinedP = c2.waitFor((m) => m.type === 'room_joined', 'c2 room_joined');
    c2.send({
      type: 'join_room',
      roomCode,
      playerName: 'Tyrion',
      house: 'lannister',
    });
    await c2JoinedP;

    const c3JoinedP = c3.waitFor((m) => m.type === 'room_joined', 'c3 room_joined');
    c3.send({
      type: 'join_room',
      roomCode,
      playerName: 'Daenerys',
      house: 'targaryen',
    });
    await c3JoinedP;

    // 3. House switching & duplicate-house rejection
    const dupErrP = c3.waitFor((m) => m.type === 'error', 'duplicate house error');
    c3.send({ type: 'select_house', house: 'stark' });
    const dupErr = await dupErrP;
    expect(dupErr.type).toBe('error');
    if (dupErr.type === 'error') {
      expect(dupErr.code).toBe('HOUSE_TAKEN');
    }

    const houseSwitchedP = c1.waitFor(
      (m) =>
        m.type === 'lobby_state' &&
        m.lobby.seats.some((s) => s.playerId === c3.playerId && s.house === 'martell'),
      'c3 switched to martell'
    );
    c3.send({ type: 'select_house', house: 'martell' });
    await houseSwitchedP;

    // 4. Add 1 AI Great House Lord to fill seat 4
    const aiAddedP = c1.waitFor(
      (m) =>
        m.type === 'lobby_state' &&
        m.lobby.seats.filter((s) => s.playerId !== null).length === 4,
      'ai added'
    );
    c1.send({ type: 'add_ai' });
    await aiAddedP;

    const aiSeat = c1.lobby!.seats.find((s) => s.isAi);
    expect(aiSeat).toBeTruthy();
    expect(aiSeat!.house).toBeTruthy();

    // 5. Live Ravens Scroll chat broadcast
    const chatReceivedP = c2.waitFor(
      (m) => m.type === 'chat_message' && m.message.text === 'Winter is coming!',
      'chat message broadcast'
    );
    c1.send({ type: 'send_chat', text: 'Winter is coming!' });
    await chatReceivedP;

    // 6. Start Match & Verify Strict State Sanitization
    const startPromises = [
      c1.waitFor((m) => m.type === 'game_state', 'c1 initial game_state'),
      c2.waitFor((m) => m.type === 'game_state', 'c2 initial game_state'),
      c3.waitFor((m) => m.type === 'game_state', 'c3 initial game_state'),
    ];
    c1.send({ type: 'start_game' });
    await Promise.all(startPromises);

    const humans = [c1, c2, c3];
    for (const client of humans) {
      expect(client.game).toBeTruthy();
      const view = client.game!;
      expect(view.phase).toBe('setup_round_1');
      expect(view.selfPlayerId).toBe(client.playerId);
      expect(Object.keys(view.hexes)).toHaveLength(19);
      // Verify server-only secrets are never serialized over the wire
      expect((view as unknown as Record<string, unknown>).seed).toBeUndefined();
      expect((view as unknown as Record<string, unknown>).devDeck).toBeUndefined();

      for (const p of view.players) {
        if (p.id === client.playerId) {
          expect(p.isSelf).toBe(true);
          expect(p.hand).toBeDefined();
          expect(p.devCards).toBeDefined();
          expect(p.totalVP).toBeDefined();
        } else {
          expect(p.isSelf).toBe(false);
          expect(p.hand).toBeUndefined();
          expect(p.devCards).toBeUndefined();
          expect(p.totalVP).toBeUndefined();
        }
      }
    }

    // Verify authoritative rejection of out-of-turn action
    const nonActive = humans.find((h) => h.playerId !== c1.game!.activePlayerId)!;
    const outOfTurnErrP = nonActive.waitFor(
      (m) => m.type === 'error',
      'out-of-turn rejection'
    );
    nonActive.send({
      type: 'game_action',
      action: { type: 'build_settlement', vertexId: 'v0' },
    });
    const outOfTurnErr = await outOfTurnErrP;
    expect(outOfTurnErr.type).toBe('error');

    // 7. Complete Setup Round 1 & Round 2 Snake Draft (3 Humans + 1 Scheduled AI)
    const humanById = new Map<string, TestWsClient>(
      humans.map((h) => [h.playerId!, h])
    );

    let guardSteps = 0;
    while (
      c1.game!.phase !== 'playing' &&
      guardSteps < 40
    ) {
      guardSteps++;
      const activeId = c1.game!.activePlayerId;
      const actorClient = humanById.get(activeId);

      if (!actorClient) {
        // AI seat: wait for server AI turn scheduler to advance state automatically
        const prevUpdated = c1.game!.updatedAt;
        const prevLogLen = c1.game!.log.length;
        await c1.waitForCondition(
          () =>
            c1.game!.phase === 'playing' ||
            c1.game!.log.length > prevLogLen ||
            c1.game!.updatedAt !== prevUpdated,
          'AI setup placement'
        );
        continue;
      }

      // Ensure actorClient has received the exact latest state matching c1 before acting
      const syncedLogLen = c1.game!.log.length;
      await actorClient.waitForCondition(
        () =>
          actorClient.game!.log.length >= syncedLogLen &&
          actorClient.game!.activePlayerId === activeId &&
          (actorClient.game!.validMoves.settlementVertexIds.length > 0 ||
            actorClient.game!.validMoves.roadEdgeIds.length > 0),
        `human ${activeId} synced setup placement`,
        3000
      );

      const prevLogLen = c1.game!.log.length;
      if (actorClient.game!.setupStep === 'settlement') {
        const candidates = actorClient.game!.validMoves.settlementVertexIds;
        // Prefer a vertex adjacent to at least 2 resource-producing hexes (avoid coastal desert-only corner)
        const vid =
          candidates.find((id) => {
            const adj = BOARD_TOPOLOGY.vertexById[id]?.adjacentHexIds ?? [];
            const prodCount = adj.filter(
              (hid) => actorClient.game!.hexes[hid]?.resource !== null
            ).length;
            return prodCount >= 2;
          }) ?? candidates[0];
        expect(vid).toBeTruthy();
        actorClient.send({
          type: 'game_action',
          action: { type: 'build_settlement', vertexId: vid },
        });
      } else {
        const eid = actorClient.game!.validMoves.roadEdgeIds[0];
        expect(eid).toBeTruthy();
        actorClient.send({
          type: 'game_action',
          action: { type: 'build_road', edgeId: eid },
        });
      }

      await c1.waitForCondition(
        () => c1.game!.log.length > prevLogLen,
        'setup action broadcast'
      );
    }

    expect(c1.game!.phase).toBe('playing');
    // Ensure all 3 humans are synchronized on 'playing'
    await Promise.all(
      humans.map((h) =>
        h.waitForCondition(() => h.game!.phase === 'playing', 'sync playing phase')
      )
    );

    // Confirm Round 2 starting resources were distributed and remain strictly private
    const c1SelfAfterSetup = c1.game!.players.find((p) => p.id === c1.playerId)!;
    expect(c1SelfAfterSetup.hand).toBeDefined();
    const c1TotalCards = ALL_RESOURCES.reduce(
      (sum, r) => sum + (c1SelfAfterSetup.hand?.[r] ?? 0),
      0
    );
    expect(c1TotalCards).toBeGreaterThanOrEqual(1);
    const c1AsSeenByC2 = c2.game!.players.find((p) => p.id === c1.playerId)!;
    expect(c1AsSeenByC2.resourceCount).toBe(c1TotalCards);
    expect(c1AsSeenByC2.hand).toBeUndefined();

    // 8. Dice Roll (and handle 7-roll gracefully if rolled) + Domestic Trade
    // Advance until a human owns a main_actions turn where they can execute a domestic trade
    let tradeCompleted = false;
    let rollSeen = false;

    for (let turnAttempt = 0; turnAttempt < 20 && !tradeCompleted; turnAttempt++) {
      // Wait if AI is currently acting
      await c1.waitForCondition(
        () =>
          c1.game!.phase === 'finished' ||
          humanById.has(c1.game!.activePlayerId),
        'human active turn',
        6000
      );
      if (c1.game!.phase === 'finished') break;

      const activeId = c1.game!.activePlayerId;
      const activeClient = humanById.get(activeId)!;
      const syncedTurnLogLen = c1.game!.log.length;
      await activeClient.waitForCondition(
        () =>
          activeClient.game!.log.length >= syncedTurnLogLen &&
          activeClient.game!.activePlayerId === activeId,
        'active client sync',
        3000
      );

      // Roll dice if pre_roll
      if (activeClient.game!.subPhase === 'pre_roll') {
        const diceBroadcastP = c2.waitFor(
          (m) => m.type === 'dice_rolled',
          'dice_rolled broadcast'
        );
        const prevRollSeq = activeClient.game!.lastDiceRoll?.seq ?? 0;
        activeClient.send({ type: 'game_action', action: { type: 'roll_dice' } });
        const diceMsg = await diceBroadcastP;
        expect(diceMsg.type).toBe('dice_rolled');
        if (diceMsg.type === 'dice_rolled') {
          expect(diceMsg.roll.die1).toBeGreaterThanOrEqual(1);
          expect(diceMsg.roll.die1).toBeLessThanOrEqual(6);
          expect(diceMsg.roll.die2).toBeGreaterThanOrEqual(1);
          expect(diceMsg.roll.die2).toBeLessThanOrEqual(6);
          expect(diceMsg.roll.total).toBe(diceMsg.roll.die1 + diceMsg.roll.die2);
        }
        rollSeen = true;

        await activeClient.waitForCondition(
          () => (activeClient.game!.lastDiceRoll?.seq ?? 0) > prevRollSeq,
          'post-roll game_state'
        );
      }

      // Resolve 7-roll discard / robber / steal if a 7 happened to roll
      while (
        activeClient.game!.subPhase === 'discard_on_seven' ||
        activeClient.game!.subPhase === 'move_robber' ||
        activeClient.game!.subPhase === 'steal_resource'
      ) {
        if (activeClient.game!.subPhase === 'discard_on_seven') {
          let acted = false;
          for (const h of humans) {
            const need = h.game!.pendingDiscardByPlayerId[h.playerId!] ?? 0;
            if (need > 0) {
              const selfView = h.game!.players.find((p) => p.id === h.playerId)!;
              const discard: Partial<Record<ResourceType, number>> = {};
              let rem = need;
              for (const r of ALL_RESOURCES) {
                const take = Math.min(rem, selfView.hand?.[r] ?? 0);
                if (take > 0) {
                  discard[r] = take;
                  rem -= take;
                }
              }
              const prevLog = c1.game!.log.length;
              h.send({
                type: 'game_action',
                action: { type: 'discard_resources', resources: discard },
              });
              await c1.waitForCondition(
                () => c1.game!.log.length > prevLog,
                'discard resolved'
              );
              acted = true;
            }
          }
          if (!acted) {
            // Waiting for AI to discard
            const prevLog = c1.game!.log.length;
            await c1.waitForCondition(
              () =>
                c1.game!.subPhase !== 'discard_on_seven' ||
                c1.game!.log.length > prevLog,
              'AI discard resolved'
            );
          }
        } else if (activeClient.game!.subPhase === 'move_robber') {
          const targetHex = activeClient.game!.validMoves.robberHexIds[0];
          const prevRobber = activeClient.game!.robberHexId;
          activeClient.send({
            type: 'game_action',
            action: { type: 'move_robber', hexId: targetHex },
          });
          await activeClient.waitForCondition(
            () => activeClient.game!.robberHexId !== prevRobber,
            'robber moved'
          );
        } else if (activeClient.game!.subPhase === 'steal_resource') {
          const victim = activeClient.game!.validMoves.stealVictimIds[0];
          activeClient.send({
            type: 'game_action',
            action: { type: 'steal_from_player', targetPlayerId: victim },
          });
          await activeClient.waitForCondition(
            () => activeClient.game!.subPhase === 'main_actions',
            'steal resolved'
          );
        }
      }

      // Sync all human views before checking trade opportunity
      await Promise.all(
        humans.map((h) =>
          h.waitForCondition(
            () => h.game!.log.length === activeClient.game!.log.length,
            'sync hands for trade'
          )
        )
      );

      // Find a valid non-overlapping 1-for-1 trade pair between activeClient and another human
      const giveRes = getFirstResourceInHand(activeClient.game!, activeId);
      let partnerClient: TestWsClient | null = null;
      let wantRes: ResourceType | null = null;

      if (giveRes) {
        for (const other of humans) {
          if (other.playerId === activeId) continue;
          const otherRes = getFirstResourceInHand(
            other.game!,
            other.playerId!,
            giveRes
          );
          if (otherRes) {
            partnerClient = other;
            wantRes = otherRes;
            break;
          }
        }
      }

      if (giveRes && wantRes && partnerClient) {
        const activeBeforeGive =
          activeClient.game!.players.find((p) => p.id === activeId)!.hand![giveRes];
        const partnerBeforeGive =
          partnerClient.game!.players.find((p) => p.id === partnerClient!.playerId)!.hand![giveRes];

        // Propose trade
        const offerBroadcastP = partnerClient.waitForCondition(
          () => partnerClient!.game!.activeTrade?.status === 'open',
          'trade offer received'
        );
        activeClient.send({
          type: 'game_action',
          action: {
            type: 'propose_trade',
            give: { [giveRes]: 1 },
            want: { [wantRes]: 1 },
            targetPlayerId: partnerClient.playerId,
          },
        });
        await offerBroadcastP;
        const tradeId = partnerClient.game!.activeTrade!.id;

        // Partner accepts
        const acceptedBroadcastP = activeClient.waitForCondition(
          () =>
            activeClient.game!.activeTrade?.acceptedBy.includes(
              partnerClient!.playerId!
            ) === true,
          'trade accepted by partner'
        );
        partnerClient.send({
          type: 'game_action',
          action: { type: 'respond_trade', accept: true, tradeId },
        });
        await acceptedBroadcastP;

        // Proposer confirms partner
        const completedP = Promise.all([
          activeClient.waitForCondition(
            () => activeClient.game!.activeTrade === null,
            'proposer trade cleared'
          ),
          partnerClient.waitForCondition(
            () => partnerClient!.game!.activeTrade === null,
            'partner trade cleared'
          ),
        ]);
        activeClient.send({
          type: 'game_action',
          action: {
            type: 'accept_trade_partner',
            partnerPlayerId: partnerClient.playerId!,
            tradeId,
          },
        });
        await completedP;

        const activeAfterGive =
          activeClient.game!.players.find((p) => p.id === activeId)!.hand![giveRes];
        const partnerAfterGive =
          partnerClient.game!.players.find((p) => p.id === partnerClient!.playerId)!.hand![giveRes];

        expect(activeAfterGive).toBe(activeBeforeGive - 1);
        expect(partnerAfterGive).toBe(partnerBeforeGive + 1);
        tradeCompleted = true;
      } else {
        // End turn and let next player roll for more resources
        const prevTurn = activeClient.game!.turnNumber;
        activeClient.send({ type: 'game_action', action: { type: 'end_turn' } });
        await c1.waitForCondition(
          () => c1.game!.turnNumber > prevTurn || c1.game!.phase === 'finished',
          'turn ended'
        );
      }
    }

    expect(rollSeen).toBe(true);
    expect(tradeCompleted).toBe(true);

    // 9. Seamless Disconnect & Reconnection via saved playerToken
    const c2PlayerId = c2.playerId!;
    const c2Token = c2.playerToken!;

    const disconnectSeenP = c1.waitForCondition(
      () =>
        c1.game!.players.find((p) => p.id === c2PlayerId)?.connected === false,
      'c1 sees c2 disconnected'
    );
    await c2.close();
    await disconnectSeenP;

    const c2Reconnected = await connectClient();
    const rejoinP = c2Reconnected.waitFor(
      (m) => m.type === 'room_joined',
      'c2 reconnect room_joined'
    );
    const peerReconnectSeenP = c1.waitForCondition(
      () =>
        c1.game!.players.find((p) => p.id === c2PlayerId)?.connected === true,
      'c1 sees c2 reconnected'
    );

    c2Reconnected.send({
      type: 'reconnect_room',
      roomCode,
      playerToken: c2Token,
    });

    await Promise.all([rejoinP, peerReconnectSeenP]);

    expect(c2Reconnected.playerId).toBe(c2PlayerId);
    expect(c2Reconnected.playerToken).toBe(c2Token);
    expect(c2Reconnected.game).toBeTruthy();
    expect(c2Reconnected.game!.selfPlayerId).toBe(c2PlayerId);

    const reconnectedSelf = c2Reconnected.game!.players.find(
      (p) => p.id === c2PlayerId
    )!;
    expect(reconnectedSelf.isSelf).toBe(true);
    expect(reconnectedSelf.connected).toBe(true);
    expect(reconnectedSelf.hand).toBeDefined();

    // Verify opponents are STILL strictly sanitized after reconnect
    const reconnectedOpponent = c2Reconnected.game!.players.find(
      (p) => p.id === c1.playerId
    )!;
    expect(reconnectedOpponent.hand).toBeUndefined();
    expect(reconnectedOpponent.devCards).toBeUndefined();
  }, 15000);

  it('supports 8-player Grand Westeros (37-hex) rooms with all 8 Great Houses and zero duplicate scenes', async () => {
    const host = await connectClient();
    const joinedP = host.waitFor((m) => m.type === 'room_joined', '8p room_joined');
    host.send({
      type: 'create_room',
      playerName: 'Jon Snow',
      house: 'stark',
      maxPlayers: 8,
      setupMode: 'balanced',
    });
    await joinedP;

    expect(host.lobby!.maxPlayers).toBe(8);
    expect(host.lobby!.maxSeats).toBe(8);
    expect(host.lobby!.mapPreset).toBe('grand_37');

    // Fill remaining 7 seats with AI Great House Lords (all 8 Houses)
    for (let i = 0; i < 7; i++) {
      const expectedCount = i + 2;
      const addedP = host.waitFor(
        (m) =>
          m.type === 'lobby_state' &&
          m.lobby.seats.filter((s) => s.playerId !== null).length ===
            expectedCount,
        `add AI #${i + 1}`
      );
      host.send({ type: 'add_ai' });
      await addedP;
    }

    const houses = host.lobby!.seats.map((s) => s.house);
    expect(new Set(houses).size).toBe(8);
    expect(houses).toContain('martell');
    expect(houses).toContain('arryn');

    const startedP = host.waitFor(
      (m) => m.type === 'game_state',
      '8p game started'
    );
    host.send({ type: 'start_game' });
    await startedP;

    expect(host.game!.mapPreset).toBe('grand_37');
    expect(host.game!.players).toHaveLength(8);
    expect(Object.keys(host.game!.hexes)).toHaveLength(37);
    const uniqueScenes = new Set(
      Object.values(host.game!.hexes).map((h) => h.sceneId)
    );
    expect(uniqueScenes.size).toBe(37);
  });

  it('closes immediately (<500ms) even with open HTTP/1.1 keep-alive connections', async () => {
    const tempHandle = await startServer({
      port: 0,
      host: '127.0.0.1',
      heartbeatIntervalMs: 0,
    });
    // Establish an HTTP/1.1 keep-alive connection via Node fetch
    const res = await fetch(
      `http://127.0.0.1:${tempHandle.port}/api/server-info`,
      { headers: { Connection: 'keep-alive' } }
    );
    expect(res.status).toBe(200);
    await res.json();

    const t0 = Date.now();
    await tempHandle.close();
    const elapsedMs = Date.now() - t0;
    expect(elapsedMs).toBeLessThan(500);
  });
});
