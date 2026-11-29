import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createQrPayload, verifyQrPayload } from '../src/modules/qr/service.js';

const secret = 'unit-test-secret-unit-test-secret-1234';
const code = 'TK_qkB75k-XTBVHTx1UwbeR_bGjbDQx2vbe';

test('round trip returns the same ticket code', () => {
  const payload = createQrPayload(code, { secret });
  assert.equal(verifyQrPayload(payload, { secret }), code);
});
test('each ticket gets a different payload', () => {
  assert.notEqual(createQrPayload(code, { secret }), createQrPayload('TK_another_ticket_code_0002', { secret }));
});
test('payload contains only version, ticket code and signature', () => {
  const [version, c, sig] = createQrPayload(code, { secret }).split('.');
  assert.equal(version, 'TKOK1');
  assert.equal(c, code);
  assert.ok(sig.length >= 40);
});
test('tampered code, signature or version is rejected', () => {
  const payload = createQrPayload(code, { secret });
  const [v, c, s] = payload.split('.');
  for (const bad of [`${v}.TK_other_code_value_0001.${s}`, `${v}.${c}.${s.slice(0, -1)}A`, `TKOK2.${c}.${s}`, `${v}.${c}`, '', 'garbage', `${payload}.extra`]) {
    assert.throws(() => verifyQrPayload(bad, { secret }), (e) => e.status === 400 && e.code === 'INVALID_QR');
  }
});
test('payload signed with another secret is rejected', () => {
  const forged = createQrPayload(code, { secret: 'attacker-secret-attacker-secret-0000' });
  assert.throws(() => verifyQrPayload(forged, { secret }), (e) => e.code === 'INVALID_QR');
});
test('non-string input is rejected', () => {
  for (const bad of [null, undefined, 42, { a: 1 }, ['x']]) {
    assert.throws(() => verifyQrPayload(bad, { secret }), (e) => e.code === 'INVALID_QR');
  }
});
test('invalid ticket code format is rejected at generation', () => {
  assert.throws(() => createQrPayload('abc', { secret }), (e) => e.code === 'INVALID_TICKET_CODE');
  assert.throws(() => createQrPayload('TK_a.b.c_long_enough', { secret }), (e) => e.code === 'INVALID_TICKET_CODE');
  assert.throws(() => createQrPayload('a'.repeat(129), { secret }), (e) => e.code === 'INVALID_TICKET_CODE');
  assert.throws(() => createQrPayload('has space in the code 123', { secret }), (e) => e.code === 'INVALID_TICKET_CODE');
});
test('accepts the 48-character hexadecimal codes issued by M4', () => {
  const m4Code = '46ee7e2ac86fc2adaac944cf2813bad01934b774af3215b5';
  assert.equal(m4Code.length, 48);
  const payload = createQrPayload(m4Code, { secret });
  assert.equal(payload.split('.').length, 3);
  assert.equal(verifyQrPayload(payload, { secret }), m4Code);
});
test('a code generated with randomBytes(24) hex round trips', () => {
  const code = randomBytes(24).toString('hex');
  assert.equal(verifyQrPayload(createQrPayload(code, { secret }), { secret }), code);
});
test('a forged signature on an M4 style code is rejected', () => {
  const m4Code = '46ee7e2ac86fc2adaac944cf2813bad01934b774af3215b5';
  const [v, c, s] = createQrPayload(m4Code, { secret }).split('.');
  assert.throws(() => verifyQrPayload(`${v}.${c}.${s.slice(0, -1)}A`, { secret }), (e) => e.code === 'INVALID_QR');
  assert.throws(() => verifyQrPayload(`${v}.${m4Code.replace(/.$/, '0')}.${s}`, { secret }), (e) => e.code === 'INVALID_QR');
});
