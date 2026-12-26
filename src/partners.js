// @ts-check
// Commission for Business Development Partners, as in the partner agreement: for each business that
// signed up with a partner's referral code, a share of every subscription payment it makes in its
// first 12 months. There is no one-time amount. Used by the TiruFix team's Partners screen.

export const commissionRules = { share: 0.2, months: 12 };

const round2 = (/** @type {number} */ value) => Math.round(value * 100) / 100;

/**
 * @typedef {{ partner_id: string, partner_name: string, partner_code: string, partner_phone: string,
 *   business_id: string, business_name: string, business_phone: string, signed_up: string,
 *   trial_ends_at: string, paid_until: string | null, plan_interval: string | null,
 *   first_paid_at: string | null, payments: { id: string, amount: number, paid_at: string }[] }} PartnerSaleRow
 * @typedef {{ amount: number, on: string, note: string }} CommissionLine
 */

/**
 * Where one referred business stands, and the commission it earns its partner, payment by payment.
 * @param {PartnerSaleRow} row
 * @param {Date} now
 */
export function businessCommission(row, now) {
  const firstPaid = row.first_paid_at ? new Date(row.first_paid_at) : null;
  const paidUntil = row.paid_until ? new Date(row.paid_until) : null;
  /** @type {CommissionLine[]} */
  const lines = [];
  let status = new Date(row.trial_ends_at) > now ? 'Trial' : 'Trial ended';
  if (firstPaid) {
    status = paidUntil && paidUntil > now ? 'Paying' : 'Lapsed';
    // Payments count for the business's first 12 months.
    const shareEnds = new Date(firstPaid);
    shareEnds.setMonth(shareEnds.getMonth() + commissionRules.months);
    for (const payment of row.payments || []) {
      if (new Date(payment.paid_at) < shareEnds) lines.push({ amount: round2(Number(payment.amount) * commissionRules.share), on: payment.paid_at.slice(0, 10), note: `${Math.round(commissionRules.share * 100)}% of ₹${Number(payment.amount)}` });
    }
  }
  const paidTotal = round2((row.payments || []).reduce((sum, payment) => sum + Number(payment.amount), 0));
  return { row, status, lines, paidTotal, earned: round2(lines.reduce((sum, line) => sum + line.amount, 0)) };
}

/**
 * Each partner with their businesses, the commission earned in a month ('YYYY-MM') and in total.
 * @param {PartnerSaleRow[]} rows
 * @param {string} forMonth
 * @param {Date} [now]
 */
export function partnerSales(rows, forMonth, now = new Date()) {
  /** @type {Map<string, any>} */
  const partners = new Map();
  for (const row of rows) {
    if (!partners.has(row.partner_id)) partners.set(row.partner_id, { id: row.partner_id, name: row.partner_name, code: row.partner_code, phone: row.partner_phone, businesses: [], due: 0, earned: 0, paying: 0, trials: 0 });
    const partner = partners.get(row.partner_id);
    const business = businessCommission(row, now);
    business.due = round2(business.lines.filter(line => line.on.slice(0, 7) === forMonth).reduce((sum, line) => sum + line.amount, 0));
    partner.businesses.push(business);
    partner.due = round2(partner.due + business.due);
    partner.earned = round2(partner.earned + business.earned);
    if (business.status === 'Paying') partner.paying += 1;
    if (business.status === 'Trial') partner.trials += 1;
  }
  return [...partners.values()].sort((a, b) => b.due - a.due || b.earned - a.earned || a.name.localeCompare(b.name));
}
