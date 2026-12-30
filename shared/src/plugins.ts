import { parseAction } from './actions';
import { parseTheme } from './themes';
import type { DeckButton, DeckPage, PluginButtonPreset, PluginCategory, PluginManifest } from './types';

export const PLUGIN_CATEGORIES: { value: PluginCategory; fa: string; en: string }[] = [
  { value: 'streaming', fa: 'استریم', en: 'Streaming' },
  { value: 'design', fa: 'طراحی', en: 'Design' },
  { value: 'coding', fa: 'برنامه‌نویسی', en: 'Coding' },
  { value: 'media', fa: 'موسیقی و صدا', en: 'Media' },
  { value: 'system', fa: 'سیستم', en: 'System' },
  { value: 'other', fa: 'دیگر', en: 'Other' },
];

export function uid(prefix = 'id'): string {
  return prefix + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

function parsePreset(raw: unknown): PluginButtonPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const label = typeof value.label === 'string' ? value.label.trim() : '';
  if (!label) return null;
  const preset: PluginButtonPreset = { label };
  if (typeof value.emoji === 'string') preset.emoji = value.emoji;
  if (typeof value.color === 'string') preset.color = value.color;
  for (const slot of ['press', 'hold', 'dragUp', 'dragDown'] as const) {
    if (value[slot] === undefined) continue;
    const action = parseAction(value[slot]);
    if (!action) return null;
    preset[slot] = action;
  }
  if (!preset.press && !preset.hold) return null;
  return preset;
}

/** Validate a plugin manifest from a file, the store or a publish request. */
export function parsePluginManifest(raw: unknown): PluginManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  const version = typeof value.version === 'string' ? value.version.trim() : '';
  const author = typeof value.author === 'string' ? value.author.trim() : '';
  const description = typeof value.description === 'string' ? value.description.trim() : '';
  if (!/^[a-z0-9][a-z0-9-_]{1,39}$/.test(id)) return null;
  if (!name || !version || !author) return null;
  const category = PLUGIN_CATEGORIES.some((item) => item.value === value.category)
    ? (value.category as PluginCategory)
    : 'other';
  const manifest: PluginManifest = { id, name, version, author, description, category };
  if (typeof value.emoji === 'string' && value.emoji.trim()) manifest.emoji = value.emoji.trim();
  if (value.themes !== undefined) {
    if (!Array.isArray(value.themes)) return null;
    const themes = [];
    for (const item of value.themes) {
      const theme = parseTheme(item);
      if (!theme) return null;
      themes.push({ ...theme, id: theme.id });
    }
    if (themes.length) manifest.themes = themes;
  }
  if (value.buttons !== undefined) {
    if (!Array.isArray(value.buttons)) return null;
    const buttons: PluginButtonPreset[] = [];
    for (const item of value.buttons) {
      const preset = parsePreset(item);
      if (!preset) return null;
      buttons.push(preset);
    }
    if (buttons.length) manifest.buttons = buttons;
  }
  if (!manifest.buttons?.length && !manifest.themes?.length) return null;
  return manifest;
}

/** Presets of a plugin as a ready-to-use deck page. */
export function pluginPage(manifest: PluginManifest): DeckPage | null {
  if (!manifest.buttons?.length) return null;
  const buttons: DeckButton[] = manifest.buttons.map((preset) => ({
    id: uid('btn'),
    label: preset.label,
    emoji: preset.emoji,
    color: preset.color,
    press: preset.press,
    hold: preset.hold,
    dragUp: preset.dragUp,
    dragDown: preset.dragDown,
  }));
  return {
    id: 'plugin:' + manifest.id,
    name: (manifest.emoji ? manifest.emoji + ' ' : '') + manifest.name,
    buttons,
  };
}

