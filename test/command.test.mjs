import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { runSessionCommand } from '../src/command.mjs';

const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));

function createOptions() {
  return { port: 48000 + Math.floor(Math.random() * 1000), serverPath };
}

test('rejects an unknown command action', async () => {
  await assert.rejects(
    runSessionCommand('unknown', createOptions()),
    /Unknown action/,
  );
});

test('reports a stopped proxy without starting it', async () => {
  const result = await runSessionCommand('status', createOptions());

  assert.equal(result.running, false);
  assert.equal(result.action, 'status');
});

test('supports start, status, restart, and stop actions', async (t) => {
  const options = createOptions();
  t.after(async () => {
    await runSessionCommand('stop', options);
  });

  const started = await runSessionCommand('start', options);
  const status = await runSessionCommand('status', options);
  const restarted = await runSessionCommand('restart', options);
  const stopped = await runSessionCommand('stop', options);

  assert.equal(started.started, true);
  assert.equal(status.running, true);
  assert.equal(restarted.started, true);
  assert.notEqual(restarted.pid, started.pid);
  assert.equal(stopped.running, false);
});
