import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePriceList, priceListTemplate, splitRows } from '../src/price-import.js';

let counter = 0;
const newId = () => `P-NEW${++counter}`;

test('the template imports as two products', () => {
  const { products, errors, headers } = parsePriceList(priceListTemplate, { newId });
  assert.equal(headers, true);
  assert.deepEqual(errors, []);
  assert.equal(products.length, 2);
  assert.deepEqual(products[1].product, { id: products[1].product.id, name: 'RO membrane 80 GPD', category: 'Spare parts', hsn: '84219900', gst: 18, unit: 'Nos', stock: 20, customer: 1450, technician: 1250, shop: 1100, barcode: '' });
});

test('pasted Excel rows with other header names, rupee signs and commas', () => {
  const text = 'Item Name\tMRP\tDealer Price\tQty\tGST Rate\n"AC gas refill"\t₹2,500\t1,700\t10\t18%\nStabilizer 4 kVA\tRs. 3400/-\t\t\t0.28\n';
  const { products, errors } = parsePriceList(text, { newId });
  assert.deepEqual(errors, []);
  assert.equal(products[0].product.customer, 2500);
  assert.equal(products[0].product.shop, 1700);
  assert.equal(products[0].product.technician, 2500, 'a missing price falls back to the customer price');
  assert.equal(products[0].product.stock, 10);
  assert.equal(products[1].product.customer, 3400);
  assert.equal(products[1].product.gst, 28, 'Excel percentages (0.28) are read as 28%');
});

test('rows without a header follow the template order', () => {
  const { products, headers } = parsePriceList('Water pump,Accessory,8413,18,4500,4000,3900,2,Nos', { newId });
  assert.equal(headers, false);
  assert.equal(products[0].product.category, 'Accessories');
  assert.equal(products[0].product.stock, 2);
});

test('an existing product is updated by name; its id, photo and stock stay', () => {
  const existing = [{ id: 'P-1', name: 'Kent Grand RO water purifier', category: 'Purifiers', hsn: '84212120', unit: 'Nos', stock: 7, gst: 18, image: 'org/P-1.jpg', customer: 15000, technician: 14000, shop: 13000 }];
  const { products } = parsePriceList('Name,Price\nkent grand ro water purifier,16900', { existing, newId });
  assert.equal(products.length, 1);
  assert.equal(products[0].update, true);
  assert.equal(products[0].product.id, 'P-1');
  assert.equal(products[0].product.image, 'org/P-1.jpg');
  assert.equal(products[0].product.stock, 7);
  assert.equal(products[0].product.customer, 16900);
});

test('catalogue details fill in a missing HSN and GST', () => {
  const catalogItem = name => name === 'Split AC 1.5 ton' ? { category: 'Purifiers', hsn: '84151010', gst: 28, unit: 'Nos' } : undefined;
  const { products } = parsePriceList('Name,Price\nSplit AC 1.5 ton,39990', { catalogItem, newId });
  assert.equal(products[0].product.hsn, '84151010');
  assert.equal(products[0].product.gst, 28);
});

test('rows without a name or price are reported with their line number', () => {
  const { products, errors } = parsePriceList('Name,Price,GST\n,100,18\nFilter,abc,18\nPump,500,140\nCandle,90,5', { newId });
  assert.deepEqual(errors, [{ line: 2, reason: 'name' }, { line: 3, reason: 'price' }, { line: 4, reason: 'gst' }]);
  assert.equal(products.length, 1);
});

test('the same name twice keeps the later row', () => {
  const { products } = parsePriceList('Name,Price\nFilter,100\nfilter,120', { newId });
  assert.equal(products.length, 1);
  assert.equal(products[0].product.customer, 120);
});

test('quoted cells may hold commas, quotes and line breaks', () => {
  assert.deepEqual(splitRows('a,"b, c","say ""hi""","two\nlines"\r\n\r\nx,y'), [['a', 'b, c', 'say "hi"', 'two\nlines'], ['x', 'y']]);
});

test('a barcode column fills in each product’s barcode; an update without one keeps it', () => {
  const existing = [{ id: 'P-9', name: 'Reynolds pen blue', category: 'Accessories', hsn: '9608', gst: 18, unit: 'Nos', stock: 5, customer: 10, technician: 10, shop: 9, barcode: '8901234567890' }];
  const { products } = parsePriceList('Name,Price,EAN\nClassmate notebook,60,8901425 123456\nReynolds pen blue,12,', { existing });
  assert.equal(products[0].product.barcode, '8901425123456');
  assert.equal(products[1].product.barcode, '8901234567890');
});
