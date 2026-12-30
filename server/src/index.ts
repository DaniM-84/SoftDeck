import { createApp } from './app';
import { loadEnv } from './db';

loadEnv();

const port = Number(process.env.PORT ?? 4780);
const host = process.env.HOST ?? '127.0.0.1';

function describeDb(): string {
  const raw = process.env.DATABASE_URL ?? '';
  try {
    const url = new URL(raw);
    return `${url.hostname}:${url.port || 5432}${url.pathname}`;
  } catch {
    return '(not set)';
  }
}

const app = createApp();
app
  .listen(port, host)
  .then((actual) => {
    console.log(`[softdeck-server] SoftDeck relay is running on http://${host}:${actual}`);
    console.log(`[softdeck-server] database: PostgreSQL ${describeDb()}`);
    console.log('[softdeck-server] set HOST=0.0.0.0 on a public server so phones can reach it from any network.');
  })
  .catch((error) => {
    console.error('[softdeck-server] failed to start:', error);
    process.exit(1);
  });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.close().finally(() => process.exit(0));
  });
}
