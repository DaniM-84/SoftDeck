import { useEffect, useState, type MouseEvent } from 'react';
import {
  ACTION_LABELS,
  ACTION_TYPES,
  MEDIA_COMMANDS,
  MIC_COMMANDS,
  OBS_COMMANDS,
  SLOT_LABELS,
  createEmptyButton,
  emptyAction,
  obsNeedsTarget,
  pickText,
  uid,
  type Action,
  type ActionSlot,
  type ActionType,
  type DeckButton,
  type DesktopApp,
  type DeckConfig,
  type DeckPage,
  type DeckTheme,
  type Language,
  type MediaCommand,
  type MicCommand,
  type ObsCommand,
} from '@softdeck/shared';
import type { ActionResultView } from './bridge';
import type { T } from './text';

const SLOTS: ActionSlot[] = ['press', 'hold', 'dragUp', 'dragDown'];

interface Props {
  config: DeckConfig;
  lang: Language;
  t: T;
  theme: DeckTheme;
  themeId: string;
  onChange: (next: DeckConfig) => void;
  testAction: (action: Action) => Promise<ActionResultView>;
  showToast: (message: string) => void;
}

export function DeckTab({ config, lang, t, onChange, testAction, showToast }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const page = config.pages.find((item) => item.id === config.activePageId) ?? config.pages[0];
  const selected = page?.buttons.find((button) => button.id === selectedId) ?? null;

  const selectPage = (id: string) => {
    onChange({ ...config, activePageId: id });
    setSelectedId(null);
  };

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  const closeOnOutsideClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!selectedId) return;
    const target = event.target as HTMLElement;
    if (target.closest('.inspector')) return;
    if (target.closest('button, input, select, .field')) return;
    setSelectedId(null);
  };

  const patchPage = (patch: Partial<DeckPage>) => {
    if (!page) return;
    onChange({ ...config, pages: config.pages.map((item) => (item.id === page.id ? { ...item, ...patch } : item)) });
  };

  const addPage = () => {
    const id = uid('page');
    const next: DeckPage = { id, name: t('pages') + ' ' + (config.pages.length + 1), buttons: [] };
    onChange({ ...config, pages: [...config.pages, next], activePageId: id });
    setSelectedId(null);
  };

  const deletePage = () => {
    if (!page || config.pages.length <= 1) return;
    const pages = config.pages.filter((item) => item.id !== page.id);
    onChange({ ...config, pages, activePageId: pages[0].id });
    setSelectedId(null);
  };

  const addButton = () => {
    if (!page) return;
    const button = createEmptyButton();
    patchPage({ buttons: [...page.buttons, button] });
    setSelectedId(button.id);
  };

  const updateButton = (id: string, patch: Partial<DeckButton>) => {
    if (!page) return;
    patchPage({ buttons: page.buttons.map((button) => (button.id === id ? { ...button, ...patch } : button)) });
  };

  const deleteButton = (id: string) => {
    if (!page) return;
    patchPage({ buttons: page.buttons.filter((button) => button.id !== id) });
    if (selectedId === id) setSelectedId(null);
  };

  const runTest = async (action: Action | undefined) => {
    if (!action) return;
    const result = await testAction(action);
    showToast(result.ok ? t('testSent') : t('testFailed') + ': ' + (result.error ?? 'error'));
  };

  return (
    <div className="deck-layout" onClick={closeOnOutsideClick}>
      <aside className="panel pages-panel">
        <div className="panel-head">
          <h3>{t('pages')}</h3>
          <button className="btn small" onClick={addPage}>
            {t('addPage')}
          </button>
        </div>
        <div className="page-list">
          {config.pages.map((item, index) => (
            <button
              key={item.id}
              className={'page-item' + (page && item.id === page.id ? ' active' : '')}
              onClick={() => selectPage(item.id)}
            >
              <span className="page-index">{index + 1}</span>
              <span className="page-title">{item.name || t('pageName')}</span>
              <span className="page-count">{item.buttons.length}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="panel deck-panel">
        {page ? (
          <>
            <div className="panel-head">
              <input
                className="page-name-input"
                value={page.name}
                placeholder={t('pageName')}
                onChange={(event) => patchPage({ name: event.target.value })}
              />
              <div className="row">
                <button className="btn small primary" onClick={addButton}>
                  {t('addButton')}
                </button>
                {config.pages.length > 1 && (
                  <button className="btn small danger" onClick={deletePage}>
                    {t('deletePage')}
                  </button>
                )}
              </div>
            </div>
            {page.buttons.length === 0 ? (
              <div className="empty-state">{t('emptyPage')}</div>
            ) : (
              <div className="deck-grid">
                {page.buttons.map((button) => {
                  const tint = button.color || '#6ea8ff';
                  const isSelected = button.id === selectedId;
                  return (
                    <button
                      key={button.id}
                      className={'key' + (isSelected ? ' selected' : '')}
                      style={{
                        background: `linear-gradient(150deg, ${tint}44, ${tint}12)`,
                        boxShadow: isSelected
                          ? `0 0 0 2px var(--accent), 0 14px 34px ${tint}55`
                          : `0 10px 26px ${tint}22, inset 0 1px 0 rgba(255,255,255,0.18)`,
                      }}
                      onClick={() => setSelectedId(button.id)}
                    >
                      {button.icon ? (
                        <img className="key-icon" src={button.icon} alt="" />
                      ) : (
                        <span className="key-emoji">{button.emoji || '✨'}</span>
                      )}
                      <span className="key-label">{button.label || '—'}</span>
                      {button.hold && <span className="key-badge">hold</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="empty-state">{t('emptyPage')}</div>
        )}
      </section>

      <aside className="panel inspector">
        <div className="panel-head inspector-head">
          <h3>{selected ? selected.label || t('label') : t('editButton')}</h3>
          {selected && (
            <button className="btn small" onClick={() => setSelectedId(null)} title={t('close')}>
              {t('close')} ×
            </button>
          )}
        </div>
        {!selected || !page ? (
          <div className="empty-state">{t('pickButton')}</div>
        ) : (
          <div className="inspector-body">
            <div className="field">
              <label>{t('label')}</label>
              <input value={selected.label} onChange={(event) => updateButton(selected.id, { label: event.target.value })} />
            </div>
            <div className="row">
              <div className="field grow">
                <label>{t('emoji')}</label>
                <input
                  dir="ltr"
                  value={selected.emoji ?? ''}
                  onChange={(event) => updateButton(selected.id, { emoji: event.target.value })}
                />
              </div>
              <div className="field">
                <label>{t('color')}</label>
                <input
                  type="color"
                  className="color-input"
                  value={/^#[0-9a-f]{6}$/i.test(selected.color ?? '') ? (selected.color as string) : '#6ea8ff'}
                  onChange={(event) => updateButton(selected.id, { color: event.target.value })}
                />
              </div>
            </div>

            {selected.icon && (
              <div className="field icon-preview">
                <label>{lang === 'fa' ? 'لوگوی برنامه' : 'Program logo'}</label>
                <div className="row">
                  <img className="key-icon-preview" src={selected.icon} alt="" />
                  <button className="btn small" onClick={() => updateButton(selected.id, { icon: undefined })}>
                    {t('removeIcon')}
                  </button>
                </div>
              </div>
            )}

            <h4>{t('actions')}</h4>
            {SLOTS.map((slot) => (
              <div className="action-card" key={slot}>
                <div className="row between">
                  <strong>{SLOT_LABELS[slot][lang]}</strong>
                  <div className="row">
                    <select
                      value={selected[slot]?.type ?? ''}
                      onChange={(event) =>
                        updateButton(selected.id, {
                          [slot]: event.target.value ? emptyAction(event.target.value as ActionType) : undefined,
                        })
                      }
                    >
                      <option value="">{t('none')}</option>
                      {ACTION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {ACTION_LABELS[type].emoji + ' ' + ACTION_LABELS[type][lang]}
                        </option>
                      ))}
                    </select>
                    {selected[slot] && (
                      <button className="btn small" onClick={() => void runTest(selected[slot])}>
                        {t('testAction')}
                      </button>
                    )}
                  </div>
                </div>
                {selected[slot] && (
                  <ActionFields
                    action={selected[slot] as Action}
                    apps={config.apps ?? []}
                    lang={lang}
                    t={t}
                    onChange={(next) => updateButton(selected.id, { [slot]: next })}
                  />
                )}
              </div>
            ))}

            <button className="btn danger full" onClick={() => deleteButton(selected.id)}>
              {t('deleteButton')}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

function describePath(value: string): string {
  return value.split(/[\\/]/).pop() || value;
}

function ActionFields({
  action,
  apps,
  lang,
  t,
  onChange,
}: {
  action: Action;
  apps: DesktopApp[];
  lang: Language;
  t: T;
  onChange: (next: Action) => void;
}) {
  if (action.type === 'shortcut') {
    return (
      <input
        dir="ltr"
        className="mono"
        placeholder={t('shortcutKeys')}
        value={action.keys}
        onChange={(event) => onChange({ ...action, keys: event.target.value })}
      />
    );
  }
  if (action.type === 'command') {
    return (
      <>
        <input
          dir="ltr"
          className="mono"
          placeholder={t('command')}
          value={action.command}
          onChange={(event) => onChange({ ...action, command: event.target.value })}
        />
        <div className="row">
          <select
            value={action.shell ?? 'cmd'}
            onChange={(event) => onChange({ ...action, shell: event.target.value as 'cmd' | 'powershell' })}
          >
            <option value="cmd">cmd</option>
            <option value="powershell">PowerShell</option>
          </select>
          <input
            dir="ltr"
            className="mono grow"
            placeholder={t('cwd')}
            value={action.cwd ?? ''}
            onChange={(event) => onChange({ ...action, cwd: event.target.value || undefined })}
          />
        </div>
      </>
    );
  }
  if (action.type === 'media') {
    return (
      <select value={action.command} onChange={(event) => onChange({ ...action, command: event.target.value as MediaCommand })}>
        {MEDIA_COMMANDS.map((item) => (
          <option key={item.value} value={item.value}>
            {pickText(lang, item.fa, item.en)}
          </option>
        ))}
      </select>
    );
  }
  if (action.type === 'mic') {
    return (
      <select value={action.command} onChange={(event) => onChange({ ...action, command: event.target.value as MicCommand })}>
        {MIC_COMMANDS.map((item) => (
          <option key={item.value} value={item.value}>
            {pickText(lang, item.fa, item.en)}
          </option>
        ))}
      </select>
    );
  }
  if (action.type === 'app') {
    const known = apps.some((app) => app.path === action.path);
    return (
      <>
        <select value={action.path} onChange={(event) => onChange({ ...action, path: event.target.value || ' ' })}>
          <option value="">—</option>
          {apps.map((app) => (
            <option key={app.id} value={app.path}>
              {app.name}
            </option>
          ))}
          {action.path && !known && <option value={action.path}>{describePath(action.path)}</option>}
        </select>
        <input
          dir="ltr"
          className="mono"
          placeholder={t('appArgs')}
          value={action.args ?? ''}
          onChange={(event) => onChange({ ...action, args: event.target.value || undefined })}
        />
      </>
    );
  }
  const targetKind = obsNeedsTarget(action.command);
  return (
    <>
      <select
        value={action.command}
        onChange={(event) => {
          const command = event.target.value as ObsCommand;
          onChange({ ...action, command, target: obsNeedsTarget(command) ? action.target : undefined });
        }}
      >
        {OBS_COMMANDS.map((item) => (
          <option key={item.value} value={item.value}>
            {pickText(lang, item.fa, item.en)}
          </option>
        ))}
      </select>
      {targetKind && (
        <input
          placeholder={targetKind === 'scene' ? 'Scene 1' : 'Mic/Aux'}
          value={action.target ?? ''}
          onChange={(event) => onChange({ ...action, target: event.target.value })}
        />
      )}
    </>
  );
}
