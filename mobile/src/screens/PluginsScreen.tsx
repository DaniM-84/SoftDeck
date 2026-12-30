import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile } from 'expo-file-system';
import {
  PLUGIN_CATEGORIES,
  parsePluginManifest,
  pickText,
  type DeckTheme,
  type Language,
  type PluginManifest,
} from '@softdeck/shared';
import { Btn, rowDir, textAlign } from '../components/Controls';
import { Glass } from '../components/Glass';
import { api } from '../lib/sync';
import type { Session } from '../lib/storage';
import type { T, StrKey } from '../text';
import type { LinkStatus } from '../lib/link';

interface Props {
  session: Session;
  installed: PluginManifest[];
  theme: DeckTheme;
  lang: Language;
  t: T;
  status: LinkStatus;
  onInstall: (manifest: PluginManifest) => void;
  onUninstall: (id: string) => void;
  onBack: () => void;
  showToast: (message: string) => void;
}

export function PluginsScreen({ session, installed, theme, lang, t, status, onInstall, onUninstall, onBack, showToast }: Props) {
  const [store, setStore] = useState<PluginManifest[] | null>(null);
  const [storeFailed, setStoreFailed] = useState(false);
  const [busyId, setBusyId] = useState('');
  const relayReady = session.mode === 'relay' && !!session.serverUrl;
  const align = { textAlign: textAlign(lang), writingDirection: lang === 'fa' ? ('rtl' as const) : ('ltr' as const) };

  const loadStore = useCallback(() => {
    if (!relayReady) {
      setStore([]);
      setStoreFailed(true);
      return;
    }
    setStore(null);
    setStoreFailed(false);
    api
      .plugins(session.serverUrl)
      .then((data) => setStore(Array.isArray(data.plugins) ? data.plugins : []))
      .catch(() => {
        setStore([]);
        setStoreFailed(true);
      });
  }, [relayReady, session.serverUrl]);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const installFromStore = async (id: string) => {
    setBusyId(id);
    try {
      const fresh = await api.plugin(session.serverUrl, id);
      const manifest = parsePluginManifest(fresh);
      if (!manifest) throw new Error('bad-plugin');
      onInstall(manifest);
    } catch (error) {
      showToast(t('failed') + ': ' + (error instanceof Error ? error.message : 'error'));
    }
    setBusyId('');
  };

  const installFromFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const text = asset.file ? await asset.file.text() : await new FsFile(asset.uri).text();
      const manifest = parsePluginManifest(JSON.parse(text));
      if (!manifest) throw new Error('bad-plugin');
      onInstall(manifest);
    } catch (error) {
      showToast(t('invalidPlugin') + ' (' + (error instanceof Error ? error.message.slice(0, 40) : 'error') + ')');
    }
  };

  const categoryLabel = (manifest: PluginManifest) => {
    const found = PLUGIN_CATEGORIES.find((item) => item.value === manifest.category);
    return found ? pickText(lang, found.fa, found.en) : manifest.category;
  };

  return (
    <View style={styles.flex}>
      <View style={[styles.top, { flexDirection: rowDir(lang) }]}>
        <Btn label="←" onPress={onBack} theme={theme} small />
        <Text style={[styles.h1, { color: theme.colors.text }, align]}>{t('plugins')}</Text>
        <Btn label={t('fromFile')} onPress={() => void installFromFile()} theme={theme} small primary />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {installed.length > 0 && (
          <>
            <Text style={[styles.section, { color: theme.colors.muted }, align]}>{t('installed')}</Text>
            {installed.map((manifest) => (
              <Glass key={manifest.id} theme={theme} style={styles.card}>
                <View style={[styles.cardRow, { flexDirection: rowDir(lang) }]}>
                  <Text style={styles.emoji}>{manifest.emoji || '🧩'}</Text>
                  <View style={styles.flex}>
                    <Text style={[styles.name, { color: theme.colors.text }, align]}>
                      {manifest.name} <Text style={[styles.muted, { color: theme.colors.muted }]}>v{manifest.version}</Text>
                    </Text>
                    <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
                      {(manifest.buttons ?? []).length} {t('deck')} · {(manifest.themes ?? []).length} {t('themes')}
                    </Text>
                  </View>
                  <Btn label={t('uninstall')} onPress={() => onUninstall(manifest.id)} theme={theme} small danger />
                </View>
              </Glass>
            ))}
          </>
        )}

        <Text style={[styles.section, { color: theme.colors.muted }, align]}>{t('store')}</Text>
        {!relayReady ? (
          <Glass theme={theme}>
            <Text style={[styles.muted, { color: theme.colors.muted }, align]}>{t('hubNoStore')}</Text>
          </Glass>
        ) : store === null ? (
          <Text style={[styles.muted, { color: theme.colors.muted }, align]}>…</Text>
        ) : storeFailed && store.length === 0 ? (
          <Glass theme={theme}>
            <Text style={[styles.muted, { color: theme.colors.muted }, align]}>{t('noStore')}</Text>
            {status.state === 'connected' && (
              <View style={{ marginTop: 10 }}>
                <Btn label={t('store')} onPress={loadStore} theme={theme} small />
              </View>
            )}
          </Glass>
        ) : (
          store.map((manifest) => {
            const isInstalled = installed.some((item) => item.id === manifest.id);
            return (
              <Glass key={manifest.id} theme={theme} style={styles.card}>
                <View style={[styles.cardRow, { flexDirection: rowDir(lang) }]}>
                  <Text style={styles.emoji}>{manifest.emoji || '🧩'}</Text>
                  <View style={styles.flex}>
                    <Text style={[styles.name, { color: theme.colors.text }, align]}>
                      {manifest.name} <Text style={[styles.muted, { color: theme.colors.muted }]}>v{manifest.version}</Text>
                    </Text>
                    <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
                      {manifest.author} · {categoryLabel(manifest)}
                    </Text>
                    <Text style={[styles.desc, { color: theme.colors.text }, align]}>{manifest.description}</Text>
                    <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
                      {(manifest.buttons ?? []).length} {t('deck')} · {(manifest.themes ?? []).length} {t('themes')}
                    </Text>
                  </View>
                  <Btn
                    label={isInstalled ? '✓ ' + t('install') : t('install')}
                    onPress={() => void installFromStore(manifest.id)}
                    theme={theme}
                    small
                    primary={!isInstalled}
                    disabled={isInstalled || busyId === manifest.id}
                  />
                </View>
              </Glass>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  h1: { flex: 1, fontSize: 20, fontWeight: '700' },
  scroll: { padding: 16, paddingBottom: 30, gap: 10 },
  section: { fontSize: 12, fontWeight: '700', marginTop: 6, letterSpacing: 0.4 },
  card: { padding: 13 },
  cardRow: { alignItems: 'center', gap: 10 },
  emoji: { fontSize: 26 },
  name: { fontSize: 15, fontWeight: '700' },
  desc: { fontSize: 12.5, lineHeight: 19, marginVertical: 3 },
  muted: { fontSize: 12, lineHeight: 18 },
});
