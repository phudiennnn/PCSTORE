// Synthetic component workflows; no browser, database, or network.
// Run from PCStore.Web: node --experimental-vm-modules scripts/test-admin-workflows.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';

const tick = () => new Promise(resolve => setImmediate(resolve));
const same = (a, b) => a && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const jsx = (type, props) => ({ type, props });
const text = node => node == null || typeof node === 'boolean' ? '' : Array.isArray(node)
  ? node.map(text).join(' ') : typeof node === 'object' ? text(node.props?.children) : String(node);
const find = (node, match) => node && typeof node === 'object' && (Array.isArray(node)
  ? node.map(child => find(child, match)).find(Boolean)
  : match(node) ? node : find(node.props?.children, match));
const allow = module => ({ module, action: 'view', isAllowed: true });
const event = { preventDefault() {} };
const service = calls => (...args) => new Promise((resolve, reject) => calls.push({ args, resolve, reject }));

async function setup(component, { props = {}, services = {}, extraWindow = {}, imports = {} } = {}) {
  const file = fileURLToPath(new URL('../src/components/' + component + '.jsx', import.meta.url));
  const compiled = (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
  const slots = [], effects = [], timers = new Map();
  let index = 0, view, nextTimer = 0;
  const window = {
    setInterval: () => ++nextTimer,
    clearInterval() {},
    setTimeout: fn => { const id = ++nextTimer; timers.set(id, fn); return id; },
    clearTimeout: id => timers.delete(id),
    ...extraWindow,
  };
  const react = {
    useRef(value) { const slot = index++; return slots[slot] ??= { current: value }; },
    useMemo(compute, deps) {
      const slot = index++;
      if (!same(slots[slot]?.deps, deps)) slots[slot] = { value: compute(), deps };
      return slots[slot].value;
    },
    useEffect(run, deps) {
      const slot = index++, previous = slots[slot];
      if (same(previous?.deps, deps)) return;
      const current = slots[slot] = { deps };
      effects.push(() => { previous?.clean?.(); current.clean = run(); });
    },
  };
  react.useState = initial => {
    const slot = index++, state = slots[slot] ??= { value: typeof initial === 'function' ? initial() : initial };
    return [state.value, update => { state.value = typeof update === 'function' ? update(state.value) : update; }];
  };
  react.useCallback = (fn, deps) => react.useMemo(() => fn, deps);
  const iconNames = compiled.match(/import \{ ([^}]+) \} from "lucide-react"/)?.[1].split(', ').filter(Boolean) ?? [];
  const modules = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'lucide-react': Object.fromEntries(iconNames.map(name => [name, name])),
    '../services/api': { adminService: {}, orderService: {}, staffService: {}, productService: {}, ...services, getApiErrorMessage: (error, fallback) => error?.message || fallback },
    '../services/orderDelivery': { deliveryConfirmationLabels: {} },
    ...imports,
  };
  const context = vm.createContext({ window, queueMicrotask, AbortController, URL });
  const executable = new vm.SourceTextModule(compiled, { context });
  await executable.link(specifier => {
    const values = modules[specifier] ?? (specifier.endsWith('.css') ? {} : { default: specifier });
    return new vm.SyntheticModule(Object.keys(values), function init() {
      for (const [name, value] of Object.entries(values)) this.setExport(name, value);
    }, { context });
  });
  await executable.evaluate();
  const render = () => {
    index = 0;
    view = executable.namespace.default(props);
    effects.splice(0).forEach(run => run());
  };
  const update = async () => { render(); await tick(); render(); };
  await update();
  return {
    update,
    get view() { return view; },
    get text() { return text(view); },
    find: predicate => {
      const element = find(view, predicate);
      assert.ok(element, 'Expected control was not rendered');
      return element;
    },
    click: label => {
      const element = find(view, x => x.type === 'button' && text(x).includes(label));
      assert.ok(element, 'Missing button: ' + label);
      return element.props.onClick();
    },
    runTimers: () => {
      const pending = [...timers.values()];
      timers.clear();
      return pending.map(run => run());
    },
  };
}

