// @ts-check
// Water can deliveries: the jars each customer holds, their deposits, who gets cans regularly,
// and each customer's monthly bill from the deliveries not yet billed. Shared by the website and the app.
import { taxBreakup } from './gst.js';

const DAY = 86400000;
const round2 = (/** @type {number} */ value) => Math.round(value * 100) / 100;

/**
 * @typedef {{ id: string, customerId: string, productId: string, date: string, qty: number, empties: number, note: string, documentId: string }} Delivery
 * @typedef {{ id: string, customerId: string, date: string, jars: number, amount: number, method: string, note: string }} Deposit
 */

/**
 * Jars a customer holds now: cans delivered less empties returned.
 * @param {Delivery[]} deliveries
 * @param {string} customerId
 */
export function jarsHeld(deliveries, customerId) {
  return deliveries.filter(item => item.customerId === customerId).reduce((sum, item) => sum + (Number(item.qty) || 0) - (Number(item.empties) || 0), 0);
}

/**
 * A customer's deposits: the amount held and the jars it covers (refunds are negative).
 * @param {Deposit[]} deposits
 * @param {string} customerId
 */
export function depositHeld(deposits, customerId) {
  const own = deposits.filter(item => item.customerId === customerId);
  return { amount: round2(own.reduce((sum, item) => sum + item.amount, 0)), jars: own.reduce((sum, item) => sum + item.jars, 0) };
}

/**
 * Customers who had a delivery in the 30 days before a date (the day's delivery list), A–Z.
 * @param {Delivery[]} deliveries
 * @param {{ id: string, name: string }[]} customers
 * @param {string} date 'YYYY-MM-DD'
 */
export function regularCustomers(deliveries, customers, date) {
  const since = new Date(new Date(`${date}T00:00:00Z`).getTime() - 30 * DAY).toISOString().slice(0, 10);
  const ids = new Set(deliveries.filter(item => item.date >= since && item.date <= date).map(item => item.customerId));
  return customers.filter(item => ids.has(item.id)).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Each customer's bill for a month ('YYYY-MM') from deliveries not yet billed: a line per product at
 * its customer price, the cans, the total and the delivery ids to mark billed. Biggest first.
 * @param {Delivery[]} deliveries
 * @param {{ id: string, customer?: number, gst: number }[]} products
 * @param {string} month
 * @param {boolean} gstEnabled
 */
export function monthlyBills(deliveries, products, month, gstEnabled) {
  /** @type {Map<string, Delivery[]>} */
  const byCustomer = new Map();
  for (const item of deliveries) {
    if (item.documentId || !item.date.startsWith(month) || !(item.qty > 0)) continue;
    if (!byCustomer.has(item.customerId)) byCustomer.set(item.customerId, []);
    byCustomer.get(item.customerId)?.push(item);
  }
  return [...byCustomer.entries()].map(([customerId, list]) => {
    /** @type {Map<string, number>} */
    const qty = new Map();
    for (const item of list) qty.set(item.productId, (qty.get(item.productId) || 0) + item.qty);
    const lines = [...qty.entries()].map(([productId, total]) => {
      const product = products.find(item => item.id === productId);
      return { productId, qty: round2(total), price: Number(product?.customer) || 0, gst: Number(product?.gst) || 0 };
    });
    const bill = taxBreakup(lines.map(line => ({ ...line, discount: 0 })), { gstEnabled });
    return { customerId, lines, cans: round2(lines.reduce((sum, line) => sum + line.qty, 0)), days: new Set(list.map(item => item.date)).size, total: bill.total, deliveryIds: list.map(item => item.id) };
  }).sort((a, b) => b.total - a.total);
}
