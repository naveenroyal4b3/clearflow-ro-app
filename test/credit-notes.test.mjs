import assert from 'node:assert/strict';
import test from 'node:test';
import { amountDue, monthReport, returnable } from '../src/reminders.js';
import { gstr1 } from '../src/gstr1.js';
import { documentDetails, documentHtml } from '../src/documents.js';

const seller = { name: 'Hemanth Dealers', gstin: '37ABCPH1234K1Z5', address: 'Tirupati', state: '37', phone: '9000000000' };
const line = (productId, name, qty, price) => ({ productId, name, qty, price, gst: 18, hsn: '22011010', unit: 'Box', discount: 0 });
const invoice = {
  id: 'INV-26-27-0010', type: 'Invoice', customerId: 'C1', date: '2027-01-05', due: '2027-01-12', gst: true, status: 'Pending', seller,
  buyer: { name: 'Sri Lakshmi Function Hall', gstin: '', address: 'Tirupati', state: '37' },
  items: [line('P1', 'Bliss 500 ml (case of 24)', 60, 200), line('P2', 'Bliss 1 L (case of 12)', 20, 180)], payments: [{ id: 'A', date: '2027-01-05', amount: 5000, method: 'Cash', note: '' }]
};
const note = { ...invoice, id: 'CN-26-27-0001', type: 'Credit note', date: '2027-01-08', due: '', status: 'Issued', originalId: invoice.id, reason: 'Unused cases', items: [line('P1', 'Bliss 500 ml (case of 24)', 10, 200)], payments: [] };

test('only what is still on the invoice can be returned', () => {
  assert.deepEqual(returnable(invoice, [invoice]).map(item => [item.productId, item.qty]), [['P1', 60], ['P2', 20]]);
  assert.deepEqual(returnable(invoice, [invoice, note]).map(item => [item.productId, item.qty]), [['P1', 50], ['P2', 20]]);
  assert.deepEqual(returnable(invoice, [invoice, { ...note, status: 'Cancelled' }]).map(item => item.qty), [60, 20]);
});

test('a credit note lowers what is due on the invoice', () => {
  // 60 x 200 + 20 x 180 = 15,600 + 18% GST = 18,408; returned 10 x 200 + 18% = 2,360; paid 5,000.
  assert.equal(amountDue({ ...invoice, credited: 2360 }), 11048);
  assert.equal(amountDue({ ...invoice, credited: 13408 }), 0);
});

test('returns come off the month’s sales and GST', () => {
  const report = monthReport({ documents: [invoice, note], jobs: [], customers: [], purchases: [] }, '2027-01');
  assert.equal(report.sales, 16048);
  assert.equal(report.returns, 2360);
  assert.equal(report.creditNotes, 1);
  assert.equal(report.tax, 2448);
});

test('GSTR-1: B2C returns come off B2C small and HSN; B2B returns get their own file', () => {
  const organization = { name: seller.name, gstin: seller.gstin, address: 'Tirupati', state_code: '37' };
  const details = doc => documentDetails(doc, { customer: undefined, products: [], organization });
  const plain = gstr1([invoice, note], '2027-01', details);
  const b2cs = plain.files.find(file => file.name.endsWith('b2cs.csv')).text;
  assert.match(b2cs, /OE,37-Andhra Pradesh,18,,13600\.00/);
  assert.equal(plain.files.find(file => file.name.endsWith('cdnr.csv')).rows, 0);
  const hsn = plain.files.find(file => file.name.endsWith('hsn.csv')).text;
  assert.match(hsn, /22011010,[^\n]*,BOX-BOX,70,/);
  const business = { name: 'Hotel Annapurna', gstin: '37AAFCB4321M1Z2', address: 'Tirupati', state: '37' };
  const b2b = gstr1([{ ...invoice, buyer: business }, { ...note, buyer: business }], '2027-01', details);
  const cdnr = b2b.files.find(file => file.name.endsWith('cdnr.csv'));
  assert.equal(cdnr.rows, 1);
  assert.match(cdnr.text, /37AAFCB4321M1Z2,Hotel Annapurna,CN-26-27-0001,08-Jan-2027,C,37-Andhra Pradesh,N,Regular B2B,2360\.00,,18,2000\.00/);
});

test('the credit note PDF names its invoice and reason; the invoice shows the returns', () => {
  const organization = { name: seller.name, gstin: seller.gstin, address: 'Tirupati', state_code: '37' };
  const html = documentHtml(note, documentDetails(note, { customer: undefined, products: [], organization }));
  assert.match(html, /Credit Note/);
  assert.match(html, /Against invoice: INV-26-27-0010/);
  assert.match(html, /Reason: Unused cases/);
  assert.doesNotMatch(html, /Scan to pay/);
  const invoiceHtml = documentHtml({ ...invoice, credited: 2360 }, documentDetails(invoice, { customer: undefined, products: [], organization }));
  assert.match(invoiceHtml, /Returns \(credit notes\)/);
  assert.match(invoiceHtml, /Balance due<\/span><strong>₹11,048\.00/);
});
