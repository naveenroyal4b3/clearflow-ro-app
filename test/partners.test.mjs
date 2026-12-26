import assert from 'node:assert/strict';
import test from 'node:test';
import { businessCommission, partnerSales } from '../src/partners.js';

const row = (overrides = {}) => ({
  partner_id: 'p1', partner_name: 'Ramesh (partner)', partner_code: 'RAMESH', partner_phone: '9000000001',
  business_id: 'b1', business_name: 'Sri Sai Paints', business_phone: '9000000002', signed_up: '2027-01-02T10:00:00Z',
  trial_ends_at: '2027-01-09T10:00:00Z', paid_until: null, plan_interval: null, first_paid_at: null, payments: [], ...overrides
});

test('a yearly plan still active after 30 days earns ₹300 plus 20% of the payment', () => {
  const sale = row({ first_paid_at: '2027-01-10T09:00:00Z', paid_until: '2028-01-13T00:00:00Z', plan_interval: 'yearly', payments: [{ id: 'pay_1', amount: 1999, paid_at: '2027-01-10T09:00:00Z' }] });
  const result = businessCommission(sale, new Date('2027-02-15T00:00:00Z'));
  assert.equal(result.status, 'Converted');
  assert.equal(result.earned, 699.8);
  // The 20% earned in January is paid with the conversion, in February.
  const [partner] = partnerSales([sale], '2027-02', new Date('2027-02-15T00:00:00Z'));
  assert.equal(partner.due, 699.8);
  assert.equal(partnerSales([sale], '2027-01', new Date('2027-02-15T00:00:00Z'))[0].due, 0);
});

test('nothing is earned in the first 30 days, or when the plan lapses before day 30', () => {
  const paid = { first_paid_at: '2027-01-10T09:00:00Z', payments: [{ id: 'pay_1', amount: 199, paid_at: '2027-01-10T09:00:00Z' }] };
  const early = businessCommission(row({ ...paid, paid_until: '2027-02-13T00:00:00Z' }), new Date('2027-01-20T00:00:00Z'));
  assert.equal(early.status, 'Paid, in first 30 days');
  assert.equal(early.earned, 0);
  const lapsed = businessCommission(row({ ...paid, paid_until: '2027-02-05T00:00:00Z' }), new Date('2027-03-01T00:00:00Z'));
  assert.equal(lapsed.status, 'Paid, lapsed in 30 days');
  assert.equal(lapsed.earned, 0);
});

test('monthly payments earn 20% each for 12 months from the first payment', () => {
  const payments = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(Date.UTC(2027, index, 10, 9));
    return { id: `pay_${index}`, amount: 199, paid_at: date.toISOString() };
  });
  const sale = row({ first_paid_at: payments[0].paid_at, paid_until: '2028-03-13T00:00:00Z', plan_interval: 'monthly', payments });
  const result = businessCommission(sale, new Date('2028-03-20T00:00:00Z'));
  assert.equal(result.lines.filter(line => line.kind === 'share').length, 12);
  assert.equal(result.earned, 777.6);
  const [partner] = partnerSales([sale], '2027-06', new Date('2028-03-20T00:00:00Z'));
  assert.equal(partner.due, 39.8);
});

test('partners are listed with their trials, conversions and businesses', () => {
  const now = new Date('2027-01-05T00:00:00Z');
  const list = partnerSales([row(), row({ business_id: 'b2', business_name: 'Vijaya Electricals' }), row({ partner_id: 'p2', partner_name: 'Suresh (partner)', business_id: 'b3' })], '2027-01', now);
  assert.equal(list.length, 2);
  const ramesh = list.find(item => item.id === 'p1');
  assert.equal(ramesh.businesses.length, 2);
  assert.equal(ramesh.trials, 2);
  assert.equal(ramesh.converted, 0);
});
