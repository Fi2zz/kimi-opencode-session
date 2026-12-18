# kimi-opencode-session

Kimi Code plugin that adds a stable, conversation-scoped `x-opencode-session` header to OpenCode Go requests.

## How it works

A loopback-only proxy forwards requests to `https://opencode.ai`. It reads Kimi Code's existing `prompt_cache_key` or `metadata.user_id`, hashes the value with SHA-256, and sends the hash as `x-opencode-session`.

- The same conversation keeps the same ID, including after resume.
- New and concurrent conversations receive different IDs.
- Request bodies and streaming responses pass through unchanged.
- API keys, request contents, and raw session keys are never logged.

## Install

Configure the OpenCode provider to use the local proxy while keeping its existing credential fields:

```toml
[providers.opencode-go]
type = "openai"
base_url = "http://127.0.0.1:41841/inference/go/openai/v1"
```

For model aliases that override the Anthropic endpoint, replace their origin as well:

```toml
base_url = "http://127.0.0.1:41841/inference/go/anthropic"
```

Install the plugin in Kimi Code:

```text
/plugins install git@github.com:Fi2zz/kimi-opencode-session.git
/reload
```

The `SessionStart` and `UserPromptSubmit` hooks start the proxy when needed. Check its status with:

```bash
curl http://127.0.0.1:41841/healthz
```

## Slash commands

```text
/opencode-session:status
/opencode-session:start
/opencode-session:stop
/opencode-session:restart
```

## Stop

```bash
node ~/.kimi-code/plugins/managed/opencode-session/scripts/stop.mjs
```

The proxy remains available for concurrent Kimi Code sessions until it is stopped or the machine restarts.

## Debug

Set `KIMI_OPENCODE_SESSION_DEBUG=1` when starting `src/server.mjs` manually to log only derived session hashes. Hooks do not enable debug logging.

## Development

Requires Node.js 20 or later. Runtime code uses only Node.js built-ins.

```bash
npm test
npm start
```
