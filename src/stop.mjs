import { setTimeout as delay } from 'node:timers/promises';

import { readProxyHealth } from './lifecycle.mjs';

async function waitForExit(pid) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      process.kill(pid, 0);
      await delay(100);
    } catch (error) {
      if (error.code === 'ESRCH') return;
      throw error;
    }
  }
  throw new Error(`Proxy process ${pid} did not stop within 5 seconds`);
}

export async function stopProxy(port) {
  try {
    const health = await readProxyHealth(port);
    if (health.service !== 'kimi-opencode-session') {
      throw new Error(`Port ${port} is used by another service`);
    }
    process.kill(health.pid, 'SIGTERM');
    await waitForExit(health.pid);
    return { running: true };
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return { running: false };
    throw error;
  }
}
