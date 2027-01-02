// @ts-check
// Counter billing: a quick bill at the shop counter. Items are added by scanning a barcode, typing
// a code or tapping a product; the bill is saved as a paid invoice (or on credit). Shared by the
// website and the app.

/** @typedef {{ id: string, name: string, barcode?: string, hsn?: string, category?: string, stock?: number | null, gst?: number, customer?: number }} Product */
/** @typedef {{ productId: string, qty: number, price: number, discount: number }} CartLine */

export const counterMethods = ['Cash', 'UPI', 'Card', 'Credit'];
/** Businesses that bill mostly at a site or by stay/trip get no counter. */
const noCounterTrades = ['construction', 'interiors', 'exteriors', 'homeservices', 'stays', 'travel'];

/** Whether the counter suits this business: any shop-like trade, or none chosen yet. @param {string[]} types */
export function hasCounter(types) {
  return !types.length || types.some(type => !noCounterTrades.includes(type));
}

/** A barcode as printed: digits and letters only, upper case. @param {string} code */
export function cleanCode(code) {
  return String(code || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
}

/**
 * The product with this barcode, or (when typed) this product code; null when none.
 * @param {Product[]} products @param {string} code
 */
export function productByCode(products, code) {
  const wanted = cleanCode(code);
  if (!wanted) return null;
  return products.find(item => item.barcode && cleanCode(item.barcode) === wanted) || products.find(item => cleanCode(item.id) === wanted) || null;
}

/**
 * Products whose name, barcode or HSN matches every typed word, best first (name starts with the
 * text, then the rest by name). Empty text gives the products sold most often.
 * @param {Product[]} products @param {string} text @param {Record<string, number>} [sold] times each product was sold
 * @param {number} [limit]
 */
export function searchProducts(products, text, sold = {}, limit = 30) {
  const words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
  const popular = (/** @type {Product} */ a, /** @type {Product} */ b) => (sold[b.id] || 0) - (sold[a.id] || 0) || a.name.localeCompare(b.name);
  if (!words.length) return [...products].sort(popular).slice(0, limit);
  const query = words.join(' ');
  const hay = (/** @type {Product} */ item) => `${item.name} ${item.barcode || ''} ${item.hsn || ''}`.toLowerCase();
  return products
    .filter(item => words.every(word => hay(item).includes(word)))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(query)) - Number(a.name.toLowerCase().startsWith(query)) || popular(a, b))
    .slice(0, limit);
}

/** How many times each product was billed on invoices. @param {{ type: string, status?: string, items: { productId: string }[] }[]} documents */
export function soldCounts(documents) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const doc of documents) {
    if (doc.type !== 'Invoice' || doc.status === 'Cancelled') continue;
    for (const item of doc.items || []) counts[item.productId] = (counts[item.productId] || 0) + 1;
  }
  return counts;
}

/**
 * The cart with one more of this product: its line goes up by one, or a new line is added on top.
 * @param {CartLine[]} cart @param {string} productId @param {number} price
 */
export function addToCart(cart, productId, price) {
  const line = cart.find(item => item.productId === productId);
  if (line) return cart.map(item => item === line ? { ...item, qty: item.qty + 1 } : item);
  return [{ productId, qty: 1, price, discount: 0 }, ...cart];
}

/**
 * The cart with this line's quantity changed; at zero or below the line is removed.
 * @param {CartLine[]} cart @param {string} productId @param {number} qty
 */
export function setCartQty(cart, productId, qty) {
  const value = Math.round((Number(qty) || 0) * 1000) / 1000;
  return value > 0 ? cart.map(item => item.productId === productId ? { ...item, qty: value, discount: Math.min(item.discount, value * item.price) } : item) : cart.filter(item => item.productId !== productId);
}

/** Items in the cart (sum of quantities). @param {CartLine[]} cart */
export function cartCount(cart) {
  return Math.round(cart.reduce((sum, item) => sum + item.qty, 0) * 1000) / 1000;
}

/**
 * Cart lines asking for more than is in stock (services and unknown stock are not checked).
 * @param {CartLine[]} cart @param {Product[]} products
 */
export function shortStock(cart, products) {
  return cart.filter(line => {
    const item = products.find(entry => entry.id === line.productId);
    return item && item.category !== 'Services' && typeof item.stock === 'number' && line.qty > item.stock;
  });
}

/** Change to give back when the customer pays this cash amount. @param {number} total @param {number} given */
export function changeDue(total, given) {
  return given > total ? Math.round((given - total) * 100) / 100 : 0;
}
