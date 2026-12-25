import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ERP_STATE } from '../data/seedData';
import {
  buildErpBackupEnvelope,
  computeBranchComparison,
  computeCashFlowAnalytics,
  computeCustomerAnalytics,
  computeDebtAging,
  computeInventoryAnalytics,
  computeProfitAnalytics,
  computeSalesAnalytics,
  convertUsd,
  formatMoney,
  getExpiringProducts,
  isDateInRange,
  isValidErpBackup,
  normalizeErpState,
  parseErpBackupPayload,
} from './analytics';

test('convertUsd and formatMoney convert between USD and IQD accurately', () => {
  assert.equal(convertUsd(100, 'USD', 1500), 100);
  assert.equal(convertUsd(100, 'IQD', 1500), 150000);
  assert.equal(formatMoney(1250.5, 'USD', 1500), '$1,250.50');
  assert.equal(formatMoney(10, 'IQD', 1500), '15,000 IQD');
  assert.equal(formatMoney(-50, 'USD', 1500), '-$50.00');
});

test('isDateInRange handles today, week, month, year, and all filters', () => {
  assert.equal(isDateInRange('2026-12-22', 'today', '2026-12-22'), true);
  assert.equal(isDateInRange('2026-12-21', 'today', '2026-12-22'), false);
  assert.equal(isDateInRange('2026-12-16', 'week', '2026-12-22'), true);
  assert.equal(isDateInRange('2026-12-01', 'month', '2026-12-22'), true);
  assert.equal(isDateInRange('2026-11-30', 'month', '2026-12-22'), false);
  assert.equal(isDateInRange('2026-01-10', 'year', '2026-12-22'), true);
  assert.equal(isDateInRange('2024-05-01', 'all', '2026-12-22'), true);
});

test('computeSalesAnalytics excludes returns from sales total and tracks returns separately', () => {
  const allSales = computeSalesAnalytics(INITIAL_ERP_STATE.invoices, 'all', 'month');
  assert.ok(allSales.totalSalesUsd > 0);
  assert.ok(allSales.totalReturnsUsd > 0);
  assert.ok(allSales.totalDiscountsUsd > 0);
  assert.equal(allSales.invoiceCount, 13);

  const sulaymaniyah = computeSalesAnalytics(INITIAL_ERP_STATE.invoices, 'sulaymaniyah', 'month');
  assert.ok(sulaymaniyah.totalSalesUsd < allSales.totalSalesUsd);
});

test('computeProfitAnalytics calculates net profit and margin percentage', () => {
  const profit = computeProfitAnalytics(
    INITIAL_ERP_STATE.invoices,
    INITIAL_ERP_STATE.expenses,
    'all',
    'month',
  );
  assert.equal(
    Number((profit.grossProfitUsd - profit.expensesUsd).toFixed(2)),
    Number(profit.netProfitUsd.toFixed(2)),
  );
  assert.ok(profit.expenseBreakdown.length >= 4);
});

test('computeCashFlowAnalytics converts IQD safes into USD baseline', () => {
  const cash = computeCashFlowAnalytics(INITIAL_ERP_STATE, 'all', 'month');
  // sf1(28450.5) + sf2(46120) + sf3(18450000/1500 = 12300) + sf4(12840) = 99710.5
  assert.equal(Number(cash.totalSafeBalanceUsd.toFixed(2)), 99710.5);
  assert.equal(
    Number((cash.moneyInUsd - cash.moneyOutUsd).toFixed(2)),
    Number(cash.netCashFlowUsd.toFixed(2)),
  );
});

test('computeInventoryAnalytics flags low stock products accurately', () => {
  const inv = computeInventoryAnalytics(INITIAL_ERP_STATE.products, INITIAL_ERP_STATE.invoices, 'all');
  assert.ok(inv.inventorySellUsd > inv.inventoryCostUsd);
  assert.ok(inv.lowStockProducts.length >= 3);
});

test('computeCustomerAnalytics ranks debtors descending and counts frequency buckets', () => {
  const cust = computeCustomerAnalytics(INITIAL_ERP_STATE.customers, 'all');
  assert.equal(cust.totalCustomers, INITIAL_ERP_STATE.customers.length);
  assert.ok(cust.topDebtors[0].debtUsd >= cust.topDebtors[1].debtUsd);
  assert.equal(cust.topDebtors[0].name, 'دوکانی ڕزگار - باداوە');
  const bucketTotal = cust.frequencyBuckets.reduce((s, b) => s + b.count, 0);
  assert.equal(bucketTotal, cust.totalCustomers);
});

test('computeDebtAging partitions all active debtors into 0-30, 31-60, and +60 day buckets', () => {
  const aging = computeDebtAging(INITIAL_ERP_STATE.customers, 'all', '2026-12-22');
  assert.equal(aging.length, 3);
  const debtorCount = INITIAL_ERP_STATE.customers.filter((c) => c.debtUsd > 0).length;
  const bucketCount = aging.reduce((sum, b) => sum + b.count, 0);
  assert.equal(bucketCount, debtorCount);
  const totalDebt = INITIAL_ERP_STATE.customers.reduce((sum, c) => sum + c.debtUsd, 0);
  const agedDebt = aging.reduce((sum, b) => sum + b.totalUsd, 0);
  assert.equal(Number(agedDebt.toFixed(2)), Number(totalDebt.toFixed(2)));
});

