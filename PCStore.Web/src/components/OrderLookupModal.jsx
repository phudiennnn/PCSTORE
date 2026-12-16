import ShopDialog from './ShopDialog';
import { useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { getApiErrorMessage, orderService } from '../services/api';
import { orderStatusLabels, orderLookupInput } from '../services/customerOrder';

export default function OrderLookupModal({ initialOrderCode = '', onClose }) {
  const [orderCode, setOrderCode] = useState(initialOrderCode);
  const [receiverPhone, setReceiverPhone] = useState('');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  const handleSubmit = async event => {
    event.preventDefault();
    if (pending.current) return;
    const input = orderLookupInput(orderCode, receiverPhone);
    if (!input) { setError('Vui lòng nhập mã đơn và số điện thoại người nhận.'); return; }
    pending.current = true;
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      setOrder(await orderService.lookupOrder(input.orderCode, input.receiverPhone));
    } catch (lookupError) {
      setError(getApiErrorMessage(lookupError, 'Không thể tra cứu đơn hàng.'));
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return (
    <ShopDialog label="Tra cứu đơn hàng" onDismiss={onClose}>
      <section className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 p-4">
          <div>
            <h2 id="order-lookup-title" className="text-sm font-black text-slate-900">Tra cứu đơn hàng</h2>
            <p className="mt-1 text-[11px] text-slate-500">Nhập mã đơn và số điện thoại người nhận để xác minh.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng tra cứu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="grid gap-3 p-4 sm:grid-cols-2">
          <label className="text-xs font-bold text-slate-600">
            Mã đơn hàng
            <input
              value={orderCode}
              disabled={loading}
              onChange={event => { setOrderCode(event.target.value); setError(''); setOrder(null); }}
              required
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            Điện thoại người nhận
            <input
              type="tel"
              value={receiverPhone}
              disabled={loading}
              onChange={event => { setReceiverPhone(event.target.value); setError(''); setOrder(null); }}
              required
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <button type="submit" disabled={loading} className="flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-50 sm:col-span-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {loading ? 'Đang tra cứu...' : 'Tra cứu'}
          </button>
        </form>

        {error && <p role="alert" className="mx-4 mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}

        {order && (
          <div className="border-t border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-black text-slate-900">{order.orderCode}</p>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">{orderStatusLabels[order.status] || order.status}</span>
            </div>
            {(order.carrier || order.trackingNumber) && (
              <p className="mt-2 text-xs text-slate-600">
                {order.carrier || 'Đơn vị vận chuyển'}{order.trackingNumber ? ` · Mã vận đơn: ${order.trackingNumber}` : ''}
              </p>
            )}
            {order.statusHistory?.length > 0 && <ol className="mt-4 max-h-56 space-y-3 overflow-auto border-l-2 border-brand-100 pl-4">
              {order.statusHistory.map((entry, index) => (
                <li key={`${entry.status}-${entry.changedAt}-${index}`} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-brand-500" />
                  <p className="font-bold text-slate-800">{orderStatusLabels[entry.status] || entry.status}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">{new Date(entry.changedAt).toLocaleString('vi-VN')}</p>
                  {entry.note && <p className="mt-1 text-[10px] text-slate-600">{entry.note}</p>}
                </li>
              ))}
            </ol>}
          </div>
        )}
      </section>
    </ShopDialog>
  );
}
