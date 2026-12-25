import { useState, useMemo, useEffect, useRef } from 'react';
import {
  BarChart3,
  Briefcase,
  CreditCard,
  FileBarChart2,
  GitBranch,
  Moon,
  Package,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sun,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AppViewId, UserRole } from '../types/erp';
import { JustLogo } from './JustLogo';

interface LauncherItem {
  id: AppViewId;
  label: string;
  keywords: string;
  color: string;
  icon: typeof ShoppingCart;
}

const LAUNCHER_ITEMS: LauncherItem[] = [
  { id: 'dashboard', label: 'داشبۆرد', keywords: 'dashboard ئامار شیکاری سەرەتا', color: 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1E2A3A] dark:text-[#60A5FA]', icon: BarChart3 },
  { id: 'pos-module', label: 'فرۆشتنی خێرا', keywords: 'pos بارکۆد فرۆش خێرا', color: 'bg-[#ECFDF5] text-[#059669] dark:bg-[#1B2F27] dark:text-[#34D399]', icon: ScanBarcode },
  { id: 'sales-module', label: 'فرۆشتن', keywords: 'sales invoice پسوولە فرۆش', color: 'bg-[#EEF2FF] text-[#4338CA] dark:bg-[#27273B] dark:text-[#A5B4FC]', icon: ShoppingCart },
  { id: 'returns-module', label: 'گەڕانەوەی فرۆش', keywords: 'return گەڕانەوە مەرتوع', color: 'bg-[#FEF2F2] text-[#DC2626] dark:bg-[#362020] dark:text-[#FCA5A5]', icon: RotateCcw },
  { id: 'purchases-module', label: 'کڕین', keywords: 'purchase کڕین هاوردە', color: 'bg-[#ECFDF5] text-[#059669] dark:bg-[#1B2F27] dark:text-[#6EE7B7]', icon: ShoppingBag },
  { id: 'products-module', label: 'کۆگا و کاڵا', keywords: 'inventory products warehouse ئەمبار بەسەرچوون', color: 'bg-[#FFFBEB] text-[#D97706] dark:bg-[#362D1A] dark:text-[#FCD34D]', icon: Package },
  { id: 'customers-module', label: 'کڕیاران', keywords: 'customers crm کڕیار', color: 'bg-[#F0FDFA] text-[#0D9488] dark:bg-[#1B2F2E] dark:text-[#5EEAD4]', icon: Users },
  { id: 'debts-module', label: 'قەرزەکان', keywords: 'debt credit قەرزدار قەرز تەمەن', color: 'bg-[#FFF1F2] text-[#E11D48] dark:bg-[#382026] dark:text-[#FDA4AF]', icon: CreditCard },
  { id: 'cashbox-module', label: 'قاسە و بانک', keywords: 'cash safe bank هەواڵە پارە', color: 'bg-[#ECFEFF] text-[#0891B2] dark:bg-[#1B2E33] dark:text-[#67E8F9]', icon: Wallet },
  { id: 'expenses-module', label: 'خەرجییەکان', keywords: 'expenses مەسرەف خەرجی', color: 'bg-[#FFF7ED] text-[#EA580C] dark:bg-[#38271B] dark:text-[#FDBA74]', icon: ReceiptText },
  { id: 'branches-module', label: 'بەراوردی لقەکان', keywords: 'branches سلێمانی هەولێر دهۆک لق', color: 'bg-[#EFF6FF] text-[#0284C7] dark:bg-[#1D2B36] dark:text-[#7DD3FC]', icon: GitBranch },
  { id: 'suppliers-module', label: 'دابینکەران', keywords: 'suppliers کۆمپانیا دابینکەر', color: 'bg-[#F8FAFC] text-[#334155] dark:bg-[#2C2C2C] dark:text-[#E4E4E7]', icon: Truck },
  { id: 'employees-module', label: 'کارمەندان', keywords: 'hr employees مووچە ستاف', color: 'bg-[#F5F3FF] text-[#7C3AED] dark:bg-[#2C2438] dark:text-[#C4B5FD]', icon: UserCheck },
  { id: 'projects-module', label: 'پڕۆژەکان', keywords: 'projects کار مقاولات', color: 'bg-[#EFF6FF] text-[#0284C7] dark:bg-[#1D2B36] dark:text-[#7DD3FC]', icon: Briefcase },
  { id: 'reports-module', label: 'ڕاپۆرتەکان', keywords: 'reports چاپ راپۆرت', color: 'bg-[#F1F5F9] text-[#0F172A] dark:bg-[#2C2C2C] dark:text-[#F4F4F5]', icon: FileBarChart2 },
  { id: 'ai', label: 'ژیری دەستکرد', keywords: 'ai assistant chat just زیرەک', color: 'bg-[#2563EB] text-white dark:bg-[#2563EB] dark:text-white', icon: Sparkles },
  { id: 'settings-module', label: 'ڕێکخستنەکان', keywords: 'settings دۆلار دینار نرخ باکەپ', color: 'bg-[#F1F5F9] text-[#475569] dark:bg-[#2C2C2C] dark:text-[#D4D4D8]', icon: Settings },
];

const CASHIER_VIEWS: AppViewId[] = [
  'dashboard',
  'pos-module',
  'sales-module',
  'returns-module',
  'customers-module',
  'products-module',
  'ai',
];

interface AppLauncherProps {
  open: boolean;
  theme: 'light' | 'dark';
  activeView: AppViewId;
  role: UserRole;
  onClose: () => void;
  onSelectView: (view: AppViewId) => void;
  onToggleTheme: () => void;
}

export function AppLauncher({
  open,
  theme,
  activeView,
  role,
  onClose,
  onSelectView,
  onToggleTheme,
}: AppLauncherProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && open) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const roleAllowedItems = useMemo(() => {
    if (role === 'cashier') {
      return LAUNCHER_ITEMS.filter((item) => CASHIER_VIEWS.includes(item.id));
    }
    if (role === 'accountant') {
      return LAUNCHER_ITEMS.filter((item) => item.id !== 'settings-module');
    }
    return LAUNCHER_ITEMS;
  }, [role]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roleAllowedItems;
    return roleAllowedItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q),
    );
  }, [query, roleAllowedItems]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="هەموو بەشەکانی سیستەمی JUST"
    >
      <div
        className="animate-just-in w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search header */}
        <div className="shrink-0 p-3.5 sm:p-5 sm:pb-4 border-b border-[#E5E8EE] dark:border-[#2E2E2E] flex items-center gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] dark:text-[#A1A1AA] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="گەڕان لە هەموو بەشەکانی JUST..."
              className="w-full h-10 sm:h-11 pr-10 pl-3 rounded-xl bg-[#F6F7F9] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-sm text-[#0F172A] dark:text-[#F4F4F5] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="داخستن"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#64748B] dark:text-[#A1A1AA] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Module Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-6">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#64748B] dark:text-[#A1A1AA]">
              هیچ بەشێک بە ناوی &quot;{query}&quot; نەدۆزرایەوە
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3 items-stretch">
              {filtered.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectView(item.id);
                      onClose();
                    }}
                    className={`group flex flex-col items-center justify-center gap-1.5 sm:gap-2.5 p-2.5 sm:p-3.5 h-full rounded-2xl transition-all text-center ${
                      isActive
                        ? 'bg-[#EFF6FF] dark:bg-[#2A2A2A] ring-1 ring-[#2563EB]/50'
                        : 'hover:bg-[#F6F7F9] dark:hover:bg-[#262626]'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center transition-transform group-hover:scale-105 ${item.color}`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="text-[11.5px] sm:text-[12.5px] font-medium text-[#1E293B] dark:text-[#E4E4E7] leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-[#171717] border-t border-[#E5E8EE] dark:border-[#2E2E2E] flex items-center justify-between gap-4">
          <JustLogo size="sm" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'گۆڕین بۆ دۆخی ڕووناک' : 'گۆڕین بۆ دۆخی تاریک'}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-xs font-medium text-[#334155] dark:text-[#E4E4E7] hover:border-[#CBD5E1] dark:hover:border-[#4A4A4A] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5 text-[#475569]" />}
              <span>{theme === 'dark' ? 'ڕووناک' : 'تاریک'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
