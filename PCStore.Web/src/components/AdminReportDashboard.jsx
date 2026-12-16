import { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  CheckCircle2,
  Clock,
  Cpu,
  XCircle,
  Wallet,
  Download,
  FileSpreadsheet,
  Search,
  Receipt,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Layers,
  Award,
  Monitor,
} from 'lucide-react';

const REPORT_PURPOSE_LABELS = {
  gaming: 'Gaming',
  graphics: 'Đồ họa / dựng phim',
  office: 'Văn phòng / học tập',
  streaming: 'Gaming / livestream',
  general: 'Đa dụng',
};

const REPORT_COLORS = ['#2563eb', '#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#f43f5e', '#6366f1', '#14b8a6'];

const STATUS_META = {
  Completed: {
    label: 'Đã giao thành công',
    shortLabel: 'Hoàn tất',
    barColor: '#10b981',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  Shipping: {
    label: 'Đang giao hàng',
    shortLabel: 'Đang giao',
    barColor: '#0ea5e9',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  Confirmed: {
    label: 'Đã xác nhận / Đóng gói',
    shortLabel: 'Đang đóng gói',
    barColor: '#3b82f6',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  Pending: {
    label: 'Chờ xử lý',
    shortLabel: 'Chờ xử lý',
    barColor: '#f59e0b',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  Cancelled: {
    label: 'Đã hủy',
    shortLabel: 'Đã hủy',
    barColor: '#f43f5e',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  DeliveryFailed: {
    label: 'Giao hàng thất bại',
    shortLabel: 'Giao thất bại',
    barColor: '#e11d48',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  Refunded: {
    label: 'Đã hoàn tiền',
    shortLabel: 'Đã hoàn tiền',
    barColor: '#8b5cf6',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

const formatCurrency = value => `${Math.round(Number(value || 0)).toLocaleString('vi-VN')}đ`;

const formatCompactCurrency = value => {
  const num = Number(value || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}tỷ`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}k`;
  return String(Math.round(num));
};

const formatDateTime = value => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getNiceMax = rawMax => {
  if (!rawMax || rawMax <= 0) return 1_000_000;
  const magnitude = 10 ** Math.floor(Math.log10(rawMax));
  const normalized = rawMax / magnitude;
  if (normalized <= 1) return magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
};

function RevenueTrendChart({ data, includePending }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const chartPoints = useMemo(() => (data || []).map(item => ({
    ...item,
    revenue: Number(item.revenue || 0),
    pendingRevenue: Number(item.pendingRevenue || 0),
    orders: Number(item.orders || 0),
    totalOrders: Number(item.totalOrders || 0),
  })), [data]);

  const hasAnyValue = chartPoints.some(
    point => point.revenue > 0 || (includePending && point.pendingRevenue > 0),
  );

  if (chartPoints.length === 0 || !hasAnyValue) {
    return (
      <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center">
        <TrendingUp className="h-8 w-8 text-slate-300" />
        <p className="mt-2 text-xs font-semibold text-slate-600">Chưa có doanh thu trong khoảng thời gian này</p>
        <p className="mt-0.5 text-[11px] text-slate-400">Hãy mở rộng khoảng thời gian hoặc kiểm tra trạng thái đơn hàng.</p>
      </div>
    );
  }

  const maxRaw = Math.max(
    ...chartPoints.map(point => point.revenue + (includePending ? point.pendingRevenue : 0)),
    1,
  );
  const yMax = getNiceMax(maxRaw);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(ratio => yMax * ratio);

  const svgWidth = 760;
  const svgHeight = 240;
  const padLeft = 54;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const slotWidth = plotWidth / chartPoints.length;
  const barWidth = Math.max(6, Math.min(34, slotWidth * 0.62));
  const labelStep = chartPoints.length > 20 ? 5 : chartPoints.length > 12 ? 3 : chartPoints.length > 7 ? 2 : 1;
  const activePoint = hoveredIndex !== null ? chartPoints[hoveredIndex] : null;

  return (
    <div className="relative">
      <div className="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
            <span className="font-bold text-slate-900">Ngày {activePoint.label}</span>
            <span>
              Hoàn tất: <strong className="text-blue-600">{formatCurrency(activePoint.revenue)}</strong> ({activePoint.orders} đơn)
            </span>
            {includePending && activePoint.pendingRevenue > 0 && (
              <span>
                Đang xử lý: <strong className="text-amber-600">{formatCurrency(activePoint.pendingRevenue)}</strong>
              </span>
            )}
            <span className="text-slate-500">Tổng đơn: {activePoint.totalOrders}</span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">Di chuột vào từng cột để xem doanh thu và số đơn chi tiết theo ngày.</span>
        )}
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
            Doanh thu hoàn tất
          </span>
          {includePending && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Đang xử lý
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        role="img"
        aria-label="Biểu đồ cột doanh thu theo ngày"
        className="h-60 w-full select-none"
      >
        {ticks.map((tickValue, idx) => {
          const y = padTop + plotHeight - (tickValue / yMax) * plotHeight;
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={svgWidth - padRight}
                y2={y}
                stroke={idx === 0 ? '#cbd5e1' : '#e2e8f0'}
                strokeDasharray={idx === 0 ? undefined : '4 4'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#64748b"
              >
                {formatCompactCurrency(tickValue)}
              </text>
            </g>
          );
        })}

        {chartPoints.map((point, index) => {
          const centerX = padLeft + index * slotWidth + slotWidth / 2;
          const x = centerX - barWidth / 2;
          const completedHeight = point.revenue > 0 ? Math.max(3, (point.revenue / yMax) * plotHeight) : 0;
          const pendingHeight = includePending && point.pendingRevenue > 0
            ? Math.max(3, (point.pendingRevenue / yMax) * plotHeight)
            : 0;
          const completedY = padTop + plotHeight - completedHeight;
          const pendingY = completedY - pendingHeight;
          const isHovered = hoveredIndex === index;
          const showLabel = index === 0 || index === chartPoints.length - 1 || index % labelStep === 0;

          return (
            <g
              key={`${point.date}-${point.label}`}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
              className="cursor-pointer"
            >
              <rect
                x={padLeft + index * slotWidth}
                y={padTop}
                width={slotWidth}
                height={plotHeight}
                fill={isHovered ? 'rgba(37, 99, 235, 0.06)' : 'transparent'}
                rx="4"
              />

              {pendingHeight > 0 && (
                <rect
                  x={x}
                  y={pendingY}
                  width={barWidth}
                  height={pendingHeight}
                  rx="3"
                  fill={isHovered ? '#f59e0b' : '#fbbf24'}
                  opacity={isHovered ? 1 : 0.88}
                />
              )}

              {completedHeight > 0 && (
                <rect
                  x={x}
                  y={completedY}
                  width={barWidth}
                  height={completedHeight}
                  rx="3"
                  fill={isHovered ? '#1d4ed8' : '#2563eb'}
                />
              )}

              {completedHeight === 0 && pendingHeight === 0 && (
                <rect
                  x={x}
                  y={padTop + plotHeight - 2}
                  width={barWidth}
                  height={2}
                  rx="1"
                  fill="#e2e8f0"
                />
              )}

              {showLabel && (
                <text
                  x={centerX}
                  y={svgHeight - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill={isHovered ? '#1e293b' : '#64748b'}
                  fontWeight={isHovered ? '700' : '500'}
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function AdminReportDashboard({
  stats,
  categories,
  statsPreset,
  statsFromDate,
  statsToDate,
  statsCategoryId,
  reportExporting,
  onPresetChange,
  onFromDateChange,
  onToDateChange,
  onCategoryChange,
  onApply,
  onExport,
  onPreviewDocument,
}) {
  const [includePendingInChart, setIncludePendingInChart] = useState(true);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [historyPage, setHistoryPage] = useState(1);

  const pageSize = 10;
  const purchaseHistory = useMemo(() => stats?.purchaseHistory || [], [stats]);

  const filteredHistory = useMemo(() => {
    const keyword = historySearch.trim().toLowerCase();
    return purchaseHistory.filter(order => {
      if (historyStatusFilter === 'COMPLETED' && order.status !== 'Completed') return false;
      if (historyStatusFilter === 'PROCESSING' && !['Pending', 'Confirmed', 'Shipping'].includes(order.status)) return false;
      if (historyStatusFilter === 'CANCELLED' && !['Cancelled', 'DeliveryFailed', 'Refunded'].includes(order.status)) return false;

      if (!keyword) return true;
      const inOrder = [
        order.orderCode,
        order.receiverName,
        order.receiverPhone,
        order.customerEmail,
        order.paymentMethod,
      ].some(field => String(field || '').toLowerCase().includes(keyword));
      if (inOrder) return true;
      return (order.items || []).some(item => String(item.productName || '').toLowerCase().includes(keyword));
    });
  }, [purchaseHistory, historySearch, historyStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const safePage = Math.min(historyPage, totalPages);
  const paginatedHistory = filteredHistory.slice((safePage - 1) * pageSize, safePage * pageSize);
  const filteredHistoryTotalAmount = filteredHistory.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);

  const growthRate = Number(stats.growthRate || 0);
  const isPositiveGrowth = growthRate >= 0;
  const totalFailedAndRefunded = Number(stats.cancelledOrders || 0) + Number(stats.refundedOrders || 0);
  const processingOrders = Number(stats.processingOrders || 0);
  const completedOrders = Number(stats.completedOrders || 0);
  const totalOrders = Number(stats.totalOrders || 0);
  const totalRevenue = Number(stats.totalRevenue || 0);
  const pendingRevenue = Number(stats.pendingRevenue || 0);
  const reconciledRevenue = Number(stats.reconciledRevenue || 0);
  const unreconciledCodRevenue = Number(stats.unreconciledCodRevenue || 0);
  const unreconciledCodOrders = Number(stats.unreconciledCodOrders || 0);

  const categoryItems = stats.revenueByCategory || [];
  const maxCategoryRevenue = Math.max(...categoryItems.map(item => Number(item.revenue || 0)), 1);
  const totalCategoryRevenue = categoryItems.reduce((sum, item) => sum + Number(item.revenue || 0), 0) || totalRevenue || 1;

  const paymentItems = stats.revenueByPaymentMethod || [];
  const paymentTotal = paymentItems.reduce((sum, item) => sum + Number(item.revenue || 0), 0);
  const donutGradient = paymentItems.reduce((acc, item, index) => {
    const share = paymentTotal > 0 ? (Number(item.revenue || 0) / paymentTotal) * 100 : 0;
    const end = acc.pos + share;
    acc.stops.push(`${REPORT_COLORS[index % REPORT_COLORS.length]} ${acc.pos}% ${end}%`);
    acc.pos = end;
    return acc;
  }, { pos: 0, stops: [] }).stops.join(', ');

  const statusBreakdown = stats.orderStatusBreakdown || [];
  const hasPcBuilds = (stats.pcBuildTrends || []).length > 0;

  return (
    <div className="space-y-5">
      {/* Filter & Export Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium text-slate-600">
              Khoảng thời gian
              <select
                value={statsPreset}
                onChange={event => onPresetChange(event.target.value)}
                className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="today">Hôm nay</option>
                <option value="7days">7 ngày qua</option>
                <option value="30days">30 ngày gần nhất</option>
                <option value="month">Tháng này</option>
                <option value="quarter">Quý này</option>
                <option value="custom">Tùy chọn</option>
              </select>
            </label>

            <label className="text-xs font-medium text-slate-600">
              Từ ngày
              <input
                type="date"
                value={statsFromDate}
                onChange={event => onFromDateChange(event.target.value)}
                className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
              />
            </label>

            <label className="text-xs font-medium text-slate-600">
              Đến ngày
              <input
                type="date"
                value={statsToDate}
                onChange={event => onToDateChange(event.target.value)}
                className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
              />
            </label>

            <label className="text-xs font-medium text-slate-600">
              Danh mục linh kiện
              <select
                value={statsCategoryId}
                onChange={event => onCategoryChange(event.target.value)}
                className="mt-1 block min-w-44 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="ALL">Tất cả danh mục</option>
                {categories.map(category => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={onApply}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              Áp dụng
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onExport('xls')}
              disabled={reportExporting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {reportExporting ? 'Đang xuất...' : 'Xuất Excel'}
            </button>
            <button
              type="button"
              onClick={() => onExport('pdf')}
              disabled={reportExporting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {reportExporting ? 'Đang xuất...' : 'Xuất PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/80 to-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Doanh thu hoàn tất</span>
            <Wallet className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-blue-700">{formatCurrency(totalRevenue)}</p>
          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold">
            {isPositiveGrowth ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            )}
            <span className={isPositiveGrowth ? 'text-emerald-600' : 'text-rose-600'}>
              {isPositiveGrowth ? '+' : ''}{growthRate.toFixed(1)}%
            </span>
            <span className="font-normal text-slate-500">so với kỳ trước</span>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50/70 to-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Giá trị đang xử lý</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-amber-700">{formatCurrency(pendingRevenue)}</p>
          <p className="mt-1.5 text-[11px] text-slate-500">{processingOrders} đơn chờ / đóng gói / giao</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tổng đơn hàng</span>
            <ShoppingBag className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-slate-900">{totalOrders}</p>
          <p className="mt-1.5 text-[11px] text-slate-500">
            <strong className="text-emerald-600">{completedOrders}</strong> hoàn tất · <strong className="text-amber-600">{processingOrders}</strong> đang xử lý
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Giá trị TB / đơn</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-emerald-700">{formatCurrency(stats.averageOrderValue)}</p>
          <p className="mt-1.5 text-[11px] text-slate-500">Tính trên {completedOrders} đơn hoàn tất</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Linh kiện bán ra</span>
            <Cpu className="h-4 w-4 text-cyan-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-cyan-700">{stats.totalComponentsSold || 0}</p>
          <p className="mt-1.5 text-[11px] text-slate-500">Sản phẩm từ đơn hoàn tất</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Hủy / Hoàn / Lỗi</span>
            <XCircle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-rose-600">{totalFailedAndRefunded}</p>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {stats.cancelledOrders || 0} hủy/thất bại · {stats.refundedOrders || 0} hoàn tiền
          </p>
        </div>
      </div>

      {/* Primary Charts Row: Revenue Trend + Order Status Breakdown */}
      <div className="grid gap-4 lg:grid-cols-[1.75fr_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Biểu đồ doanh thu theo ngày</h3>
              <p className="text-[11px] text-slate-500">
                Kỳ báo cáo: {new Date(stats.periodStart).toLocaleDateString('vi-VN')} – {new Date(stats.periodEnd).toLocaleDateString('vi-VN')}
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-700">
              <input
                type="checkbox"
                checked={includePendingInChart}
                onChange={event => setIncludePendingInChart(event.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Hiển thị kèm đơn đang xử lý
            </label>
          </div>
          <RevenueTrendChart data={stats.revenueByDay} includePending={includePendingInChart} />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Phân bổ trạng thái đơn hàng</h3>
              <p className="text-[11px] text-slate-500">Tổng cộng {totalOrders} đơn trong kỳ</p>
            </div>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>

          {statusBreakdown.length > 0 ? (
            <div className="space-y-3.5">
              {statusBreakdown.map(item => {
                const meta = STATUS_META[item.status] || {
                  label: item.status,
                  barColor: '#64748b',
                };
                const pct = totalOrders > 0 ? (item.count / totalOrders) * 100 : 0;
                return (
                  <div key={item.status}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700">{meta.label}</span>
                      <span className="font-semibold text-slate-900">
                        {item.count} đơn <span className="font-normal text-slate-400">({pct.toFixed(0)}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(pct, item.count > 0 ? 3 : 0)}%`, backgroundColor: meta.barColor }}
                      />
                    </div>
                    <p className="mt-1 text-right text-[11px] text-slate-500">{formatCurrency(item.amount)}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Chưa có đơn hàng nào trong kỳ này.</p>
          )}
        </section>
      </div>

      {/* Secondary Analytics Row: Revenue by Category + Payment & COD Reconciliation */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Doanh thu theo danh mục</h3>
              <p className="text-[11px] text-slate-500">Tính trên các đơn hàng đã giao thành công</p>
            </div>
            <Cpu className="h-4 w-4 text-slate-400" />
          </div>

          {categoryItems.length > 0 ? (
            <div className="space-y-3.5">
              {categoryItems.map((item, index) => {
                const revenue = Number(item.revenue || 0);
                const barPercent = maxCategoryRevenue > 0 ? (revenue / maxCategoryRevenue) * 100 : 0;
                const sharePercent = totalCategoryRevenue > 0 ? (revenue / totalCategoryRevenue) * 100 : 0;
                return (
                  <div key={item.category}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">{item.category}</span>
                      <span className="font-bold text-slate-900">
                        {formatCurrency(revenue)}
                        <span className="ml-1.5 font-normal text-slate-400">({sharePercent.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${revenue > 0 ? Math.max(barPercent, 2) : 0}%`,
                          backgroundColor: REPORT_COLORS[index % REPORT_COLORS.length],
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {item.orders} đơn · {item.unitsSold || 0} sản phẩm
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Chưa có doanh thu theo danh mục trong khoảng thời gian này.</p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Thanh toán & Đối soát COD</h3>
              <p className="text-[11px] text-slate-500">Cơ cấu phương thức thanh toán trên đơn hoàn tất</p>
            </div>
            <CreditCard className="h-4 w-4 text-slate-400" />
          </div>

          {paymentItems.length > 0 && paymentTotal > 0 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-6">
                <div className="relative h-32 w-32 shrink-0">
                  <div
                    aria-label="Biểu đồ tròn cơ cấu doanh thu theo phương thức thanh toán"
                    className="h-full w-full rounded-full"
                    style={{ background: `conic-gradient(${donutGradient})` }}
                  />
                  <div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-white text-center shadow-inner">
                    <span className="text-[10px] font-medium text-slate-400">Hoàn tất</span>
                    <span className="text-sm font-extrabold text-slate-900">{completedOrders} đơn</span>
                  </div>
                </div>

                <div className="min-w-48 flex-1 space-y-2.5">
                  {paymentItems.map((item, index) => {
                    const rev = Number(item.revenue || 0);
                    const pct = paymentTotal > 0 ? (rev / paymentTotal) * 100 : 0;
                    return (
                      <div key={item.paymentMethod} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: REPORT_COLORS[index % REPORT_COLORS.length] }}
                          />
                          {item.paymentMethod || 'Chưa xác định'}
                          <span className="text-slate-400">({item.orders} đơn)</span>
                        </span>
                        <span className="font-semibold text-slate-900">
                          {pct.toFixed(1)}% · {formatCurrency(rev)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Tiến độ đối soát tiền thu hộ (COD)</span>
                  <span className="text-slate-500">
                    {stats.paidOrders || 0}/{completedOrders} đơn đã đối soát
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                    <p className="text-[11px] text-emerald-700">Đã thu / Đã đối soát</p>
                    <p className="mt-0.5 font-bold text-emerald-800">{formatCurrency(reconciledRevenue)}</p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
                    <p className="text-[11px] text-amber-700">Chờ đối soát COD ({unreconciledCodOrders} đơn)</p>
                    <p className="mt-0.5 font-bold text-amber-800">{formatCurrency(unreconciledCodRevenue)}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu thanh toán trong kỳ này.</p>
          )}
        </section>
      </div>

      {/* Top Selling Components (+ PC Build Trends only when data exists) */}
      <div className={`grid gap-4 ${hasPcBuilds ? 'lg:grid-cols-[1.35fr_1fr]' : 'grid-cols-1'}`}>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Top 10 linh kiện bán chạy</h3>
              <p className="text-[11px] text-slate-500">Thống kê số lượng và doanh thu từ các đơn hàng hoàn tất</p>
            </div>
            <Award className="h-4 w-4 text-amber-500" />
          </div>

          {(stats.topSellingComponents || []).length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">#</th>
                    <th className="px-4 py-3">Linh kiện</th>
                    <th className="px-4 py-3">Danh mục</th>
                    <th className="px-4 py-3 text-right">Đã bán</th>
                    <th className="px-4 py-3 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.topSellingComponents.map((item, index) => (
                    <tr key={item.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                          index === 0 ? 'bg-amber-100 text-amber-700'
                            : index === 1 ? 'bg-slate-200 text-slate-700'
                              : index === 2 ? 'bg-orange-100 text-orange-700'
                                : 'bg-slate-100 text-slate-500'
                        }`}>
                          {index + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{item.productName}</td>
                      <td className="px-4 py-3 text-slate-500">{item.categoryName}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">{item.unitsSold}</td>
                      <td className="px-4 py-3 text-right font-bold text-blue-700">{formatCurrency(item.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-10 text-center text-xs text-slate-400">Chưa có linh kiện nào được bán hoàn tất trong kỳ.</p>
          )}
        </section>

        {hasPcBuilds && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Xu hướng cấu hình PC</h3>
                <p className="text-[11px] text-slate-500">Nhu cầu cấu hình được khách hàng lưu trong kỳ</p>
              </div>
              <Monitor className="h-4 w-4 text-slate-400" />
            </div>
            <div className="space-y-3.5">
              {stats.pcBuildTrends.map((item, index) => {
                const maxBuilds = Math.max(...stats.pcBuildTrends.map(build => build.configurations), 1);
                const barWidth = Math.max(6, (Number(item.configurations || 0) / maxBuilds) * 100);
                return (
                  <div key={item.purpose}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">{REPORT_PURPOSE_LABELS[item.purpose] || item.purpose}</span>
                      <span className="font-semibold text-slate-700">
                        {item.configurations} cấu hình · {formatCurrency(item.averageConfigurationPrice)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${barWidth}%`, backgroundColor: REPORT_COLORS[index % REPORT_COLORS.length] }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tương thích: {item.compatibleConfigurations}/{item.configurations} cấu hình
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Purchase History Section */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Lịch sử mua hàng trong kỳ</h3>
            <p className="text-[11px] text-slate-500">
              Hiển thị {filteredHistory.length} / {stats.purchaseHistoryTotalCount ?? purchaseHistory.length} đơn hàng · Tổng giá trị: <strong className="text-slate-800">{formatCurrency(filteredHistoryTotalAmount)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={event => {
                  setHistorySearch(event.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Tìm mã đơn, khách hàng, SĐT, sản phẩm..."
                className="w-64 rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'COMPLETED', label: 'Hoàn tất' },
                { id: 'PROCESSING', label: 'Đang xử lý' },
                { id: 'CANCELLED', label: 'Hủy / Hoàn' },
              ].map(option => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setHistoryStatusFilter(option.id);
                    setHistoryPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    historyStatusFilter === option.id
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {paginatedHistory.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Mã đơn & Thời gian</th>
                    <th className="px-4 py-3">Khách hàng</th>
                    <th className="px-4 py-3">Sản phẩm đã mua</th>
                    <th className="px-4 py-3">Thanh toán</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Tổng tiền</th>
                    {onPreviewDocument && <th className="px-4 py-3 text-right">Chứng từ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedHistory.map(order => {
                    const statusInfo = STATUS_META[order.status] || {
                      label: order.status,
                      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    const items = order.items || [];
                    const visibleItems = items.slice(0, 2);
                    const remainingItems = Math.max(0, items.length - visibleItems.length);
                    const isCodUnreconciled = order.status === 'Completed' && order.paymentMethod === 'COD' && !order.isPaid;

                    return (
                      <tr key={order.id} className="align-top hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-bold text-slate-900">{order.orderCode}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{formatDateTime(order.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">{order.receiverName || 'Khách lẻ'}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{order.receiverPhone || '-'}</p>
                          {order.customerEmail && (
                            <p className="text-[11px] text-slate-400">{order.customerEmail}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <div className="space-y-1">
                            {visibleItems.map((item, idx) => (
                              <p key={`${order.id}-${item.productId}-${idx}`} className="text-slate-700">
                                <span className="font-medium">{item.productName}</span>
                                <span className="ml-1 text-slate-400">×{item.quantity}</span>
                              </p>
                            ))}
                            {remainingItems > 0 && (
                              <p className="text-[11px] font-medium text-blue-600">
                                +{remainingItems} sản phẩm khác ({order.itemCount} món)
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-semibold text-slate-700">{order.paymentMethod || 'COD'}</p>
                          {order.isPaid ? (
                            <span className="mt-1 inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Đã thanh toán
                            </span>
                          ) : isCodUnreconciled ? (
                            <span className="mt-1 inline-block rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              Chờ đối soát COD
                            </span>
                          ) : (
                            <span className="mt-1 inline-block rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              Chưa thanh toán
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusInfo.badgeClass}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <p className="font-bold text-slate-900">{formatCurrency(order.totalAmount)}</p>
                          {Number(order.discountAmount || 0) > 0 && (
                            <p className="mt-0.5 text-[10px] text-emerald-600">
                              Giảm {formatCurrency(order.discountAmount)}{order.voucherCode ? ` (${order.voucherCode})` : ''}
                            </p>
                          )}
                        </td>
                        {onPreviewDocument && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onPreviewDocument(order.id, 'invoice')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              Hóa đơn
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                <span>
                  Trang <strong>{safePage}</strong> / {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setHistoryPage(page => Math.max(1, page - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setHistoryPage(page => Math.min(totalPages, page + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Sau
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="px-5 py-12 text-center">
            <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-xs font-semibold text-slate-600">Không có đơn hàng nào khớp bộ lọc</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Thử thay đổi từ khóa tìm kiếm, trạng thái hoặc khoảng thời gian.</p>
          </div>
        )}
      </section>
    </div>
  );
}
