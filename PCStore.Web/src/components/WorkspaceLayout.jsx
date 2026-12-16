import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, BriefcaseBusiness, KeyRound, LogOut, RefreshCw, UserRound } from 'lucide-react';
import ShopDialog from './ShopDialog';
import ProfileModal from './ProfileModal';

export default function WorkspaceLayout({
  title = 'Trung tâm làm việc',
  backLabel = 'Về cửa hàng',
  workspaceIcon: WorkspaceIcon = BriefcaseBusiness,
  className = '',
  staffName,
  currentUser,
  onUserUpdated,
  onLogout,
  onClose,
  tabs,
  tab,
  activeLabel,
  onTabChange,
  onReload,
  loading,
  sidebarActions,
  children,
  overlays,
}) {
  const [profileSection, setProfileSection] = useState(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <div className={`flex min-h-dvh w-full flex-col bg-slate-50 font-sans md:h-dvh md:overflow-hidden ${className}`}>
      <header className="relative flex shrink-0 items-center justify-between gap-3 overflow-hidden bg-slate-950 px-4 py-4 text-white shadow-[0_20px_60px_rgba(15,23,42,0.18)] sm:px-6 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(206,16,37,0.28),transparent_45%,rgba(34,211,238,0.18))]" />
        <div className="relative flex min-w-0 items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-800 via-brand-600 to-brand-500 shadow-lg shadow-brand-500/30">
            <WorkspaceIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.24em] text-brand-300">PCSTORE · WORKSPACE</p>
            <h2 className="truncate text-base font-black text-white sm:text-xl">{title}</h2>
            <p className="mt-0.5 truncate text-[11px] text-slate-300">Xin chào, {staffName}. Chọn công việc để bắt đầu.</p>
          </div>
        </div>
        <div className="relative flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-bold text-emerald-300 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Đang làm việc
          </span>
          <button type="button" onClick={onClose} aria-label={backLabel} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-[11px] font-bold text-slate-200 transition hover:bg-white/10 hover:text-white">
            <ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">{backLabel}</span>
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="flex min-h-0 min-w-0 flex-col border-b border-slate-200 bg-white/80 backdrop-blur md:border-b-0 md:border-r md:border-slate-200">
          <div className="hidden px-4 pb-2 pt-5 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 md:block">Không gian của bạn</div>
          <label className="p-2 md:hidden">
            <span className="sr-only">Chọn khu vực làm việc</span>
            <select className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base font-semibold" value={tab} onChange={event => onTabChange(event.target.value)}>
              {tabs.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <nav aria-label="Điều hướng công việc" className="hidden md:flex gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col md:overflow-y-auto md:px-3 md:py-3">
            {tabs.map(tabItem => {
              const Icon = tabItem.icon;
              const isActive = tab === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => onTabChange(tabItem.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex shrink-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-xs font-bold transition md:w-full ${
                    isActive
                      ? 'bg-gradient-to-r from-brand-600 to-brand-700 text-white shadow-[0_12px_30px_rgba(206,16,37,0.28)]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-brand-600'}`} />
                  <span className="whitespace-nowrap">{tabItem.label}</span>
                  {isActive && <ArrowUpRight className="ml-auto hidden h-3.5 w-3.5 md:block" />}
                </button>
              );
            })}
          </nav>
          {sidebarActions && <div className="border-t border-slate-100 p-2 md:p-3">{sidebarActions}</div>}
          {currentUser && (
            <div className="grid shrink-0 grid-cols-3 gap-1 border-t border-slate-100 p-2 md:grid-cols-1 md:gap-1.5 md:p-3">
              <button type="button" onClick={() => setProfileSection('info')} className="flex items-center justify-center gap-2 rounded-2xl px-2 py-2.5 text-[10px] font-bold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 md:justify-start md:px-3 md:text-[11px]">
                <UserRound className="h-4 w-4 shrink-0" /><span>Thông tin cá nhân</span>
              </button>
              <button type="button" onClick={() => setProfileSection('password')} className="flex items-center justify-center gap-2 rounded-2xl px-2 py-2.5 text-[10px] font-bold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 md:justify-start md:px-3 md:text-[11px]">
                <KeyRound className="h-4 w-4 shrink-0" /><span>Đổi mật khẩu</span>
              </button>
              <button type="button" onClick={() => setConfirmLogout(true)} className="flex items-center justify-center gap-2 rounded-2xl px-2 py-2.5 text-[10px] font-bold text-red-600 transition hover:bg-red-50 md:justify-start md:px-3 md:text-[11px]">
                <LogOut className="h-4 w-4 shrink-0" /><span>Đăng xuất</span>
              </button>
            </div>
          )}
        </aside>

        <main className="min-h-0 min-w-0 p-3 sm:p-5 md:overflow-y-auto lg:p-7">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 rounded-3xl border border-slate-200/70 bg-white/80 p-4 shadow-[0_12px_30px_rgba(148,163,184,0.12)] backdrop-blur-sm">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-brand-600">Bảng điều khiển</p>
              <h1 className="mt-1 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">{activeLabel}</h1>
              <p className="mt-1 text-xs text-slate-500">Theo dõi và xử lý công việc tại một nơi.</p>
            </div>
            <button type="button" onClick={onReload} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
            </button>
          </div>

          {children}
        </main>
      </div>

      {overlays}
      {confirmLogout && (
        <ShopDialog label="Đăng xuất" onDismiss={() => setConfirmLogout(false)}>
          <div className="max-w-sm rounded-2xl bg-white p-6">
            <h2 className="text-lg font-bold">Đăng xuất khỏi PCSTORE?</h2>
            <p className="my-3 text-sm text-slate-600">Hãy lưu các thay đổi trước khi kết thúc phiên làm việc.</p>
            <div className="flex justify-end gap-4">
              <button onClick={() => setConfirmLogout(false)}>Quay lại</button>
              <button className="rounded-lg bg-red-600 px-4 py-2 text-white" onClick={onLogout}>Đăng xuất</button>
            </div>
          </div>
        </ShopDialog>
      )}
      <ProfileModal
        key={profileSection || 'closed'}
        isOpen={profileSection !== null}
        initialTab={profileSection || 'info'}
        currentUser={currentUser}
        onUserUpdated={onUserUpdated}
        onClose={() => setProfileSection(null)}
      />
    </div>
  );
}
