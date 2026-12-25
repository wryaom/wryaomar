export type BranchId = 'all' | 'sulaymaniyah' | 'erbil' | 'duhok';

export type DateRangeId = 'today' | 'week' | 'month' | 'year' | 'all';

export type CurrencyCode = 'USD' | 'IQD';

export type DashboardTabId =
  | 'sales'
  | 'cashflow'
  | 'profit'
  | 'inventory'
  | 'customers';

export type UserRole = 'admin' | 'accountant' | 'cashier';

export type AppViewId =
  | 'dashboard'
  | 'pos-module'
  | 'sales-module'
  | 'returns-module'
  | 'purchases-module'
  | 'products-module'
  | 'customers-module'
  | 'suppliers-module'
  | 'cashbox-module'
  | 'expenses-module'
  | 'debts-module'
  | 'branches-module'
  | 'employees-module'
  | 'projects-module'
  | 'reports-module'
  | 'settings-module'
  | 'ai';

export interface BranchInfo {
  id: Exclude<BranchId, 'all'>;
  name: string;
  city: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  minStockQty: number;
  purchasedQty: number;
  damagedQty: number;
  branchId: Exclude<BranchId, 'all'>;
  expiryDate?: string; // YYYY-MM-DD
}

export interface Customer {
  id: string;
  name: string;
  city: string;
  phone: string;
  branchId: Exclude<BranchId, 'all'>;
  debtUsd: number;
  totalPurchasedUsd: number;
  invoiceCount: number;
  lastPaymentDate: string;
  lastActivityDate: string;
  notes?: string;
}

export interface Supplier {
  id: string;
  name: string;
  city: string;
  phone: string;
  payableUsd: number;
  totalSuppliedUsd: number;
  category: string;
  branchId: Exclude<BranchId, 'all'>;
}

export interface SaleInvoiceItem {
  productId: string;
  productName: string;
  category: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
}

export interface SaleInvoice {
  id: string;
  invoiceNo: string;
  date: string; // YYYY-MM-DD
  branchId: Exclude<BranchId, 'all'>;
  customerId: string;
  customerName: string;
  items: SaleInvoiceItem[];
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  costUsd: number;
  paidUsd: number;
  status: 'paid' | 'partial' | 'credit';
  isReturn?: boolean;
}

export interface PurchaseOrder {
  id: string;
  orderNo: string;
  date: string;
  branchId: Exclude<BranchId, 'all'>;
  supplierId: string;
  supplierName: string;
  productName: string;
  qty: number;
  unitCost: number;
  totalUsd: number;
  paidUsd: number;
  status: 'received' | 'pending';
}

export interface CashSafe {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'hawala';
  currency: CurrencyCode;
  balance: number; // in its native currency
  branchId: Exclude<BranchId, 'all'>;
  accountInfo: string;
}

export interface CashTransaction {
  id: string;
  date: string;
  branchId: Exclude<BranchId, 'all'>;
  safeId: string;
  safeName: string;
  direction: 'in' | 'out';
  category: string;
  partyName: string;
  amountUsd: number;
  note: string;
}

export interface ExpenseRecord {
  id: string;
  date: string;
  branchId: Exclude<BranchId, 'all'>;
  category: 'مووچەی کارمەندان' | 'کرێی شوێن' | 'گواستنەوە و شەحن' | 'کارەبا و ئاو' | 'خەرجی گشتی' | 'بانگەشە و ڕیکلام';
  title: string;
  amountUsd: number;
  paidFrom: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  branchId: Exclude<BranchId, 'all'>;
  salaryUsd: number;
  status: 'active' | 'leave';
}

export interface ProjectItem {
  id: string;
  name: string;
  clientName: string;
  branchId: Exclude<BranchId, 'all'>;
  budgetUsd: number;
  spentUsd: number;
  progress: number;
  status: 'active' | 'completed' | 'paused';
  deadline: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  error?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ErpState {
  exchangeRateIqd: number; // IQD per 1 USD (e.g. 1500)
  companyName: string;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  invoices: SaleInvoice[];
  purchases: PurchaseOrder[];
  safes: CashSafe[];
  cashTransactions: CashTransaction[];
  expenses: ExpenseRecord[];
  employees: Employee[];
  projects: ProjectItem[];
  chatSessions: ChatSession[];
}
