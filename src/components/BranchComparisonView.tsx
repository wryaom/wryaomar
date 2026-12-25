import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { CurrencyCode, DateRangeId, ErpState } from '../types/erp';
import { computeBranchComparison, convertUsd, formatMoney } from '../utils/analytics';

interface BranchComparisonViewProps {
  state: ErpState;
  dateRange: DateRangeId;
  currency: CurrencyCode;
  theme: 'light' | 'dark';
  onBack: () => void;
}

export function BranchComparisonView({
  state,
  dateRange,
  currency,
  theme,
  onBack,
}: BranchComparisonViewProps) {
  const isDark = theme === 'dark';
  const moneyFmt = (usd: number, compact = false) =>
    formatMoney(usd, currency, state.exchangeRateIqd, compact);

  const rows = useMemo(
    () => computeBranchComparison(state, dateRange),
    [state, dateRange],
  );

  const chartData = rows.map((r) => ({
    name: r.name,
    sales: Number(convertUsd(r.salesUsd, currency, state.exchangeRateIqd).toFixed(0)),
    expenses: Number(convertUsd(r.expensesUsd, currency, state.exchangeRateIqd).toFixed(0)),
    profit: Number(convertUsd(r.netProfitUsd, currency, state.exchangeRateIqd).toFixed(0)),
    debt: Number(convertUsd(r.debtUsd, currency, state.exchangeRateIqd).toFixed(0)),
  }));

  return (
    <div className="space-y-6 animate-just-in">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="گەڕانەوە"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] text-xs font-semibold text-[#334155] dark:text-[#E4E4E7] hover:border-[#CBD5E1] dark:hover:border-[#444444] transition-colors shrink-0"
        >
          <ArrowRight className="w-4 h-4 shrink-0" />
          <span>گەڕانەوە</span>
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F4F4F5]">
            بەراوردی لقەکان
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
            سلێمانی · هەولێر · دهۆک لە یەک شاشەدا
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {rows.map((row) => (
          <div
            key={row.branchId}
            className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F4F4F5]">{row.name}</h2>
              <span className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                {row.invoiceCount} پسوولە · {row.customerCount} کڕیار
              </span>
            </div>
            <div className="space-y-2 text-sm pt-2 border-t border-[#EEF2F6] dark:border-[#2E2E2E]">
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">فرۆشتن</span>
                <span className="font-num font-bold text-[#2563EB] dark:text-[#60A5FA]">{moneyFmt(row.salesUsd, true)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">خەرجی</span>
                <span className="font-num font-semibold text-[#D97706]">{moneyFmt(row.expensesUsd, true)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">قازانجی پوخت</span>
                <span className={`font-num font-bold ${row.netProfitUsd >= 0 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#DC2626]'}`}>
                  {moneyFmt(row.netProfitUsd, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">قەرزی کڕیاران</span>
                <span className="font-num font-semibold text-[#DC2626] dark:text-[#F87171]">{moneyFmt(row.debtUsd, true)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
            بەراوردی گرافیکی لقەکان
          </h2>
          <div className="flex items-center gap-4 text-xs text-[#64748B] dark:text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" /> فرۆشتن</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#059669]" /> قازانج</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" /> خەرجی</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" /> قەرز</span>
          </div>
        </div>
        <div className="h-[320px]" dir="ltr">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={320} initialDimension={{ width: 600, height: 320 }}>
            <BarChart data={chartData}>
              <CartesianGrid stroke={isDark ? '#2E2E2E' : '#EEF2F6'} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: isDark ? '#A1A1AA' : '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: isDark ? '#A1A1AA' : '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)', stroke: 'none' }}
                contentStyle={{
                  backgroundColor: isDark ? '#1E1E1E' : '#FFFFFF',
                  border: `1px solid ${isDark ? '#333333' : '#E2E8F0'}`,
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: isDark ? '#F4F4F5' : '#0F172A',
                  direction: 'rtl',
                }}
                formatter={(v: unknown, name: unknown) => [
                  `${Number(v).toLocaleString('en-US')} ${currency}`,
                  name === 'sales' ? 'فرۆشتن' : name === 'profit' ? 'قازانج' : name === 'expenses' ? 'خەرجی' : 'قەرز',
                ]}
              />
              <Bar dataKey="sales" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey="profit" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey="expenses" fill="#D97706" radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey="debt" fill="#DC2626" radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
