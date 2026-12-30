import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('softdeck', {
  getState: () => ipcRenderer.invoke('softdeck:getState'),
  saveSettings: (patch: unknown) => ipcRenderer.invoke('softdeck:saveSettings', patch),
  setConfig: (config: unknown) => ipcRenderer.invoke('softdeck:setConfig', config),
  setInstalledPlugins: (ids: unknown) => ipcRenderer.invoke('softdeck:setInstalledPlugins', ids),
  testObs: () => ipcRenderer.invoke('softdeck:testObs'),
  testAction: (action: unknown) => ipcRenderer.invoke('softdeck:testAction', action),
  listApps: () => ipcRenderer.invoke('softdeck:listApps'),
  pickApp: () => ipcRenderer.invoke('softdeck:pickApp'),
  appIcon: (path: unknown) => ipcRenderer.invoke('softdeck:appIcon', path),
  exportConfig: () => ipcRenderer.invoke('softdeck:exportConfig'),
  importConfig: () => ipcRenderer.invoke('softdeck:importConfig'),
  onStatus: (callback: (status: unknown) => void) => {
    ipcRenderer.on('softdeck:status', (_event, status) => callback(status));
  },
  onConfigUpdated: (callback: () => void) => {
    ipcRenderer.on('softdeck:config-updated', () => callback());
  },
});
