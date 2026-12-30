import { useCallback, useEffect, useState } from 'react';
import {
  SLOT_LABELS,
  createDefaultConfig,
  normalizeConfig,
  type ActionSlot,
  type DeckConfig,
  type Language,
} from '@softdeck/shared';
import { bridge, type ActionResultView, type DesktopSettingsView, type NodeStatusView } from './bridge';
import type { T } from './text';

const SLOT_IDS: ActionSlot[] = ['press', 'hold', 'dragUp', 'dragDown'];

interface DeviceRow {
  id: string;
  name: string;
  role: string;
  lastSeen?: number;
}

type SectionId = 'account' | 'connection' | 'hub' | 'obs' | 'general' | 'sound' | 'shortcuts' | 'backup' | 'update' | 'about';

interface Props {
  config: DeckConfig;
  settings: DesktopSettingsView;
  status: NodeStatusView;
  saveSettings: (patch: Partial<DesktopSettingsView>) => Promise<DesktopSettingsView>;
  applyConfig: (next: DeckConfig, opts?: { push?: boolean }) => void;
  pushNow: () => Promise<void>;
  lang: Language;
  t: T;
  showToast: (message: string) => void;
  testObs: () => Promise<ActionResultView>;
  platform: string;
  version: string;
  appPath: string;
}

