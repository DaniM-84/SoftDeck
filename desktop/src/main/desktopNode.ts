import { DEFAULT_SERVER_PORT, wsUrl, type Action, type DeviceInfo } from '@softdeck/shared';
import { RelayClient, type LinkStatus } from './relayClient';
import { LocalHub } from './hub';
import type { RunResult } from './executor';
import type { DesktopSettings } from './settings';

export interface NodeStatus {
  relay: LinkStatus;
  relayError?: string;
  hubRunning: boolean;
  hubPort: number;
  hubToken: string;
  hubHost: string;
  phones: number;
  devices: DeviceInfo[];
}

export interface DesktopNodeOptions {
  execute(action: Action): Promise<RunResult>;
  onConfigUpdated?(): void;
  onStatus?(status: NodeStatus): void;
}

/** Wires the relay link and the optional local hub to the action executor. */
export class DesktopNode {
  status: NodeStatus = {
    relay: 'offline',
    hubRunning: false,
    hubPort: 0,
    hubToken: '',
    hubHost: '127.0.0.1',
    phones: 0,
    devices: [],
  };
  private relay: RelayClient | null = null;
  private hub: LocalHub | null = null;
  private signature = '';

  constructor(private readonly opts: DesktopNodeOptions) {}

  private emit(): void {
    this.opts.onStatus?.({ ...this.status, devices: [...this.status.devices] });
  }

  async apply(settings: DesktopSettings): Promise<void> {
    const signature = JSON.stringify([settings.serverUrl, settings.token, settings.deviceId, settings.deviceName, settings.hub]);
    if (signature === this.signature) return;
    this.signature = signature;
    await this.stopLinks();

    const hubSettings = settings.hub;
    if (hubSettings.enabled) {
      const hub = new LocalHub({
        port: hubSettings.port,
        host: hubSettings.lan ? '0.0.0.0' : '127.0.0.1',
        token: hubSettings.token,
        deviceId: settings.deviceId,
        deviceName: settings.deviceName,
        onRun: (action) => this.opts.execute(action),
        onPhones: (count) => {
          this.status.phones = count;
          this.emit();
        },
        onError: (message) => console.error('[hub]', message),
      });
      try {
        const boundPort = await hub.start();
        this.hub = hub;
        this.status.hubRunning = true;
        this.status.hubPort = boundPort;
        this.status.hubHost = hubSettings.lan ? '0.0.0.0' : '127.0.0.1';
      } catch (error) {
        console.error('[hub] failed to start:', error);
        this.status.hubRunning = false;
        this.status.hubPort = 0;
      }
    } else {
      this.status.hubRunning = false;
      this.status.hubPort = 0;
    }
    this.status.hubToken = hubSettings.token;

    if (settings.token) {
      const relay = new RelayClient({
        url: wsUrl(settings.serverUrl || `http://127.0.0.1:${DEFAULT_SERVER_PORT}`, '/ws', {
          token: settings.token,
          role: 'desktop',
          deviceId: settings.deviceId,
          name: settings.deviceName,
        }),
        onRun: (action) => this.opts.execute(action),
        onConfigUpdated: () => this.opts.onConfigUpdated?.(),
        onStatus: (status, error) => {
          this.status.relay = status;
          this.status.relayError = error;
          this.emit();
        },
        onPeers: (devices) => {
          this.status.devices = devices;
          this.emit();
        },
      });
      this.relay = relay;
      relay.start();
    } else {
      this.status.relay = 'offline';
      this.status.relayError = undefined;
    }
    this.emit();
  }

  notifyConfigUpdated(): void {
    this.relay?.notifyConfigUpdated();
  }

  private async stopLinks(): Promise<void> {
    this.relay?.stop();
    this.relay = null;
    if (this.hub) {
      await this.hub.stop();
      this.hub = null;
    }
    this.status.phones = 0;
    this.status.hubRunning = false;
    this.status.hubPort = 0;
    this.status.hubHost = '127.0.0.1';
    this.status.devices = [];
  }

  async stop(): Promise<void> {
    this.signature = '';
    await this.stopLinks();
    this.status.relay = 'offline';
    this.emit();
  }
}
