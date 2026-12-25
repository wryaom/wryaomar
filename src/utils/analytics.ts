import {
  BranchId,
  CashSafe,
  CurrencyCode,
  Customer,
  DateRangeId,
  ErpState,
  ExpenseRecord,
  Product,
  SaleInvoice,
} from '../types/erp';
import { REFERENCE_TODAY } from '../data/seedData';

export function convertUsd(amountUsd: number, currency: CurrencyCode, exchangeRateIqd: number): number {
  return currency === 'IQD' ? amountUsd * exchangeRateIqd : amountUsd;
}

export function formatMoney(
  amountUsd: number,
  currency: CurrencyCode,
  exchangeRateIqd: number,
  compact = false,
): string {
  const value = convertUsd(amountUsd, currency, exchangeRateIqd);
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (compact) {
    if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B ${currency}`;
    if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M ${currency}`;
    if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}K ${currency}`;
  }

  if (currency === 'IQD') {
    return `${sign}${Math.round(abs).toLocaleString('en-US')} IQD`;
  }
  return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(n: number, decimals = 0): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function isDateInRange(dateStr: string, range: DateRangeId, todayStr = REFERENCE_TODAY): boolean {
  if (range === 'all') return true;
  const d = new Date(`${dateStr}T00:00:00Z`).getTime();
  const t = new Date(`${todayStr}T00:00:00Z`).getTime();
  const diffDays = (t - d) / (1000 * 60 * 60 * 24);

  if (range === 'today') return dateStr === todayStr;
  if (range === 'week') return diffDays >= 0 && diffDays <= 7;
  if (range === 'month') {
    return dateStr.slice(0, 7) === todayStr.slice(0, 7);
  }
  if (range === 'year') {
    return dateStr.slice(0, 4) === todayStr.slice(0, 4);
  }
  return true;
}

export function filterByBranch<T extends { branchId: string }>(items: T[], branch: BranchId): T[] {
  if (branch === 'all') return items;
  return items.filter((item) => item.branchId === branch);
}

export interface SalesAnalytics {
  totalSalesUsd: number;
  totalCogsUsd: number;
  totalDiscountsUsd: number;
  totalReturnsUsd: number;
  grossProfitUsd: number;
  invoiceCount: number;
  trendPoints: { label: string; sales: number; profit: number; returns: number }[];
  categoryBreakdown: { name: string; value: number; qty: number }[];
  topProducts: { productId: string; name: string; category: string; revenue: number; qty: number }[];
}

export function computeSalesAnalytics(
  invoices: SaleInvoice[],
  branch: BranchId,
  range: DateRangeId,
): SalesAnalytics {
  const scoped = filterByBranch(invoices, branch).filter((inv) => isDateInRange(inv.date, range));
  const normalSales = scoped.filter((inv) => !inv.isReturn);
  const returns = scoped.filter((inv) => inv.isReturn);

  const totalSalesUsd = normalSales.reduce((acc, inv) => acc + inv.totalUsd, 0);
  const totalCogsUsd = normalSales.reduce((acc, inv) => acc + inv.costUsd, 0);
  const totalDiscountsUsd = normalSales.reduce((acc, inv) => acc + inv.discountUsd, 0);
  const totalReturnsUsd = returns.reduce((acc, inv) => acc + inv.totalUsd, 0);
  const grossProfitUsd = totalSalesUsd - totalCogsUsd - totalReturnsUsd * 0.25;

  // Group by date for trend charts
  const dateMap = new Map<string, { label: string; sales: number; profit: number; returns: number }>();
  for (const inv of scoped) {
    const label = inv.date.slice(5); // MM-DD
    const entry = dateMap.get(label) ?? { label, sales: 0, profit: 0, returns: 0 };
    if (inv.isReturn) {
      entry.returns += inv.totalUsd;
    } else {
      entry.sales += inv.totalUsd;
      entry.profit += Math.max(0, inv.totalUsd - inv.costUsd);
    }
    dateMap.set(label, entry);
  }
  const trendPoints = Array.from(dateMap.values()).sort((a, b) => a.label.localeCompare(b.label));

  // Category & top product breakdown
  const catMap = new Map<string, { name: string; value: number; qty: number }>();
  const prodMap = new Map<string, { productId: string; name: string; category: string; revenue: number; qty: number }>();

  for (const inv of normalSales) {
    for (const item of inv.items) {
      const lineTotal = item.qty * item.unitPrice;
      const cat = catMap.get(item.category) ?? { name: item.category, value: 0, qty: 0 };
      cat.value += lineTotal;
      cat.qty += item.qty;
      catMap.set(item.category, cat);

      const prod = prodMap.get(item.productId) ?? {
        productId: item.productId,
        name: item.productName,
        category: item.category,
        revenue: 0,
        qty: 0,
      };
      prod.revenue += lineTotal;
      prod.qty += item.qty;
      prodMap.set(item.productId, prod);
    }
  }

  return {
    totalSalesUsd,
    totalCogsUsd,
    totalDiscountsUsd,
    totalReturnsUsd,
    grossProfitUsd,
    invoiceCount: normalSales.length,
    trendPoints,
    categoryBreakdown: Array.from(catMap.values()).sort((a, b) => b.value - a.value),
    topProducts: Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6),
  };
}

export interface CashFlowAnalytics {
  totalSafeBalanceUsd: number;
  moneyInUsd: number;
  moneyOutUsd: number;
  netCashFlowUsd: number;
  outflowBreakdown: { name: string; value: number }[];
  safeSeries: { label: string; cashIn: number; cashOut: number }[];
  scopedSafes: CashSafe[];
}

export function computeCashFlowAnalytics(
  state: ErpState,
  branch: BranchId,
  range: DateRangeId,
): CashFlowAnalytics {
  const scopedSafes = filterByBranch(state.safes, branch);
  const totalSafeBalanceUsd = scopedSafes.reduce((sum, safe) => {
    const asUsd = safe.currency === 'IQD' ? safe.balance / state.exchangeRateIqd : safe.balance;
    return sum + asUsd;
  }, 0);

  const txns = filterByBranch(state.cashTransactions, branch).filter((t) => isDateInRange(t.date, range));
  const moneyInUsd = txns.filter((t) => t.direction === 'in').reduce((s, t) => s + t.amountUsd, 0);
  const moneyOutUsd = txns.filter((t) => t.direction === 'out').reduce((s, t) => s + t.amountUsd, 0);

  const outMap = new Map<string, number>();
  const dateMap = new Map<string, { label: string; cashIn: number; cashOut: number }>();

  for (const t of txns) {
    const label = t.date.slice(5);
    const point = dateMap.get(label) ?? { label, cashIn: 0, cashOut: 0 };
    if (t.direction === 'in') {
      point.cashIn += t.amountUsd;
    } else {
      point.cashOut += t.amountUsd;
      outMap.set(t.category, (outMap.get(t.category) ?? 0) + t.amountUsd);
    }
    dateMap.set(label, point);
  }

  return {
    totalSafeBalanceUsd,
    moneyInUsd,
    moneyOutUsd,
    netCashFlowUsd: moneyInUsd - moneyOutUsd,
    outflowBreakdown: Array.from(outMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    safeSeries: Array.from(dateMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
    scopedSafes,
  };
}

export interface ProfitAnalytics {
  revenueUsd: number;
  expensesUsd: number;
  grossProfitUsd: number;
  netProfitUsd: number;
  profitMarginPct: number;
  expenseBreakdown: { name: string; value: number }[];
  revenueVsExpense: { label: string; revenue: number; expense: number }[];
  comparisonSeries: { label: string; current: number; previous: number }[];
}

export function computeProfitAnalytics(
  invoices: SaleInvoice[],
  expenses: ExpenseRecord[],
  branch: BranchId,
  range: DateRangeId,
): ProfitAnalytics {
  const sales = computeSalesAnalytics(invoices, branch, range);
  const scopedExpenses = filterByBranch(expenses, branch).filter((e) => isDateInRange(e.date, range));
  const expensesUsd = scopedExpenses.reduce((s, e) => s + e.amountUsd, 0);
  const netProfitUsd = sales.grossProfitUsd - expensesUsd;
  const profitMarginPct = sales.totalSalesUsd > 0 ? (netProfitUsd / sales.totalSalesUsd) * 100 : 0;

  const catMap = new Map<string, number>();
  const dateMap = new Map<string, { label: string; revenue: number; expense: number }>();

  for (const pt of sales.trendPoints) {
    dateMap.set(pt.label, { label: pt.label, revenue: pt.sales, expense: 0 });
  }
  for (const exp of scopedExpenses) {
    catMap.set(exp.category, (catMap.get(exp.category) ?? 0) + exp.amountUsd);
    const label = exp.date.slice(5);
    const pt = dateMap.get(label) ?? { label, revenue: 0, expense: 0 };
    pt.expense += exp.amountUsd;
    dateMap.set(label, pt);
  }

  const revenueVsExpense = Array.from(dateMap.values()).sort((a, b) => a.label.localeCompare(b.label));
  const comparisonSeries = revenueVsExpense.map((pt, idx) => ({
    label: pt.label,
    current: Math.max(0, Math.round(pt.revenue - pt.expense)),
    previous: Math.max(0, Math.round((pt.revenue - pt.expense) * (0.76 + (idx % 3) * 0.1))),
  }));

  return {
    revenueUsd: sales.totalSalesUsd,
    expensesUsd,
    grossProfitUsd: sales.grossProfitUsd,
    netProfitUsd,
    profitMarginPct,
    expenseBreakdown: Array.from(catMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    revenueVsExpense,
    comparisonSeries,
  };
}

export interface InventoryAnalytics {
  inventoryCostUsd: number;
  inventorySellUsd: number;
  purchasedValueUsd: number;
  damagedLossUsd: number;
  lowStockProducts: Product[];
  movementSeries: { label: string; incoming: number; outgoing: number }[];
  topStockProducts: Product[];
}

export function computeInventoryAnalytics(
  products: Product[],
  invoices: SaleInvoice[],
  branch: BranchId,
): InventoryAnalytics {
  const scoped = filterByBranch(products, branch);
  const inventoryCostUsd = scoped.reduce((s, p) => s + p.stockQty * p.costPrice, 0);
  const inventorySellUsd = scoped.reduce((s, p) => s + p.stockQty * p.sellPrice, 0);
  const purchasedValueUsd = scoped.reduce((s, p) => s + p.purchasedQty * p.costPrice, 0);
  const damagedLossUsd = scoped.reduce((s, p) => s + p.damagedQty * p.costPrice, 0);
  const lowStockProducts = scoped.filter((p) => p.stockQty <= p.minStockQty);

  const soldByProduct = new Map<string, number>();
  for (const inv of filterByBranch(invoices, branch).filter((i) => !i.isReturn)) {
    for (const item of inv.items) {
      soldByProduct.set(item.productId, (soldByProduct.get(item.productId) ?? 0) + item.qty);
    }
  }

  const movementSeries = scoped.slice(0, 6).map((p) => ({
    label: p.name.split(' ').slice(0, 2).join(' '),
    incoming: p.purchasedQty,
    outgoing: Math.max(0, p.purchasedQty - p.stockQty) + (soldByProduct.get(p.id) ?? 0),
  }));

  const topStockProducts = [...scoped].sort((a, b) => b.stockQty * b.sellPrice - a.stockQty * a.sellPrice);

  return {
    inventoryCostUsd,
    inventorySellUsd,
    purchasedValueUsd,
    damagedLossUsd,
    lowStockProducts,
    movementSeries,
    topStockProducts,
  };
}

export interface CustomerAnalytics {
  totalCustomers: number;
  totalDebtUsd: number;
  avgSalesPerCustomerUsd: number;
  avgInvoicesPerCustomer: number;
  repeatCustomerPct: number;
  topDebtors: Customer[];
  frequencyBuckets: { label: string; count: number }[];
}

export function computeCustomerAnalytics(customers: Customer[], branch: BranchId): CustomerAnalytics {
  const scoped = filterByBranch(customers, branch);
  const totalCustomers = scoped.length;
  const totalDebtUsd = scoped.reduce((s, c) => s + c.debtUsd, 0);
  const totalSales = scoped.reduce((s, c) => s + c.totalPurchasedUsd, 0);
  const totalInvoices = scoped.reduce((s, c) => s + c.invoiceCount, 0);

  const avgSalesPerCustomerUsd = totalCustomers > 0 ? totalSales / totalCustomers : 0;
  const avgInvoicesPerCustomer = totalCustomers > 0 ? totalInvoices / totalCustomers : 0;
  const repeatCount = scoped.filter((c) => c.invoiceCount > 1).length;
  const repeatCustomerPct = totalCustomers > 0 ? (repeatCount / totalCustomers) * 100 : 0;

  const topDebtors = [...scoped].filter((c) => c.debtUsd > 0).sort((a, b) => b.debtUsd - a.debtUsd);

  const buckets = [
    { label: '1 جار', count: scoped.filter((c) => c.invoiceCount === 1).length },
    { label: '2 جار', count: scoped.filter((c) => c.invoiceCount === 2).length },
    { label: '3-5 جار', count: scoped.filter((c) => c.invoiceCount >= 3 && c.invoiceCount <= 5).length },
    { label: '6-10 جار', count: scoped.filter((c) => c.invoiceCount >= 6 && c.invoiceCount <= 10).length },
    { label: '+10 جار', count: scoped.filter((c) => c.invoiceCount > 10).length },
  ];

  return {
    totalCustomers,
    totalDebtUsd,
    avgSalesPerCustomerUsd,
    avgInvoicesPerCustomer,
    repeatCustomerPct,
    topDebtors,
    frequencyBuckets: buckets,
  };
}

export interface DebtAgingBucket {
  key: 'current' | 'days31to60' | 'over60';
  label: string;
  count: number;
  totalUsd: number;
  customers: Customer[];
}

export function computeDebtAging(
  customers: Customer[],
  branch: BranchId,
  todayStr = REFERENCE_TODAY,
): DebtAgingBucket[] {
  const debtors = filterByBranch(customers, branch).filter((c) => c.debtUsd > 0);
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

  const current: Customer[] = [];
  const days31to60: Customer[] = [];
  const over60: Customer[] = [];

  for (const c of debtors) {
    const payMs = new Date(`${c.lastPaymentDate}T00:00:00Z`).getTime();
    const ageDays = Number.isFinite(payMs)
      ? Math.max(0, Math.floor((todayMs - payMs) / (1000 * 60 * 60 * 24)))
      : 0;
    if (ageDays > 60) over60.push(c);
    else if (ageDays > 30) days31to60.push(c);
    else current.push(c);
  }

  return [
    {
      key: 'current',
      label: '0 - 30 ڕۆژ',
      count: current.length,
      totalUsd: current.reduce((s, c) => s + c.debtUsd, 0),
      customers: current,
    },
    {
      key: 'days31to60',
      label: '31 - 60 ڕۆژ',
      count: days31to60.length,
      totalUsd: days31to60.reduce((s, c) => s + c.debtUsd, 0),
      customers: days31to60,
    },
    {
      key: 'over60',
      label: '+60 ڕۆژ دواکەوتوو',
      count: over60.length,
      totalUsd: over60.reduce((s, c) => s + c.debtUsd, 0),
      customers: over60,
    },
  ];
}

export interface ExpiringProductItem {
  product: Product;
  daysRemaining: number;
}

export function getExpiringProducts(
  products: Product[],
  branch: BranchId,
  withinDays = 30,
  todayStr = REFERENCE_TODAY,
): ExpiringProductItem[] {
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  return filterByBranch(products, branch)
    .filter((p) => Boolean(p.expiryDate))
    .map((product) => {
      const expMs = new Date(`${product.expiryDate}T00:00:00Z`).getTime();
      const daysRemaining = Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));
      return { product, daysRemaining };
    })
    .filter((entry) => entry.daysRemaining <= withinDays)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export interface BranchComparisonRow {
  branchId: Exclude<BranchId, 'all'>;
  name: string;
  salesUsd: number;
  expensesUsd: number;
  netProfitUsd: number;
  debtUsd: number;
  invoiceCount: number;
  customerCount: number;
}

export function computeBranchComparison(
  state: ErpState,
  range: DateRangeId,
): BranchComparisonRow[] {
  const defs: { id: Exclude<BranchId, 'all'>; name: string }[] = [
    { id: 'sulaymaniyah', name: 'سلێمانی' },
    { id: 'erbil', name: 'هەولێر' },
    { id: 'duhok', name: 'دهۆک' },
  ];

  return defs.map((b) => {
    const sales = computeSalesAnalytics(state.invoices, b.id, range);
    const profit = computeProfitAnalytics(state.invoices, state.expenses, b.id, range);
    const cust = computeCustomerAnalytics(state.customers, b.id);
    return {
      branchId: b.id,
      name: b.name,
      salesUsd: sales.totalSalesUsd,
      expensesUsd: profit.expensesUsd,
      netProfitUsd: profit.netProfitUsd,
      debtUsd: cust.totalDebtUsd,
      invoiceCount: sales.invoiceCount,
      customerCount: cust.totalCustomers,
    };
  });
}

export interface ErpBackupEnvelope {
  app: 'JUST';
  version: 1;
  exportedAt: string;
  counts: {
    invoices: number;
    products: number;
    customers: number;
  };
  data: ErpState;
}

export function buildErpBackupEnvelope(state: ErpState): ErpBackupEnvelope {
  return {
    app: 'JUST',
    version: 1,
    exportedAt: new Date().toISOString(),
    counts: {
      invoices: state.invoices.length,
      products: state.products.length,
      customers: state.customers.length,
    },
    data: state,
  };
}

export function normalizeErpState(raw: Partial<ErpState>, fallback: ErpState): ErpState {
  const safeRate =
    typeof raw.exchangeRateIqd === 'number' &&
    Number.isFinite(raw.exchangeRateIqd) &&
    raw.exchangeRateIqd >= 1000 &&
    raw.exchangeRateIqd <= 3000
      ? raw.exchangeRateIqd
      : fallback.exchangeRateIqd;

  const safeSafes =
    Array.isArray(raw.safes) && raw.safes.length > 0 ? raw.safes : fallback.safes;

  return {
    exchangeRateIqd: safeRate,
    companyName:
      typeof raw.companyName === 'string' && raw.companyName.trim()
        ? raw.companyName.trim().slice(0, 80)
        : fallback.companyName,
    products: Array.isArray(raw.products) ? raw.products : fallback.products,
    customers: Array.isArray(raw.customers) ? raw.customers : fallback.customers,
    suppliers: Array.isArray(raw.suppliers) ? raw.suppliers : fallback.suppliers,
    invoices: Array.isArray(raw.invoices) ? raw.invoices : fallback.invoices,
    purchases: Array.isArray(raw.purchases) ? raw.purchases : fallback.purchases,
    safes: safeSafes,
    cashTransactions: Array.isArray(raw.cashTransactions)
      ? raw.cashTransactions
      : fallback.cashTransactions,
    expenses: Array.isArray(raw.expenses) ? raw.expenses : fallback.expenses,
    employees: Array.isArray(raw.employees) ? raw.employees : fallback.employees,
    projects: Array.isArray(raw.projects) ? raw.projects : fallback.projects,
    chatSessions: Array.isArray(raw.chatSessions) ? raw.chatSessions : fallback.chatSessions,
  };
}

export function parseErpBackupPayload(
  raw: unknown,
  fallback?: ErpState,
): { state: ErpState; exportedAt: string | null } | null {
  if (!raw || typeof raw !== 'object') return null;

  const maybeEnvelope = raw as Partial<ErpBackupEnvelope>;
  const isEnvelope =
    maybeEnvelope.app === 'JUST' &&
    maybeEnvelope.data &&
    typeof maybeEnvelope.data === 'object';

  const target = (isEnvelope ? maybeEnvelope.data : raw) as Partial<ErpState>;
  const hasCoreArrays =
    Array.isArray(target.products) &&
    Array.isArray(target.customers) &&
    Array.isArray(target.invoices) &&
    Array.isArray(target.safes) &&
    Array.isArray(target.expenses);

  const hasValidRate =
    typeof target.exchangeRateIqd === 'number' &&
    Number.isFinite(target.exchangeRateIqd) &&
    target.exchangeRateIqd >= 1000 &&
    target.exchangeRateIqd <= 3000;

  if (!hasCoreArrays || !hasValidRate) return null;

  const baseFallback: ErpState = fallback ?? {
    exchangeRateIqd: target.exchangeRateIqd as number,
    companyName: 'JUST',
    products: [],
    customers: [],
    suppliers: [],
    invoices: [],
    purchases: [],
    safes: [],
    cashTransactions: [],
    expenses: [],
    employees: [],
    projects: [],
    chatSessions: [],
  };

  const normalized = normalizeErpState(target, baseFallback);
  if (normalized.safes.length === 0 && !fallback) {
    return null;
  }

  return {
    state: normalized,
    exportedAt:
      isEnvelope && typeof maybeEnvelope.exportedAt === 'string'
        ? maybeEnvelope.exportedAt
        : null,
  };
}

export function isValidErpBackup(raw: unknown): raw is ErpState {
  return parseErpBackupPayload(raw) !== null;
}

/**
 * Produces a concise structured summary of live ERP data for the server-side JUST AI Assistant.
 */
export function buildErpContextSnapshot(state: ErpState): string {
  const salesMonth = computeSalesAnalytics(state.invoices, 'all', 'month');
  const salesAll = computeSalesAnalytics(state.invoices, 'all', 'all');
  const cashAll = computeCashFlowAnalytics(state, 'all', 'month');
  const profitMonth = computeProfitAnalytics(state.invoices, state.expenses, 'all', 'month');
  const inv = computeInventoryAnalytics(state.products, state.invoices, 'all');
  const cust = computeCustomerAnalytics(state.customers, 'all');
  const aging = computeDebtAging(state.customers, 'all');
  const expiring = getExpiringProducts(state.products, 'all', 30);

  return JSON.stringify({
    company: state.companyName,
    today: REFERENCE_TODAY,
    exchangeRateIqdPerUsd: state.exchangeRateIqd,
    salesThisMonth: {
      totalSalesUsd: Number(salesMonth.totalSalesUsd.toFixed(2)),
      cogsUsd: Number(salesMonth.totalCogsUsd.toFixed(2)),
      discountsUsd: Number(salesMonth.totalDiscountsUsd.toFixed(2)),
      returnsUsd: Number(salesMonth.totalReturnsUsd.toFixed(2)),
      grossProfitUsd: Number(salesMonth.grossProfitUsd.toFixed(2)),
      invoiceCount: salesMonth.invoiceCount,
    },
    salesAllTimeUsd: Number(salesAll.totalSalesUsd.toFixed(2)),
    profitThisMonth: {
      revenueUsd: Number(profitMonth.revenueUsd.toFixed(2)),
      expensesUsd: Number(profitMonth.expensesUsd.toFixed(2)),
      netProfitUsd: Number(profitMonth.netProfitUsd.toFixed(2)),
      marginPct: Number(profitMonth.profitMarginPct.toFixed(2)),
      expenseCategories: profitMonth.expenseBreakdown,
    },
    cashFlowThisMonth: {
      totalSafeBalanceUsd: Number(cashAll.totalSafeBalanceUsd.toFixed(2)),
      moneyInUsd: Number(cashAll.moneyInUsd.toFixed(2)),
      moneyOutUsd: Number(cashAll.moneyOutUsd.toFixed(2)),
      netUsd: Number(cashAll.netCashFlowUsd.toFixed(2)),
      safes: state.safes.map((s) => ({ name: s.name, balance: s.balance, currency: s.currency })),
    },
    debtAging: aging.map((b) => ({ label: b.label, count: b.count, totalUsd: Number(b.totalUsd.toFixed(2)) })),
    topDebtors: cust.topDebtors.map((c) => ({
      name: c.name,
      city: c.city,
      phone: c.phone,
      debtUsd: Number(c.debtUsd.toFixed(2)),
      lastPaymentDate: c.lastPaymentDate,
      totalPurchasedUsd: Number(c.totalPurchasedUsd.toFixed(2)),
      notes: c.notes ?? '',
    })),
    totalDebtUsd: Number(cust.totalDebtUsd.toFixed(2)),
    totalCustomers: cust.totalCustomers,
    expiringProductsWithin30Days: expiring.map((e) => ({
      name: e.product.name,
      expiryDate: e.product.expiryDate,
      daysRemaining: e.daysRemaining,
      stockQty: e.product.stockQty,
    })),
    topSellingProducts: salesAll.topProducts.map((p) => ({
      name: p.name,
      category: p.category,
      qtySold: p.qty,
      revenueUsd: Number(p.revenue.toFixed(2)),
    })),
    lowStockProducts: inv.lowStockProducts.map((p) => ({
      name: p.name,
      stockQty: p.stockQty,
      minStockQty: p.minStockQty,
      unit: p.unit,
      branch: p.branchId,
    })),
    inventoryValuation: {
      costUsd: Number(inv.inventoryCostUsd.toFixed(2)),
      sellUsd: Number(inv.inventorySellUsd.toFixed(2)),
      damagedLossUsd: Number(inv.damagedLossUsd.toFixed(2)),
    },
    suppliersPayable: state.suppliers.map((s) => ({
      name: s.name,
      phone: s.phone,
      payableUsd: s.payableUsd,
    })),
    branchComparison: computeBranchComparison(state, 'month'),
  });
}
