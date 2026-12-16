import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Transform the same JSX and icons as the shop, without starting an HTTP listener.
const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  cacheDir: 'node_modules/.vite-storefront-test',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { Categories, ProductList, ShopHeader } = await vite.ssrLoadModule(
  '/src/components/StoreFront.jsx',
);
const { default: ComparisonRow } = await vite.ssrLoadModule('/src/components/ComparisonRow.jsx');
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props));
const product = { id: 1, name: 'CPU thử nghiệm', price: 1500000, stockQuantity: 1, categoryType: 'CPU' };

test('guest has order lookup and cart but no workspace action', () => {
  const html = render(ShopHeader, { search: '', cartSize: 2, openCart() {} });
  assert.match(html, /Tra cứu đơn hàng/);
  assert.match(html, /Giỏ hàng, 2 sản phẩm/);
  assert.doesNotMatch(html, /Khu vực làm việc/);
});

test('category navigation identifies current choice and preserves unknown categories', () => {
  const categories = [
    { id: 1, type: 'Future', name: 'Linh kiện mới' },
    { id: 2, type: 'CPU', name: 'CPU' },
  ];
  const html = render(Categories, { categories, selected: 'CPU' });
  assert.match(html, /title="CPU" aria-pressed="true"/);
  assert.match(html, /Linh kiện mới/);
  assert.equal(categories[0].type, 'Future');
});

test('catalog renders at most 20 cards at first and reports remaining results', () => {
  const items = Array.from({ length: 23 }, (_, id) => ({ ...product, id }));
  const html = render(ProductList, { items, compare: [] });
  assert.equal(html.match(/<article/g).length, 20);
  assert.match(html, /Xem thêm 3 sản phẩm/);
});

test('sold-out items cannot enter the cart and product names are escaped', () => {
  const html = render(ProductList, {
    items: [{ ...product, name: '<fake>', stockQuantity: 0 }],
    compare: [],
  });
  assert.match(html, /Hết hàng/);
  assert.match(html, /class="part-actions"><button disabled/);
  assert.match(html, /&lt;fake&gt;/);
  assert.doesNotMatch(html, /<fake>/);
});

test('comparison blocks a different category while retaining the original choice', () => {
  const html = render(ProductList, {
    items: [product, { ...product, id: 2, categoryType: 'GPU' }],
    compare: [product],
  });
  assert.match(html, /Đã chọn so sánh/);
  assert.match(html, /class="part-compare" aria-pressed="false" disabled/);
});

const compareRow = (values, isBetter) => render(ComparisonRow, { label: 'Thông số', values, isBetter });
test('comparison never ranks category labels, GHz text, missing data or all-equal rows', () => {
  for (const values of [
    ['AM5', 'LGA 1700'],
    ['2.5 GHz', '3.8 GHz'],
    [32, 64],
  ]) {
    assert.doesNotMatch(compareRow(values, 'none'), /nhất/);
  }
  assert.doesNotMatch(compareRow([null, '', 32], 'higher'), /nhất/);
  assert.doesNotMatch(compareRow([16, '16'], 'lower'), /nhất/);
});
test('comparison ranks numeric values in the requested direction including zero and ties', () => {
  assert.match(compareRow([0, 2, 4], 'lower'), />0<small[^>]*>Thấp nhất/);
  assert.equal(compareRow([8, 12, '12'], 'higher').match(/Cao nhất/g).length, 2);
});
