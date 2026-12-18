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

async function sendRaw(origin, path, options = {}) {
  const target = new URL(origin);
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: target.hostname,
      port: target.port,
      path,
      method: options.method ?? 'GET',
      headers: options.headers ?? {},
    }, (response) => {
      readBody(response).then((body) => resolve({
        status: response.statusCode,
        headers: response.headers,
        body,
      }));
    });
    request.on('error', reject);
    request.end(options.body ?? '');
  });
}

async function createHarness(t, respond) {
  const upstreamRequests = [];
  const upstream = http.createServer(async (request, response) => {
    upstreamRequests.push({ headers: request.headers });
    if (respond) return respond(response);
    response.end('ok');
  });
  const upstreamOrigin = await listen(upstream);
  const proxy = createProxyServer({ upstreamOrigin });
  const proxyOrigin = await listen(proxy);
  t.after(() => {
    proxy.close();
    upstream.close();
  });
  return { proxyOrigin, upstreamRequests };
}

function sessionBody(cacheKey) {
  return JSON.stringify({ prompt_cache_key: cacheKey, messages: [] });
}

test('rejects absolute and scheme-relative targets that override upstream', async (t) => {
  let rogueCalls = 0;
  const rogue = http.createServer((request, response) => {
    rogueCalls += 1;
    response.end('rogue');
  });
  const rogueOrigin = await listen(rogue);
  t.after(() => rogue.close());
  const harness = await createHarness(t);
  const rogueHost = new URL(rogueOrigin).host;
  const targets = [
    `${rogueOrigin}/inference/go/openai/v1/models`,
    `//${rogueHost}/inference/go/openai/v1/models`,
    `http://opencode.ai@${rogueHost}/inference/go/openai/v1/models`,
  ];

  for (const target of targets) {
    const response = await sendRaw(harness.proxyOrigin, target, {
      headers: { authorization: 'Bearer canary' },
    });
    assert.equal(response.status, 400);
  }
  assert.equal(rogueCalls, 0);
  assert.equal(harness.upstreamRequests.length, 0);
});

test('injects a session header for OpenAI inference with query parameters', async (t) => {
  const harness = await createHarness(t);
  const response = await sendRaw(
    harness.proxyOrigin,
    '/inference/go/openai/v1/chat/completions?api-version=1',
    { method: 'POST', body: sessionBody('openai-query') },
  );

  assert.equal(response.status, 200);
  const upstream = harness.upstreamRequests[0];
  assert.equal(upstream.headers['x-opencode-session'], createSessionId('openai-query'));
});

test('injects a session header for Anthropic inference with query parameters', async (t) => {
  const harness = await createHarness(t);
  await sendRaw(
    harness.proxyOrigin,
    '/inference/go/anthropic/v1/messages?api-version=1',
    {
      method: 'POST',
      body: JSON.stringify({ metadata: { user_id: 'anthropic-query' } }),
    },
  );

  const upstream = harness.upstreamRequests[0];
  assert.equal(upstream.headers['x-opencode-session'], createSessionId('anthropic-query'));
});

test('removes request headers named by Connection', async (t) => {
  const harness = await createHarness(t);
  await sendRaw(harness.proxyOrigin, '/inference/go/openai/v1/models', {
    headers: { connection: 'x-client-hop', 'x-client-hop': 'private' },
  });

  assert.equal(harness.upstreamRequests[0].headers['x-client-hop'], undefined);
});

test('removes response headers named by Connection', async (t) => {
  const harness = await createHarness(t, (response) => {
    response.writeHead(200, {
      connection: 'x-upstream-hop',
      'x-upstream-hop': 'private',
    });
    response.end('ok');
  });
  const response = await sendRaw(
    harness.proxyOrigin,
    '/inference/go/openai/v1/models',
  );

  assert.equal(response.headers['x-upstream-hop'], undefined);
});
