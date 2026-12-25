/**
 * Realm of Westeros: Catan — Multiplayer HTTP + WebSocket Server
 *
 * - Binds to `0.0.0.0:${PORT || 3456}` for same-Mac multi-window AND Wi-Fi LAN play
 * - Serves built frontend from `dist/` (works both in dev workspace and bundled inside WesterosCatan.app)
 * - Exposes `GET /api/server-info` (with detected LAN IPv4 invite URLs) & `GET /api/rooms`
 * - Hosts authoritative `/ws` multiplayer WebSocket endpoint backed by `RoomManager`
 */

import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { AddressInfo } from 'net';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientMessage, ServerInfoResponse } from '../shared/types';
import { RoomManager, RoomManagerOptions } from './roomManager';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
};

export interface StartServerOptions extends RoomManagerOptions {
  port?: number;
  host?: string;
  staticDir?: string;
  heartbeatIntervalMs?: number;
}

export interface WesterosServerHandle {
  server: http.Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  port: number;
  host: string;
  close: () => Promise<void>;
}

/**
 * Detects non-internal IPv4 LAN addresses so players on other Macs/iPads/phones
 * on the same Wi-Fi network can join immediately via copyable invite links.
 */
export function getLanUrls(port: number): string[] {
  const interfaces = os.networkInterfaces();
  const candidates: { address: string; priority: number }[] = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      // Handle both Node string 'IPv4' and numeric 4 family formats
      const isIpv4 =
        entry.family === 'IPv4' || (entry.family as unknown) === 4;
      if (!isIpv4 || entry.internal) continue;
      if (!entry.address || entry.address.startsWith('127.')) continue;

      let priority = 3;
      if (
        entry.address.startsWith('169.254.') ||
        entry.address.startsWith('198.18.') ||
        entry.address.startsWith('198.19.') ||
        name.startsWith('utun') ||
        name.startsWith('awdl') ||
        name.startsWith('llw')
      ) {
        priority = 9; // link-local / virtual TUN fallback lowest priority
      } else if (name === 'en0' || name === 'en1') {
        priority = 0; // primary macOS Wi-Fi / Ethernet
      } else if (
        entry.address.startsWith('192.168.') ||
        entry.address.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(entry.address)
      ) {
        priority = 1;
      }

      candidates.push({ address: entry.address, priority });
    }
  }

  candidates.sort(
    (a, b) => a.priority - b.priority || a.address.localeCompare(b.address)
  );

  // Drop link-local 169.254.* when real LAN addresses exist
  const hasRealLan = candidates.some((c) => c.priority < 9);
  const filtered = hasRealLan
    ? candidates.filter((c) => c.priority < 9)
    : candidates;

  const seen = new Set<string>();
  const urls: string[] = [];
  for (const item of filtered) {
    const url = `http://${item.address}:${port}`;
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  return urls;
}

function resolveStaticDir(explicitDir?: string): string | null {
  const candidates = [
    explicitDir,
    process.env.STATIC_DIR,
    path.resolve(__dirname, '../../dist'),
    path.resolve(process.cwd(), 'dist'),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch {
      // continue checking fallback candidates
    }
  }
  return null;
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: unknown
): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function serveStaticFile(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  filePath: string,
  isHashedAsset: boolean
): void {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl = isHashedAsset
    ? 'public, max-age=31536000, immutable'
    : ext === '.html'
      ? 'no-cache'
      : 'public, max-age=3600';

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': cacheControl,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Internal Server Error');
    });
    stream.pipe(res);
  });
}

