import WebSocket from 'ws';
import {
  parseWireMessage,
  type Action,
  type ClientMessage,
  type DeviceInfo,
  type ServerMessage,
} from '@softdeck/shared';
import type { RunResult } from './executor';

export type LinkStatus = 'connecting' | 'connected' | 'offline';

export interface RelayOptions {
  url: string;
  onRun(action: Action, reqId: string): Promise<RunResult>;
  onConfigUpdated?(): void;
  onStatus?(status: LinkStatus, error?: string): void;
  onPeers?(devices: DeviceInfo[]): void;
  pingMs?: number;
}

/** Desktop side of the relay connection. Reconnects automatically with backoff. */
export class RelayClient {
  private ws: WebSocket | null = null;
  private stopped = true;
  private timer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private retry = 0;
  private lastError: string | undefined;

  constructor(private readonly opts: RelayOptions) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.stopPing();
    const ws = this.ws;
    this.ws = null;
    ws?.removeAllListeners();
    try {
      ws?.close();
    } catch {
      // ignore
    }
    this.opts.onStatus?.('offline');
  }

  send(message: ClientMessage): boolean {
    if (this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  notifyConfigUpdated(): void {
    this.send({ type: 'notify', event: 'config-updated' });
  }

  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  private schedule(): void {
    if (this.stopped) return;
    const delay = Math.min(10_000, 800 * Math.pow(2, Math.min(this.retry++, 4)));
    this.timer = setTimeout(() => this.connect(), delay);
    this.timer.unref?.();
  }

  private connect(): void {
    if (this.stopped) return;
    this.lastError = undefined;
    this.opts.onStatus?.('connecting');
    const ws = new WebSocket(this.opts.url);
    this.ws = ws;
    ws.on('open', () => {
      if (this.ws !== ws) return;
      this.retry = 0;
      this.opts.onStatus?.('connected');
      this.stopPing();
      this.pingTimer = setInterval(() => this.send({ type: 'ping', reqId: 'keepalive' }), this.opts.pingMs ?? 25_000);
      this.pingTimer.unref?.();
    });
    ws.on('message', (raw) => {
      void this.handle(String(raw));
    });
    ws.on('error', (error: Error) => {
      if (this.ws !== ws) return;
      this.lastError = (error.message || 'connect failed').slice(0, 120);
    });
    ws.on('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopPing();
      if (this.stopped) return;
      this.opts.onStatus?.('offline', this.lastError);
      this.schedule();
    });
  }

  private async handle(raw: string): Promise<void> {
    const msg = parseWireMessage<ServerMessage>(raw);
    if (!msg) return;
    if (msg.type === 'run') {
      let result: RunResult;
      try {
        result = await this.opts.onRun(msg.action, msg.reqId);
      } catch (error) {
        result = { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
      this.send({ type: 'result', reqId: msg.reqId, ok: result.ok, error: result.error, detail: result.detail });
    } else if (msg.type === 'peers') {
      this.opts.onPeers?.(msg.devices);
    } else if (msg.type === 'event' && msg.event === 'config-updated') {
      this.opts.onConfigUpdated?.();
    }
  }
}
