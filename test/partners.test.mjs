import assert from 'node:assert/strict';
import test from 'node:test';
import { businessCommission, partnerSales } from '../src/partners.js';

const row = (overrides = {}) => ({
  partner_id: 'p1', partner_name: 'Ramesh (partner)', partner_code: 'RAMESH', partner_phone: '9000000001',
  business_id: 'b1', business_name: 'Sri Sai Paints', business_phone: '9000000002', signed_up: '2027-01-02T10:00:00Z',
  trial_ends_at: '2027-01-09T10:00:00Z', paid_until: null, plan_interval: null, first_paid_at: null, payments: [], ...overrides
});

test('a yearly plan earns 20% of the payment, due in the month it was paid', () => {
  const sale = row({ first_paid_at: '2027-01-10T09:00:00Z', paid_until: '2028-01-13T00:00:00Z', plan_interval: 'yearly', payments: [{ id: 'pay_1', amount: 1999, paid_at: '2027-01-10T09:00:00Z' }] });
  const now = new Date('2027-02-15T00:00:00Z');
  const result = businessCommission(sale, now);
  assert.equal(result.status, 'Paying');
  assert.equal(result.earned, 399.8);
  assert.equal(partnerSales([sale], '2027-01', now)[0].due, 399.8);
  assert.equal(partnerSales([sale], '2027-02', now)[0].due, 0);
});

test('a business that stopped paying keeps what it earned, and earns no more', () => {
  const sale = row({ first_paid_at: '2027-01-10T09:00:00Z', paid_until: '2027-02-13T00:00:00Z', payments: [{ id: 'pay_1', amount: 199, paid_at: '2027-01-10T09:00:00Z' }] });
  const result = businessCommission(sale, new Date('2027-03-01T00:00:00Z'));
  assert.equal(result.status, 'Lapsed');
  assert.equal(result.earned, 39.8);
});

test('only the first payment earns commission; renewals earn nothing', () => {
  const payments = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(Date.UTC(2027, index, 10, 9));
    return { id: `pay_${index}`, amount: 199, paid_at: date.toISOString() };
  });
  const sale = row({ first_paid_at: payments[0].paid_at, paid_until: '2028-03-13T00:00:00Z', plan_interval: 'monthly', payments });
  const result = businessCommission(sale, new Date('2028-03-20T00:00:00Z'));
  assert.equal(result.lines.length, 1);
  assert.equal(result.earned, 39.8);
  assert.equal(partnerSales([sale], '2027-01', new Date('2028-03-20T00:00:00Z'))[0].due, 39.8);
  assert.equal(partnerSales([sale], '2027-06', new Date('2028-03-20T00:00:00Z'))[0].due, 0);
});

test('partners are listed with their trials, paying businesses and businesses', () => {
  const now = new Date('2027-01-05T00:00:00Z');
  const list = partnerSales([row(), row({ business_id: 'b2', business_name: 'Vijaya Electricals' }), row({ partner_id: 'p2', partner_name: 'Suresh (partner)', business_id: 'b3' })], '2027-01', now);
  assert.equal(list.length, 2);
  const ramesh = list.find(item => item.id === 'p1');
  assert.equal(ramesh.businesses.length, 2);
  assert.equal(ramesh.trials, 2);
  assert.equal(ramesh.paying, 0);
  assert.equal(ramesh.earned, 0);
});
