import { useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppViewId,
  BranchId,
  CurrencyCode,
  Customer,
  ErpState,
  ExpenseRecord,
  Product,
  PurchaseOrder,
  SaleInvoice,
  UserRole,
} from '../types/erp';
import { BRANCHES, REFERENCE_TODAY } from '../data/seedData';
import {
  buildErpBackupEnvelope,
  computeDebtAging,
  formatMoney,
  formatNumber,
  parseErpBackupPayload,
} from '../utils/analytics';
import { normalizeIraqPhone } from './InvoicePrintModal';
import { BackupHistoryPanel } from './BackupHistoryPanel';
import { BackupHistoryState, BackupSnapshot } from '../utils/backupHistory';

type OperationalView = Exclude<
  AppViewId,
  'dashboard' | 'ai' | 'pos-module' | 'branches-module'
>;

interface OperationalModulesProps {
  view: OperationalView;
  state: ErpState;
  branch: BranchId;
  currency: CurrencyCode;
  role: UserRole;
  onUpdateState: (updater: (prev: ErpState) => ErpState) => void;
  onResetDemoData: () => void;
  onPrintInvoice: (invoice: SaleInvoice) => void;
  onOpenPos: () => void;
  onBack: () => void;
  backupHistory: BackupHistoryState;
  onCreateSnapshot: (note: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onReturnToLatest: () => void;
  onTogglePinSnapshot: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onRestoreJsonState: (nextState: ErpState, fileName: string) => void;
}

const VIEW_TITLES: Record<OperationalView, string> = {
  'sales-module': 'بەڕێوەبردنی فرۆشتن و پسوولەکان',
  'returns-module': 'گەڕانەوەی فرۆش',
  'purchases-module': 'کڕین و داواکاریی دابینکەران',
  'products-module': 'کۆگا و کاڵاکان',
  'customers-module': 'کڕیاران (CRM)',
  'suppliers-module': 'دابینکەران',
  'cashbox-module': 'قاسە و بانک و جوڵەی پارە',
  'expenses-module': 'خەرجییەکان',
  'debts-module': 'قەرزی کڕیاران و کۆکردنەوە',
  'employees-module': 'کارمەندان و مووچە',
  'projects-module': 'پڕۆژەکان',
  'reports-module': 'ڕاپۆرتەکان و هەناردن',
  'settings-module': 'ڕێکخستنەکانی سیستەمی JUST',
};

function getExpiryDaysRemaining(expiryDate?: string): number | null {
  if (!expiryDate) return null;
  const todayMs = new Date(`${REFERENCE_TODAY}T00:00:00Z`).getTime();
  const expMs = new Date(`${expiryDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(expMs)) return null;
  return Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));
}

export function OperationalModules({
  view,
  state,
  branch,
  currency,
  role,
  onUpdateState,
  onResetDemoData,
  onPrintInvoice,
  onOpenPos,
  onBack,
  backupHistory,
  onCreateSnapshot,
  onRestoreSnapshot,
  onReturnToLatest,
  onTogglePinSnapshot,
  onDeleteSnapshot,
  onRestoreJsonState,
}: OperationalModulesProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  // Add Sale form state
  const [saleCustomerId, setSaleCustomerId] = useState(state.customers[0]?.id ?? '');
  const [saleProductId, setSaleProductId] = useState(state.products[0]?.id ?? '');
  const [saleQty, setSaleQty] = useState(1);
  const [saleDiscount, setSaleDiscount] = useState(0);
  const [salePaid, setSalePaid] = useState(0);

  // Add Return form state
  const [retCustomerId, setRetCustomerId] = useState(state.customers[0]?.id ?? '');
  const [retProductId, setRetProductId] = useState(state.products[0]?.id ?? '');
  const [retQty, setRetQty] = useState(1);

  // Add Purchase form state
  const [poSupplierId, setPoSupplierId] = useState(state.suppliers[0]?.id ?? '');
  const [poProductId, setPoProductId] = useState(state.products[0]?.id ?? '');
  const [poQty, setPoQty] = useState(10);
  const [poUnitCost, setPoUnitCost] = useState<string>('');

  // Add Product form state
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('خواردنە و وشکە');
  const [prodUnit, setProdUnit] = useState('دانە');
  const [prodCost, setProdCost] = useState(0);
  const [prodSell, setProdSell] = useState(0);
  const [prodStock, setProdStock] = useState(50);
  const [prodExpiry, setProdExpiry] = useState('');

  // Add Customer form state
  const [custName, setCustName] = useState('');
  const [custCity, setCustCity] = useState('سلێمانی');
  const [custPhone, setCustPhone] = useState('');
  const [custDebt, setCustDebt] = useState(0);

  // Add Expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseRecord['category']>('خەرجی گشتی');
  const [expAmount, setExpAmount] = useState(0);

  // Debt collection modal
  const [collectTarget, setCollectTarget] = useState<Customer | null>(null);
  const [collectAmount, setCollectAmount] = useState(0);

  // Settings rate & backup feedback
  const [rateDraft, setRateDraft] = useState(String(state.exchangeRateIqd));
  const [savedMsg, setSavedMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');
  const [backupErr, setBackupErr] = useState('');
  const [pendingRestore, setPendingRestore] = useState<{
    state: ErpState;
    exportedAt: string | null;
    fileName: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setRateDraft(String(state.exchangeRateIqd));
  }, [state.exchangeRateIqd]);

  useEffect(() => {
    setModalOpen(false);
    setCollectTarget(null);
  }, [view]);

  useEffect(() => {
    if (!modalOpen && !collectTarget) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      window.history.pushState({ justModuleModal: true }, '');
    } catch {
      // Ignore restricted history environments
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (collectTarget) setCollectTarget(null);
        else if (modalOpen) setModalOpen(false);
      }
    }
    function onPopState() {
      if (collectTarget) setCollectTarget(null);
      else if (modalOpen) setModalOpen(false);
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPopState);
    };
  }, [modalOpen, collectTarget]);

  const moneyFmt = (usd: number) => formatMoney(usd, currency, state.exchangeRateIqd);
  const targetBranch: Exclude<BranchId, 'all'> = branch === 'all' ? 'sulaymaniyah' : branch;
  const q = search.trim().toLowerCase();

  const filteredInvoices = useMemo(() => {
    const isRet = view === 'returns-module';
    return state.invoices
      .filter((inv) => Boolean(inv.isReturn) === isRet)
      .filter((inv) => branch === 'all' || inv.branchId === branch)
      .filter(
        (inv) =>
          !q ||
          inv.invoiceNo.toLowerCase().includes(q) ||
          inv.customerName.toLowerCase().includes(q),
      );
  }, [state.invoices, view, branch, q]);

  const filteredProducts = useMemo(
    () =>
      state.products
        .filter((p) => branch === 'all' || p.branchId === branch)
        .filter(
          (p) =>
            !q ||
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q),
        ),
    [state.products, branch, q],
  );

  const filteredCustomers = useMemo(
    () =>
      state.customers
        .filter((c) => branch === 'all' || c.branchId === branch)
        .filter((c) => (view === 'debts-module' ? c.debtUsd > 0 : true))
        .filter(
          (c) =>
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.city.toLowerCase().includes(q),
        )
        .sort((a, b) => (view === 'debts-module' ? b.debtUsd - a.debtUsd : 0)),
    [state.customers, branch, view, q],
  );

  const filteredExpenses = useMemo(
    () =>
      state.expenses
        .filter((e) => branch === 'all' || e.branchId === branch)
        .filter(
          (e) =>
            !q ||
            e.title.toLowerCase().includes(q) ||
            e.category.toLowerCase().includes(q),
        ),
    [state.expenses, branch, q],
  );

  const debtAgingBuckets = useMemo(
    () => computeDebtAging(state.customers, branch),
    [state.customers, branch],
  );

  function buildDebtReminderUrl(c: Customer): string {
    const text = [
      `سڵاو ${c.name}،`,
      `بیرخستنەوەیەکی دۆستانە لە لایەن کۆمپانیای JUST سەبارەت بە قەرزی ماوە:`,
      `بڕی قەرز: $${c.debtUsd.toFixed(2)} (${Math.round(c.debtUsd * state.exchangeRateIqd).toLocaleString('en-US')} IQD)`,
      `دوایین پارەدان: ${c.lastPaymentDate}`,
      `سوپاس بۆ هاوکاریتان.`,
    ].join('\n');
    return `https://wa.me/${normalizeIraqPhone(c.phone)}?text=${encodeURIComponent(text)}`;
  }

  function handleAddSale(e: React.FormEvent) {
    e.preventDefault();
    const customer = state.customers.find((c) => c.id === saleCustomerId);
    const product = state.products.find((p) => p.id === saleProductId);
    if (!customer || !product || saleQty <= 0) return;

    const subtotal = product.sellPrice * saleQty;
    const discount = Math.max(0, Math.min(saleDiscount, subtotal));
    const total = subtotal - discount;
    const paid = Math.max(0, Math.min(salePaid, total));
    const cost = product.costPrice * saleQty;
    const newInv: SaleInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNo: `JST-${Math.floor(1000 + Math.random() * 9000)}`,
      date: REFERENCE_TODAY,
      branchId: targetBranch,
      customerId: customer.id,
      customerName: customer.name,
      items: [
        {
          productId: product.id,
          productName: product.name,
          category: product.category,
          qty: saleQty,
          unitPrice: product.sellPrice,
          unitCost: product.costPrice,
        },
      ],
      subtotalUsd: subtotal,
      discountUsd: discount,
      totalUsd: total,
      costUsd: cost,
      paidUsd: paid,
      status: paid >= total ? 'paid' : paid > 0 ? 'partial' : 'credit',
    };

    const debtAdded = total - paid;
    onUpdateState((prev) => ({
      ...prev,
      invoices: [newInv, ...prev.invoices],
      products: prev.products.map((p) =>
        p.id === product.id ? { ...p, stockQty: Math.max(0, p.stockQty - saleQty) } : p,
      ),
      customers: prev.customers.map((c) =>
        c.id === customer.id
          ? {
              ...c,
              debtUsd: c.debtUsd + debtAdded,
              totalPurchasedUsd: c.totalPurchasedUsd + total,
              invoiceCount: c.invoiceCount + 1,
              lastActivityDate: REFERENCE_TODAY,
            }
          : c,
      ),
      cashTransactions:
        paid > 0 && prev.safes[0]
          ? [
              {
                id: `ct-${Date.now()}`,
                date: REFERENCE_TODAY,
                branchId: targetBranch,
                safeId: prev.safes[0].id,
                safeName: prev.safes[0].name,
                direction: 'in',
                category: 'فرۆشی کاش',
                partyName: customer.name,
                amountUsd: paid,
                note: `پسوولەی ${newInv.invoiceNo}`,
              },
              ...prev.cashTransactions,
            ]
          : prev.cashTransactions,
      safes:
        paid > 0
          ? prev.safes.map((s, idx) =>
              idx === 0 ? { ...s, balance: s.balance + paid } : s,
            )
          : prev.safes,
    }));

    setModalOpen(false);
    setSaleQty(1);
    setSaleDiscount(0);
    setSalePaid(0);
    onPrintInvoice(newInv);
  }

