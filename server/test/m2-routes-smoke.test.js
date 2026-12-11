import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

const ID = '68ae00000000000000000011';
const routes = [
  ['POST', '/api/events'],
  ['GET', '/api/organizer/events'],
  ['PATCH', `/api/events/${ID}`],
  ['PATCH', `/api/events/${ID}/cancel`],
  ['POST', `/api/events/${ID}/ticket-types`],
  ['PATCH', `/api/events/${ID}/ticket-types/${ID}`],
  ['GET', '/api/qr/tickets/TK_sample_random_001'],
  ['POST', '/api/qr/resolve'],
];

test('all M2 routes require authentication', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    for (const [method, path] of routes) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : '{}',
      });
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal((await res.json()).error.code, 'UNAUTHENTICATED');
    }
  } finally {
    server.close();
  }
});

test('authentication rate limiting returns its documented 429 response', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      });
      assert.equal(response.status, attempt < 30 ? 400 : 429);
      if (attempt === 30) {
        assert.ok(response.headers.get('content-type').startsWith('text/html'));
        assert.equal(await response.text(), 'Too many requests, please try again later.');
      } else await response.arrayBuffer();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
