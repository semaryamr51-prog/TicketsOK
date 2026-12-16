import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.TRUSTED_PROXIES = '127.0.0.1, 192.0.2.0/24, 2001:db8:1::/48';
const { app } = await import('../src/app.js');
const { parseTrustedProxies } = await import('../src/config/env.js');
let server;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});

after(() => new Promise((resolve) => server.close(resolve)));

async function request(path, forwarded, { token, body = {} } = {}) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
    method: body === null ? 'GET' : 'POST',
    headers: {
      'content-type': 'application/json',
      ...(forwarded && { 'x-forwarded-for': forwarded }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body === null ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    quota: response.headers.get('ratelimit'),
    data: response.status === 429 ? text : JSON.parse(text),
  };
}

test('trusted proxy configuration defaults to direct access and rejects unsafe or malformed entries', () => {
  assert.equal(parseTrustedProxies(), false);
  assert.equal(parseTrustedProxies('  '), false);
  for (const value of [
    'true', 'false', '1', '*', 'loopback', 'proxy.example', '127.0.0.1:8080', '127.0.0.1,',
    '0.0.0.0/0', '::/0', '::ffff:0:0/96', '192.0.2.0/33', '::1/129', '::1%eth0',
    '192.0.2.0/', '192.0.2.0/24/8', '192.0.2.0/24, bad', '192.0.2.0/1e1',
  ]) {
    assert.throws(() => parseTrustedProxies(value), /TRUSTED_PROXIES/, value);
  }
});

test('trusted hops isolate clients and ignore spoofed entries beyond the first untrusted address', async (t) => {
  const errors = t.mock.method(console, 'error');
  const first = '198.51.100.1';
  const second = '198.51.100.2';
  const login = (client, supplied) => request('auth/login', `${supplied}, ${client}, 192.0.2.8`);
  assert.match((await login(first, '203.0.113.1')).quota, /limit=30, remaining=29,/);
  assert.match((await login(second, '203.0.113.1')).quota, /remaining=29,/);
  assert.match((await login(first, '203.0.113.2')).quota, /remaining=28,/);
  assert.match((await request('auth/register', `${first}, 2001:db8:1::a`)).quota, /remaining=27,/);
  for (let i = 3; i < 30; i++) assert.equal((await login(first, `203.0.113.${i}`)).status, 400);
  const blocked = await login(first, '203.0.113.100');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.data, 'Too many requests, please try again later.');
  assert.equal((await login(second, '203.0.113.100')).status, 400);
  assert.equal(errors.mock.callCount(), 0);
});

test('direct and untrusted peers cannot rotate quotas with forwarded headers', async (t) => {
  const original = app.get('trust proxy');
  t.after(() => app.set('trust proxy', original));
  app.set('trust proxy', parseTrustedProxies(''));
  assert.match((await request('auth/login')).quota, /remaining=29,/);
  assert.match((await request('auth/login', '198.51.100.3')).quota, /remaining=28,/);
  app.set('trust proxy', parseTrustedProxies('192.0.2.0/24'));
  assert.match((await request('auth/login', '198.51.100.4, 192.0.2.8')).quota, /remaining=27,/);
});

test('QR resolution applies its own 300-request client limit before authentication', async () => {
  const scan = (client) => request('qr/resolve', client);
  for (let i = 0; i < 300; i++) assert.equal((await scan('198.51.100.5')).status, 401);
  assert.equal((await scan('198.51.100.5')).status, 429);
  const other = await scan('198.51.100.6');
  assert.equal(other.status, 401);
  assert.match(other.quota, /limit=300, remaining=299,/);
});

test('summary quotas follow verified clients only after authentication and attendee authorization', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
  });
  const uri = replica.getUri();
  assert.equal(new URL(uri).hostname, '127.0.0.1');
  assert.ok(new URL(uri).searchParams.get('replicaSet'));
  const { connectDatabase } = await import('../src/config/db.js');
  await connectDatabase(uri);
  const client = '198.51.100.7';
  async function register(role) {
    const result = await request('auth/register', client, {
      body: { role, fullName: 'Test User', email: `${role}@example.test`, password: randomBytes(16).toString('hex') },
    });
    assert.equal(result.status, 201);
    return result.data.accessToken;
  }
  const attendee = await register('attendee');
  const organizer = await register('organizer');
  const event = await request('events', client, {
    token: organizer,
    body: {
      title: 'Test event', description: 'Proxy test', category: 'Music', venue: 'Test hall',
      startsAt: new Date(Date.now() + 86400000).toISOString(), imageUrl: 'https://example.test/image.png',
    },
  });
  assert.equal(event.status, 201);
  const summary = (ip, token) => request(`events/${event.data.id}/comments/summary`, ip, { token, body: null });
  assert.equal((await summary(client)).status, 401);
  assert.equal((await summary(client, organizer)).status, 403);
  assert.equal((await request('qr/resolve', client, { token: attendee })).status, 403);
  for (let i = 0; i < 10; i++) assert.equal((await summary(client, attendee)).status, 200);
  assert.equal((await summary(client, attendee)).status, 429);
  const other = await summary('198.51.100.8', attendee);
  assert.equal(other.status, 200);
  assert.match(other.quota, /limit=10, remaining=9,/);
});