  function handleAddReturn(e: React.FormEvent) {
    e.preventDefault();
    const customer = state.customers.find((c) => c.id === retCustomerId);
    const product = state.products.find((p) => p.id === retProductId);
    if (!customer || !product || retQty <= 0) return;

    const total = product.sellPrice * retQty;
    const cost = product.costPrice * retQty;
    const newRet: SaleInvoice = {
      id: `ret-${Date.now()}`,
      invoiceNo: `RET-${Math.floor(1000 + Math.random() * 9000)}`,
      date: REFERENCE_TODAY,
      branchId: targetBranch,
      customerId: customer.id,
      customerName: customer.name,
      items: [
        {
          productId: product.id,
          productName: product.name,
          category: product.category,
          qty: retQty,
          unitPrice: product.sellPrice,
          unitCost: product.costPrice,
        },
      ],
      subtotalUsd: total,
      discountUsd: 0,
      totalUsd: total,
      costUsd: cost,
      paidUsd: total,
      status: 'paid',
      isReturn: true,
    };

    onUpdateState((prev) => ({
      ...prev,
      invoices: [newRet, ...prev.invoices],
      products: prev.products.map((p) =>
        p.id === product.id ? { ...p, stockQty: p.stockQty + retQty } : p,
      ),
      customers: prev.customers.map((c) =>
        c.id === customer.id
          ? {
              ...c,
              debtUsd: Math.max(0, c.debtUsd - total),
              lastActivityDate: REFERENCE_TODAY,
            }
          : c,
      ),
    }));

    setModalOpen(false);
    setRetQty(1);
    onPrintInvoice(newRet);
  }

  function handleAddPurchase(e: React.FormEvent) {
    e.preventDefault();
    const supplier = state.suppliers.find((s) => s.id === poSupplierId);
    const product = state.products.find((p) => p.id === poProductId);
    if (!supplier || !product || poQty <= 0) return;

    const unitCost =
      poUnitCost.trim() === ''
        ? product.costPrice
        : Math.max(0.01, Number(poUnitCost) || product.costPrice);
    const totalUsd = unitCost * poQty;
    const newPo: PurchaseOrder = {
      id: `po-${Date.now()}`,
      orderNo: `PO-${Math.floor(1000 + Math.random() * 9000)}`,
      date: REFERENCE_TODAY,
      branchId: targetBranch,
      supplierId: supplier.id,
      supplierName: supplier.name,
      productName: product.name,
      qty: poQty,
      unitCost,
      totalUsd,
      paidUsd: 0,
      status: 'received',
    };

    onUpdateState((prev) => ({
      ...prev,
      purchases: [newPo, ...prev.purchases],
      products: prev.products.map((p) =>
        p.id === product.id
          ? {
              ...p,
              stockQty: p.stockQty + poQty,
              purchasedQty: p.purchasedQty + poQty,
              costPrice: unitCost,
            }
          : p,
      ),
      suppliers: prev.suppliers.map((s) =>
        s.id === supplier.id
          ? {
              ...s,
              totalSuppliedUsd: s.totalSuppliedUsd + totalUsd,
              payableUsd: s.payableUsd + totalUsd,
            }
          : s,
      ),
    }));

    setModalOpen(false);
    setPoQty(10);
    setPoUnitCost('');
  }

