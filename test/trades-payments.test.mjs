import assert from 'node:assert/strict';
import test from 'node:test';
import { amountDue, amountPaid, documentTotal, monthReport, unpaidInvoices } from '../src/reminders.js';
import { applianceGroup, productKind } from '../src/product-icons.js';
import { catalog, isService } from '../src/catalog.js';
import { gstr1 } from '../src/gstr1.js';
import { documentDetails, documentHtml } from '../src/documents.js';

const line = (qty, price, extra = {}) => ({ productId: 'P-1', name: 'Interior painting labour (per sq ft)', qty, price, gst: 18, hsn: '9954', unit: 'Sq ft', discount: 0, ...extra });
const invoice = (status, payments = [], items = [line(1000, 10)]) => ({
  id: 'INV-26-27-0001', type: 'Invoice', customerId: 'C-1', date: '2026-12-10', due: '2026-12-20', gst: true, status,
  seller: { name: 'Sri Sai Paints', gstin: '37ABCPS1234K1Z5', address: 'Tirupati', state: '37', phone: '9848012345' },
  buyer: { name: 'Ravi', gstin: '', address: 'Tirupati', state: '37' }, items, payments
});

test('an advance and part payments leave the rest due; a Paid invoice is fully paid', () => {
  const doc = invoice('Pending', [{ id: 'A', date: '2026-12-10', amount: 5000, method: 'Cash', note: 'advance' }]);
  assert.equal(documentTotal(doc), 11800);
  assert.equal(amountPaid(doc), 5000);
  assert.equal(amountDue(doc), 6800);
  assert.equal(amountPaid(invoice('Paid')), 11800, 'marked Paid without payments');
  assert.equal(amountDue(invoice('Paid')), 0);
  assert.equal(amountDue(invoice('Cancelled')), 0);
  assert.equal(amountDue({ ...invoice('Draft'), type: 'Quotation' }), 0);
});

test('payment reminders ask for what is still due, and the report counts what was collected', () => {
  const part = invoice('Pending', [{ id: 'A', date: '2026-12-10', amount: 1800, method: 'UPI', note: '' }]);
  const [entry] = unpaidInvoices([part, invoice('Paid')], '2026-12-25');
  assert.equal(entry.amount, 10000);
  assert.equal(entry.paid, 1800);
  assert.equal(entry.daysOverdue, 5);
  const report = monthReport({ documents: [part, { ...invoice('Paid'), id: 'INV-2' }], jobs: [], customers: [], purchases: [] }, '2026-12');
  assert.equal(report.sales, 23600);
  assert.equal(report.collected, 13600);
  assert.equal(report.pending, 10000);
});

test('decimal quantities are billed exactly', () => {
  const doc = invoice('Pending', [], [line(2.5, 420, { name: 'Interior emulsion paint', hsn: '32091090', unit: 'Ltr' })]);
  assert.equal(documentTotal(doc), 1239);
});

test('the invoice shows what was paid and a UPI QR code for the balance only', () => {
  const doc = invoice('Pending', [{ id: 'A', date: '2026-12-10', amount: 5000, method: 'Cash', note: '' }]);
  const organization = { name: 'Sri Sai Paints', gstin: '37ABCPS1234K1Z5', address: 'Tirupati', state_code: '37', phone: '9848012345', upi_id: 'srisai@okhdfcbank' };
  const html = documentHtml(doc, documentDetails(doc, { customer: undefined, products: [], organization }));
  assert.match(html, /Balance due/);
  assert.match(html, /Scan to pay ₹6,800\.00/);
  assert.match(html, /HSN\/SAC/);
});

test('GSTR-1 reports services without a unit or quantity', () => {
  const doc = invoice('Pending', [], [line(1000, 10), line(4, 450, { productId: 'P-2', name: 'Interior emulsion paint', hsn: '32091090', unit: 'Ltr' })]);
  const organization = { name: 'Sri Sai Paints', gstin: '37ABCPS1234K1Z5', address: 'Tirupati', state_code: '37' };
  const { files } = gstr1([doc], '2026-12', item => documentDetails(item, { customer: undefined, products: [], organization }));
  const hsn = files.find(file => file.name.endsWith('hsn.csv')).text;
  assert.match(hsn, /9954,[^\n]*,NA,0,/);
  assert.match(hsn, /32091090,[^\n]*,LTR-LITRES,4,/);
});

test('trade items get their own type and drawing', () => {
  const kind = (name, category = 'Materials') => productKind({ name, category });
  const group = (name, category = 'Materials') => applianceGroup({ name, category });
  assert.equal(kind('Exterior emulsion paint'), 'paint');
  assert.equal(group('Exterior emulsion paint'), 'paint');
  assert.equal(kind('Modular switch 6A'), 'electric');
  assert.equal(group('House wire 2.5 sq mm'), 'electrical');
  assert.equal(group('CPVC pipe 1/2 inch'), 'plumbing');
  assert.equal(group('Brass bib tap'), 'plumbing');
  assert.equal(group('CCTV dome camera 2 MP'), 'security');
  assert.equal(group('Solar panel 540 W mono PERC'), 'solar');
  assert.equal(group('Cement 50 kg'), 'construction');
  assert.equal(group('Binding wire'), 'construction');
  assert.equal(group('Plywood 18 mm BWR'), 'interiors');
  assert.equal(group('Vitrified floor tile 2x2 ft'), 'interiors');
  assert.equal(group('MS grill (per kg)'), 'exteriors');
  assert.equal(group('UPVC window (per sq ft)'), 'exteriors');
  assert.equal(group('Wall plug and screw set'), 'hardware');
  assert.equal(kind('Red clay bricks'), 'building');
  assert.equal(kind('Installation charges', 'Services'), 'service');
  assert.equal(group('Installation charges', 'Services'), 'services');
  // Appliances and their parts keep their types.
  assert.equal(group('Split AC 1.5 ton 3 star inverter', 'Purifiers'), 'ac');
  assert.equal(group('AC indoor PCB', 'Spare parts'), 'ac');
});

test('every trade pack has items, and services keep no stock', () => {
  for (const key of ['paint', 'electrical', 'plumbing', 'security', 'solar', 'hardware', 'interiors', 'exteriors', 'construction', 'services']) {
    assert.ok(catalog.some(item => applianceGroup(item) === key), key);
  }
  assert.ok(catalog.filter(isService).length >= 20);
  assert.ok(catalog.filter(isService).every(item => /^99/.test(item.hsn)));
});

test('sample data for each trade has customers, products and jobs, all removable as samples', async () => {
  const { sampleRecords, sampleTrades, isSample } = await import('../src/supabase-data.js');
  const ids = new Set();
  for (const [trade] of sampleTrades) {
    const records = sampleRecords(trade);
    assert.ok(records.customers.length && records.products.length && records.jobs.length, trade);
    for (const item of [...records.customers, ...records.products, ...records.jobs]) {
      assert.ok(isSample(item.id), item.id);
      assert.ok(!ids.has(item.id), `${item.id} used by two trades`);
      ids.add(item.id);
    }
    for (const job of records.jobs) assert.ok(records.customers.some(customer => customer.id === job.customerId), job.id);
  }
  const paints = sampleRecords('paints');
  assert.ok(paints.products.some(item => item.category === 'Services' && item.unit === 'Sq ft'));
  assert.ok(paints.products.every(item => item.category !== 'Services' || item.stock === 0));
  assert.equal(sampleRecords().customers[0].name, 'Ravi Kumar (sample)');
});
