import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import {
  createDefaultConfig,
  DEFAULT_HUB_PORT,
  DEFAULT_SERVER_URL,
  normalizeConfig,
  uid,
  type DeckConfig,
  type UserInfo,
} from '@softdeck/shared';

export interface DesktopSettings {
  serverUrl: string;
  token: string;
  user: UserInfo | null;
  deviceId: string;
  deviceName: string;
  config: DeckConfig;
  installedPlugins: string[];
  obs: { host: string; port: number; password: string };
  defaultCwd: string;
  hub: { enabled: boolean; port: number; lan: boolean; token: string };
}

export function defaultSettings(): DesktopSettings {
  return {
    serverUrl: DEFAULT_SERVER_URL,
    token: '',
    user: null,
    deviceId: uid('pc'),
    deviceName: os.hostname() || 'Desktop',
    config: createDefaultConfig('fa'),
    installedPlugins: [],
    obs: { host: '127.0.0.1', port: 4455, password: '' },
    defaultCwd: os.homedir(),
    hub: { enabled: true, port: DEFAULT_HUB_PORT, lan: false, token: randomBytes(12).toString('hex') },
  };
}

/** Merge raw saved data over defaults, so older or broken files still load. */
export function sanitizeSettings(raw: unknown): DesktopSettings {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const value = raw as Partial<DesktopSettings> & Record<string, unknown>;
  const hub = { ...base.hub, ...(typeof value.hub === 'object' && value.hub ? value.hub : {}) };
  hub.port = Number.isFinite(hub.port) ? Math.min(65535, Math.max(1, Math.trunc(hub.port))) : base.hub.port;
  hub.enabled = hub.enabled !== false;
  hub.lan = hub.lan === true;
  if (typeof hub.token !== 'string' || !hub.token) hub.token = base.hub.token;
  const obs = { ...base.obs, ...(typeof value.obs === 'object' && value.obs ? value.obs : {}) };
  obs.port = Number.isFinite(obs.port) ? Math.min(65535, Math.max(1, Math.trunc(obs.port))) : base.obs.port;
  if (typeof obs.host !== 'string' || !obs.host.trim()) obs.host = base.obs.host;
  if (typeof obs.password !== 'string') obs.password = '';
  return {
    serverUrl: typeof value.serverUrl === 'string' && value.serverUrl.trim() ? value.serverUrl.trim() : base.serverUrl,
    token: typeof value.token === 'string' ? value.token : '',
    user: value.user && typeof value.user === 'object' ? (value.user as UserInfo) : null,
    deviceId: typeof value.deviceId === 'string' && value.deviceId ? value.deviceId : base.deviceId,
    deviceName: typeof value.deviceName === 'string' && value.deviceName ? value.deviceName : base.deviceName,
    config: normalizeConfig(value.config, base.config),
    installedPlugins: Array.isArray(value.installedPlugins) ? value.installedPlugins.map(String) : [],
    obs,
    defaultCwd: typeof value.defaultCwd === 'string' ? value.defaultCwd : base.defaultCwd,
    hub,
  };
}

export class SettingsStore {
  private data: DesktopSettings;

  constructor(readonly file: string) {
    this.data = this.load();
  }

  private load(): DesktopSettings {
    try {
      if (fs.existsSync(this.file)) {
        return sanitizeSettings(JSON.parse(fs.readFileSync(this.file, 'utf8')));
      }
    } catch (error) {
      console.error('[settings] could not read settings, using defaults:', error);
    }
    return defaultSettings();
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (error) {
      console.error('[settings] could not write settings:', error);
    }
  }

  get(): DesktopSettings {
    return this.data;
  }

  patch(partial: Partial<DesktopSettings>): DesktopSettings {
    const next = sanitizeSettings({ ...this.data, ...partial });
    next.config = { ...next.config, updatedAt: Date.now() };
    this.data = next;
    this.save();
    return this.data;
  }
}
