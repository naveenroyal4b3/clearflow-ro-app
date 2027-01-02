import assert from 'node:assert/strict';
import test from 'node:test';
import { addToCart, cartCount, changeDue, cleanCode, hasCounter, productByCode, searchProducts, setCartQty, shortStock, soldCounts } from '../src/counter.js';

const products = [
  { id: 'P-1', name: 'Classmate notebook 172 pages', barcode: '8901425 123456', hsn: '4820', category: 'Stationery', stock: 10, gst: 12, customer: 60 },
  { id: 'P-2', name: 'Reynolds pen blue', barcode: '8901234567890', hsn: '9608', category: 'Stationery', stock: 2, gst: 18, customer: 10 },
  { id: 'P-3', name: 'Xerox (per page)', barcode: '', hsn: '9983', category: 'Services', stock: 0, gst: 18, customer: 2 },
  { id: 'P-4', name: 'Notebook cover', hsn: '4820', category: 'Stationery', stock: null, gst: 12, customer: 5 }
];

test('the counter is for shops, not builders, stays or travel only', () => {
  assert.equal(hasCounter([]), true);
  assert.equal(hasCounter(['stationery']), true);
  assert.equal(hasCounter(['construction', 'interiors']), false);
  assert.equal(hasCounter(['stays', 'food']), true);
  assert.equal(hasCounter(['travel']), false);
});

test('a scanned or typed code finds its product', () => {
  assert.equal(cleanCode(' 8901-425 123456\n'), '8901425123456');
  assert.equal(productByCode(products, '8901425123456')?.id, 'P-1');
  assert.equal(productByCode(products, '8901234567890')?.id, 'P-2');
  assert.equal(productByCode(products, 'p-3')?.id, 'P-3');
  assert.equal(productByCode(products, '0000'), null);
  assert.equal(productByCode(products, '  '), null);
});

test('search matches every word, names starting with it first; empty shows best sellers', () => {
  assert.deepEqual(searchProducts(products, 'note').map(item => item.id), ['P-4', 'P-1']);
  assert.deepEqual(searchProducts(products, 'notebook 172').map(item => item.id), ['P-1']);
  assert.deepEqual(searchProducts(products, '9608').map(item => item.id), ['P-2']);
  const sold = soldCounts([
    { type: 'Invoice', items: [{ productId: 'P-3' }, { productId: 'P-2' }] },
    { type: 'Invoice', items: [{ productId: 'P-3' }] },
    { type: 'Invoice', status: 'Cancelled', items: [{ productId: 'P-2' }, { productId: 'P-2' }] },
    { type: 'Quotation', items: [{ productId: 'P-1' }] }
  ]);
  assert.deepEqual(sold, { 'P-3': 2, 'P-2': 1 });
  assert.deepEqual(searchProducts(products, '', sold, 3).map(item => item.id), ['P-3', 'P-2', 'P-1']);
});

test('the cart adds, changes and removes lines', () => {
  let cart = addToCart([], 'P-1', 60);
  cart = addToCart(cart, 'P-2', 10);
  cart = addToCart(cart, 'P-1', 60);
  assert.deepEqual(cart, [{ productId: 'P-2', qty: 1, price: 10, discount: 0 }, { productId: 'P-1', qty: 2, price: 60, discount: 0 }]);
  assert.equal(cartCount(cart), 3);
  cart = setCartQty([{ ...cart[0], discount: 8 }, cart[1]], 'P-2', 0.5);
  assert.deepEqual(cart[0], { productId: 'P-2', qty: 0.5, price: 10, discount: 5 });
  cart = setCartQty(cart, 'P-2', 0);
  assert.deepEqual(cart.map(item => item.productId), ['P-1']);
});

test('short stock and change to give', () => {
  const cart = [{ productId: 'P-1', qty: 3, price: 60, discount: 0 }, { productId: 'P-2', qty: 5, price: 10, discount: 0 }, { productId: 'P-3', qty: 50, price: 2, discount: 0 }, { productId: 'P-4', qty: 9, price: 5, discount: 0 }];
  assert.deepEqual(shortStock(cart, products).map(item => item.productId), ['P-2']);
  assert.equal(changeDue(236, 500), 264);
  assert.equal(changeDue(236, 200), 0);
});
