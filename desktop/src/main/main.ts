import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeConfig, parseAction } from '@softdeck/shared';
import { SettingsStore, type DesktopSettings } from './settings';
import { errorMessage, executeAction, type ExecutorDeps } from './executor';
import { createAgent, createCommandRunner, createLauncher } from './powershell';
import { appNameFromPath, createAppScanner } from './apps';
import { ObsClient } from './obs';
import { DesktopNode, type NodeStatus } from './desktopNode';

const capturePath = process.env.SOFTDECK_SCREENSHOT || '';
const dataDir = process.env.SOFTDECK_DATA_DIR || app.getPath('userData');
const settings = new SettingsStore(path.join(dataDir, 'settings.json'));
const agentScript = path.join(app.getAppPath(), 'resources', 'softdeck-agent.ps1');
const appScanner = createAppScanner(path.join(app.getAppPath(), 'resources', 'softdeck-apps.ps1'));

let win: BrowserWindow | null = null;
let obs: ObsClient | null = null;
let obsKey = '';

function obsClient(s: DesktopSettings): ObsClient {
  const key = s.obs.host + ':' + s.obs.port + ':' + s.obs.password;
  if (!obs || obsKey !== key) {
    obs?.close();
    obs = new ObsClient(s.obs);
    obsKey = key;
  }
  return obs;
}

