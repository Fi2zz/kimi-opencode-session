import { stopProxy } from '../src/stop.mjs';

try {
  const result = await stopProxy(41841);
  console.log(result.running
    ? 'opencode-session stopped'
    : 'opencode-session is not running');
} catch (error) {
  console.error(`[opencode-session] ${error.message}`);
  process.exitCode = 1;
}
