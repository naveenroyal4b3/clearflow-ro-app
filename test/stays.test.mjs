import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingOn, clashes, dayBoard, guestRegister, nightsBetween, registerCsv, roomCalendar, stayBill } from '../src/stays.js';

const room = (id, overrides = {}) => ({ id, name: id, productId: 'P-ROOM', rate: 1500, beds: 2, status: 'Clean', note: '', order: 0, ...overrides });
const booking = (id, roomId, checkIn, checkOut, overrides = {}) => ({
  id, roomId, customerId: 'C1', checkIn, checkOut, adults: 2, children: 0, status: 'Booked', advance: 0, idType: 'Aadhaar', idNumber: '1234',
  nationality: 'Indian', comingFrom: 'Chennai', goingTo: 'Chennai', purpose: 'Darshan', note: '', checkedInAt: '', checkedOutAt: '', invoiceId: '', ...overrides
});

test('nights count from check-in to check-out, at least one', () => {
  assert.equal(nightsBetween('2027-01-10', '2027-01-13'), 3);
  assert.equal(nightsBetween('2027-01-10', '2027-01-10'), 1);
  assert.equal(nightsBetween('2027-01-31', '2027-02-01'), 1);
});

test('a room cannot be booked twice for the same night; check-out day is free', () => {
  const list = [booking('B1', '101', '2027-01-10', '2027-01-12'), booking('B2', '101', '2027-01-20', '2027-01-21', { status: 'Cancelled' })];
  assert.equal(clashes(list, '101', '2027-01-11', '2027-01-14').length, 1);
  assert.equal(clashes(list, '101', '2027-01-12', '2027-01-14').length, 0);
  assert.equal(clashes(list, '102', '2027-01-10', '2027-01-12').length, 0);
  assert.equal(clashes(list, '101', '2027-01-10', '2027-01-12', 'B1').length, 0);
  assert.equal(clashes(list, '101', '2027-01-20', '2027-01-21').length, 0);
  assert.equal(bookingOn(list, '101', '2027-01-11')?.id, 'B1');
  assert.equal(bookingOn(list, '101', '2027-01-12'), null);
});

test('the calendar and today board show who is where', () => {
  const rooms = [room('102'), room('101'), room('103', { status: 'Maintenance' })];
  const list = [
    booking('B1', '101', '2027-01-10', '2027-01-12', { status: 'Checked in' }),
    booking('B2', '102', '2027-01-11', '2027-01-13'),
    booking('B3', '102', '2027-01-15', '2027-01-16')
  ];
  const calendar = roomCalendar(rooms, list, '2027-01-10', 3);
  assert.deepEqual(calendar.dates, ['2027-01-10', '2027-01-11', '2027-01-12']);
  assert.equal(calendar.rows[0].room.id, '101');
  assert.deepEqual(calendar.rows[0].cells.map(cell => cell.booking?.id || ''), ['B1', 'B1', '']);
  const board = dayBoard(rooms, list, '2027-01-11');
  assert.deepEqual(board.arrivals.map(item => item.id), ['B2']);
  assert.deepEqual(board.inHouse.map(item => item.id), ['B1']);
  assert.deepEqual(board.free.map(item => item.id), []);
  assert.equal(board.occupancy, 67);
  assert.deepEqual(board.upcoming.map(item => item.id), ['B3']);
  assert.deepEqual(dayBoard(rooms, list, '2027-01-12').departures.map(item => item.id), ['B1']);
});

test('check-out bills the nights at the room rate, with extras', () => {
  const lines = stayBill(booking('B1', '101', '2027-01-10', '2027-01-13'), room('101', { rate: 1800 }), [{ productId: 'P-FOOD', qty: 2, price: 120 }, { productId: '', qty: 1, price: 50 }]);
  assert.deepEqual(lines, [{ productId: 'P-ROOM', qty: 3, price: 1800, discount: 0 }, { productId: 'P-FOOD', qty: 2, price: 120, discount: 0 }]);
});

test('the guest register lists checked-in guests in order, as CSV', () => {
  const list = [
    booking('B2', '102', '2027-01-11', '2027-01-12', { status: 'Checked out', comingFrom: 'Bengaluru, KA' }),
    booking('B1', '101', '2027-01-10', '2027-01-12', { status: 'Checked in' }),
    booking('B3', '103', '2027-01-11', '2027-01-12')
  ];
  const rows = guestRegister(list, '2027-01-01', '2027-01-31');
  assert.deepEqual(rows.map(item => item.id), ['B1', 'B2']);
  const csv = registerCsv(rows, () => ({ name: 'Ravi', phone: '9000000000', address: 'Chennai' }), id => `Room ${id}`).split('\n');
  assert.equal(csv.length, 3);
  assert.match(csv[0], /^Sl no,Guest,Phone/);
  assert.match(csv[2], /"Bengaluru, KA"/);
});
