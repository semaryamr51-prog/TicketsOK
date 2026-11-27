import test from 'node:test';
import assert from 'node:assert/strict';
import { createQrPayload, verifyQrPayload } from '../src/modules/qr/service.js';

const secret = 'unit-test-secret-unit-test-secret-1234';
const code = 'TK_qkB75k-XTBVHTx1UwbeR_bGjbDQx2vbe';

test('round trip: payload → نفس ticketCode', () => {
  const payload = createQrPayload(code, { secret });
  assert.equal(verifyQrPayload(payload, { secret }), code);
});
test('كل تذكرة ليها payload مختلف', () => {
  assert.notEqual(createQrPayload(code, { secret }), createQrPayload('TK_another_ticket_code_0002', { secret }));
});
test('الـ payload مفيهوش غير الكود والتوقيع (مفيش بيانات شخصية)', () => {
  const [version, c, sig] = createQrPayload(code, { secret }).split('.');
  assert.equal(version, 'TKOK1');
  assert.equal(c, code);
  assert.ok(sig.length >= 40);
});
test('تغيير الكود أو التوقيع أو النسخة = INVALID_QR', () => {
  const payload = createQrPayload(code, { secret });
  const [v, c, s] = payload.split('.');
  for (const bad of [`${v}.TK_other_code_value_0001.${s}`, `${v}.${c}.${s.slice(0, -1)}A`, `TKOK2.${c}.${s}`, `${v}.${c}`, '', 'garbage', `${payload}.extra`]) {
    assert.throws(() => verifyQrPayload(bad, { secret }), (e) => e.status === 400 && e.code === 'INVALID_QR');
  }
});
test('توقيع بسر تاني بيترفض', () => {
  const forged = createQrPayload(code, { secret: 'attacker-secret-attacker-secret-0000' });
  assert.throws(() => verifyQrPayload(forged, { secret }), (e) => e.code === 'INVALID_QR');
});
test('مدخلات مش نصية بتترفض', () => {
  for (const bad of [null, undefined, 42, { a: 1 }, ['x']]) {
    assert.throws(() => verifyQrPayload(bad, { secret }), (e) => e.code === 'INVALID_QR');
  }
});
test('بيرفض ticketCode بتنسيق غلط وقت التوليد', () => {
  assert.throws(() => createQrPayload('abc', { secret }), (e) => e.code === 'INVALID_TICKET_CODE');
  assert.throws(() => createQrPayload('TK_a.b.c_long_enough', { secret }), (e) => e.code === 'INVALID_TICKET_CODE');
});
