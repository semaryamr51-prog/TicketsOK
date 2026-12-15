import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { errorMessage } from '../../attendee-web/src/features/discovery/eventUtils.js';
import { feedbackErrorMessage } from '../../attendee-web/src/features/feedback/feedbackApi.js';

const { outputFiles } = await build({
  stdin: {
    contents: `export { apiRequest, ApiError } from '../../shared/api.js';
export { ErrorAlert } from '../src/components/ui.jsx';`,
    resolveDir: path.dirname(fileURLToPath(import.meta.url)),
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  packages: 'external',
  define: { 'import.meta.env': '{"VITE_API_BASE_URL":"http://127.0.0.1:4001"}' },
  logLevel: 'silent',
});
const bundled = { exports: {} };
runInThisContext(`(function(module, exports, require) { ${outputFiles[0].text}\n})`)(bundled, bundled.exports, createRequire(import.meta.url));
const { apiRequest, ApiError, ErrorAlert } = bundled.exports;

function respond(t, body, status, contentType = 'application/json') {
  return t.mock.method(globalThis, 'fetch', async () => new Response(body, {
    status,
    headers: { 'Content-Type': contentType },
  }));
}

test('ApiError keeps the existing constructor defaults and accepts optional details', () => {
  const basic = new ApiError('Unavailable');
  assert.equal(basic.name, 'ApiError');
  assert.equal(basic.message, 'Unavailable');
  assert.equal(basic.status, 0);
  assert.equal(basic.code, '');
  assert.equal(basic.details, undefined);
  const details = ['title is required'];
  const validation = new ApiError('Invalid event', 400, 'VALIDATION_ERROR', details);
  assert.equal(validation.details, details);
});

test('JSON validation details reach the Organizer alert without changing Attendee messages', async (t) => {
  const details = ['title is required', 'startsAt must be in the future'];
  respond(t, JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Invalid event', details } }), 400);
  await assert.rejects(apiRequest('/api/events', { method: 'POST', body: {} }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 400);
    assert.equal(error.code, 'VALIDATION_ERROR');
    assert.equal(error.message, 'Invalid event');
    assert.deepEqual(error.details, details);
    const markup = renderToStaticMarkup(createElement(ErrorAlert, { error, title: 'Could not create the event' }));
    assert.match(markup, /role="alert"/);
    for (const detail of details) assert.ok(markup.includes(`<li>${detail}</li>`));
    assert.equal(errorMessage(error), 'Invalid event');
    assert.equal(feedbackErrorMessage(error), 'Invalid event');
    return true;
  });
});

for (const [status, code, message] of [
  [401, 'UNAUTHENTICATED', 'Invalid or expired token'],
  [403, 'FORBIDDEN', 'Insufficient role permissions'],
  [404, 'EVENT_NOT_FOUND', 'Event not found'],
  [409, 'INSUFFICIENT_INVENTORY', 'Not enough tickets available'],
]) {
  test(`JSON ${status} errors keep their status, code and message`, async (t) => {
    respond(t, JSON.stringify({ error: { code, message } }), status);
    await assert.rejects(apiRequest('/api/events'), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, status);
      assert.equal(error.code, code);
      assert.equal(error.message, message);
      assert.equal(error.details, undefined);
      return true;
    });
  });
}

test('the real rate-limit text body is useful even with text/html content type', async (t) => {
  const message = 'Too many requests, please try again later.';
  respond(t, message, 429, 'text/html; charset=utf-8');
  await assert.rejects(apiRequest('/api/events'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 429);
    assert.equal(error.code, '');
    assert.equal(error.message, message);
    assert.equal(errorMessage(error), message);
    assert.match(feedbackErrorMessage(error), /Too many requests/);
    return true;
  });
});

test('plain-text HTTP errors preserve a trimmed server message and status', async (t) => {
  respond(t, '  Service temporarily unavailable.\n', 503, 'text/plain');
  await assert.rejects(apiRequest('/api/events'), {
    name: 'ApiError', status: 503, message: 'Service temporarily unavailable.',
  });
});

for (const status of [429, 502]) {
  test(`HTML ${status} errors use a safe fallback without exposing markup`, async (t) => {
    respond(t, '<!doctype html><html><body><h1>Proxy error</h1><script>private()</script></body></html>', status, 'text/html');
    await assert.rejects(apiRequest('/api/events'), (error) => {
      assert.equal(error.status, status);
      assert.doesNotMatch(error.message, /[<>]|Proxy error|private/);
      if (status === 429) assert.match(error.message, /Too many requests.*try again/i);
      else assert.equal(error.message, 'Request failed (502)');
      return true;
    });
  });
}

test('an empty rate-limit response retains status and a useful retry message', async (t) => {
  respond(t, '', 429, 'text/plain');
  await assert.rejects(apiRequest('/api/events'), (error) => {
    assert.equal(error.status, 429);
    assert.match(error.message, /Too many requests.*try again/i);
    return true;
  });
});

test('a structured JSON rate-limit response keeps the backend message and code', async (t) => {
  respond(t, JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Wait before retrying.' } }), 429);
  await assert.rejects(apiRequest('/api/events'), {
    status: 429, code: 'RATE_LIMITED', message: 'Wait before retrying.',
  });
});

test('successful JSON and authenticated request options are unchanged', async (t) => {
  const result = { id: 'event-id', ticketTypes: [] };
  const fetch = respond(t, JSON.stringify(result), 201);
  const signal = new AbortController().signal;
  assert.deepEqual(await apiRequest('/api/events', {
    method: 'POST', token: 'test-token', body: { title: 'Test event' }, headers: { 'X-Test': 'shared-client' }, signal,
  }), result);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'http://127.0.0.1:4001/api/events');
  assert.equal(options.method, 'POST');
  assert.equal(options.signal, signal);
  assert.equal(options.headers.Authorization, 'Bearer test-token');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.equal(options.headers['X-Test'], 'shared-client');
  assert.equal(options.body, JSON.stringify({ title: 'Test event' }));
});

test('an empty successful response still returns null', async (t) => {
  respond(t, null, 204);
  assert.equal(await apiRequest('/api/events'), null);
});

test('malformed successful JSON keeps the existing unexpected-response error', async (t) => {
  respond(t, '<html>Unexpected success body</html>', 200, 'text/html');
  await assert.rejects(apiRequest('/api/events'), {
    name: 'ApiError', status: 200, message: 'The server returned an unexpected response.',
  });
});

test('empty non-rate-limit errors keep their existing fallback', async (t) => {
  respond(t, '', 403);
  await assert.rejects(apiRequest('/api/events'), { status: 403, code: '', message: 'Request failed (403)' });
});

test('network failures keep the existing connection error', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed'); });
  await assert.rejects(apiRequest('/api/events'), {
    name: 'ApiError', status: 0, code: '', message: 'Could not connect to Tickets OK. Check your connection and try again.',
  });
});

test('aborted requests retain the original AbortError', async (t) => {
  const aborted = new DOMException('Aborted', 'AbortError');
  t.mock.method(globalThis, 'fetch', async () => { throw aborted; });
  await assert.rejects(apiRequest('/api/events'), (error) => error === aborted);
});
