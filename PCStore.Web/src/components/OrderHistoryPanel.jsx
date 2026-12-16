import ShopDialog from './ShopDialog';
import { useEffect, useRef, useState } from 'react';
import { ClipboardList, Loader2, Package, Star, X } from 'lucide-react';
import { getApiErrorMessage, orderService, reviewService } from '../services/api';
import { buildLineTotal, formatBuildPrice } from '../services/buildPricing';
import { deliveryConfirmationLabels } from '../services/orderDelivery';
import OrderReviewForm from './OrderReviewForm';
import { orderStatusLabels, recordSubmittedOrderRequest } from '../services/customerOrder';
import ProductReviews from './ProductReviews';

const STATUS_COLORS = {
  Pending: 'border-amber-200 bg-amber-50 text-amber-800',
  Confirmed: 'border-brand-200 bg-brand-50 text-brand-800',
  Shipping: 'border-brand-200 bg-brand-50 text-brand-800',
  Completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Cancelled: 'border-red-200 bg-red-50 text-red-800',
  DeliveryFailed: 'border-red-200 bg-red-50 text-red-800',
  Refunded: 'border-emerald-200 bg-emerald-50 text-emerald-800',
};

export default function OrderHistoryPanel({ userId, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requestDraft, setRequestDraft] = useState(null);
  const [requestLoadingId, setRequestLoadingId] = useState(null);
  const [requestNotice, setRequestNotice] = useState(null);
  const actionPending = useRef(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [openReview, setOpenReview] = useState(null);
  const [submittedReviews, setSubmittedReviews] = useState({});

  useEffect(() => {
    let active = true;
    const loadOrders = async () => {
      try {
        const result = await orderService.getUserOrders(userId);
        if (active) setOrders(result);
      } catch (loadError) {
        if (active) setError(getApiErrorMessage(loadError, 'Không thể tải đơn hàng của bạn.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadOrders();
    return () => {
      active = false;
    };
  }, [userId, loadAttempt]);

  const refreshOrders = () => {
    if (actionPending.current) return;
    setError('');
    setLoading(true);
    setLoadAttempt(attempt => attempt + 1);
  };

  const handleSubmitRequest = async order => {
    const reason = requestDraft?.reason.trim();
    if (!reason || requestDraft.orderId !== order.id || actionPending.current) return;
    actionPending.current = true;
    setRequestLoadingId(order.id);
    setRequestNotice(null);
    try {
      const accepted = await orderService.submitOrderActionRequest(order.id, requestDraft.type, reason);
      setOrders(current => recordSubmittedOrderRequest(current, order.id, accepted));
      setRequestDraft(null);
      setRequestNotice({ orderId: order.id, text: `Đã gửi yêu cầu cho đơn ${order.orderCode}. Đang chờ phê duyệt.` });
    } catch (requestError) {
      setRequestNotice({ orderId: order.id, failed: true, text: getApiErrorMessage(requestError, 'Không gửi được yêu cầu xử lý đơn.') });
    } finally {
      actionPending.current = false;
      setRequestLoadingId(null);
    }
  };

  const submitReview = async (orderId, productId, rating, comment) => {
    try {
      const review = await reviewService.createReview(productId, { userId, orderId, rating, comment });
      setSubmittedReviews(current => ({ ...current, [productId]: review.id }));
    } catch (error) {
      if (error.response?.status === 409) {
        const order = await orderService.getUserOrderById(userId, orderId);
        const reviewId = order.items.find(item => item.productId === productId)?.reviewId;
        if (reviewId) {
          setSubmittedReviews(current => ({ ...current, [productId]: reviewId }));
          return;
        }
      }
      throw error;
    }
  };

  return (
    <ShopDialog label="Đơn hàng của tôi" onDismiss={onClose}>
      <section className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl sm:max-h-[92dvh]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 id="order-history-title" className="text-lg font-black">Đơn hàng của tôi</h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" disabled={loading || requestLoadingId !== null} onClick={refreshOrders} className="px-2 py-1 text-xs font-bold text-brand-700 disabled:opacity-40">Làm mới</button>
            <button type="button" onClick={onClose} aria-label="Đóng đơn hàng" className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain bg-slate-50 p-3 sm:p-5">
          {loading ? (
            <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" /> Đang tải đơn hàng...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p role="alert">{error}</p>
              <button type="button" onClick={refreshOrders} className="mt-2 font-bold underline">Thử lại</button>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-600">
              <Package className="mx-auto mb-3 h-7 w-7 text-slate-400" aria-hidden="true" />
              Bạn chưa có đơn hàng nào.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map(order => (
                <article key={order.id} aria-labelledby={`order-code-${order.id}`} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-3 py-3 sm:px-4">
                    <div className="min-w-0">
                      <h3 id={`order-code-${order.id}`} className="wrap-anywhere text-sm font-black text-brand-700 sm:text-base">{order.orderCode}</h3>
                      <time dateTime={order.createdAt} className="mt-0.5 block text-xs text-slate-500">{new Date(order.createdAt).toLocaleString('vi-VN')}</time>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${STATUS_COLORS[order.status] ?? 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                      {orderStatusLabels[order.status] || order.status}
                    </span>
                  </div>

                  <div className="space-y-4 p-3 sm:p-4">
                    <ul className="divide-y divide-slate-100 text-[13px] leading-5">
                      {order.items?.map((item, index) => {
                        const reviewKey = `order-review-${order.id}-${index}`;
                        const reviewId = submittedReviews[item.productId] ?? item.reviewId;
                        const canWrite = order.status === 'Completed' && !item.hasReviewed;
                        const expanded = openReview === reviewKey;
                        return (
                          <li key={`${item.productId}-${index}`} className="space-y-2 py-2 first:pt-0 last:pb-0">
                            <div className="flex justify-between gap-3">
                              <span className="min-w-0 wrap-anywhere font-medium text-slate-700">{item.productName} <span className="whitespace-nowrap text-slate-500">× {item.quantity}</span></span>
                              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-slate-900">{formatBuildPrice(buildLineTotal(item.unitPrice, item.quantity))}</span>
                            </div>
                            {(reviewId || canWrite) && (
                              <button type="button" aria-expanded={expanded} aria-controls={expanded ? reviewKey : undefined}
                                aria-label={`${reviewId ? 'Xem đánh giá' : 'Đánh giá'} ${item.productName}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 hover:bg-brand-100"
                                onClick={() => setOpenReview(expanded ? null : reviewKey)}>
                                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                                {reviewId ? 'Xem đánh giá của bạn' : 'Đánh giá sản phẩm'}
                              </button>
                            )}
                            {expanded && (
                              <div id={reviewKey}>
                                {reviewId ? (
                                  <ProductReviews key={reviewId} productId={item.productId} reviewId={reviewId} />
                                ) : canWrite && (
                                  <OrderReviewForm onSubmit={(rating, comment) => submitReview(order.id, item.productId, rating, comment)} />
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                      <div className="min-w-0 space-y-1 text-xs text-slate-600">
                        {order.voucherCode && <p>Voucher <span className="font-semibold text-emerald-700">{order.voucherCode}</span> (−{formatBuildPrice(order.discountAmount || 0)})</p>}
                        {order.carrier && <p>Đơn vị vận chuyển: <span className="font-semibold text-slate-800">{order.carrier}</span></p>}
                        {order.trackingNumber && <p>Mã vận đơn: <span className="font-mono font-semibold wrap-anywhere text-brand-700">{order.trackingNumber}</span></p>}
                        {!order.trackingNumber && order.status === 'Confirmed' && <p>Đơn hàng đang được chuẩn bị.</p>}
                      </div>
                      <div className="ml-auto flex items-baseline gap-2 whitespace-nowrap">
                        <span className="text-xs font-semibold text-slate-600">Tổng tiền</span>
                        <strong className="text-base font-black tabular-nums text-red-600">{formatBuildPrice(order.totalAmount)}</strong>
                      </div>
                    </div>

                    {order.statusHistory?.length > 0 && (
                      <div>
                        <h4 className="mb-2.5 text-xs font-bold text-slate-800">Lịch sử xử lý</h4>
                        <ol className="ml-1 space-y-2.5 border-l border-brand-200 pl-3.5">
                          {order.statusHistory.map((entry, index) => (
                            <li key={`${entry.status}-${entry.changedAt}-${index}`} className="relative text-xs">
                              <span className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-600" />
                              <p className="font-semibold text-slate-800">{orderStatusLabels[entry.status] || entry.status}</p>
                              <time dateTime={entry.changedAt} className="mt-0.5 block text-[11px] text-slate-500">{new Date(entry.changedAt).toLocaleString('vi-VN')}</time>
                              {deliveryConfirmationLabels[entry.deliveryConfirmationSource] && (
                                <p className="mt-0.5 text-slate-600">Nguồn xác nhận: {deliveryConfirmationLabels[entry.deliveryConfirmationSource]}</p>
                              )}
                              {entry.note && <p className="mt-0.5 wrap-anywhere text-slate-600">{entry.note}</p>}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {order.actionRequests?.length > 0 && (
                      <div className="space-y-2 border-t border-slate-200 pt-3">
                        {order.actionRequests.map((actionRequest, index) => (
                          <div key={`${actionRequest.requestType}-${actionRequest.requestedAt}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                            <p className="font-bold text-slate-800">
                              {actionRequest.requestType === 'Cancel' ? 'Yêu cầu hủy đơn' : 'Yêu cầu hoàn trả linh kiện'}
                              {' · '}
                              {actionRequest.status === 'Pending' ? 'Đang chờ duyệt' : actionRequest.status === 'Approved' ? 'Đã phê duyệt' : 'Đã từ chối'}
                            </p>
                            <p className="mt-1 wrap-anywhere text-slate-600">Lý do: {actionRequest.reason}</p>
                            {actionRequest.reviewNote && <p className="mt-0.5 wrap-anywhere text-slate-600">Phản hồi: {actionRequest.reviewNote}</p>}
                          </div>
                        ))}
                      </div>
                    )}

                    {(() => {
                      const hasPendingRequest = order.actionRequests?.some(actionRequest => actionRequest.status === 'Pending');
                      const requestType = ['Pending', 'Confirmed'].includes(order.status)
                        ? 'Cancel'
                        : order.status === 'Completed' ? 'Refund' : null;
                      if (!requestType || hasPendingRequest) return null;
                      const isEditing = requestDraft?.orderId === order.id;
                      return (
                        <div className="border-t border-slate-200 pt-3">
                          {!isEditing ? (
                            <button
                              type="button"
                              disabled={requestLoadingId !== null}
                              onClick={() => { setRequestNotice(null); setRequestDraft({ orderId: order.id, type: requestType, reason: '' }); }}
                              className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50"
                            >
                              {requestType === 'Cancel' ? 'Yêu cầu hủy đơn' : 'Yêu cầu hoàn trả linh kiện'}
                            </button>
                          ) : (
                            <div className="space-y-2">
                              <label className="block text-xs font-bold text-slate-700" htmlFor={`order-request-${order.id}`}>
                                {requestType === 'Cancel' ? 'Lý do hủy đơn' : 'Lý do hoàn trả linh kiện'}
                              </label>
                              <textarea
                                id={`order-request-${order.id}`}
                                maxLength={500}
                                rows={2}
                                required
                                disabled={requestLoadingId !== null}
                                value={requestDraft.reason}
                                onChange={event => setRequestDraft(draft => ({ ...draft, reason: event.target.value }))}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-brand-500 focus-visible:outline-2 focus-visible:outline-brand-100"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={requestLoadingId !== null} onClick={() => { setRequestNotice(null); setRequestDraft(null); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Đóng</button>
                                <button
                                  type="button"
                                  disabled={!requestDraft.reason.trim() || requestLoadingId !== null}
                                  onClick={() => handleSubmitRequest(order)}
                                  className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-50"
                                >
                                  {requestLoadingId === order.id ? 'Đang gửi...' : 'Gửi Manager/Admin phê duyệt'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {requestNotice?.orderId === order.id && (
                      <p role={requestNotice.failed ? 'alert' : 'status'} className={requestNotice.failed
                        ? 'rounded-lg bg-red-50 p-3 text-sm text-red-800'
                        : 'rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800'}>{requestNotice.text}</p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

        </div>
      </section>
    </ShopDialog>
  );
}
