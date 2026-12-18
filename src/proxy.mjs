import http from 'node:http';
import https from 'node:https';

import { resolveSessionId } from './session.mjs';

const hopByHopHeaders = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function sendJson(response, status, body) {
  const content = JSON.stringify(body);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(content),
  });
  response.end(content);
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function requiresSession(method, pathname) {
  if (method !== 'POST') return false;
  return /\/(chat\/completions|responses|messages)$/.test(pathname);
}

function resolveUpstreamUrl(requestUrl, upstreamOrigin) {
  const configuredUrl = new URL(upstreamOrigin);
  const upstreamUrl = new URL(requestUrl, configuredUrl);
  if (upstreamUrl.origin !== configuredUrl.origin) return null;
  return upstreamUrl;
}

function parseInferenceBody(body) {
  if (!body.length) return {};
  return JSON.parse(body.toString('utf8'));
}

function removeHopByHopHeaders(sourceHeaders) {
  const headers = { ...sourceHeaders };
  const connection = headers.connection;
  const names = typeof connection === 'string' ? connection.split(',') : [];
  for (const name of names) delete headers[name.trim().toLowerCase()];
  for (const name of hopByHopHeaders) delete headers[name];
  return headers;
}

function createUpstreamHeaders(requestHeaders, bodyLength, sessionId) {
  const headers = removeHopByHopHeaders(requestHeaders);
  delete headers.host;
  headers['content-length'] = bodyLength;
  if (sessionId) headers['x-opencode-session'] = sessionId;
  return headers;
}

function copyResponseHeaders(upstreamResponse) {
  return removeHopByHopHeaders(upstreamResponse.headers);
}

function forwardRequest(request, response, context) {
  const { upstreamUrl, body, sessionId } = context;
  const transport = upstreamUrl.protocol === 'https:' ? https : http;
  const headers = createUpstreamHeaders(request.headers, body.length, sessionId);
  const upstreamRequest = transport.request(upstreamUrl, {
    method: request.method,
    headers,
  }, (upstreamResponse) => {
    response.writeHead(upstreamResponse.statusCode, copyResponseHeaders(upstreamResponse));
    upstreamResponse.pipe(response);
  });
  upstreamRequest.on('error', () => {
    if (!response.headersSent) sendJson(response, 502, { error: 'UpstreamUnavailable' });
    else response.destroy();
  });
  upstreamRequest.end(body);
}

async function handleRequest(request, response, options) {
  if (request.url === '/healthz') {
    sendJson(response, 200, {
      status: 'ok',
      service: 'kimi-opencode-session',
      pid: process.pid,
    });
    return;
  }
  const upstreamUrl = resolveUpstreamUrl(request.url, options.upstreamOrigin);
  if (!upstreamUrl) {
    sendJson(response, 400, { error: 'InvalidRequestTarget' });
    return;
  }
  const sessionRequired = requiresSession(request.method, upstreamUrl.pathname);
  const body = await readBody(request);
  let inferenceBody = {};
  if (sessionRequired && body.length) {
    try {
      inferenceBody = parseInferenceBody(body);
    } catch {
      sendJson(response, 400, { error: 'InvalidJsonBody' });
      return;
    }
  }
  const sessionId = resolveSessionId(
    inferenceBody,
    request.headers['x-opencode-session'],
  );
  if (sessionRequired && !sessionId) {
    sendJson(response, 400, { error: 'MissingStableSessionIdentity' });
    return;
  }
  if (sessionRequired) options.onSession?.(sessionId);
  forwardRequest(request, response, { upstreamUrl, body, sessionId });
}

export function createProxyServer(options) {
  return http.createServer((request, response) => {
    handleRequest(request, response, options).catch(() => {
      if (!response.headersSent) sendJson(response, 500, { error: 'ProxyInternalError' });
      else response.destroy();
    });
  });
}
