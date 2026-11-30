import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from '../src/modules/auth/passwords.js';

test('versioned password hashes preserve differences after byte 72', async () => {
  const prefix = 'x'.repeat(72);
  const hash = await hashPassword(`${prefix}A`);
  assert.equal((await verifyPassword(`${prefix}A`, hash)).valid, true);
  assert.equal((await verifyPassword(`${prefix}B`, hash)).valid, false);
});

test('versioned password hashes preserve Unicode bytes, null bytes and the 128-character boundary', async () => {
  for (const password of ['é'.repeat(64), '😀'.repeat(64), 'a'.repeat(128), 'prefix\0suffix']) {
    const hash = await hashPassword(password);
    assert.equal((await verifyPassword(password, hash)).valid, true);
    assert.equal((await verifyPassword(`${password.slice(0, -1)}z`, hash)).valid, false);
  }
});

test('password hashes use distinct salts and reject malformed or unknown versions', async () => {
  const first = await hashPassword('Password-test');
  const second = await hashPassword('Password-test');
  assert.notEqual(first, second);
  for (const hash of [null, '', 'invalid', first.replace('v1', 'v2'), first.slice(0, -1), `$2b$00$${'A'.repeat(53)}`, `$2b$99$${'A'.repeat(53)}`]) {
    assert.equal((await verifyPassword('Password-test', hash)).valid, false);
  }
});

test('versioned password hashes distinguish unpaired surrogates from replacement characters', async () => {
  const password = 'Password-\ud800';
  const hash = await hashPassword(password);
  assert.equal((await verifyPassword(password, hash)).valid, true);
  assert.equal((await verifyPassword('Password-\ud801', hash)).valid, false);
  assert.equal((await verifyPassword('Password-\ufffd', hash)).valid, false);
});

test('unambiguous legacy passwords verify and request an upgrade only after success', async () => {
  const password = 'é'.repeat(35);
  const hash = await bcrypt.hash(password, 4);
  assert.deepEqual(await verifyPassword(password, hash), { valid: true, needsUpgrade: true, requiresRecovery: false });
  assert.deepEqual(await verifyPassword('incorrect', hash), { valid: false, needsUpgrade: false, requiresRecovery: false });
});

test('ambiguous legacy passwords at or beyond byte 72 require recovery', async () => {
  for (const password of ['x'.repeat(72), `${'x'.repeat(72)}A`, 'é'.repeat(36), '😀'.repeat(18)]) {
    const hash = await bcrypt.hash(password, 4);
    assert.deepEqual(await verifyPassword(password, hash), { valid: false, needsUpgrade: false, requiresRecovery: true });
  }
});

test('legacy malformed Unicode inputs fail safely while valid surrogate pairs can migrate', async () => {
  const hash = await bcrypt.hash('Password-test', 4);
  assert.equal((await verifyPassword('Password-\ud800', hash)).valid, false);
  const valid = 'Password-😀';
  assert.equal((await verifyPassword(valid, await bcrypt.hash(valid, 4))).needsUpgrade, true);
});
