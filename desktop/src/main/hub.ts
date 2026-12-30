import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  parseAction,
  parseWireMessage,
  type Action,
  type ClientMessage,
  type ServerMessage,
} from '@softdeck/shared';
import type { RunResult } from './executor';

export interface HubOptions {
  port: number;
  host: string;
  token: string;
  deviceId: string;
  deviceName: string;
  onRun(action: Action, reqId: string): Promise<RunResult>;
  onPhones?(count: number): void;
  onError?(message: string): void;
}

/**
 * Optional local hub for phones on the same Wi-Fi. It speaks the same protocol as the relay,
 * so the phone can use it without any internet or account. Protected by a pairing token.
 */
export class LocalHub {
  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private phones = new Set<WebSocket>();
  port = 0;

  constructor(private readonly opts: HubOptions) {}

  async start(): Promise<number> {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, name: 'SoftDeck local hub' }));
    });
    const wss = new WebSocketServer({ noServer: true });
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const token = url.searchParams.get('token') ?? '';
      if (url.pathname !== '/ws' || !token || token !== this.opts.token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => this.attach(ws, url.searchParams));
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.opts.port, this.opts.host, () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
    this.server = server;
    this.wss = wss;
    this.port = (server.address() as AddressInfo).port;
    return this.port;
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState === 1) ws.send(JSON.stringify(message));
  }

  private attach(ws: WebSocket, params: URLSearchParams): void {
    this.phones.add(ws);
    this.opts.onPhones?.(this.phones.size);
    const desktop = { id: this.opts.deviceId, name: this.opts.deviceName, role: 'desktop' as const, online: true };
    this.send(ws, { type: 'welcome', deviceId: params.get('deviceId') || 'phone', devices: [desktop] });
    ws.on('message', (raw) => {
      void this.handle(ws, String(raw));
    });
    ws.on('close', () => {
      this.phones.delete(ws);
      this.opts.onPhones?.(this.phones.size);
    });
    ws.on('error', () => {
      this.phones.delete(ws);
      this.opts.onPhones?.(this.phones.size);
    });
  }

  private async handle(ws: WebSocket, raw: string): Promise<void> {
    const msg = parseWireMessage<ClientMessage>(raw);
    if (!msg) {
      this.send(ws, { type: 'error', message: 'bad-message' });
      return;
    }
    if (msg.type === 'ping') {
      this.send(ws, { type: 'pong', reqId: msg.reqId });
      return;
    }
    if (msg.type !== 'run') return;
    const action = parseAction(msg.action);
    if (!action || typeof msg.reqId !== 'string' || !msg.reqId) {
      this.send(ws, { type: 'result', reqId: String(msg.reqId ?? ''), ok: false, error: 'bad-action' });
      return;
    }
    let result: RunResult;
    try {
      result = await this.opts.onRun(action, msg.reqId);
    } catch (error) {
      result = { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
    this.send(ws, { type: 'result', reqId: msg.reqId, ok: result.ok, error: result.error, detail: result.detail });
  }

  async stop(): Promise<void> {
    for (const ws of this.phones) ws.terminate();
    this.phones.clear();
    this.wss?.close();
    const server = this.server;
    this.server = null;
    this.wss = null;
    if (!server) return;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }
}
