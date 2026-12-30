import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_SERVER_URL, type DeckTheme, type Language } from '@softdeck/shared';
import { Btn, Field, Input, rowDir, textAlign } from '../components/Controls';
import { Glass } from '../components/Glass';
import { api } from '../lib/sync';
import { saveSession, type Session } from '../lib/storage';
import type { T } from '../text';
import { hexAlpha } from '../theme';
import logoIcon from '../../assets/icon.png';

interface Props {
  session: Session;
  theme: DeckTheme;
  lang: Language;
  t: T;
  onSession: (next: Session) => void;
}

export function ConnectScreen({ session, theme, lang, t, onSession }: Props) {
  const [mode, setMode] = useState<'relay' | 'hub'>(session.mode);
  const [serverUrl, setServerUrl] = useState(session.serverUrl || DEFAULT_SERVER_URL);
  const [hubUrl, setHubUrl] = useState(session.hubUrl);
  const [hubToken, setHubToken] = useState(session.hubToken);
  const [deviceName, setDeviceName] = useState(session.deviceName);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();

  // Edge-to-edge Android does not resize the window for the keyboard,
  // so move the form up by the keyboard height and scroll the focused field into view.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => setKeyboardHeight(event.endCoordinates?.height ?? 0));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollToField = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 260);
  };

  useEffect(() => {
    if (keyboardHeight > 0) {
      const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
      return () => clearTimeout(timer);
    }
  }, [keyboardHeight]);

  const bottomPad = Math.max(0, keyboardHeight - insets.bottom);

  const finish = (patch: Partial<Session>) => {
    const next: Session = {
      ...session,
      mode,
      serverUrl: serverUrl.trim().replace(/\/+$/, ''),
      hubUrl: hubUrl.trim(),
      hubToken: hubToken.trim(),
      deviceName: deviceName.trim() || session.deviceName,
      bootstrapped: true,
      ...patch,
    };
    void saveSession(next);
    onSession(next);
  };

  const auth = async () => {
    setError('');
    if (!serverUrl.trim() || !email.trim() || password.length < 8) {
      setError(t('fillFields'));
      return;
    }
    setBusy('auth');
    try {
      const result =
        authMode === 'login'
          ? await api.login(serverUrl, email.trim(), password)
          : await api.register(serverUrl, email.trim(), password, name.trim());
      const nextDeviceName = (authMode === 'register' && name.trim()) || deviceName.trim() || session.deviceName;
      finish({ token: result.token, user: result.user, deviceName: nextDeviceName });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    }
    setBusy('');
  };

  const connectHub = () => {
    setError('');
    if (!hubUrl.trim() || !hubToken.trim()) {
      setError(t('fillFields'));
      return;
    }
    finish({ mode: 'hub', token: '' });
  };

  const continueRelay = () => {
    if (!serverUrl.trim() || !session.token) return;
    finish({ mode: 'relay' });
  };

  const align = { textAlign: textAlign(lang), writingDirection: lang === 'fa' ? ('rtl' as const) : ('ltr' as const) };

  return (
    <View style={[styles.flex, { paddingBottom: bottomPad }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.brand, { flexDirection: rowDir(lang) }]}>
          <Image source={logoIcon} style={[styles.logo, { shadowColor: theme.colors.accent }]} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: theme.colors.text }, align]}>SoftDeck</Text>
            <Text style={[styles.subtitle, { color: theme.colors.muted }, align]}>{t('tagline')}</Text>
          </View>
        </View>

        <Glass theme={theme}>
          <Text style={[styles.h2, { color: theme.colors.text }, align]}>{t('connectTitle')}</Text>
          <View style={[styles.seg, { borderColor: theme.colors.glassBorder, flexDirection: rowDir(lang) }]}>
            {(['relay', 'hub'] as const).map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => {
                  setMode(item);
                  setError('');
                }}
                style={[
                  styles.segBtn,
                  mode === item && { backgroundColor: hexAlpha(theme.colors.accent, 0.28), borderColor: theme.colors.accent },
                ]}
              >
                <Text style={[styles.segText, { color: mode === item ? theme.colors.text : theme.colors.muted }]}>
                  {t(item === 'relay' ? 'modeRelay' : 'modeHub')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Field label={t('deviceName')} theme={theme}>
            <Input value={deviceName} onChangeText={setDeviceName} placeholder={t('deviceName')} theme={theme} lang={lang} />
          </Field>

          {mode === 'relay' ? (
            <>
              <Field label={t('serverUrl')} theme={theme}>
                <Input value={serverUrl} onChangeText={setServerUrl} placeholder={DEFAULT_SERVER_URL} theme={theme} lang={lang} onFocus={scrollToField} />
              </Field>
              <Text style={[styles.hint, { color: theme.colors.muted }, align]}>{t('relayHint')}</Text>

              {session.token ? (
                <Btn label={t('continueAs') + (session.user ? ' · ' + session.user.name : '')} onPress={continueRelay} theme={theme} primary />
              ) : null}

              <View style={[styles.seg, { borderColor: theme.colors.glassBorder, flexDirection: rowDir(lang), marginTop: session.token ? 12 : 4 }]}>
                {(['login', 'register'] as const).map((item) => (
                  <TouchableOpacity
                    key={item}
                    onPress={() => setAuthMode(item)}
                    style={[styles.segBtn, authMode === item && { backgroundColor: hexAlpha(theme.colors.accent, 0.28), borderColor: theme.colors.accent }]}
                  >
                    <Text style={[styles.segText, { color: authMode === item ? theme.colors.text : theme.colors.muted }]}>
                      {t(item)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {authMode === 'register' && (
                <Field label={t('name')} theme={theme}>
                  <Input value={name} onChangeText={setName} placeholder={t('name')} theme={theme} lang={lang} autoCapitalize="sentences" onFocus={scrollToField} />
                </Field>
              )}
              <Field label={t('email')} theme={theme}>
                <Input value={email} onChangeText={setEmail} placeholder="you@example.com" theme={theme} lang={lang} keyboard="email-address" onFocus={scrollToField} />
              </Field>
              <Field label={t('password')} theme={theme}>
                <Input value={password} onChangeText={setPassword} placeholder="••••••••" theme={theme} lang={lang} secure onFocus={scrollToField} />
              </Field>
              <Btn label={authMode === 'login' ? t('login') : t('register')} onPress={() => void auth()} theme={theme} primary disabled={busy === 'auth'} />
            </>
          ) : (
            <>
              <Field label={t('hubUrl')} theme={theme}>
                <Input value={hubUrl} onChangeText={setHubUrl} placeholder="192.168.1.10:47615" theme={theme} lang={lang} onFocus={scrollToField} />
              </Field>
              <Field label={t('hubToken')} theme={theme}>
                <Input value={hubToken} onChangeText={setHubToken} placeholder="pairing token" theme={theme} lang={lang} onFocus={scrollToField} />
              </Field>
              <Text style={[styles.hint, { color: theme.colors.muted }, align]}>{t('hubHint')}</Text>
              <Btn label={t('connect')} onPress={connectHub} theme={theme} primary />
            </>
          )}

          {error ? <Text style={[styles.error, { color: theme.colors.danger ?? '#ff4d6d' }, align]}>{error}</Text> : null}
        </Glass>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: 20, paddingTop: 48, gap: 18 },
  brand: { alignItems: 'center', gap: 12, marginBottom: 6 },
  logo: {
    width: 46,
    height: 46,
    borderRadius: 14,
    shadowOpacity: 0.6,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: 0.4 },
  subtitle: { fontSize: 12.5 },
  h2: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  seg: { borderWidth: 1, borderRadius: 14, padding: 3, gap: 4, marginBottom: 12 },
  segBtn: { flex: 1, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 11, borderWidth: 1, borderColor: 'transparent', alignItems: 'center' },
  segText: { fontSize: 12.5, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 19, marginBottom: 12 },
  error: { fontSize: 13, marginTop: 10, fontWeight: '600' },
});
