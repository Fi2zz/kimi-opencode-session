import { stopProxy } from '../src/stop.mjs';

try {
  const result = await stopProxy(41841);
  console.log(result.running
    ? 'kimi-opencode-session stopped'
    : 'kimi-opencode-session is not running');
} catch (error) {
  console.error(`[kimi-opencode-session] ${error.message}`);
  process.exitCode = 1;
}
