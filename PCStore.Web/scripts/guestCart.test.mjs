// From the repository root: node --experimental-vm-modules --test PCStore.Web/scripts/guestCart.test.mjs
// The hook runs with independent tab state, simulated storage events, and no real network requests.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

const key = 'pcstore_guest_cart';
const tokenKey = 'pcstore_access_token';
const source = readFileSync(new URL('../src/services/useShopCart.js', import.meta.url), 'utf8');
const nextTick = () => new Promise(resolve => setImmediate(resolve));

function browser(withLocks = true) {
  const storage = new Map();
  const localStorage = {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => { storage.set(k, v); },
    removeItem: k => { storage.delete(k); }
  };
  let held = false;
  const navigator = withLocks ? { locks: {
    async request(name, options, fn) {
      assert.equal(name, key);
      assert.equal(options.ifAvailable, true);
      if (held) return fn(null);
      held = true;
      try { return await fn({ name }); } finally { held = false; }
    }
  } } : {};
  async function tab(user = null, token = null) {
    let index = 0;
    let dirty = true;
    const effects = [];
    const cells = [];
    const listeners = new Set();
    const sameDeps = (x, y) => x?.length === y?.length && x.every((v, i) => Object.is(v, y[i]));
    const cartCalls = [];
    const context = createContext({
      console, AbortController, localStorage, navigator,
      window: {
        addEventListener: (name, fn) => { if (name === 'storage') listeners.add(fn); },
        removeEventListener: (name, fn) => { if (name === 'storage') listeners.delete(fn); },
      },
    });
    const api = {
      cartService: {
        async get(options) {
          cartCalls.push(options.sessionToken);
          return { userId: user.id, items: [{ id: 'customer-only', quantity: 1 }] };
        },
      },
      getApiErrorMessage: (error, msg) => error?.message || msg,
    };
    // Minimal rendering semantics for exercise of state/effects, independent of a DOM.
    const react = {
      useState(initial) {
        const n = index++;
        if (!cells[n]) cells[n] = { value: initial };
        return [cells[n].value, value => {
          const prev = cells[n].value;
          const next = typeof value === 'function' ? value(prev) : value;
          if (!Object.is(prev, next)) { dirty = true; cells[n].value = next; }
        }];
      },
      useMemo(fn, deps) {
        const n = index++;
        if (!cells[n] || !sameDeps(cells[n].deps, deps)) cells[n] = { value: fn(), deps };
        return cells[n].value;
      },
      useRef(initial) {
        const n = index++;
        if (!cells[n]) cells[n] = { current: initial };
        return cells[n];
      },
      useEffect(fn, deps) {
        const n = index++;
        if (!cells[n] || !sameDeps(cells[n].deps, deps)) {
          effects.push(() => { cells[n]?.cleanup?.(); cells[n] = { deps, cleanup: fn() }; });
        }
      }
    };
    const imports = { react, './api': api, './catalogImages': { withProductImages: item => item } };
    const module = new SourceTextModule(source, { context });
    await module.link(specifier => {
      const exports = imports[specifier];
      assert.ok(exports, `Unexpected hook import: ${specifier}`);
      return new SyntheticModule(Object.keys(exports), function publishExports() {
        for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
      }, { context });
    });
    await module.evaluate();
    const hook = module.namespace.default;
    let result;
    function render() {
      for (let pass = 0; dirty && pass < 20; pass += 1) {
        dirty = false;
        index = 0;
        result = hook(user, token);
        while (effects.length) effects.shift()();
      }
      assert.equal(dirty, false);
      return result;
    }
    return {
      render, cartCalls,
      notify(changedKey = key, storageArea = localStorage) {
        for (const listener of listeners) listener({ key: changedKey, storageArea });
      },
      session(newUser, newToken) { user = newUser; token = newToken; dirty = true; },
    };
  }
  return { localStorage, tab, set(items) { localStorage.setItem(key, JSON.stringify(items)); }};
}
const item = (id, quantity = 1) => ({ id, quantity, name: `Sản phẩm ${id}`, stockQuantity: 4, price: 100, listPrice: 100 });
const plain = x => JSON.parse(JSON.stringify(x));
test('guest restore drops invalid and duplicate lines without hiding valid products', async () => {
  const b = browser();
  const good = item(1);
  const unavailable = { ...item(2), stockQuantity: null, imageUrl: { invalid: true } };
  b.set([null, {}, good, item(1, 3), item(3, 'two'), { ...item(4), price: -5 }, { ...item(5), name: {} }, unavailable]);
  const a = await b.tab();
  assert.deepEqual(plain(a.render().items), [good, { ...item(2), stockQuantity: 0 }]);
});

