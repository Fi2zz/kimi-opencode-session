import { createProxyServer } from './proxy.mjs';

function readPort() {
  const port = Number(process.env.KIMI_OPENCODE_SESSION_PORT ?? 41841);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('KIMI_OPENCODE_SESSION_PORT must be a valid TCP port');
  }
  return port;
}

function reportSession(sessionId) {
  if (process.env.KIMI_OPENCODE_SESSION_DEBUG === '1') {
    console.error(`[kimi-opencode-session] session=${sessionId}`);
  }
}

const server = createProxyServer({
  upstreamOrigin: 'https://opencode.ai',
  onSession: reportSession,
});
const port = readPort();

server.on('error', (error) => {
  console.error(`[kimi-opencode-session] ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.error(`[kimi-opencode-session] listening on 127.0.0.1:${port}`);
});

function shutdown() {
  const forceClose = setTimeout(() => {
    server.closeAllConnections();
    process.exit(0);
  }, 2000);
  forceClose.unref();
  server.close(() => {
    clearTimeout(forceClose);
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
