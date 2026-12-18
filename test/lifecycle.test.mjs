import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { ensureProxy, readProxyHealth } from '../src/lifecycle.mjs';

const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));

function createPort() {
  return 43000 + Math.floor(Math.random() * 1000);
}

test('starts one proxy and reuses it on later hooks', async (t) => {
  const port = createPort();
  let childPid;
  t.after(() => {
    if (childPid) process.kill(childPid, 'SIGTERM');
  });

  const first = await ensureProxy({ port, serverPath });
  childPid = first.pid;
  const second = await ensureProxy({ port, serverPath });
  const health = await readProxyHealth(port);

  assert.equal(first.started, true);
  assert.equal(second.started, false);
  assert.equal(second.pid, first.pid);
  assert.equal(health.service, 'kimi-opencode-session');
});
