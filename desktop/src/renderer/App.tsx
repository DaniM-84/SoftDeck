import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { isRtl, resolveTheme, type DeckConfig } from '@softdeck/shared';
import { bridge, type DesktopSettingsView, type NodeStatusView, type StateView } from './bridge';
import { makeT } from './text';
import { DeckTab } from './DeckTab';
import { AppsTab } from './AppsTab';
import { PluginsTab } from './PluginsTab';
import { ThemesTab } from './ThemesTab';
import { SettingsTab } from './SettingsTab';
import { LoginScreen } from './LoginScreen';
import { Logo } from './Logo';

type TabId = 'deck' | 'apps' | 'plugins' | 'themes' | 'settings';
const TABS: TabId[] = ['deck', 'apps', 'plugins', 'themes', 'settings'];

export function App() {
  const [view, setView] = useState<StateView | null>(null);
  const [status, setStatus] = useState<NodeStatusView | null>(null);
  const [tab, setTab] = useState<TabId>('deck');
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewRef = useRef<StateView | null>(null);
  viewRef.current = view;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }, []);

  useEffect(() => {
    void bridge.getState().then((state) => {
      setView(state);
      setStatus(state.status);
    });
    bridge.onStatus((next) => setStatus(next));
    bridge.onConfigUpdated(() => {
      void bridge.getState().then((fresh) => {
        setView(fresh);
        setStatus(fresh.status);
      });
    });
  }, []);

  const pushConfig = useCallback(async (next: DeckConfig, target?: DesktopSettingsView): Promise<boolean> => {
    const current = target ?? viewRef.current?.settings;
    if (!current?.token) return false;
    try {
      const res = await fetch(current.serverUrl.replace(/\/+$/, '') + '/api/sync/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + current.token },
        body: JSON.stringify({ config: next }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  const applyConfig = useCallback(
    (next: DeckConfig, opts: { push?: boolean } = {}) => {
      const stamped: DeckConfig = { ...next, updatedAt: Date.now() };
      setView((prev) => (prev ? { ...prev, settings: { ...prev.settings, config: stamped } } : prev));
      void bridge.setConfig(stamped);
      if (opts.push === false) return;
      if (pushTimer.current) clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => {
        void pushConfig(stamped);
      }, 1200);
    },
    [pushConfig],
  );

  const saveSettings = useCallback(async (patch: Partial<DesktopSettingsView>) => {
    const res = await bridge.saveSettings(patch);
    setView((prev) => (prev ? { ...prev, settings: res.settings, status: res.status } : prev));
    setStatus(res.status);
    return res.settings;
  }, []);

  const settings = view?.settings;
  const config = settings?.config;
  const activeStatus = status ?? view?.status;

  if (!view || !settings || !config || !activeStatus) {
    return (
      <div className="app loading">
        <div className="backdrop" />
        <div className="loading-box">◆ SoftDeck</div>
      </div>
    );
  }

  const lang = config.language;
  const t = makeT(lang);
  const theme = resolveTheme(config);
  const style = {
    '--bg-from': theme.colors.bgFrom,
    '--bg-to': theme.colors.bgTo,
    '--glow-a': theme.colors.glowA,
    '--glow-b': theme.colors.glowB,
    '--accent': theme.colors.accent,
    '--accent2': theme.colors.accent2,
    '--text': theme.colors.text,
    '--muted': theme.colors.muted,
    '--glass': theme.colors.glassTint,
    '--glass-border': theme.colors.glassBorder,
    '--danger': theme.colors.danger ?? '#ff4d6d',
    '--radius': theme.radius + 'px',
    '--blur': theme.blur + 'px',
  } as CSSProperties;

  const pushNow = async () => {
    if (!settings.token) {
      showToast(t('accountNeeded'));
      return;
    }
    const ok = await pushConfig(settings.config, settings);
    showToast(t(ok ? 'pushed' : 'testFailed'));
  };

  const loggedIn = Boolean(settings.token && settings.user);

  if (!loggedIn) {
    return (
      <div className="app" dir={isRtl(lang) ? 'rtl' : 'ltr'} lang={lang} style={style}>
        <div className="backdrop" />
        <LoginScreen
          settings={settings}
          lang={lang}
          t={t}
          saveSettings={saveSettings}
          onLanguage={(next) => applyConfig({ ...config, language: next })}
        />
      </div>
    );
  }

  const relayText =
    activeStatus.relay === 'connected'
      ? t('relayConnected')
      : activeStatus.relay === 'connecting'
        ? t('relayConnecting')
        : t('relayOffline');

  return (
    <div className="app" dir={isRtl(lang) ? 'rtl' : 'ltr'} lang={lang} style={style}>
      <div className="backdrop" />
      <header className="topbar">
        <div className="brand">
          <span className="logo"><Logo /></span>
          <div>
            <strong>SoftDeck</strong>
            <small>{t('tagline')}</small>
          </div>
        </div>
        <nav className="tabs">
          {TABS.map((id) => (
            <button key={id} className={'tab' + (tab === id ? ' active' : '')} onClick={() => setTab(id)}>
              {t(('tab' + id[0].toUpperCase() + id.slice(1)) as 'tabDeck')}
            </button>
          ))}
        </nav>
        <div className="status-pills">
          <span className={'pill ' + activeStatus.relay}>
            <i className="dot" />
            {t('relay')}: {relayText}
          </span>
          <span className={'pill ' + (activeStatus.hubRunning ? 'connected' : 'offline')}>
            <i className="dot" />
            {t('localHub')}
            {activeStatus.hubRunning && activeStatus.phones > 0 ? ' · ' + activeStatus.phones : ''}
          </span>
        </div>
      </header>
      <main className="content">
        {tab === 'deck' && (
          <DeckTab
            config={config}
            lang={lang}
            t={t}
            theme={theme}
            onChange={applyConfig}
            themeId={theme.id}
            testAction={(action) => bridge.testAction(action)}
            showToast={showToast}
          />
        )}
        {tab === 'apps' && (
          <AppsTab config={config} lang={lang} t={t} onChange={applyConfig} showToast={showToast} />
        )}
        {tab === 'plugins' && (
          <PluginsTab
            config={config}
            settings={settings}
            saveSettings={saveSettings}
            applyConfig={applyConfig}
            lang={lang}
            t={t}
            showToast={showToast}
          />
        )}
        {tab === 'themes' && (
          <ThemesTab config={config} applyConfig={applyConfig} lang={lang} t={t} showToast={showToast} theme={theme} />
        )}
        {tab === 'settings' && (
          <SettingsTab
            config={config}
            settings={settings}
            status={activeStatus}
            saveSettings={saveSettings}
            applyConfig={(next, opts) => applyConfig(next, opts)}
            pushNow={pushNow}
            lang={lang}
            t={t}
            showToast={showToast}
            testObs={() => bridge.testObs()}
            platform={view.platform}
            version={view.version}
            appPath={view.appPath}
          />
        )}
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
