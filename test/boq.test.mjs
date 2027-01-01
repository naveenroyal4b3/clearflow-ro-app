import assert from 'node:assert/strict';
import test from 'node:test';
import { documentDetails, documentHtml, sectionTotals } from '../src/documents.js';

const seller = { name: 'Sri Sai Builders', gstin: '37ABCPS1234K1Z5', address: 'Tirupati', state: '37', phone: '9000000000' };
const line = (productId, name, qty, price, section, gst = 18) => ({ productId, name, qty, price, gst, hsn: '9954', unit: 'Sq ft', discount: 0, section });
const quotation = {
  id: 'QT-26-27-0007', type: 'Quotation', customerId: 'C1', date: '2027-01-02', due: '2027-01-16', gst: true, status: 'Draft', seller,
  buyer: { name: 'Ramesh Reddy', gstin: '', address: 'Plot 45, MR Palli', state: '37' },
  items: [
    line('P1', 'Excavation and PCC', 1200, 40, 'Foundation'),
    line('P2', 'RCC slab work', 1200, 250, 'Structure'),
    line('P3', 'Footing concrete', 30, 5000, 'Foundation'),
    line('P4', 'Site cleaning', 1, 2000, '')
  ],
  payments: []
};

test('sections keep their first order, gather their lines and total them with GST', () => {
  const organization = { name: seller.name, gstin: seller.gstin, state_code: '37' };
  const { tax } = documentDetails(quotation, { customer: undefined, products: [], organization });
  const sections = sectionTotals(tax.rows);
  assert.deepEqual(sections.map(section => [section.name, section.rows.map(row => row.productId), section.total]), [
    // (1200 x 40 + 30 x 5000) x 1.18 = 233,640; 1200 x 250 x 1.18 = 354,000; 2000 x 1.18 = 2,360.
    ['Foundation', ['P1', 'P3'], 233640],
    ['Structure', ['P2'], 354000],
    ['', ['P4'], 2360]
  ]);
  assert.deepEqual(sectionTotals([{ total: 5 }]), []);
});

test('a BOQ prints section headings, subtotals and a summary', () => {
  const organization = { name: seller.name, gstin: seller.gstin, state_code: '37' };
  const html = documentHtml(quotation, documentDetails(quotation, { customer: undefined, products: [], organization }));
  assert.match(html, /<tr class="section"><td colspan="9">Foundation<\/td><\/tr>/);
  assert.match(html, /Subtotal: Foundation<\/td><td class="n">₹2,33,640\.00/);
  assert.match(html, /Subtotal: Other items/);
  assert.match(html, /<table class="summary">/);
  // Numbering runs on across sections, in section order.
  assert.match(html, /<td>2<\/td><td>Footing concrete/);
  const plain = { ...quotation, items: quotation.items.map(item => ({ ...item, section: '' })) };
  assert.doesNotMatch(documentHtml(plain, documentDetails(plain, { customer: undefined, products: [], organization })), /class="section"|class="summary"/);
});
