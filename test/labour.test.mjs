import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, dayValue, paySheet, paySheetText, weekStart, workerBalance } from '../src/labour.js';

const workers = [{ id: 'W1', name: 'Ramesh', dailyWage: 800 }, { id: 'W2', name: 'Anjali', dailyWage: 500 }, { id: 'W3', name: 'Idle', dailyWage: 600 }];
const day = (workerId, date, status, wage) => ({ workerId, date, status, wage });
const attendance = [
  day('W1', '2027-01-04', 'Present', 800), day('W1', '2027-01-05', 'Present', 800), day('W1', '2027-01-06', 'Half day', 800), day('W1', '2027-01-07', 'Absent', 800),
  // A wage rise mid-week: earlier days keep their wage.
  day('W1', '2027-01-08', 'Present', 900),
  day('W2', '2026-12-31', 'Present', 500), day('W2', '2027-01-04', 'Present', 500)
];
const payments = [
  { workerId: 'W1', date: '2027-01-05', amount: 1000, kind: 'Advance' },
  { workerId: 'W2', date: '2027-01-02', amount: 500, kind: 'Wages' },
  { workerId: 'W3', date: '2027-01-06', amount: 2000, kind: 'Advance' }
];

test('a half day counts half, an absence nothing', () => {
  assert.deepEqual(['Present', 'Half day', 'Absent', ''].map(dayValue), [1, 0.5, 0, 0]);
});

test('weeks run Monday to Sunday', () => {
  assert.equal(weekStart('2027-01-06'), '2027-01-04');
  assert.equal(weekStart('2027-01-04'), '2027-01-04');
  assert.equal(weekStart('2027-01-10'), '2027-01-04');
  assert.equal(addDays('2027-01-04', 6), '2027-01-10');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
});

test('a worker is owed the days worked at each day’s wage, less what was paid', () => {
  assert.deepEqual(workerBalance('W1', attendance, payments), { earned: 2900, paid: 1000, due: 1900 });
  assert.deepEqual(workerBalance('W2', attendance, payments, '2027-01-03'), { earned: 500, paid: 500, due: 0 });
  assert.deepEqual(workerBalance('W3', attendance, payments), { earned: 0, paid: 2000, due: -2000 });
});

test('the weekly pay sheet shows the week and the balance at its end', () => {
  const rows = paySheet(workers, attendance, payments, '2027-01-04', '2027-01-10');
  assert.deepEqual(rows, [
    { workerId: 'W2', name: 'Anjali', days: 1, earned: 500, advances: 0, paid: 0, balance: 500 },
    // An advance not yet worked off shows as a minus balance.
    { workerId: 'W3', name: 'Idle', days: 0, earned: 0, advances: 2000, paid: 0, balance: -2000 },
    { workerId: 'W1', name: 'Ramesh', days: 3.5, earned: 2900, advances: 1000, paid: 0, balance: 1900 }
  ]);
  const text = paySheetText(rows, { title: 'Pay sheet', line: row => `${row.name}: ${row.balance}`, total: 'Done' });
  assert.equal(text, 'Pay sheet\n\nAnjali: 500\nIdle: -2000\nRamesh: 1900\n\nDone');
});