/** Built-in store plugins. The server seeds them on first start. */
export function builtinPlugins(): PluginManifest[] {
  return [
    {
      id: 'studio-pack',
      name: 'Studio Pack',
      version: '1.0.0',
      author: 'SoftDeck',
      description: 'کنترل کامل OBS، میکروفن و پخش صدا برای استریم.',
      category: 'streaming',
      emoji: '🎥',
      buttons: [
        { label: 'استریم', emoji: '🔴', color: '#ff4d6d', press: { type: 'obs', command: 'stream-toggle' } },
        { label: 'ضبط', emoji: '⏺️', color: '#6ea8ff', press: { type: 'obs', command: 'record-toggle' } },
        { label: 'میکروفن', emoji: '🎙️', color: '#b56bff', press: { type: 'mic', command: 'toggle' }, hold: { type: 'mic', command: 'mute' } },
        { label: 'قطع صدای منبع', emoji: '🔇', color: '#38bdf8', press: { type: 'obs', command: 'source-toggle', target: 'Mic/Aux' } },
        { label: 'صحنه ۱', emoji: '🎬', color: '#818cf8', press: { type: 'obs', command: 'scene', target: 'Scene 1' } },
        { label: 'پخش / توقف', emoji: '▶️', color: '#22d3ee', press: { type: 'media', command: 'play-pause' } },
        { label: 'صدا', emoji: '🔊', color: '#a855f7', press: { type: 'media', command: 'volume-mute' }, dragUp: { type: 'media', command: 'volume-up' }, dragDown: { type: 'media', command: 'volume-down' } },
      ],
      themes: [
        {
          id: 'studio-neon',
          name: 'Studio Neon',
          builtin: false,
          colors: {
            bgFrom: '#04030f',
            bgTo: '#1a0b2e',
            glowA: '#3b82f6',
            glowB: '#d946ef',
            accent: '#60a5fa',
            accent2: '#e879f9',
            text: '#f0f4ff',
            muted: '#94a3b8',
            glassTint: 'rgba(96,165,250,0.12)',
            glassBorder: 'rgba(196,181,253,0.34)',
            danger: '#ff4d6d',
          },
          radius: 26,
          blur: 28,
          animations: { pressMs: 130, glowDrift: true, ripple: true, pageSlide: true },
          sound: { pack: 'chime', volume: 0.65 },
        },
      ],
    },
    {
      id: 'design-kit',
      name: 'Design Kit',
      version: '1.0.0',
      author: 'SoftDeck',
      description: 'میانبرهای پرکاربرد FIGMA و برنامه‌های طراحی گرافیک.',
      category: 'design',
      emoji: '🎨',
      buttons: [
        { label: 'واگرد', emoji: '↶', color: '#6ea8ff', press: { type: 'shortcut', keys: 'ctrl+z' } },
        { label: 'از نو', emoji: '↷', color: '#818cf8', press: { type: 'shortcut', keys: 'ctrl+y' } },
        { label: 'گروه', emoji: '🗂️', color: '#b56bff', press: { type: 'shortcut', keys: 'ctrl+g' } },
        { label: 'قاب', emoji: '🖼️', color: '#38bdf8', press: { type: 'shortcut', keys: 'f' } },
        { label: 'قلم', emoji: '🖌️', color: '#a855f7', press: { type: 'shortcut', keys: 'p' } },
        { label: 'متن', emoji: '🔤', color: '#22d3ee', press: { type: 'shortcut', keys: 't' } },
        { label: 'ذخیره', emoji: '💾', color: '#6366f1', press: { type: 'shortcut', keys: 'ctrl+s' } },
      ],
      themes: [
        {
          id: 'aurora-glass',
          name: 'Aurora Glass',
          builtin: false,
          colors: {
            bgFrom: '#031018',
            bgTo: '#13102e',
            glowA: '#2dd4bf',
            glowB: '#8b5cf6',
            accent: '#5eead4',
            accent2: '#a78bfa',
            text: '#effffb',
            muted: '#93b4b8',
            glassTint: 'rgba(94,234,212,0.10)',
            glassBorder: 'rgba(153,246,228,0.30)',
            danger: '#ff6b81',
          },
          radius: 24,
          blur: 26,
          animations: { pressMs: 150, glowDrift: true, ripple: true, pageSlide: true },
          sound: { pack: 'blip', volume: 0.55 },
        },
      ],
    },
    {
      id: 'code-kit',
      name: 'Code Kit',
      version: '1.0.0',
      author: 'SoftDeck',
      description: 'دستورها و میانبرهای آماده برای برنامه‌نویس‌ها.',
      category: 'coding',
      emoji: '💻',
      buttons: [
        { label: 'Build', emoji: '🏗️', color: '#6ea8ff', press: { type: 'command', command: 'npm run build' } },
        { label: 'Test', emoji: '🧪', color: '#22d3ee', press: { type: 'command', command: 'npm test' } },
        { label: 'Git Status', emoji: '🌿', color: '#34d399', press: { type: 'command', command: 'git status' } },
        { label: 'ترمینال', emoji: '⌨️', color: '#b56bff', press: { type: 'shortcut', keys: 'ctrl+`' } },
        { label: 'جستجوی فایل', emoji: '🔎', color: '#818cf8', press: { type: 'shortcut', keys: 'ctrl+shift+f' } },
        { label: 'قالب‌بندی', emoji: '✨', color: '#a855f7', press: { type: 'shortcut', keys: 'ctrl+shift+i' } },
        { label: 'پالت دستور', emoji: '🎛️', color: '#38bdf8', press: { type: 'shortcut', keys: 'ctrl+shift+p' } },
      ],
      themes: [
        {
          id: 'matrix-glass',
          name: 'Matrix Glass',
          builtin: false,
          colors: {
            bgFrom: '#020a06',
            bgTo: '#071a1f',
            glowA: '#22c55e',
            glowB: '#3b82f6',
            accent: '#4ade80',
            accent2: '#60a5fa',
            text: '#effff4',
            muted: '#8fb3a0',
            glassTint: 'rgba(74,222,128,0.09)',
            glassBorder: 'rgba(134,239,172,0.28)',
            danger: '#ff4d6d',
          },
          radius: 16,
          blur: 22,
          animations: { pressMs: 100, glowDrift: true, ripple: true, pageSlide: true },
          sound: { pack: 'pulse', volume: 0.5 },
        },
      ],
    },
  ];
}
