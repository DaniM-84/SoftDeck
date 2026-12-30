import { useState } from 'react';
import {
  BUILTIN_THEMES,
  allThemes,
  emptyThemeDraft,
  uid,
  type DeckConfig,
  type DeckTheme,
  type Language,
  type SoundPack,
  type ThemeColors,
} from '@softdeck/shared';
import type { T } from './text';

interface Props {
  config: DeckConfig;
  theme: DeckTheme;
  applyConfig: (next: DeckConfig) => void;
  lang: Language;
  t: T;
  showToast: (message: string) => void;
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

export function ThemesTab({ config, applyConfig, lang, t, showToast }: Props) {
  const themes = allThemes(config);
  const [editingId, setEditingId] = useState('');
  const editing = config.themes.find((item) => item.id === editingId) ?? null;

  const applyTheme = (id: string) => {
    applyConfig({ ...config, themeId: id });
    showToast(t('apply') + ' ✓');
  };

  const newTheme = () => {
    const id = uid('theme');
    const draft = emptyThemeDraft(id, t('newTheme') + ' ' + (config.themes.length + 1));
    applyConfig({ ...config, themes: [...config.themes, draft] });
    setEditingId(id);
  };

  const updateTheme = (patch: Partial<DeckTheme>) => {
    if (!editing) return;
    applyConfig({ ...config, themes: config.themes.map((item) => (item.id === editing.id ? { ...item, ...patch } : item)) });
  };

  const removeTheme = (id: string) => {
    applyConfig({
      ...config,
      themes: config.themes.filter((item) => item.id !== id),
      themeId: config.themeId === id ? BUILTIN_THEMES[0].id : config.themeId,
    });
    if (editingId === id) setEditingId('');
  };

  return (
    <div className="themes-layout">
      <section className="panel">
        <div className="panel-head">
          <h3>{t('themes')}</h3>
          <button className="btn small primary" onClick={newTheme}>
            + {t('newTheme')}
          </button>
        </div>
        <div className="theme-grid">
          {themes.map((item) => {
            const isActive = config.themeId === item.id;
            const isBuiltin = BUILTIN_THEMES.some((builtin) => builtin.id === item.id);
            return (
              <article className={'theme-card' + (isActive ? ' active' : '')} key={item.id}>
                <div
                  className="theme-swatch"
                  style={{
                    background: `radial-gradient(80px 60px at 20% 10%, ${item.colors.glowA}, transparent 70%), radial-gradient(90px 70px at 85% 25%, ${item.colors.glowB}, transparent 70%), linear-gradient(160deg, ${item.colors.bgFrom}, ${item.colors.bgTo})`,
                    borderRadius: Math.min(item.radius, 20),
                  }}
                >
                  <span style={{ background: `linear-gradient(135deg, ${item.colors.accent}, ${item.colors.accent2})` }} />
                  <span style={{ background: `linear-gradient(135deg, ${item.colors.accent2}aa, ${item.colors.accent}55)` }} />
                  <span style={{ background: `linear-gradient(135deg, ${item.colors.accent}88, ${item.colors.glowB}66)` }} />
                </div>
                <div className="theme-meta">
                  <strong>{item.name}</strong>
                  <small className="muted">{isBuiltin ? t('builtin') : t('custom')}</small>
                </div>
                <div className="row">
                  <button className={'btn small' + (isActive ? '' : ' primary')} disabled={isActive} onClick={() => applyTheme(item.id)}>
                    {isActive ? '✓ ' + t('activeTheme') : t('apply')}
                  </button>
                  {!isBuiltin && (
                    <>
                      <button className="btn small" onClick={() => setEditingId(item.id)}>
                        {t('editTheme')}
                      </button>
                      <button className="btn small danger" onClick={() => removeTheme(item.id)}>
                        ✕
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {editing && (
        <section className="panel theme-editor">
          <div className="panel-head">
            <h3>{t('editTheme')}</h3>
            <button className="btn small" onClick={() => setEditingId('')}>
              ✕
            </button>
          </div>
          <div className="field">
            <label>{t('themeName')}</label>
            <input value={editing.name} onChange={(event) => updateTheme({ name: event.target.value })} />
          </div>

          <h4>{t('colors')}</h4>
          <div className="color-grid">
            {COLOR_KEYS.map((key) => {
              const value = editing.colors[key] ?? '';
              return (
                <div className="field" key={key}>
                  <label dir="ltr">{key}</label>
                  {value.startsWith('#') ? (
                    <input
                      type="color"
                      className="color-input"
                      value={value}
                      onChange={(event) => updateTheme({ colors: { ...editing.colors, [key]: event.target.value } })}
                    />
                  ) : (
                    <input
                      dir="ltr"
                      className="mono"
                      value={value}
                      onChange={(event) => updateTheme({ colors: { ...editing.colors, [key]: event.target.value } })}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <h4>{t('shape')}</h4>
          <div className="row">
            <div className="field grow">
              <label>
                {t('radius')}: {editing.radius}
              </label>
              <input type="range" min={0} max={48} value={editing.radius} onChange={(event) => updateTheme({ radius: Number(event.target.value) })} />
            </div>
            <div className="field grow">
              <label>
                {t('blur')}: {editing.blur}
              </label>
              <input type="range" min={0} max={60} value={editing.blur} onChange={(event) => updateTheme({ blur: Number(event.target.value) })} />
            </div>
          </div>

          <h4>{t('animations')}</h4>
          <div className="row wrap">
            <label className="check">
              <input
                type="checkbox"
                checked={editing.animations.glowDrift}
                onChange={(event) => updateTheme({ animations: { ...editing.animations, glowDrift: event.target.checked } })}
              />
              {t('glowDrift')}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={editing.animations.ripple}
                onChange={(event) => updateTheme({ animations: { ...editing.animations, ripple: event.target.checked } })}
              />
              {t('ripple')}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={editing.animations.pageSlide}
                onChange={(event) => updateTheme({ animations: { ...editing.animations, pageSlide: event.target.checked } })}
              />
              {t('pageSlide')}
            </label>
            <div className="field">
              <label>
                {t('pressMs')}: {editing.animations.pressMs}
              </label>
              <input
                type="range"
                min={0}
                max={600}
                step={10}
                value={editing.animations.pressMs}
                onChange={(event) => updateTheme({ animations: { ...editing.animations, pressMs: Number(event.target.value) } })}
              />
            </div>
          </div>

          <h4>{t('sound')}</h4>
          <div className="row">
            <div className="field grow">
              <label>{t('soundPack')}</label>
              <select
                value={editing.sound.pack}
                onChange={(event) => updateTheme({ sound: { ...editing.sound, pack: event.target.value as SoundPack } })}
              >
                {SOUND_PACKS.map((pack) => (
                  <option key={pack} value={pack}>
                    {pack}
                  </option>
                ))}
              </select>
            </div>
            <div className="field grow">
              <label>
                {t('volume')}: {Math.round(editing.sound.volume * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={editing.sound.volume}
                onChange={(event) => updateTheme({ sound: { ...editing.sound, volume: Number(event.target.value) } })}
              />
            </div>
          </div>
          <p className="muted small-note">{lang === 'fa' ? 'این تم در فایل پیکربندی ذخیره و با حساب همگام می‌شود.' : 'This theme is saved in the config and syncs with your account.'}</p>
        </section>
      )}
    </div>
  );
}
