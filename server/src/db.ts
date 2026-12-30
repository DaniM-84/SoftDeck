import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import {
  builtinPlugins,
  parsePluginManifest,
  type PluginManifest,
  type Role,
  type UserInfo,
} from '@softdeck/shared';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

export interface StoredPlugin extends PluginManifest {
  ownerId: string;
  downloads: number;
  createdAt: number;
}

function newId(prefix: string): string {
  return prefix + '_' + randomBytes(9).toString('base64url');
}

let envLoaded = false;

/** Loads .env from the current folder or next to the entry script, once. */
export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [
    process.env.SOFTDECK_ENV,
    path.resolve(process.cwd(), '.env'),
    path.resolve(path.dirname(process.argv[1] ?? '.'), '.env'),
  ].filter((file): file is string => !!file);
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      process.loadEnvFile(file);
    } catch {
      // Ignore an unreadable .env; environment variables still work.
    }
    break;
  }
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    salt TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tokens (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS configs (
    user_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    rev INTEGER NOT NULL,
    updated_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    last_seen BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS plugins (
    seq BIGSERIAL,
    id TEXT NOT NULL,
    version TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    manifest TEXT NOT NULL,
    downloads INTEGER NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (id, version)
  );
`;

export class Store {
  readonly pool: Pool;
  private readonly ready: Promise<void>;

  constructor(connectionString?: string) {
    let url = connectionString;
    if (!url) {
      loadEnv();
      url = process.env.DATABASE_URL;
    }
    if (!url) {
      throw new Error('DATABASE_URL is not set. Put it in server/.env or the environment.');
    }
    this.pool = new Pool({ connectionString: url });
    this.ready = this.migrate();
  }

  private async migrate(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(SCHEMA);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    await this.seedPlugins();
  }

  /** Resolves when the tables exist and built-in plugins are seeded. */
  async init(): Promise<void> {
    await this.ready;
  }

  /** Removes all rows and seeds the built-in plugins again. Used by tests. */
  async clearData(): Promise<void> {
    await this.ready;
    await this.pool.query('TRUNCATE users, tokens, configs, devices, plugins');
    await this.seedPlugins();
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async seedPlugins(): Promise<void> {
    for (const plugin of builtinPlugins()) {
      await this.pool.query(
        `INSERT INTO plugins (id, version, owner_id, manifest, downloads, created_at) VALUES ($1, $2, $3, $4, 0, $5)
         ON CONFLICT (id, version) DO NOTHING`,
        [plugin.id, plugin.version, 'system', JSON.stringify(plugin), Date.now()],
      );
    }
  }

  // ---------- users ----------

  private rowToUser(row: Record<string, unknown>): UserInfo {
    return { id: String(row.id), email: String(row.email), name: String(row.name) };
  }

  async createUser(email: string, name: string, password: string): Promise<{ user: UserInfo; token: string }> {
    await this.ready;
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new HttpError(400, 'bad-email');
    if (password.length < 8) throw new HttpError(400, 'weak-password');
    const cleanName = name.trim().slice(0, 60) || normalized.split('@')[0];
    const existing = await this.pool.query('SELECT 1 FROM users WHERE email = $1', [normalized]);
    if (existing.rowCount) throw new HttpError(409, 'email-taken');
    const id = newId('usr');
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    try {
      await this.pool.query(
        'INSERT INTO users (id, email, name, salt, pass_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, normalized, cleanName, salt, hash, Date.now()],
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new HttpError(409, 'email-taken');
      throw error;
    }
    const user: UserInfo = { id, email: normalized, name: cleanName };
    return { user, token: await this.createToken(id) };
  }

  async verifyUser(email: string, password: string): Promise<UserInfo> {
    await this.ready;
    const normalized = email.trim().toLowerCase();
    const result = await this.pool.query('SELECT id, email, name, salt, pass_hash FROM users WHERE email = $1', [normalized]);
    const row = result.rows[0] as Record<string, unknown> | undefined;
    if (!row) throw new HttpError(401, 'bad-credentials');
    const expected = Buffer.from(String(row.pass_hash), 'hex');
    const actual = scryptSync(password, String(row.salt), 64);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new HttpError(401, 'bad-credentials');
    }
    return this.rowToUser(row);
  }

  async createToken(userId: string): Promise<string> {
    await this.ready;
    const token = randomBytes(24).toString('hex');
    await this.pool.query('INSERT INTO tokens (token, user_id, created_at) VALUES ($1, $2, $3)', [token, userId, Date.now()]);
    return token;
  }

  async deleteToken(token: string): Promise<void> {
    await this.ready;
    await this.pool.query('DELETE FROM tokens WHERE token = $1', [token]);
  }

  async getUserByToken(token: string): Promise<UserInfo | null> {
    await this.ready;
    if (!token) return null;
    const result = await this.pool.query(
      'SELECT u.id, u.email, u.name FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.token = $1',
      [token],
    );
    const row = result.rows[0] as Record<string, unknown> | undefined;
    return row ? this.rowToUser(row) : null;
  }

  // ---------- config sync ----------

  async getConfig(userId: string): Promise<{ config: unknown; rev: number; updatedAt: number }> {
    await this.ready;
    const result = await this.pool.query('SELECT data, rev, updated_at FROM configs WHERE user_id = $1', [userId]);
    const row = result.rows[0] as Record<string, unknown> | undefined;
    if (!row) return { config: null, rev: 0, updatedAt: 0 };
    return { config: JSON.parse(String(row.data)), rev: Number(row.rev), updatedAt: Number(row.updated_at) };
  }

  async putConfig(userId: string, config: unknown): Promise<{ rev: number; updatedAt: number }> {
    await this.ready;
    if (!config || typeof config !== 'object' || !Array.isArray((config as { pages?: unknown }).pages)) {
      throw new HttpError(400, 'bad-config');
    }
    const updatedAt = Date.now();
    const result = await this.pool.query(
      `INSERT INTO configs (user_id, data, rev, updated_at) VALUES ($1, $2, 1, $3)
       ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, rev = configs.rev + 1, updated_at = EXCLUDED.updated_at
       RETURNING rev, updated_at`,
      [userId, JSON.stringify(config), updatedAt],
    );
    const row = result.rows[0] as Record<string, unknown>;
    return { rev: Number(row.rev), updatedAt: Number(row.updated_at) };
  }

  // ---------- devices ----------

  async upsertDevice(userId: string, deviceId: string, name: string, role: Role): Promise<void> {
    await this.ready;
    const cleanName = name.trim().slice(0, 60) || (role === 'desktop' ? 'Desktop' : 'Phone');
    await this.pool.query(
      `INSERT INTO devices (id, user_id, name, role, last_seen) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, name = EXCLUDED.name, role = EXCLUDED.role, last_seen = EXCLUDED.last_seen`,
      [deviceId.slice(0, 80), userId, cleanName, role, Date.now()],
    );
  }

  async listDevices(userId: string): Promise<{ id: string; name: string; role: Role; lastSeen: number }[]> {
    await this.ready;
    const result = await this.pool.query(
      'SELECT id, name, role, last_seen FROM devices WHERE user_id = $1 ORDER BY last_seen DESC',
      [userId],
    );
    return (result.rows as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      role: row.role === 'desktop' ? 'desktop' : 'phone',
      lastSeen: Number(row.last_seen),
    }));
  }

  // ---------- plugins ----------

  private rowToPlugin(row: Record<string, unknown>): StoredPlugin | null {
    const manifest = parsePluginManifest(JSON.parse(String(row.manifest)));
    if (!manifest) return null;
    return {
      ...manifest,
      ownerId: String(row.owner_id),
      downloads: Number(row.downloads ?? 0),
      createdAt: Number(row.created_at ?? 0),
    };
  }

  async listPlugins(): Promise<StoredPlugin[]> {
    await this.ready;
    const result = await this.pool.query(
      `SELECT owner_id, manifest, downloads, created_at FROM (
         SELECT DISTINCT ON (id) seq, owner_id, manifest, downloads, created_at
         FROM plugins ORDER BY id, seq DESC
       ) latest ORDER BY seq ASC`,
    );
    return (result.rows as Record<string, unknown>[])
      .map((row) => this.rowToPlugin(row))
      .filter((item): item is StoredPlugin => !!item);
  }

  async getPlugin(id: string): Promise<StoredPlugin | null> {
    await this.ready;
    const result = await this.pool.query(
      'SELECT owner_id, manifest, downloads, created_at FROM plugins WHERE id = $1 ORDER BY created_at DESC LIMIT 1',
      [id],
    );
    const row = result.rows[0] as Record<string, unknown> | undefined;
    return row ? this.rowToPlugin(row) : null;
  }

  async publishPlugin(manifest: PluginManifest, ownerId: string): Promise<void> {
    await this.ready;
    const existing = await this.pool.query('SELECT owner_id FROM plugins WHERE id = $1 LIMIT 1', [manifest.id]);
    const row = existing.rows[0] as Record<string, unknown> | undefined;
    if (row && String(row.owner_id) !== ownerId && String(row.owner_id) !== 'system') {
      throw new HttpError(403, 'plugin-id-taken');
    }
    if (row && String(row.owner_id) === 'system') {
      // Built-in plugins can only be replaced by a newer version from the system owner.
      throw new HttpError(403, 'plugin-is-builtin');
    }
    await this.pool.query(
      `INSERT INTO plugins (id, version, owner_id, manifest, downloads, created_at) VALUES ($1, $2, $3, $4, 0, $5)
       ON CONFLICT (id, version) DO UPDATE SET manifest = EXCLUDED.manifest, created_at = EXCLUDED.created_at`,
      [manifest.id, manifest.version, ownerId, JSON.stringify(manifest), Date.now()],
    );
  }

  async addDownload(id: string): Promise<void> {
    await this.ready;
    await this.pool.query('UPDATE plugins SET downloads = downloads + 1 WHERE id = $1', [id]);
  }
}
