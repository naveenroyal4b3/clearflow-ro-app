// Labour attendance for contractors: workers with a daily wage, who worked each day (a full or a
// half day) and at which site, and the advances and wages paid. Used by the website and the app.

/** Stored attendance values; show them with t(status). */
export const attendanceStatuses = ['Present', 'Half day', 'Absent'];
/** Kinds of payment to a worker. */
export const workerPaymentKinds = ['Wages', 'Advance'];
/** Business types that see Labour. */
export const labourTrades = ['construction', 'interiors', 'exteriors', 'paints'];

const round2 = value => Math.round(value * 100) / 100;

/** The days a status counts for: 1, 0.5 or 0. */
export function dayValue(status) {
  return status === 'Present' ? 1 : status === 'Half day' ? 0.5 : 0;
}

/** The Monday on or before a date ('YYYY-MM-DD'), as 'YYYY-MM-DD'. */
export function weekStart(date) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - ((value.getUTCDay() + 6) % 7));
  return value.toISOString().slice(0, 10);
}

/** The date a number of days after another, as 'YYYY-MM-DD'. */
export function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/**
 * What a worker earned (days x the day's wage) and was paid, up to and including a date.
 * @param {{ workerId: string, date: string, status: string, wage: number }[]} attendance
 * @param {{ workerId: string, date: string, amount: number }[]} payments
 */
export function workerBalance(workerId, attendance, payments, upTo = '9999-12-31') {
  const earned = attendance.filter(item => item.workerId === workerId && item.date <= upTo).reduce((sum, item) => sum + dayValue(item.status) * (Number(item.wage) || 0), 0);
  const paid = payments.filter(item => item.workerId === workerId && item.date <= upTo).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  return { earned: round2(earned), paid: round2(paid), due: round2(earned - paid) };
}

/**
 * The pay sheet for a period (usually a week, Monday to Sunday): for each worker who worked in it
 * or is still owed, the days, what those days earned, the advances and wages paid in it, and the
 * balance still owed at its end (a negative balance is an advance not yet worked off).
 * @param {{ id: string, name: string, dailyWage: number }[]} workers
 */
export function paySheet(workers, attendance, payments, from, to) {
  return workers.map(worker => {
    const days = attendance.filter(item => item.workerId === worker.id && item.date >= from && item.date <= to);
    const paidIn = payments.filter(item => item.workerId === worker.id && item.date >= from && item.date <= to);
    const count = days.reduce((sum, item) => sum + dayValue(item.status), 0);
    return {
      workerId: worker.id,
      name: worker.name,
      days: count,
      earned: round2(days.reduce((sum, item) => sum + dayValue(item.status) * (Number(item.wage) || 0), 0)),
      advances: round2(paidIn.filter(item => item.kind === 'Advance').reduce((sum, item) => sum + Number(item.amount), 0)),
      paid: round2(paidIn.filter(item => item.kind !== 'Advance').reduce((sum, item) => sum + Number(item.amount), 0)),
      balance: workerBalance(worker.id, attendance, payments, to).due
    };
  }).filter(row => row.days || row.advances || row.paid || row.balance).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The pay sheet as a WhatsApp message.
 * @param {ReturnType<typeof paySheet>} rows
 * @param {{ title: string, line: (row: ReturnType<typeof paySheet>[number]) => string, total: string }} text
 */
export function paySheetText(rows, text) {
  return [text.title, '', ...rows.map(text.line), '', text.total].join('\n');
}
