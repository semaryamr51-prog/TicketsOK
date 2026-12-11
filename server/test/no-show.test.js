import test from 'node:test';
import assert from 'node:assert/strict';
import { assertNoShowEligible } from '../src/modules/feedback-ai/no-show.js';

const startsAt = new Date('2026-11-30T12:00:00Z');
const event = { status: 'published', startsAt };
const ineligible = (error) => error.status === 409 && error.code === 'NO_SHOW_NOT_ELIGIBLE';

test('no-show is eligible exactly at event start', () => {
  assert.doesNotThrow(() => assertNoShowEligible(event, { now: startsAt.getTime() }));
});

test('no-show rejects the millisecond before event start', () => {
  assert.throws(() => assertNoShowEligible(event, { now: startsAt.getTime() - 1 }), ineligible);
});

test('no-show is eligible immediately after event start', () => {
  assert.doesNotThrow(() => assertNoShowEligible(event, { now: startsAt.getTime() + 1 }));
});

test('cancelled events remain ineligible at and after event start', () => {
  for (const now of [startsAt.getTime(), startsAt.getTime() + 86_400_000]) {
    assert.throws(() => assertNoShowEligible({ ...event, status: 'cancelled' }, { now }), ineligible);
  }
});
