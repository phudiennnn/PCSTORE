import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeBuild, ramTypesMatch, rankReplacementCandidates } from '../src/services/customerBuild.js';
import { recordSubmittedOrderRequest, orderLookupInput } from '../src/services/customerOrder.js';
import { normalizeProduct } from '../src/services/catalogFilters.js';

test('no compatibility claim from missing or empty data', () => {
  assert.deepEqual(analyzeBuild({}), { errors: [], checks: 0, estimatedWatts: 0, psuWatts: 0 });
  assert.equal(analyzeBuild({ CPU: { socket: 'LGA1700' }, Mainboard: {} }).checks, 0);
});

test('checks CPU socket and discrete DDR standards without substring collisions', () => {
  assert.equal(ramTypesMatch('DDR4 / DDR5', 'DDR5-5600'), true);
  assert.equal(ramTypesMatch('DDR50', 'DDR5'), false);
  assert.equal(ramTypesMatch('', 'DDR5'), null);
  const build = {
    Mainboard: { socket: 'LGA 1700', ramType: 'DDR5' },
    CPU: { socket: 'lga1700' },
    RAM: { ramType: 'DDR4' },
  };
  assert.equal(analyzeBuild(build).checks, 2);
  assert.equal(analyzeBuild(build).errors.length, 1);
  assert.match(analyzeBuild(build).errors[0], /RAM/);
});

test('uses real clearance or wattage when supplied; does not interpret a radiator as an air cooler', () => {
  const build = {
    CPU: { tdpWattage: 105 },
    GPU: { lengthMm: 350, tdpWattage: '320' },
    PSU: { additionalSpecs: { wattage: 450 } },
    Case: { additionalSpecs: { maxGpuLengthMm: 340, maxCpuCoolerHeightMm: 155 } },
    Cooler: { additionalSpecs: { coolingType: 'Air Cooler', heightMm: 162 } },
  };
  assert.equal(analyzeBuild(build).estimatedWatts, 475);
  assert.equal(analyzeBuild(build).errors.length, 3);
  assert.equal(analyzeBuild({ ...build, Cooler: { additionalSpecs: { coolingType: 'AIO', heightMm: 300 } } }).errors.length, 2);
  assert.equal(analyzeBuild({ ...build, GPU: { lengthMm: 340, tdpWattage: 250 }, Cooler: null }).errors.length, 0);
});

test('replacement excludes incompatible, unavailable, out-of-budget and different-category parts, then sorts by price gap', () => {
  const current = { id: 1, categoryType: 'GPU', price: 1000, stockQuantity: 1 };
  const products = [current, ...[
    [2, 1090, 1, 'GPU'], [3, 990, 1, 'GPU'], [4, 980, 0, 'GPU'],
    [5, 790, 1, 'GPU'], [6, 1000, 1, 'PSU'], [7, 1005, 1, 'GPU'], [8, 1010, 2, 'GPU'],
  ].map(([id, price, stockQuantity, categoryType])=>({ id, price, stockQuantity, categoryType }))];
  assert.deepEqual(rankReplacementCandidates(current, products, item => item.id !== 7).map(p=>p.id), [3,8,2]);
});

test('accepted order action appears without a second network request; the update is immutable and deduplicated', () => {
  const source = [{ id: 1, status: 'Completed' }, { id: 2, status: 'Pending' }];
  const accepted = { id: 3, requestType: 'Refund', status: 'Pending' };
  const updated = recordSubmittedOrderRequest(source, 1, accepted);
  assert.equal(source[0].actionRequests, undefined);
  assert.equal(updated[1], source[1]);
  assert.deepEqual(updated[0].actionRequests, [accepted]);
  assert.equal(recordSubmittedOrderRequest(updated, 1, accepted)[0], updated[0]);
});

test('lookup requires both fields and preserves a phone’s formatting apart from surrounding spaces', () => {
  assert.equal(orderLookupInput('PC123', '   '), null);
  assert.deepEqual(orderLookupInput(' pc123 ', ' 099 12345 '), { orderCode: 'pc123', receiverPhone: '099 12345' });
});

test('catalog specs fallback stays safe and does not mutate source product', () => {
  const product = { id: 12, additionalSpecsJson: '{"vramGb":12}' };
  assert.deepEqual(normalizeProduct(product).additionalSpecs, { vramGb: 12 });
  assert.equal(product.additionalSpecs, undefined);
  for (const additionalSpecsJson of ['null', '[]', '{broken', '2']) {
    assert.deepEqual(normalizeProduct({ id: 12, additionalSpecsJson }).additionalSpecs, {});
  }
});
