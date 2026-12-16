import { useEffect, useMemo, useRef, useState } from 'react';
import { cartService, getApiErrorMessage } from './api';
import { withProductImages } from './catalogImages';

export function readAccessToken() {
  try {
    return localStorage.getItem('pcstore_access_token');
  } catch {
    return null;
  }
}

const guestKey = 'pcstore_guest_cart';

const guestCartChanged = 'Giỏ hàng đã thay đổi ở tab khác. Vui lòng kiểm tra và thử lại.';

function validGuestItems(saved) {
  if (!Array.isArray(saved)) return [];

  const seen = new Set();
  const items = [];
  for (const item of saved) {
    if (!item || !Number.isSafeInteger(item.id) || item.id <= 0 || seen.has(item.id)
        || !Number.isSafeInteger(item.quantity) || item.quantity <= 0
        || !Number.isFinite(item.price) || item.price < 0
        || typeof item.name !== 'string' || !item.name.trim()) continue;

    seen.add(item.id);
    items.push({
      ...item,
      imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : undefined,
      stockQuantity: Number.isSafeInteger(item.stockQuantity) && item.stockQuantity >= 0 ? item.stockQuantity : 0,
    });
  }
  return items;
}

function readGuestCart() {
  let revision = null;
  try {
    revision = localStorage.getItem(guestKey);
    const saved = JSON.parse(revision || '[]');
    return { items: validGuestItems(saved), revision };
  } catch {
    return { items: [], revision };
  }
}

function writeGuestCart(items) {
  const revision = JSON.stringify(items);
  try {
    localStorage.setItem(guestKey, revision);
  } catch {
    throw new Error('Không thể lưu giỏ hàng. Vui lòng bật lưu trữ trình duyệt hoặc giải phóng dung lượng.');
  }
  return { items, revision };
}

async function withGuestCartLock(action, onBusy) {
  const locks = navigator.locks;
  // Storage events and the revision check still work where Web Locks is unavailable.
  if (!locks?.request) return action();
  return locks.request(guestKey, { ifAvailable: true }, lock => lock ? action() : onBusy?.());
}

export function readCustomerCart(result, userId) {
  if (result?.userId !== userId || !Array.isArray(result.items)) {
    throw new Error('Không thể xác minh giỏ hàng của tài khoản hiện tại.');
  }
  return result.items.map(withProductImages);
}

export default function useShopCart(user, token) {
  const userId = user?.id;
  const role = String(user?.role || '').toLowerCase();
  const guest = !userId && !token;
  const allowed = guest || Boolean(userId && token && role === 'customer');
  const session = useMemo(() => ({ userId, token, role, guest, allowed }), [userId, token, role, guest, allowed]);
  const [snapshot, setSnapshot] = useState(null);
  const [pending, setPending] = useState(null);
  const active = useRef(null);
  if (snapshot && snapshot.session !== session) setSnapshot(null);
  if (pending && pending !== session) setPending(null);

  async function load(lease) {
    lease.loading = true;
    try {
      const data = lease.session.guest ? readGuestCart() : { items: readCustomerCart(
        await cartService.get({ sessionToken: lease.session.token, signal: lease.controller.signal }), lease.session.userId) };
      if (lease.isCurrent()) setSnapshot({ session: lease.session, ...data });
    } catch (error) {
      if (lease.isCurrent()) setSnapshot({ session: lease.session, items: [], error: getApiErrorMessage(error, 'Không thể tải giỏ hàng.') });
    } finally {
      lease.loading = false;
    }
  }

  useEffect(() => {
    // The old shared key has no owner metadata and cannot be safely assigned to any session.
    try { localStorage.removeItem('pcstore_cart'); } catch { /* Storage may be disabled. */ }
    const controller = new AbortController();
    const lease = {
      session,
      controller,
      busy: false,
      loading: false,
      isCurrent: () => !controller.signal.aborted && active.current === lease
        && readAccessToken() === session.token,
    };
    active.current = lease;
    if (session.allowed) void load(lease);
    const syncGuestCart = (event) => {
      if (event.storageArea === localStorage && (event.key === guestKey || event.key === null) && lease.isCurrent()) {
        setSnapshot({ session, ...readGuestCart() });
      }
    };
    if (session.guest) window.addEventListener('storage', syncGuestCart);
    return () => {
      controller.abort();
      if (session.guest) window.removeEventListener('storage', syncGuestCart);
    };
  }, [session]);

  const currentSnapshot = snapshot?.session === session ? snapshot : null;
  const items = currentSnapshot?.items ?? [];

  async function run(action) {
    const lease = active.current;
    if (!session.allowed || lease?.session !== session || !lease.isCurrent()) return;
    if (lease.busy || lease.loading || !currentSnapshot || currentSnapshot.error) {
      throw new Error(currentSnapshot?.error || 'Giỏ hàng đang cập nhật. Vui lòng thử lại.');
    }
    lease.busy = true;
    setPending(session);
    try {
      const perform = () => {
        if (!lease.isCurrent()) return;
        if (session.guest) {
          const latest = readGuestCart();
          if (latest.revision !== currentSnapshot.revision) {
            setSnapshot({ session, ...latest });
            throw new Error(guestCartChanged);
          }
        }

        return action({
          isCurrent: lease.isCurrent,
          request: { sessionToken: session.token, signal: lease.controller.signal },
          publish: (nextItems) => {
            if (!lease.isCurrent()) return;
            const data = session.guest ? writeGuestCart(nextItems) : { items: nextItems };
            setSnapshot({ session, ...data });
          },
        });
      };
      const onGuestBusy = () => { throw new Error('Giỏ hàng đang cập nhật ở tab khác. Vui lòng thử lại.'); };
      return session.guest ? await withGuestCartLock(perform, onGuestBusy) : await perform();
    } finally {
      lease.busy = false;
      if (lease.isCurrent()) setPending(null);
    }
  }

  function reload() {
    const lease = active.current;
    if (!session.allowed || lease?.session !== session || lease.loading || lease.busy || !lease.isCurrent()) return;
    setSnapshot(null);
    void load(lease);
  }

  function refreshPrices(productsById) {
    const lease = active.current;
    if (lease?.session !== session || lease.busy || lease.loading || !lease.isCurrent()) return;
    const updateItems = lines => lines.map(item => {
      const product = productsById.get(item.id);
      return product
        ? { ...item, stockQuantity: product.stockQuantity, price: product.price, listPrice: product.listPrice }
        : item;
    });
    if (session.guest) {
      void withGuestCartLock(() => {
        if (lease.busy || lease.loading || !lease.isCurrent()) return;
        const latest = readGuestCart();
        const nextItems = updateItems(latest.items);
        const data = JSON.stringify(nextItems) === latest.revision ? latest : writeGuestCart(nextItems);
        setSnapshot({ session, ...data });
      }).catch(error => console.warn('Không thể cập nhật giá trong giỏ hàng:', error));
    } else {
      setSnapshot(previous => previous?.session === session && !previous.error
        ? { ...previous, items: updateItems(previous.items) }
        : previous);
    }
  }

  return {
    session, items, run, reload, refreshPrices,
    loading: allowed && !currentSnapshot,
    error: currentSnapshot?.error,
    busy: pending === session,
    isCurrent: () => active.current?.session === session && active.current.isCurrent(),
  };
}