  function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!prodName.trim() || prodSell <= 0) return;
    const newProd: Product = {
      id: `p-${Date.now()}`,
      sku: `JST-${Math.floor(1100 + Math.random() * 8800)}`,
      name: prodName.trim(),
      category: prodCategory,
      unit: prodUnit,
      costPrice: Math.max(0, prodCost),
      sellPrice: prodSell,
      stockQty: Math.max(0, prodStock),
      minStockQty: 20,
      purchasedQty: Math.max(0, prodStock),
      damagedQty: 0,
      branchId: targetBranch,
      expiryDate: prodExpiry.trim() || undefined,
    };
    onUpdateState((prev) => ({ ...prev, products: [newProd, ...prev.products] }));
    setProdName('');
    setProdCost(0);
    setProdSell(0);
    setProdStock(50);
    setProdExpiry('');
    setModalOpen(false);
  }

  function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!custName.trim() || !custPhone.trim()) return;
    const newCust: Customer = {
      id: `c-${Date.now()}`,
      name: custName.trim(),
      city: custCity,
      phone: custPhone.trim(),
      branchId: targetBranch,
      debtUsd: Math.max(0, custDebt),
      totalPurchasedUsd: Math.max(0, custDebt),
      invoiceCount: custDebt > 0 ? 1 : 0,
      lastPaymentDate: REFERENCE_TODAY,
      lastActivityDate: REFERENCE_TODAY,
    };
    onUpdateState((prev) => ({ ...prev, customers: [newCust, ...prev.customers] }));
    setCustName('');
    setCustPhone('');
    setCustDebt(0);
    setModalOpen(false);
  }

  function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0) return;
    const newExp: ExpenseRecord = {
      id: `ex-${Date.now()}`,
      date: REFERENCE_TODAY,
      branchId: targetBranch,
      category: expCategory,
      title: expTitle.trim(),
      amountUsd: expAmount,
      paidFrom: state.safes[0]?.name ?? 'قاسەی سەرەکی',
    };
    onUpdateState((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
      cashTransactions: prev.safes[0]
        ? [
            {
              id: `ct-${Date.now()}`,
              date: REFERENCE_TODAY,
              branchId: targetBranch,
              safeId: prev.safes[0].id,
              safeName: prev.safes[0].name,
              direction: 'out',
              category: expCategory,
              partyName: newExp.title,
              amountUsd: expAmount,
              note: 'تۆمارکردنی خەرجی',
            },
            ...prev.cashTransactions,
          ]
        : prev.cashTransactions,
      safes: prev.safes.map((s, idx) =>
        idx === 0 ? { ...s, balance: Math.max(0, s.balance - expAmount) } : s,
      ),
    }));
    setExpTitle('');
    setExpAmount(0);
    setModalOpen(false);
  }

  function handleCollectDebt(e: React.FormEvent) {
    e.preventDefault();
    if (!collectTarget || collectAmount <= 0) return;
    const paid = Math.min(collectAmount, collectTarget.debtUsd);
    onUpdateState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === collectTarget.id
          ? {
              ...c,
              debtUsd: Math.max(0, c.debtUsd - paid),
              lastPaymentDate: REFERENCE_TODAY,
            }
          : c,
      ),
      cashTransactions: prev.safes[0]
        ? [
            {
              id: `ct-${Date.now()}`,
              date: REFERENCE_TODAY,
              branchId: collectTarget.branchId,
              safeId: prev.safes[0].id,
              safeName: prev.safes[0].name,
              direction: 'in',
              category: 'کۆکردنەوەی قەرز',
              partyName: collectTarget.name,
              amountUsd: paid,
              note: 'وەرگرتنی قەرزی کڕیار',
            },
            ...prev.cashTransactions,
          ]
        : prev.cashTransactions,
      safes: prev.safes.map((s, idx) =>
        idx === 0 ? { ...s, balance: s.balance + paid } : s,
      ),
    }));
    setCollectTarget(null);
    setCollectAmount(0);
  }

  function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Delay revocation so mobile Chrome has time to read the blob stream
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, filename);
  }

  function handleDownloadJsonBackup() {
    setBackupErr('');
    const envelope = buildErpBackupEnvelope(state);
    const payload = JSON.stringify(envelope, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(blob, `just-erp-backup-${stamp}.json`);
    setBackupMsg(
      `باکەپ داگیرا (${state.invoices.length} پسوولە، ${state.products.length} کاڵا، ${state.customers.length} کڕیار).`,
    );
    window.setTimeout(() => setBackupMsg(''), 4000);
  }

  function handleRestoreJsonFile(e: React.ChangeEvent<HTMLInputElement>) {
    setBackupErr('');
    setBackupMsg('');
    setPendingRestore(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rawText = String(reader.result || '').replace(/^\uFEFF/, '');
        const parsed: unknown = JSON.parse(rawText);
        const result = parseErpBackupPayload(parsed, state);
        if (!result) {
          setBackupErr('فایلی هەڵبژێردراو باکەپێکی دروستی JUST نییە.');
          return;
        }
        setPendingRestore({
          state: result.state,
          exportedAt: result.exportedAt,
          fileName: file.name,
        });
      } catch {
        setBackupErr('نەتوانرا فایلی JSON بخوێندرێتەوە. دڵنیابەرەوە فایلەکە تێک نەچووە.');
      } finally {
        if (restoreInputRef.current) restoreInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setBackupErr('خوێندنەوەی فایلەکە سەرکەوتوو نەبوو.');
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    };
    reader.readAsText(file);
  }

  function confirmJsonRestore() {
    if (!pendingRestore) return;
    onRestoreJsonState(pendingRestore.state, pendingRestore.fileName);
    setRateDraft(String(pendingRestore.state.exchangeRateIqd));
    setBackupMsg(
      `گەڕاندنەوە سەرکەوتوو بوو (${pendingRestore.state.invoices.length} پسوولە، ${pendingRestore.state.products.length} کاڵا، ${pendingRestore.state.customers.length} کڕیار). دۆخی پێشووت لە مێژوو پارێزراوە.`,
    );
    setPendingRestore(null);
  }

  function handleDownloadSnapshotJson(snapshot: BackupSnapshot) {
    const envelope = buildErpBackupEnvelope(snapshot.state);
    envelope.exportedAt = snapshot.createdAt;
    const payload = JSON.stringify(envelope, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
    const stamp = snapshot.createdAt.slice(0, 16).replace(/[:T]/g, '-');
    triggerBlobDownload(blob, `just-erp-snapshot-${stamp}.json`);
  }

  const canAdd =
    view === 'sales-module' ||
    view === 'returns-module' ||
    view === 'purchases-module' ||
    view === 'products-module' ||
    view === 'customers-module' ||
    view === 'expenses-module';

  const addButtonLabel =
    view === 'returns-module'
      ? 'گەڕانەوەی نوێ'
      : view === 'purchases-module'
        ? 'کڕینی نوێ'
        : 'زیادکردن';

  const inputClass =
    'w-full h-10 px-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-[#0F172A] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25';

  return (
    <div className="space-y-5 animate-just-in">
      {/* Module Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] text-xs font-semibold text-[#334155] dark:text-[#E4E4E7] hover:border-[#CBD5E1] dark:hover:border-[#444444] transition-colors shrink-0"
            aria-label="گەڕانەوە بۆ داشبۆرد"
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>گەڕانەوە</span>
          </button>
          <div>
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F4F4F5]">
              {VIEW_TITLES[view]}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] mt-0.5">
              لقی چالاک: {branch === 'all' ? 'هەموو لقەکان' : BRANCHES.find((b) => b.id === branch)?.name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {view !== 'settings-module' && view !== 'reports-module' && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] dark:text-[#A1A1AA] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="گەڕان..."
                className="h-9 w-44 sm:w-56 pr-9 pl-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] text-sm text-[#0F172A] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
              />
            </div>
          )}

          {view === 'sales-module' && (
            <button
              type="button"
              onClick={onOpenPos}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-[#0F172A] dark:text-[#F4F4F5] text-xs font-semibold hover:bg-[#F8FAFC] dark:hover:bg-[#303030] transition-colors whitespace-nowrap shrink-0"
            >
              <ScanBarcode className="w-4 h-4 text-[#059669]" />
              <span>فرۆشتنی خێرا (POS)</span>
            </button>
          )}

          {canAdd && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{addButtonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* SALES & RETURNS */}
      {(view === 'sales-module' || view === 'returns-module') && (
        <TableCard>
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4 font-semibold">ژمارەی پسوولە</th>
                <th className="py-3 px-4 font-semibold">کڕیار</th>
                <th className="py-3 px-4 font-semibold">بەروار</th>
                <th className="py-3 px-4 font-semibold">کۆی گشتی</th>
                <th className="py-3 px-4 font-semibold">پارەدراو</th>
                <th className="py-3 px-4 font-semibold">بارودۆخ</th>
                <th className="py-3 px-4 font-semibold">کردار</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
              {filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                  <td className="py-3 px-4 font-num font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{inv.invoiceNo}</td>
                  <td className="py-3 px-4 text-[#1E293B] dark:text-[#E4E4E7]">{inv.customerName}</td>
                  <td className="py-3 px-4 font-num text-[#64748B] dark:text-[#A1A1AA]">{inv.date}</td>
                  <td className="py-3 px-4 font-num font-bold text-[#0F172A] dark:text-[#F4F4F5]">{moneyFmt(inv.totalUsd)}</td>
                  <td className="py-3 px-4 font-num text-[#059669] dark:text-[#34D399]">{moneyFmt(inv.paidUsd)}</td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {inv.isReturn ? (
                      <span className="text-[#DC2626] dark:text-[#F87171]">گەڕێندراوە</span>
                    ) : inv.status === 'paid' ? (
                      <span className="text-[#059669] dark:text-[#34D399]">تەواو دراوە</span>
                    ) : inv.status === 'partial' ? (
                      <span className="text-[#D97706] dark:text-[#FBBF24]">بەشێکی دراوە</span>
                    ) : (
                      <span className="text-[#DC2626] dark:text-[#F87171]">قەرز</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onPrintInvoice(inv)}
                      aria-label={`چاپکردنی پسوولەی ${inv.invoiceNo}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-[#2A2A2A] text-[#1D4ED8] dark:text-[#93C5FD] text-xs font-semibold hover:bg-[#DBEAFE] dark:hover:bg-[#333333] transition-colors whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>چاپ / واتسئەپ</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      {/* PRODUCTS / INVENTORY */}
      {view === 'products-module' && (
        <TableCard>
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4 font-semibold">کۆد</th>
                <th className="py-3 px-4 font-semibold">ناوی کاڵا</th>
                <th className="py-3 px-4 font-semibold">پۆل</th>
                <th className="py-3 px-4 font-semibold">تێچوو</th>
                <th className="py-3 px-4 font-semibold">نرخی فرۆش</th>
                <th className="py-3 px-4 font-semibold">بەردەست</th>
                <th className="py-3 px-4 font-semibold">بەرواری بەسەرچوون</th>
                <th className="py-3 px-4 font-semibold">کردار</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
              {filteredProducts.map((p) => {
                const isLow = p.stockQty <= p.minStockQty;
                const daysLeft = getExpiryDaysRemaining(p.expiryDate);
                const isUrgent = daysLeft !== null && daysLeft <= 30;
                return (
                  <tr key={p.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                    <td className="py-3 px-4 font-num text-xs text-[#64748B] dark:text-[#A1A1AA]">{p.sku}</td>
                    <td className="py-3 px-4 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{p.name}</td>
                    <td className="py-3 px-4 text-[#475569] dark:text-[#A1A1AA]">{p.category}</td>
                    <td className="py-3 px-4 font-num">{moneyFmt(p.costPrice)}</td>
                    <td className="py-3 px-4 font-num font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{moneyFmt(p.sellPrice)}</td>
                    <td className={`py-3 px-4 font-bold ${isLow ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#059669] dark:text-[#34D399]'}`}>
                      <span className="font-num">{p.stockQty}</span> {p.unit} {isLow ? '(کەم)' : ''}
                    </td>
                    <td className="py-3 px-4">
                      {p.expiryDate ? (
                        <div className="inline-flex items-center gap-1.5 text-xs">
                          {isUrgent && <CalendarClock className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />}
                          <span className={`font-num ${isUrgent ? 'font-bold text-[#EA580C] dark:text-[#FB923C]' : 'text-[#64748B] dark:text-[#A1A1AA]'}`}>
                            {p.expiryDate}
                          </span>
                          {daysLeft !== null && daysLeft <= 30 && (
                            <span dir="rtl" className={`font-semibold ${daysLeft <= 7 ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#D97706] dark:text-[#FBBF24]'}`}>
                              ({daysLeft <= 0 ? 'بەسەرچووە' : `${daysLeft} ڕۆژ ماوە`})
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            products: prev.products.filter((x) => x.id !== p.id),
                          }))
                        }
                        aria-label={`سڕینەوەی ${p.name}`}
                        className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#3B1D1D]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableCard>
      )}

      {/* CUSTOMERS & DEBTS */}
      {(view === 'customers-module' || view === 'debts-module') && (
        <div className="space-y-4">
          {view === 'debts-module' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {debtAgingBuckets.map((bucket) => {
                const accentClass =
                  bucket.key === 'over60'
                    ? 'text-[#DC2626] dark:text-[#F87171] border-r-4 border-r-[#DC2626]'
                    : bucket.key === 'days31to60'
                      ? 'text-[#D97706] dark:text-[#FBBF24] border-r-4 border-r-[#D97706]'
                      : 'text-[#059669] dark:text-[#34D399] border-r-4 border-r-[#059669]';
                return (
                  <div
                    key={bucket.key}
                    className={`rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-4 ${accentClass}`}
                  >
                    <p className="text-xs font-semibold text-[#64748B] dark:text-[#A1A1AA]">
                      {bucket.label}
                    </p>
                    <p className="mt-1.5 text-xl font-bold font-num">
                      {moneyFmt(bucket.totalUsd)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#A1A1AA]">
                      {bucket.count} کڕیار لەم گرووپەدان
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <TableCard>
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                  <th className="py-3 px-4 font-semibold">کڕیار</th>
                  <th className="py-3 px-4 font-semibold">شار</th>
                  <th className="py-3 px-4 font-semibold">ژمارەی مۆبایل</th>
                  <th className="py-3 px-4 font-semibold">کۆی کڕین</th>
                  <th className="py-3 px-4 font-semibold">قەرزی ماوە</th>
                  <th className="py-3 px-4 font-semibold">دوایین پارەدان</th>
                  <th className="py-3 px-4 font-semibold">کردار</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                    <td className="py-3 px-4 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{c.name}</td>
                    <td className="py-3 px-4 text-[#475569] dark:text-[#A1A1AA]">{c.city}</td>
                    <td className="py-3 px-4 font-num text-[#334155] dark:text-[#E4E4E7]">{c.phone}</td>
                    <td className="py-3 px-4 font-num">{moneyFmt(c.totalPurchasedUsd)}</td>
                    <td className={`py-3 px-4 font-num font-bold ${c.debtUsd > 0 ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#059669] dark:text-[#34D399]'}`}>
                      {moneyFmt(c.debtUsd)}
                    </td>
                    <td className="py-3 px-4 font-num text-[#64748B] dark:text-[#A1A1AA]">{c.lastPaymentDate}</td>
                    <td className="py-3 px-4">
                      {c.debtUsd > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCollectTarget(c);
                              setCollectAmount(Number(Math.min(500, c.debtUsd).toFixed(2)));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-[#2A2A2A] text-[#1D4ED8] dark:text-[#93C5FD] text-xs font-semibold hover:bg-[#DBEAFE] dark:hover:bg-[#333333] whitespace-nowrap"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>وەرگرتنی قەرز</span>
                          </button>
                          <a
                            href={buildDebtReminderUrl(c)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`ناردنی بیرخستنەوەی واتسئەپ بۆ ${c.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#ECFDF5] dark:bg-[#1B2F27] text-[#16A34A] dark:text-[#4ADE80] hover:bg-[#DCFCE7] dark:hover:bg-[#223D32] shrink-0"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </div>
                      ) : (
                        <span className="text-xs text-[#64748B] dark:text-[#A1A1AA]">بێ قەرز</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        </div>
      )}

      {/* EXPENSES */}
      {view === 'expenses-module' && (
        <TableCard>
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4 font-semibold">بەروار</th>
                <th className="py-3 px-4 font-semibold">بابەت</th>
                <th className="py-3 px-4 font-semibold">جۆری خەرجی</th>
                <th className="py-3 px-4 font-semibold">سەرچاوە</th>
                <th className="py-3 px-4 font-semibold">بڕ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
              {filteredExpenses.map((ex) => (
                <tr key={ex.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                  <td className="py-3 px-4 font-num text-[#64748B] dark:text-[#A1A1AA]">{ex.date}</td>
                  <td className="py-3 px-4 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{ex.title}</td>
                  <td className="py-3 px-4 text-[#475569] dark:text-[#A1A1AA]">{ex.category}</td>
                  <td className="py-3 px-4 text-[#475569] dark:text-[#A1A1AA]">{ex.paidFrom}</td>
                  <td className="py-3 px-4 font-num font-bold text-[#DC2626] dark:text-[#F87171]">{moneyFmt(ex.amountUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      {/* PURCHASES */}
      {view === 'purchases-module' && (
        <TableCard>
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4 font-semibold">ژمارەی داواکاری</th>
                <th className="py-3 px-4 font-semibold">دابینکەر</th>
                <th className="py-3 px-4 font-semibold">کاڵا</th>
                <th className="py-3 px-4 font-semibold">بڕ</th>
                <th className="py-3 px-4 font-semibold">کۆی گشتی</th>
                <th className="py-3 px-4 font-semibold">بارودۆخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
              {state.purchases.map((po) => (
                <tr key={po.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                  <td className="py-3 px-4 font-num font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{po.orderNo}</td>
                  <td className="py-3 px-4">{po.supplierName}</td>
                  <td className="py-3 px-4">{po.productName}</td>
                  <td className="py-3 px-4 font-num">{po.qty}</td>
                  <td className="py-3 px-4 font-num font-bold">{moneyFmt(po.totalUsd)}</td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {po.status === 'received' ? (
                      <span className="text-[#059669] dark:text-[#34D399]">وەرگیراوە</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            purchases: prev.purchases.map((x) =>
                              x.id === po.id ? { ...x, status: 'received' } : x,
                            ),
                            products: prev.products.map((p) =>
                              p.name === po.productName
                                ? {
                                    ...p,
                                    stockQty: p.stockQty + po.qty,
                                    purchasedQty: p.purchasedQty + po.qty,
                                  }
                                : p,
                            ),
                          }))
                        }
                        className="text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                      >
                        تۆمارکردنی وەرگرتن
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      {/* SUPPLIERS */}
      {view === 'suppliers-module' && (
        <TableCard>
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4 font-semibold">دابینکەر</th>
                <th className="py-3 px-4 font-semibold">شار</th>
                <th className="py-3 px-4 font-semibold">تەلەفۆن</th>
                <th className="py-3 px-4 font-semibold">کۆی دابینکردن</th>
                <th className="py-3 px-4 font-semibold">قەرزی ئێمە</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
              {state.suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                  <td className="py-3 px-4 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{s.name}</td>
                  <td className="py-3 px-4">{s.city}</td>
                  <td className="py-3 px-4 font-num">{s.phone}</td>
                  <td className="py-3 px-4 font-num">{moneyFmt(s.totalSuppliedUsd)}</td>
                  <td className="py-3 px-4 font-num font-bold text-[#DC2626] dark:text-[#F87171]">{moneyFmt(s.payableUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      {/* CASHBOX */}
      {view === 'cashbox-module' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {state.safes.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5"
              >
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">{s.accountInfo}</p>
                <h3 className="mt-1 text-sm font-bold text-[#0F172A] dark:text-[#F4F4F5]">{s.name}</h3>
                <p className="mt-3 text-xl font-bold font-num text-[#1D4ED8] dark:text-[#60A5FA]">
                  {s.currency === 'IQD' ? `${formatNumber(s.balance)} IQD` : `$${formatNumber(s.balance, 2)}`}
                </p>
              </div>
            ))}
          </div>
          <TableCard>
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                  <th className="py-3 px-4 font-semibold">بەروار</th>
                  <th className="py-3 px-4 font-semibold">قاسە</th>
                  <th className="py-3 px-4 font-semibold">لایەن</th>
                  <th className="py-3 px-4 font-semibold">جۆر</th>
                  <th className="py-3 px-4 font-semibold">بڕ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
                {state.cashTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                    <td className="py-3 px-4 font-num text-[#64748B] dark:text-[#A1A1AA]">{t.date}</td>
                    <td className="py-3 px-4">{t.safeName}</td>
                    <td className="py-3 px-4 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{t.partyName}</td>
                    <td className="py-3 px-4">{t.category}</td>
                    <td className={`py-3 px-4 font-num font-bold ${t.direction === 'in' ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#DC2626] dark:text-[#F87171]'}`}>
                      {t.direction === 'in' ? '+' : '-'}{moneyFmt(t.amountUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        </div>
      )}

      {/* EMPLOYEES */}
      {view === 'employees-module' && (
        <TableCard>
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4 font-semibold">ناوی کارمەند</th>
                <th className="py-3 px-4 font-semibold">ناونیشانی کار</th>
                <th className="py-3 px-4 font-semibold">تەلەفۆن</th>
                <th className="py-3 px-4 font-semibold">مووچەی مانگانە</th>
                <th className="py-3 px-4 font-semibold">بارودۆخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2A2A2A]">
              {state.employees.map((em) => (
                <tr key={em.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#262626]">
                  <td className="py-3 px-4 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">{em.name}</td>
                  <td className="py-3 px-4">{em.role}</td>
                  <td className="py-3 px-4 font-num">{em.phone}</td>
                  <td className="py-3 px-4 font-num font-bold">{moneyFmt(em.salaryUsd)}</td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {em.status === 'active' ? (
                      <span className="text-[#059669] dark:text-[#34D399]">چالاک</span>
                    ) : (
                      <span className="text-[#D97706] dark:text-[#FBBF24]">مۆڵەت</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      {/* PROJECTS */}
      {view === 'projects-module' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {state.projects.map((pr) => (
            <div
              key={pr.id}
              className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F4F4F5]">{pr.name}</h3>
                  <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] mt-0.5">{pr.clientName} · تا {pr.deadline}</p>
                </div>
                <span className={`text-xs font-semibold ${pr.status === 'completed' ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#2563EB] dark:text-[#60A5FA]'}`}>
                  {pr.status === 'completed' ? 'تەواوبوو' : 'بەردەوام'}
                </span>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-[#64748B] dark:text-[#A1A1AA]">ڕێژەی تەواوبوون</span>
                  <span className="font-num font-bold">{pr.progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#F1F5F9] dark:bg-[#2A2A2A] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${pr.status === 'completed' ? 'bg-[#059669]' : 'bg-[#2563EB]'}`}
                    style={{ width: `${pr.progress}%` }}
                  />
                </div>
              </div>
              <div className="pt-2 border-t border-[#EEF2F6] dark:border-[#2E2E2E] flex justify-between text-xs">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">خەرجکراو: <strong className="font-num text-[#0F172A] dark:text-[#F4F4F5]">{moneyFmt(pr.spentUsd)}</strong></span>
                <span className="text-[#64748B] dark:text-[#A1A1AA]">بودجە: <strong className="font-num text-[#0F172A] dark:text-[#F4F4F5]">{moneyFmt(pr.budgetUsd)}</strong></span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* REPORTS */}
      {view === 'reports-module' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'ڕاپۆرتی فرۆشتن',
              desc: `${state.invoices.length} پسوولەی فرۆشتن و گەڕانەوە`,
              action: () =>
                exportCsv(
                  'just-sales-report.csv',
                  ['Invoice', 'Date', 'Customer', 'Total USD', 'Paid USD', 'Status'],
                  state.invoices.map((i) => [i.invoiceNo, i.date, i.customerName, i.totalUsd, i.paidUsd, i.isReturn ? 'return' : i.status]),
                ),
            },
            {
              title: 'ڕاپۆرتی قەرزدارەکان',
              desc: `${state.customers.filter((c) => c.debtUsd > 0).length} کڕیار قەرزیان لایە`,
              action: () =>
                exportCsv(
                  'just-debtors-report.csv',
                  ['Customer', 'City', 'Phone', 'Debt USD', 'Last Payment'],
                  state.customers.filter((c) => c.debtUsd > 0).map((c) => [c.name, c.city, c.phone, c.debtUsd, c.lastPaymentDate]),
                ),
            },
            {
              title: 'ڕاپۆرتی کۆگا',
              desc: `${state.products.length} کاڵای تۆمارکراو`,
              action: () =>
                exportCsv(
                  'just-inventory-report.csv',
                  ['SKU', 'Name', 'Category', 'Cost USD', 'Sell USD', 'Stock Qty', 'Expiry'],
                  state.products.map((p) => [p.sku, p.name, p.category, p.costPrice, p.sellPrice, p.stockQty, p.expiryDate ?? '']),
                ),
            },
          ].map((r) => (
            <div
              key={r.title}
              className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F4F4F5]">{r.title}</h3>
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] mt-1">{r.desc}</p>
              </div>
              <button
                type="button"
                onClick={r.action}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F172A] dark:bg-[#2563EB] text-white text-xs font-semibold hover:opacity-95"
              >
                <Download className="w-4 h-4" />
                <span>داگرتن بە CSV</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* SETTINGS */}
      {view === 'settings-module' && (
        <div className="max-w-xl rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-6 space-y-6">
          <div>
            <label htmlFor="exchange-rate" className="block text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] mb-1.5">
              نرخی دۆلار بەرامبەر دیناری عێراقی <span dir="ltr" className="inline-block font-num">(1 USD = ? IQD)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="exchange-rate"
                type="number"
                min={1000}
                max={3000}
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                className="flex-1 h-10 px-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] font-num text-sm text-[#0F172A] dark:text-[#F4F4F5]"
              />
              <button
                type="button"
                disabled={role === 'cashier'}
                onClick={() => {
                  const val = Number(rateDraft);
                  if (Number.isFinite(val) && val >= 1000 && val <= 3000) {
                    onUpdateState((prev) => ({ ...prev, exchangeRateIqd: val }));
                    setSavedMsg('نرخی دراو بە سەرکەوتوویی نوێ کرایەوە.');
                    window.setTimeout(() => setSavedMsg(''), 2500);
                  }
                }}
                className="px-4 h-10 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-40"
              >
                پاشەکەوتکردن
              </button>
            </div>
            {savedMsg && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#059669] dark:text-[#34D399] font-medium">
                <CheckCircle2 className="w-4 h-4" /> {savedMsg}
              </p>
            )}
          </div>

          {/* Full JSON Backup & Restore */}
          <div className="pt-5 border-t border-[#E5E8EE] dark:border-[#2E2E2E] space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                باکەپ و گەڕاندنەوەی تەواوی داتا (JSON)
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] mt-1">
                دەتوانیت کۆپییەکی تەواوی هەموو پسوولە، کاڵا، کڕیار و قاسەکان دابگریت یان لە فایلێکەوە بیگەڕێنیتەوە.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] dark:bg-[#2A2A2A] text-white text-xs font-semibold hover:opacity-95"
              >
                <Download className="w-4 h-4" />
                <span>داگرتنی باکەپ (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#3A3A3A] text-[#0F172A] dark:text-[#F4F4F5] text-xs font-semibold hover:bg-[#F8FAFC] dark:hover:bg-[#262626]"
              >
                <Upload className="w-4 h-4" />
                <span>گەڕاندنەوەی باکەپ</span>
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreJsonFile}
                className="hidden"
              />
            </div>
            {pendingRestore && (
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] dark:bg-[#332712] border border-[#FCD34D] dark:border-[#785315] space-y-2.5">
                <p className="text-xs font-bold text-[#92400E] dark:text-[#FCD34D] break-words">
                  ئامادەی گەڕاندنەوەی فایل:{' '}
                  <span dir="ltr" className="inline-block font-num">
                    {pendingRestore.fileName}
                  </span>
                </p>
                <p className="text-[11px] text-[#92400E] dark:text-[#FDE68A]">
                  ناوەڕۆک: <span className="font-num font-bold">{pendingRestore.state.invoices.length}</span> پسوولە ·{' '}
                  <span className="font-num font-bold">{pendingRestore.state.products.length}</span> کاڵا ·{' '}
                  <span className="font-num font-bold">{pendingRestore.state.customers.length}</span> کڕیار
                  {pendingRestore.exportedAt && (
                    <>
                      {' · '}بەروار:{' '}
                      <span dir="ltr" className="inline-block font-num">
                        {pendingRestore.exportedAt.slice(0, 10)}
                      </span>
                    </>
                  )}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={confirmJsonRestore}
                    className="flex-1 h-9 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857]"
                  >
                    بەڵێ، داتاکان بگەڕێنەوە
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-4 h-9 rounded-lg bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#3A3A3A] text-xs font-medium text-[#334155] dark:text-[#E4E4E7]"
                  >
                    پاشگەزبوونەوە
                  </button>
                </div>
              </div>
            )}
            {backupMsg && (
              <p className="inline-flex items-center gap-1.5 text-xs text-[#059669] dark:text-[#34D399] font-medium">
                <CheckCircle2 className="w-4 h-4" /> {backupMsg}
              </p>
            )}
            {backupErr && (
              <p className="text-xs text-[#DC2626] dark:text-[#F87171] font-medium">{backupErr}</p>
            )}
          </div>

          <BackupHistoryPanel
            currentState={state}
            history={backupHistory}
            onCreateSnapshot={onCreateSnapshot}
            onRestoreSnapshot={onRestoreSnapshot}
            onReturnToLatest={onReturnToLatest}
            onTogglePin={onTogglePinSnapshot}
            onDeleteSnapshot={onDeleteSnapshot}
            onDownloadSnapshot={handleDownloadSnapshotJson}
          />

          <div className="pt-5 border-t border-[#E5E8EE] dark:border-[#2E2E2E] space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                سفرکردنەوەی هەموو داتا
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] mt-1 leading-5">
                هەموو پسوولە، کاڵا، کڕیار، خەرجی و باڵانسی قاسەکان دەکاتە سفر. پێش سفرکردنەوە دۆخی ئێستات خۆکار لە مێژووی باکئەپەکان پاشەکەوت دەکرێت.
              </p>
            </div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#FECACA] dark:border-[#5C2222] text-xs font-semibold text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#3B1D1D]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>سفرکردنەوەی هەموو داتا</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#331B1B] border border-[#FECACA] dark:border-[#6B2626] space-y-2.5">
                <p className="text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] leading-5">
                  دڵنیایت دەتەوێت هەموو داتاکانی JUST سفر بکەیتەوە؟ دۆخی ئێستات لە مێژوو دەمێنێتەوە بۆ گەڕانەوە.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmReset(false);
                      setBackupMsg('هەموو داتاکان بە سەرکەوتوویی سفر کرانەوە.');
                      window.setTimeout(() => setBackupMsg(''), 3500);
                    }}
                    className="flex-1 h-9 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C]"
                  >
                    بەڵێ، سفری بکەرەوە
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-4 h-9 rounded-lg bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#3A3A3A] text-xs font-medium text-[#334155] dark:text-[#E4E4E7]"
                  >
                    نەخێر
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD RECORD MODAL */}
      {modalOpen &&
        createPortal(
          <div
            data-just-module-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
            role="dialog"
            aria-modal="true"
          >
          <div
            className="animate-just-in w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-white dark:bg-[#1E1E1E] border-b border-[#E5E8EE] dark:border-[#2E2E2E]">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                {view === 'sales-module' && 'پسوولەی فرۆشتنی نوێ'}
                {view === 'returns-module' && 'تۆمارکردنی گەڕانەوەی فرۆش'}
                {view === 'purchases-module' && 'داواکاریی کڕینی نوێ'}
                {view === 'products-module' && 'زیادکردنی کاڵای نوێ'}
                {view === 'customers-module' && 'زیادکردنی کڕیاری نوێ'}
                {view === 'expenses-module' && 'تۆمارکردنی خەرجی نوێ'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="داخستن"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F1F5F9] dark:bg-[#2A2A2A] text-[#334155] dark:text-[#E4E4E7] hover:bg-[#E2E8F0] dark:hover:bg-[#363636] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">

            {view === 'sales-module' && (
              <form onSubmit={handleAddSale} className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">کڕیار</label>
                  <select value={saleCustomerId} onChange={(e) => setSaleCustomerId(e.target.value)} className={inputClass}>
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">کاڵا</label>
                  <select value={saleProductId} onChange={(e) => setSaleProductId(e.target.value)} className={inputClass}>
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} (${p.sellPrice})</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">ژمارە</label>
                    <input type="number" min={1} value={saleQty} onChange={(e) => setSaleQty(Number(e.target.value))} className={`${inputClass} font-num`} />
                  </div>
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">داشکاندن ($)</label>
                    <input type="number" min={0} step="0.5" value={saleDiscount} onChange={(e) => setSaleDiscount(Number(e.target.value))} className={`${inputClass} font-num`} />
                  </div>
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">پارەدراو ($)</label>
                    <input type="number" min={0} step="0.5" value={salePaid} onChange={(e) => setSalePaid(Number(e.target.value))} className={`${inputClass} font-num`} />
                  </div>
                </div>
                <button type="submit" className="w-full h-10 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] mt-2">
                  تۆمارکردن و بینینی پسوولە
                </button>
              </form>
            )}

            {view === 'returns-module' && (
              <form onSubmit={handleAddReturn} className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">کڕیار</label>
                  <select value={retCustomerId} onChange={(e) => setRetCustomerId(e.target.value)} className={inputClass}>
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">کاڵای گەڕێندراوە</label>
                  <select value={retProductId} onChange={(e) => setRetProductId(e.target.value)} className={inputClass}>
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} (${p.sellPrice})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">ژمارەی گەڕێندراوە</label>
                  <input type="number" min={1} value={retQty} onChange={(e) => setRetQty(Number(e.target.value))} className={`${inputClass} font-num`} />
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                  کاڵاکە خۆکارانە دەگەڕێتەوە کۆگا و بەهاکەی لە قەرزی کڕیار کەم دەبێتەوە.
                </p>
                <button type="submit" className="w-full h-10 rounded-xl bg-[#DC2626] text-white font-semibold hover:bg-[#B91C1C] mt-2">
                  تۆمارکردنی گەڕانەوە
                </button>
              </form>
            )}

            {view === 'purchases-module' && (
              <form onSubmit={handleAddPurchase} className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">دابینکەر</label>
                  <select value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} className={inputClass}>
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">کاڵا</label>
                  <select value={poProductId} onChange={(e) => setPoProductId(e.target.value)} className={inputClass}>
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} (تێچوو: ${p.costPrice})</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">ژمارە</label>
                    <input type="number" min={1} value={poQty} onChange={(e) => setPoQty(Number(e.target.value))} className={`${inputClass} font-num`} />
                  </div>
                  <div>
                    <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">تێچووی یەکە ($)</label>
                    <input type="number" min={0.1} step="0.1" placeholder="بنەڕەتی" value={poUnitCost} onChange={(e) => setPoUnitCost(e.target.value)} className={`${inputClass} font-num`} />
                  </div>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                  کۆگا زیاد دەبێت و بڕەکە دەچێتە سەر قەرزی ئێمە لای دابینکەر.
                </p>
                <button type="submit" className="w-full h-10 rounded-xl bg-[#059669] text-white font-semibold hover:bg-[#047857] mt-2">
                  تۆمارکردنی کڕین
                </button>
              </form>
            )}

            {view === 'products-module' && (
              <form onSubmit={handleAddProduct} className="space-y-3 text-sm">
                <input required placeholder="ناوی کاڵا" value={prodName} onChange={(e) => setProdName(e.target.value)} className={inputClass} />
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="پۆل" value={prodCategory} onChange={(e) => setProdCategory(e.target.value)} className={inputClass} />
                  <input placeholder="یەکە (دانە، فەردە...)" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)} className={inputClass} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input required type="number" min={0} step="0.1" placeholder="تێچوو $" value={prodCost || ''} onChange={(e) => setProdCost(Number(e.target.value))} className={`${inputClass} font-num`} />
                  <input required type="number" min={0.1} step="0.1" placeholder="فرۆش $" value={prodSell || ''} onChange={(e) => setProdSell(Number(e.target.value))} className={`${inputClass} font-num`} />
                  <input required type="number" min={0} placeholder="ژمارە" value={prodStock} onChange={(e) => setProdStock(Number(e.target.value))} className={`${inputClass} font-num`} />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">بەرواری بەسەرچوون (ئارەزوومەندانە)</label>
                  <input type="date" value={prodExpiry} onChange={(e) => setProdExpiry(e.target.value)} className={`${inputClass} font-num`} />
                </div>
                <button type="submit" className="w-full h-10 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] mt-2">
                  زیادکردنی کاڵا
                </button>
              </form>
            )}

            {view === 'customers-module' && (
              <form onSubmit={handleAddCustomer} className="space-y-3 text-sm">
                <input required placeholder="ناوی کڕیار یان مارکێت" value={custName} onChange={(e) => setCustName(e.target.value)} className={inputClass} />
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="شار" value={custCity} onChange={(e) => setCustCity(e.target.value)} className={inputClass} />
                  <input required placeholder="ژمارەی مۆبایل" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} className={`${inputClass} font-num`} />
                </div>
                <input type="number" min={0} step="1" placeholder="قەرزی سەرەتایی ($)" value={custDebt || ''} onChange={(e) => setCustDebt(Number(e.target.value))} className={`${inputClass} font-num`} />
                <button type="submit" className="w-full h-10 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] mt-2">
                  تۆمارکردنی کڕیار
                </button>
              </form>
            )}

            {view === 'expenses-module' && (
              <form onSubmit={handleAddExpense} className="space-y-3 text-sm">
                <input required placeholder="بابەتی خەرجی" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} className={inputClass} />
                <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as ExpenseRecord['category'])} className={inputClass}>
                  <option value="مووچەی کارمەندان">مووچەی کارمەندان</option>
                  <option value="کرێی شوێن">کرێی شوێن</option>
                  <option value="گواستنەوە و شەحن">گواستنەوە و شەحن</option>
                  <option value="کارەبا و ئاو">کارەبا و ئاو</option>
                  <option value="بانگەشە و ڕیکلام">بانگەشە و ڕیکلام</option>
                  <option value="خەرجی گشتی">خەرجی گشتی</option>
                </select>
                <input required type="number" min={1} step="0.5" placeholder="بڕی خەرجی ($)" value={expAmount || ''} onChange={(e) => setExpAmount(Number(e.target.value))} className={`${inputClass} font-num`} />
                <button type="submit" className="w-full h-10 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] mt-2">
                  تۆمارکردنی خەرجی
                </button>
              </form>
            )}
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* DEBT COLLECTION MODAL */}
      {collectTarget &&
        createPortal(
          <div
            data-just-module-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setCollectTarget(null)}
            role="dialog"
            aria-modal="true"
          >
          <div
            className="animate-just-in w-full max-w-sm max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-[#E5E8EE] dark:border-[#2E2E2E]">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                وەرگرتنی قەرز لە {collectTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                aria-label="داخستن"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F1F5F9] dark:bg-[#2A2A2A] text-[#334155] dark:text-[#E4E4E7] hover:bg-[#E2E8F0] dark:hover:bg-[#363636] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
                قەرزی ماوە: <strong className="font-num text-[#DC2626] dark:text-[#F87171]">{moneyFmt(collectTarget.debtUsd)}</strong>
              </p>
              <form onSubmit={handleCollectDebt} className="mt-4 space-y-3">
                <input
                  type="number"
                  required
                  min={1}
                  max={collectTarget.debtUsd}
                  step="0.5"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(Number(e.target.value))}
                  className={`${inputClass} font-num text-sm`}
                />
                <div className="flex gap-2">
                  <button type="submit" className="flex-1 h-10 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857]">
                    تۆمارکردنی وەرگرتن
                  </button>
                  <button type="button" onClick={() => setCollectTarget(null)} className="px-4 h-10 rounded-xl border border-[#E5E8EE] dark:border-[#363636] text-xs font-medium text-[#334155] dark:text-[#E4E4E7]">
                    پاشگەزبوونەوە
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}

function TableCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] overflow-hidden">
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}
