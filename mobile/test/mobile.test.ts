import { describe, expect, it } from 'vitest';
import { createDefaultConfig, builtinPlugins, parsePluginManifest } from '@softdeck/shared';
import { dragDirection, gestureHints, resolveRelease, DRAG_THRESHOLD, HOLD_MS } from '../src/lib/gesture';
import { installPlugin, uninstallPlugin } from '../src/lib/plugins';
import { linkUrl, normalizeHubUrl } from '../src/lib/link';
import { hexAlpha } from '../src/theme';

describe('phone gestures', () => {
  it('detects vertical drags only', () => {
    expect(dragDirection(0, -DRAG_THRESHOLD - 1)).toBe('dragUp');
    expect(dragDirection(0, DRAG_THRESHOLD + 1)).toBe('dragDown');
    expect(dragDirection(0, -10)).toBeNull();
    expect(dragDirection(120, -50)).toBeNull();
    expect(dragDirection(-20, 60)).toBe('dragDown');
    expect(dragDirection(-80, 60)).toBeNull();
  });

  it('picks hold for long presses and press for short taps', () => {
    const button = {
      id: 'b1',
      label: 'Mic',
      press: { type: 'mic' as const, command: 'toggle' as const },
      hold: { type: 'mic' as const, command: 'mute' as const },
      dragUp: { type: 'media' as const, command: 'volume-up' as const },
    };
    expect(resolveRelease(button, 80)).toEqual({ slot: 'press', action: button.press });
    expect(resolveRelease(button, HOLD_MS + 50)).toEqual({ slot: 'hold', action: button.hold });
    // A button with only a hold action fires it on a normal tap too.
    expect(resolveRelease({ id: 'b2', label: 'X', hold: button.hold }, 50)).toEqual({ slot: 'hold', action: button.hold });
    expect(resolveRelease({ id: 'b3', label: 'Empty' }, 50)).toBeNull();
    expect(gestureHints(button)).toEqual(['tap', 'hold', '↑']);
  });
});

describe('plugin install on the phone', () => {
  it('adds themes and a deck page, and removes both on uninstall', () => {
    const config = createDefaultConfig('fa');
    const manifest = builtinPlugins()[0];
    const next = installPlugin(config, manifest);
    expect(next.pages.map((page) => page.id)).toContain('plugin:' + manifest.id);
    expect(next.themes.map((theme) => theme.id)).toContain('studio-neon');
    expect(next.pages.find((page) => page.id === 'plugin:' + manifest.id)?.buttons.length).toBe(manifest.buttons?.length);

    // Installing the same plugin again replaces its page, not duplicates it.
    const again = installPlugin(next, manifest);
    expect(again.pages.filter((page) => page.id === 'plugin:' + manifest.id)).toHaveLength(1);
    expect(again.themes.filter((theme) => theme.id === 'studio-neon')).toHaveLength(1);

    const withTheme = { ...again, themeId: 'studio-neon' };
    const removed = uninstallPlugin(withTheme, manifest);
    expect(removed.pages.some((page) => page.id === 'plugin:' + manifest.id)).toBe(false);
    expect(removed.themes.some((theme) => theme.id === 'studio-neon')).toBe(false);
    expect(removed.themeId).toBe('nebula');
  });

  it('accepts the store manifests and rejects broken ones', () => {
    for (const plugin of builtinPlugins()) expect(parsePluginManifest(plugin)).not.toBeNull();
    expect(parsePluginManifest({ id: 'x' })).toBeNull();
  });
});

describe('connection urls', () => {
  it('normalizes hub addresses typed by the user', () => {
    expect(normalizeHubUrl('192.168.1.10:47615')).toBe('ws://192.168.1.10:47615');
    expect(normalizeHubUrl('http://192.168.1.10:47615/')).toBe('ws://192.168.1.10:47615');
    expect(normalizeHubUrl('https://pc.example.com')).toBe('wss://pc.example.com');
    expect(normalizeHubUrl('ws://pc.local:47615')).toBe('ws://pc.local:47615');
    expect(normalizeHubUrl('  ')).toBe('');
  });

  it('builds relay and hub websocket urls', () => {
    const relay = linkUrl({
      mode: 'relay',
      serverUrl: 'https://relay.example.com/',
      token: 'tok',
      deviceId: 'phone-1',
      deviceName: 'Pixel 7',
    });
    expect(relay).toBe('wss://relay.example.com/ws?token=tok&role=phone&deviceId=phone-1&name=Pixel%207');

    const hub = linkUrl({
      mode: 'hub',
      hubUrl: '192.168.1.10:47615',
      token: 'pair',
      deviceId: 'phone-1',
      deviceName: 'Phone',
    });
    expect(hub).toBe('ws://192.168.1.10:47615/ws?token=pair&role=phone&deviceId=phone-1&name=Phone');
  });

  it('converts hex colors for glass backgrounds', () => {
    expect(hexAlpha('#6ea8ff', 0.2)).toBe('rgba(110, 168, 255, 0.2)');
    expect(hexAlpha('rgba(1,2,3,0.4)', 0.5)).toBe('rgba(1,2,3,0.4)');
  });
});
