import { useMemo, useState } from 'react';
import { uid, type DeckButton, type DeckConfig, type DesktopApp, type Language } from '@softdeck/shared';
import { bridge, type InstalledAppView } from './bridge';
import type { T } from './text';

const BUTTON_COLORS = ['#6ea8ff', '#a855f7', '#22d3ee', '#38bdf8', '#818cf8', '#b56bff'];

interface Props {
  config: DeckConfig;
  lang: Language;
  t: T;
  onChange: (next: DeckConfig) => void;
  showToast: (message: string) => void;
}

export function AppsTab({ config, lang, t, onChange, showToast }: Props) {
  const apps = config.apps ?? [];
  const [scanOpen, setScanOpen] = useState(false);
  const [installed, setInstalled] = useState<InstalledAppView[] | null>(null);
  const [scanError, setScanError] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = installed ?? [];
    if (!q) return list;
    return list.filter((item) => item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q));
  }, [installed, query]);

  const openScan = async () => {
    setScanOpen(true);
    setScanError('');
    if (installed !== null) return;
    setBusy('scan');
    const result = await bridge.listApps();
    if (result.ok) setInstalled(result.apps);
    else {
      setInstalled([]);
      setScanError(result.error ?? 'error');
    }
    setBusy('');
  };

  const addButtonFor = (app: DesktopApp, base: DeckConfig): DeckConfig => {
    const page = base.pages.find((item) => item.id === base.activePageId) ?? base.pages[0];
    if (!page) return base;
    const button: DeckButton = {
      id: uid('btn'),
      label: app.name,
      emoji: '🚀',
      color: BUTTON_COLORS[page.buttons.length % BUTTON_COLORS.length],
      icon: app.icon,
      press: { type: 'app', path: app.path, ...(app.args ? { args: app.args } : {}) },
    };
    return {
      ...base,
      pages: base.pages.map((item) => (item.id === page.id ? { ...item, buttons: [...item.buttons, button] } : item)),
    };
  };

  const addApp = async (candidate: { name: string; path: string; args?: string; icon?: string }) => {
    setBusy('add:' + candidate.path);
    const existing = apps.find((item) => item.path.toLowerCase() === candidate.path.toLowerCase());
    let icon = existing?.icon || candidate.icon || '';
    if (!icon) {
      const result = await bridge.appIcon(candidate.path);
      icon = result.icon || '';
      if (!icon) showToast(t('addAppFailed'));
    }
    const app: DesktopApp = existing
      ? { ...existing, icon: icon || existing.icon }
      : {
          id: uid('app'),
          name: candidate.name || t('myApps'),
          path: candidate.path,
          ...(icon ? { icon } : {}),
          ...(candidate.args ? { args: candidate.args } : {}),
        };
    const withApps: DeckConfig = {
      ...config,
      apps: existing ? config.apps.map((item) => (item.id === existing.id ? app : item)) : [...apps, app],
    };
    onChange(addButtonFor(app, withApps));
    showToast(t('appAdded') + ' ' + app.name);
    setBusy('');
  };

  const addToDeck = (app: DesktopApp) => {
    onChange(addButtonFor(app, config));
    showToast(t('appAdded') + ' ' + app.name);
  };

  const removeApp = (id: string) => {
    onChange({ ...config, apps: apps.filter((item) => item.id !== id) });
  };

  const browse = async () => {
    setBusy('browse');
    const picked = await bridge.pickApp();
    setBusy('');
    if (picked) {
      await addApp(picked);
      setScanOpen(false);
    }
  };

  const page = config.pages.find((item) => item.id === config.activePageId) ?? config.pages[0];

  return (
    <div className="apps-layout">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>{t('myApps')}</h3>
            <p className="muted small-note">{t('appsHint')}</p>
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => void openScan()}>
              {t('addApp')}
            </button>
            <button className="btn" disabled={busy === 'browse'} onClick={() => void browse()}>
              {t('browseApp')}
            </button>
          </div>
        </div>

        {apps.length === 0 ? (
          <div className="empty-state">{t('noApps')}</div>
        ) : (
          <div className="app-grid">
            {apps.map((app) => (
              <article className="app-card" key={app.id}>
                <AppLogo app={app} />
                <div className="app-meta">
                  <strong title={app.name}>{app.name}</strong>
                  <small className="mono" dir="ltr" title={app.path}>
                    {app.path}
                  </small>
                </div>
                <div className="row app-actions">
                  <button className="btn small primary" onClick={() => addToDeck(app)}>
                    {t('addToDeck')}
                  </button>
                  <button className="btn small danger" onClick={() => removeApp(app.id)}>
                    {t('removeApp')}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        {page && (
          <p className="muted small-note apps-target">
            {lang === 'fa' ? 'دکمه‌ها به این صفحه اضافه می‌شوند: ' : 'Buttons are added to this page: '}
            <strong>{page.name}</strong>
          </p>
        )}
      </section>

      {scanOpen && (
        <div className="modal-backdrop" onClick={() => !busy && setScanOpen(false)}>
          <div className="panel scan-box" onClick={(event) => event.stopPropagation()}>
            <div className="panel-head">
              <h3>{t('addApp')}</h3>
              <button className="btn small" disabled={busy !== ''} onClick={() => setScanOpen(false)}>
                {t('close')}
              </button>
            </div>
            <div className="row">
              <input
                className="grow"
                autoFocus
                placeholder={t('searchApps')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button className="btn" disabled={busy === 'browse'} onClick={() => void browse()}>
                {t('browseApp')}
              </button>
            </div>
            {busy === 'scan' ? (
              <div className="empty-state">{t('loadingApps')}</div>
            ) : scanError ? (
              <div className="empty-state">
                {t('testFailed')}: {scanError}
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">{t('scanEmpty')}</div>
            ) : (
              <div className="scan-list">
                {filtered.map((item) => (
                  <button
                    key={item.path}
                    className="scan-item"
                    disabled={busy !== ''}
                    onClick={() => void addApp(item)}
                  >
                    {item.icon ? (
                      <img className="scan-icon" src={item.icon} alt="" />
                    ) : (
                      <span className="scan-icon fallback">{(item.name || '?').slice(0, 1).toUpperCase()}</span>
                    )}
                    <span className="app-meta">
                      <strong>{item.name}</strong>
                      <small className="mono" dir="ltr">
                        {item.path}
                      </small>
                    </span>
                    {busy === 'add:' + item.path ? <small>…</small> : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AppLogo({ app }: { app: DesktopApp }) {
  if (app.icon) return <img className="app-logo" src={app.icon} alt="" />;
  return <span className="app-logo fallback">{(app.name || '?').slice(0, 1).toUpperCase()}</span>;
}
