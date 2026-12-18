import { fileURLToPath } from 'node:url';

import { ensureProxy } from '../src/lifecycle.mjs';

const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));

try {
  await ensureProxy({ port: 41841, serverPath });
} catch (error) {
  console.error(`[kimi-opencode-session] ${error.message}`);
  process.exitCode = 1;
}
