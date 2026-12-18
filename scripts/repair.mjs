import { homedir } from 'node:os';
import path from 'node:path';

import { repairConfigFile } from '../src/config.mjs';

const home = process.env.KIMI_CODE_HOME ?? path.join(homedir(), '.kimi-code');
const configPath = path.join(home, 'config.toml');

try {
  const result = await repairConfigFile(configPath);
  console.log(JSON.stringify({ action: 'repair', ...result }));
} catch (error) {
  console.error(`[opencode-session] ${error.message}`);
  process.exitCode = 1;
}
