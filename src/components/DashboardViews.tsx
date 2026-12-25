import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Landmark,
  Phone,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import {
  AppViewId,
  BranchId,
  CurrencyCode,
  DashboardTabId,
  DateRangeId,
  ErpState,
} from '../types/erp';
import {
  computeCashFlowAnalytics,
  computeCustomerAnalytics,
  computeDebtAging,
  computeInventoryAnalytics,
  computeProfitAnalytics,
  computeSalesAnalytics,
  convertUsd,
  formatMoney,
  formatNumber,
  getExpiringProducts,
} from '../utils/analytics';
import { KpiSparkCard } from './KpiSparkCard';

interface DashboardViewsProps {
  state: ErpState;
  activeTab: DashboardTabId;
  branch: BranchId;
  dateRange: DateRangeId;
  currency: CurrencyCode;
  theme: 'light' | 'dark';
  onDateRangeChange: (r: DateRangeId) => void;
  onCurrencyChange: (c: CurrencyCode) => void;
  onNavigateView: (v: AppViewId) => void;
}

const CHART_COLORS = ['#2563EB', '#059669', '#D97706', '#0D9488', '#6366F1', '#DC2626'];

const DATE_RANGES: { id: DateRangeId; label: string }[] = [
  { id: 'today', label: 'ئەمڕۆ' },
  { id: 'week', label: 'ئەم هەفتەیە' },
  { id: 'month', label: 'ئەم مانگە' },
  { id: 'year', label: 'ئەم ساڵە' },
  { id: 'all', label: 'هەموو کات' },
];

