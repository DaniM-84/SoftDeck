import { uid } from './plugins';
import type {
  Action,
  ActionSlot,
  ActionType,
  DesktopApp,
  Language,
  MediaCommand,
  MicCommand,
  ObsCommand,
} from './types';

export const ACTION_TYPES: ActionType[] = ['shortcut', 'command', 'media', 'mic', 'obs', 'app'];

export const ACTION_LABELS: Record<ActionType, { fa: string; en: string; emoji: string }> = {
  shortcut: { fa: 'میانبر کیبورد', en: 'Keyboard shortcut', emoji: '⌨️' },
  command: { fa: 'اجرای دستور', en: 'Run command', emoji: '🖥️' },
  media: { fa: 'پخش موسیقی و صدا', en: 'Media and volume', emoji: '🎵' },
  mic: { fa: 'کنترل میکروفن', en: 'Microphone', emoji: '🎙️' },
  obs: { fa: 'کنترل OBS', en: 'OBS control', emoji: '🎥' },
  app: { fa: 'باز کردن برنامه ویندوز', en: 'Open Windows app', emoji: '🚀' },
};

export const SLOT_LABELS: Record<ActionSlot, { fa: string; en: string }> = {
  press: { fa: 'لمس', en: 'Tap' },
  hold: { fa: 'نگه‌داشتن', en: 'Long press' },
  dragUp: { fa: 'کشیدن به بالا', en: 'Drag up' },
  dragDown: { fa: 'کشیدن به پایین', en: 'Drag down' },
};

export const MEDIA_COMMANDS: { value: MediaCommand; fa: string; en: string }[] = [
  { value: 'play-pause', fa: 'پخش / توقف', en: 'Play / pause' },
  { value: 'next', fa: 'آهنگ بعدی', en: 'Next track' },
  { value: 'prev', fa: 'آهنگ قبلی', en: 'Previous track' },
  { value: 'stop', fa: 'توقف', en: 'Stop' },
  { value: 'volume-up', fa: 'صدای بیشتر', en: 'Volume up' },
  { value: 'volume-down', fa: 'صدای کمتر', en: 'Volume down' },
  { value: 'volume-mute', fa: 'قطع / وصل صدا', en: 'Mute / unmute' },
];

export const MIC_COMMANDS: { value: MicCommand; fa: string; en: string }[] = [
  { value: 'toggle', fa: 'تغییر وضعیت (قطع / وصل)', en: 'Toggle mute' },
  { value: 'mute', fa: 'قطع میکروفن', en: 'Mute' },
  { value: 'unmute', fa: 'وصل میکروفن', en: 'Unmute' },
];

export const OBS_COMMANDS: { value: ObsCommand; fa: string; en: string; needsTarget?: 'scene' | 'source' }[] = [
  { value: 'stream-toggle', fa: 'شروع / توقف استریم', en: 'Start / stop stream' },
  { value: 'stream-start', fa: 'شروع استریم', en: 'Start stream' },
  { value: 'stream-stop', fa: 'توقف استریم', en: 'Stop stream' },
  { value: 'record-toggle', fa: 'شروع / توقف ضبط', en: 'Start / stop record' },
  { value: 'record-start', fa: 'شروع ضبط', en: 'Start record' },
  { value: 'record-stop', fa: 'توقف ضبط', en: 'Stop record' },
  { value: 'scene', fa: 'تغییر صحنه', en: 'Switch scene', needsTarget: 'scene' },
  { value: 'source-toggle', fa: 'قطع / وصل منبع', en: 'Toggle source mute', needsTarget: 'source' },
  { value: 'source-mute', fa: 'قطع صدای منبع', en: 'Mute source', needsTarget: 'source' },
  { value: 'source-unmute', fa: 'وصل صدای منبع', en: 'Unmute source', needsTarget: 'source' },
];

export function pickText(lang: Language, fa: string, en: string): string {
  return lang === 'fa' ? fa : en;
}

