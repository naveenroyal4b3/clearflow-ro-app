// @ts-check
// Types of business (trades) an owner can choose, and what each one sees: the ready-made products
// that fit it, its job types first, and matching sample data. Shared by the website and the app.
// The keys are stored in organizations.business_types (see supabase/upgrades/2026-12-26-business-types.sql).
import { catalog } from './catalog.js';
import { applianceGroup } from './product-icons.js';

/** Keys and English labels, shown with t(). */
export const trades = [
  ['appliances', 'Appliances & RO'],
  ['ac', 'AC & refrigeration'],
  ['paints', 'Paints & painting'],
  ['electrical', 'Electrical'],
  ['plumbing', 'Plumbing & sanitary'],
  ['security', 'CCTV & security'],
  ['solar', 'Solar'],
  ['interiors', 'Interiors & carpentry'],
  ['exteriors', 'Glass, aluminium & fabrication'],
  ['construction', 'Construction'],
  ['homeservices', 'Home services'],
  ['water', 'Packaged drinking water'],
  ['grocery', 'General & provisional store'],
  ['stays', 'Homestays, hotels & lodges'],
  ['travel', 'Travels, tours & cabs'],
  ['food', 'Restaurants, cafes & food centres'],
  ['salon', 'Salons, beauty parlours & spas'],
  ['stationery', 'Stationery & books'],
  ['cyber', 'Internet & cyber cafes, xerox'],
  ['electronics', 'Mobiles, computers & electronics'],
  ['hardware', 'Hardware store']
];
export const tradeKeys = trades.map(([key]) => key);

// The trades each product type (applianceGroup) belongs to.
/** @type {Record<string, string[]>} */
const tradesOfGroup = {
  ro: ['appliances'], water: ['water'], fridge: ['appliances', 'ac'], ac: ['appliances', 'ac'], washer: ['appliances'], tv: ['appliances', 'electronics'],
  kitchen: ['appliances'], heater: ['appliances', 'plumbing'], cooling: ['appliances'], care: ['appliances'],
  power: ['appliances', 'electrical', 'solar', 'electronics'], pump: ['appliances', 'plumbing'], other: ['appliances'],
  paint: ['paints', 'hardware'], electrical: ['electrical', 'hardware'], plumbing: ['plumbing', 'hardware'], security: ['security', 'electronics'], solar: ['solar'],
  interiors: ['interiors'], grocery: ['grocery'], exteriors: ['exteriors'], construction: ['construction'],
  hardware: ['paints', 'electrical', 'plumbing', 'interiors', 'exteriors', 'construction', 'hardware']
};

// Services by the work in their name; a service that names none (site visit, installation,
// labour, AMC) fits every trade.
/** @type {[string, RegExp][]} */
const serviceRules = [
  ['paints', /paint|putty|primer|waterproof|polish/],
  ['electrical', /electric|wiring|fan and light/],
  ['plumbing', /plumb|bathroom/],
  ['security', /cctv/],
  ['solar', /solar/],
  ['interiors', /kitchen|wardrobe|false ceiling|tile|flooring|carpentry|interior/],
  ['exteriors', /acp|glazing|fabrication|roofing/],
  ['construction', /brickwork|plaster|rcc|construction|mason|helper|excavation|site supervision|borewell/],
  ['homeservices', /pest|cleaning/],
  ['water', /water jar|dispenser/],
  ['grocery', /home delivery/],
  ['stays', /per night|check-in|breakfast|meals|room service|laundry|banquet|pickup/],
  ['travel', /per km|outstation|tour package|ticket booking|booking service|driver bata|toll and parking|cab |tempo|bus rental|car rental|visa|pickup/]
];
// Shops, restaurants, salons, stays and travel do not do site visits, installation or AMC work.
const counterTrades = ['stays', 'travel', 'food', 'salon', 'stationery', 'cyber', 'electronics', 'hardware'];
const generalTrades = tradeKeys.filter(key => !counterTrades.includes(key));

/**
 * The trades a product fits.
 * @param {{ name: string, category: string, trades?: string[] }} item
 * @returns {string[]}
 */
export function tradesOf(item) {
  // Items made for particular types of business say so.
  if (item.trades?.length) return item.trades;
  if (item.category === 'Services') {
    const text = item.name.toLowerCase();
    const matched = serviceRules.filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
    return matched.length ? matched : generalTrades;
  }
  const group = applianceGroup(item);
  // Water plants use RO spare parts, commercial plants and dispensers, not home purifier models.
  if (group === 'ro' && (item.category !== 'Purifiers' || /\blph\b|plant|commercial|dispenser/i.test(item.name))) return ['appliances', 'water'];
  return tradesOfGroup[group] || ['appliances'];
}

/**
 * The ready-made products for these trades (all of them when none is chosen).
 * @param {string[]} types
 */
export function catalogFor(types) {
  if (!types?.length) return catalog;
  return catalog.filter(item => tradesOf(item).some(key => types.includes(key)));
}

// Job types each trade uses most, shown first.
/** @type {Record<string, string[]>} */
const jobsOfTrade = {
  appliances: ['Installation', 'Repair', 'Service / cleaning', 'Filter replacement'],
  ac: ['Installation', 'Gas refill', 'Service / cleaning', 'Repair'],
  paints: ['Site visit / measurement', 'Painting work'],
  electrical: ['Electrical work', 'Repair', 'Installation'],
  plumbing: ['Plumbing work', 'Repair', 'Installation'],
  security: ['Installation', 'Repair', 'Routine maintenance'],
  solar: ['Site visit / measurement', 'Installation', 'Routine maintenance'],
  interiors: ['Site visit / measurement', 'Carpentry / interior work'],
  exteriors: ['Site visit / measurement', 'Fabrication work', 'Installation'],
  construction: ['Site visit / measurement', 'Civil / construction work'],
  homeservices: ['Service / cleaning', 'Routine maintenance'],
  water: ['Installation', 'Service / cleaning', 'Filter replacement'],
  grocery: ['Other']
};

/**
 * All job types, with the ones these trades use most first.
 * @param {string[]} all every job type, in the usual order
 * @param {string[]} types
 */
export function jobTypesFor(all, types) {
  const first = [...new Set((types || []).flatMap(key => jobsOfTrade[key] || []))].filter(type => all.includes(type));
  return [...first, ...all.filter(type => !first.includes(type))];
}

/**
 * The kind of sample data that fits these trades best (a key of sampleTrades in supabase-data.js).
 * @param {string[]} types
 */
export function sampleTradeFor(types) {
  const first = (types || [])[0];
  if (first === 'paints') return 'paints';
  if (first === 'electrical' || first === 'plumbing') return 'electrical';
  if (first === 'interiors' || first === 'exteriors') return 'interiors';
  if (first === 'construction') return 'construction';
  return 'appliances';
}
