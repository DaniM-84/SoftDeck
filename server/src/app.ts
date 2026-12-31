import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  APP_VERSION,
  parseAction,
  parsePluginManifest,
  parseWireMessage,
  type ClientMessage,
  type DeviceInfo,
  type Role,
  type ServerMessage,
} from '@softdeck/shared';
import { HttpError, Store } from './db';

export interface AppOptions {
  databaseUrl?: string;
}

interface Conn {
  ws: WebSocket;
  userId: string;
  role: Role;
  deviceId: string;
  name: string;
}

export interface SoftApp {
  store: Store;
  httpServer: http.Server;
  listen(port: number, host?: string): Promise<number>;
  close(): Promise<void>;
}

const MAX_BODY = 1024 * 1024;

function cors(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'body-too-large');
    chunks.push(chunk as Buffer);
  }
  if (!chunks.length) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    return parsed as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'bad-json');
  }
}

function bearer(req: IncomingMessage): string {
  const header = req.headers.authorization ?? '';
  return header.replace(/^Bearer\s+/i, '').trim();
}

export function createApp(options: AppOptions = {}): SoftApp {
  const store = new Store(options.databaseUrl);
  const rooms = new Map<string, Set<Conn>>();
  const pending = new Map<string, { phone: Conn; at: number }>();
  const wss = new WebSocketServer({ noServer: true });

  function send(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState === 1) ws.send(JSON.stringify(message));
  }

  function roomConns(userId: string): Set<Conn> {
    let room = rooms.get(userId);
    if (!room) {
      room = new Set();
      rooms.set(userId, room);
    }
    return room;
  }

  function peers(userId: string): DeviceInfo[] {
    const map = new Map<string, DeviceInfo>();
    for (const conn of roomConns(userId)) {
      if (conn.ws.readyState !== 1) continue;
      map.set(conn.deviceId, { id: conn.deviceId, name: conn.name, role: conn.role, online: true });
    }
    return [...map.values()];
  }

  function broadcastPeers(userId: string): void {
    const devices = peers(userId);
    for (const conn of roomConns(userId)) send(conn.ws, { type: 'peers', devices });
  }

  function handleMessage(conn: Conn, raw: string): void {
    const message = parseWireMessage<ClientMessage>(raw);
    if (!message) {
      send(conn.ws, { type: 'error', message: 'bad-message' });
      return;
    }
    if (message.type === 'ping') {
      send(conn.ws, { type: 'pong', reqId: message.reqId });
      return;
    }
    if (message.type === 'notify') {
      if (message.event !== 'config-updated') return;
      for (const other of roomConns(conn.userId)) {
        if (other !== conn) send(other.ws, { type: 'event', event: 'config-updated' });
      }
      return;
    }
    if (message.type === 'run') {
      if (conn.role !== 'phone') {
        send(conn.ws, { type: 'result', reqId: message.reqId, ok: false, error: 'only-phone-can-run' });
        return;
      }
      const action = parseAction(message.action);
      if (!action || typeof message.reqId !== 'string' || !message.reqId) {
        send(conn.ws, { type: 'result', reqId: String(message.reqId ?? ''), ok: false, error: 'bad-action' });
        return;
      }
      const desktops = [...roomConns(conn.userId)].filter((c) => c.role === 'desktop' && c.ws.readyState === 1);
      const target = message.to ? desktops.find((c) => c.deviceId === message.to) : desktops[0];
      if (!target) {
        send(conn.ws, { type: 'result', reqId: message.reqId, ok: false, error: message.to ? 'device-offline' : 'no-desktop' });
        return;
      }
      // Route results back by user + request id. Use a per-user prefix so the desktop can echo reqId as is.
      pending.set(conn.userId + ':' + message.reqId, { phone: conn, at: Date.now() });
      send(target.ws, { type: 'run', reqId: message.reqId, action, to: target.deviceId });
      return;
    }
    if (message.type === 'result') {
      const key = conn.userId + ':' + message.reqId;
      const entry = pending.get(key);
      pending.delete(key);
      if (entry) {
        send(entry.phone.ws, {
          type: 'result',
          reqId: message.reqId,
          ok: !!message.ok,
          error: typeof message.error === 'string' ? message.error : undefined,
          detail: typeof message.detail === 'string' ? message.detail.slice(0, 500) : undefined,
        });
      }
      return;
    }
    send(conn.ws, { type: 'error', message: 'unknown-message' });
  }

  async function attach(ws: WebSocket, conn: Conn): Promise<void> {
    await store.upsertDevice(conn.userId, conn.deviceId, conn.name, conn.role);
    if (ws.readyState !== 1) return;
    roomConns(conn.userId).add(conn);
    send(ws, { type: 'welcome', deviceId: conn.deviceId, devices: peers(conn.userId).filter((d) => d.id !== conn.deviceId) });
    // A client that reconnects pulls the latest config, including apps added on the computer.
    send(ws, { type: 'event', event: 'config-updated' });
    broadcastPeers(conn.userId);
    ws.on('message', (data) => handleMessage(conn, String(data)));
    ws.on('close', () => {
      roomConns(conn.userId).delete(conn);
      broadcastPeers(conn.userId);
    });
    ws.on('error', () => {
      roomConns(conn.userId).delete(conn);
    });
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;

    if (method === 'OPTIONS') {
      cors(res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === 'GET' && path === '/api/health') {
      sendJson(res, 200, { ok: true, name: 'SoftDeck relay', version: APP_VERSION, time: Date.now() });
      return;
    }

    if (method === 'POST' && path === '/api/auth/register') {
      const body = await readJson(req);
      const result = await store.createUser(String(body.email ?? ''), String(body.name ?? ''), String(body.password ?? ''));
      sendJson(res, 201, result);
      return;
    }

    if (method === 'POST' && path === '/api/auth/login') {
      const body = await readJson(req);
      const user = await store.verifyUser(String(body.email ?? ''), String(body.password ?? ''));
      sendJson(res, 200, { user, token: await store.createToken(user.id) });
      return;
    }

    // Everything below needs a valid token.
    const authUser = async () => {
      const user = await store.getUserByToken(bearer(req));
      if (!user) throw new HttpError(401, 'unauthorized');
      return user;
    };

    if (method === 'POST' && path === '/api/auth/logout') {
      await authUser();
      await store.deleteToken(bearer(req));
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'GET' && path === '/api/me') {
      const user = await authUser();
      sendJson(res, 200, { user, devices: await store.listDevices(user.id) });
      return;
    }

    if (method === 'GET' && path === '/api/sync/config') {
      const user = await authUser();
      sendJson(res, 200, await store.getConfig(user.id));
      return;
    }

    if (method === 'PUT' && path === '/api/sync/config') {
      const user = await authUser();
      const body = await readJson(req);
      const saved = await store.putConfig(user.id, body.config);
      // Tell every device of this account that the saved config changed, so phones pull the icons too.
      for (const conn of roomConns(user.id)) send(conn.ws, { type: 'event', event: 'config-updated' });
      sendJson(res, 200, { ok: true, ...saved });
      return;
    }

    if (method === 'GET' && path === '/api/devices') {
      const user = await authUser();
      sendJson(res, 200, { devices: await store.listDevices(user.id) });
      return;
    }

    if (method === 'POST' && path === '/api/devices') {
      const user = await authUser();
      const body = await readJson(req);
      const id = String(body.id ?? '').trim();
      if (!id) throw new HttpError(400, 'bad-device');
      const role: Role = body.role === 'desktop' ? 'desktop' : 'phone';
      const name = String(body.name ?? '');
      await store.upsertDevice(user.id, id, name, role);
      sendJson(res, 200, { ok: true, device: { id, name, role } });
      return;
    }

    if (method === 'GET' && path === '/api/plugins') {
      const plugins = (await store.listPlugins()).map(({ ownerId: _ownerId, ...manifest }) => manifest);
      sendJson(res, 200, { plugins });
      return;
    }

    if (method === 'POST' && path === '/api/plugins') {
      const user = await authUser();
      const body = await readJson(req);
      const manifest = parsePluginManifest(body.manifest ?? body);
      if (!manifest) throw new HttpError(400, 'bad-plugin');
      await store.publishPlugin(manifest, user.id);
      sendJson(res, 201, { ok: true, id: manifest.id, version: manifest.version });
      return;
    }

    const pluginMatch = path.match(/^\/api\/plugins\/([a-z0-9][a-z0-9-_]{1,39})$/);
    if (method === 'GET' && pluginMatch) {
      const plugin = await store.getPlugin(pluginMatch[1]);
      if (!plugin) throw new HttpError(404, 'plugin-not-found');
      await store.addDownload(plugin.id);
      const { ownerId: _ownerId, downloads: _downloads, createdAt: _createdAt, ...manifest } = plugin;
      sendJson(res, 200, manifest);
      return;
    }

    throw new HttpError(404, 'not-found');
  }

  const httpServer = http.createServer((req, res) => {
    route(req, res).catch((error: unknown) => {
      if (error instanceof HttpError) {
        sendJson(res, error.status, { error: error.code });
      } else {
        console.error('[softdeck-server] request failed:', error);
        sendJson(res, 500, { error: 'server-error' });
      }
    });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    upgrade(req, socket, head).catch((error: unknown) => {
      console.error('[softdeck-server] websocket upgrade failed:', error);
      socket.destroy();
    });
  });

  async function upgrade(req: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const user = await store.getUserByToken(url.searchParams.get('token') ?? '');
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const role: Role = url.searchParams.get('role') === 'desktop' ? 'desktop' : 'phone';
    const deviceId = (url.searchParams.get('deviceId') || 'dev-' + Math.random().toString(36).slice(2, 10)).slice(0, 80);
    const name = (url.searchParams.get('name') || (role === 'desktop' ? 'Desktop' : 'Phone')).slice(0, 60);
    const client = await store
      .upsertDevice(user.id, deviceId, name, role)
      .then(() => true)
      .catch(() => false);
    if (!client) {
      socket.write('HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      void attach(ws, { ws, userId: user.id, role, deviceId, name });
    });
  }

  const cleaner = setInterval(() => {
    const cutoff = Date.now() - 90_000;
    for (const [key, entry] of pending) if (entry.at < cutoff) pending.delete(key);
  }, 30_000);
  cleaner.unref();

  const listen = async (port: number, host = '127.0.0.1'): Promise<number> => {
    await store.init();
    return new Promise<number>((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(port, host, () => {
        httpServer.removeListener('error', reject);
        resolve((httpServer.address() as AddressInfo).port);
      });
    });
  };

  const close = async () => {
    clearInterval(cleaner);
    for (const conn of wss.clients) conn.terminate();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await store.close();
  };

  return { store, httpServer, listen, close };
}
