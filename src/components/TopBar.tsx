import { useState, useRef, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  CalendarClock,
  ChevronDown,
  Cloud,
  LayoutGrid,
  Sparkles,
  TrendingUp,
  Wallet,
  Warehouse,
  Users,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { AppViewId, BranchId, DashboardTabId } from '../types/erp';
import { BRANCHES } from '../data/seedData';
import { JustLogo } from './JustLogo';

interface TopBarProps {
  activeView: AppViewId;
  activeTab: DashboardTabId;
  branch: BranchId;
  lowStockCount: number;
  overdueDebtCount: number;
  expiringCount: number;
  user: User | null;
  onSelectTab: (tab: DashboardTabId) => void;
  onNavigateView: (view: AppViewId) => void;
  onBranchChange: (branch: BranchId) => void;
  onOpenLauncher: () => void;
  onOpenCloudModal: () => void;
}

const DASHBOARD_TABS: { id: DashboardTabId; label: string; icon: typeof TrendingUp }[] = [
  { id: 'sales', label: 'فرۆشتن', icon: BarChart3 },
  { id: 'cashflow', label: 'جوڵەی پارە', icon: Wallet },
  { id: 'profit', label: 'قازانج', icon: TrendingUp },
  { id: 'inventory', label: 'ئاماری کۆگا', icon: Warehouse },
  { id: 'customers', label: 'شیکاری کڕیاران', icon: Users },
];

export function TopBar({
  activeView,
  activeTab,
  branch,
  lowStockCount,
  overdueDebtCount,
  expiringCount,
  user,
  onSelectTab,
  onNavigateView,
  onBranchChange,
  onOpenLauncher,
  onOpenCloudModal,
}: TopBarProps) {
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const branchRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setBranchMenuOpen(false);
        setAlertsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const currentBranchLabel =
    branch === 'all'
      ? 'هەموو لقەکان'
      : BRANCHES.find((b) => b.id === branch)?.name ?? 'سلێمانی';

  const totalAlerts = lowStockCount + overdueDebtCount + expiringCount;

  return (
    <header className="sticky top-0 z-40 min-h-14 sm:min-h-16 bg-white/95 dark:bg-[#1E1E1E]/95 backdrop-blur-md border-b border-[#E5E8EE] dark:border-[#2E2E2E]">
      <div className="max-w-[1440px] mx-auto h-14 sm:h-16 px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Zone 1: Brand + Branch selector */}
        <div className="flex items-center gap-1 sm:gap-3 min-w-0 shrink">
          <button
            type="button"
            onClick={() => onNavigateView('dashboard')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg p-0.5 sm:p-1 transition-opacity hover:opacity-85 whitespace-nowrap shrink-0"
            aria-label="گەڕانەوە بۆ سەرەتای داشبۆردی JUST"
          >
            <span className="sm:hidden inline-flex">
              <JustLogo size="sm" />
            </span>
            <span className="hidden sm:inline-flex">
              <JustLogo size="md" />
            </span>
          </button>

          <span className="h-5 w-px bg-[#E5E8EE] dark:bg-[#2E2E2E] hidden sm:block" aria-hidden="true" />

          <div className="relative min-w-0" ref={branchRef}>
            <button
              type="button"
              onClick={() => setBranchMenuOpen((o) => !o)}
              aria-expanded={branchMenuOpen}
              aria-label="هەڵبژاردنی لق"
              className="inline-flex items-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-sm font-medium text-[#334155] dark:text-[#E4E4E7] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A] transition-colors whitespace-nowrap max-w-[104px] sm:max-w-none"
            >
              <span className="truncate">{currentBranchLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#64748B] dark:text-[#A1A1AA] shrink-0" />
            </button>

            {branchMenuOpen && (
              <div
                className="animate-just-in absolute right-0 top-full mt-2 w-44 max-w-[calc(100vw-20px)] rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-lg py-1.5 z-50"
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onBranchChange('all');
                    setBranchMenuOpen(false);
                  }}
                  className={`w-full text-right px-3.5 py-2 text-sm transition-colors ${
                    branch === 'all'
                      ? 'bg-[#EFF6FF] dark:bg-[#2A2A2A] text-[#1D4ED8] dark:text-[#60A5FA] font-semibold'
                      : 'text-[#334155] dark:text-[#E4E4E7] hover:bg-[#F8FAFC] dark:hover:bg-[#262626]'
                  }`}
                >
                  هەموو لقەکان
                </button>
                {BRANCHES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onBranchChange(b.id);
                      setBranchMenuOpen(false);
                    }}
                    className={`w-full text-right px-3.5 py-2 text-sm transition-colors ${
                      branch === b.id
                        ? 'bg-[#EFF6FF] dark:bg-[#2A2A2A] text-[#1D4ED8] dark:text-[#60A5FA] font-semibold'
                        : 'text-[#334155] dark:text-[#E4E4E7] hover:bg-[#F8FAFC] dark:hover:bg-[#262626]'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Zone 2: 5 Dashboard Tabs (visible on desktop) */}
        <nav
          className="hidden lg:flex items-center gap-1 bg-[#F1F5F9] dark:bg-[#262626] p-1 rounded-xl"
          aria-label="بەشەکانی داشبۆرد"
        >
          {DASHBOARD_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeView === 'dashboard' && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onSelectTab(tab.id);
                  onNavigateView('dashboard');
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white dark:bg-[#121212] text-[#0F172A] dark:text-[#F4F4F5] shadow-sm'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#2563EB] dark:text-[#60A5FA]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick AI, Cloud Account, Alerts & App Launcher */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateView('ai')}
            aria-label="ژیری دەستکرد"
            aria-current={activeView === 'ai' ? 'page' : undefined}
            className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-10 sm:px-3 rounded-xl text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'ai'
                ? 'bg-[#2563EB] text-white'
                : 'bg-[#EFF6FF] dark:bg-[#262626] text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#DBEAFE] dark:hover:bg-[#303030]'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">ژیری دەستکرد</span>
          </button>

          <button
            type="button"
            onClick={onOpenCloudModal}
            aria-label={user ? 'هەژمار و پاشەکەوتی هەوری' : 'چوونەژوورەوە و پاشەکەوتی هەوری'}
            className={`relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl transition-colors shrink-0 ${
              user
                ? 'text-[#059669] dark:text-[#34D399] hover:bg-[#ECFDF5] dark:hover:bg-[#2A2A2A]'
                : 'text-[#475569] dark:text-[#E4E4E7] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            <Cloud className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
            {user && (
              <span className="absolute bottom-1 left-1 sm:bottom-2 sm:left-2 w-2 h-2 rounded-full bg-[#059669] ring-2 ring-white dark:ring-[#1E1E1E]" />
            )}
          </button>

          <div className="relative" ref={alertsRef}>
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              aria-label={`ئاگادارییەکان (${totalAlerts})`}
              aria-expanded={alertsOpen}
              className="relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl text-[#475569] dark:text-[#E4E4E7] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A] transition-colors shrink-0"
            >
              <Bell className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
              {totalAlerts > 0 && (
                <span className="absolute -top-0.5 -left-0.5 sm:top-0.5 sm:left-0.5 min-w-[16px] sm:min-w-[18px] h-[16px] sm:h-[18px] px-1 rounded-full bg-[#DC2626] ring-2 ring-white dark:ring-[#1E1E1E] text-white text-[9px] sm:text-[10px] font-bold font-num flex items-center justify-center">
                  {totalAlerts}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="animate-just-in fixed sm:absolute left-2.5 right-2.5 sm:left-0 sm:right-auto top-[60px] sm:top-full sm:mt-2 sm:w-72 max-h-[calc(100dvh-76px)] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-xl p-3 z-50">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#A1A1AA] px-2 pb-2 border-b border-[#E5E8EE] dark:border-[#2E2E2E]">
                  ئاگادارییەکانی سیستەم
                </p>
                <div className="mt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateView('products-module');
                      setAlertsOpen(false);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#F8FAFC] dark:hover:bg-[#262626] text-right transition-colors"
                  >
                    <span className="w-9 h-9 rounded-lg bg-[#FEF3C7] dark:bg-[#3A2E14] text-[#D97706] flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                        کاڵای کەم لە کۆگا
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                        {lowStockCount} کاڵا لە خوار ئاستی پێویستن
                      </p>
                    </div>
                  </button>

                  {expiringCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateView('products-module');
                        setAlertsOpen(false);
                      }}
                      className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#F8FAFC] dark:hover:bg-[#262626] text-right transition-colors"
                    >
                      <span className="w-9 h-9 rounded-lg bg-[#FFEDD5] dark:bg-[#3D2414] text-[#EA580C] flex items-center justify-center shrink-0">
                        <CalendarClock className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                          نزیکبوونەوەی بەسەرچوون
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                          {expiringCount} کاڵا لە ٣٠ ڕۆژی داهاتوودا بەسەردەچن
                        </p>
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onNavigateView('debts-module');
                      setAlertsOpen(false);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#F8FAFC] dark:hover:bg-[#262626] text-right transition-colors"
                  >
                    <span className="w-9 h-9 rounded-lg bg-[#FEE2E2] dark:bg-[#3B1D1D] text-[#DC2626] flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                        قەرزی کڕیارانی چالاک
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                        {overdueDebtCount} کڕیار قەرزیان ماوە بۆ کۆکردنەوە
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenLauncher}
            aria-label="کردنەوەی هەموو بەشەکانی JUST"
            className="inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#0F172A] dark:bg-[#2A2A2A] text-white hover:bg-[#1E293B] dark:hover:bg-[#383838] transition-colors shrink-0"
          >
            <LayoutGrid className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
          </button>
        </div>
      </div>

      {/* Mobile horizontal tab strip when on dashboard */}
      {activeView === 'dashboard' && (
        <div
          dir="rtl"
          className="lg:hidden bg-white dark:bg-[#1E1E1E] border-b border-[#E5E8EE] dark:border-[#2E2E2E] px-2.5 py-2 overflow-x-auto flex items-center justify-start gap-1.5"
        >
          {DASHBOARD_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#0F172A] dark:bg-[#2563EB] text-white'
                    : 'bg-[#F1F5F9] dark:bg-[#262626] text-[#475569] dark:text-[#A1A1AA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
