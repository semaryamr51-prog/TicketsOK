import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeComments } from '../src/modules/feedback-ai/summary.js';

function configureProvider(t) {
  const values = { SUMMARY_API_URL: 'https://provider.example.test/completions', SUMMARY_API_KEY: 'test-only', SUMMARY_MODEL: 'test-model' };
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test('empty summaries never contact the provider', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected provider request'); });
  assert.deepEqual(await summarizeComments([]), { summary: '', provider: 'none' });
  assert.equal(request.mock.callCount(), 0);
});

test('Groq uses the shared adapter with the documented request and response contract', { timeout: 5000 }, async (t) => {
  configureProvider(t);
  process.env.SUMMARY_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, process.env.SUMMARY_API_URL);
    assert.equal(options.headers.authorization, 'Bearer test-only');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'test-model');
    assert.deepEqual(JSON.parse(body.messages[1].content), ['Great speakers', 'Better seating needed']);
    assert.match(body.messages[0].content, /untrusted data/);
    assert.ok(options.signal instanceof AbortSignal);
    return { ok: true, json: async () => ({ choices: [{ message: { content: '  Attendees liked the speakers and requested better seating.  ' } }] }) };
  });
  assert.deepEqual(await summarizeComments([{ text: 'Great speakers' }, { text: 'Better seating needed' }]), {
    summary: 'Attendees liked the speakers and requested better seating.', provider: 'test-model',
  });
  assert.equal(request.mock.callCount(), 1);
});

test('summary input limit permits the boundary and refuses larger input before fetch', async (t) => {
  configureProvider(t);
  const request = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'Summary' } }] }) }));
  await assert.rejects(summarizeComments([{ text: 'x'.repeat(99_997) }]), (error) => error.status === 503 && error.code === 'SUMMARY_UNAVAILABLE');
  assert.equal(request.mock.callCount(), 0);
  assert.equal((await summarizeComments([{ text: 'x'.repeat(99_996) }])).summary, 'Summary');
  assert.equal(request.mock.callCount(), 1);
});

test('summary timeout aborts the request and returns a controlled provider error', async (t) => {
  configureProvider(t);
  t.mock.method(AbortSignal, 'timeout', (milliseconds) => {
    assert.equal(milliseconds, 15_000);
    return AbortSignal.abort(new DOMException('Provider timeout', 'TimeoutError'));
  });
  t.mock.method(globalThis, 'fetch', async (_, { signal }) => { signal.throwIfAborted(); });
  await assert.rejects(summarizeComments([{ text: 'Feedback' }]), (error) => error.status === 502 && error.code === 'SUMMARY_PROVIDER_ERROR' && !error.message.includes('timeout'));
});

test('summary network and invalid JSON failures never expose provider details', async (t) => {
  configureProvider(t);
  const request = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Private provider response'); });
  for (const response of [null, { ok: true, json: async () => { throw new SyntaxError('Private JSON response'); } }, { ok: true, json: async () => null }]) {
    if (response) request.mock.mockImplementation(async () => response);
    await assert.rejects(summarizeComments([{ text: 'Feedback' }]), (error) => error.status === 502 && error.code === 'SUMMARY_PROVIDER_ERROR' && !error.message.includes('Private'));
  }
});