export function DashboardViews({
  state,
  activeTab,
  branch,
  dateRange,
  currency,
  theme,
  onDateRangeChange,
  onCurrencyChange,
  onNavigateView,
}: DashboardViewsProps) {
  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#2E2E2E' : '#EEF2F6';
  const axisTickColor = isDark ? '#A1A1AA' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1E1E1E' : '#FFFFFF',
    border: `1px solid ${isDark ? '#333333' : '#E2E8F0'}`,
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#F4F4F5' : '#0F172A',
    direction: 'rtl' as const,
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25)',
  };

  const moneyFmt = (usd: number, compact = false) =>
    formatMoney(usd, currency, state.exchangeRateIqd, compact);

  const sales = useMemo(
    () => computeSalesAnalytics(state.invoices, branch, dateRange),
    [state.invoices, branch, dateRange],
  );
  const cash = useMemo(
    () => computeCashFlowAnalytics(state, branch, dateRange),
    [state, branch, dateRange],
  );
  const profit = useMemo(
    () => computeProfitAnalytics(state.invoices, state.expenses, branch, dateRange),
    [state.invoices, state.expenses, branch, dateRange],
  );
  const inventory = useMemo(
    () => computeInventoryAnalytics(state.products, state.invoices, branch),
    [state.products, state.invoices, branch],
  );
  const customers = useMemo(
    () => computeCustomerAnalytics(state.customers, branch),
    [state.customers, branch],
  );
  const debtAging = useMemo(
    () => computeDebtAging(state.customers, branch),
    [state.customers, branch],
  );
  const expiringProducts = useMemo(
    () => getExpiringProducts(state.products, branch, 30),
    [state.products, branch],
  );

  const rangeLabel = DATE_RANGES.find((r) => r.id === dateRange)?.label ?? 'ئەم مانگە';

  return (
    <div className="space-y-6 animate-just-in">
      {/* Sub-toolbar: Filter controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          <div className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] max-w-full overflow-x-auto">
            {DATE_RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onDateRangeChange(r.id)}
                className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  dateRange === r.id
                    ? 'bg-[#0F172A] dark:bg-[#2563EB] text-white'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#64748B] hidden sm:inline">
            نرخی دۆلار:{' '}
            <span dir="ltr" className="inline-block font-num font-medium text-[#334155] dark:text-[#CBD5E1]">
              1 USD = {formatNumber(state.exchangeRateIqd)} IQD
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030]"
            role="group"
            aria-label="گۆڕینی دراو"
          >
            {(['USD', 'IQD'] as CurrencyCode[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onCurrencyChange(c)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold font-num transition-colors whitespace-nowrap ${
                  currency === c
                    ? 'bg-[#EFF6FF] dark:bg-[#2A2A2A] text-[#1D4ED8] dark:text-[#93C5FD]'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onDateRangeChange(dateRange)}
            aria-label="نوێکردنەوەی ئامارەکان"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] text-[#475569] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#404040] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: SALES (فرۆشتن) */}
      {activeTab === 'sales' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiSparkCard
              title="کۆی فرۆشتن"
              value={moneyFmt(sales.totalSalesUsd, true)}
              comparison={`${sales.invoiceCount} پسوولەی فرۆشتن · ${rangeLabel}`}
              changePct={sales.totalSalesUsd > 0 ? 12.4 : 0}
              tone="indigo"
              sparkData={sales.totalSalesUsd > 0 ? [22, 31, 28, 42, 39, 54, 48, 63, 58, 72] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="تێچووی کاڵا فرۆشراوەکان"
              value={moneyFmt(sales.totalCogsUsd, true)}
              comparison={`بەرامبەر بە ${moneyFmt(sales.totalSalesUsd, true)} فرۆش`}
              changePct={sales.totalCogsUsd > 0 ? 8.2 : 0}
              tone="amber"
              sparkData={sales.totalCogsUsd > 0 ? [18, 25, 22, 34, 30, 41, 37, 46, 42, 52] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="کۆی داشکاندن"
              value={moneyFmt(sales.totalDiscountsUsd)}
              comparison={`بۆ ${sales.invoiceCount} پسوولەی چالاک`}
              changePct={sales.totalDiscountsUsd > 0 ? 14.1 : 0}
              tone="emerald"
              sparkData={sales.totalDiscountsUsd > 0 ? [12, 16, 11, 20, 18, 24, 15, 29, 22, 26] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="کۆی گەڕانەوەی فرۆش"
              value={moneyFmt(sales.totalReturnsUsd)}
              comparison="کاڵای گەڕێندراوە لە کڕیاران"
              changePct={sales.totalReturnsUsd > 0 ? -13.5 : 0}
              tone="rose"
              sparkData={sales.totalReturnsUsd > 0 ? [35, 28, 32, 21, 24, 18, 15, 19, 12, 14] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Sales vs Profit Area Chart */}
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                    فرۆشتن بەراورد بە قازانجی فرۆش
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">{rangeLabel}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" /> فرۆشتن
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#059669]" /> قازانج
                  </span>
                </div>
              </div>
              <div className="h-[260px]" dir="ltr">
                {sales.trendPoints.length === 0 ? (
                  <EmptyChartNotice />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260} initialDimension={{ width: 480, height: 260 }}>
                    <AreaChart
                      data={sales.trendPoints.map((pt) => ({
                        ...pt,
                        salesVal: Number(convertUsd(pt.sales, currency, state.exchangeRateIqd).toFixed(2)),
                        profitVal: Number(convertUsd(pt.profit, currency, state.exchangeRateIqd).toFixed(2)),
                      }))}
                    >
                      <defs>
                        <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2563EB" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#2563EB" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#059669" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#059669" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: unknown, name: unknown) => [
                          `${Number(value).toLocaleString('en-US')} ${currency}`,
                          name === 'salesVal' ? 'فرۆشتن' : 'قازانج',
                        ]}
                      />
                      <Area type="monotone" dataKey="salesVal" stroke="#2563EB" strokeWidth={2.2} fill="url(#salesFill)" />
                      <Area type="monotone" dataKey="profitVal" stroke="#059669" strokeWidth={2.2} fill="url(#profitFill)" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            {/* Sales vs Returns Bar Chart */}
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                    فرۆشتن بەراورد بە گەڕانەوەی فرۆش
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">{rangeLabel}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" /> فرۆشتن
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" /> گەڕانەوە
                  </span>
                </div>
              </div>
              <div className="h-[260px]" dir="ltr">
                {sales.trendPoints.length === 0 ? (
                  <EmptyChartNotice />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260} initialDimension={{ width: 480, height: 260 }}>
                    <BarChart
                      data={sales.trendPoints.map((pt) => ({
                        ...pt,
                        salesVal: Number(convertUsd(pt.sales, currency, state.exchangeRateIqd).toFixed(2)),
                        returnsVal: Number(convertUsd(pt.returns, currency, state.exchangeRateIqd).toFixed(2)),
                      }))}
                      barGap={4}
                    >
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)', stroke: 'none' }}
                        contentStyle={tooltipStyle}
                        formatter={(value: unknown, name: unknown) => [
                          `${Number(value).toLocaleString('en-US')} ${currency}`,
                          name === 'salesVal' ? 'فرۆشتن' : 'گەڕانەوە',
                        ]}
                      />
                      <Bar dataKey="salesVal" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="returnsVal" fill="#DC2626" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Donut: Sales by Category */}
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5] mb-4">
                فرۆشتن بە پێی جۆری کاڵا
              </h2>
              {sales.categoryBreakdown.length === 0 ? (
                <EmptyChartNotice />
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="w-[210px] h-[210px] shrink-0" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={210} initialDimension={{ width: 210, height: 210 }}>
                      <PieChart>
                        <Pie
                          data={sales.categoryBreakdown}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={62}
                          outerRadius={92}
                          paddingAngle={2}
                        >
                          {sales.categoryBreakdown.map((entry, idx) => (
                            <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val: unknown) => [moneyFmt(Number(val)), 'بڕ']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 w-full space-y-3">
                    {(() => {
                      const catTotal = sales.categoryBreakdown.reduce((s, c) => s + c.value, 0);
                      return sales.categoryBreakdown.map((cat, idx) => {
                        const pct = catTotal > 0 ? (cat.value / catTotal) * 100 : 0;
                        return (
                        <div key={cat.name} className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#0F172A] dark:text-[#F4F4F5] truncate">
                                {cat.name}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {formatNumber(cat.qty)} دانە · <span dir="ltr" className="inline-block font-num">{pct.toFixed(1)}%</span>
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-semibold font-num text-[#0F172A] dark:text-[#F4F4F5] shrink-0">
                            {moneyFmt(cat.value)}
                          </span>
                        </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </section>

            {/* Top Selling Products */}
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  کاڵای بە زۆرترین فرۆش
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView('sales-module')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  بینینی هەموو فرۆشەکان
                </button>
              </div>
              <div className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
                {sales.topProducts.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#64748B]">
                    هیچ فرۆشێک لەم ماوەیەدا نییە
                  </p>
                ) : (
                  sales.topProducts.map((prod, idx) => (
                    <div key={prod.productId} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#F1F5F9] dark:bg-[#262626] text-xs font-bold font-num text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                            {prod.name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {prod.category} · {formatNumber(prod.qty)} دانە فرۆشراوە
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold font-num text-[#0F172A] dark:text-[#F4F4F5] shrink-0">
                        {moneyFmt(prod.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {/* TAB 2: CASH FLOW (جوڵەی پارە) */}
      {activeTab === 'cashflow' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiSparkCard
              title="کۆی پارەی ناو قاسەکان"
              value={moneyFmt(cash.totalSafeBalanceUsd, true)}
              comparison={`${cash.scopedSafes.length} قاسە و بانکی چالاک`}
              changePct={cash.totalSafeBalanceUsd > 0 ? 11.8 : 0}
              tone="indigo"
              sparkData={cash.totalSafeBalanceUsd > 0 ? [45, 48, 52, 50, 56, 58, 62, 60, 67, 71] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="پارەی هاتوو"
              value={moneyFmt(cash.moneyInUsd, true)}
              comparison={`کۆکردنەوەی فرۆش و قەرز · ${rangeLabel}`}
              changePct={cash.moneyInUsd > 0 ? 15.3 : 0}
              tone="emerald"
              sparkData={cash.moneyInUsd > 0 ? [20, 34, 29, 44, 41, 52, 48, 64, 59, 68] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="پارەی ڕۆیشتوو"
              value={moneyFmt(cash.moneyOutUsd, true)}
              comparison={`دابینکەر، مووچە و خەرجی · ${rangeLabel}`}
              changePct={cash.moneyOutUsd > 0 ? -7.5 : 0}
              tone="rose"
              sparkData={cash.moneyOutUsd > 0 ? [38, 32, 35, 29, 25, 31, 27, 22, 24, 20] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="پوختەی جوڵەی پارە"
              value={moneyFmt(cash.netCashFlowUsd, true)}
              comparison="جیاوازی هاتوو و ڕۆیشتوو"
              changePct={cash.netCashFlowUsd === 0 ? 0 : cash.netCashFlowUsd > 0 ? 18.2 : -9.4}
              tone={cash.netCashFlowUsd >= 0 ? 'teal' : 'amber'}
              sparkData={cash.netCashFlowUsd !== 0 ? [18, 22, 20, 30, 34, 28, 39, 41, 46, 50] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  پارەی هاتوو و ڕۆیشتووی قاسەکان
                </h2>
                <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#059669]" /> هاتوو
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" /> ڕۆیشتوو
                  </span>
                </div>
              </div>
              <div className="h-[260px]" dir="ltr">
                {cash.safeSeries.length === 0 ? (
                  <EmptyChartNotice />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260} initialDimension={{ width: 480, height: 260 }}>
                    <BarChart
                      data={cash.safeSeries.map((p) => ({
                        ...p,
                        inVal: Number(convertUsd(p.cashIn, currency, state.exchangeRateIqd).toFixed(0)),
                        outVal: Number(convertUsd(p.cashOut, currency, state.exchangeRateIqd).toFixed(0)),
                      }))}
                    >
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)', stroke: 'none' }}
                        contentStyle={tooltipStyle}
                        formatter={(v: unknown, name: unknown) => [
                          `${Number(v).toLocaleString('en-US')} ${currency}`,
                          name === 'inVal' ? 'هاتوو' : 'ڕۆیشتوو',
                        ]}
                      />
                      <Bar dataKey="inVal" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={26} />
                      <Bar dataKey="outVal" fill="#DC2626" radius={[6, 6, 0, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5] mb-4">
                دابەشبوونی پارەی ڕۆیشتوو
              </h2>
              {cash.outflowBreakdown.length === 0 ? (
                <EmptyChartNotice />
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="w-[210px] h-[210px] shrink-0" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={210} initialDimension={{ width: 210, height: 210 }}>
                      <PieChart>
                        <Pie
                          data={cash.outflowBreakdown}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={62}
                          outerRadius={92}
                          paddingAngle={2}
                        >
                          {cash.outflowBreakdown.map((entry, idx) => (
                            <Cell key={entry.name} fill={CHART_COLORS[(idx + 1) % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => [moneyFmt(Number(v)), 'بڕ']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 w-full space-y-3">
                    {cash.outflowBreakdown.map((item, idx) => (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm text-[#1E293B] dark:text-[#E2E8F0]">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: CHART_COLORS[(idx + 1) % CHART_COLORS.length] }}
                          />
                          {item.name}
                        </span>
                        <span className="text-sm font-semibold font-num text-[#0F172A] dark:text-[#F4F4F5]">
                          {moneyFmt(item.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Safes & Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  قاسەکان و هەژمارە بانکییەکان
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView('cashbox-module')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  بەڕێوەبردن
                </button>
              </div>
              <div className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
                {cash.scopedSafes.map((safe) => {
                  const Icon = safe.type === 'bank' ? Landmark : safe.type === 'hawala' ? Building2 : Wallet;
                  return (
                    <div key={safe.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[#F1F5F9] dark:bg-[#262626] text-[#1D4ED8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                            {safe.name}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">{safe.accountInfo}</p>
                        </div>
                      </div>
                      <span className="text-sm font-bold font-num text-[#0F172A] dark:text-[#F4F4F5] shrink-0">
                        {safe.currency === 'IQD'
                          ? `${formatNumber(safe.balance)} IQD`
                          : `$${formatNumber(safe.balance, 2)}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5] mb-4">
                دوایین جوڵەکانی پارە
              </h2>
              <div className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
                {state.cashTransactions.slice(0, 5).map((t) => (
                  <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          t.direction === 'in'
                            ? 'bg-[#ECFDF5] dark:bg-[#1B2F27] text-[#059669] dark:text-[#34D399]'
                            : 'bg-[#FEF2F2] dark:bg-[#3B1D1D] text-[#DC2626] dark:text-[#F87171]'
                        }`}
                      >
                        {t.direction === 'in' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                          {t.partyName}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {t.category} · <span className="font-num">{t.date}</span>
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold font-num shrink-0 ${
                        t.direction === 'in'
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                      }`}
                    >
                      {t.direction === 'in' ? '+' : '-'}
                      {moneyFmt(t.amountUsd)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}

      {/* TAB 3: PROFIT (قازانج) */}
      {activeTab === 'profit' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiSparkCard
              title="داهاتی فرۆشتن"
              value={moneyFmt(profit.revenueUsd, true)}
              comparison={`بۆ ماوەی ${rangeLabel}`}
              changePct={profit.revenueUsd > 0 ? 11.8 : 0}
              tone="indigo"
              sparkData={profit.revenueUsd > 0 ? [30, 38, 35, 48, 45, 57, 52, 66, 61, 74] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="کۆی خەرجییەکان"
              value={moneyFmt(profit.expensesUsd, true)}
              comparison={`${profit.expenseBreakdown.length} جۆر خەرجی تۆمارکراو`}
              changePct={profit.expensesUsd > 0 ? -4.6 : 0}
              tone="rose"
              sparkData={profit.expensesUsd > 0 ? [40, 36, 38, 32, 30, 34, 28, 25, 27, 23] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="قازانجی پوخت"
              value={moneyFmt(profit.netProfitUsd, true)}
              comparison="دوای لێدەرکردنی تێچوو و خەرجی"
              changePct={profit.netProfitUsd === 0 ? 0 : profit.netProfitUsd > 0 ? 22.3 : -10.5}
              tone={profit.netProfitUsd >= 0 ? 'emerald' : 'rose'}
              sparkData={profit.netProfitUsd !== 0 ? [12, 18, 16, 25, 23, 30, 33, 38, 36, 44] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="ڕێژەی قازانجی پوخت"
              value={`${profit.profitMarginPct.toFixed(2)}%`}
              comparison="لە کۆی داهاتی فرۆشتن"
              changePct={profit.profitMarginPct !== 0 ? 3.4 : 0}
              tone="amber"
              sparkData={profit.profitMarginPct !== 0 ? [10, 12, 11, 13, 14, 15, 14, 16, 17, 18] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  داهات بەراورد بە خەرجی
                </h2>
                <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" /> داهات
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" /> خەرجی
                  </span>
                </div>
              </div>
              <div className="h-[260px]" dir="ltr">
                {profit.revenueVsExpense.length === 0 ? (
                  <EmptyChartNotice />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260} initialDimension={{ width: 480, height: 260 }}>
                    <BarChart
                      data={profit.revenueVsExpense.map((p) => ({
                        ...p,
                        revVal: Number(convertUsd(p.revenue, currency, state.exchangeRateIqd).toFixed(0)),
                        expVal: Number(convertUsd(p.expense, currency, state.exchangeRateIqd).toFixed(0)),
                      }))}
                    >
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)', stroke: 'none' }}
                        contentStyle={tooltipStyle}
                        formatter={(v: unknown, name: unknown) => [
                          `${Number(v).toLocaleString('en-US')} ${currency}`,
                          name === 'revVal' ? 'داهات' : 'خەرجی',
                        ]}
                      />
                      <Bar dataKey="revVal" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={26} />
                      <Bar dataKey="expVal" fill="#DC2626" radius={[6, 6, 0, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  دابەشبوونی خەرجییەکان
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView('expenses-module')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  تۆمارکردنی خەرجی
                </button>
              </div>
              {profit.expenseBreakdown.length === 0 ? (
                <EmptyChartNotice />
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="w-[210px] h-[210px] shrink-0" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={210} initialDimension={{ width: 210, height: 210 }}>
                      <PieChart>
                        <Pie
                          data={profit.expenseBreakdown}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={62}
                          outerRadius={92}
                          paddingAngle={2}
                        >
                          {profit.expenseBreakdown.map((entry, idx) => (
                            <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => [moneyFmt(Number(v)), 'بڕ']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 w-full space-y-2.5">
                    {profit.expenseBreakdown.map((ex, idx) => (
                      <div key={ex.name} className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm text-[#1E293B] dark:text-[#E2E8F0]">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          {ex.name}
                        </span>
                        <span className="text-sm font-semibold font-num text-[#0F172A] dark:text-[#F4F4F5]">
                          {moneyFmt(ex.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                قازانجی ئەم ماوەیە بەراورد بە ماوەی پێشوو
              </h2>
              <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#A1A1AA]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#0D9488]" /> ئەم ماوەیە
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#D97706]" /> ماوەی پێشوو
                </span>
              </div>
            </div>
            <div className="h-[240px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240} initialDimension={{ width: 600, height: 240 }}>
                <LineChart
                  data={profit.comparisonSeries.map((p) => ({
                    ...p,
                    cur: Number(convertUsd(p.current, currency, state.exchangeRateIqd).toFixed(0)),
                    prev: Number(convertUsd(p.previous, currency, state.exchangeRateIqd).toFixed(0)),
                  }))}
                >
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: unknown, name: unknown) => [
                      `${Number(v).toLocaleString('en-US')} ${currency}`,
                      name === 'cur' ? 'ئەم ماوەیە' : 'ماوەی پێشوو',
                    ]}
                  />
                  <Line type="monotone" dataKey="cur" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="prev" stroke="#D97706" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

      {/* TAB 4: INVENTORY STATS (ئاماری کۆگا) */}
      {activeTab === 'inventory' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiSparkCard
              title="بەهای کۆگا بە تێچوو"
              value={moneyFmt(inventory.inventoryCostUsd, true)}
              comparison="کۆی بەهای کاڵاکانی ناو کۆگا"
              changePct={inventory.inventoryCostUsd > 0 ? 6.2 : 0}
              tone="indigo"
              sparkData={inventory.inventoryCostUsd > 0 ? [50, 52, 54, 53, 57, 60, 62, 61, 64, 66] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="بەهای کۆگا بە نرخی فرۆش"
              value={moneyFmt(inventory.inventorySellUsd, true)}
              comparison={`قازانجی چاوەڕوانکراو: ${moneyFmt(inventory.inventorySellUsd - inventory.inventoryCostUsd, true)}`}
              changePct={inventory.inventorySellUsd > 0 ? 8.9 : 0}
              tone="emerald"
              sparkData={inventory.inventorySellUsd > 0 ? [62, 65, 68, 67, 72, 76, 79, 78, 82, 85] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="بەهای کاڵای کڕدراو"
              value={moneyFmt(inventory.purchasedValueUsd, true)}
              comparison={`${inventory.lowStockProducts.length} کاڵا لە خوار ئاستی کەمترینن`}
              changePct={inventory.purchasedValueUsd > 0 ? 14.5 : 0}
              tone="teal"
              sparkData={inventory.purchasedValueUsd > 0 ? [30, 36, 33, 45, 42, 49, 52, 50, 58, 62] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="کاڵای خەسار بوو"
              value={moneyFmt(inventory.damagedLossUsd)}
              comparison="بەهای تێکچوو و ونبوو"
              changePct={inventory.damagedLossUsd > 0 ? -18.0 : 0}
              tone="rose"
              sparkData={inventory.damagedLossUsd > 0 ? [22, 18, 20, 15, 13, 14, 10, 12, 9, 8] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  کاڵای هاتوو بەراورد بە دەرچوو
                </h2>
                <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#059669]" /> هاتوو
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" /> دەرچوو
                  </span>
                </div>
              </div>
              <div className="h-[280px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={280} initialDimension={{ width: 480, height: 280 }}>
                  <BarChart data={inventory.movementSeries}>
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)', stroke: 'none' }}
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown, name: unknown) => [
                        `${Number(v).toLocaleString('en-US')} دانە`,
                        name === 'incoming' ? 'هاتوو' : 'دەرچوو',
                      ]}
                    />
                    <Bar dataKey="incoming" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={26} />
                    <Bar dataKey="outgoing" fill="#D97706" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  ئاگادارکردنەوەی کۆگا و کاڵا سەرەکییەکان
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView('products-module')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  بەڕێوەبردنی کۆگا
                </button>
              </div>
              <div className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
                {inventory.topStockProducts.slice(0, 6).map((p) => {
                  const isLow = p.stockQty <= p.minStockQty;
                  return (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                          {p.name}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          کۆدی <span className="font-num">{p.sku}</span> · کەمترین: {p.minStockQty} {p.unit}
                          {isLow ? ' · پێویستە دابین بکرێت' : ''}
                        </p>
                      </div>
                      <div className="text-left shrink-0">
                        <p className="text-sm font-bold font-num text-[#0F172A] dark:text-[#F4F4F5]">
                          {moneyFmt(p.stockQty * p.sellPrice)}
                        </p>
                        <p
                          className={`text-xs font-medium ${
                            isLow
                              ? 'text-[#DC2626] dark:text-[#F87171]'
                              : 'text-[#059669] dark:text-[#34D399]'
                          }`}
                        >
                          <span className="font-num">{p.stockQty}</span> {p.unit}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {expiringProducts.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  کاڵا نزیک لە بەسەرچوون (لە ٣٠ ڕۆژی داهاتوودا)
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView('products-module')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  بینینی هەموو کاڵاکان
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {expiringProducts.slice(0, 6).map(({ product, daysRemaining }) => (
                  <div
                    key={product.id}
                    className="rounded-xl bg-[#FFF7ED] dark:bg-[#262626] border border-[#FED7AA] dark:border-[#4A3520] p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                        {product.name}
                      </p>
                      <p className="text-xs font-num text-[#64748B] dark:text-[#A1A1AA]">
                        {product.expiryDate} · {product.stockQty} {product.unit}
                      </p>
                    </div>
                    <span className={`text-xs font-bold whitespace-nowrap ${daysRemaining <= 7 ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#EA580C] dark:text-[#FB923C]'}`}>
                      {daysRemaining <= 0 ? 'بەسەرچووە' : `${daysRemaining} ڕۆژ`}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* TAB 5: CUSTOMER ANALYTICS (شیکاری کڕیاران) */}
      {activeTab === 'customers' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiSparkCard
              title="کۆی کڕیاران"
              value={formatNumber(customers.totalCustomers)}
              comparison="کڕیارانی تۆمارکراوی چالاک"
              changePct={customers.totalCustomers > 0 ? 9.1 : 0}
              tone="indigo"
              sparkData={customers.totalCustomers > 0 ? [8, 9, 9, 10, 10, 11, 11, 12, 12, 12] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="کۆی قەرزی کڕیاران"
              value={moneyFmt(customers.totalDebtUsd, true)}
              comparison={`${customers.topDebtors.length} کڕیار قەرزیان لایە`}
              changePct={customers.totalDebtUsd > 0 ? -6.4 : 0}
              tone="rose"
              sparkData={customers.totalDebtUsd > 0 ? [55, 52, 54, 49, 47, 45, 48, 43, 42, 40] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="تێکڕای فرۆشی هەر کڕیارێک"
              value={moneyFmt(customers.avgSalesPerCustomerUsd, true)}
              comparison="کۆی گشتیی مامەڵەکان"
              changePct={customers.avgSalesPerCustomerUsd > 0 ? 13.2 : 0}
              tone="emerald"
              sparkData={customers.avgSalesPerCustomerUsd > 0 ? [14, 16, 15, 19, 21, 20, 24, 26, 25, 29] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
            <KpiSparkCard
              title="ڕێژەی کڕیاری دووبارە"
              value={`${customers.repeatCustomerPct.toFixed(1)}%`}
              comparison={`تێکڕا ${customers.avgInvoicesPerCustomer.toFixed(1)} پسوولە بۆ هەر کڕیارێک`}
              changePct={customers.repeatCustomerPct > 0 ? 5.7 : 0}
              tone="teal"
              sparkData={customers.repeatCustomerPct > 0 ? [65, 68, 70, 72, 74, 73, 76, 79, 82, 85] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {debtAging.map((bucket) => {
              const borderAccent =
                bucket.key === 'over60'
                  ? 'border-r-4 border-r-[#DC2626]'
                  : bucket.key === 'days31to60'
                    ? 'border-r-4 border-r-[#D97706]'
                    : 'border-r-4 border-r-[#059669]';
              const valueColor =
                bucket.key === 'over60'
                  ? 'text-[#DC2626] dark:text-[#F87171]'
                  : bucket.key === 'days31to60'
                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                    : 'text-[#059669] dark:text-[#34D399]';
              return (
                <div
                  key={bucket.key}
                  className={`rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-4 ${borderAccent}`}
                >
                  <p className="text-xs font-semibold text-[#64748B] dark:text-[#A1A1AA]">
                    تەمەنی قەرز: {bucket.label}
                  </p>
                  <p className={`mt-1 text-xl font-bold font-num ${valueColor}`}>
                    {moneyFmt(bucket.totalUsd, true)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A1A1AA]">
                    {bucket.count} کڕیار
                  </p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top Debtors */}
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  گەورەترین قەرزدارەکان
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView('debts-module')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  کۆکردنەوەی قەرز
                </button>
              </div>
              <div className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
                {customers.topDebtors.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#64748B]">هیچ قەرزێکی ماوە نییە</p>
                ) : (
                  customers.topDebtors.slice(0, 6).map((c, idx) => {
                    const share = customers.totalDebtUsd > 0 ? (c.debtUsd / customers.totalDebtUsd) * 100 : 0;
                    return (
                      <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[#FEF2F2] dark:bg-[#3B1D1D] text-xs font-bold font-num text-[#DC2626] dark:text-[#FCA5A5] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                              {c.name}
                            </p>
                            <p className="text-xs text-[#64748B] flex items-center gap-2 truncate">
                              <span>{c.city}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-num">
                                <Phone className="w-3 h-3" /> {c.phone}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="text-left shrink-0">
                          <p className="text-sm font-bold font-num text-[#DC2626] dark:text-[#F87171]">
                            {moneyFmt(c.debtUsd)}
                          </p>
                          <p className="text-xs text-[#64748B] font-num">{share.toFixed(1)}%</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Purchase Frequency */}
            <section className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5">
              <div className="mb-4">
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                  دووبارەبوونەوەی فرۆش بە کڕیار
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  دابەشبوونی کڕیاران بە پێی ژمارەی پسوولەکانیان
                </p>
              </div>
              <div className="h-[280px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={280} initialDimension={{ width: 480, height: 280 }}>
                  <BarChart data={customers.frequencyBuckets}>
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)', stroke: 'none' }}
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown) => [`${v} کڕیار`, 'ژمارە']}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={42}>
                      {customers.frequencyBuckets.map((entry, idx) => (
                        <Cell key={entry.label} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function EmptyChartNotice() {
  return (
    <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center text-sm text-[#64748B]">
      <p>هیچ داتایەک بۆ ئەم ماوەیە یان لقە نەدۆزرایەوە</p>
      <p className="text-xs text-[#94A3B8] mt-1">ماوەیەکی فراوانتر هەڵبژێرە یان پسوولەی نوێ زیاد بکە</p>
    </div>
  );
}
