import { uid } from './plugins';
import { DEFAULT_THEME_ID } from './themes';
import type { DeckButton, DeckConfig, DeckPage, Language } from './types';

function pagesFa(): DeckPage[] {
  return [
    {
      id: 'page-stream',
      name: 'استریم',
      buttons: [
        { id: uid('btn'), label: 'استریم', emoji: '🔴', color: '#ff4d6d', press: { type: 'obs', command: 'stream-toggle' } },
        { id: uid('btn'), label: 'ضبط', emoji: '⏺️', color: '#6ea8ff', press: { type: 'obs', command: 'record-toggle' } },
        { id: uid('btn'), label: 'میکروفن', emoji: '🎙️', color: '#b56bff', press: { type: 'mic', command: 'toggle' }, hold: { type: 'mic', command: 'mute' } },
        { id: uid('btn'), label: 'صحنه بعدی', emoji: '🎬', color: '#38bdf8', press: { type: 'obs', command: 'scene', target: 'Scene 1' } },
        { id: uid('btn'), label: 'پخش / توقف', emoji: '▶️', color: '#22d3ee', press: { type: 'media', command: 'play-pause' } },
        { id: uid('btn'), label: 'آهنگ بعدی', emoji: '⏭️', color: '#a855f7', press: { type: 'media', command: 'next' } },
        { id: uid('btn'), label: 'صدا', emoji: '🔊', color: '#818cf8', press: { type: 'media', command: 'volume-mute' }, dragUp: { type: 'media', command: 'volume-up' }, dragDown: { type: 'media', command: 'volume-down' } },
      ],
    },
    {
      id: 'page-design',
      name: 'طراحی',
      buttons: [
        { id: uid('btn'), label: 'واگرد', emoji: '↶', color: '#6ea8ff', press: { type: 'shortcut', keys: 'ctrl+z' } },
        { id: uid('btn'), label: 'از نو', emoji: '↷', color: '#818cf8', press: { type: 'shortcut', keys: 'ctrl+y' } },
        { id: uid('btn'), label: 'ذخیره', emoji: '💾', color: '#b56bff', press: { type: 'shortcut', keys: 'ctrl+s' } },
        { id: uid('btn'), label: 'گروه', emoji: '🗂️', color: '#38bdf8', press: { type: 'shortcut', keys: 'ctrl+g' } },
        { id: uid('btn'), label: 'قلم', emoji: '🖌️', color: '#a855f7', press: { type: 'shortcut', keys: 'b' } },
        { id: uid('btn'), label: 'لغو', emoji: '✖️', color: '#ff4d6d', press: { type: 'shortcut', keys: 'escape' } },
      ],
    },
    {
      id: 'page-code',
      name: 'کدنویسی',
      buttons: [
        { id: uid('btn'), label: 'Build', emoji: '🏗️', color: '#6ea8ff', press: { type: 'command', command: 'npm run build' } },
        { id: uid('btn'), label: 'Test', emoji: '🧪', color: '#22d3ee', press: { type: 'command', command: 'npm test' } },
        { id: uid('btn'), label: 'ترمینال', emoji: '⌨️', color: '#b56bff', press: { type: 'shortcut', keys: 'ctrl+`' } },
        { id: uid('btn'), label: 'جستجو', emoji: '🔎', color: '#818cf8', press: { type: 'shortcut', keys: 'ctrl+shift+f' } },
        { id: uid('btn'), label: 'فرمت', emoji: '✨', color: '#a855f7', press: { type: 'shortcut', keys: 'ctrl+shift+i' } },
        { id: uid('btn'), label: 'پالت دستور', emoji: '🎛️', color: '#38bdf8', press: { type: 'shortcut', keys: 'ctrl+shift+p' } },
      ],
    },
  ];
}

