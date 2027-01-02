// @ts-check
// Reads a dealer's price list, pasted from Excel (tab-separated) or from a CSV file, into catalogue
// products. Columns are found by their header names; without a header row they are taken in the
// template's order. A product whose name is already in the catalogue is updated, not added twice.

import { productUnits as units } from './catalog.js';

/** The template a dealer can download and fill in. */
export const priceListTemplate = [
  'Name,Category,HSN,GST %,Customer price,Technician price,Shop price,Stock,Unit',
  'Kent Grand RO water purifier,Appliance,84212120,18,16500,15000,14200,5,Nos',
  'RO membrane 80 GPD,Spare part,84219900,18,1450,1250,1100,20,Nos'
].join('\r\n');

const columns = /** @type {const} */ (['name', 'category', 'hsn', 'gst', 'customer', 'technician', 'shop', 'stock', 'unit', 'barcode']);
// Header words for each column, lower-case without spaces or symbols.
const headerNames = {
  name: ['name', 'productname', 'product', 'item', 'itemname', 'model', 'particulars', 'description'],
  category: ['category', 'type', 'group'],
  hsn: ['hsn', 'hsncode', 'hsnsac', 'sac'],
  gst: ['gst', 'gstrate', 'gstpercent', 'tax', 'taxrate', 'taxpercent', 'gstslab'],
  customer: ['customerprice', 'price', 'mrp', 'sellingprice', 'saleprice', 'rate', 'retailprice', 'customer'],
  technician: ['technicianprice', 'technician', 'techprice'],
  shop: ['shopprice', 'shop', 'dealerprice', 'wholesaleprice', 'wholesale', 'b2bprice'],
  stock: ['stock', 'qty', 'quantity', 'openingstock', 'instock'],
  unit: ['unit', 'uom', 'units'],
  barcode: ['barcode', 'ean', 'eancode', 'upc', 'itemcode', 'sku', 'skucode']
};
const key = value => String(value || '').toLowerCase().replace(/[^a-z]/g, '');

/**
 * Splits text into rows of cells: tab-separated when it has tabs (pasted from Excel), otherwise
 * comma-separated with "quoted, cells".
 * @param {string} text
 * @returns {string[][]}
 */
export function splitRows(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const separator = clean.includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (quoted) {
      if (char === '"' && clean[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[index + 1] === '\n') index += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); rows.push(row);
  return rows.map(cells => cells.map(value => value.trim())).filter(cells => cells.some(Boolean));
}

/** Rupees from "₹1,450.00", "1450/-" or "Rs. 1450"; NaN when there is no number. */
function amount(value) {
  const text = String(value || '').replace(/rs\.?|inr|₹|,|\/-|\s/gi, '');
  return text === '' ? NaN : Number(text);
}

function category(value, fallback) {
  const text = key(value);
  if (/service|labour|labor|charge|work/.test(text)) return 'Services';
  if (/material|paint|electrical|plumbing|sanitary|hardware|building/.test(text)) return 'Materials';
  if (/spare|part/.test(text)) return 'Spare parts';
  if (/access/.test(text)) return 'Accessories';
  if (text) return 'Purifiers';
  return fallback || 'Purifiers';
}

/**
 * @typedef {{ id: string, name: string, category: string, description?: string, hsn: string, unit: string, stock: number, gst: number, image?: string, customer: number, technician: number, shop: number }} Product
 * @param {string} text the pasted or uploaded price list
 * @param {{ existing?: Product[], catalogItem?: (name: string) => ({ category: string, hsn: string, gst: number, unit: string } | undefined), newId?: () => string }} [options]
 * @returns {{ products: { product: Product, update: boolean }[], errors: { line: number, reason: 'name' | 'price' | 'gst' }[], headers: boolean }}
 */
export function parsePriceList(text, { existing = [], catalogItem = () => undefined, newId = () => `P-${Math.random().toString(36).slice(2, 10).toUpperCase()}` } = {}) {
  const rows = splitRows(text);
  if (!rows.length) return { products: [], errors: [], headers: false };
  // A header row has a name column and at least one other known column.
  const found = {};
  rows[0].forEach((cell, index) => {
    const name = key(cell);
    const column = columns.find(field => headerNames[field].includes(name) && found[field] === undefined);
    if (column) found[column] = index;
  });
  const headers = found.name !== undefined && Object.keys(found).length >= 2;
  const position = headers ? found : Object.fromEntries(columns.map((field, index) => [field, index]));
  const byName = new Map(existing.map(item => [item.name.trim().toLowerCase(), item]));
  const seen = new Map();
  const products = [];
  const errors = [];
  rows.slice(headers ? 1 : 0).forEach((cells, index) => {
    const line = index + (headers ? 2 : 1);
    const cell = field => position[field] === undefined ? '' : (cells[position[field]] || '');
    const name = cell('name').replace(/\s+/g, ' ').slice(0, 200);
    if (!name) { errors.push({ line, reason: 'name' }); return; }
    const customer = amount(cell('customer'));
    if (!Number.isFinite(customer) || customer < 0) { errors.push({ line, reason: 'price' }); return; }
    const known = catalogItem(name);
    const gstText = cell('gst').replace('%', '');
    const gst = gstText === '' ? known?.gst ?? 18 : Number(gstText) <= 1 && Number(gstText) > 0 ? Number(gstText) * 100 : Number(gstText);
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) { errors.push({ line, reason: 'gst' }); return; }
    const price = field => { const value = amount(cell(field)); return Number.isFinite(value) && value >= 0 ? value : customer; };
    const stock = Math.max(0, Math.round((amount(cell('stock')) || 0) * 1000) / 1000);
    const unit = units.find(value => key(value) === key(cell('unit'))) || known?.unit || 'Nos';
    const current = byName.get(name.toLowerCase()) || seen.get(name.toLowerCase());
    const product = {
      ...(current || {}),
      id: current?.id || newId(),
      name: current?.name || name,
      category: cell('category') ? category(cell('category')) : current?.category || category('', known?.category),
      hsn: cell('hsn').replace(/\D/g, '').slice(0, 8) || current?.hsn || known?.hsn || '',
      gst: Math.round(gst * 100) / 100,
      unit,
      stock: 0,
      customer,
      technician: price('technician'),
      shop: price('shop'),
      barcode: cell('barcode').replace(/\s+/g, '').slice(0, 64) || current?.barcode || ''
    };
    // Services keep no stock; an update without a stock column keeps the stock there is.
    product.stock = product.category === 'Services' ? 0 : cell('stock') === '' && current ? current.stock : stock;
    const entry = { product, update: Boolean(byName.get(name.toLowerCase())) };
    // The same name twice in one list: the later row wins.
    const before = products.findIndex(item => item.product.name.toLowerCase() === name.toLowerCase());
    if (before >= 0) products[before] = entry; else products.push(entry);
    seen.set(name.toLowerCase(), product);
  });
  return { products, errors, headers };
}
