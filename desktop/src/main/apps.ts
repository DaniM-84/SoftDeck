import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface InstalledApp {
  name: string;
  path: string;
  args?: string;
  /** PNG data URL of the program icon, when Windows has one. */
  icon?: string;
}

/** Arguments for the PowerShell app helper (pure function for tests). */
export function appsArgs(scriptPath: string, mode: 'list' | 'icon', value = ''): string[] {
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Mode', mode];
  if (value) args.push('-Value', value);
  return args;
}

/** Parse the JSON output of the app helper. Accepts one object or an array. */
export function parseInstalledApps(raw: string): InstalledApp[] {
  const text = raw.trim();
  if (!text) return [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const list = Array.isArray(data) ? data : [data];
  const seen = new Set<string>();
  const result: InstalledApp[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    const appPath = typeof value.path === 'string' ? value.path.trim() : '';
    if (!appPath || seen.has(appPath.toLowerCase())) continue;
    seen.add(appPath.toLowerCase());
    const app: InstalledApp = {
      name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : path.basename(appPath, path.extname(appPath)),
      path: appPath,
    };
    if (typeof value.args === 'string' && value.args.trim()) app.args = value.args.trim();
    if (typeof value.icon === 'string' && value.icon.startsWith('data:image/') && value.icon.length < 400_000) {
      app.icon = value.icon;
    }
    result.push(app);
  }
  return result;
}

export function appNameFromPath(appPath: string): string {
  return path.basename(appPath, path.extname(appPath)) || appPath;
}

function runScript(scriptPath: string, mode: 'list' | 'icon', value = ''): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new Error('windows-only'));
      return;
    }
    const child = spawn('powershell.exe', appsArgs(scriptPath, mode, value), { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 4_000_000) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += String(chunk);
    });
    child.once('error', (error) => reject(error));
    child.once('close', (code) => {
      if (code === 0) resolve(stdout);
      else {
        const first = stderr.trim().split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
        reject(new Error(first.slice(0, 200) || 'apps-script-failed'));
      }
    });
  });
}

export interface AppScanner {
  list(): Promise<InstalledApp[]>;
  /** PNG data URL, or empty string when Windows has no icon for the file. */
  icon(appPath: string): Promise<string>;
}

export function createAppScanner(scriptPath: string): AppScanner {
  return {
    async list() {
      return parseInstalledApps(await runScript(scriptPath, 'list'));
    },
    async icon(appPath: string) {
      if (!appPath || !fs.existsSync(appPath)) return '';
      const out = (await runScript(scriptPath, 'icon', appPath)).trim();
      return out.startsWith('data:image/') ? out : '';
    },
  };
}
