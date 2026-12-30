import { describe, expect, it, vi } from 'vitest';
import { executeAction, obsRequestFor, type ExecutorDeps } from '../src/main/executor';
import { agentArgs, launchArgs } from '../src/main/powershell';
import { appsArgs, parseInstalledApps } from '../src/main/apps';
import { sanitizeSettings, SettingsStore } from '../src/main/settings';
import { createDefaultConfig } from '@softdeck/shared';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function deps(overrides: Partial<ExecutorDeps> = {}) {
  const calls: string[] = [];
  const base: ExecutorDeps = {
    agent: vi.fn(async (kind, value) => {
      calls.push(`agent:${kind}:${value}`);
    }),
    command: vi.fn(async (command, opts) => {
      calls.push(`command:${command}:${opts.cwd}:${opts.shell}`);
    }),
    launch: vi.fn(async (appPath, args) => {
      calls.push(`launch:${appPath}:${args ?? ''}`);
    }),
    obs: {
      request: vi.fn(async (type, data) => {
        calls.push(`obs:${type}:${JSON.stringify(data ?? {})}`);
        return {};
      }),
    },
    defaultCwd: 'C:\\work',
  };
  return { deps: { ...base, ...overrides }, calls };
}

describe('desktop executor', () => {
  it('routes keyboard shortcuts and media commands to the PowerShell agent', async () => {
    const { deps: d, calls } = deps();
    expect(await executeAction({ type: 'shortcut', keys: 'ctrl+shift+p' }, d)).toEqual({ ok: true, detail: 'sent' });
    expect(await executeAction({ type: 'media', command: 'volume-up' }, d)).toEqual({ ok: true, detail: 'sent' });
    expect(await executeAction({ type: 'media', command: 'play-pause' }, d)).toEqual({ ok: true, detail: 'sent' });
    expect(calls).toEqual(['agent:keys:ctrl+shift+p', 'agent:media:volume-up', 'agent:media:play-pause']);
  });

  it('routes microphone commands to the agent', async () => {
    const { deps: d, calls } = deps();
    expect(await executeAction({ type: 'mic', command: 'toggle' }, d)).toEqual({ ok: true, detail: 'done' });
    expect(await executeAction({ type: 'mic', command: 'mute' }, d)).toEqual({ ok: true, detail: 'done' });
    expect(calls).toEqual(['agent:mic:toggle', 'agent:mic:mute']);
  });

  it('runs commands in the action folder or the default folder', async () => {
    const { deps: d, calls } = deps();
    await executeAction({ type: 'command', command: 'npm run build' }, d);
    await executeAction({ type: 'command', command: 'git status', cwd: 'C:\\repo', shell: 'powershell' }, d);
    expect(calls).toEqual(['command:npm run build:C:\\work:cmd', 'command:git status:C:\\repo:powershell']);
  });

  it('opens Windows programs with their path and arguments', async () => {
    const { deps: d, calls } = deps();
    expect(await executeAction({ type: 'app', path: 'C:\\Tools\\Code.exe' }, d)).toEqual({ ok: true, detail: 'opened' });
    expect(await executeAction({ type: 'app', path: 'C:\\Tools\\Code.exe', args: '--new' }, d)).toEqual({ ok: true, detail: 'opened' });
    expect(calls).toEqual(['launch:C:\\Tools\\Code.exe:', 'launch:C:\\Tools\\Code.exe:--new']);
  });

  it('maps OBS commands to obs-websocket v5 requests', async () => {
    const { deps: d, calls } = deps();
    await executeAction({ type: 'obs', command: 'stream-toggle' }, d);
    await executeAction({ type: 'obs', command: 'record-stop' }, d);
    await executeAction({ type: 'obs', command: 'scene', target: 'Intro' }, d);
    await executeAction({ type: 'obs', command: 'source-toggle', target: 'Mic/Aux' }, d);
    await executeAction({ type: 'obs', command: 'source-mute', target: 'Music' }, d);
    await executeAction({ type: 'obs', command: 'source-unmute', target: 'Music' }, d);
    expect(calls).toEqual([
      'obs:ToggleStream:{}',
      'obs:StopRecord:{}',
      'obs:SetCurrentProgramScene:{"sceneName":"Intro"}',
      'obs:ToggleInputMute:{"inputName":"Mic/Aux"}',
      'obs:SetInputMute:{"inputName":"Music","inputMute":true}',
      'obs:SetInputMute:{"inputName":"Music","inputMute":false}',
    ]);
    expect(obsRequestFor({ type: 'obs', command: 'scene', target: '' })).toEqual({ error: 'obs-target-missing' });
    expect(obsRequestFor({ type: 'obs', command: 'stream-start' })).toEqual({ type: 'StartStream', data: {} });
  });

  it('reports failures instead of throwing', async () => {
    const { deps: d } = deps({
      obs: {
        request: vi.fn(async () => {
          throw new Error('obs-offline: connect ECONNREFUSED');
        }),
      },
      agent: vi.fn(async () => {
        throw new Error('Unknown key: foo');
      }),
    });
    expect(await executeAction({ type: 'obs', command: 'stream-toggle' }, d)).toEqual({
      ok: false,
      error: 'obs-offline: connect ECONNREFUSED',
    });
    expect(await executeAction({ type: 'shortcut', keys: 'foo' }, d)).toEqual({ ok: false, error: 'Unknown key: foo' });
    expect(await executeAction({ type: 'obs', command: 'scene' }, d)).toEqual({ ok: false, error: 'obs-target-missing' });
  });

  it('builds PowerShell helper arguments', () => {
    expect(agentArgs('C:\\app\\softdeck-agent.ps1', 'keys', 'ctrl+s')).toEqual([
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      'C:\\app\\softdeck-agent.ps1',
      '-Kind',
      'keys',
      '-Value',
      'ctrl+s',
    ]);
    expect(launchArgs('C:\\app\\softdeck-agent.ps1', 'C:\\App\\tool.exe', '--flag')).toEqual([
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      'C:\\app\\softdeck-agent.ps1',
      '-Kind',
      'launch',
      '-Value',
      'C:\\App\\tool.exe',
      '-Extra',
      '--flag',
    ]);
    expect(launchArgs('C:\\app\\softdeck-agent.ps1', 'C:\\App\\tool.exe')).toHaveLength(10);
  });

  it('reads installed programs from the apps helper', () => {
    expect(appsArgs('C:\\app\\softdeck-apps.ps1', 'list')).toEqual([
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      'C:\\app\\softdeck-apps.ps1',
      '-Mode',
      'list',
    ]);
    expect(appsArgs('C:\\app\\softdeck-apps.ps1', 'icon', 'C:\\App\\x.exe')).toEqual([
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      'C:\\app\\softdeck-apps.ps1',
      '-Mode',
      'icon',
      '-Value',
      'C:\\App\\x.exe',
    ]);
    expect(parseInstalledApps(JSON.stringify({ name: 'Notepad', path: 'C:\\Windows\\notepad.exe' }))).toEqual([
      { name: 'Notepad', path: 'C:\\Windows\\notepad.exe' },
    ]);
    expect(
      parseInstalledApps(
        JSON.stringify([
          { name: 'A', path: 'C:\\a.exe' },
          { name: 'A2', path: 'c:\\A.exe' },
          { name: 'Bad' },
        ]),
      ),
    ).toEqual([{ name: 'A', path: 'C:\\a.exe' }]);
    expect(parseInstalledApps('not json')).toEqual([]);
  });
});

describe('desktop settings', () => {
  it('fills defaults for missing or broken fields', () => {
    const fixed = sanitizeSettings({ config: { pages: 'bad' }, hub: { port: 99999 }, token: 7 });
    expect(fixed.config.pages.length).toBeGreaterThan(0);
    expect(fixed.hub.port).toBe(65535);
    expect(fixed.hub.token.length).toBeGreaterThan(8);
    expect(fixed.token).toBe('');
    expect(fixed.obs.port).toBe(4455);
  });

  it('saves and reloads settings from disk', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'softdeck-test-'));
    const file = path.join(dir, 'settings.json');
    try {
      const store = new SettingsStore(file);
      store.patch({ deviceName: 'Studio PC', deviceId: 'pc-9' });
      const again = new SettingsStore(file);
      expect(again.get().deviceName).toBe('Studio PC');
      expect(again.get().deviceId).toBe('pc-9');
      const cfg = createDefaultConfig('en');
      again.patch({ config: cfg });
      expect(new SettingsStore(file).get().config.language).toBe('en');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
