import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from '../src/modules/auth/passwords.js';

process.env.JWT_SECRET ||= 'auth-integration-test-secret-at-least-32-chars';
let memoryServer;
let server;
let baseUrl;
let User;
let recoverAccountPassword;
let sequence = 0;
const authTest = (name, run) => test(name, { timeout: 30_000 }, run);

before(async () => {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  memoryServer = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  ({ User } = await import('../src/models/User.js'));
  ({ recoverAccountPassword } = await import('../src/modules/auth/recovery.js'));
  const { connectDatabase } = await import('../src/config/db.js');
  await connectDatabase(memoryServer.getUri());
  const { app } = await import('../src/app.js');
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}, { timeout: 60_000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}, { timeout: 15_000 });

async function request(path, body) {
  const response = await fetch(`${baseUrl}/api/auth/${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, body: await response.json() };
}

async function account(passwordHash) {
  sequence += 1;
  return User.create({ fullName: 'Authentication Test', email: `auth-${sequence}@example.test`, role: 'attendee', passwordHash });
}

const storedHash = async (user) => (await User.findById(user._id).select('+passwordHash')).passwordHash;

authTest('registration retains 8–128 string-length policy and stores full versioned Unicode passwords', async () => {
  for (const password of ['a'.repeat(7), 'a'.repeat(129), '😀'.repeat(65)]) {
    assert.equal((await request('register', { fullName: 'Registration Test', email: 'invalid@example.test', role: 'attendee', password })).status, 400);
  }
  for (const [index, password] of ['é'.repeat(128), '😀'.repeat(64), 'a'.repeat(8)].entries()) {
    const email = `registration-${index}@example.test`;
    const response = await request('register', { fullName: 'Registration Test', email, role: 'attendee', password });
    assert.equal(response.status, 201);
    assert.ok(response.body.accessToken);
    assert.equal(response.body.user.passwordHash, undefined);
    const user = await User.findOne({ email });
    assert.match(await storedHash(user), /^scrypt-v1\$/);
    assert.equal((await request('login', { email, password })).status, 200);
    assert.equal((await request('login', { email, password: `${password.slice(0, -1)}z` })).status, 401);
  }
});

authTest('login rejects suffix collisions beyond bcrypt byte 72', async () => {
  const password = `${'x'.repeat(72)}A`;
  const user = await account(await hashPassword(password));
  assert.equal((await request('login', { email: user.email, password: `${'x'.repeat(72)}B` })).status, 401);
  assert.equal((await request('login', { email: user.email, password })).status, 200);
});

authTest('legacy login migrates only after successful unambiguous authentication', async () => {
  const password = 'é'.repeat(35);
  const legacy = await bcrypt.hash(password, 4);
  const user = await account(legacy);
  assert.equal((await request('login', { email: user.email, password: 'incorrect' })).status, 401);
  assert.equal(await storedHash(user), legacy);
  assert.equal((await request('login', { email: user.email.toUpperCase(), password })).status, 200);
  assert.match(await storedHash(user), /^scrypt-v1\$/);
  assert.equal((await verifyPassword(password, await storedHash(user))).valid, true);
});

authTest('ambiguous legacy accounts can recover without exposing account existence in login errors', async () => {
  const password = `${'x'.repeat(72)}A`;
  const legacy = await bcrypt.hash(password, 4);
  const user = await account(legacy);
  const blocked = await request('login', { email: user.email, password });
  const unknown = await request('login', { email: 'unknown@example.test', password });
  assert.equal(blocked.status, 401);
  assert.deepEqual(blocked, unknown);
  assert.match(blocked.body.error.message, /authorized operator/);
  assert.equal(await storedHash(user), legacy);
  await assert.rejects(recoverAccountPassword({ email: user.email, password: 'short' }), { code: 'VALIDATION_ERROR' });
  assert.equal(await storedHash(user), legacy);
  const replacement = '😀'.repeat(64);
  const result = await recoverAccountPassword({ email: ` ${user.email.toUpperCase()} `, password: replacement });
  assert.equal(result.id, String(user._id));
  assert.equal((await request('login', { email: user.email, password: replacement })).status, 200);
  assert.equal((await verifyPassword(password, await storedHash(user))).valid, false);
  await assert.rejects(recoverAccountPassword({ email: 'missing@example.test', password: replacement }), { code: 'USER_NOT_FOUND' });
});

authTest('malformed stored hashes produce controlled credential errors without mutation', async () => {
  for (const hash of ['invalid', `scrypt-v1$${'0'.repeat(32)}$broken`, `$2b$99$${'A'.repeat(53)}`]) {
    const user = await account(hash);
    const response = await request('login', { email: user.email, password: 'Password-test' });
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(await storedHash(user), hash);
  }
});

authTest('a recovery racing legacy migration prevents authentication with the replaced password', async (t) => {
  const password = 'Legacy-password';
  const user = await account(await bcrypt.hash(password, 4));
  const replacement = await hashPassword('Recovered-password');
  const updateOne = User.updateOne.bind(User);
  t.mock.method(User, 'updateOne', async (...args) => {
    await updateOne({ _id: user._id }, { $set: { passwordHash: replacement } });
    return updateOne(...args);
  });
  assert.equal((await request('login', { email: user.email, password })).status, 401);
  assert.equal(await storedHash(user), replacement);
});

authTest('simultaneous unambiguous legacy logins preserve the winning versioned hash', async () => {
  const password = 'Concurrent-password';
  const user = await account(await bcrypt.hash(password, 4));
  const results = await Promise.all([request('login', { email: user.email, password }), request('login', { email: user.email, password })]);
  assert.deepEqual(results.map((result) => result.status), [200, 200]);
  assert.match(await storedHash(user), /^scrypt-v1\$/);
});

authTest('recovery rejects a competing password change rather than overwriting it', async (t) => {
  const user = await account(await hashPassword('Original-password'));
  const replacement = await hashPassword('Competing-password');
  const updateOne = User.updateOne.bind(User);
  t.mock.method(User, 'updateOne', async (...args) => {
    await updateOne({ _id: user._id }, { $set: { passwordHash: replacement } });
    return updateOne(...args);
  });
  await assert.rejects(recoverAccountPassword({ email: user.email, password: 'Requested-password' }), { code: 'RECOVERY_CONFLICT' });
  assert.equal(await storedHash(user), replacement);
});

authTest('recovery updates only the selected account and preserves its role and identity', async () => {
  const hash = await hashPassword('Original-password');
  const selected = await account(hash);
  const other = await account(hash);
  await recoverAccountPassword({ email: selected.email, password: 'Recovered-password' });
  const fresh = await User.findById(selected._id).select('+passwordHash');
  assert.equal((await verifyPassword('Recovered-password', fresh.passwordHash)).valid, true);
  assert.equal((await verifyPassword('Original-password', fresh.passwordHash)).valid, false);
  assert.equal(fresh.role, selected.role);
  assert.equal(fresh.email, selected.email);
  assert.equal(fresh.fullName, selected.fullName);
  assert.equal(await storedHash(other), hash);
});

authTest('operator recovery refuses noninteractive execution before connecting to a database', async () => {
  await assert.rejects(promisify(execFile)(process.execPath, ['scripts/recover-password.js'], {
    cwd: new URL('..', import.meta.url), env: { ...process.env, MONGODB_URI: memoryServer.getUri() }, timeout: 5000, killSignal: 'SIGKILL',
  }), (error) => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /Recovery failed or was cancelled/);
    assert.ok(!error.stdout.includes('MongoDB connected'));
    return true;
  });
});
