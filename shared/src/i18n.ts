import { parseApps } from './actions';
import { NEBULA_COLORS, parseTheme } from './themes';
import type { DeckButton, DeckConfig, DeckPage, DeckTheme, Language } from './types';

export function isRtl(lang: Language): boolean {
  return lang === 'fa';
}

/** Fill missing fields of a config that came from older clients or from a file. */
export function normalizeConfig(raw: unknown, fallback: DeckConfig): DeckConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const value = raw as Partial<DeckConfig>;
  const pages = Array.isArray(value.pages)
    ? value.pages
        .filter((page): page is DeckPage => !!page && typeof page === 'object' && Array.isArray(page.buttons))
        .map((page) => ({
          id: typeof page.id === 'string' && page.id ? page.id : 'page-' + Math.random().toString(36).slice(2, 8),
          name: typeof page.name === 'string' ? page.name : 'Page',
          columns: typeof page.columns === 'number' ? page.columns : undefined,
          buttons: page.buttons
            .filter((button): button is DeckButton => !!button && typeof button === 'object')
            .map((button) => {
              const next: DeckButton = {
                ...button,
                id: typeof button.id === 'string' && button.id ? button.id : 'btn-' + Math.random().toString(36).slice(2, 8),
                label: typeof button.label === 'string' ? button.label : '',
              };
              if (!(typeof next.icon === 'string' && next.icon.startsWith('data:image/') && next.icon.length < 400_000)) {
                delete next.icon;
              }
              return next;
            }),
        }))
    : fallback.pages;
  const themes: DeckTheme[] = Array.isArray(value.themes)
    ? value.themes.map((theme) => parseTheme(theme)).filter((theme): theme is DeckTheme => !!theme)
    : [];
  const activePageId = pages.some((page) => page.id === value.activePageId) ? (value.activePageId as string) : pages[0]?.id ?? '';
  return {
    version: 1,
    language: value.language === 'en' ? 'en' : value.language === 'fa' ? 'fa' : fallback.language,
    activePageId,
    themeId: typeof value.themeId === 'string' ? value.themeId : fallback.themeId,
    themes,
    sound: value.sound !== false,
    haptics: value.haptics !== false,
    apps: parseApps(value.apps),
    pages,
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : Date.now(),
    rev: typeof value.rev === 'number' ? value.rev : 0,
  };
}

export function cloneConfig(config: DeckConfig): DeckConfig {
  return JSON.parse(JSON.stringify(config)) as DeckConfig;
}

export function emptyThemeDraft(id: string, name: string): DeckTheme {
  return {
    id,
    name,
    builtin: false,
    colors: { ...NEBULA_COLORS },
    radius: 22,
    blur: 26,
    animations: { pressMs: 140, glowDrift: true, ripple: true, pageSlide: true },
    sound: { pack: 'chime', volume: 0.6 },
  };
}