export function SettingsTab({
  config,
  settings,
  status,
  saveSettings,
  applyConfig,
  pushNow,
  lang,
  t,
  showToast,
  testObs,
  platform,
  version,
  appPath,
}: Props) {
  const [section, setSection] = useState<SectionId>('account');
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [obsHost, setObsHost] = useState(settings.obs.host);
  const [obsPort, setObsPort] = useState(String(settings.obs.port));
  const [obsPassword, setObsPassword] = useState(settings.obs.password);
  const [obsResult, setObsResult] = useState('');
  const [cwd, setCwd] = useState(settings.defaultCwd);
  const [hubEnabled, setHubEnabled] = useState(settings.hub.enabled);
  const [hubPort, setHubPort] = useState(String(settings.hub.port));
  const [hubLan, setHubLan] = useState(settings.hub.lan);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [backupBusy, setBackupBusy] = useState('');
  const [updateState, setUpdateState] = useState('');
  const [updateVersion, setUpdateVersion] = useState('');

  const base = settings.serverUrl.replace(/\/+$/, '');

  useEffect(() => {
    setServerUrl(settings.serverUrl);
  }, [settings.serverUrl]);

  const loadDevices = useCallback(() => {
    if (!settings.token) {
      setDevices(null);
      return;
    }
    fetch(base + '/api/devices', { headers: { Authorization: 'Bearer ' + settings.token } })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('bad'))))
      .then((data: { devices?: DeviceRow[] }) => setDevices(Array.isArray(data.devices) ? data.devices : []))
      .catch(() => setDevices([]));
  }, [base, settings.token]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices, status.devices.length]);

  const saveServer = async () => {
    const next = serverUrl.trim();
    if (!next) return;
    await saveSettings({ serverUrl: next });
    showToast(t('saved'));
  };

  const submitAuth = async () => {
    setBusy('auth');
    try {
      const res = await fetch(base + '/api/auth/' + (mode === 'login' ? 'login' : 'register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'login' ? { email, password } : { email, password, name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data.error || 'auth-failed'));
      await saveSettings({ token: String(data.token), user: data.user });
      setPassword('');
      showToast(t('signedInAs') + ' ' + String(data.user?.email ?? ''));
    } catch (error) {
      showToast(t('testFailed') + ': ' + (error instanceof Error ? error.message : 'error'));
    }
    setBusy('');
  };

  const logout = async () => {
    try {
      if (settings.token) {
        await fetch(base + '/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + settings.token } });
      }
    } catch {
      // ignore network errors on logout
    }
    await saveSettings({ token: '', user: null });
  };

  const pull = async () => {
    if (!settings.token) {
      showToast(t('accountNeeded'));
      return;
    }
    setBusy('pull');
    try {
      const res = await fetch(base + '/api/sync/config', { headers: { Authorization: 'Bearer ' + settings.token } });
      if (!res.ok) throw new Error('sync-failed');
      const data = await res.json();
      if (!data.config) showToast(t('noRemote'));
      else {
        applyConfig(normalizeConfig(data.config, createDefaultConfig(lang)), { push: false });
        showToast(t('pulled'));
      }
    } catch {
      showToast(t('testFailed'));
    }
    setBusy('');
  };

  const saveObs = async () => {
    const port = Math.min(65535, Math.max(1, Math.trunc(Number(obsPort) || 4455)));
    await saveSettings({ obs: { host: obsHost.trim() || '127.0.0.1', port, password: obsPassword } });
    showToast(t('saved'));
  };

  const runObsTest = async () => {
    const port = Math.min(65535, Math.max(1, Math.trunc(Number(obsPort) || 4455)));
    await saveSettings({ obs: { host: obsHost.trim() || '127.0.0.1', port, password: obsPassword } });
    setObsResult('…');
    const result = await testObs();
    setObsResult(result.ok ? t('obsOk') + ' ' + (result.detail ?? '') : t('testFailed') + ': ' + (result.error ?? 'error'));
  };

  const saveHub = async () => {
    const port = Math.min(65535, Math.max(1, Math.trunc(Number(hubPort) || 47615)));
    setHubPort(String(port));
    await saveSettings({ hub: { ...settings.hub, enabled: hubEnabled, port, lan: hubLan } });
    showToast(t('saved'));
  };

  const saveCwd = async () => {
    await saveSettings({ defaultCwd: cwd });
    showToast(t('saved'));
  };

  const copyToken = () => {
    void navigator.clipboard?.writeText(settings.hub.token).then(
      () => showToast(t('copied')),
      () => showToast(t('hubToken') + ': ' + settings.hub.token),
    );
  };

  const exportBackup = async () => {
    setBackupBusy('export');
    const res = await bridge.exportConfig();
    setBackupBusy('');
    if (res.canceled) return;
    showToast(res.ok ? t('backupSaved') : t('testFailed') + ': ' + (res.error ?? 'error'));
  };

  const importBackup = async () => {
    setBackupBusy('import');
    const res = await bridge.importConfig();
    setBackupBusy('');
    if (res.canceled) return;
    showToast(res.ok ? t('backupRestored') : t('testFailed') + ': ' + (res.error ?? 'error'));
  };

  const checkUpdate = async () => {
    setUpdateState('checking');
    setUpdateVersion('');
    try {
      const res = await fetch(base + '/api/health');
      if (!res.ok) throw new Error('bad-status');
      const data = (await res.json().catch(() => ({}))) as { version?: unknown };
      const latest = typeof data.version === 'string' ? data.version : '';
      if (latest && latest !== version) {
        setUpdateVersion(latest);
        setUpdateState('newer');
      } else {
        setUpdateState('latest');
      }
    } catch {
      setUpdateState('failed');
    }
  };

  const patchShortcut = (pageId: string, buttonId: string, slot: ActionSlot, keys: string) => {
    applyConfig({
      ...config,
      pages: config.pages.map((page) =>
        page.id !== pageId
          ? page
          : {
              ...page,
              buttons: page.buttons.map((button) =>
                button.id !== buttonId ? button : { ...button, [slot]: { type: 'shortcut' as const, keys } },
              ),
            },
      ),
    });
  };

  const shortcuts = config.pages.flatMap((page) =>
    page.buttons.flatMap((button) =>
      SLOT_IDS.flatMap((slot) => {
        const action = button[slot];
        if (!action || action.type !== 'shortcut') return [];
        return [
          {
            key: page.id + ':' + button.id + ':' + slot,
            pageId: page.id,
            pageName: page.name,
            buttonId: button.id,
            buttonLabel: button.label || '—',
            slot,
            keys: action.keys,
          },
        ];
      }),
    ),
  );

  const setLanguage = (next: Language) => applyConfig({ ...config, language: next });
  const relayText =
    status.relay === 'connected' ? t('relayConnected') : status.relay === 'connecting' ? t('relayConnecting') : t('relayOffline');

  const SECTIONS: { id: SectionId; label: string; icon: string }[] = [
    { id: 'account', label: t('sectionAccount'), icon: '👤' },
    { id: 'connection', label: t('sectionConnection'), icon: '🌐' },
    { id: 'hub', label: t('sectionHub'), icon: '📡' },
    { id: 'obs', label: t('sectionObs'), icon: '🎥' },
    { id: 'general', label: t('sectionGeneral'), icon: '⚙️' },
    { id: 'sound', label: t('sectionSound'), icon: '🔊' },
    { id: 'shortcuts', label: t('sectionShortcuts'), icon: '⌨️' },
    { id: 'backup', label: t('sectionBackup'), icon: '💾' },
    { id: 'update', label: t('sectionUpdate'), icon: '🔄' },
    { id: 'about', label: t('sectionAbout'), icon: 'ℹ️' },
  ];

  return (
    <div className="settings-layout">
      <aside className="panel settings-nav">
        <h3>{t('tabSettings')}</h3>
        <div className="settings-nav-list">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              className={'settings-nav-item' + (section === item.id ? ' active' : '')}
              onClick={() => setSection(item.id)}
            >
              <span className="settings-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </aside>

      <div className="settings-content">
        {section === 'account' && (
          <section className="panel">
            <h3>{t('sectionAccount')}</h3>
            {!settings.user || !settings.token ? (
              <>
                <p className="muted">{t('noAccount')}</p>
                <div className="seg">
                  <button className={'seg-btn' + (mode === 'login' ? ' active' : '')} onClick={() => setMode('login')}>
                    {t('login')}
                  </button>
                  <button className={'seg-btn' + (mode === 'register' ? ' active' : '')} onClick={() => setMode('register')}>
                    {t('register')}
                  </button>
                </div>
                <div className="auth-grid">
                  {mode === 'register' && (
                    <div className="field">
                      <label>{t('name')}</label>
                      <input value={name} onChange={(event) => setName(event.target.value)} />
                    </div>
                  )}
                  <div className="field">
                    <label>{t('email')}</label>
                    <input dir="ltr" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                  </div>
                  <div className="field">
                    <label>{t('password')}</label>
                    <input
                      dir="ltr"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && void submitAuth()}
                    />
                  </div>
                </div>
                <button className="btn primary" disabled={busy === 'auth' || !email || password.length < 8} onClick={() => void submitAuth()}>
                  {mode === 'login' ? t('login') : t('register')}
                </button>
              </>
            ) : (
              <>
                <div className="account-box">
                  <div>
                    <strong>{settings.user.name}</strong>
                    <p className="muted" dir="ltr">
                      {settings.user.email}
                    </p>
                  </div>
                  <button className="btn danger" onClick={() => void logout()}>
                    {t('logout')}
                  </button>
                </div>
                <h4>{t('sync')}</h4>
                <div className="row wrap">
                  <button className="btn primary" onClick={() => void pushNow()}>
                    {t('push')}
                  </button>
                  <button className="btn" disabled={busy === 'pull'} onClick={() => void pull()}>
                    {t('pull')}
                  </button>
                </div>
              </>
            )}

            <h4>{t('devices')}</h4>
            {!settings.token || !devices || devices.length === 0 ? (
              <p className="muted">{t('noDevices')}</p>
            ) : (
              <ul className="device-list">
                {devices.map((device) => (
                  <li key={device.id}>
                    <span className="device-icon">{device.role === 'desktop' ? '🖥️' : '📱'}</span>
                    <span className="grow">{device.name || device.id}</span>
                    <small className="muted">
                      {device.id === settings.deviceId ? '•' : ''} {device.role}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {section === 'connection' && (
          <section className="panel">
            <h3>{t('sectionConnection')}</h3>
            <p className="muted small-note">{t('serverHint')}</p>
            <div className="field">
              <label>{t('serverUrl')}</label>
              <div className="row">
                <input dir="ltr" className="mono grow" value={serverUrl} onChange={(event) => setServerUrl(event.target.value)} />
                <button className="btn" onClick={() => void saveServer()}>
                  {t('save')}
                </button>
              </div>
            </div>
            <div className="status-line">
              <span className={'pill ' + status.relay}>
                <i className="dot" />
                {t('relay')}: {relayText}
              </span>
              {status.relayError && <span className="muted small-note">{status.relayError}</span>}
            </div>
            <div className="row wrap">
              <button className="btn primary" onClick={() => void pushNow()}>
                {t('push')}
              </button>
              <button className="btn" disabled={busy === 'pull'} onClick={() => void pull()}>
                {t('pull')}
              </button>
            </div>
            <p className="muted small-note">{t('noAccount')}</p>
          </section>
        )}

        {section === 'hub' && (
          <section className="panel">
            <h3>{t('localHub')}</h3>
            <p className="muted">{t('hubHint')}</p>
            <div className="row wrap">
              <label className="check">
                <input type="checkbox" checked={hubEnabled} onChange={(event) => setHubEnabled(event.target.checked)} />
                {t('hubEnabled')}
              </label>
              <label className="check">
                <input type="checkbox" checked={hubLan} onChange={(event) => setHubLan(event.target.checked)} />
                {t('hubLan')}
              </label>
              <div className="field port-field">
                <label>{t('hubPort')}</label>
                <input dir="ltr" type="number" value={hubPort} onChange={(event) => setHubPort(event.target.value)} />
              </div>
              <button className="btn" onClick={() => void saveHub()}>
                {t('save')}
              </button>
            </div>
            <div className="status-line">
              <span className={'pill ' + (status.hubRunning ? 'connected' : 'offline')}>
                <i className="dot" />
                {status.hubRunning ? t('localHub') + ' :' + status.hubPort : t('hubOff')}
              </span>
              {status.hubRunning && (
                <span className="muted small-note">
                  {status.phones} {t('phones')}
                </span>
              )}
            </div>
            <div className="field">
              <label>{t('hubToken')}</label>
              <div className="row">
                <code className="token-box grow" dir="ltr">
                  {settings.hub.token}
                </code>
                <button className="btn" onClick={copyToken}>
                  {t('copy')}
                </button>
              </div>
            </div>
            <code className="hint-box" dir="ltr">
              ws://{hubLan ? 'PC-IP' : '127.0.0.1'}:{status.hubRunning ? status.hubPort : hubPort}/ws?token=…
            </code>
          </section>
        )}

        {section === 'obs' && (
          <section className="panel">
            <h3>{t('obs')}</h3>
            <div className="auth-grid">
              <div className="field">
                <label>{t('obsHost')}</label>
                <input dir="ltr" value={obsHost} onChange={(event) => setObsHost(event.target.value)} />
              </div>
              <div className="field">
                <label>{t('obsPort')}</label>
                <input dir="ltr" type="number" value={obsPort} onChange={(event) => setObsPort(event.target.value)} />
              </div>
              <div className="field">
                <label>{t('obsPassword')}</label>
                <input dir="ltr" type="password" value={obsPassword} onChange={(event) => setObsPassword(event.target.value)} />
              </div>
            </div>
            <div className="row wrap">
              <button className="btn" onClick={() => void saveObs()}>
                {t('save')}
              </button>
              <button className="btn primary" onClick={() => void runObsTest()}>
                {t('obsTest')}
              </button>
              {obsResult && <span className="muted small-note">{obsResult}</span>}
            </div>
            <p className="muted small-note">
              {lang === 'fa'
                ? 'در OBS: Tools → WebSocket Server Settings → Enable WebSocket server. پورت پیش‌فرض 4455 است.'
                : 'In OBS: Tools → WebSocket Server Settings → Enable WebSocket server. Default port is 4455.'}
            </p>
          </section>
        )}

        {section === 'general' && (
          <section className="panel">
            <h3>{t('general')}</h3>
            <div className="field">
              <label>{t('language')}</label>
              <div className="seg">
                <button className={'seg-btn' + (lang === 'fa' ? ' active' : '')} onClick={() => setLanguage('fa')}>
                  فارسی
                </button>
                <button className={'seg-btn' + (lang === 'en' ? ' active' : '')} onClick={() => setLanguage('en')}>
                  English
                </button>
              </div>
            </div>
            <div className="field">
              <label>{t('defaultFolder')}</label>
              <div className="row">
                <input dir="ltr" className="mono grow" value={cwd} onChange={(event) => setCwd(event.target.value)} />
                <button className="btn" onClick={() => void saveCwd()}>
                  {t('save')}
                </button>
              </div>
            </div>
          </section>
        )}

        {section === 'sound' && (
          <section className="panel">
            <h3>{t('sectionSound')}</h3>
            <div className="settings-checks">
              <label className="check">
                <input type="checkbox" checked={config.sound} onChange={(event) => applyConfig({ ...config, sound: event.target.checked })} />
                {t('soundEffects')}
              </label>
              <label className="check">
                <input type="checkbox" checked={config.haptics} onChange={(event) => applyConfig({ ...config, haptics: event.target.checked })} />
                {t('haptics')}
              </label>
            </div>
          </section>
        )}

        {section === 'shortcuts' && (
          <section className="panel">
            <h3>{t('sectionShortcuts')}</h3>
            <p className="muted small-note">{t('shortcutsHint')}</p>
            {shortcuts.length === 0 ? (
              <div className="empty-state">{t('noShortcuts')}</div>
            ) : (
              <div className="shortcut-list">
                {shortcuts.map((item) => (
                  <div className="shortcut-row" key={item.key}>
                    <div className="shortcut-meta">
                      <strong>{item.buttonLabel}</strong>
                      <small className="muted">
                        {item.pageName} · {SLOT_LABELS[item.slot][lang]}
                      </small>
                    </div>
                    <input
                      dir="ltr"
                      className="mono"
                      value={item.keys}
                      placeholder={t('shortcutKeys')}
                      onChange={(event) => patchShortcut(item.pageId, item.buttonId, item.slot, event.target.value)}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {section === 'backup' && (
          <section className="panel">
            <h3>{t('sectionBackup')}</h3>
            <p className="muted">{t('backupHint')}</p>
            <div className="row wrap">
              <button className="btn primary" disabled={backupBusy !== ''} onClick={() => void exportBackup()}>
                {t('backupSave')}
              </button>
              <button className="btn" disabled={backupBusy !== ''} onClick={() => void importBackup()}>
                {t('backupRestore')}
              </button>
            </div>
          </section>
        )}

        {section === 'update' && (
          <section className="panel">
            <h3>{t('sectionUpdate')}</h3>
            <p className="muted">{t('updateHint')}</p>
            <div className="field">
              <label>{t('version')}</label>
              <code className="token-box" dir="ltr">
                {version}
              </code>
            </div>
            <div className="row wrap">
              <button className="btn primary" disabled={updateState === 'checking'} onClick={() => void checkUpdate()}>
                {updateState === 'checking' ? t('updateChecking') : t('updateCheck')}
              </button>
              {updateState === 'latest' && <span className="muted small-note">{t('updateLatest')}</span>}
              {updateState === 'newer' && (
                <span className="muted small-note">
                  {t('updateNewer')} {updateVersion}
                </span>
              )}
              {updateState === 'failed' && <span className="muted small-note">{t('updateFailed')}</span>}
            </div>
          </section>
        )}

        {section === 'about' && (
          <section className="panel">
            <h3>{t('sectionAbout')}</h3>
            <p className="muted">{t('aboutHint')}</p>
            <div className="about-grid">
              <div className="field">
                <label>{t('version')}</label>
                <code className="token-box" dir="ltr">
                  {version}
                </code>
              </div>
              <div className="field">
                <label>{t('platform')}</label>
                <code className="token-box" dir="ltr">
                  {platform}
                </code>
              </div>
            </div>
            <div className="field">
              <label>{t('installPath')}</label>
              <code className="token-box" dir="ltr">
                {appPath}
              </code>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
