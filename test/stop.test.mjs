import assert from 'node:assert/strict';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { ensureProxy } from '../src/lifecycle.mjs';
import { stopProxy } from '../src/stop.mjs';

const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));

function createPort() {
  return 46000 + Math.floor(Math.random() * 1000);
}

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function stopAfterTest(t, port) {
  t.after(async () => {
    const health = await fetch(`http://127.0.0.1:${port}/healthz`).catch(() => null);
    if (health) await stopProxy(port);
  });
}

test('treats an unavailable proxy as already stopped', async () => {
  const result = await stopProxy(47000);

  assert.deepEqual(result, { running: false });
});

test('waits for a running proxy process to exit', async (t) => {
  const port = createPort();
  const { pid } = await ensureProxy({ port, serverPath });
  stopAfterTest(t, port);

  const result = await stopProxy(port);

  assert.deepEqual(result, { running: true });
  assert.equal(processAlive(pid), false);
});

test('closes active connections within the shutdown grace period', async (t) => {
  const port = createPort();
  const { pid } = await ensureProxy({ port, serverPath });
  stopAfterTest(t, port);
  const socket = net.connect(port, '127.0.0.1');
  await new Promise((resolve) => socket.once('connect', resolve));
  socket.write(
    'POST /inference/go/openai/v1/chat/completions HTTP/1.1\r\n' +
    `Host: 127.0.0.1:${port}\r\nContent-Length: 100\r\n\r\n`,
  );

  await stopProxy(port);

  assert.equal(processAlive(pid), false);
  assert.equal(socket.destroyed, true);
});
