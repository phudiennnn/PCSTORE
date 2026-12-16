import { useCallback, useEffect, useRef, useState } from 'react';
import { Package, Users, Headphones, Loader2, X, Printer, Eye, CheckCircle2, ClipboardList, Truck, Cpu, FolderTree, Search, CircleCheck, Wallet } from 'lucide-react';
import { staffService, orderService, getApiErrorMessage } from '../services/api';
import OrderDocumentPreview from './OrderDocumentPreview';
import CustomerLookup from './CustomerLookup';
import StaffCompatibilityTool from './StaffCompatibilityTool';
import WorkspaceLayout from './WorkspaceLayout';
import { deliveryConfirmationLabels } from '../services/orderDelivery';

const TABS = [
  { id: 'orders', label: 'Xử lý đơn', icon: Package },
  { id: 'warehouse', label: 'Phiếu xuất kho', icon: ClipboardList },
  { id: 'delivery', label: 'Đang vận chuyển', icon: Truck },
  { id: 'cod', label: 'Đối soát COD', icon: Wallet },
  { id: 'compatibility', label: 'Tương thích PC', icon: Cpu },
  { id: 'customers', label: 'Tra cứu KH', icon: Users },
  { id: 'support', label: 'Hỗ trợ KT', icon: Headphones },
];

const CARRIERS = ['GHN', 'GHTK', 'Viettel Post', 'J&T Express', 'VNPost', 'Khác'];
const ORDER_QUEUE_STATUS = { orders: 'Pending', warehouse: 'Confirmed', delivery: 'Shipping', cod: 'Completed' };
const loadOrderQueue = tab => orderService.getAllOrders(ORDER_QUEUE_STATUS[tab], { pendingCod: tab === 'cod' || undefined });
const requiresTabData = tab => Object.hasOwn(ORDER_QUEUE_STATUS, tab) || tab === 'support';
const ORDER_STATUS_LABELS = {
  Pending: 'Chờ xử lý',
  Confirmed: 'Đã xác nhận / Đang đóng gói',
  Shipping: 'Đã bàn giao vận chuyển / Đang giao hàng',
  Completed: 'Đã giao thành công',
  Cancelled: 'Đã hủy',
  DeliveryFailed: 'Giao hàng thất bại',
};

