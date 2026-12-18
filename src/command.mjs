import { ensureProxy, readProxyHealth } from './lifecycle.mjs';
import { stopProxy } from './stop.mjs';

async function readStatus(options) {
  try {
    const health = await readProxyHealth(options.port);
    if (health.service !== 'opencode-session') {
      throw new Error(`Port ${options.port} is used by another service`);
    }
    return { action: 'status', running: true, pid: health.pid };
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') {
      return { action: 'status', running: false };
    }
    throw error;
  }
}

async function startProxy(options) {
  const result = await ensureProxy(options);
  return { action: 'start', running: true, ...result };
}

async function stopSessionProxy(options) {
  await stopProxy(options.port);
  return { action: 'stop', running: false };
}

async function restartProxy(options) {
  await stopProxy(options.port);
  const result = await ensureProxy(options);
  return { action: 'restart', running: true, ...result };
}

const handlers = {
  status: readStatus,
  start: startProxy,
  stop: stopSessionProxy,
  restart: restartProxy,
};

export async function runSessionCommand(action, options) {
  const handler = handlers[action];
  if (!handler) throw new Error(`Unknown action: ${action}`);
  return handler(options);
}
