import assert from 'node:assert/strict';
import test from 'node:test';
import { catalog } from '../src/catalog.js';
import { catalogFor, jobTypesFor, sampleTradeFor, tradeKeys, trades, tradesOf } from '../src/trades.js';

test('every ready-made item belongs to at least one type of business, and every type has items', () => {
  for (const item of catalog) {
    const keys = tradesOf(item);
    assert.ok(keys.length && keys.every(key => tradeKeys.includes(key)), item.name);
  }
  for (const [key] of trades) assert.ok(catalogFor([key]).length >= 10, key);
  assert.equal(catalogFor([]).length, catalog.length);
});

test('each type sees its own items, not other trades', () => {
  const names = key => catalogFor([key]).map(item => item.name);
  assert.ok(names('paints').includes('Exterior emulsion paint'));
  assert.ok(!names('paints').includes('Split AC 1.5 ton 3 star inverter'));
  assert.ok(names('ac').some(name => /AC/.test(name)));
  assert.ok(names('grocery').includes('Rice (packed, per kg)'));
  assert.ok(!names('grocery').includes('Cement 50 kg'));
  assert.ok(names('water').includes('Packaged drinking water 20 L can'));
  assert.ok(names('water').includes('Generic Commercial RO Plant 1000 LPH'));
  // Home purifier models are for appliance dealers, not water plants.
  assert.ok(!names('water').some(name => /^Kent Grand/.test(name)));
  assert.ok(names('construction').includes('Mason labour (per day)'));
  // Services that name no trade fit every one, except shops, restaurants, salons, stays and travel.
  const counter = ['stays', 'travel', 'food', 'salon', 'stationery', 'cyber', 'electronics', 'hardware'];
  for (const [key] of trades) assert.equal(names(key).includes('Site visit / inspection charges'), !counter.includes(key), key);
  assert.ok(names('food').includes('Masala dosa') && !names('food').includes('Haircut - men'));
  assert.ok(names('salon').includes('Haircut - men'));
  assert.ok(names('stationery').includes('Notebook 200 pages'));
  assert.ok(names('cyber').includes('Xerox / photocopy (per page)'));
  assert.ok(names('electronics').includes('Smartphone') && !names('appliances').includes('Smartphone'));
  assert.ok(names('hardware').includes('Hammer'));
  assert.ok(names('stays').includes('Room rent - standard room (per night)'));
  assert.ok(names('travel').includes('Outstation trip - sedan (per km)'));
  assert.ok(names('stays').includes('Airport / railway station pickup and drop') && names('travel').includes('Airport / railway station pickup and drop'));
  assert.ok(!names('plumbing').some(name => /per night|per km/.test(name)));
  assert.ok(!names('travel').includes('Room rent - standard room (per night)'));
});

test('job types and sample data follow the type of business', () => {
  const all = ['Installation', 'Repair', 'Gas refill', 'Site visit / measurement', 'Painting work', 'Other'];
  assert.deepEqual(jobTypesFor(all, ['paints']).slice(0, 2), ['Site visit / measurement', 'Painting work']);
  assert.deepEqual(jobTypesFor(all, ['ac']).slice(0, 3), ['Installation', 'Gas refill', 'Repair']);
  assert.deepEqual(jobTypesFor(all, []), all);
  assert.equal(sampleTradeFor(['paints']), 'paints');
  assert.equal(sampleTradeFor(['plumbing']), 'electrical');
  assert.equal(sampleTradeFor(['construction', 'paints']), 'construction');
  assert.equal(sampleTradeFor([]), 'appliances');
});
