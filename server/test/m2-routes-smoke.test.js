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
