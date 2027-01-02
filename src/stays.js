// @ts-check
// Homestays, hotels and lodges: rooms, bookings (stays) and the guest register. Shared by the
// website and the app. A booking holds one room for nights from check-in up to (not including)
// check-out. Checking out bills the nights at the room's rate and marks the room for cleaning.

import { addDays } from './labour.js';

export { addDays };
export const bookingStatuses = ['Booked', 'Checked in', 'Checked out', 'Cancelled'];
export const roomStatuses = ['Clean', 'Dirty', 'Maintenance'];
export const idTypes = ['Aadhaar', 'Driving licence', 'Passport', 'Voter ID', 'PAN', 'Other'];
export const nationalities = ['Indian', 'Foreign'];
export const stayTrades = ['stays'];

/** @typedef {{ id: string, name: string, productId: string, rate: number, beds: number, status: string, note: string, order: number }} Room */
/** @typedef {{ id: string, roomId: string, customerId: string, checkIn: string, checkOut: string, adults: number, children: number, status: string, advance: number, idType: string, idNumber: string, nationality: string, comingFrom: string, goingTo: string, purpose: string, note: string, checkedInAt: string, checkedOutAt: string, invoiceId: string }} Booking */

/** Nights between check-in and check-out; at least one. @param {string} checkIn @param {string} checkOut */
export function nightsBetween(checkIn, checkOut) {
  const nights = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
  return Number.isFinite(nights) && nights > 0 ? nights : 1;
}

/** A booking that still holds its room. @param {Booking} booking */
export const holdsRoom = booking => booking.status === 'Booked' || booking.status === 'Checked in';

/**
 * Bookings of this room that overlap the nights from checkIn to checkOut (other than exceptId).
 * @param {Booking[]} bookings @param {string} roomId @param {string} checkIn @param {string} checkOut @param {string} [exceptId]
 */
export function clashes(bookings, roomId, checkIn, checkOut, exceptId = '') {
  return bookings.filter(item => item.id !== exceptId && item.roomId === roomId && holdsRoom(item) && checkIn < item.checkOut && item.checkIn < checkOut);
}

/** The booking holding this room on the night of this date, if any. @param {Booking[]} bookings @param {string} roomId @param {string} date */
export function bookingOn(bookings, roomId, date) {
  return bookings.find(item => item.roomId === roomId && holdsRoom(item) && item.checkIn <= date && date < item.checkOut) || null;
}

/** Rooms in their order, then by name. @param {Room[]} rooms */
export function sortedRooms(rooms) {
  return [...rooms].sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/**
 * Each room with who holds it on each of the days from start.
 * @param {Room[]} rooms @param {Booking[]} bookings @param {string} start @param {number} days
 */
export function roomCalendar(rooms, bookings, start, days) {
  const dates = Array.from({ length: days }, (_, index) => addDays(start, index));
  return { dates, rows: sortedRooms(rooms).map(room => ({ room, cells: dates.map(date => ({ date, booking: bookingOn(bookings, room.id, date) })) })) };
}

/**
 * Today at a glance: who arrives and leaves, who is staying, free rooms and occupancy.
 * @param {Room[]} rooms @param {Booking[]} bookings @param {string} today
 */
export function dayBoard(rooms, bookings, today) {
  const arrivals = bookings.filter(item => item.status === 'Booked' && item.checkIn <= today && today < item.checkOut);
  const departures = bookings.filter(item => item.status === 'Checked in' && item.checkOut <= today);
  const inHouse = bookings.filter(item => item.status === 'Checked in');
  const held = new Set(rooms.filter(room => bookingOn(bookings, room.id, today)).map(room => room.id));
  const free = sortedRooms(rooms).filter(room => !held.has(room.id) && room.status !== 'Maintenance');
  const upcoming = bookings.filter(item => item.status === 'Booked' && item.checkIn > today).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  return { arrivals, departures, inHouse, free, upcoming, occupancy: rooms.length ? Math.round(held.size / rooms.length * 100) : 0, dirty: rooms.filter(room => room.status === 'Dirty') };
}

/**
 * The invoice lines for a stay: the nights at the room's rate, and any extras.
 * @param {Booking} booking @param {Room} room @param {{ productId: string, qty: number, price: number }[]} [extras]
 */
export function stayBill(booking, room, extras = []) {
  const nights = nightsBetween(booking.checkIn, booking.checkOut);
  return [{ productId: room.productId, qty: nights, price: room.rate, discount: 0 }, ...extras.filter(item => item.productId && item.qty > 0).map(item => ({ productId: item.productId, qty: item.qty, price: item.price, discount: 0 }))];
}

/**
 * The guest register (the book lodges keep for the police): every guest who checked in between
 * these dates, oldest first.
 * @param {Booking[]} bookings @param {string} from @param {string} to
 */
export function guestRegister(bookings, from, to) {
  return bookings
    .filter(item => (item.status === 'Checked in' || item.status === 'Checked out') && item.checkIn >= from && item.checkIn <= to)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || (a.checkedInAt || '').localeCompare(b.checkedInAt || ''));
}

/** @param {string} value */
const csvCell = value => /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/**
 * The guest register as a CSV file (opens in Excel).
 * @param {Booking[]} rows @param {(id: string) => { name: string, phone: string, address: string }} guest @param {(id: string) => string} roomName
 */
export function registerCsv(rows, guest, roomName) {
  const head = ['Sl no', 'Guest', 'Phone', 'Address', 'Nationality', 'ID proof', 'ID number', 'Adults', 'Children', 'Room', 'Check-in', 'Check-out', 'Coming from', 'Going to', 'Purpose'];
  const lines = rows.map((item, index) => {
    const person = guest(item.customerId);
    return [String(index + 1), person.name, person.phone, person.address, item.nationality, item.idType, item.idNumber, String(item.adults), String(item.children), roomName(item.roomId), item.checkedInAt ? item.checkedInAt.slice(0, 16).replace('T', ' ') : item.checkIn, item.checkedOutAt ? item.checkedOutAt.slice(0, 16).replace('T', ' ') : item.checkOut, item.comingFrom, item.goingTo, item.purpose].map(csvCell).join(',');
  });
  return [head.join(','), ...lines].join('\n');
}
