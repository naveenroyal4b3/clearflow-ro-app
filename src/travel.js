// @ts-check
// Travels, tours and cabs: vehicles with their papers (insurance, permit, fitness, pollution),
// drivers with their licence and daily bata, tour packages, and trips. Shared by the website and
// the app. A trip holds its vehicle and driver from its start day to its end day (both included).
// Finishing a trip bills it by km, by day, as a fixed fare or per person for a tour package.

import { addDays } from './labour.js';

export { addDays };
export const tripStatuses = ['Booked', 'On trip', 'Completed', 'Cancelled'];
export const billingModes = ['Per km', 'Per day', 'Fixed fare', 'Per person'];
export const vehicleKinds = ['Hatchback', 'Sedan', 'SUV', 'Tempo traveller', 'Mini bus', 'Bus', 'Auto', 'Other'];
export const vehicleStatuses = ['Available', 'Maintenance'];
export const travelTrades = ['travel'];
/** The vehicle papers a transport office or the police check, with when each runs out. */
export const vehiclePapers = /** @type {const} */ ([['insuranceUntil', 'Insurance'], ['permitUntil', 'Permit'], ['fitnessUntil', 'Fitness'], ['pollutionUntil', 'Pollution (PUC)']]);

/** @typedef {{ id: string, name: string, regNumber: string, kind: string, seats: number, productId: string, rate: number, status: string, insuranceUntil: string, permitUntil: string, fitnessUntil: string, pollutionUntil: string, note: string, order: number }} Vehicle */
/** @typedef {{ id: string, name: string, phone: string, licenceNumber: string, licenceUntil: string, bata: number, active: boolean, note: string }} Driver */
/** @typedef {{ id: string, name: string, productId: string, price: number, days: number, places: string, includes: string, active: boolean }} TourPackage */
/** @typedef {{ id: string, customerId: string, billing: string, productId: string, vehicleId: string, driverId: string, packageId: string, start: string, end: string, pickup: string, destination: string, passengers: number, status: string, rate: number, minKm: number, startKm: number | null, endKm: number | null, tolls: number, advance: number, startedAt: string, endedAt: string, invoiceId: string, note: string }} Trip */

/** Days from the start day to the end day, both included; at least one. @param {string} start @param {string} end */
export function tripDays(start, end) {
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
  return Number.isFinite(days) && days > 0 ? days : 1;
}

/** A trip that still holds its vehicle and driver. @param {Trip} trip */
export const holdsVehicle = trip => trip.status === 'Booked' || trip.status === 'On trip';

/** @param {Trip} trip @param {string} start @param {string} end */
const overlaps = (trip, start, end) => holdsVehicle(trip) && trip.start <= end && start <= trip.end;

/**
 * Other trips that already have this vehicle, or this driver, on any of these days.
 * @param {Trip[]} trips @param {{ vehicleId?: string, driverId?: string, start: string, end: string }} wanted @param {string} [exceptId]
 */
export function tripClashes(trips, wanted, exceptId = '') {
  return {
    vehicle: wanted.vehicleId ? trips.filter(item => item.id !== exceptId && item.vehicleId === wanted.vehicleId && overlaps(item, wanted.start, wanted.end)) : [],
    driver: wanted.driverId ? trips.filter(item => item.id !== exceptId && item.driverId === wanted.driverId && overlaps(item, wanted.start, wanted.end)) : []
  };
}

/** Vehicles in their order, then by name. @param {Vehicle[]} vehicles */
export function sortedVehicles(vehicles) {
  return [...vehicles].sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Km on the meter between the start and the end of the trip. @param {Trip} trip */
export function kmRun(trip) {
  return trip.startKm != null && trip.endKm != null ? Math.max(0, trip.endKm - trip.startKm) : 0;
}

/** Km to bill: the km run, but at least the minimum km a day (usual on outstation trips). @param {Trip} trip */
export function billableKm(trip) {
  return Math.max(kmRun(trip), (trip.minKm || 0) * tripDays(trip.start, trip.end));
}

/** How many of the trip's billing unit: km, days, one fare or persons. @param {Trip} trip */
export function tripQty(trip) {
  if (trip.billing === 'Per km') return billableKm(trip);
  if (trip.billing === 'Per day') return tripDays(trip.start, trip.end);
  if (trip.billing === 'Per person') return Math.max(1, trip.passengers || 1);
  return 1;
}

/**
 * The invoice lines for a trip: the fare, the driver's bata for each day, tolls and parking, and
 * any extras.
 * @param {Trip} trip
 * @param {{ bataProductId?: string, bata?: number, tollProductId?: string, extras?: { productId: string, qty: number, price: number }[] }} [more]
 */
export function tripBill(trip, more = {}) {
  const lines = [{ productId: trip.productId, qty: tripQty(trip), price: trip.rate, discount: 0 }];
  if (more.bataProductId && (more.bata || 0) > 0) lines.push({ productId: more.bataProductId, qty: tripDays(trip.start, trip.end), price: more.bata || 0, discount: 0 });
  if (more.tollProductId && trip.tolls > 0) lines.push({ productId: more.tollProductId, qty: 1, price: trip.tolls, discount: 0 });
  return [...lines, ...(more.extras || []).filter(item => item.productId && item.qty > 0).map(item => ({ productId: item.productId, qty: item.qty, price: item.price, discount: 0 }))];
}

/**
 * Today at a glance: trips to start, on the road and due back, free vehicles and what is coming.
 * @param {Vehicle[]} vehicles @param {Trip[]} trips @param {string} today
 */
export function travelBoard(vehicles, trips, today) {
  const byStart = (/** @type {Trip} */ a, /** @type {Trip} */ b) => a.start.localeCompare(b.start);
  const toStart = trips.filter(item => item.status === 'Booked' && item.start <= today).sort(byStart);
  const onTrip = trips.filter(item => item.status === 'On trip').sort(byStart);
  const dueBack = onTrip.filter(item => item.end <= today);
  const held = new Set(trips.filter(item => item.vehicleId && overlaps(item, today, today)).map(item => item.vehicleId));
  const free = sortedVehicles(vehicles).filter(item => !held.has(item.id) && item.status !== 'Maintenance');
  const upcoming = trips.filter(item => item.status === 'Booked' && item.start > today).sort(byStart);
  return { toStart, onTrip, dueBack, free, upcoming, busy: held.size };
}

/**
 * Papers and licences that have run out or run out within these days, soonest first.
 * @param {Vehicle[]} vehicles @param {Driver[]} drivers @param {string} today @param {number} [within]
 */
export function paperAlerts(vehicles, drivers, today, within = 30) {
  const limit = addDays(today, within);
  /** @type {{ id: string, name: string, paper: string, until: string, expired: boolean }[]} */
  const alerts = [];
  for (const vehicle of vehicles) {
    for (const [key, paper] of vehiclePapers) {
      const until = vehicle[key];
      if (until && until <= limit) alerts.push({ id: vehicle.id, name: vehicle.name, paper, until, expired: until < today });
    }
  }
  for (const driver of drivers) {
    if (driver.active && driver.licenceUntil && driver.licenceUntil <= limit) alerts.push({ id: driver.id, name: driver.name, paper: 'Driving licence', until: driver.licenceUntil, expired: driver.licenceUntil < today });
  }
  return alerts.sort((a, b) => a.until.localeCompare(b.until));
}

/** Trips that start in this month (YYYY-MM), in order. @param {Trip[]} trips @param {string} month */
export function tripsInMonth(trips, month) {
  return trips.filter(item => item.start.slice(0, 7) === month).sort((a, b) => a.start.localeCompare(b.start));
}
