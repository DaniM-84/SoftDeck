import type { DeckConfig, DeviceInfo, UserInfo } from '@softdeck/shared';

export interface DesktopSettingsView {
  serverUrl: string;
  token: string;
  user: UserInfo | null;
  deviceId: string;
  deviceName: string;
  config: DeckConfig;
  installedPlugins: string[];
  obs: { host: string; port: number; password: string };
  defaultCwd: string;
  hub: { enabled: boolean; port: number; lan: boolean; token: string };
}

export interface NodeStatusView {
  relay: 'connecting' | 'connected' | 'offline';
  relayError?: string;
  hubRunning: boolean;
  hubPort: number;
  hubToken: string;
  hubHost: string;
  phones: number;
  devices: DeviceInfo[];
}

export interface StateView {
  settings: DesktopSettingsView;
  status: NodeStatusView;
  platform: string;
  version: string;
  appPath: string;
}

export interface ActionResultView {
  ok: boolean;
  error?: string;
  detail?: string;
}

export interface InstalledAppView {
  name: string;
  path: string;
  args?: string;
  icon?: string;
}

export interface PickedAppView {
  name: string;
  path: string;
  icon?: string;
}

export interface AppsListView {
  ok: boolean;
  apps: InstalledAppView[];
  error?: string;
}

export interface AppIconView {
  ok: boolean;
  icon: string;
  error?: string;
}

export interface BackupResultView {
  ok: boolean;
  canceled?: boolean;
  path?: string;
  error?: string;
}

export interface SoftBridge {
  getState(): Promise<StateView>;
  saveSettings(patch: Partial<DesktopSettingsView>): Promise<{ settings: DesktopSettingsView; status: NodeStatusView }>;
  setConfig(config: DeckConfig): Promise<DesktopSettingsView>;
  setInstalledPlugins(ids: string[]): Promise<DesktopSettingsView>;
  testObs(): Promise<ActionResultView>;
  testAction(action: unknown): Promise<ActionResultView>;
  listApps(): Promise<AppsListView>;
  pickApp(): Promise<PickedAppView | null>;
  appIcon(path: string): Promise<AppIconView>;
  exportConfig(): Promise<BackupResultView>;
  importConfig(): Promise<BackupResultView>;
  onStatus(callback: (status: NodeStatusView) => void): void;
  onConfigUpdated(callback: () => void): void;
}

declare global {
  interface Window {
    softdeck: SoftBridge;
  }
}

export const bridge: SoftBridge = window.softdeck;
