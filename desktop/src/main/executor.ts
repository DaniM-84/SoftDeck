import type { Action, ObsAction } from '@softdeck/shared';

export interface RunResult {
  ok: boolean;
  error?: string;
  detail?: string;
}

export interface ObsRequester {
  request(type: string, data?: Record<string, unknown>): Promise<unknown>;
}

export interface ExecutorDeps {
  /** Runs the PowerShell helper on Windows: key combos, media keys or mic mute. */
  agent(kind: 'keys' | 'media' | 'mic' | 'launch', value: string): Promise<void>;
  command(command: string, opts: { cwd: string; shell: 'cmd' | 'powershell' }): Promise<void>;
  /** Opens a Windows program by its full path. */
  launch(appPath: string, args?: string): Promise<void>;
  obs: ObsRequester;
  defaultCwd: string;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || 'error';
  return String(error);
}

/** Translate a SoftDeck OBS action to an obs-websocket v5 request. */
export function obsRequestFor(
  action: ObsAction,
): { type: string; data: Record<string, unknown> } | { error: string } {
  const target = action.target ?? '';
  const needsTarget = ['scene', 'source-toggle', 'source-mute', 'source-unmute'].includes(action.command);
  if (needsTarget && !target) return { error: 'obs-target-missing' };
  switch (action.command) {
    case 'stream-toggle':
      return { type: 'ToggleStream', data: {} };
    case 'stream-start':
      return { type: 'StartStream', data: {} };
    case 'stream-stop':
      return { type: 'StopStream', data: {} };
    case 'record-toggle':
      return { type: 'ToggleRecord', data: {} };
    case 'record-start':
      return { type: 'StartRecord', data: {} };
    case 'record-stop':
      return { type: 'StopRecord', data: {} };
    case 'scene':
      return { type: 'SetCurrentProgramScene', data: { sceneName: target } };
    case 'source-toggle':
      return { type: 'ToggleInputMute', data: { inputName: target } };
    case 'source-mute':
      return { type: 'SetInputMute', data: { inputName: target, inputMute: true } };
    case 'source-unmute':
      return { type: 'SetInputMute', data: { inputName: target, inputMute: false } };
  }
}

export async function executeAction(action: Action, deps: ExecutorDeps): Promise<RunResult> {
  try {
    switch (action.type) {
      case 'shortcut':
        await deps.agent('keys', action.keys);
        return { ok: true, detail: 'sent' };
      case 'command':
        await deps.command(action.command, { cwd: action.cwd || deps.defaultCwd, shell: action.shell ?? 'cmd' });
        return { ok: true, detail: 'started' };
      case 'media':
        await deps.agent('media', action.command);
        return { ok: true, detail: 'sent' };
      case 'mic':
        await deps.agent('mic', action.command);
        return { ok: true, detail: 'done' };
      case 'obs': {
        const request = obsRequestFor(action);
        if ('error' in request) return { ok: false, error: request.error };
        await deps.obs.request(request.type, request.data);
        return { ok: true, detail: 'sent' };
      }
      case 'app':
        await deps.launch(action.path, action.args);
        return { ok: true, detail: 'opened' };
    }
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
