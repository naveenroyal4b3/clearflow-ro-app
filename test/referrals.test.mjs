import assert from 'node:assert/strict';
import test from 'node:test';
import { referralProgress, referralRules } from '../src/referrals.js';

test('10 paying referrals earn 1 free month; 120 earn a year', () => {
  assert.deepEqual(referralRules, { per: 10, months: 1 });
  assert.equal(120 / referralRules.per * referralRules.months, 12);
});

test('progress shows how many more are needed for the next free month', () => {
  assert.deepEqual(referralProgress({ signed_up: 14, paying: 7, months_given: 0, is_partner: false }), { signedUp: 14, paying: 7, partner: false, months: 0, toNext: 3 });
  assert.equal(referralProgress({ signed_up: 30, paying: 20, months_given: 2 }).toNext, 10);
  assert.equal(referralProgress({ paying: 121, months_given: 12 }).toNext, 9);
  assert.equal(referralProgress(null).toNext, 10);
});

test('partners earn commission, not free months', () => {
  const partner = referralProgress({ signed_up: 40, paying: 25, months_given: 0, is_partner: true });
  assert.equal(partner.partner, true);
  assert.equal(partner.toNext, 0);
});