export default function StaffPanel({ onClose, staffName = 'Nhân viên', currentUser, onUserUpdated, onLogout, canLookupCustomers = false, onManageCatalog, permissions = [] }) {
  const [requestedTab, setRequestedTab] = useState('orders');
  const [tabData, setTabData] = useState({});
  const latestTabRequests = useRef({});
  const [documentOrder, setDocumentOrder] = useState(null);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [confirmingOrderId, setConfirmingOrderId] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [statusDrafts, setStatusDrafts] = useState({});
  const canUpdateOrders = permissions.some(permission => permission.module === 'orders'
    && permission.action === 'update' && permission.isAllowed);
  const canRecordDelivery = canUpdateOrders && permissions.some(permission => permission.module === 'delivery'
    && permission.action === 'update' && permission.isAllowed);
  const canReconcileCod = permissions.some(permission => permission.module === 'orders'
    && permission.action === 'view' && permission.isAllowed)
    && permissions.some(permission => permission.module === 'cod' && permission.action === 'update' && permission.isAllowed);
  const [orderSearch, setOrderSearch] = useState('');

  const visibleTabs = TABS.filter(tabItem => {
    if (tabItem.id === 'cod') return canReconcileCod;
    if (tabItem.id === 'customers') return canLookupCustomers;
    if (tabItem.id === 'support') return true;
    const module = tabItem.id === 'compatibility' ? 'pcbuilder' : 'orders';
    const action = tabItem.id === 'compatibility' ? 'create' : 'view';
    return permissions.some(permission => permission.module === module
      && permission.action === action
      && permission.isAllowed);
  });
  const activeTab = visibleTabs.find(item => item.id === requestedTab) || visibleTabs[0];
  const tab = activeTab.id;
  const currentTabData = tabData[tab];
  const loading = currentTabData?.loading ?? requiresTabData(tab);
  const orders = Object.hasOwn(ORDER_QUEUE_STATUS, tab) ? currentTabData?.items ?? [] : [];
  const tickets = tab === 'support' ? currentTabData?.items ?? [] : [];
  const msg = currentTabData?.loadError || currentTabData?.message;
  const updateTabData = useCallback((target, patch) => {
    setTabData(current => ({
      ...current,
      [target]: {
        ...current[target],
        ...(typeof patch === 'function' ? patch(current[target]) : patch),
      },
    }));
  }, []);
  const setMsg = message => updateTabData(tab, { message });
  const clearNotice = () => updateTabData(tab, { message: '', loadError: '' });

  const removeOrder = (target, orderId) => {
    updateTabData(target, data => ({
      items: (data?.items ?? []).filter(order => order.id !== orderId),
    }));
  };

  const loadTab = useCallback(async (target, { onErrorMessage } = {}) => {
    if (!requiresTabData(target)) return;
    const request = {};
    latestTabRequests.current[target] = request;
    try {
      const items = target === 'support'
        ? await staffService.getSupportTickets()
        : await loadOrderQueue(target);
      if (latestTabRequests.current[target] === request) {
        updateTabData(target, { items, loading: false, loadError: '' });
      }
    } catch (error) {
      if (latestTabRequests.current[target] === request) {
        updateTabData(target, {
          items: [],
          loading: false,
          loadError: onErrorMessage?.(error) || getApiErrorMessage(error, 'Không thể tải dữ liệu khu vực làm việc.'),
        });
      }
    }
  }, [updateTabData]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadTab(tab);
    });
    return () => { cancelled = true; };
  }, [loadTab, tab]);

  useEffect(() => {
    if (!Object.hasOwn(ORDER_QUEUE_STATUS, tab)) return undefined;
    let active = true;
    let connection;
    const connect = async () => {
      try {
        const connected = await orderService.connectToNewOrderNotifications(async () => {
          if (!active || tab !== 'orders') return;
          updateTabData(tab, { message: 'Có đơn hàng mới cần xử lý.' });
          await loadTab(tab, { onErrorMessage: () => 'Có đơn hàng mới, nhưng không tải lại được danh sách.' });
        }, async () => {
          if (!active || tab === 'cod') return;
          updateTabData(tab, { message: 'Đơn hàng đã được xác nhận và chuyển vào hàng đợi xuất kho.' });
          await loadTab(tab, { onErrorMessage: () => 'Đơn đã xác nhận nhưng không tải lại được danh sách.' });
        }, async () => {
          if (!active) return;
          await loadTab(tab, { onErrorMessage: () => 'Đơn hàng đã đổi trạng thái nhưng không tải lại được danh sách.' });
        });
        if (!active) {
          await connected.stop();
          return;
        }
        connection = connected;
      } catch {
        if (active) updateTabData(tab, { message: 'Không kết nối được thông báo đơn hàng realtime. Hãy làm mới danh sách để kiểm tra đơn mới.' });
      }
    };
    connect();
    return () => {
      active = false;
      connection?.stop();
    };
  }, [loadTab, tab, updateTabData]);

  const handleAcceptOrder = async (id) => {
    setConfirmingOrderId(id);
    let confirmed = false;
    try {
      const result = await orderService.confirmOrder(id, staffName);
      confirmed = true;
      removeOrder(tab, id);
      setMsg(result.emailWarning
        ? `Đã xác nhận đơn hàng. ${result.emailWarning}`
        : `Đã xác nhận đơn hàng; tồn kho đã được kiểm tra và đặt trước.${result.emailQueued ? ' Email thông báo đã được xếp hàng gửi.' : ''}`);
    } catch (error) {
      setMsg(getApiErrorMessage(error, 'Không thể xác nhận đơn hàng.'));
    } finally {
      setConfirmingOrderId(null);
    }
    if (confirmed) {
      await loadTab(tab, {
        onErrorMessage: error => `Đã xác nhận đơn hàng, nhưng không tải lại được danh sách: ${getApiErrorMessage(error, 'lỗi tải dữ liệu')}`,
      });
    }
  };

  const setDraftValue = (orderId, field, value) => {
    setStatusDrafts(current => ({
      ...current,
      [orderId]: { ...current[orderId], [field]: value }
    }));
  };

  const handleUpdateOrderStatus = async (order, status) => {
    const draft = statusDrafts[order.id] || {};
    setUpdatingOrderId(order.id);
    let updated = false;
    try {
      const result = await orderService.updateStatus(order.id, status, {
        trackingNumber: status === 'Shipping' ? draft.trackingNumber : undefined,
        carrier: status === 'Shipping' ? draft.carrier : undefined,
        deliveryConfirmationSource: status === 'Completed' ? draft.deliveryConfirmationSource : undefined,
        note: draft.note,
        changedByName: staffName
      });
      if (result.simulated) {
        setMsg(result.message);
        return;
      }
      updated = true;
      removeOrder(tab, order.id);
      setMsg(result.emailWarning
        ? `Đã cập nhật trạng thái. ${result.emailWarning}`
        : `Đã cập nhật trạng thái đơn ${order.orderCode}.${result.emailQueued ? ' Email thông báo đã được xếp hàng gửi.' : ''}`);
    } catch (error) {
      setMsg(getApiErrorMessage(error, 'Không thể cập nhật trạng thái. Vui lòng tải lại đơn và thử lại.'));
    } finally {
      setUpdatingOrderId(null);
    }
    if (updated) {
      await loadTab(tab, {
        onErrorMessage: error => `Đã cập nhật trạng thái đơn ${order.orderCode}, nhưng không tải lại được danh sách: ${getApiErrorMessage(error, 'lỗi tải dữ liệu')}`,
      });
    }
  };

  const handleReconcileCod = async (event, order) => {
    event.preventDefault();
    const draft = statusDrafts[order.id];
    setUpdatingOrderId(order.id);
    try {
      const result = await orderService.reconcileCod(order.id, Number(draft.codReceived), draft.codReference);
      removeOrder(tab, order.id);
      setMsg(result.message);
      void loadTab(tab, {
        onErrorMessage: () => 'Đã đối soát COD, nhưng không tải lại được danh sách.',
      });
    } catch (error) {
      setMsg(getApiErrorMessage(error, 'Không thể đối soát COD.'));
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handlePrint = (orderId, documentType) => {
    setDocumentOrder({ orderId, documentType });
  };

  const handleTabChange = tabId => {
    if (tabId === tab) {
      setRequestedTab(tabId);
      clearNotice();
      setOrderSearch('');
      return;
    }
    latestTabRequests.current[tabId] = null;
    updateTabData(tabId, { items: [], message: '', loadError: '', loading: requiresTabData(tabId) });
    setRequestedTab(tabId);
    setOrderSearch('');
  };
  const filteredOrders = orders.filter(order => {
    const query = orderSearch.trim().toLowerCase();
    return !query
      || order.orderCode?.toLowerCase().includes(query)
      || order.receiverName?.toLowerCase().includes(query)
      || order.receiverPhone?.toLowerCase().includes(query)
      || order.customerEmail?.toLowerCase().includes(query);
  });
  const orderValue = orders.reduce((total, order) => total + (Number(order.totalAmount) || 0), 0);


  return (
    <WorkspaceLayout
      staffName={staffName}
      currentUser={currentUser}
      onUserUpdated={onUserUpdated}
      onLogout={onLogout}
      onClose={onClose}
      tabs={visibleTabs}
      tab={tab}
      activeLabel={activeTab.label}
      onTabChange={handleTabChange}
      onReload={() => {
        if (requiresTabData(tab)) updateTabData(tab, { loading: true, loadError: '' });
        void loadTab(tab);
      }}
      loading={loading}
      sidebarActions={onManageCatalog && (
        <button type="button" onClick={onManageCatalog} className="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-[11px] font-bold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700">
          <FolderTree className="h-4 w-4" /> Sản phẩm & danh mục
        </button>
      )}
      overlays={documentOrder && (
        <OrderDocumentPreview
          orderId={documentOrder.orderId}
          documentType={documentOrder.documentType}
          staffName={staffName}
          onClose={() => setDocumentOrder(null)}
        />
      )}
    >
            {Object.hasOwn(ORDER_QUEUE_STATUS, tab) && (
              <div className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 to-white p-4 shadow-[0_10px_24px_rgba(206,16,37,0.08)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">Đang trong danh sách</span>
                    <span className="rounded-xl bg-brand-600 p-2.5 text-white shadow-sm"><Package className="h-4 w-4" /></span>
                  </div>
                  <p className="mt-3 text-3xl font-black tracking-tight text-slate-900">{orders.length}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{tab === 'orders' ? 'đơn chờ xác nhận' : tab === 'warehouse' ? 'đơn chờ xuất kho' : tab === 'cod' ? 'đơn chờ đối soát' : 'đơn đang giao'}</p>
                </div>
                <div className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-[0_10px_24px_rgba(16,185,129,0.08)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">Tổng giá trị</span>
                    <span className="rounded-xl bg-emerald-500 p-2.5 text-white shadow-sm"><Wallet className="h-4 w-4" /></span>
                  </div>
                  <p className="mt-3 text-2xl font-black tracking-tight text-slate-900">{orderValue.toLocaleString('vi-VN')}<span className="ml-1 text-xs font-bold text-slate-400">đ</span></p>
                  <p className="mt-1 text-[10px] text-slate-500">trên danh sách đang xem</p>
                </div>
                <div className="rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-4 shadow-[0_10px_24px_rgba(139,92,246,0.08)] md:col-span-2 xl:col-span-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">Trạng thái</span>
                    <span className="rounded-xl bg-violet-500 p-2.5 text-white shadow-sm"><CircleCheck className="h-4 w-4" /></span>
                  </div>
                  <p className="mt-3 text-sm font-black text-slate-900">{orders.length ? 'Sẵn sàng xử lý' : 'Đã cập nhật'}</p>
                  <p className="mt-1 text-[10px] text-slate-500">Đồng bộ danh sách theo thời gian thực</p>
                </div>
              </div>
            )}

            {msg && (
              <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-xs font-medium text-brand-800 shadow-sm">
                <span>{msg}</span>
                <button type="button" onClick={clearNotice} aria-label="Đóng thông báo" className="shrink-0 text-brand-500 hover:text-brand-800"><X className="h-4 w-4" /></button>
              </div>
            )}
            {Object.hasOwn(ORDER_QUEUE_STATUS, tab) && (
              <label className="mb-4 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-[0_8px_20px_rgba(148,163,184,0.08)] ring-0 transition focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-100">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input value={orderSearch} onChange={event => setOrderSearch(event.target.value)} placeholder="Tìm mã đơn, tên, SĐT hoặc email..." className="w-full bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400" />
                {orderSearch && <button type="button" onClick={() => setOrderSearch('')} className="text-[10px] font-bold text-brand-600">Xóa</button>}
              </label>
            )}
          {loading ? (
            <div className="rounded-3xl border border-slate-200 bg-white/90 py-16 text-center shadow-[0_12px_30px_rgba(148,163,184,0.08)]"><Loader2 className="mx-auto h-7 w-7 animate-spin text-brand-600" /><p className="mt-3 text-xs font-semibold text-slate-500">Đang tải dữ liệu...</p></div>
          ) : (
            <>
              {Object.hasOwn(ORDER_QUEUE_STATUS, tab) && (
                <div className="space-y-3">
                  {orders.length === 0 ? <div className="rounded-3xl border border-dashed border-slate-300 bg-white/80 px-4 py-14 text-center shadow-[0_12px_28px_rgba(148,163,184,0.06)]">
                    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Package className="h-5 w-5" /></span>
                    <p className="mt-3 text-sm font-bold text-slate-700">{
                    tab === 'warehouse' ? 'Chưa có phiếu xuất kho chờ xử lý.'
                      : tab === 'delivery' ? 'Không có đơn đang vận chuyển.'
                        : tab === 'cod' ? 'Không có đơn COD chờ đối soát.'
                        : 'Không có đơn chờ xử lý.'
                  }</p><p className="mt-1 text-xs text-slate-400">Danh sách sẽ tự cập nhật khi có thay đổi.</p></div>
                    : filteredOrders.length === 0 ? <div className="rounded-3xl border border-dashed border-slate-300 bg-white/80 px-4 py-12 text-center text-xs text-slate-500 shadow-[0_12px_28px_rgba(148,163,184,0.06)]">Không tìm thấy đơn hàng phù hợp với “{orderSearch}”.</div>
                      : filteredOrders.map(o => (
                    <div key={o.id} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.04)] transition hover:border-brand-200 hover:shadow-[0_18px_36px_rgba(206,16,37,0.08)] sm:p-0">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-brand-50 px-4 py-3 sm:px-5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><Package className="h-4 w-4" /></span>
                          <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Mã đơn</p>
                            <span className="block text-base font-black text-brand-700">{o.orderCode}</span>
                          </div>
                        </div>
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[10px] font-bold text-amber-700">{ORDER_STATUS_LABELS[o.status] || o.status}</span>
                      </div>

                      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4 sm:p-5">
                        <div className="rounded-2xl bg-slate-50 p-3">
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Người nhận</p>
                          <p className="mt-2 text-sm font-bold text-slate-800">{o.receiverName}</p>
                          <p className="text-[11px] text-slate-500">{o.receiverPhone}</p>
                        </div>
                        <div className="rounded-2xl bg-slate-50 p-3">
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Giá trị</p>
                          <p className="mt-2 text-sm font-black text-slate-900">{o.totalAmount?.toLocaleString('vi-VN')}đ</p>
                          <p className="text-[11px] text-slate-500">{o.itemCount} sản phẩm</p>
                        </div>
                        <div className="rounded-2xl bg-slate-50 p-3">
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Email</p>
                          <p className="mt-2 line-clamp-2 text-sm font-medium text-slate-700">{o.customerEmail || '—'}</p>
                        </div>
                        <div className="rounded-2xl bg-slate-50 p-3">
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Cập nhật</p>
                          <p className="mt-2 text-sm font-bold text-slate-800">{o.updatedAt ? new Date(o.updatedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</p>
                        </div>
                      </div>

                      {tab === 'orders' && <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5">
                        <button
                          onClick={() => handleAcceptOrder(o.id)}
                          disabled={confirmingOrderId === o.id}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {confirmingOrderId === o.id ? 'Đang kiểm tra kho...' : 'Xác nhận đơn hàng'}
                        </button>
                        <button
                          onClick={() => handleUpdateOrderStatus(o, 'Cancelled')}
                          disabled={updatingOrderId === o.id}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          Hủy đơn
                        </button>
                        <button
                          onClick={() => setExpandedOrderId(current => current === o.id ? null : o.id)}
                          className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-600 transition hover:bg-slate-50"
                        >
                          <Eye className="w-3 h-3" />{expandedOrderId === o.id ? 'Ẩn chi tiết' : 'Xem chi tiết'}
                        </button>
                      </div>}
                      {(o.status === 'Confirmed' || o.status === 'Shipping') && (
                        <div className="mt-2 flex flex-wrap gap-1 px-4 pb-3 sm:px-5">
                          <button
                            onClick={() => handlePrint(o.id, 'packing-slip')}
                            className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Printer className="w-3 h-3" /> In phiếu đóng gói
                          </button>
                          <button
                            onClick={() => handlePrint(o.id, 'invoice')}
                            className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Printer className="w-3 h-3" /> In hóa đơn
                          </button>
                        </div>
                      )}
                      {expandedOrderId === o.id && (
                        <div className="mt-3 border-t border-slate-100 px-4 py-4 text-[11px] sm:px-5">
                          <p className="text-slate-500">Địa chỉ giao: <span className="text-slate-800">{o.shippingAddress}</span></p>
                          <p className="mt-1 text-slate-500">Email: <span className="text-slate-800">{o.customerEmail || 'Không có'}</span></p>
                          <div className="mt-2 divide-y divide-slate-100">
                            {o.items?.map(item => (
                              <div key={item.productId} className="flex justify-between gap-3 py-2">
                                <span className="text-slate-700">{item.productName} <span className="text-slate-400">({item.sku})</span> × {item.quantity}</span>
                                <span className="shrink-0 text-slate-600">{(item.unitPrice * item.quantity).toLocaleString('vi-VN')}đ</span>
                              </div>
                            ))}
                          </div>
                          {o.statusHistory?.length > 0 && (
                            <ol className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                              {o.statusHistory.map((history, index) => (
                                <li key={`${history.status}-${history.changedAt}-${index}`} className="text-[10px] text-slate-500">
                                  <span className="font-bold text-slate-700">{ORDER_STATUS_LABELS[history.status] || history.status}</span>
                                  {' · '}{new Date(history.changedAt).toLocaleString('vi-VN')}
                                  {history.changedByName && ` · ${history.changedByName}`}
                                  {history.carrier && ` · ${history.carrier}`}
                                  {history.trackingNumber && ` · ${history.trackingNumber}`}
                                  {history.note && <p className="mt-0.5 text-slate-500">Ghi chú: {history.note}</p>}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      )}
                      {tab === 'warehouse' && (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
                          <p className="mb-2 text-[10px] font-bold uppercase text-emerald-700">Đơn đã xác nhận · Sẵn sàng soạn hàng</p>
                          <div className="divide-y divide-slate-100">
                            {o.items?.map(item => (
                              <div key={item.productId} className="flex justify-between gap-3 py-2 text-[11px]">
                                <span className="text-slate-700">{item.productName} <span className="text-slate-400">({item.sku})</span></span>
                                <span className="shrink-0 text-slate-600">SL {item.quantity}</span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <select
                              value={statusDrafts[o.id]?.carrier || ''}
                              onChange={event => setDraftValue(o.id, 'carrier', event.target.value)}
                              aria-label={`Đơn vị vận chuyển đơn ${o.orderCode}`}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-800 outline-none focus:border-brand-400"
                            >
                              <option value="">Chọn đơn vị vận chuyển *</option>
                              {CARRIERS.map(carrier => <option key={carrier} value={carrier}>{carrier}</option>)}
                            </select>
                            <input
                              value={statusDrafts[o.id]?.trackingNumber || ''}
                              onChange={event => setDraftValue(o.id, 'trackingNumber', event.target.value)}
                              maxLength={100}
                              placeholder="Mã vận đơn *"
                              aria-label={`Mã vận đơn đơn ${o.orderCode}`}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-800 outline-none focus:border-brand-400"
                            />
                            <input
                              value={statusDrafts[o.id]?.note || ''}
                              onChange={event => setDraftValue(o.id, 'note', event.target.value)}
                              maxLength={500}
                              placeholder="Ghi chú (không bắt buộc)"
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-800 outline-none focus:border-brand-400 sm:col-span-2"
                            />
                            <div className="flex gap-2 sm:col-span-2">
                              <button
                                onClick={() => handleUpdateOrderStatus(o, 'Shipping')}
                                disabled={updatingOrderId === o.id || !statusDrafts[o.id]?.carrier || !statusDrafts[o.id]?.trackingNumber?.trim()}
                                className="rounded-xl bg-brand-600 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-brand-700 disabled:opacity-50"
                              >
                                {updatingOrderId === o.id ? 'Đang cập nhật...' : 'Bàn giao vận chuyển'}
                              </button>
                              <button
                                onClick={() => handleUpdateOrderStatus(o, 'Cancelled')}
                                disabled={updatingOrderId === o.id}
                                className="rounded-xl bg-rose-600 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                              >
                                Hủy đơn
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                      {tab === 'delivery' && (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
                          <p className="text-[11px] font-bold text-brand-700">
                            {[...(o.statusHistory || [])].reverse().find(entry => entry.status === 'Shipping')?.carrier || 'Đơn vị vận chuyển'}
                            {' · Mã vận đơn: '}
                            {[...(o.statusHistory || [])].reverse().find(entry => entry.status === 'Shipping')?.trackingNumber || '—'}
                          </p>
                          {canRecordDelivery && (
                            <label className="mt-3 block text-xs font-bold text-slate-700">
                              Nguồn xác nhận
                              <select
                                value={statusDrafts[o.id]?.deliveryConfirmationSource || ''}
                                onChange={event => setDraftValue(o.id, 'deliveryConfirmationSource', event.target.value)}
                                className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 sm:max-w-xs"
                              >
                                <option value="">Chọn nguồn xác nhận</option>
                                {Object.entries(deliveryConfirmationLabels).map(([value, label]) => (
                                  <option key={value} value={value}>{label}</option>
                                ))}
                                {import.meta.env.DEV && <option value="Simulation">Mô phỏng giao hàng (xem thử)</option>}
                              </select>
                            </label>
                          )}
                          {canUpdateOrders && (
                            <input
                              value={statusDrafts[o.id]?.note || ''}
                              onChange={event => setDraftValue(o.id, 'note', event.target.value)}
                              maxLength={500}
                              aria-label="Ghi chú cập nhật giao nhận"
                              placeholder={statusDrafts[o.id]?.deliveryConfirmationSource === 'CustomerConfirmation'
                                ? 'Thời điểm và kênh người nhận xác nhận (bắt buộc)'
                                : 'Ghi chú cập nhật (không bắt buộc)'}
                              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-800 outline-none focus:border-brand-400"
                            />
                          )}
                          <div className="mt-2 flex flex-wrap gap-2">
                            {canRecordDelivery && (
                              <button
                                onClick={() => handleUpdateOrderStatus(o, 'Completed')}
                                disabled={updatingOrderId === o.id || !statusDrafts[o.id]?.deliveryConfirmationSource
                                  || (statusDrafts[o.id]?.deliveryConfirmationSource === 'CustomerConfirmation' && !statusDrafts[o.id]?.note?.trim())}
                                className="rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {statusDrafts[o.id]?.deliveryConfirmationSource === 'Simulation' ? 'Chạy mô phỏng' : 'Ghi nhận đã giao'}
                              </button>
                            )}
                            {canUpdateOrders && (
                              <button
                                onClick={() => handleUpdateOrderStatus(o, 'DeliveryFailed')}
                                disabled={updatingOrderId === o.id}
                                className="rounded-xl bg-rose-600 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                              >
                                Giao thất bại · Hoàn kho
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                      {tab === 'cod' && canReconcileCod && (
                        <form onSubmit={event => handleReconcileCod(event, o)} className="flex flex-wrap items-end gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
                          <label className="text-xs font-bold text-slate-700">
                            Tiền COD thực nhận (đ)
                            <input required type="number" min="0" step="0.01" value={statusDrafts[o.id]?.codReceived ?? ''}
                              onChange={event => setDraftValue(o.id, 'codReceived', event.target.value)}
                              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Mã đối soát hoặc chứng từ
                            <input required maxLength={150} value={statusDrafts[o.id]?.codReference || ''}
                              onChange={event => setDraftValue(o.id, 'codReference', event.target.value)}
                              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal" />
                          </label>
                          <button type="submit" disabled={updatingOrderId === o.id || !statusDrafts[o.id]?.codReference?.trim() || !statusDrafts[o.id]?.codReceived}
                            className="rounded-xl bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-50">
                            Xác nhận đã nhận COD
                          </button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {tab === 'customers' && (
                canLookupCustomers ? <CustomerLookup /> : <p className="text-center text-slate-500">Bạn không có quyền tra cứu hồ sơ khách hàng.</p>
              )}

              {tab === 'compatibility' && <StaffCompatibilityTool />}

              {tab === 'support' && (
                <div className="space-y-3">
                  {!loading && !msg && tickets.length === 0 && <p role="status">Chưa có yêu cầu hỗ trợ.</p>}
                  {tickets.map(t => (
                    <div key={t.id} className="flex items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-[0_10px_24px_rgba(148,163,184,0.08)]">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{t.subject}</p>
                        <p className="mt-1 text-xs text-slate-500">{t.customer}</p>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${t.status === 'Open' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{t.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
    </WorkspaceLayout>
  );
}
