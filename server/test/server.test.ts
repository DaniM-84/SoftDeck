import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { builtinPlugins, createDefaultConfig, wsUrl, type ServerMessage } from '@softdeck/shared';
import { createApp, type SoftApp } from '../src/app';
import { loadEnv } from '../src/db';

loadEnv();
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL is not set (see server/.env)');

interface TestClient {
  ws: WebSocket;
  next(predicate?: (msg: ServerMessage) => boolean): Promise<ServerMessage>;
  send(message: unknown): void;
}

function openClient(url: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: ServerMessage[] = [];
    const waiters: { predicate: (msg: ServerMessage) => boolean; resolve: (msg: ServerMessage) => void; timer: ReturnType<typeof setTimeout> }[] = [];
    const client: TestClient = {
      ws,
      send(message) {
        ws.send(JSON.stringify(message));
      },
      next(predicate = () => true) {
        const index = queue.findIndex(predicate);
        if (index >= 0) return Promise.resolve(queue.splice(index, 1)[0]);
        return new Promise<ServerMessage>((res, rej) => {
          const waiter = {
            predicate,
            resolve: (msg: ServerMessage) => {
              clearTimeout(waiter.timer);
              res(msg);
            },
            timer: setTimeout(() => {
              const at = waiters.indexOf(waiter);
              if (at >= 0) waiters.splice(at, 1);
              rej(new Error('timeout waiting for message'));
            }, 3000),
          };
          waiters.push(waiter);
        });
      },
    };
    ws.on('message', (data) => {
      const msg = JSON.parse(String(data)) as ServerMessage;
      const index = waiters.findIndex((waiter) => waiter.predicate(msg));
      if (index >= 0) {
        const [waiter] = waiters.splice(index, 1);
        waiter.resolve(msg);
      } else {
        queue.push(msg);
      }
    });
    ws.once('open', () => resolve(client));
    ws.once('error', reject);
  });
}

async function api(base: string, path: string, init: RequestInit & { token?: string } = {}): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) };
  if (init.token) headers.Authorization = 'Bearer ' + init.token;
  const res = await fetch(base + path, { ...init, headers });
  return { status: res.status, body: await res.json() };
}

