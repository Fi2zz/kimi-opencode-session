import { fileURLToPath } from 'node:url';

import { runSessionCommand } from '../src/command.mjs';

const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));
const action = process.argv[2] ?? 'status';

try {
  const result = await runSessionCommand(action, { port: 41841, serverPath });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(`[opencode-session] ${error.message}`);
  process.exitCode = 1;
}
