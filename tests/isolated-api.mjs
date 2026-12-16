// Run through Invoke-IsolatedApiTests.ps1. Never accepts a server URL or an existing database.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { join, basename, dirname } from 'node:path';
import net from 'node:net';

const [root, bin, dotnet] = process.argv.slice(2);
if (!root || !/^PCStore-api-tests-[a-f0-9]{32}$/.test(basename(root))) {
  throw Error('Run with pwsh -File tests/Invoke-IsolatedApiTests.ps1');
}
const api = join(root, 'artifacts', 'bin', 'PCStore.API', 'debug', 'PCStore.API.dll');
const data = join(root, 'db');
if (!existsSync(api) || existsSync(data)) throw Error('Expected a fresh fixture with a built API.');
const password = randomBytes(24).toString('hex');
const accountKey = randomBytes(24).toString('hex');

// Explicit allowlist: do not inherit deployment secrets, SMTP, or database configuration.
const cleanEnv = {
  SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, PATH: process.env.PATH,
  USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root, TEMP: root, TMP: root,
  COMSPEC: process.env.COMSPEC, PROCESSOR_ARCHITECTURE: process.env.PROCESSOR_ARCHITECTURE,
};
function cmd(file, args) {
  const result = spawnSync(join(bin, file + '.exe'), args, {
    cwd: root, encoding: 'utf8', env: cleanEnv, windowsHide: true, timeout: 30000,
  });
  if (result.status !== 0) throw Error(file + ': ' + (result.error || result.stderr || result.status));
}
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject).listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}
const pgport = await freePort();
let port = await freePort();
while (port === pgport) port = await freePort();
const url = 'http://127.0.0.1:' + port;
let replicaPort = await freePort();
while (replicaPort === pgport || replicaPort === port) replicaPort = await freePort();
const replicaUrl = 'http://127.0.0.1:' + replicaPort;
async function request(path, token, body, method = body ? 'POST' : 'GET', base = url) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : {}, cacheControl: response.headers.get("cache-control") };
}

let checks = 0;
let failures = 0;
function check(ok, label, actual = '') {
  checks++;
  if (!ok) failures++;
  console.log((ok ? 'PASS ' : 'FAIL ') + label, actual);
}
function must(result, expected, label) {
  check(result.status === expected, label, result.status);
  if (result.status !== expected) throw Error('Stopped at ' + label);
  return result.data;
}
function codes(responses) {
  return responses.map(r => r.status).sort().join(',');
}

