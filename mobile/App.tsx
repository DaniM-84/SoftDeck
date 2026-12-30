import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  normalizeConfig,
  resolveTheme,
  uid,
  type Action,
  type ActionSlot,
  type DeckConfig,
  type DeckTheme,
  type Language,
  type PluginManifest,
} from '@softdeck/shared';
import { Backdrop } from './src/components/Backdrop';
import { DeckLink, type LinkStatus } from './src/lib/link';
import { installPlugin, uninstallPlugin } from './src/lib/plugins';
import { playPack } from './src/lib/sounds';
import { api } from './src/lib/sync';
import {
  loadConfig,
  loadPlugins,
  loadSession,
  saveConfig,
  savePlugins,
  saveSession,
  type Session,
} from './src/lib/storage';
import { ConnectScreen } from './src/screens/ConnectScreen';
import { DeckScreen } from './src/screens/DeckScreen';
import { PluginsScreen } from './src/screens/PluginsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ThemesScreen } from './src/screens/ThemesScreen';
import { makeT, type T } from './src/text';

type Screen = 'deck' | 'plugins' | 'themes' | 'settings';

export default function App() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [config, setConfig] = useState<DeckConfig | null>(null);
  const [installed, setInstalled] = useState<PluginManifest[]>([]);
  const [status, setStatus] = useState<LinkStatus>({ state: 'offline', desktopOnline: false });
  const [screen, setScreen] = useState<Screen>('deck');
  const [toast, setToast] = useState('');

  const linkRef = useRef<DeckLink | null>(null);
  const configRef = useRef<DeckConfig | null>(null);
  configRef.current = config;
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  }, []);

  // Load saved session, config and plugins on start.
  useEffect(() => {
    void (async () => {
      const saved = await loadSession('fa');
      const savedConfig = await loadConfig('fa');
      const savedPlugins = await loadPlugins();
      setSession(saved);
      setConfig(savedConfig);
      setInstalled(savedPlugins);
      setReady(true);
    })();
  }, []);

  const pushConfig = useCallback(async (active: Session, next: DeckConfig, notify: boolean, t: T): Promise<boolean> => {
    if (active.mode !== 'relay' || !active.token || !active.serverUrl) return false;
    try {
      await api.pushConfig(active.serverUrl, active.token, next);
      if (notify) showToast(t('pushed'));
      return true;
    } catch {
      if (notify) showToast(t('failed'));
      return false;
    }
  }, [showToast]);

  const updateConfig = useCallback(
    (next: DeckConfig, opts: { push?: boolean; toastForPush?: boolean } = {}) => {
      const stamped: DeckConfig = { ...next, updatedAt: Date.now() };
      configRef.current = stamped;
      setConfig(stamped);
      void saveConfig(stamped);
      if (opts.push === false) return;
      const active = session;
      if (!active || active.mode !== 'relay' || !active.token) return;
      if (pushTimer.current) clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => {
        void pushConfig(active, stamped, opts.toastForPush === true, makeT(stamped.language));
      }, 1200);
    },
    [session, pushConfig],
  );

  const pullRemote = useCallback(
    async (active: Session, t: T, notify: boolean): Promise<DeckConfig | null> => {
      if (active.mode !== 'relay' || !active.token || !active.serverUrl) return null;
      try {
        const data = await api.pullConfig(active.serverUrl, active.token);
        if (!data.config) {
          if (notify) showToast(t('noRemote'));
          return null;
        }
        const fallback = configRef.current;
        if (!fallback) return null;
        const merged = normalizeConfig(data.config, fallback);
        updateConfig(merged, { push: false });
        if (notify) showToast(t('pulled'));
        return merged;
      } catch {
        if (notify) showToast(t('failed'));
        return null;
      }
    },
    [updateConfig, showToast],
  );

  // Connect (or reconnect) whenever the session target changes.
  const bootstrapped = session?.bootstrapped === true;
  const linkKey = session
    ? [bootstrapped, session.mode, session.serverUrl, session.token, session.hubUrl, session.hubToken, session.deviceId, session.deviceName].join('|')
    : '';

  useEffect(() => {
    if (!session || !session.bootstrapped) return;
    const target = {
      mode: session.mode,
      serverUrl: session.serverUrl,
      hubUrl: session.hubUrl,
      deviceId: session.deviceId,
      deviceName: session.deviceName,
      token: session.mode === 'hub' ? session.hubToken : session.token,
    };
    const link = new DeckLink(target);
    linkRef.current = link;
    link.onStatus = (next) => setStatus(next);
    link.onConfigUpdated = () => {
      const active = sessionRef.current;
      if (!active) return;
      const t = makeT(configRef.current?.language ?? 'fa');
      void pullRemote(active, t, false);
    };
    link.start();
    return () => {
      link.stop();
      if (linkRef.current === link) linkRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  // First connection: pull the account config from the server.
  const handleSession = (next: Session) => {
    setSession(next);
    setStatus({ state: 'connecting', desktopOnline: false });
    if (next.mode === 'relay' && next.token && next.serverUrl) {
      const t = makeT(configRef.current?.language ?? 'fa');
      void (async () => {
        const remote = await pullRemote(next, t, false);
        if (!remote) {
          const local = configRef.current;
          if (local) void pushConfig(next, local, false, t);
        }
      })();
    }
  };

  const onAction = async (slot: ActionSlot, action: Action) => {
    const current = configRef.current;
    if (!current) return;
    const theme = resolveTheme(current);
    if (current.sound) playPack(theme.sound.pack, theme.sound.volume);
    if (current.haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    void slot;
    const link = linkRef.current;
    if (!link) {
      showToast(makeT(current.language)('offline'));
      return;
    }
    const result = await link.run(action);
    if (!result.ok) {
      showToast(makeT(current.language)('failed') + ': ' + (result.error ?? 'error'));
    }
  };

  const installManifest = (manifest: PluginManifest) => {
    const current = configRef.current;
    if (!current) return;
    const previous = installed.find((item) => item.id === manifest.id);
    const base = previous ? uninstallPlugin(current, previous) : current;
    updateConfig(installPlugin(base, manifest));
    const nextInstalled = [...installed.filter((item) => item.id !== manifest.id), manifest];
    setInstalled(nextInstalled);
    void savePlugins(nextInstalled);
    showToast(makeT(current.language)('done') + ' ✓ ' + manifest.name);
  };

  const removePlugin = (id: string) => {
    const current = configRef.current;
    const manifest = installed.find((item) => item.id === id);
    if (!current || !manifest) return;
    updateConfig(uninstallPlugin(current, manifest));
    const nextInstalled = installed.filter((item) => item.id !== id);
    setInstalled(nextInstalled);
    void savePlugins(nextInstalled);
  };

  const changeSession = (patch: Partial<Session>) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      void saveSession(next);
      return next;
    });
  };

  if (!ready || !session || !config) {
    return (
      <View style={[styles.root, styles.center]}>
        <StatusBar style="light" />
        <Text style={styles.splash}>◆ SoftDeck</Text>
      </View>
    );
  }

  const lang = config.language;
  const t = makeT(lang);
  const theme = resolveTheme(config);
  const logout = async () => {
    if (session.mode === 'relay' && session.token && session.serverUrl) {
      try {
        await api.logout(session.serverUrl, session.token);
      } catch {
        // logging out locally is enough
      }
    }
    changeSession({ token: '', user: null, bootstrapped: false });
    setScreen('deck');
  };

  return (
    <SafeAreaProvider>
      <View style={[styles.root, { backgroundColor: theme.colors.bgFrom }]}>
        <StatusBar style="light" />
        <Backdrop theme={theme} animate={theme.animations.glowDrift && screen === 'deck'} />
        <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
          {!session.bootstrapped ? (
            <ConnectScreen session={session} theme={theme} lang={lang} t={t} onSession={handleSession} />
          ) : screen === 'deck' ? (
            <DeckScreen
              config={config}
              theme={theme}
              lang={lang}
              t={t}
              status={status}
              onAction={(slot, action) => void onAction(slot, action)}
              onPage={(pageId) => updateConfig({ ...config, activePageId: pageId })}
              onOpen={(next) => setScreen(next)}
            />
          ) : screen === 'plugins' ? (
            <PluginsScreen
              session={session}
              installed={installed}
              theme={theme}
              lang={lang}
              t={t}
              status={status}
              onInstall={installManifest}
              onUninstall={removePlugin}
              onBack={() => setScreen('deck')}
              showToast={showToast}
            />
          ) : screen === 'themes' ? (
            <ThemesScreen
              config={config}
              theme={theme}
              lang={lang}
              t={t}
              onApply={(id) => {
                updateConfig({ ...config, themeId: id });
                showToast(t('apply') + ' ✓');
              }}
              onNew={() => {
                const active = resolveTheme(config);
                const draft: DeckTheme = {
                  ...cloneTheme(active),
                  id: uid('theme'),
                  name: t('custom') + ' ' + (config.themes.length + 1),
                  builtin: false,
                };
                updateConfig({ ...config, themes: [...config.themes, draft], themeId: draft.id });
              }}
              onDelete={(id) => {
                updateConfig({
                  ...config,
                  themes: config.themes.filter((item) => item.id !== id),
                  themeId: config.themeId === id ? 'nebula' : config.themeId,
                });
              }}
              onBack={() => setScreen('deck')}
            />
          ) : (
            <SettingsScreen
              session={session}
              config={config}
              theme={theme}
              lang={lang}
              t={t}
              status={status}
              onConfig={(next) => updateConfig(next)}
              onLanguage={(next: Language) => updateConfig({ ...config, language: next })}
              onPush={() => void pushConfig(session, config, true, t)}
              onPull={() => void pullRemote(session, t, true)}
              onLogout={() => void logout()}
              onChangeConnection={() => {
                changeSession({ bootstrapped: false });
                setScreen('deck');
              }}
              onBack={() => setScreen('deck')}
            />
          )}
          {toast ? (
            <View pointerEvents="none" style={[styles.toast, { borderColor: theme.colors.glassBorder }]}>
              <Text style={[styles.toastText, { color: theme.colors.text }]}>{toast}</Text>
            </View>
          ) : null}
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

function cloneTheme(theme: DeckTheme): DeckTheme {
  return {
    ...theme,
    colors: { ...theme.colors },
    animations: { ...theme.animations },
    sound: { ...theme.sound },
  };
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#05060f' },
  splash: { color: '#c7d2fe', fontSize: 22, fontWeight: '700', letterSpacing: 1 },
  toast: {
    position: 'absolute',
    bottom: 26,
    alignSelf: 'center',
    maxWidth: '88%',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: 'rgba(12,14,34,0.92)',
  },
  toastText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
