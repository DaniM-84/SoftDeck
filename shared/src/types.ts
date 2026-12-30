export type Language = 'fa' | 'en';

export interface ShortcutAction {
  type: 'shortcut';
  /** Key combo like "ctrl+shift+p". */
  keys: string;
}

export interface CommandAction {
  type: 'command';
  command: string;
  /** Empty means the default folder set on the desktop app. */
  cwd?: string;
  shell?: 'cmd' | 'powershell';
}

export type MediaCommand =
  | 'play-pause'
  | 'next'
  | 'prev'
  | 'stop'
  | 'volume-up'
  | 'volume-down'
  | 'volume-mute';

export interface MediaAction {
  type: 'media';
  command: MediaCommand;
}

export type MicCommand = 'toggle' | 'mute' | 'unmute';

export interface MicAction {
  type: 'mic';
  command: MicCommand;
}

export type ObsCommand =
  | 'stream-toggle'
  | 'stream-start'
  | 'stream-stop'
  | 'record-toggle'
  | 'record-start'
  | 'record-stop'
  | 'scene'
  | 'source-toggle'
  | 'source-mute'
  | 'source-unmute';

export interface ObsAction {
  type: 'obs';
  command: ObsCommand;
  /** Scene name or source name, depends on command. */
  target?: string;
}

export interface AppAction {
  type: 'app';
  /** Full path of the program on the Windows computer. */
  path: string;
  /** Optional command line arguments. */
  args?: string;
}

export type Action = ShortcutAction | CommandAction | MediaAction | MicAction | ObsAction | AppAction;
export type ActionType = Action['type'];
export type ActionSlot = 'press' | 'hold' | 'dragUp' | 'dragDown';

/** A program from the user's Windows computer, shown with its own icon. */
export interface DesktopApp {
  id: string;
  name: string;
  path: string;
  /** PNG data URL of the program icon. */
  icon?: string;
  args?: string;
}

export interface DeckButton {
  id: string;
  label: string;
  emoji?: string;
  /** Program logo (PNG data URL) shown instead of the emoji. */
  icon?: string;
  color?: string;
  press?: Action;
  hold?: Action;
  dragUp?: Action;
  dragDown?: Action;
}

export interface DeckPage {
  id: string;
  name: string;
  /** Optional preferred column count. Empty means automatic. */
  columns?: number;
  buttons: DeckButton[];
}

export interface ThemeColors {
  bgFrom: string;
  bgTo: string;
  glowA: string;
  glowB: string;
  accent: string;
  accent2: string;
  text: string;
  muted: string;
  glassTint: string;
  glassBorder: string;
  danger?: string;
}

export type SoundPack = 'chime' | 'blip' | 'pulse' | 'none';

export interface ThemeAnimations {
  pressMs: number;
  glowDrift: boolean;
  ripple: boolean;
  pageSlide: boolean;
}

export interface ThemeSound {
  pack: SoundPack;
  volume: number;
}

export interface DeckTheme {
  id: string;
  name: string;
  builtin?: boolean;
  colors: ThemeColors;
  radius: number;
  blur: number;
  animations: ThemeAnimations;
  sound: ThemeSound;
}

export interface DeckConfig {
  version: 1;
  language: Language;
  activePageId: string;
  themeId: string;
  /** Custom and plugin themes. Builtin themes live in code. */
  themes: DeckTheme[];
  sound: boolean;
  haptics: boolean;
  /** Programs added on the Windows app. They sync to the phone with their icons. */
  apps: DesktopApp[];
  pages: DeckPage[];
  updatedAt: number;
  rev: number;
}

export type PluginCategory = 'streaming' | 'design' | 'coding' | 'media' | 'system' | 'other';

export interface PluginButtonPreset {
  label: string;
  emoji?: string;
  color?: string;
  press?: Action;
  hold?: Action;
  dragUp?: Action;
  dragDown?: Action;
}

/**
 * A plugin is declarative: it adds button presets and themes.
 * It does not run code on the phone, so it is safe to install.
 */
export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  category: PluginCategory;
  emoji?: string;
  themes?: DeckTheme[];
  buttons?: PluginButtonPreset[];
}

export interface DeviceInfo {
  id: string;
  name: string;
  role: 'phone' | 'desktop';
  online?: boolean;
}

export interface UserInfo {
  id: string;
  email: string;
  name: string;
}
