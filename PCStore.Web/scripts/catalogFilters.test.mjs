import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogQuery, facetOptions, productFacets } from '../src/services/catalogFilters.js';

const ram = (name, capacityGb) => ({ categoryType: 'RAM', name, additionalSpecs: { capacityGb } });

test('RAM uses the total kit capacity; 8GB does not match 48GB or 2x8GB', () => {
  const kits = [ram('8GB', 8), ram('16GB (2x8GB)', 16), ram('32GB (2x16GB)', 32),
    ram('48GB (2x24GB)', 48), ram('64GB (2x32GB)', 64)];
  for (const item of kits) {
    assert.deepEqual(productFacets(item), [item.additionalSpecs.capacityGb + 'GB']);
  }
  assert.deepEqual(facetOptions(kits.reverse()), ['8GB', '16GB', '32GB', '48GB', '64GB']);
});

test('missing metadata: total and module-only names; invalid data does not match', () => {
  assert.deepEqual(productFacets(ram('32 GB (2x16 GB)')), ['32GB']);
  assert.deepEqual(productFacets(ram('2 × 8 GB')), ['16GB']);
  assert.deepEqual(productFacets(ram('48GB')), ['48GB']);
  assert.deepEqual(productFacets(ram('unknown')), []);
});

test('GPU and SSD use spec fields and decimal TB from the storage catalog', () => {
  assert.deepEqual(productFacets({ categoryType: 'GPU', name: 'GPU', additionalSpecs: { vramGb: 12 } }), ['12GB']);
  const disks = [2000, 1000, 512, 500, 512].map(capacityGb => ({ categoryType: 'SSD', additionalSpecs: { capacityGb } }));
  assert.deepEqual(facetOptions(disks), ['500GB', '512GB', '1TB', '2TB']);
});

test('cooler type and radiator size can be absent from the display name', () => {
  const cooler = { categoryType: 'Cooler', name: 'Corsair H150i', additionalSpecs: { coolingType: 'AIO Liquid', radiatorSizeMm: 360 } };
  assert.deepEqual(productFacets(cooler), ['AIO', '360mm']);
  assert.deepEqual(productFacets({ ...cooler, additionalSpecs: { coolingType: 'Air Cooler', fanSizeMm: 120 } }), ['Air']);
});

test('builder does not inherit store search/category/sort and shop state survives', () => {
  const filters = ['RAM', '  Kingston ', 'price_desc'];
  assert.deepEqual(catalogQuery('builder', ...filters), { categoryType: 'ALL', searchTerm: '', sortBy: 'default' });
  assert.deepEqual(catalogQuery('home', ...filters), { categoryType: 'RAM', searchTerm: 'Kingston', sortBy: 'price_desc' });
});
