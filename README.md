# kimi-opencode-session

Kimi Code plugin that adds a stable, conversation-scoped `x-opencode-session` header to OpenCode Go requests.

## How it works

A loopback-only proxy forwards requests to `https://opencode.ai`. It reads Kimi Code's existing `prompt_cache_key` or `metadata.user_id`, hashes the value with SHA-256, and sends the hash as `x-opencode-session`.

- The same conversation keeps the same ID, including after resume.
- New and concurrent conversations receive different IDs.
- Request bodies and streaming responses pass through unchanged.
- API keys, request contents, and raw session keys are never logged.

## Requirements

- Kimi Code CLI with plugin and hook support.
- Node.js 20 or later available as `node` on `PATH`.
- An existing OpenCode Go provider and at least one model alias in `~/.kimi-code/config.toml`.
- A valid OpenCode Go API key or other credential already configured for that provider.

No `npm install` is required; the plugin uses only Node.js built-ins.

## Install

### 1. Install from GitHub

Run this inside the Kimi Code TUI:

```text
/plugins install https://github.com/Fi2zz/kimi-opencode-session
```

When prompted, review the source and choose **Trust and install**. The plugin ID is `opencode-session`.

For a local source checkout, use its absolute path instead:

```text
/plugins install /absolute/path/to/kimi-opencode-session
```

### 2. Point the provider at the local proxy

Open `~/.kimi-code/config.toml` and find the existing `[providers.opencode-go]` section. If you use a custom `KIMI_CODE_HOME`, open `$KIMI_CODE_HOME/config.toml` instead. Change only the provider's `base_url` value:

```toml
[providers.opencode-go]
type = "openai"
base_url = "http://127.0.0.1:41841/inference/go/openai/v1"
```

Keep the existing `api_key`, `api_key_env`, `oauth`, or `[providers.opencode-go.env]` credential configuration unchanged. If you use `api_key_env`, the named environment variable must still be available to the Kimi Code process. Do not create a duplicate provider section or remove any model aliases.

If a model alias overrides `base_url` with the Anthropic endpoint, keep or set `protocol = "anthropic"` and change that override to:

```toml
protocol = "anthropic"
base_url = "http://127.0.0.1:41841/inference/go/anthropic"
```

The model-level `base_url` and `protocol` must be present together for this override to take effect. Skip model aliases that do not override `base_url`; they already inherit the provider endpoint.

### 3. Activate the plugin

Run:

```text
/reload
```

You can also use `/new` to start a fresh session. The `SessionStart` and `UserPromptSubmit` hooks start the proxy automatically.

### 4. Verify the installation

Run:

```text
/opencode-session:status
```

The slash command reports whether the proxy is running and its PID. The underlying status result is JSON similar to:

```json
{"action":"status","running":true,"pid":55942}
```

You can also check the health endpoint from a shell:

```bash
curl http://127.0.0.1:41841/healthz
```

Finally, send a prompt using an OpenCode Go model. The request should complete without a `MissingSessionID` or missing `x-opencode-session` error.

### Migrating from the old plugin ID

If `kimi-opencode-session` was installed previously, disable it and install the new ID:

```text
/plugins disable kimi-opencode-session
/plugins install https://github.com/Fi2zz/kimi-opencode-session
```

Stop the old proxy before activating the new plugin:

```bash
node "${KIMI_CODE_HOME:-$HOME/.kimi-code}/plugins/managed/kimi-opencode-session/scripts/stop.mjs"
```

Then run:

```text
/reload
```

These steps prevent both versions from running their hooks or competing for the same port.

## Slash commands

```text
/opencode-session:status
/opencode-session:start
/opencode-session:stop
/opencode-session:restart
/opencode-session:repair
```

## Configuration recovery

Reimporting a provider or rewriting its configuration can restore the direct OpenCode URLs and bypass the proxy. Before each prompt, the `UserPromptSubmit` hook checks the configured endpoints. If they bypass the proxy, it blocks the request and asks you to run:

```text
/opencode-session:repair
/reload
```

The repair command replaces only the known direct OpenAI and Anthropic `base_url` values. It preserves credentials and other settings, and writes the configuration atomically.

## Stop or uninstall

To stop the proxy until the next Kimi Code prompt:

```text
/opencode-session:stop
```

To prevent the hooks from starting it again, disable the plugin and reload:

```text
/plugins disable opencode-session
/reload
```

Then stop the proxy from a shell:

```bash
node "${KIMI_CODE_HOME:-$HOME/.kimi-code}/plugins/managed/opencode-session/scripts/stop.mjs"
```

Also exit or reload other open sessions that still have the plugin enabled. To remove the installation record after stopping the proxy, run `/plugins remove opencode-session`.

The proxy remains available for concurrent Kimi Code sessions until it is stopped or the machine restarts.

## Debug

Set `KIMI_OPENCODE_SESSION_DEBUG=1` when starting `src/server.mjs` manually to log only derived session hashes. Hooks do not enable debug logging.

## Development

```bash
npm test
npm start
```
