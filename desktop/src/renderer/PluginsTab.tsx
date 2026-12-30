import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PLUGIN_CATEGORIES,
  parsePluginManifest,
  pickText,
  pluginPage,
  type DeckConfig,
  type Language,
  type PluginManifest,
} from '@softdeck/shared';
import type { DesktopSettingsView } from './bridge';
import type { T } from './text';

interface Props {
  config: DeckConfig;
  settings: DesktopSettingsView;
  saveSettings: (patch: Partial<DesktopSettingsView>) => Promise<DesktopSettingsView>;
  applyConfig: (next: DeckConfig) => void;
  lang: Language;
  t: T;
  showToast: (message: string) => void;
}

export function PluginsTab({ config, settings, saveSettings, applyConfig, lang, t, showToast }: Props) {
  const [store, setStore] = useState<PluginManifest[] | null>(null);
  const [storeFailed, setStoreFailed] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const base = settings.serverUrl.replace(/\/+$/, '');

  const loadStore = useCallback(() => {
    setStore(null);
    setStoreFailed(false);
    fetch(base + '/api/plugins')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('bad-response'))))
      .then((data: { plugins?: PluginManifest[] }) => setStore(Array.isArray(data.plugins) ? data.plugins : []))
      .catch(() => {
        setStore([]);
        setStoreFailed(true);
      });
  }, [base]);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const install = async (manifest: PluginManifest) => {
    const incomingThemes = manifest.themes ?? [];
    const themes = [...config.themes.filter((theme) => !incomingThemes.some((item) => item.id === theme.id)), ...incomingThemes];
    const page = pluginPage(manifest);
    const pages = page ? [...config.pages.filter((item) => item.id !== page.id), page] : config.pages;
    applyConfig({ ...config, themes, pages });
    const installed = [...new Set([...settings.installedPlugins, manifest.id])];
    await saveSettings({ installedPlugins: installed });
    showToast(t('install') + ' ✓ ' + manifest.name);
  };

  const installFromStore = async (id: string) => {
    try {
      const res = await fetch(base + '/api/plugins/' + encodeURIComponent(id));
      if (!res.ok) throw new Error('bad-response');
      const manifest = parsePluginManifest(await res.json());
      if (!manifest) throw new Error('bad-plugin');
      await install(manifest);
    } catch (error) {
      showToast(t('testFailed') + ': ' + (error instanceof Error ? error.message : 'error'));
    }
  };

  const installFromFile = async (file: File) => {
    try {
      const manifest = parsePluginManifest(JSON.parse(await file.text()));
      if (!manifest) throw new Error('bad-plugin');
      await install(manifest);
    } catch (error) {
      showToast(t('testFailed') + ': ' + (error instanceof Error ? error.message : 'error'));
    }
  };

  const remove = async (id: string) => {
    await saveSettings({ installedPlugins: settings.installedPlugins.filter((item) => item !== id) });
  };

  const categoryLabel = (manifest: PluginManifest) => {
    const found = PLUGIN_CATEGORIES.find((item) => item.value === manifest.category);
    return found ? pickText(lang, found.fa, found.en) : manifest.category;
  };

  return (
    <div className="two-col">
      <section className="panel">
        <div className="panel-head">
          <h3>{t('store')}</h3>
          <div className="row">
            <button className="btn small" onClick={loadStore}>
              {t('refresh')}
            </button>
            <button className="btn small primary" onClick={() => fileInput.current?.click()}>
              {t('fromFile')}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void installFromFile(file);
                event.target.value = '';
              }}
            />
          </div>
        </div>
        {store === null && <div className="empty-state">…</div>}
        {store !== null && storeFailed && <div className="empty-state">{t('storeEmpty')}</div>}
        {store !== null && !storeFailed && (
          <div className="card-list">
            {store.map((plugin) => {
              const installed = settings.installedPlugins.includes(plugin.id);
              return (
                <article className="plugin-card" key={plugin.id}>
                  <div className="plugin-emoji">{plugin.emoji || '🧩'}</div>
                  <div className="plugin-info">
                    <h4>
                      {plugin.name} <small>v{plugin.version}</small>
                    </h4>
                    <p className="muted">
                      {plugin.author} · {categoryLabel(plugin)}
                    </p>
                    <p>{plugin.description}</p>
                    <p className="muted">
                      {(plugin.buttons ?? []).length} {t('actions')} · {(plugin.themes ?? []).length} {t('themes')}
                    </p>
                  </div>
                  <button
                    className={'btn ' + (installed ? 'installed' : 'primary')}
                    disabled={installed}
                    onClick={() => void installFromStore(plugin.id)}
                  >
                    {installed ? '✓ ' + t('install') : t('install')}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h3>{t('installedPlugins')}</h3>
        </div>
        {settings.installedPlugins.length === 0 ? (
          <div className="empty-state">{t('noInstalled')}</div>
        ) : (
          <div className="card-list">
            {settings.installedPlugins.map((id) => {
              const pageId = 'plugin:' + id;
              const page = config.pages.find((item) => item.id === pageId);
              const themeIds = config.themes.map((theme) => theme.id).filter((themeId) => page?.id === pageId || true);
              void themeIds;
              return (
                <article className="plugin-card compact" key={id}>
                  <div className="plugin-emoji">{page ? '🧩' : '📦'}</div>
                  <div className="plugin-info">
                    <h4>{page ? page.name : id}</h4>
                    <p className="muted">
                      {page ? page.buttons.length + ' ' + t('actions') : id}
                    </p>
                  </div>
                  {!page && (
                    <button
                      className="btn small"
                      onClick={async () => {
                        try {
                          const res = await fetch(base + '/api/plugins/' + encodeURIComponent(id));
                          const manifest = parsePluginManifest(await res.json());
                          if (!manifest) throw new Error('bad-plugin');
                          const next = pluginPage(manifest);
                          if (next) applyConfig({ ...config, pages: [...config.pages, next] });
                        } catch {
                          showToast(t('testFailed'));
                        }
                      }}
                    >
                      {t('install')}
                    </button>
                  )}
                  <button className="btn small danger" onClick={() => void remove(id)}>
                    {t('uninstall')}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
