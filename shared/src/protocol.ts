import type { Action, DeviceInfo } from './types';

export const APP_VERSION = '0.1.0';
export const DEFAULT_SERVER_PORT = 4780;
/** Public SoftDeck relay (Tailscale Funnel). Users can still change the server address in the app. */
export const DEFAULT_SERVER_URL = 'https://desktop-n31luu7.tail3f7c3d.ts.net';
export const DEFAULT_HUB_PORT = 47615;

export type Role = 'phone' | 'desktop';

/** Messages sent by phone or desktop to the relay server (or to the local desktop hub). */
export type ClientMessage =
  | { type: 'run'; reqId: string; action: Action; to?: string }
  | { type: 'result'; reqId: string; ok: boolean; error?: string; detail?: string }
  | { type: 'ping'; reqId: string }
  | { type: 'notify'; event: 'config-updated' };

/** Messages sent by the relay server (or local desktop hub) to clients. */
export type ServerMessage =
  | { type: 'welcome'; deviceId: string; devices: DeviceInfo[] }
  | { type: 'peers'; devices: DeviceInfo[] }
  | { type: 'run'; reqId: string; action: Action; to?: string }
  | { type: 'result'; reqId: string; ok: boolean; error?: string; detail?: string }
  | { type: 'pong'; reqId: string }
  | { type: 'event'; event: 'config-updated' }
  | { type: 'error'; message: string };

export function parseWireMessage<T>(raw: string): T | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const type = (value as { type?: unknown }).type;
    return typeof type === 'string' ? (value as T) : null;
  } catch {
    return null;
  }
}

/**
 * Build a websocket URL from an http(s) or ws(s) base URL and query params.
 * Uses string operations only, because React Native has a limited URL class.
 */
export function wsUrl(baseUrl: string, path: string, params: Record<string, string> = {}): string {
  let base = baseUrl.trim().replace(/\/+$/, '');
  if (/^https:\/\//i.test(base)) base = 'wss://' + base.slice(8);
  else if (/^http:\/\//i.test(base)) base = 'ws://' + base.slice(7);
  else if (!/^wss?:\/\//i.test(base)) base = 'ws://' + base;
  const query = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== '')
    .map((key) => encodeURIComponent(key) + '=' + encodeURIComponent(params[key]))
    .join('&');
  return base + path + (query ? '?' + query : '');
}

export function normalizeServerUrl(input: string): string {
  let value = input.trim().replace(/\/+$/, '');
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = 'http://' + value;
  return value;
}
