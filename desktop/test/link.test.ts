import { afterEach, describe, expect, it } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import { LocalHub } from '../src/main/hub';
import { RelayClient } from '../src/main/relayClient';
import type { RunResult } from '../src/main/executor';
import type { ServerMessage } from '@softdeck/shared';

const cleanups: (() => Promise<void> | void)[] = [];

afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn();
});

function connect(url: string): Promise<{ ws: WebSocket; next: () => Promise<ServerMessage> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: ServerMessage[] = [];
    const waiters: ((msg: ServerMessage) => void)[] = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw)) as ServerMessage;
      const waiter = waiters.shift();
      if (waiter) waiter(msg);
      else queue.push(msg);
    });
    ws.once('open', () =>
      resolve({
        ws,
        next: () =>
          queue.length
            ? Promise.resolve(queue.shift() as ServerMessage)
            : new Promise<ServerMessage>((res, rej) => {
                const timer = setTimeout(() => rej(new Error('timeout waiting for message')), 3000);
                waiters.push((msg) => {
                  clearTimeout(timer);
                  res(msg);
                });
              }),
      }),
    );
    ws.once('error', reject);
  });
}

describe('local hub', () => {
  it('accepts a paired phone and runs actions', async () => {
    const runs: string[] = [];
    const hub = new LocalHub({
      port: 0,
      host: '127.0.0.1',
      token: 'pair-token',
      deviceId: 'pc-1',
      deviceName: 'Studio PC',
      onRun: async (action): Promise<RunResult> => {
        runs.push(action.type === 'shortcut' ? action.keys : action.type);
        return { ok: true, detail: 'sent' };
      },
    });
    const port = await hub.start();
    cleanups.push(() => hub.stop());

    const phone = await connect(`ws://127.0.0.1:${port}/ws?token=pair-token&role=phone&deviceId=phone-1&name=Pixel`);
    cleanups.push(() => phone.ws.terminate());
    const welcome = await phone.next();
    expect(welcome.type).toBe('welcome');
    if (welcome.type === 'welcome') {
      expect(welcome.devices).toEqual([{ id: 'pc-1', name: 'Studio PC', role: 'desktop', online: true }]);
    }

    phone.ws.send(JSON.stringify({ type: 'run', reqId: 'a1', action: { type: 'shortcut', keys: 'ctrl+s' } }));
    const result = await phone.next();
    expect(result).toEqual({ type: 'result', reqId: 'a1', ok: true, error: undefined, detail: 'sent' });
    expect(runs).toEqual(['ctrl+s']);

    phone.ws.send(JSON.stringify({ type: 'run', reqId: 'a2', action: { type: 'media', command: 'nope' } }));
    const bad = await phone.next();
    expect(bad).toMatchObject({ type: 'result', reqId: 'a2', ok: false, error: 'bad-action' });

    phone.ws.send(JSON.stringify({ type: 'ping', reqId: 'p' }));
    expect(await phone.next()).toEqual({ type: 'pong', reqId: 'p' });
  });

  it('rejects a phone with the wrong pairing token', async () => {
    const hub = new LocalHub({
      port: 0,
      host: '127.0.0.1',
      token: 'right-token',
      deviceId: 'pc-1',
      deviceName: 'PC',
      onRun: async () => ({ ok: true }),
    });
    const port = await hub.start();
    cleanups.push(() => hub.stop());
    await expect(connect(`ws://127.0.0.1:${port}/ws?token=wrong&role=phone`)).rejects.toThrow(/401/);
  });
});

describe('relay client', () => {
  it('runs actions from the relay and sends results back', async () => {
    const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise<void>((resolve) => wss.once('listening', () => resolve()));
    cleanups.push(
      () =>
        new Promise<void>((resolve) => {
          for (const client of wss.clients) client.terminate();
          wss.close(() => resolve());
        }),
    );
    const port = (wss.address() as { port: number }).port;

    const done = new Promise<{ serverMsg: any; connectionUrl: string }>((resolve) => {
      wss.on('connection', (ws, req) => {
        ws.send(JSON.stringify({ type: 'welcome', deviceId: 'pc-1', devices: [] }));
        ws.send(JSON.stringify({ type: 'run', reqId: 'r1', action: { type: 'mic', command: 'toggle' } }));
        ws.on('message', (raw) => {
          const msg = JSON.parse(String(raw));
          if (msg.type === 'result') resolve({ serverMsg: msg, connectionUrl: String(req.url) });
        });
      });
    });

    const statuses: string[] = [];
    const client = new RelayClient({
      url: `ws://127.0.0.1:${port}/ws?token=t&role=desktop&deviceId=pc-1`,
      onRun: async (action): Promise<RunResult> => ({ ok: action.type === 'mic', detail: 'done' }),
      onStatus: (status) => statuses.push(status),
    });
    cleanups.push(() => client.stop());
    client.start();

    const { serverMsg, connectionUrl } = await done;
    expect(serverMsg).toEqual({ type: 'result', reqId: 'r1', ok: true, error: undefined, detail: 'done' });
    expect(connectionUrl).toContain('role=desktop');
    expect(statuses).toContain('connected');
  });
});
