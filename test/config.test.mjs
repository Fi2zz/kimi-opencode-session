import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import {
  inspectOpenCodeConfig,
  repairConfigFile,
  repairOpenCodeConfig,
} from '../src/config.mjs';

const directConfig = `
[providers.opencode-go]
type = "openai"
base_url = "https://opencode.ai/inference/go/openai/v1"
api_key = "secret-canary"
[models."opencode-go/qwen"]
protocol = "anthropic"
base_url = "https://opencode.ai/inference/go/anthropic"
`;

async function createConfigHome(t, content = directConfig) {
  const home = await mkdtemp(path.join(tmpdir(), 'opencode-session-test-'));
  const configPath = path.join(home, 'config.toml');
  await writeFile(configPath, content, { mode: 0o600 });
  t.after(() => rm(home, { recursive: true, force: true }));
  return { home, configPath };
}

test('detects endpoints that bypass the proxy', () => {
  const result = inspectOpenCodeConfig(directConfig);

  assert.equal(result.ready, false);
});

test('repairs direct endpoints without changing credentials', () => {
  const result = repairOpenCodeConfig(directConfig);

  assert.equal(result.replacements, 2);
  assert.equal(inspectOpenCodeConfig(result.content).ready, true);
  assert.match(result.content, /api_key = "secret-canary"/);
});

test('accepts an already repaired configuration', () => {
  const repaired = repairOpenCodeConfig(directConfig).content;
  const result = repairOpenCodeConfig(repaired);

  assert.equal(result.replacements, 0);
  assert.equal(result.content, repaired);
});

test('refuses to invent a missing provider endpoint', () => {
  assert.throws(
    () => repairOpenCodeConfig('[providers.opencode-go]\ntype = "openai"\n'),
    /base_url not found/,
  );
});

test('writes repaired configuration atomically and preserves secrets', async (t) => {
  const { configPath } = await createConfigHome(t);
  const result = await repairConfigFile(configPath);
  const content = await readFile(configPath, 'utf8');

  assert.equal(result.changed, true);
  assert.equal(result.replacements, 2);
  assert.match(content, /api_key = "secret-canary"/);
  assert.equal(inspectOpenCodeConfig(content).ready, true);
});

test('blocks a prompt when configuration bypasses the proxy', async (t) => {
  const { home } = await createConfigHome(t);
  const hookPath = fileURLToPath(
    new URL('../hooks/check-configuration.mjs', import.meta.url),
  );
  const result = spawnSync(process.execPath, [hookPath], {
    env: { ...process.env, KIMI_CODE_HOME: home },
    encoding: 'utf8',
  });

  assert.equal(result.status, 2);
  assert.match(result.stderr, /opencode-session:repair/);
  assert.doesNotMatch(result.stderr, /secret-canary/);
});