function pagesEn(): DeckPage[] {
  return [
    {
      id: 'page-stream',
      name: 'Stream',
      buttons: [
        { id: uid('btn'), label: 'Stream', emoji: '🔴', color: '#ff4d6d', press: { type: 'obs', command: 'stream-toggle' } },
        { id: uid('btn'), label: 'Record', emoji: '⏺️', color: '#6ea8ff', press: { type: 'obs', command: 'record-toggle' } },
        { id: uid('btn'), label: 'Microphone', emoji: '🎙️', color: '#b56bff', press: { type: 'mic', command: 'toggle' }, hold: { type: 'mic', command: 'mute' } },
        { id: uid('btn'), label: 'Next scene', emoji: '🎬', color: '#38bdf8', press: { type: 'obs', command: 'scene', target: 'Scene 1' } },
        { id: uid('btn'), label: 'Play / pause', emoji: '▶️', color: '#22d3ee', press: { type: 'media', command: 'play-pause' } },
        { id: uid('btn'), label: 'Next track', emoji: '⏭️', color: '#a855f7', press: { type: 'media', command: 'next' } },
        { id: uid('btn'), label: 'Volume', emoji: '🔊', color: '#818cf8', press: { type: 'media', command: 'volume-mute' }, dragUp: { type: 'media', command: 'volume-up' }, dragDown: { type: 'media', command: 'volume-down' } },
      ],
    },
    {
      id: 'page-design',
      name: 'Design',
      buttons: [
        { id: uid('btn'), label: 'Undo', emoji: '↶', color: '#6ea8ff', press: { type: 'shortcut', keys: 'ctrl+z' } },
        { id: uid('btn'), label: 'Redo', emoji: '↷', color: '#818cf8', press: { type: 'shortcut', keys: 'ctrl+y' } },
        { id: uid('btn'), label: 'Save', emoji: '💾', color: '#b56bff', press: { type: 'shortcut', keys: 'ctrl+s' } },
        { id: uid('btn'), label: 'Group', emoji: '🗂️', color: '#38bdf8', press: { type: 'shortcut', keys: 'ctrl+g' } },
        { id: uid('btn'), label: 'Brush', emoji: '🖌️', color: '#a855f7', press: { type: 'shortcut', keys: 'b' } },
        { id: uid('btn'), label: 'Cancel', emoji: '✖️', color: '#ff4d6d', press: { type: 'shortcut', keys: 'escape' } },
      ],
    },
    {
      id: 'page-code',
      name: 'Code',
      buttons: [
        { id: uid('btn'), label: 'Build', emoji: '🏗️', color: '#6ea8ff', press: { type: 'command', command: 'npm run build' } },
        { id: uid('btn'), label: 'Test', emoji: '🧪', color: '#22d3ee', press: { type: 'command', command: 'npm test' } },
        { id: uid('btn'), label: 'Terminal', emoji: '⌨️', color: '#b56bff', press: { type: 'shortcut', keys: 'ctrl+`' } },
        { id: uid('btn'), label: 'Find in files', emoji: '🔎', color: '#818cf8', press: { type: 'shortcut', keys: 'ctrl+shift+f' } },
        { id: uid('btn'), label: 'Format', emoji: '✨', color: '#a855f7', press: { type: 'shortcut', keys: 'ctrl+shift+i' } },
        { id: uid('btn'), label: 'Command palette', emoji: '🎛️', color: '#38bdf8', press: { type: 'shortcut', keys: 'ctrl+shift+p' } },
      ],
    },
  ];
}

export function createDefaultConfig(language: Language = 'fa'): DeckConfig {
  return {
    version: 1,
    language,
    activePageId: 'page-stream',
    themeId: DEFAULT_THEME_ID,
    themes: [],
    sound: true,
    haptics: true,
    apps: [],
    pages: language === 'fa' ? pagesFa() : pagesEn(),
    updatedAt: Date.now(),
    rev: 0,
  };
}

export function createEmptyButton(): DeckButton {
  return { id: uid('btn'), label: '', emoji: '✨' };
}
