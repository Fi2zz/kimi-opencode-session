import assert from 'node:assert/strict';
import test from 'node:test';

import { createSessionId, resolveSessionId } from '../src/session.mjs';

test('derives an opaque session ID from prompt_cache_key', () => {
  const first = resolveSessionId({ prompt_cache_key: 'session-a' });
  const repeated = resolveSessionId({ prompt_cache_key: 'session-a' });
  const other = resolveSessionId({ prompt_cache_key: 'session-b' });

  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(first, repeated);
  assert.notEqual(first, other);
  assert.notEqual(first, 'session-a');
});

test('supports Anthropic metadata.user_id', () => {
  const sessionId = resolveSessionId({ metadata: { user_id: 'session-a' } });

  assert.equal(sessionId, createSessionId('session-a'));
});

test('prefers prompt_cache_key when both protocols are present', () => {
  const sessionId = resolveSessionId({
    prompt_cache_key: 'openai-session',
    metadata: { user_id: 'anthropic-session' },
  });

  assert.equal(sessionId, createSessionId('openai-session'));
});

test('uses an existing session header as a fallback', () => {
  const sessionId = resolveSessionId({}, 'existing-session');

  assert.equal(sessionId, 'existing-session');
});

test('replaces an existing header when a cache key exists', () => {
  const sessionId = resolveSessionId(
    { prompt_cache_key: 'session-a' },
    'existing-session',
  );

  assert.equal(sessionId, createSessionId('session-a'));
});

test('returns null when no stable session identity exists', () => {
  assert.equal(resolveSessionId({}), null);
  assert.equal(resolveSessionId({ prompt_cache_key: '' }), null);
  assert.equal(resolveSessionId({ metadata: {} }), null);
});
