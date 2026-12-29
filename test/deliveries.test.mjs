import assert from 'node:assert/strict';
import test from 'node:test';
import { depositHeld, jarsHeld, monthlyBills, regularCustomers } from '../src/deliveries.js';

const delivery = (id, customerId, date, qty, empties = 0, documentId = '') => ({ id, customerId, productId: 'P-CAN', date, qty, empties, note: '', documentId });
const deliveries = [
  delivery('D1', 'C1', '2027-01-02', 2, 0),
  delivery('D2', 'C1', '2027-01-03', 2, 2),
  delivery('D3', 'C1', '2027-01-04', 1, 2),
  delivery('D4', 'C2', '2027-01-04', 5, 0),
  delivery('D5', 'C2', '2026-12-20', 3, 3, 'INV-26-27-0009')
];
const products = [{ id: 'P-CAN', customer: 40, gst: 5 }];

test('a customer holds the cans delivered less the empties returned', () => {
  assert.equal(jarsHeld(deliveries, 'C1'), 1);
  assert.equal(jarsHeld(deliveries, 'C2'), 5);
  assert.equal(jarsHeld(deliveries, 'C3'), 0);
});

test('deposits add up, with refunds taken off', () => {
  const deposits = [
    { id: 'J1', customerId: 'C1', date: '2027-01-02', jars: 2, amount: 300, method: 'Cash', note: '' },
    { id: 'J2', customerId: 'C1', date: '2027-01-20', jars: -1, amount: -150, method: 'Cash', note: 'one jar back' }
  ];
  assert.deepEqual(depositHeld(deposits, 'C1'), { amount: 150, jars: 1 });
});

test('the day list has the customers delivered to in the last 30 days', () => {
  const customers = [{ id: 'C2', name: 'Lakshmi' }, { id: 'C1', name: 'Anand' }, { id: 'C3', name: 'Ravi' }];
  assert.deepEqual(regularCustomers(deliveries, customers, '2027-01-10').map(item => item.id), ['C1', 'C2']);
  assert.deepEqual(regularCustomers(deliveries, customers, '2027-03-01').map(item => item.id), []);
});

test('a monthly bill counts only unbilled cans of that month, at the customer price', () => {
  const bills = monthlyBills(deliveries, products, '2027-01', true);
  const anand = bills.find(item => item.customerId === 'C1');
  assert.equal(anand.cans, 5);
  assert.equal(anand.days, 3);
  assert.deepEqual(anand.lines, [{ productId: 'P-CAN', qty: 5, price: 40, gst: 5 }]);
  assert.equal(anand.total, 210);
  assert.deepEqual(anand.deliveryIds, ['D1', 'D2', 'D3']);
  // December's delivery is already billed.
  assert.equal(monthlyBills(deliveries, products, '2026-12', true).length, 0);
  // Without GST the total is the price alone.
  assert.equal(monthlyBills(deliveries, products, '2027-01', false).find(item => item.customerId === 'C1').total, 200);
});