test('guest tabs mirror add, quantity and removal on storage notifications', async () => {
  const b = browser();
  const a = await b.tab();
  const c = await b.tab();
  a.render(); c.render();
  for (const items of [[item(1)], [item(1, 2)], []]) {
    await a.render().run(({ publish }) => publish(items));
    c.notify();
    assert.deepEqual(plain(c.render().items), items);
  }
});
test('stale guest action reloads newer state without changing it and retry works', async () => {
  const b = browser();
  const a = await b.tab();
  a.render();
  b.set([item(2)]);
  let called = false;
  await assert.rejects(a.render().run(({ publish }) => { called = true; publish([item(1)]); }), /thay đổi ở tab khác/);
  assert.equal(called, false);
  assert.deepEqual(plain(a.render().items), [item(2)]);
  await a.render().run(({ publish }) => publish([item(2), item(1)]));
  assert.deepEqual(JSON.parse(b.localStorage.getItem(key)), [item(2), item(1)]);
});
test('other guest tab cannot mutate an in-flight guest checkout snapshot', async () => {
  const b = browser();
  b.set([item(1)]);
  const a = await b.tab();
  const c = await b.tab();
  c.render();
  let done;
  const promise = a.render().run(async ({ publish }) => { await new Promise(r => { done = r; }); publish([]); });
  let called = false;
  await assert.rejects(c.render().run(() => { called = true; }), /đang cập nhật ở tab khác/);
  assert.equal(called, false);
  c.render().refreshPrices(new Map([[1, { price: 90, listPrice: 100, stockQuantity: 4 }]]));
  await nextTick();
  assert.equal(JSON.parse(b.localStorage.getItem(key))[0].price, 100);
  done();
  await promise;
  c.notify();
  assert.deepEqual(plain(c.render().items), []);
});
test('guest events cannot publish into a customer session; returning to guest restores guest items', async () => {
  const b = browser();
  b.set([item(1)]);
  const a = await b.tab();
  a.render();
  b.localStorage.setItem(tokenKey, 'customer-token');
  a.session({ id: 5, role: 'Customer' }, 'customer-token');
  a.render();
  await nextTick();
  b.set([item(2)]);
  a.notify();
  assert.deepEqual(plain(a.render().items), [{ id: 'customer-only', quantity: 1 }]);
  assert.deepEqual(a.cartCalls, ['customer-token']);
  b.localStorage.removeItem(tokenKey);
  a.session(null, null);
  assert.deepEqual(plain(a.render().items), [item(2)]);
});
test('without Web Locks, ordinary mutations and sync still work', async () => {
  const b = browser(false);
  const a = await b.tab();
  a.render();
  await a.render().run(({ publish }) => publish([item(1)]));
  b.set([item(2)]);
  a.notify(null);
  assert.deepEqual(plain(a.render().items), [item(2)]);
});
test('guest price refresh writes latest quantities and propagates to other tabs', async () => {
  const b = browser();
  b.set([item(1)]);
  const a = await b.tab();
  const c = await b.tab();
  a.render(); c.render();
  b.set([item(1, 3)]);
  a.render().refreshPrices(new Map([[1, { price: 99, listPrice: 100, stockQuantity: 4 }]]));
  await nextTick();
  c.notify();
  assert.deepEqual(plain(c.render().items), [{ ...item(1, 3), price: 99 }]);
});
