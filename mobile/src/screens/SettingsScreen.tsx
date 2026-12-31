import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { APP_VERSION, type DeckConfig, type DeckTheme, type Language } from '@softdeck/shared';
import { Btn, Pill, rowDir, textAlign } from '../components/Controls';
import { Glass } from '../components/Glass';
import type { LinkStatus } from '../lib/link';
import type { Session } from '../lib/storage';
import type { T } from '../text';
import { hexAlpha } from '../theme';

interface Props {
  session: Session;
  config: DeckConfig;
  theme: DeckTheme;
  lang: Language;
  t: T;
  status: LinkStatus;
  onConfig: (next: DeckConfig) => void;
  onLanguage: (lang: Language) => void;
  onPush: () => void;
  onPull: () => void;
  onLogout: () => void;
  onChangeConnection: () => void;
  onBack: () => void;
}

export function SettingsScreen({
  session,
  config,
  theme,
  lang,
  t,
  status,
  onConfig,
  onLanguage,
  onPush,
  onPull,
  onLogout,
  onChangeConnection,
  onBack,
}: Props) {
  const align = { textAlign: textAlign(lang), writingDirection: lang === 'fa' ? ('rtl' as const) : ('ltr' as const) };
  const tone = status.state === 'connected' ? (status.desktopOnline ? 'ok' : 'warn') : 'bad';
  const statusLabel = status.state !== 'connected' ? t('offline') : status.desktopOnline ? t('online') : t('waiting');
  const hasAccount = session.mode === 'relay' && !!session.token;
  const [updateState, setUpdateState] = useState('');
  const [updateVersion, setUpdateVersion] = useState('');

  const checkUpdate = async () => {
    setUpdateState('checking');
    setUpdateVersion('');
    try {
      const res = await fetch(session.serverUrl.trim().replace(/\/+$/, '') + '/api/health');
      if (!res.ok) throw new Error('bad-status');
      const data = (await res.json().catch(() => ({}))) as { version?: unknown };
      const latest = typeof data.version === 'string' ? data.version : '';
      if (latest && latest !== APP_VERSION) {
        setUpdateVersion(latest);
        setUpdateState('newer');
      } else {
        setUpdateState('latest');
      }
    } catch {
      setUpdateState('failed');
    }
  };

  const toggleRow = (label: string, value: boolean, onChange: (next: boolean) => void) => (
    <View style={[styles.row, { flexDirection: rowDir(lang) }]}>
      <Text style={[styles.rowLabel, { color: theme.colors.text }, align]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: 'rgba(255,255,255,0.14)', true: hexAlpha(theme.colors.accent, 0.65) }}
        thumbColor={value ? theme.colors.accent : '#c7cbe0'}
      />
    </View>
  );

  return (
    <View style={styles.flex}>
      <View style={[styles.top, { flexDirection: rowDir(lang) }]}>
        <Btn label="←" onPress={onBack} theme={theme} small />
        <Text style={[styles.h1, { color: theme.colors.text }, align]}>{t('settings')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Glass theme={theme}>
          <View style={[styles.row, { flexDirection: rowDir(lang) }]}>
            <Text style={[styles.rowLabel, { color: theme.colors.text }, align]}>{t('mode')}</Text>
            <Pill label={statusLabel} theme={theme} tone={tone} />
          </View>
          <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
            {t('mode')}: {t(session.mode === 'relay' ? 'modeRelay' : 'modeHub')}
          </Text>
          <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
            {t('account')}: {hasAccount && session.user ? session.user.email : t('notLoggedIn')}
          </Text>
          <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
            {t('deviceName')}: {session.deviceName}
          </Text>
        </Glass>

        {hasAccount && (
          <Glass theme={theme}>
            <Text style={[styles.h2, { color: theme.colors.text }, align]}>{t('sync')}</Text>
            <View style={[styles.btnRow, { flexDirection: rowDir(lang) }]}>
              <Btn label={t('push')} onPress={onPush} theme={theme} primary style={styles.flex} />
              <Btn label={t('pull')} onPress={onPull} theme={theme} style={styles.flex} />
            </View>
          </Glass>
        )}

        <Glass theme={theme}>
          <Text style={[styles.h2, { color: theme.colors.text }, align]}>{t('language')}</Text>
          <View style={[styles.btnRow, { flexDirection: rowDir(lang) }]}>
            {(['fa', 'en'] as const).map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => onLanguage(item)}
                style={[
                  styles.langBtn,
                  {
                    flex: 1,
                    borderColor: lang === item ? theme.colors.accent : theme.colors.glassBorder,
                    backgroundColor: lang === item ? hexAlpha(theme.colors.accent, 0.24) : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.langText, { color: lang === item ? theme.colors.text : theme.colors.muted }]}>
                  {item === 'fa' ? 'فارسی' : 'English'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {toggleRow(t('sound'), config.sound, (next) => onConfig({ ...config, sound: next }))}
          {toggleRow(t('haptics'), config.haptics, (next) => onConfig({ ...config, haptics: next }))}
        </Glass>

        <Glass theme={theme}>
          <Text style={[styles.h2, { color: theme.colors.text }, align]}>{t('sectionUpdate')}</Text>
          <Text style={[styles.muted, { color: theme.colors.muted }, align]}>{t('updateHint')}</Text>
          <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
            {t('version')}: {APP_VERSION}
          </Text>
          <View style={[styles.btnRow, { flexDirection: rowDir(lang) }]}>
            <Btn
              label={updateState === 'checking' ? t('updateChecking') : t('updateCheck')}
              disabled={updateState === 'checking'}
              onPress={() => void checkUpdate()}
              theme={theme}
              primary
              style={styles.flex}
            />
          </View>
          {updateState === 'latest' && (
            <Text style={[styles.muted, { color: theme.colors.muted }, align]}>{t('updateLatest')}</Text>
          )}
          {updateState === 'newer' && (
            <Text style={[styles.muted, { color: theme.colors.muted }, align]}>
              {t('updateNewer')} {updateVersion}
            </Text>
          )}
          {updateState === 'failed' && (
            <Text style={[styles.muted, { color: theme.colors.muted }, align]}>{t('updateFailed')}</Text>
          )}
        </Glass>

        <Glass theme={theme}>
          <View style={[styles.btnRow, { flexDirection: rowDir(lang) }]}>
            {hasAccount && <Btn label={t('logout')} onPress={onLogout} theme={theme} danger style={styles.flex} />}
            <Btn label={t('changeConnection')} onPress={onChangeConnection} theme={theme} style={styles.flex} />
          </View>
        </Glass>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  h1: { flex: 1, fontSize: 20, fontWeight: '700' },
  scroll: { padding: 16, paddingBottom: 30, gap: 12 },
  h2: { fontSize: 14, fontWeight: '700', marginBottom: 8 },
  row: { alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7, gap: 10 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  muted: { fontSize: 12.5, lineHeight: 20, marginTop: 2 },
  btnRow: { gap: 8, marginTop: 6 },
  langBtn: { borderWidth: 1, borderRadius: 12, paddingVertical: 9, alignItems: 'center', marginBottom: 6 },
  langText: { fontSize: 13.5, fontWeight: '700' },
});