function send(channel: string, payload?: unknown): void {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function deps(): ExecutorDeps {
  const s = settings.get();
  return {
    agent: createAgent(agentScript),
    command: createCommandRunner(),
    launch: createLauncher(agentScript),
    obs: obsClient(s),
    defaultCwd: s.defaultCwd,
  };
}

const node = new DesktopNode({
  execute: (action) => executeAction(action, deps()),
  onConfigUpdated: () => send('softdeck:config-updated'),
  onStatus: (status: NodeStatus) => send('softdeck:status', status),
});

function state() {
  return {
    settings: settings.get(),
    status: node.status,
    platform: process.platform,
    version: app.getVersion(),
    appPath: app.getAppPath(),
  };
}

function registerIpc(): void {
  ipcMain.handle('softdeck:getState', () => state());
  ipcMain.handle('softdeck:saveSettings', async (_event, patch: Partial<DesktopSettings>) => {
    const merged: Partial<DesktopSettings> = { ...(patch ?? {}) };
    // Keep nested objects whole: a partial hub patch must not drop its token.
    const current = settings.get();
    if (merged.hub) merged.hub = { ...current.hub, ...merged.hub };
    if (merged.obs) merged.obs = { ...current.obs, ...merged.obs };
    const saved = settings.patch(merged);
    if (merged.obs) {
      obs?.close();
      obs = null;
    }
    await node.apply(saved);
    return { settings: saved, status: node.status };
  });
  ipcMain.handle('softdeck:setConfig', async (_event, config: unknown) => {
    // The relay notifies other devices after the PUT /api/sync/config request succeeds.
    return settings.patch({ config: normalizeConfig(config, settings.get().config) });
  });
  ipcMain.handle('softdeck:setInstalledPlugins', (_event, ids: unknown) =>
    settings.patch({ installedPlugins: Array.isArray(ids) ? ids.map(String) : [] }),
  );
  ipcMain.handle('softdeck:testObs', async () => {
    try {
      const data = (await obsClient(settings.get()).request('GetVersion')) as { obsVersion?: string };
      return { ok: true, detail: data?.obsVersion || 'connected' };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  });
  ipcMain.handle('softdeck:testAction', async (_event, raw: unknown) => {
    const action = parseAction(raw);
    if (!action) return { ok: false, error: 'bad-action' };
    return executeAction(action, deps());
  });
  ipcMain.handle('softdeck:listApps', async () => {
    try {
      return { ok: true, apps: await appScanner.list() };
    } catch (error) {
      return { ok: false, apps: [], error: errorMessage(error) };
    }
  });
  ipcMain.handle('softdeck:pickApp', async () => {
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'SoftDeck',
      properties: ['openFile'],
      filters: [
        { name: 'Programs', extensions: process.platform === 'win32' ? ['exe', 'lnk', 'bat', 'cmd'] : ['*'] },
        { name: 'All files', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const selected = result.filePaths[0];
    const info: { name: string; path: string; icon?: string } = { name: appNameFromPath(selected), path: selected };
    try {
      info.icon = await appScanner.icon(selected);
    } catch {
      // a missing icon must not block adding the app
    }
    return info;
  });
  ipcMain.handle('softdeck:appIcon', async (_event, rawPath: unknown) => {
    const appPath = typeof rawPath === 'string' ? rawPath : '';
    try {
      return { ok: true, icon: await appScanner.icon(appPath) };
    } catch (error) {
      return { ok: false, icon: '', error: errorMessage(error) };
    }
  });
  ipcMain.handle('softdeck:exportConfig', async () => {
    if (!win) return { ok: false, error: 'no-window' };
    const result = await dialog.showSaveDialog(win, {
      title: 'SoftDeck',
      defaultPath: path.join(app.getPath('documents'), 'softdeck-backup.json'),
      filters: [{ name: 'SoftDeck backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    try {
      const data = JSON.stringify({ exportedAt: Date.now(), config: settings.get().config }, null, 2);
      fs.writeFileSync(result.filePath, data, 'utf8');
      return { ok: true, path: result.filePath };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  });
  ipcMain.handle('softdeck:importConfig', async () => {
    if (!win) return { ok: false, error: 'no-window' };
    const result = await dialog.showOpenDialog(win, {
      title: 'SoftDeck',
      properties: ['openFile'],
      filters: [{ name: 'SoftDeck backup', extensions: ['json'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true };
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
      const data = raw && typeof raw === 'object' && 'config' in raw ? (raw as { config: unknown }).config : raw;
      const saved = settings.patch({ config: normalizeConfig(data, settings.get().config) });
      await node.apply(saved);
      node.notifyConfigUpdated();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  });
}

async function createWindow(): Promise<void> {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    show: !capturePath,
    backgroundColor: '#05060f',
    title: 'SoftDeck',
    icon: path.join(app.getAppPath(), 'resources', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(app.getAppPath(), 'dist-electron', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  const devUrl = process.env.SOFTDECK_DEV_URL;
  if (devUrl) await win.loadURL(devUrl);
  else await win.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'));

  if (capturePath) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    if (process.env.SOFTDECK_SCREENSHOT_TAB || process.env.SOFTDECK_SCREENSHOT_CLICK) {
      // Hidden windows do not repaint, so show the window fully transparent for the tab click.
      win.setSkipTaskbar(true);
      win.setOpacity(0);
      win.showInactive();
    }
    if (process.env.SOFTDECK_SCREENSHOT_TAB) {
      await win.webContents.executeJavaScript(
        `(() => { const btn = document.querySelectorAll('nav.tabs button')[${Number(process.env.SOFTDECK_SCREENSHOT_TAB) || 0}]; if (btn) btn.click(); })()`,
      );
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    const clickSelector = process.env.SOFTDECK_SCREENSHOT_CLICK;
    if (clickSelector) {
      await win.webContents.executeJavaScript(
        `(() => { const el = document.querySelector(${JSON.stringify(clickSelector)}); if (el) el.click(); })()`,
      );
      await new Promise((resolve) => setTimeout(resolve, Number(process.env.SOFTDECK_SCREENSHOT_DELAY) || 800));
    }
    const image = await win.webContents.capturePage();
    fs.mkdirSync(path.dirname(capturePath), { recursive: true });
    fs.writeFileSync(capturePath, image.toPNG());
    app.quit();
  }
}

if (!app.requestSingleInstanceLock() && !capturePath) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(async () => {
    if (process.platform === 'win32') app.setAppUserModelId('com.softdeck.desktop');
    registerIpc();
    await node.apply(settings.get());
    await createWindow();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    obs?.close();
    void node.stop();
  });
}