export function emptyAction(type: ActionType): Action {
  switch (type) {
    case 'shortcut':
      return { type: 'shortcut', keys: '' };
    case 'command':
      return { type: 'command', command: '', shell: 'cmd' };
    case 'media':
      return { type: 'media', command: 'play-pause' };
    case 'mic':
      return { type: 'mic', command: 'toggle' };
    case 'obs':
      return { type: 'obs', command: 'stream-toggle', target: '' };
    case 'app':
      return { type: 'app', path: '' };
  }
}

/** Validate an unknown value as an Action. Returns null if the value is not valid. */
export function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const type = value.type;
  if (type === 'shortcut') {
    const keys = typeof value.keys === 'string' ? value.keys.trim() : '';
    return keys ? { type: 'shortcut', keys } : null;
  }
  if (type === 'command') {
    const command = typeof value.command === 'string' ? value.command.trim() : '';
    if (!command) return null;
    const action: Action = { type: 'command', command };
    if (typeof value.cwd === 'string' && value.cwd.trim()) action.cwd = value.cwd.trim();
    if (value.shell === 'powershell' || value.shell === 'cmd') action.shell = value.shell;
    return action;
  }
  if (type === 'media') {
    const command = value.command;
    if (typeof command !== 'string') return null;
    return MEDIA_COMMANDS.some((item) => item.value === command)
      ? { type: 'media', command: command as MediaCommand }
      : null;
  }
  if (type === 'mic') {
    const command = value.command;
    if (typeof command !== 'string') return null;
    return MIC_COMMANDS.some((item) => item.value === command)
      ? { type: 'mic', command: command as MicCommand }
      : null;
  }
  if (type === 'obs') {
    const command = value.command;
    if (typeof command !== 'string') return null;
    const def = OBS_COMMANDS.find((item) => item.value === command);
    if (!def) return null;
    const target = typeof value.target === 'string' ? value.target.trim() : '';
    return target ? { type: 'obs', command: command as ObsCommand, target } : { type: 'obs', command: command as ObsCommand };
  }
  if (type === 'app') {
    const path = typeof value.path === 'string' ? value.path.trim() : '';
    if (!path) return null;
    const args = typeof value.args === 'string' ? value.args.trim() : '';
    return args ? { type: 'app', path, args } : { type: 'app', path };
  }
  return null;
}

/** Short text for a button inspector or a toast. */
export function describeAction(action: Action, lang: Language): string {
  switch (action.type) {
    case 'shortcut':
      return action.keys;
    case 'command':
      return action.command;
    case 'media': {
      const item = MEDIA_COMMANDS.find((cmd) => cmd.value === action.command);
      return item ? pickText(lang, item.fa, item.en) : action.command;
    }
    case 'mic': {
      const item = MIC_COMMANDS.find((cmd) => cmd.value === action.command);
      return item ? pickText(lang, item.fa, item.en) : action.command;
    }
    case 'obs': {
      const item = OBS_COMMANDS.find((cmd) => cmd.value === action.command);
      const base = item ? pickText(lang, item.fa, item.en) : action.command;
      return action.target ? base + ' · ' + action.target : base;
    }
    case 'app':
      return action.path.split(/[\\/]/).pop() || action.path;
  }
}

/** Keep only valid app records and icons from a config that may come from older clients. */
export function parseApps(raw: unknown): DesktopApp[] {
  if (!Array.isArray(raw)) return [];
  const result: DesktopApp[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    const appPath = typeof value.path === 'string' ? value.path.trim() : '';
    if (!appPath) continue;
    const app: DesktopApp = {
      id: typeof value.id === 'string' && value.id ? value.id : uid('app'),
      name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : appPath.split(/[\\/]/).pop() || appPath,
      path: appPath,
    };
    if (typeof value.icon === 'string' && value.icon.startsWith('data:image/') && value.icon.length < 400_000) app.icon = value.icon;
    if (typeof value.args === 'string' && value.args.trim()) app.args = value.args.trim();
    result.push(app);
  }
  return result;
}

export function obsNeedsTarget(command: ObsCommand): 'scene' | 'source' | null {
  return OBS_COMMANDS.find((item) => item.value === command)?.needsTarget ?? null;
}

/** Normalize a "ctrl+shift+p" style combo. Returns lower-case tokens. */
export function parseShortcutKeys(keys: string): string[] {
  return keys
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}
