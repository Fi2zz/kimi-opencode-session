import { createHash } from 'node:crypto';

function readCacheKey(body) {
  if (typeof body?.prompt_cache_key === 'string' && body.prompt_cache_key) {
    return body.prompt_cache_key;
  }
  if (typeof body?.metadata?.user_id === 'string' && body.metadata.user_id) {
    return body.metadata.user_id;
  }
  return null;
}

export function createSessionId(cacheKey) {
  return createHash('sha256').update(`kimi-code:${cacheKey}`).digest('hex');
}

export function resolveSessionId(body, existingHeader) {
  const cacheKey = readCacheKey(body);
  if (cacheKey) {
    return createSessionId(cacheKey);
  }
  if (typeof existingHeader === 'string' && existingHeader) {
    return existingHeader;
  }
  return null;
}
