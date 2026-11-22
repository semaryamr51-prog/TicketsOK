import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, validateLogin, validateRegistration } from '../src/shared/validation.js';

test('normalizes email', () => assert.equal(normalizeEmail(' ABC@EXAMPLE.COM '), 'abc@example.com'));
test('valid registration', () => assert.deepEqual(validateRegistration({ fullName: 'Test User', email: 'test@example.com', password: 'SafePass1234', role: 'attendee' }), []));
test('rejects invalid roles and weak passwords', () => assert.ok(validateRegistration({ fullName: 'T', email: 'bad', password: 'abc', role: 'admin' }).length >= 3));
test('valid login', () => assert.deepEqual(validateLogin({ email: 'a@b.com', password: 'p' }), []));
test('rejects missing login password', () => assert.ok(validateLogin({ email: 'a@b.com', password: '' }).length));
