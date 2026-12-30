import { spawn } from 'node:child_process';

/** Arguments for the PowerShell helper script (pure function for tests). */
export function agentArgs(scriptPath: string, kind: 'keys' | 'media' | 'mic' | 'launch', value: string): string[] {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Kind', kind, '-Value', value];
}

export function createAgent(scriptPath: string): (kind: 'keys' | 'media' | 'mic' | 'launch', value: string) => Promise<void> {
  return (kind, value) =>
    new Promise<void>((resolve, reject) => {
      if (process.platform !== 'win32') {
        reject(new Error('windows-only'));
        return;
      }
      const child = spawn('powershell.exe', agentArgs(scriptPath, kind, value), { windowsHide: true });
      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 4000) stderr += String(chunk);
      });
      child.once('error', (error) => reject(error));
      child.once('close', (code) => {
        if (code === 0) resolve();
        else {
          const first = stderr.trim().split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
          reject(new Error(first.slice(0, 200) || 'powershell-failed'));
        }
      });
    });
}

/** Arguments for the PowerShell helper script when it opens a program. */
export function launchArgs(scriptPath: string, appPath: string, args = ''): string[] {
  const list = [...agentArgs(scriptPath, 'launch', appPath)];
  if (args.trim()) list.push('-Extra', args.trim());
  return list;
}

export function createLauncher(scriptPath: string): (appPath: string, args?: string) => Promise<void> {
  return (appPath, args) =>
    new Promise<void>((resolve, reject) => {
      if (process.platform !== 'win32') {
        reject(new Error('windows-only'));
        return;
      }
      const child = spawn('powershell.exe', launchArgs(scriptPath, appPath, args), { windowsHide: true });
      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 4000) stderr += String(chunk);
      });
      child.once('error', (error) => reject(error));
      child.once('close', (code) => {
        if (code === 0) resolve();
        else {
          const first = stderr.trim().split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
          reject(new Error(first.slice(0, 200) || 'launch-failed'));
        }
      });
    });
}

export function createCommandRunner(): (
  command: string,
  opts: { cwd: string; shell: 'cmd' | 'powershell' },
) => Promise<void> {
  return (command, opts) =>
    new Promise<void>((resolve, reject) => {
      if (process.platform !== 'win32') {
        reject(new Error('windows-only'));
        return;
      }
      const file = opts.shell === 'powershell' ? 'powershell.exe' : 'cmd.exe';
      const args = opts.shell === 'powershell' ? ['-NoProfile', '-Command', command] : ['/d', '/s', '/c', command];
      const child = spawn(file, args, {
        cwd: opts.cwd || undefined,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.once('error', (error) => reject(error));
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
}
