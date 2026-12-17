import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  CheckSquare,
  CloudUpload,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Percent,
  PiggyBank,
  RotateCcw,
  ShieldAlert,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useSikap } from '../context/SikapContext';
import { DEMO_ROLE_CONTEXTS, ROLE_LABELS } from '../domain/seedData';
import { getAllowedModules } from '../domain/sikapEngine';
import { ModuleKey } from '../domain/types';

interface NavItem {
  key: ModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'master_yayasan', label: 'Yayasan & Unit', icon: Building2 },
  { key: 'master_siswa', label: 'Siswa & Orang Tua', icon: Users },
  { key: 'tarif_tagihan', label: 'Tarif & Tagihan', icon: FileText },
  { key: 'pembayaran', label: 'Pembayaran', icon: CreditCard },
  { key: 'verifikasi_online', label: 'Verifikasi Transfer', icon: CheckSquare },
  { key: 'diskon', label: 'Diskon & Beasiswa', icon: Percent },
  { key: 'tabungan', label: 'Tabungan Siswa', icon: PiggyBank },
  { key: 'kas_setoran', label: 'Kas & Setoran Unit', icon: Wallet },
  { key: 'pengeluaran_jurnal', label: 'Pengeluaran & Jurnal', icon: BookOpen },
  { key: 'laporan', label: 'Laporan', icon: BarChart3 },
  { key: 'audit_pengaturan', label: 'Audit & Backup', icon: ShieldAlert },
];

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activeContext,
    activeModule,
    setActiveModule,
    switchRoleContext,
    logout,
    feedback,
    clearFeedback,
    firebaseUser,
    syncToFirestore,
    resetDemoData,
  } = useSikap();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!activeContext) return null;

  const allowedKeys = getAllowedModules(activeContext.role);
  const visibleNav = NAV_ITEMS.filter((item) => allowedKeys.includes(item.key));
  const currentNav = NAV_ITEMS.find((n) => n.key === activeModule);
  const scopedUnit = activeContext.unitId
    ? state.units.find((u) => u.id === activeContext.unitId)
    : null;
  const scopedClass = activeContext.classId
    ? state.classes.find((c) => c.id === activeContext.classId)
    : null;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100">
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div>
          <span className="font-display text-lg font-bold tracking-tight text-white">SIKAP</span>
          <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[180px]">{state.foundation.name}</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1" aria-label="Menu utama SIKAP">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === activeModule;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveModule(item.key);
                setMobileMenuOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-2 text-xs">
        <div className="text-slate-400">
          <p className="font-medium text-slate-200 truncate">{activeContext.displayName}</p>
          <p className="mt-0.5">
            {ROLE_LABELS[activeContext.role]}
            {scopedUnit ? ` · ${scopedUnit.unitCode}` : ''}
            {scopedClass ? ` · ${scopedClass.className}` : ''}
          </p>
        </div>
        {firebaseUser && (
          <button
            type="button"
            onClick={syncToFirestore}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sinkron Firestore</span>
          </button>
        )}
        <button
          type="button"
          onClick={resetDemoData}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Data Awal</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 border-r border-slate-200 no-print">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-[260px] h-full">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Tutup latar menu"
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 zones */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-4 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-4 no-print">
          {/* Zone 1: Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-1 text-slate-700 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">SIKAP</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {currentNav?.label ?? 'Dashboard'}
              </h1>
            </div>
          </div>

          {/* Zone 2: Multi-Assignment Context Switcher (SRS 3.2) */}
          <div className="flex items-center gap-2 min-w-0">
            <label htmlFor="context-switcher" className="sr-only">
              Pilih Konteks Peran & Unit
            </label>
            <select
              id="context-switcher"
              value={activeContext.id}
              onChange={(e) => {
                const found = DEMO_ROLE_CONTEXTS.find((c) => c.id === e.target.value);
                if (found) switchRoleContext(found);
              }}
              className="text-xs sm:text-sm border border-slate-300 rounded-md px-2 sm:px-2.5 py-1.5 bg-white text-slate-800 max-w-[140px] sm:max-w-[260px] truncate"
            >
              {DEMO_ROLE_CONTEXTS.map((ctx) => {
                const u = ctx.unitId ? state.units.find((x) => x.id === ctx.unitId) : null;
                return (
                  <option key={ctx.id} value={ctx.id}>
                    {ROLE_LABELS[ctx.role]}
                    {u ? ` (${u.unitCode})` : ''} — {ctx.displayName}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Zone 3: Single Primary Sign-Out Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={logout}
              aria-label="Keluar dari akun"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {feedback && (
            <div
              role="alert"
              className={`p-3.5 rounded-md border text-sm flex items-center justify-between no-print ${
                feedback.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>{feedback.message}</span>
              <button
                type="button"
                onClick={clearFeedback}
                className="text-xs font-medium underline ml-4 shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
};