{
  const requests = [];
  const matrix = (role, label) => ({
    role, isProtected: false,
    modules: [{ key: 'fixture', label }],
    actions: [{ key: 'view', label: 'Fixture view' }],
    permissions: [{ module: 'fixture', action: 'view', isAllowed: true }],
  });
  const app = await setup('AdminPanel', {
    props: { permissions: [allow('permissions'), allow('customers')] },
    services: { adminService: { getRolePermissions: service(requests) } },
  });
  assert.equal(app.view.props.tab, 'customers');
  app.view.props.onTabChange('permissions'); await app.update();
  requests[0].resolve(matrix('Staff', 'SYN-STAFF')); await app.update();
  app.find(x => x.type === 'select' && x.props.value === 'Staff').props.onChange({ target: { value: 'Manager' } });
  await app.update();
  assert.equal(requests[1].args[0], 'Manager');
  app.view.props.onTabChange('customers'); await app.update();
  app.view.props.onTabChange('permissions'); await app.update();
  requests[2].resolve(matrix('Manager', 'SYN-LATEST-MANAGER')); await app.update();
  requests[1].resolve(matrix('Manager', 'SYN-OBSOLETE-MANAGER')); await app.update();
  assert.match(app.text, /SYN-LATEST-MANAGER/);
  assert.doesNotMatch(app.text, /SYN-OBSOLETE-MANAGER/);
}
{
  const writes = [];
  const stock = [{ id: 1, name: 'SYN-RAM', sku: 'SYN-RAM', categoryId: 1, status: 'Available',
    actualStock: 5, heldQuantity: 1, availableQuantity: 4, lowStockThreshold: 2 }];
  const app = await setup('AdminPanel', {
    props: { catalogOnly: true, permissions: [allow('inventory')] },
    services: { adminService: { getInventory: async () => stock, getCategories: async () => [], receiveInventory: service(writes) },
      orderService: { connectToNewOrderNotifications: async () => ({ stop: async () => {} }) } },
  });
  assert.equal(app.view.props.tab, 'inventory');
  app.click('Nhập kho'); await app.update();
  const submit = () => app.find(x => x.type === 'form' && typeof x.props.onSubmit === 'function').props.onSubmit(event);
  await submit(); await app.update(); assert.equal(writes.length, 0);
  assert.match(app.text, /Nhập số lượng nguyên dương/);
  app.find(x => x.type === 'input' && x.props.min === '1').props.onChange({ target: { value: '2' } });
  await app.update();
  const first = submit(), repeated = submit();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].args[1].quantity, 2);
  writes[0].resolve({}); await Promise.all([first, repeated]); await app.update();
  assert.match(app.text, /Đã nhập thêm hàng/);
}
{
  const reviews = [], orderFetches = [];
  const fixture = (id, status, orderCode) => ({ id, status, orderCode, receiverName: 'Fixture', receiverPhone: '', items: [] });
  let orderRows = [fixture(1, 'Pending', 'SYN-PENDING')];
  const requests = [{ id: 1, status: 'Pending', orderStatus: 'Pending', orderCode: 'SYN-PENDING', reason: 'Fixture', totalAmount: 0 }];
  const app = await setup('AdminPanel', {
    props: { permissions: [allow('orders')] },
    services: { orderService: {
      getAllOrders: async (...args) => { orderFetches.push(args); return orderRows; },
      getOrderActionRequests: async () => requests,
      reviewOrderActionRequest: service(reviews),
      connectToNewOrderNotifications: async () => ({ stop: async () => {} }),
    } },
  });
  app.find(x => x.props.id === 'orders-status-filter').props.onChange({ target: { value: 'Pending' } });
  await app.update();
  app.click('Yêu cầu hủy/hoàn chờ duyệt'); await app.update();
  const approval = app.click('Phê duyệt'), repeated = app.click('Phê duyệt');
  assert.equal(reviews.length, 1);
  app.view.props.onTabChange('orders'); await app.update();
  orderRows = [fixture(1, 'Cancelled', 'SYN-CANCELLED'), fixture(2, 'Pending', 'SYN-OTHER')];
  reviews[0].resolve({ message: 'SYN-APPROVED' });
  await Promise.all([approval, repeated]); await app.update();
  assert.equal(orderFetches.length, 3);
  assert.deepEqual(orderFetches.at(-1), []);
  assert.match(app.text, /SYN-OTHER/);
  assert.doesNotMatch(app.text, /SYN-CANCELLED/);
  app.find(x => x.props.id === 'orders-status-filter').props.onChange({ target: { value: 'ALL' } });
  await app.update();
  assert.match(app.text, /SYN-CANCELLED/);
}
{
  const details = [], searches = [];
  const fixture = (id, fullName) => ({ id, fullName, customerCode: 'SYN-' + id, email: 'fixture@example.invalid', totalSpent: 0 });
  const alpha = fixture(1, 'SYN-ALPHA'), beta = fixture(2, 'SYN-BETA');
  const app = await setup('CustomerLookup', { services: { staffService: {
    searchCustomers: service(searches), getCustomerHistory: service(details),
  } } });
  const search = async term => {
    app.find(x => x.type === 'input').props.onChange({ target: { value: term } });
    await app.update();
    void app.find(x => x.type === 'form').props.onSubmit(event);
    await app.update();
  };
  await search('fixture');
  searches[0].resolve([alpha, beta]); await app.update();
  const first = app.click('SYN-ALPHA'), second = app.click('SYN-BETA');
  details[1].resolve({ customer: beta, orders: [], builds: [] }); await second; await app.update();
  details[0].resolve({ customer: alpha, orders: [], builds: [] }); await first; await app.update();
  assert.match(text(app.find(x => x.type === 'h3')), /SYN-BETA/);
  const oldDetail = app.click('SYN-ALPHA');
  await search('other fixture');
  searches[1].resolve([]); await app.update();
  details[2].resolve({ customer: alpha, orders: [], builds: [] }); await oldDetail; await app.update();
  assert.doesNotMatch(app.text, /SYN-ALPHA|SYN-BETA/);
}
{
  const calls = [];
  const fixture = (id, categoryType) => ({ id, name: 'SYN Test fixture ' + id, categoryType, sku: 'SYN-' + id, stockQuantity: 5 });
  const products = [fixture(1, 'CPU'), fixture(2, 'RAM'), fixture(3, 'RAM')];
  const app = await setup('StaffCompatibilityTool', { services: {
    productService: { getProducts: async () => products }, staffService: { checkPcCompatibility: service(calls) },
  } });
  const add = async id => {
    app.find(x => x.props.id === 'staff-component-search').props.onChange({ target: { value: 'Test fixture ' + id } });
    await app.update(); app.click('Test fixture ' + id); await app.update();
  };
  const report = (isCompatible, message) => ({ isCompatible, issues: message ? [{ code: 'ram-type', message }] : [], suggestedReplacements: [] });
  await add(1);
  const [first] = app.runTimers();
  calls[0].resolve(report(true)); await first; await app.update();
  assert.match(app.text, /Cấu hình tương thích/);
  await add(2);
  assert.doesNotMatch(app.text, /Cấu hình tương thích/);
  assert.match(app.text, /Đang quét quy tắc/);
  const [second] = app.runTimers(); await add(3);
  assert.equal(calls[1].args[1].signal.aborted, true);
  const [third] = app.runTimers();
  calls[2].resolve(report(false, 'SYN-NEW-RESULT')); await third; await app.update();
  calls[1].resolve(report(false, 'SYN-OLD-RESULT')); await second; await app.update();
  assert.match(app.text, /SYN-NEW-RESULT/);
  assert.doesNotMatch(app.text, /SYN-OLD-RESULT/);
}
{
  const log = [];
  let printed = 0, closed = 0;
  const app = await setup('OrderDocumentPreview', {
    props: { orderId: 20, documentType: 'invoice', onClose: () => { closed += 1; } },
    services: { orderService: { getOrderById: async () => ({ id: 20, orderCode: 'SYN-ORDER', items: [] }), recordDocumentPrint: service(log) } },
    extraWindow: { location: { origin: 'https://example.invalid' }, print: () => { printed += 1; } },
    imports: { qrcode: { default: { toDataURL: async () => 'data:image/png,fixture' } } },
  });
  const start = app.click('In / Lưu PDF');
  const duplicate = app.click('In / Lưu PDF');
  app.find(x => x.props['aria-label'] === 'Đóng xem trước').props.onClick();
  assert.equal(log.length, 1); assert.equal(closed, 1);
  log[0].resolve({}); await Promise.all([start, duplicate]);
  assert.equal(printed, 0);
}
console.log('PASS: admin tab fallback/latest role results; inventory and order review workflow; customer selection/search freshness; compatibility debounce/results; document close while logging');