export async function startServer(
  options: StartServerOptions = {}
): Promise<WesterosServerHandle> {
  const requestedPort =
    options.port !== undefined
      ? options.port
      : Number(process.env.PORT || 3456);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? 30_000;

  const roomManager = new RoomManager({
    aiStepDelayMs: options.aiStepDelayMs,
    rng: options.rng,
    emptyRoomGcMs: options.emptyRoomGcMs,
  });

  let boundPort = requestedPort;

  const server = http.createServer((req, res) => {
    const method = req.method ?? 'GET';
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    let pathname = '/';
    try {
      const parsed = new URL(
        req.url ?? '/',
        `http://${req.headers.host || '127.0.0.1'}`
      );
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    // API routes
    if (pathname === '/api/server-info' && method === 'GET') {
      const info: ServerInfoResponse = {
        ok: true,
        port: boundPort,
        localUrl: `http://127.0.0.1:${boundPort}`,
        lanUrls: getLanUrls(boundPort),
        activeRooms: roomManager.getActiveRoomCount(),
      };
      sendJson(res, 200, info);
      return;
    }

    if (pathname === '/api/rooms' && method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        rooms: roomManager.getPublicRooms(),
      });
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { ok: false, error: 'API endpoint not found' });
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    // Static built frontend from dist/ with SPA fallback
    const staticDir = resolveStaticDir(options.staticDir);
    if (!staticDir) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><html><body style="font-family:-apple-system,sans-serif;padding:32px;background:#0c0f14;color:#e5e7eb;">' +
          '<h2>Realm of Westeros: Catan — Multiplayer Server Running</h2>' +
          `<p>WebSocket endpoint: <code>ws://127.0.0.1:${boundPort}/ws</code></p>` +
          '<p>Built frontend (<code>dist/</code>) was not found. Run <code>npm run build:client</code> or open the Vite dev server at <code>http://localhost:5173</code>.</p>' +
          '</body></html>'
      );
      return;
    }

    const normalizedRel = pathname.replace(/^\/+/, '');
    const candidatePath = path.resolve(
      staticDir,
      normalizedRel || 'index.html'
    );
    const isInsideStaticDir =
      candidatePath === staticDir ||
      candidatePath.startsWith(staticDir + path.sep);

    if (!isInsideStaticDir) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    if (
      normalizedRel &&
      fs.existsSync(candidatePath) &&
      fs.statSync(candidatePath).isFile()
    ) {
      const isHashedAsset = normalizedRel.startsWith('assets/');
      serveStaticFile(req, res, candidatePath, isHashedAsset);
      return;
    }

    // SPA fallback to dist/index.html for routes without a missing asset extension
    const indexPath = path.join(staticDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      serveStaticFile(req, res, indexPath, false);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  interface AliveWebSocket extends WebSocket {
    isAlive?: boolean;
  }

  wss.on('connection', (ws: AliveWebSocket) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (rawData) => {
      ws.isAlive = true;
      let parsed: unknown;
      try {
        const text =
          typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        parsed = JSON.parse(text);
      } catch {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'error',
              code: 'INVALID_JSON',
              message: 'Invalid JSON payload.',
            })
          );
        }
        return;
      }

      if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'error',
              code: 'INVALID_MESSAGE',
              message: 'Message must be a JSON object with a type field.',
            })
          );
        }
        return;
      }

      roomManager.handleMessage(ws, parsed as ClientMessage);
    });

    ws.on('close', () => {
      roomManager.handleDisconnect(ws);
    });

    ws.on('error', () => {
      roomManager.handleDisconnect(ws);
    });
  });

  const heartbeatTimer =
    heartbeatIntervalMs > 0
      ? setInterval(() => {
          for (const client of wss.clients) {
            const aliveWs = client as AliveWebSocket;
            if (aliveWs.isAlive === false) {
              roomManager.handleDisconnect(aliveWs);
              aliveWs.terminate();
              continue;
            }
            aliveWs.isAlive = false;
            try {
              aliveWs.ping();
            } catch {
              // ignore dead sockets
            }
          }
        }, heartbeatIntervalMs)
      : null;

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, host, () => {
      server.off('error', reject);
      const addr = server.address() as AddressInfo | null;
      boundPort = addr?.port ?? requestedPort;
      resolve();
    });
  });

  const close = async (): Promise<void> => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
    }
    roomManager.dispose();
    for (const client of wss.clients) {
      try {
        client.terminate();
      } catch {
        // ignore
      }
    }
    await new Promise<void>((resolve) => {
      wss.close(() => {
        server.close(() => resolve());
        // Immediately close lingering HTTP/1.1 keep-alive sockets (WKWebView/browser/fetch)
        server.closeIdleConnections?.();
        server.closeAllConnections?.();
      });
    });
  };

  return {
    server,
    wss,
    roomManager,
    port: boundPort,
    host,
    close,
  };
}

// Auto-start when executed directly via `node dist-server/server/index.js` or `tsx src/server/index.ts`
if (typeof require !== 'undefined' && require.main === module) {
  startServer()
    .then((handle) => {
      const lanUrls = getLanUrls(handle.port);
      console.log(
        `[WesterosCatan] Multiplayer server listening on http://127.0.0.1:${handle.port} (bound to ${handle.host})`
      );
      if (lanUrls.length > 0) {
        console.log(`[WesterosCatan] LAN Invite URLs: ${lanUrls.join(', ')}`);
      }

      let shuttingDown = false;
      const shutdown = () => {
        if (shuttingDown) return;
        shuttingDown = true;
        handle
          .close()
          .then(() => process.exit(0))
          .catch(() => process.exit(1));
      };

      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      console.error('[WesterosCatan] Failed to start server:', err);
      process.exit(1);
    });
}
