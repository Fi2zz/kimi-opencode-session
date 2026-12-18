import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

export async function readProxyHealth(port) {
  const response = await fetch(`http://127.0.0.1:${port}/healthz`, {
    signal: AbortSignal.timeout(500),
  });
  if (!response.ok) throw new Error(`Proxy health returned ${response.status}`);
  return response.json();
}

async function waitForProxy(port, pid) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const health = await readProxyHealth(port);
      if (health.service === 'kimi-opencode-session') {
        return { started: true, pid };
      }
    } catch {
      await delay(50);
    }
  }
  throw new Error(`Proxy did not become healthy on port ${port}`);
}

export async function ensureProxy(options) {
  try {
    const health = await readProxyHealth(options.port);
    if (health.service === 'kimi-opencode-session') {
      return { started: false, pid: health.pid };
    }
    throw new Error(`Port ${options.port} is used by another service`);
  } catch (error) {
    if (error.message.includes('another service')) throw error;
  }

  const child = spawn(process.execPath, [options.serverPath], {
    detached: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      KIMI_OPENCODE_SESSION_PORT: String(options.port),
    },
  });
  child.unref();
  return waitForProxy(options.port, child.pid);
}
