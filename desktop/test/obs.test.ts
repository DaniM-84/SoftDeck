import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import { ObsClient, obsAuth } from '../src/main/obs';

const servers: WebSocketServer[] = [];

function mockObs(password: string): Promise<{ port: number; requests: { requestType: string; requestData: any }[] }> {
  return new Promise((resolve) => {
    const requests: { requestType: string; requestData: any }[] = [];
    const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    servers.push(wss);
    const salt = 'test-salt';
    const challenge = 'test-challenge';
    wss.on('connection', (ws) => {
      ws.send(
        JSON.stringify({
          op: 0,
          d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, authentication: { challenge, salt } },
        }),
      );
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.op === 1) {
          if (msg.d.authentication === obsAuth(password, salt, challenge)) {
            ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }));
          } else {
            ws.close(4009, 'Authentication failed');
          }
        } else if (msg.op === 6) {
          requests.push({ requestType: msg.d.requestType, requestData: msg.d.requestData });
          ws.send(
            JSON.stringify({
              op: 7,
              d: {
                requestType: msg.d.requestType,
                requestId: msg.d.requestId,
                requestStatus: { result: true, code: 100 },
                responseData: { obsVersion: '31.0.0' },
              },
            }),
          );
        }
      });
    });
    wss.on('listening', () => resolve({ port: (wss.address() as { port: number }).port, requests }));
  });
}

afterEach(() => {
  for (const wss of servers.splice(0)) {
    for (const client of wss.clients) client.terminate();
    wss.close();
  }
});

describe('OBS WebSocket v5 client', () => {
  it('authenticates and sends requests', async () => {
    const { port, requests } = await mockObs('secret');
    const client = new ObsClient({ host: '127.0.0.1', port, password: 'secret', timeoutMs: 2000 });
    try {
      const version = (await client.request('GetVersion')) as { obsVersion: string };
      expect(version.obsVersion).toBe('31.0.0');
      await client.request('SetCurrentProgramScene', { sceneName: 'Scene 1' });
      await client.request('ToggleStream');
      expect(requests).toEqual([
        { requestType: 'GetVersion', requestData: {} },
        { requestType: 'SetCurrentProgramScene', requestData: { sceneName: 'Scene 1' } },
        { requestType: 'ToggleStream', requestData: {} },
      ]);
    } finally {
      client.close();
    }
  });

  it('fails with a clear error when the password is wrong', async () => {
    const { port } = await mockObs('secret');
    const client = new ObsClient({ host: '127.0.0.1', port, password: 'wrong', timeoutMs: 2000 });
    try {
      await expect(client.request('GetVersion')).rejects.toThrow(/obs-/);
    } finally {
      client.close();
    }
  });

  it('fails with obs-offline when OBS is not running', async () => {
    const client = new ObsClient({ host: '127.0.0.1', port: 1, password: '', timeoutMs: 1500 });
    try {
      await expect(client.request('GetVersion')).rejects.toThrow(/obs-offline/);
    } finally {
      client.close();
    }
  });
});
