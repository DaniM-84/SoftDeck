import crypto from 'node:crypto';
import WebSocket from 'ws';

export interface ObsOptions {
  host: string;
  port: number;
  password?: string;
  timeoutMs?: number;
}

const OP_HELLO = 0;
const OP_IDENTIFY = 1;
const OP_IDENTIFIED = 2;
const OP_REQUEST = 6;
const OP_REQUEST_RESPONSE = 7;

/** obs-websocket v5 authentication string: base64(sha256(base64(sha256(password + salt)) + challenge)). */
export function obsAuth(password: string, salt: string, challenge: string): string {
  const secret = crypto.createHash('sha256').update(password + salt).digest('base64');
  return crypto.createHash('sha256').update(secret + challenge).digest('base64');
}

interface Waiter {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

/** Minimal obs-websocket v5 client: one request at a time over a shared socket. */
export class ObsClient {
  private ws: WebSocket | null = null;
  private ready: Promise<void> | null = null;
  private seq = 0;
  private waiters = new Map<string, Waiter>();

  constructor(private readonly opts: ObsOptions) {}

  async request(requestType: string, requestData: Record<string, unknown> = {}): Promise<unknown> {
    await this.connect();
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) throw new Error('obs-offline');
    const requestId = 'r' + ++this.seq;
    const timeout = this.opts.timeoutMs ?? 5000;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(requestId);
        reject(new Error('obs-timeout'));
      }, timeout);
      timer.unref?.();
      this.waiters.set(requestId, { resolve, reject, timer });
      ws.send(JSON.stringify({ op: OP_REQUEST, d: { requestType, requestId, requestData } }));
    });
  }

  close(): void {
    const ws = this.ws;
    this.reset();
    try {
      ws?.close();
    } catch {
      // ignore
    }
  }

  private reset(): void {
    for (const waiter of this.waiters.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('obs-closed'));
    }
    this.waiters.clear();
    const ws = this.ws;
    this.ws = null;
    this.ready = null;
    ws?.removeAllListeners();
  }

  private connect(): Promise<void> {
    if (this.ready) return this.ready;
    const timeout = this.opts.timeoutMs ?? 5000;
    this.ready = new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://${this.opts.host}:${this.opts.port}`);
      this.ws = ws;
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) {
          this.reset();
          reject(error);
        } else resolve();
      };
      const timer = setTimeout(() => finish(new Error('obs-timeout')), timeout);
      timer.unref?.();
      ws.on('error', (error: Error) => finish(new Error('obs-offline: ' + (error.message || 'connect failed').slice(0, 80))));
      ws.on('close', () => {
        if (!settled) {
          finish(new Error('obs-closed'));
          return;
        }
        if (this.ws === ws) this.reset();
      });
      ws.on('message', (raw) => {
        let msg: { op?: number; d?: Record<string, any> };
        try {
          msg = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (msg.op === OP_HELLO) {
          const hello = msg.d ?? {};
          const identify: Record<string, unknown> = { rpcVersion: 1, eventSubscriptions: 0 };
          if (hello.authentication) {
            identify.authentication = obsAuth(
              this.opts.password ?? '',
              String(hello.authentication.salt ?? ''),
              String(hello.authentication.challenge ?? ''),
            );
          }
          ws.send(JSON.stringify({ op: OP_IDENTIFY, d: identify }));
        } else if (msg.op === OP_IDENTIFIED) {
          finish();
        } else if (msg.op === OP_REQUEST_RESPONSE) {
          const d = msg.d ?? {};
          const waiter = this.waiters.get(String(d.requestId ?? ''));
          if (!waiter) return;
          this.waiters.delete(String(d.requestId));
          clearTimeout(waiter.timer);
          if (d.requestStatus?.result) waiter.resolve(d.responseData ?? {});
          else waiter.reject(new Error(String(d.requestStatus?.comment || 'obs-error')));
        }
      });
    });
    return this.ready;
  }
}
