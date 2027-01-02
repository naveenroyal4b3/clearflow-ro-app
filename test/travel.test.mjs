import assert from 'node:assert/strict';
import test from 'node:test';
import { billableKm, kmRun, paperAlerts, travelBoard, tripBill, tripClashes, tripDays, tripQty, tripsInMonth } from '../src/travel.js';

const vehicle = (id, overrides = {}) => ({ id, name: id, regNumber: '', kind: 'Sedan', seats: 4, productId: 'P-KM', rate: 12, status: 'Available', insuranceUntil: '', permitUntil: '', fitnessUntil: '', pollutionUntil: '', note: '', order: 0, ...overrides });
const trip = (id, start, end, overrides = {}) => ({
  id, customerId: 'C1', billing: 'Per km', productId: 'P-KM', vehicleId: 'V1', driverId: 'D1', packageId: '', start, end, pickup: 'Tirupati', destination: 'Chennai',
  passengers: 3, status: 'Booked', rate: 12, minKm: 0, startKm: null, endKm: null, tolls: 0, advance: 0, startedAt: '', endedAt: '', invoiceId: '', note: '', ...overrides
});

test('trip days count both the start and the end day', () => {
  assert.equal(tripDays('2027-01-10', '2027-01-10'), 1);
  assert.equal(tripDays('2027-01-10', '2027-01-12'), 3);
  assert.equal(tripDays('2027-01-31', '2027-02-01'), 2);
  assert.equal(tripDays('2027-01-12', '2027-01-10'), 1);
});

test('a vehicle or driver cannot be on two trips the same day', () => {
  const list = [trip('T1', '2027-01-10', '2027-01-12'), trip('T2', '2027-01-20', '2027-01-21', { status: 'Cancelled' }), trip('T3', '2027-01-25', '2027-01-25', { vehicleId: 'V2', driverId: 'D2' })];
  const clash = tripClashes(list, { vehicleId: 'V1', driverId: 'D2', start: '2027-01-12', end: '2027-01-14' });
  assert.deepEqual(clash.vehicle.map(item => item.id), ['T1']);
  assert.equal(clash.driver.length, 0);
  assert.equal(tripClashes(list, { vehicleId: 'V1', start: '2027-01-13', end: '2027-01-14' }).vehicle.length, 0);
  assert.equal(tripClashes(list, { vehicleId: 'V1', start: '2027-01-10', end: '2027-01-12' }, 'T1').vehicle.length, 0);
  assert.equal(tripClashes(list, { vehicleId: 'V1', start: '2027-01-20', end: '2027-01-21' }).vehicle.length, 0);
  assert.deepEqual(tripClashes(list, { driverId: 'D2', start: '2027-01-24', end: '2027-01-26' }).driver.map(item => item.id), ['T3']);
  assert.equal(tripClashes(list, { start: '2027-01-10', end: '2027-01-12' }).vehicle.length, 0);
});

test('km bills the meter reading, but at least the minimum km a day', () => {
  const local = trip('T1', '2027-01-10', '2027-01-10', { startKm: 45200, endKm: 45290 });
  assert.equal(kmRun(local), 90);
  assert.equal(billableKm(local), 90);
  const outstation = trip('T2', '2027-01-10', '2027-01-12', { startKm: 1000, endKm: 1500, minKm: 250 });
  assert.equal(billableKm(outstation), 750);
  assert.equal(billableKm({ ...outstation, endKm: 2000 }), 1000);
  assert.equal(kmRun(trip('T3', '2027-01-10', '2027-01-10')), 0);
  assert.equal(tripQty({ ...outstation, billing: 'Per day' }), 3);
  assert.equal(tripQty({ ...outstation, billing: 'Fixed fare' }), 1);
  assert.equal(tripQty({ ...outstation, billing: 'Per person', passengers: 6 }), 6);
});

test('the trip bill has the fare, bata, tolls and extras', () => {
  const done = trip('T1', '2027-01-10', '2027-01-11', { startKm: 100, endKm: 700, rate: 14, tolls: 340 });
  assert.deepEqual(tripBill(done, { bataProductId: 'P-BATA', bata: 400, tollProductId: 'P-TOLL', extras: [{ productId: 'P-X', qty: 2, price: 100 }, { productId: '', qty: 1, price: 5 }] }), [
    { productId: 'P-KM', qty: 600, price: 14, discount: 0 },
    { productId: 'P-BATA', qty: 2, price: 400, discount: 0 },
    { productId: 'P-TOLL', qty: 1, price: 340, discount: 0 },
    { productId: 'P-X', qty: 2, price: 100, discount: 0 }
  ]);
  assert.equal(tripBill(done).length, 1);
  assert.equal(tripBill({ ...done, tolls: 0 }, { tollProductId: 'P-TOLL', bataProductId: 'P-BATA', bata: 0 }).length, 1);
});

test('today board and paper alerts', () => {
  const vehicles = [vehicle('V2', { order: 2 }), vehicle('V1', { order: 1, insuranceUntil: '2027-01-05', permitUntil: '2027-03-01' }), vehicle('V3', { status: 'Maintenance', pollutionUntil: '2027-02-01' })];
  const list = [
    trip('T1', '2027-01-09', '2027-01-11', { status: 'On trip' }),
    trip('T2', '2027-01-11', '2027-01-11', { vehicleId: 'V2' }),
    trip('T3', '2027-01-12', '2027-01-15', { vehicleId: 'V2' }),
    trip('T4', '2027-01-08', '2027-01-09', { status: 'Completed' })
  ];
  const board = travelBoard(vehicles, list, '2027-01-11');
  assert.deepEqual(board.toStart.map(item => item.id), ['T2']);
  assert.deepEqual(board.onTrip.map(item => item.id), ['T1']);
  assert.deepEqual(board.dueBack.map(item => item.id), ['T1']);
  assert.deepEqual(board.upcoming.map(item => item.id), ['T3']);
  assert.equal(board.busy, 2);
  assert.deepEqual(board.free.map(item => item.id), []);
  const alerts = paperAlerts(vehicles, [{ id: 'D1', name: 'Ravi', phone: '', licenceNumber: '', licenceUntil: '2027-01-20', bata: 0, active: true, note: '' }, { id: 'D2', name: 'Old', phone: '', licenceNumber: '', licenceUntil: '2026-01-01', bata: 0, active: false, note: '' }], '2027-01-11');
  assert.deepEqual(alerts.map(item => `${item.name} ${item.paper} ${item.expired}`), ['V1 Insurance true', 'Ravi Driving licence false', 'V3 Pollution (PUC) false']);
  assert.deepEqual(tripsInMonth(list, '2027-01').map(item => item.id), ['T4', 'T1', 'T2', 'T3']);
});