// Fail before accepting recipients or message data.
let smtpConnections = 0;
const smtp = net.createServer(socket => {
  smtpConnections++;
  socket.on('error', () => {});
  socket.end('421 Test service unavailable\r\n');
});
let pg = false;
const applications = [];
function startApp(address, env) {
  const app = spawn(dotnet, [api], {
    cwd: root, windowsHide: true, env: { ...env, ASPNETCORE_URLS: address }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  applications.push(app);
  let ready = false;
  let startupError;
  let logs = '';
  app.on('error', error => { startupError = error; });
  for (const ch of [app.stdout, app.stderr]) ch.on('data', buffer => {
    logs = (logs + buffer).slice(-12000);
    ready ||= logs.includes('Now listening on: ' + address);
  });
  return async () => {
    for (let i = 0; i < 360 && app.exitCode === null && !startupError && !ready; i++) await sleep(250);
    if (startupError || app.exitCode !== null || !ready) {
      const reason = logs.match(/(?:SqlState|SQLSTATE):? ?[0-9A-Z]{5}/)?.[0] || 'exit=' + app.exitCode;
      throw Error('Isolated API did not start (' + reason + ').');
    }
  };
}
try {
  const pwfile = join(root, 'random.txt');
  writeFileSync(pwfile, password + '\n', { flag: 'wx' });
  try {
    cmd('initdb', ['-D', data, '--locale=C', '--encoding=UTF8', '-U', 'pcqa',
      '--auth=scram-sha-256', '--pwfile=' + pwfile, '--no-sync']);
  } finally {
    unlinkSync(pwfile);
  }
  for (const file of ['server.crt', 'server.key']) renameSync(join(root, file), join(data, file));
  cmd('pg_ctl', ['-D', data, '-l', join(root, 'isolated.log'), '-o',
    '-p ' + pgport + ' -h 127.0.0.1 -c ssl=on -c shared_buffers=24MB -c max_connections=24',
    '-w', '-t', '15', 'start']);
  pg = true;
  const env = {
    ...cleanEnv, DOTNET_ROOT: dirname(dotnet), ASPNETCORE_URLS: url, ASPNETCORE_ENVIRONMENT: 'Production',
    ASPNETCORE_CONTENTROOT: root, Logging__LogLevel__Default: 'Warning',
    'Logging__LogLevel__Microsoft.Hosting.Lifetime': 'Information',
    DATABASE_URL: 'postgresql://pcqa:' + password + '@127.0.0.1:' + pgport + '/postgres',
    Email__SmtpHost: '', Email__SmtpPort: '0',
    Backup__Directory: join(root, 'test-backups'),
    Backup__PgDumpPath: join(bin, 'pg_dump.exe'), Backup__PgRestorePath: join(bin, 'pg_restore.exe'),
    Bootstrap__AdminEmail: 'qa-admin@example.invalid', Bootstrap__AdminPassword: accountKey,
    Bootstrap__StaffEmail: 'qa-staff@example.invalid', Bootstrap__StaffPassword: accountKey,
  };
  // Both hosted processes start with the same empty database and distinct loopback ports.
  await new Promise((resolve, reject) => smtp.once('error', reject).listen(0, '127.0.0.1', resolve));
  const replicaEnv = { ...env, Email__SmtpHost: '127.0.0.1', Email__SmtpPort: String(smtp.address().port),
    Email__FromAddress: 'test@example.invalid' };
  const results = await Promise.allSettled([startApp(url, env)(), startApp(replicaUrl, replicaEnv)()]);
  const startupFailures = results.filter(result => result.status === 'rejected');
  check(startupFailures.length === 0, 'two hosted instances initialize an empty database');
  if (startupFailures.length) throw startupFailures[0].reason;
  const health = await Promise.all([request('/healthz'), request('/healthz', null, null, 'GET', replicaUrl)]);
  check(health.every(result => result.status === 200 && /no-store/i.test(result.cacheControl || '')),
    'both instances ready; readiness is not cacheable');

  await runCases();

  cmd('pg_ctl', ['-D', data, '-m', 'fast', '-w', '-t', '15', 'stop']);
  pg = false;
  const start = performance.now();
  const outage = await request('/healthz');
  check(outage.status === 503 && /no-store/i.test(outage.cacheControl || '') && performance.now() - start < 5500,
    'database outage returns bounded non-cacheable 503');
  // Ordinary browse request during the same isolated outage: readable generic failure, no internal diagnostic detail.
  const failedCatalog = await request('/api/products');
  check(failedCatalog.status === 500 && typeof failedCatalog.data.traceId === 'string'
    && typeof failedCatalog.data.message === 'string' && !failedCatalog.data.detail,
    'database outage returns safe general API error');
} catch (error) {
  console.error(String(error).replaceAll(password, '***').replaceAll(accountKey, '***'));
  process.exitCode = 1;
} finally {
  smtp.close();
  await Promise.all(applications.filter(app => app.pid && app.exitCode === null).map(async app => {
    const closed = new Promise(resolve => app.once('close', resolve));
    app.kill();
    await closed;
  }));
  if (pg || existsSync(join(data, 'postmaster.pid'))) {
    cmd('pg_ctl', ['-D', data, '-m', 'fast', '-w', '-t', '15', 'stop']);
  }
  console.log('API checks:', checks, 'failed:', failures);
  if (failures) process.exitCode = 1;
}

async function runCases() {
  const products = must(await request('/api/products'), 200, 'catalog');
  const one = products.find(p => p.stockQuantity >= 6 && p.price > 1000 && Number.isInteger(p.price));
  check(!!one, 'purchasable fixture', products.length);
  const cpu = await request('/api/products?categoryType=CPU');
  check(cpu.status === 200 && cpu.data.length && cpu.data.every(p => p.categoryType === 'CPU'), 'CPU filter');
  const sorted = await request('/api/products?sortBy=price_asc&minPrice=' + one.price);
  check(sorted.status === 200 && sorted.data.length && sorted.data.every((p, i) =>
    p.price >= one.price && (!i || p.price >= sorted.data[i - 1].price)), 'price sort and inclusive minimum');
  const sku = await request('/api/products?searchTerm=' + encodeURIComponent(one.sku));
  check(sku.status === 200 && sku.data.some(p => p.id === one.id), 'SKU search');

  const credentials = name => ({ email: name + '@example.invalid', password: accountKey });
  const login = async name => must(await request('/api/auth/login', null, credentials(name)),
    200, 'login ' + name).accessToken;
  const signup = (name, phoneNumber) => request('/api/auth/register', null, {
    ...credentials(name), fullName: 'QA user', phoneNumber, address: 'Test 123 QA',
  });
  const admin = await login('qa-admin');
  const staff = await login('qa-staff');
  const first = must(await signup('a', '0900000000'), 201, 'register A').accessToken;
  const b = must(await signup('b', '0900000001'), 201, 'register B').accessToken;
  const otherCart = await request('/api/cart', first, null, 'GET', replicaUrl);
  check(otherCart.status === 200 && otherCart.data.items.length === 0, 'session key works across instances');
  const duplicate = await signup('duplicate', ' 0900000000 ');
  check(duplicate.status === 409 && duplicate.data.message?.includes('thoại'), 'duplicate phone explains conflict');
  const phones = await Promise.all([signup('c', '0900000002'), signup('d', '0900000002')]);
  check(codes(phones) === '201,409' && phones.find(x => x.status === 409).data.message?.includes('thoại'),
    'concurrent signups: same phone', codes(phones));
  const emails = await Promise.all([signup('e', '0900000003'), signup('e', '0900000004')]);
  check(codes(emails) === '201,409' && emails.find(x => x.status === 409).data.message?.includes('Email'),
    'concurrent signups: same email', codes(emails));
  check((await signup('longphone', '1'.repeat(21))).status === 400, 'overlong phone rejected');
  const blank = await Promise.all([signup('blank-a', '   '), signup('blank-b', null)]);
  check(blank.every(x => x.status === 201 && x.data.user.phoneNumber === null), 'optional phones stored as null');

  const items = quantity => [{ productId: one.id, quantity }];
  const add = token => request('/api/cart/items', token, { items: items(1) });
  const cart = async token => (await request('/api/cart', token)).data.items;
  const pair = await Promise.all([add(first), add(first)]);
  check(codes(pair) === '200,200' && (await cart(first))[0]?.quantity === 2, 'concurrent adds sum to two');
  check((await cart(b)).length === 0, 'B starts with own empty cart');
  const otherDevice = await login('a');
  must(await request('/api/auth/logout', first, {}), 200, 'logout');
  must(await request('/api/cart', first, null, 'GET', replicaUrl), 401, 'logged-out token rejected by replica');
  must(await request('/api/staff/support-tickets'), 401, 'support requires authentication');
  must(await request('/api/staff/support-tickets', b), 403, 'customers cannot access support queue');
  const queue = await request('/api/staff/support-tickets', staff);
  check(queue.status === 200 && queue.data.length === 0, 'no demo tickets in production');
  must(await request('/api/cart', otherDevice), 200, 'logout preserves other sessions');
  const invalidSignup = overrides => request('/api/auth/register', null, {
    ...credentials('validation'), fullName: 'Validation', ...overrides,
  });
  for (const [key, value] of [['email', 'invalid'], ['password', 'short'], ['password', 'đ'.repeat(37)],
    ['fullName', ' '], ['fullName', 'x'.repeat(101)], ['address', 'x'.repeat(501)]]) {
    check((await invalidSignup({ [key]: value })).status === 400, 'validate ' + key);
  }
  const session = must(await signup('rotate', null), 201, 'register for session rotation');
  const changePath = '/api/users/change-password/' + session.user.id;
  const rotated = must(await request(changePath, session.accessToken, {
    currentPassword: accountKey, newPassword: randomBytes(20).toString('hex'),
  }), 200, 'change password');
  must(await request('/api/cart', session.accessToken), 401, 'previous password session rejected');
  must(await request('/api/cart', rotated.accessToken), 200, 'replacement session accepted');
  const accountPath = '/api/admin/users/' + session.user.id;
  must(await request(accountPath + '/role', admin, {role: 'Staff'}, 'PUT'), 200, 'change account role');
  must(await request('/api/cart', rotated.accessToken), 401, 'old session invalid after role change');
  const mailUnavailable = await request('/api/auth/password-reset/request', null, {email: credentials('a').email});
  check(mailUnavailable.status === 503 && !mailUnavailable.data.developmentResetToken, 'reset disabled without SMTP');
  const resetUser = must(await signup('reset-case', null), 201, 'register reset case');
  const resetMail = () => request('/api/auth/password-reset/request', null, {email: resetUser.user.email}, 'POST', replicaUrl);
  const responses = await Promise.all([resetMail(), resetMail()]);
  check(responses.every(r => r.status === 200 && !('developmentResetToken' in r.data)), 'production reset hides token');
  for (let n = 0; n < 60 && smtpConnections === 0; n++) await sleep(100);
  check(smtpConnections === 1, 'reset dispatch reaches isolated SMTP stub');
  // Supply a known code for the isolated account without disabling TLS or sending real mail.
  const codeForReset = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(codeForReset).digest('hex').toUpperCase();
  const seeded = spawnSync(join(bin, 'psql.exe'), ['-X', '-w', '-h', '127.0.0.1', '-p', String(pgport),
    '-U', 'pcqa', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
      cwd: root, env: {...cleanEnv, PGPASSWORD: password}, windowsHide: true, timeout: 5000, encoding: 'utf8',
      input: `UPDATE "Users" SET "PasswordResetTokenHash" = '${hash}' WHERE "Email" = 'reset-case@example.invalid'
        AND "PasswordResetExpiresAt" > NOW();`,
    });
  if (seeded.status !== 0 || !seeded.stdout.includes('UPDATE 1')) throw Error('Reset fixture not ready');
  const confirmReset = () => request('/api/auth/password-reset/confirm', null, {
    email: resetUser.user.email, resetToken: codeForReset, newPassword: randomBytes(24).toString('hex'),
  }, 'POST', replicaUrl);
  const resets = await Promise.all([confirmReset(), confirmReset()]);
  check(['200,400', '200,409'].includes(codes(resets)), 'reset consumed exactly once', codes(resets));
  must(await request('/api/cart', resetUser.accessToken), 401, 'reset revokes original session');
  const limits = [];
  for (let i = 0; i < 11; i++) {
    limits.push((await request('/api/auth/password-reset/confirm', null, {})).status);
  }
  check(limits.slice(0, 10).every(status => status === 400) && limits[10] === 429, 'reset limit and validation', limits);
  const a = await login('a');
  check((await cart(a))[0]?.quantity === 2, 'A quantity persists after login');

  const order = (name, qty = 1) => ({
    receiverName: 'Test QA', receiverPhone: '0900000000', email: name + '@example.invalid',
    shippingAddress: '123 QA Street, Test City', paymentMethod: 'COD',
    items: items(qty), expectedTotal: one.price * qty,
  });
  const checkout = (token, body) => request('/api/orders', token, body);
  const typo = await checkout(a, { ...order('a'), receiverPhone: 'abc' });
  check(typo.status === 400, 'incorrect recipient phone rejected');
  const changed = await checkout(a, { ...order('a'), expectedTotal: one.price + 5 });
  check(changed.status === 409 && (await cart(a))[0]?.quantity === 2, 'stale price preserves cart');
  const partial = must(await checkout(a, order('a')), 201, 'checkout partial quantity');
  const lookup = await request('/api/orders/lookup', null, {orderCode: partial.orderCode, receiverPhone: '0900000000'});
  check(lookup.status === 200 && lookup.data.status === 'Pending' && !lookup.data.receiverPhone, 'private POST order lookup');
  const legacy = await request('/api/orders/lookup?orderCode=' + encodeURIComponent(partial.orderCode) + '&receiverPhone=0900000000');
  check(legacy.status === 200 && legacy.data.orderCode === partial.orderCode, 'legacy lookup compatible');
  check(partial.totalAmount === one.price && !partial.emailSent && partial.paymentMethod === 'COD'
    && partial.status === 'Pending' && partial.cart.items[0].quantity === 1, 'COD total, remaining item and no email');
  const stock = async () => (await request('/api/products/' + one.id)).data.stockQuantity;
  check(await stock() === one.stockQuantity, 'pending order does not reserve stock');
  const confirm = id => request('/api/orders/' + id + '/confirm', staff, { changedByName: 'QA Staff' });
  const outcome = await Promise.all([confirm(partial.orderId), confirm(partial.orderId)]);
  check(codes(outcome) === '200,409' && await stock() === one.stockQuantity - 1,
    'concurrent confirmation reserves exactly once', codes(outcome));

  const cancel = (id, reason) => request('/api/orders/' + id + '/requests', a, { requestType: 'Cancel', reason });
  const review = (id, approve) => request('/api/admin/order-requests/' + id + '/review', admin, { approve });
  const req = must(await cancel(partial.orderId, 'X'.repeat(500)), 201, '500-character cancellation reason');
  const approval = await Promise.all([review(req.id, true), review(req.id, true)]);
  check(codes(approval) === '200,409' && await stock() === one.stockQuantity,
    'concurrent cancellation approval restores once', codes(approval));
  const pending = must(await checkout(a, order('a')), 201, 'second checkout');
  const pendingReq = must(await cancel(pending.orderId, 'QA pending'), 201, 'cancel pending request');
  const pendingReview = await review(pendingReq.id, true);
  check(pendingReview.status === 200 && await stock() === one.stockQuantity, 'pending cancellation never inflates stock');

  await add(a);
  const sh = must(await checkout(a, order('a')), 201, 'shipping checkout');
  must(await confirm(sh.orderId), 200, 'shipping confirm');
  const shReq = must(await cancel(sh.orderId, 'QA stale'), 201, 'pre-shipping cancellation');
  const setStatus = body => request('/api/orders/' + sh.orderId + '/status', staff,
    { changedByName: 'QA Staff', ...body }, 'PUT');
  must(await setStatus({ status: 'Shipping', trackingNumber: 'QA-1234', carrier: 'GHN' }), 200, 'ship');
  const stale = await review(shReq.id, false);
  check(stale.status === 200 && await stock() === one.stockQuantity - 1, 'reject stale cancellation without restock');
  const failed = await setStatus({ status: 'DeliveryFailed', note: 'Local shipping simulation failed' });
  check(failed.status === 200 && await stock() === one.stockQuantity, 'failed delivery restores stock once');

  await add(a);
  const code = 'QA-LIMIT';
  const vietnamTime = ms => new Date(ms + 7 * 3600000).toISOString().replace('Z', '+07:00');
  const voucher = {
    code, discountType: 'FixedAmount', discountValue: 1000, minimumOrderAmount: 0,
    maximumDiscountAmount: null, usageLimit: 1, startsAt: vietnamTime(Date.now() - 60000),
    endsAt: vietnamTime(Date.now() + 86400000), isActive: true,
  };
  const voucherRace = await Promise.all([request('/api/admin/vouchers', admin, voucher),
    request('/api/admin/vouchers', admin, voucher)]);
  check(codes(voucherRace) === '201,409', 'concurrent voucher creation with +07:00 dates', codes(voucherRace));
  const preview = await request('/api/vouchers/validate', a, { code, orderSubtotal: one.price });
  check(preview.status === 200 && preview.data.totalAmount === one.price - 1000, 'voucher preview');
  await add(b);
  const apply = (token, name) => checkout(token, { ...order(name), voucherCode: code, expectedTotal: one.price - 1000 });
  const results = await Promise.all([apply(a, 'a'), apply(b, 'b')]);
  check(codes(results) === '201,400' && results.find(x => x.status === 201).data.totalAmount === one.price - 1000
    && (await cart(a)).length + (await cart(b)).length === 1, 'one-use voucher and losing cart preserved', codes(results));
  const race = await Promise.all(['guest1', 'guest2'].map(name => checkout(null, order(name, one.stockQuantity))));
  check(codes(race) === '201,201', 'two pending checkouts at stock limit');
  const queues = await Promise.all(race.map(x => confirm(x.data.orderId)));
  check(codes(queues) === '200,409' && await stock() === 0, 'only one order gets last stock', codes(queues));

  const inventoryPath = '/api/admin/inventory';
  const lookupInventory = async () => {
    const result = await request(inventoryPath + '?searchTerm=' + encodeURIComponent(one.sku), admin);
    const entries = Array.isArray(result.data) ? result.data : (result.data.items ?? []);
    return entries.find(p => p.id === one.id);
  };
  const inv = await lookupInventory();
  check(inv?.availableQuantity === 0 && inv.heldQuantity === one.stockQuantity
    && inv.actualStock === one.stockQuantity, 'inventory listing separates held and available');
  const secondHold = await request(inventoryPath + '/' + one.id + '/adjust', admin,
    { actualStock: one.stockQuantity - 1, note: 'Synthetic physical count' });
  check(secondHold.status === 409 && await stock() === 0, 'cannot adjust physical stock below held quantity');
  const receive = quantity => request(inventoryPath + '/' + one.id + '/receive', admin,
    { quantity, note: 'Synthetic warehouse boundary' });
  const available = 2147483647 - one.stockQuantity;
  const atLimit = await receive(available);
  const over = await receive(1);
  check(atLimit.status === 200 && over.status === 400 && await stock() === available,
    'receiving above total stock limit is rejected without changing stock', [atLimit.status, over.status]);

  const durations = [];
  const readBatch = async () => {
    for (let round = 0; round < 5; round++) {
      const start = performance.now();
      const result = await request('/api/products?categoryType=CPU');
      if (result.status !== 200 || !result.data.length) throw Error('Catalog read failed');
      durations.push(performance.now() - start);
    }
  };
  await Promise.all(Array.from({length: 8}, readBatch));
  durations.sort((a,b) => a-b);
  check(durations.length === 40, 'catalog, 8 concurrent clients, 40 reads, p95 ms', Math.ceil(durations[37]));

  // Only the throwaway cluster created above is reachable through this fixture.
  const copy = must(await request('/api/admin/backups', admin, {}), 200, 'create real isolated pg_dump');
  check(copy.backup.sizeBytes > 0, 'nonempty archive');
  const restore = '/api/admin/backups/' + copy.backup.id + '/restore';
  const postSnapshot = must(await signup('after-snapshot', null), 201, 'write after backup');
  const recovered = must(await request(restore, admin, {}), 200, 'restore isolated PostgreSQL archive');
  check(recovered.safetyBackup?.isSafetyBackup, 'safety archive created');
  must(await request('/api/auth/permissions', admin), 401, 'restore invalidates original admin session');
  must(await request('/api/cart', postSnapshot.accessToken), 401, 'post-snapshot session invalid');
  must(await request('/api/auth/login', null, credentials('after-snapshot')), 400, 'post-snapshot record absent');
  const fresh = await login('qa-admin');
  must(await request('/api/admin/backups', fresh), 200, 'admin works after restore');
  check(await stock() === available, 'stock survives round trip');
}
