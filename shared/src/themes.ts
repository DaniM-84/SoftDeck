import type { DeckConfig, DeckTheme, SoundPack, ThemeColors } from './types';

const DEFAULT_ANIMATIONS = { pressMs: 140, glowDrift: true, ripple: true, pageSlide: true };

export function makeTheme(
  id: string,
  name: string,
  colors: ThemeColors,
  extra: Partial<Pick<DeckTheme, 'radius' | 'blur' | 'animations' | 'sound' | 'builtin'>> = {},
): DeckTheme {
  return {
    id,
    name,
    builtin: extra.builtin ?? false,
    colors,
    radius: extra.radius ?? 22,
    blur: extra.blur ?? 26,
    animations: { ...DEFAULT_ANIMATIONS, ...(extra.animations ?? {}) },
    sound: { pack: 'chime', volume: 0.6, ...(extra.sound ?? {}) },
  };
}

export const NEBULA_COLORS: ThemeColors = {
  bgFrom: '#05060f',
  bgTo: '#0b0a24',
  glowA: '#4f7dff',
  glowB: '#a855f7',
  accent: '#6ea8ff',
  accent2: '#b56bff',
  text: '#eef2ff',
  muted: '#98a2c8',
  glassTint: 'rgba(110,140,255,0.10)',
  glassBorder: 'rgba(160,180,255,0.28)',
  danger: '#ff4d6d',
};

export const BUILTIN_THEMES: DeckTheme[] = [
  makeTheme('nebula', 'Nebula', NEBULA_COLORS, {
    builtin: true,
    radius: 24,
    blur: 26,
    sound: { pack: 'chime', volume: 0.6 },
  }),
  makeTheme(
    'cyber-ice',
    'Cyber Ice',
    {
      bgFrom: '#020d1c',
      bgTo: '#0a0a2e',
      glowA: '#22d3ee',
      glowB: '#f472b6',
      accent: '#38e8ff',
      accent2: '#ff6ad5',
      text: '#ecfeff',
      muted: '#8fb6c9',
      glassTint: 'rgba(56,232,255,0.09)',
      glassBorder: 'rgba(120,230,255,0.30)',
      danger: '#ff4d6d',
    },
    {
      builtin: true,
      radius: 18,
      blur: 22,
      animations: { pressMs: 110, glowDrift: true, ripple: true, pageSlide: true },
      sound: { pack: 'blip', volume: 0.55 },
    },
  ),
  makeTheme(
    'ultraviolet',
    'Ultraviolet',
    {
      bgFrom: '#0a0418',
      bgTo: '#1b0a33',
      glowA: '#8b5cf6',
      glowB: '#ec4899',
      accent: '#a78bfa',
      accent2: '#f472b6',
      text: '#f5f0ff',
      muted: '#a99bc9',
      glassTint: 'rgba(167,139,250,0.12)',
      glassBorder: 'rgba(200,170,255,0.32)',
      danger: '#ff5c8a',
    },
    {
      builtin: true,
      radius: 28,
      blur: 30,
      animations: { pressMs: 170, glowDrift: true, ripple: true, pageSlide: true },
      sound: { pack: 'pulse', volume: 0.6 },
    },
  ),
];

export const DEFAULT_THEME_ID = 'nebula';

export function allThemes(config: Pick<DeckConfig, 'themes'>): DeckTheme[] {
  const custom = (config.themes ?? []).filter((theme) => !BUILTIN_THEMES.some((item) => item.id === theme.id));
  return [...BUILTIN_THEMES, ...custom];
}

export function resolveTheme(config: Pick<DeckConfig, 'themes' | 'themeId'>): DeckTheme {
  const custom = (config.themes ?? []).find((theme) => theme.id === config.themeId);
  if (custom) return custom;
  return BUILTIN_THEMES.find((theme) => theme.id === config.themeId) ?? BUILTIN_THEMES[0];
}

const COLOR_KEYS: (keyof ThemeColors)[] = [
  'bgFrom',
  'bgTo',
  'glowA',
  'glowB',
  'accent',
  'accent2',
  'text',
  'muted',
  'glassTint',
  'glassBorder',
];

const SOUND_PACKS: SoundPack[] = ['chime', 'blip', 'pulse', 'none'];

/** Validate theme JSON (from a plugin, a file or the server). Fills missing optional values. */
export function parseTheme(raw: unknown): DeckTheme | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!/^[a-z0-9][a-z0-9-_]{1,47}$/.test(id) || !name) return null;
  const rawColors = value.colors as Record<string, unknown> | undefined;
  if (!rawColors || typeof rawColors !== 'object') return null;
  const colors = { ...NEBULA_COLORS };
  for (const key of COLOR_KEYS) {
    const item = rawColors[key];
    if (typeof item === 'string' && item.trim()) colors[key] = item.trim();
  }
  if (typeof rawColors.danger === 'string' && rawColors.danger.trim()) colors.danger = rawColors.danger.trim();
  const rawAnim = (value.animations ?? {}) as Record<string, unknown>;
  const rawSound = (value.sound ?? {}) as Record<string, unknown>;
  const pack = SOUND_PACKS.includes(rawSound.pack as SoundPack) ? (rawSound.pack as SoundPack) : 'chime';
  const volume = typeof rawSound.volume === 'number' ? Math.min(1, Math.max(0, rawSound.volume)) : 0.6;
  return {
    id,
    name,
    builtin: false,
    colors,
    radius: typeof value.radius === 'number' ? Math.min(48, Math.max(0, value.radius)) : 22,
    blur: typeof value.blur === 'number' ? Math.min(60, Math.max(0, value.blur)) : 26,
    animations: {
      pressMs: typeof rawAnim.pressMs === 'number' ? Math.min(600, Math.max(0, rawAnim.pressMs)) : 140,
      glowDrift: rawAnim.glowDrift !== false,
      ripple: rawAnim.ripple !== false,
      pageSlide: rawAnim.pageSlide !== false,
    },
    sound: { pack, volume },
  };
}