describe('SoftDeck server', () => {
  let app: SoftApp;
  let base: string;
  const sockets: WebSocket[] = [];

  beforeEach(async () => {
    app = createApp({ databaseUrl: testDatabaseUrl });
    await app.store.clearData();
    const port = await app.listen(0);
    base = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const ws of sockets.splice(0)) ws.terminate();
    await app.close();
  });

  it('registers, logs in and rejects bad credentials', async () => {
    const reg = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'Ali@Example.com', password: 'password123', name: 'علی' }),
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe('ali@example.com');
    expect(reg.body.token).toBeTruthy();

    const dup = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'ali@example.com', password: 'password123', name: 'x' }),
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('email-taken');

    const weak = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'b@example.com', password: '123', name: 'x' }),
    });
    expect(weak.status).toBe(400);

    const login = await api(base, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ali@example.com', password: 'password123' }),
    });
    expect(login.status).toBe(200);

    const wrong = await api(base, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ali@example.com', password: 'wrong-password' }),
    });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error).toBe('bad-credentials');

    const me = await api(base, '/api/me', { token: login.body.token });
    expect(me.body.user.name).toBe('علی');
    const anon = await api(base, '/api/me');
    expect(anon.status).toBe(401);
  });

  it('syncs config with increasing revisions and auth', async () => {
    const reg = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'sync@example.com', password: 'password123', name: 'Sync' }),
    });
    const token = reg.body.token as string;

    const empty = await api(base, '/api/sync/config', { token });
    expect(empty.body).toEqual({ config: null, rev: 0, updatedAt: 0 });

    const config = createDefaultConfig('fa');
    const put1 = await api(base, '/api/sync/config', { method: 'PUT', token, body: JSON.stringify({ config }) });
    expect(put1.status).toBe(200);
    expect(put1.body.rev).toBe(1);

    config.themeId = 'cyber-ice';
    const put2 = await api(base, '/api/sync/config', { method: 'PUT', token, body: JSON.stringify({ config }) });
    expect(put2.body.rev).toBe(2);

    const got = await api(base, '/api/sync/config', { token });
    expect(got.body.rev).toBe(2);
    expect(got.body.config.themeId).toBe('cyber-ice');
    expect(got.body.config.pages).toHaveLength(3);

    const bad = await api(base, '/api/sync/config', { method: 'PUT', token, body: JSON.stringify({ config: { pages: 'no' } }) });
    expect(bad.status).toBe(400);
  });

  it('serves built-in plugins and accepts valid publishes only', async () => {
    const list = await api(base, '/api/plugins');
    expect(list.status).toBe(200);
    expect(list.body.plugins.map((p: any) => p.id)).toEqual(builtinPlugins().map((p) => p.id));

    const one = await api(base, '/api/plugins/studio-pack');
    expect(one.status).toBe(200);
    expect(one.body.buttons.length).toBeGreaterThan(3);

    const reg = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'dev@example.com', password: 'password123', name: 'Dev' }),
    });
    const token = reg.body.token as string;
    const manifest = {
      id: 'my-plugin',
      name: 'My Plugin',
      version: '1.0.0',
      author: 'Dev',
      description: 'test',
      category: 'coding',
      buttons: [{ label: 'Test', press: { type: 'command', command: 'echo hi' } }],
    };
    const created = await api(base, '/api/plugins', { method: 'POST', token, body: JSON.stringify({ manifest }) });
    expect(created.status).toBe(201);

    const hijack = await api(base, '/api/plugins', {
      method: 'POST',
      token,
      body: JSON.stringify({ manifest: { ...manifest, id: 'studio-pack' } }),
    });
    expect(hijack.status).toBe(403);

    const invalid = await api(base, '/api/plugins', { method: 'POST', token, body: JSON.stringify({ manifest: { id: 'x' } }) });
    expect(invalid.status).toBe(400);

    const authed = await api(base, '/api/plugins', { method: 'POST', body: JSON.stringify({ manifest: { ...manifest, id: 'other' } }) });
    expect(authed.status).toBe(401);
  });

  it('relays a run from phone to desktop and returns the result', async () => {
    const reg = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'relay@example.com', password: 'password123', name: 'Relay' }),
    });
    const token = reg.body.token as string;

    const phone = await openClient(wsUrl(base, '/ws', { token, role: 'phone', deviceId: 'phone-1', name: 'Pixel' }));
    sockets.push(phone.ws);
    const phoneWelcome = await phone.next((m) => m.type === 'welcome');
    expect(phoneWelcome.type).toBe('welcome');
    expect(phoneWelcome.type === 'welcome' && phoneWelcome.devices).toEqual([]);

    // No desktop yet: the phone must get an error result, not silence.
    phone.send({ type: 'run', reqId: 'r0', action: { type: 'media', command: 'play-pause' } });
    const noDesktop = await phone.next((m) => m.type === 'result' && m.reqId === 'r0');
    expect(noDesktop).toMatchObject({ type: 'result', ok: false, error: 'no-desktop' });

    const desktop = await openClient(wsUrl(base, '/ws', { token, role: 'desktop', deviceId: 'pc-1', name: 'PC' }));
    sockets.push(desktop.ws);
    await desktop.next((m) => m.type === 'welcome');
    const peersMsg = await phone.next((m) => m.type === 'peers' && m.devices.some((d) => d.role === 'desktop'));
    expect(peersMsg.type === 'peers' && peersMsg.devices.find((d) => d.role === 'desktop')?.id).toBe('pc-1');

    phone.send({ type: 'run', reqId: 'r1', action: { type: 'shortcut', keys: 'ctrl+s' } });
    const runMsg = await desktop.next((m) => m.type === 'run');
    expect(runMsg).toMatchObject({ type: 'run', reqId: 'r1', action: { type: 'shortcut', keys: 'ctrl+s' } });
    desktop.send({ type: 'result', reqId: 'r1', ok: true, detail: 'sent' });
    const result = await phone.next((m) => m.type === 'result' && m.reqId === 'r1');
    expect(result).toEqual({ type: 'result', reqId: 'r1', ok: true, detail: 'sent', error: undefined });

    // Invalid actions are rejected before they reach the desktop.
    phone.send({ type: 'run', reqId: 'r2', action: { type: 'media', command: 'nope' } });
    const bad = await phone.next((m) => m.type === 'result' && m.reqId === 'r2');
    expect(bad).toMatchObject({ ok: false, error: 'bad-action' });

    // Config change notifications go to the other device, not back to the sender.
    phone.send({ type: 'notify', event: 'config-updated' });
    const event = await desktop.next((m) => m.type === 'event');
    expect(event).toEqual({ type: 'event', event: 'config-updated' });

    // Ping keeps the connection alive through proxies.
    phone.send({ type: 'ping', reqId: 'p1' });
    expect(await phone.next((m) => m.type === 'pong')).toEqual({ type: 'pong', reqId: 'p1' });

    // Devices are isolated per account.
    const other = await api(base, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'other@example.com', password: 'password123', name: 'Other' }),
    });
    const otherPhone = await openClient(wsUrl(base, '/ws', { token: other.body.token, role: 'phone', deviceId: 'phone-2', name: 'X' }));
    sockets.push(otherPhone.ws);
    await otherPhone.next((m) => m.type === 'welcome');
    otherPhone.send({ type: 'run', reqId: 'x1', action: { type: 'shortcut', keys: 'a' } });
    const isolated = await otherPhone.next((m) => m.type === 'result' && m.reqId === 'x1');
    expect(isolated).toMatchObject({ ok: false, error: 'no-desktop' });

    // Online devices are listed for the account.
    const devices = await api(base, '/api/devices', { token });
    expect(devices.body.devices.map((d: any) => d.id).sort()).toEqual(['pc-1', 'phone-1']);
  });

  it('rejects a websocket without a valid token', async () => {
    await expect(openClient(wsUrl(base, '/ws', { token: 'nope', role: 'phone' }))).rejects.toThrow(/401/);
  });
});
