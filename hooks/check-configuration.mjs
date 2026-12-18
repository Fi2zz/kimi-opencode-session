import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { inspectOpenCodeConfig } from '../src/config.mjs';
import { ensureProxy } from '../src/lifecycle.mjs';

const home = process.env.KIMI_CODE_HOME ?? path.join(homedir(), '.kimi-code');
const configPath = path.join(home, 'config.toml');
const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));

try {
  const content = await readFile(configPath, 'utf8');
  const result = inspectOpenCodeConfig(content);
  if (!result.ready) {
    console.error(
      '[opencode-session] OpenCode endpoints bypass the local proxy. ' +
      'Run /opencode-session:repair, then /reload.',
    );
    process.exit(2);
  }
  await ensureProxy({ port: 41841, serverPath });
} catch (error) {
  console.error(`[opencode-session] ${error.message}`);
  process.exitCode = 1;
}
