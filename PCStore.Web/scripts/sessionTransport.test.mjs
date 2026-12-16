// From the repository root: node --experimental-vm-modules --test PCStore.Web/scripts/sessionTransport.test.mjs
// Keep the actual Axios request chain; replace only the network adapter.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import axios from 'axios';

const source = readFileSync(new URL('../src/services/api.js', import.meta.url), 'utf8');

async function setup() {
  let token = 'sample-first-session';
  let storageAvailable = true;
  const sent = [];
  const context = createContext({
    localStorage: {
      getItem() {
        if (!storageAvailable) throw new Error('Storage unavailable');
        return token;
      },
    },
  });
  const replacements = {
    axios: {
      default: {
        create: config => axios.create({
          ...config,
          adapter: async req => {
            sent.push({ url: req.url, authorization: req.headers.get('Authorization') });
            return { data: {}, status: 200, statusText: 'OK', headers: {}, config: req };
          },
        }),
      },
    },
    '@microsoft/signalr': { HubConnectionBuilder: class {}, LogLevel: {} },
    './catalogImages': { withProductImages: item => item },
  };
  const module = new SourceTextModule(source, {
    context,
    initializeImportMeta(meta) { meta.env = {}; },
  });
  await module.link(specifier => {
    const entries = Object.entries(replacements[specifier]);
    return new SyntheticModule(entries.map(([name]) => name), function publishExports() {
      for (const [name, val] of entries) this.setExport(name, val);
    }, { context });
  });
  await module.evaluate();

  return {
    auth: module.namespace.authService,
    cart: module.namespace.cartService,
    orders: module.namespace.orderService,
    sent,
    setToken: value => { token = value; },
    disableStorage: () => { storageAvailable = false; },
  };
}

test('each permission request uses the session active at invocation', async () => {
  const { auth, sent, setToken } = await setup();
  const first = auth.getPermissions();
  setToken('sample-next-session');
  const next = auth.getPermissions();
  await Promise.all([first, next]);
  assert.deepEqual(sent.map(req => req.authorization), [
    'Bearer sample-first-session', 'Bearer sample-next-session',
  ]);
});

test('sign-in, registration and password reset do not send a stale ambient session', async () => {
  const { auth, sent } = await setup();
  await auth.login({});
  await auth.register({});
  await auth.requestPasswordReset({});
  await auth.resetPassword({});
  assert.equal(sent.length, 4);
  assert.ok(sent.every(req => req.authorization === undefined));
});

test('cart and logout respect their explicit session, and guest checkout stays anonymous', async () => {
  const { auth, cart, orders, sent } = await setup();
  await cart.get({ sessionToken: 'sample-cart-session' });
  await auth.logout('sample-ended-session');
  await auth.logout();
  await orders.validateVoucher('TEST', 100, { sessionToken: null });
  assert.deepEqual(sent.map(req => req.authorization), [
    'Bearer sample-cart-session', 'Bearer sample-ended-session', undefined, undefined,
  ]);
});

test('unavailable browser storage does not block anonymous HTTP transport', async () => {
  const { auth, sent, disableStorage } = await setup();
  disableStorage();
  await auth.getPermissions();
  assert.deepEqual(sent, [{ url: '/auth/permissions', authorization: undefined }]);
});
