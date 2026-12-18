import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';

import { createProxyServer } from '../src/proxy.mjs';
import { createSessionId } from '../src/session.mjs';

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function createHarness(t, respond, onSession) {
  const upstreamRequests = [];
  const upstream = http.createServer(async (request, response) => {
    const body = await readBody(request);
    upstreamRequests.push({ headers: request.headers, body, url: request.url });
    if (respond) return respond(response);
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end('{"ok":true}');
  });
  const upstreamOrigin = await listen(upstream);
  const proxy = createProxyServer({ upstreamOrigin, onSession });
  const proxyOrigin = await listen(proxy);
  t.after(() => {
    proxy.close();
    upstream.close();
  });
  return { proxyOrigin, upstreamRequests };
}

async function postSession(origin, cacheKey, headers = {}) {
  return fetch(`${origin}/inference/go/openai/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ prompt_cache_key: cacheKey, messages: [] }),
  });
}

test('injects a dynamic session header and preserves the request body', async (t) => {
  const harness = await createHarness(t);
  const response = await postSession(harness.proxyOrigin, 'session-a', {
    'x-opencode-session': 'static-session',
  });

  assert.equal(response.status, 200);
  const upstream = harness.upstreamRequests[0];
  assert.equal(upstream.headers['x-opencode-session'], createSessionId('session-a'));
  assert.deepEqual(JSON.parse(upstream.body).prompt_cache_key, 'session-a');
  assert.equal(upstream.url, '/inference/go/openai/v1/chat/completions');
});

test('supports Anthropic session metadata', async (t) => {
  const harness = await createHarness(t);
  await fetch(`${harness.proxyOrigin}/inference/go/anthropic/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ metadata: { user_id: 'anthropic-a' } }),
  });

  const upstream = harness.upstreamRequests[0];
  assert.equal(upstream.headers['x-opencode-session'], createSessionId('anthropic-a'));
});

test('keeps IDs stable within a conversation and distinct across conversations', async (t) => {
  const harness = await createHarness(t);
  await postSession(harness.proxyOrigin, 'session-a');
  await postSession(harness.proxyOrigin, 'session-a');
  await postSession(harness.proxyOrigin, 'session-b');

  const ids = harness.upstreamRequests.map((item) => item.headers['x-opencode-session']);
  assert.equal(ids[0], ids[1]);
  assert.notEqual(ids[0], ids[2]);
});

test('reports only the derived session ID for diagnostics', async (t) => {
  const sessionEvents = [];
  const harness = await createHarness(t, undefined, (sessionId) => {
    sessionEvents.push(sessionId);
  });
  await postSession(harness.proxyOrigin, 'raw-session-key');

  assert.deepEqual(sessionEvents, [createSessionId('raw-session-key')]);
  assert.notEqual(sessionEvents[0], 'raw-session-key');
});

test('passes model listing requests through without a session header', async (t) => {
  const harness = await createHarness(t);
  const response = await fetch(`${harness.proxyOrigin}/inference/go/openai/v1/models`);

  assert.equal(response.status, 200);
  assert.equal(harness.upstreamRequests[0].headers['x-opencode-session'], undefined);
});

test('rejects inference requests that lack a stable identity', async (t) => {
  const harness = await createHarness(t);
  const response = await postSession(harness.proxyOrigin, '');

  assert.equal(response.status, 400);
  assert.equal(harness.upstreamRequests.length, 0);
});

test('exposes a health endpoint without calling upstream', async (t) => {
  const harness = await createHarness(t);
  const response = await fetch(`${harness.proxyOrigin}/healthz`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(body.pid, process.pid);
  assert.equal(harness.upstreamRequests.length, 0);
});

test('streams upstream responses without buffering', async (t) => {
  const harness = await createHarness(t, (response) => {
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.write('data: first\n\n');
    response.end('data: second\n\n');
  });
  const response = await postSession(harness.proxyOrigin, 'session-a');

  assert.equal(response.headers.get('content-type'), 'text/event-stream');
  assert.equal(await response.text(), 'data: first\n\ndata: second\n\n');
});
