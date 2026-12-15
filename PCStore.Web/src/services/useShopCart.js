import { useEffect, useMemo, useRef, useState } from 'react';
import { cartService, getApiErrorMessage } from './api';
import { withProductImages } from './catalogImages';

const guestKey = 'pcstore_guest_cart';

function readGuestCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(guestKey) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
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
      const items = lease.session.guest ? readGuestCart() : readCustomerCart(
        await cartService.get({ sessionToken: lease.session.token, signal: lease.controller.signal }), lease.session.userId);
      if (lease.isCurrent()) setSnapshot({ session: lease.session, items });
    } catch (error) {
      if (lease.isCurrent()) setSnapshot({ session: lease.session, items: [], error: getApiErrorMessage(error, 'Không thể tải giỏ hàng.') });
    } finally {
      lease.loading = false;
    }
  }

  useEffect(() => {
    // The old shared key has no owner metadata and cannot be safely assigned to any session.
    localStorage.removeItem('pcstore_cart');
    const controller = new AbortController();
    const lease = {
      session,
      controller,
      busy: false,
      loading: false,
      isCurrent: () => !controller.signal.aborted && active.current === lease
        && localStorage.getItem('pcstore_access_token') === session.token,
    };
    active.current = lease;
    if (session.allowed) void load(lease);
    return () => controller.abort();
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
      return await action({
        isCurrent: lease.isCurrent,
        request: { sessionToken: session.token, signal: lease.controller.signal },
        publish: (nextItems) => {
          if (!lease.isCurrent()) return;
          if (session.guest) localStorage.setItem(guestKey, JSON.stringify(nextItems));
          setSnapshot({ session, items: nextItems });
        },
      });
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
      const nextItems = updateItems(readGuestCart());
      localStorage.setItem(guestKey, JSON.stringify(nextItems));
      setSnapshot({ session, items: nextItems });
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