test('getExpiringProducts returns products expiring within 30 days sorted ascending', () => {
  const expiring = getExpiringProducts(INITIAL_ERP_STATE.products, 'all', 30, '2026-12-22');
  assert.ok(expiring.length >= 1);
  assert.ok(expiring[0].daysRemaining <= 30);
  if (expiring.length >= 2) {
    assert.ok(expiring[0].daysRemaining <= expiring[1].daysRemaining);
  }
});

test('computeBranchComparison returns Sulaymaniyah, Erbil, and Duhok totals summing to all branches', () => {
  const rows = computeBranchComparison(INITIAL_ERP_STATE, 'month');
  assert.deepEqual(rows.map((r) => r.branchId), ['sulaymaniyah', 'erbil', 'duhok']);
  const allSales = computeSalesAnalytics(INITIAL_ERP_STATE.invoices, 'all', 'month');
  const sumBranchSales = rows.reduce((s, r) => s + r.salesUsd, 0);
  assert.equal(Number(sumBranchSales.toFixed(2)), Number(allSales.totalSalesUsd.toFixed(2)));
});

test('isValidErpBackup accepts valid state and rejects malformed payloads', () => {
  assert.equal(isValidErpBackup(INITIAL_ERP_STATE), true);
  assert.equal(isValidErpBackup(null), false);
  assert.equal(isValidErpBackup({}), false);
  assert.equal(isValidErpBackup({ ...INITIAL_ERP_STATE, exchangeRateIqd: 500 }), false);
  assert.equal(isValidErpBackup({ ...INITIAL_ERP_STATE, safes: [] }), false);
});

test('buildErpBackupEnvelope wraps state with metadata and accurate counts', () => {
  const envelope = buildErpBackupEnvelope(INITIAL_ERP_STATE);
  assert.equal(envelope.app, 'JUST');
  assert.equal(envelope.version, 1);
  assert.equal(typeof envelope.exportedAt, 'string');
  assert.ok(!Number.isNaN(Date.parse(envelope.exportedAt)));
  assert.deepEqual(envelope.counts, {
    invoices: INITIAL_ERP_STATE.invoices.length,
    products: INITIAL_ERP_STATE.products.length,
    customers: INITIAL_ERP_STATE.customers.length,
  });
  assert.equal(isValidErpBackup(envelope), true);
});

test('parseErpBackupPayload handles versioned envelopes, legacy JSON, and missing optional arrays', () => {
  const envelope = buildErpBackupEnvelope(INITIAL_ERP_STATE);
  const parsedEnv = parseErpBackupPayload(envelope, INITIAL_ERP_STATE);
  assert.ok(parsedEnv);
  assert.equal(parsedEnv.exportedAt, envelope.exportedAt);
  assert.equal(parsedEnv.state.invoices.length, INITIAL_ERP_STATE.invoices.length);

  const legacyPartial = {
    exchangeRateIqd: 1510,
    products: INITIAL_ERP_STATE.products,
    customers: INITIAL_ERP_STATE.customers,
    invoices: INITIAL_ERP_STATE.invoices,
    safes: INITIAL_ERP_STATE.safes,
    expenses: INITIAL_ERP_STATE.expenses,
  };
  const parsedLegacy = parseErpBackupPayload(legacyPartial, INITIAL_ERP_STATE);
  assert.ok(parsedLegacy);
  assert.equal(parsedLegacy.exportedAt, null);
  assert.equal(parsedLegacy.state.exchangeRateIqd, 1510);
  assert.equal(parsedLegacy.state.suppliers.length, INITIAL_ERP_STATE.suppliers.length);
  assert.equal(parsedLegacy.state.purchases.length, INITIAL_ERP_STATE.purchases.length);
  assert.equal(parsedLegacy.state.cashTransactions.length, INITIAL_ERP_STATE.cashTransactions.length);
  assert.equal(parsedLegacy.state.employees.length, INITIAL_ERP_STATE.employees.length);
  assert.equal(parsedLegacy.state.projects.length, INITIAL_ERP_STATE.projects.length);
  assert.equal(parsedLegacy.state.chatSessions.length, INITIAL_ERP_STATE.chatSessions.length);

  assert.equal(parseErpBackupPayload({ app: 'JUST', version: 1, data: {} }), null);
  assert.equal(parseErpBackupPayload({ ...legacyPartial, exchangeRateIqd: 5000 }), null);
});

test('normalizeErpState preserves valid data and repairs invalid or missing fields', () => {
  const repaired = normalizeErpState(
    {
      exchangeRateIqd: Number.NaN,
      companyName: '   ',
      safes: [],
      products: INITIAL_ERP_STATE.products.slice(0, 1),
    },
    INITIAL_ERP_STATE,
  );
  assert.equal(repaired.exchangeRateIqd, INITIAL_ERP_STATE.exchangeRateIqd);
  assert.equal(repaired.companyName, INITIAL_ERP_STATE.companyName);
  assert.equal(repaired.safes.length, INITIAL_ERP_STATE.safes.length);
  assert.equal(repaired.products.length, 1);
  assert.equal(repaired.customers.length, INITIAL_ERP_STATE.customers.length);
});

