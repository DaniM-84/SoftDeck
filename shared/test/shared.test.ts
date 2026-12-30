import { describe, expect, it } from 'vitest';
import {
  BUILTIN_THEMES,
  builtinPlugins,
  createDefaultConfig,
  describeAction,
  makeTheme,
  NEBULA_COLORS,
  normalizeConfig,
  parseAction,
  parsePluginManifest,
  parseTheme,
  pluginPage,
  resolveTheme,
  wsUrl,
} from '../src/index';

describe('default config', () => {
  it('has three usable pages and an active page', () => {
    const config = createDefaultConfig('fa');
    expect(config.pages.map((page) => page.id)).toEqual(['page-stream', 'page-design', 'page-code']);
    expect(config.pages.some((page) => page.id === config.activePageId)).toBe(true);
    expect(config.pages[0].buttons.length).toBeGreaterThanOrEqual(6);
  });

  it('resolves the default theme', () => {
    const config = createDefaultConfig('en');
    const theme = resolveTheme(config);
    expect(theme.id).toBe('nebula');
    expect(theme.colors.glowA).toBe('#4f7dff');
  });

  it('normalizes a broken config back to a valid one', () => {
    const fallback = createDefaultConfig('fa');
    const icon = 'data:image/png;base64,AAAA';
    const fixed = normalizeConfig(
      {
        pages: [
          {
            id: 'p1',
            name: 'X',
            buttons: [
              { id: 'b1', label: 'A', icon },
              { id: 'b2', label: 'B', icon: 'javascript:alert(1)' },
            ],
          },
        ],
        apps: [{ id: 'a1', name: 'Code', path: 'C:\\Tools\\Code.exe', icon }, { name: 'no path' }],
        activePageId: 'nope',
        themes: [{ bad: true }],
      },
      fallback,
    );
    expect(fixed.pages).toHaveLength(1);
    expect(fixed.pages[0].buttons[0].icon).toBe(icon);
    expect(fixed.pages[0].buttons[1].icon).toBeUndefined();
    expect(fixed.apps).toEqual([{ id: 'a1', name: 'Code', path: 'C:\\Tools\\Code.exe', icon }]);
    expect(fixed.activePageId).toBe('p1');
    expect(fixed.themes).toEqual([]);
    expect(fixed.language).toBe('fa');
  });
});

describe('actions', () => {
  it('validates actions from untrusted JSON', () => {
    expect(parseAction({ type: 'shortcut', keys: ' ctrl+s ' })).toEqual({ type: 'shortcut', keys: 'ctrl+s' });
    expect(parseAction({ type: 'shortcut', keys: '' })).toBeNull();
    expect(parseAction({ type: 'command', command: 'npm test', shell: 'powershell' })).toEqual({ type: 'command', command: 'npm test', shell: 'powershell' });
    expect(parseAction({ type: 'media', command: 'launch-missiles' })).toBeNull();
    expect(parseAction({ type: 'obs', command: 'scene', target: 'Scene 1' })).toEqual({ type: 'obs', command: 'scene', target: 'Scene 1' });
    expect(parseAction({ type: 'obs', command: 'scene' })).toEqual({ type: 'obs', command: 'scene' });
    expect(parseAction({ type: 'app', path: ' C:\\Tools\\code.exe ', args: ' --new ' })).toEqual({
      type: 'app',
      path: 'C:\\Tools\\code.exe',
      args: '--new',
    });
    expect(parseAction({ type: 'app', path: '' })).toBeNull();
    expect(parseAction({ type: 'unknown' })).toBeNull();
  });

  it('describes actions in both languages', () => {
    expect(describeAction({ type: 'media', command: 'volume-up' }, 'fa')).toBe('صدای بیشتر');
    expect(describeAction({ type: 'obs', command: 'scene', target: 'Intro' }, 'en')).toBe('Switch scene · Intro');
  });
});

describe('themes', () => {
  it('has three builtin themes with unique ids', () => {
    expect(new Set(BUILTIN_THEMES.map((theme) => theme.id)).size).toBe(BUILTIN_THEMES.length);
    expect(BUILTIN_THEMES[0].colors).toEqual(NEBULA_COLORS);
  });

  it('parses custom themes and fills defaults', () => {
    const theme = parseTheme({ id: 'my-theme', name: 'My Theme', colors: { glowA: '#ff00ff' } });
    expect(theme).not.toBeNull();
    expect(theme!.colors.glowA).toBe('#ff00ff');
    expect(theme!.colors.bgFrom).toBe(NEBULA_COLORS.bgFrom);
    expect(theme!.sound.pack).toBe('chime');
    expect(parseTheme({ id: 'Bad Id!', name: 'X', colors: {} })).toBeNull();
  });

  it('prefers a custom theme with the same id', () => {
    const custom = makeTheme('mine', 'Mine', { ...NEBULA_COLORS, accent: '#00ff00' });
    const theme = resolveTheme({ themes: [custom], themeId: 'mine' });
    expect(theme.colors.accent).toBe('#00ff00');
  });
});

describe('plugins', () => {
  it('validates builtin plugins', () => {
    for (const plugin of builtinPlugins()) {
      const parsed = parsePluginManifest(plugin);
      expect(parsed?.id).toBe(plugin.id);
      const page = pluginPage(plugin);
      expect(page?.buttons.length).toBe(plugin.buttons?.length);
    }
  });

  it('rejects bad plugin manifests', () => {
    expect(parsePluginManifest({ id: 'x', name: 'X', version: '1', author: 'a' })).toBeNull();
    expect(parsePluginManifest({ id: 'ok-id', name: 'X', version: '1', author: 'a', buttons: [{ label: 'bad', press: { type: 'media', command: 'nope' } }] })).toBeNull();
    expect(parsePluginManifest({ id: 'ok-id', name: 'X', version: '1', author: 'a', buttons: [{ label: 'ok', press: { type: 'mic', command: 'toggle' } }] })?.buttons).toHaveLength(1);
  });
});

describe('protocol helpers', () => {
  it('builds websocket urls without the URL class', () => {
    expect(wsUrl('http://localhost:4780', '/ws', { token: 'a b', role: 'phone' })).toBe('ws://localhost:4780/ws?token=a%20b&role=phone');
    expect(wsUrl('https://deck.example.com/', '/ws', { token: 't' })).toBe('wss://deck.example.com/ws?token=t');
    expect(wsUrl('wss://host/ws', '', {})).toBe('wss://host/ws');
    expect(wsUrl('192.168.1.5:47615', '/hub', { direct: '1' })).toBe('ws://192.168.1.5:47615/hub?direct=1');
  });
});
