import { useState } from 'react';
import type { Language } from '@softdeck/shared';
import type { DesktopSettingsView } from './bridge';
import { Logo } from './Logo';
import type { T } from './text';

interface Props {
  settings: DesktopSettingsView;
  lang: Language;
  t: T;
  saveSettings: (patch: Partial<DesktopSettingsView>) => Promise<DesktopSettingsView>;
  onLanguage: (lang: Language) => void;
}

export function LoginScreen({ settings, lang, t, saveSettings, onLanguage }: Props) {
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    const base = serverUrl.trim().replace(/\/+$/, '');
    if (!base || !email.trim() || password.length < 8) {
      setError(
        lang === 'fa'
          ? 'آدرس سرور، ایمیل و گذرواژه (حداقل ۸ نویسه) را کامل کنید.'
          : 'Fill in server address, email and password (at least 8 characters).',
      );
      return;
    }
    setBusy('auth');
    try {
      const res = await fetch(base + '/api/auth/' + (mode === 'login' ? 'login' : 'register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'login' ? { email: email.trim(), password } : { email: email.trim(), password, name: name.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data.error || 'auth-failed'));
      await saveSettings({ serverUrl: base, token: String(data.token), user: data.user });
      setPassword('');
    } catch (err) {
      setError(t('testFailed') + ': ' + (err instanceof Error ? err.message : 'error'));
    }
    setBusy('');
  };

  return (
    <div className="login-screen">
      <div className="panel login-card">
        <div className="login-top">
          <div className="login-brand">
            <span className="logo">
              <Logo />
            </span>
            <div>
              <strong>SoftDeck</strong>
              <small>{t('tagline')}</small>
            </div>
          </div>
          <div className="seg login-lang">
            <button className={'seg-btn' + (lang === 'fa' ? ' active' : '')} onClick={() => onLanguage('fa')}>
              فارسی
            </button>
            <button className={'seg-btn' + (lang === 'en' ? ' active' : '')} onClick={() => onLanguage('en')}>
              English
            </button>
          </div>
        </div>
        <h2>{t('loginTitle')}</h2>
        <p className="muted small-note">{t('loginHint')}</p>

        <div className="field">
          <label>{t('serverUrl')}</label>
          <input dir="ltr" className="mono" value={serverUrl} onChange={(event) => setServerUrl(event.target.value)} placeholder="http://127.0.0.1:4780" />
        </div>

        <div className="seg">
          <button className={'seg-btn' + (mode === 'login' ? ' active' : '')} onClick={() => setMode('login')}>
            {t('login')}
          </button>
          <button className={'seg-btn' + (mode === 'register' ? ' active' : '')} onClick={() => setMode('register')}>
            {t('register')}
          </button>
        </div>

        {mode === 'register' && (
          <div className="field">
            <label>{t('name')}</label>
            <input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
          </div>
        )}
        <div className="field">
          <label>{t('email')}</label>
          <input dir="ltr" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoFocus={mode === 'login'} />
        </div>
        <div className="field">
          <label>{t('password')}</label>
          <input
            dir="ltr"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && void submit()}
          />
        </div>
        <button className="btn primary full" disabled={busy === 'auth'} onClick={() => void submit()}>
          {mode === 'login' ? t('login') : t('register')}
        </button>
        {error && <p className="login-error">{error}</p>}
      </div>
    </div>
  );
}
