import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Barcode,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { BranchId, CurrencyCode, ErpState, Product, SaleInvoice } from '../types/erp';
import { REFERENCE_TODAY } from '../data/seedData';
import { formatMoney } from '../utils/analytics';

interface PosViewProps {
  state: ErpState;
  branch: BranchId;
  currency: CurrencyCode;
  onCompleteSale: (invoice: SaleInvoice) => void;
  onBack: () => void;
}

interface CartLine {
  product: Product;
  qty: number;
}

export function PosView({ state, branch, currency, onCompleteSale, onBack }: PosViewProps) {
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState(state.customers[0]?.id ?? '');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountUsd, setDiscountUsd] = useState(0);
  const [paidInput, setPaidInput] = useState<string>('');
  const [feedback, setFeedback] = useState('');

  const targetBranch: Exclude<BranchId, 'all'> = branch === 'all' ? 'sulaymaniyah' : branch;
  const moneyFmt = (usd: number) => formatMoney(usd, currency, state.exchangeRateIqd);

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [state.products, search]);

  const subtotalUsd = cart.reduce((sum, line) => sum + line.product.sellPrice * line.qty, 0);
  const clampedDiscount = Math.max(0, Math.min(discountUsd, subtotalUsd));
  const totalUsd = subtotalUsd - clampedDiscount;
  const costUsd = cart.reduce((sum, line) => sum + line.product.costPrice * line.qty, 0);
  const effectivePaid =
    paidInput.trim() === '' ? totalUsd : Math.max(0, Math.min(Number(paidInput) || 0, totalUsd));
  const remainingDebt = Math.max(0, totalUsd - effectivePaid);

  function addProduct(product: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l,
        );
      }
      return [...prev, { product, qty: 1 }];
    });
    setFeedback('');
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.product.id === productId ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  function handleBarcodeEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    const exactSku = state.products.find(
      (p) => p.sku.toLowerCase() === search.trim().toLowerCase(),
    );
    if (exactSku) {
      e.preventDefault();
      addProduct(exactSku);
      setSearch('');
    } else if (visibleProducts.length === 1) {
      e.preventDefault();
      addProduct(visibleProducts[0]);
      setSearch('');
    }
  }

  function handleCheckout() {
    if (cart.length === 0) return;
    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) return;

    const invoice: SaleInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNo: `JST-${Math.floor(10000 + Math.random() * 89999)}`,
      date: REFERENCE_TODAY,
      branchId: targetBranch,
      customerId: customer.id,
      customerName: customer.name,
      items: cart.map((line) => ({
        productId: line.product.id,
        productName: line.product.name,
        category: line.product.category,
        qty: line.qty,
        unitPrice: line.product.sellPrice,
        unitCost: line.product.costPrice,
      })),
      subtotalUsd,
      discountUsd: clampedDiscount,
      totalUsd,
      costUsd,
      paidUsd: effectivePaid,
      status: effectivePaid >= totalUsd ? 'paid' : effectivePaid > 0 ? 'partial' : 'credit',
    };

    onCompleteSale(invoice);
    setCart([]);
    setDiscountUsd(0);
    setPaidInput('');
    setFeedback(`پسوولەی ${invoice.invoiceNo} بە سەرکەوتوویی تۆمارکرا.`);
  }

  return (
    <div className="space-y-5 animate-just-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
              فرۆشتنی خێرا (POS)
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
              کلیک لە کاڵا بکە یان کۆدی بارکۆد بنووسە و Enter دابگرە
            </p>
          </div>
        </div>
        {feedback && (
          <p className="text-xs font-semibold text-[#059669] dark:text-[#34D399]">{feedback}</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Product Catalog */}
        <section className="lg:col-span-7 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Barcode className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="ناوی کاڵا یان بارکۆد (بۆ نموونە: JST-1001)..."
              className="w-full h-11 pr-10 pl-10 rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {visibleProducts.map((p) => {
              const isLow = p.stockQty <= p.minStockQty;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProduct(p)}
                  className="text-right p-4 rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] hover:border-[#2563EB] dark:hover:border-[#3B82F6] transition-colors flex flex-col justify-between gap-2 min-h-[116px]"
                >
                  <div>
                    <p className="text-[11px] font-num text-[#64748B] dark:text-[#A1A1AA]">{p.sku}</p>
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] mt-1 line-clamp-2">
                      {p.name}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#EEF2F6] dark:border-[#2A2A2A]">
                    <span className="text-sm font-bold font-num text-[#2563EB] dark:text-[#60A5FA]">
                      {moneyFmt(p.sellPrice)}
                    </span>
                    <span className={`text-[11px] ${isLow ? 'text-[#DC2626]' : 'text-[#64748B] dark:text-[#A1A1AA]'}`}>
                      <span className="font-num">{p.stockQty}</span> {p.unit}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Cart & Checkout */}
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5 flex flex-col justify-between gap-4 h-fit lg:sticky lg:top-20">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E8EE] dark:border-[#2E2E2E]">
              <h2 className="text-base font-bold inline-flex items-center gap-2 text-[#0F172A] dark:text-[#F4F4F5]">
                <ShoppingCart className="w-4 h-4 text-[#2563EB]" />
                سەبەتەی فرۆشتن ({cart.reduce((s, l) => s + l.qty, 0)})
              </h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-[#DC2626] hover:underline"
                >
                  بەتاڵکردنەوە
                </button>
              )}
            </div>

            <div className="mt-3">
              <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">کڕیار</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-sm"
              >
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="mt-4 max-h-64 overflow-y-auto divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
              {cart.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#64748B] dark:text-[#A1A1AA]">
                  هیچ کاڵایەک هەڵنەبژێردراوە
                </p>
              ) : (
                cart.map((line) => (
                  <div key={line.product.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{line.product.name}</p>
                      <p className="text-xs font-num text-[#64748B] dark:text-[#A1A1AA]">
                        ${line.product.sellPrice.toFixed(2)} × {line.qty} = ${(line.product.sellPrice * line.qty).toFixed(2)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(line.product.id, -1)}
                        aria-label="کەمکردنەوە"
                        className="w-7 h-7 rounded-lg bg-[#F1F5F9] dark:bg-[#2A2A2A] flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-bold font-num">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(line.product.id, 1)}
                        aria-label="زیادکردن"
                        className="w-7 h-7 rounded-lg bg-[#F1F5F9] dark:bg-[#2A2A2A] flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((p) => p.filter((x) => x.product.id !== line.product.id))}
                        aria-label="لابردن"
                        className="p-1.5 text-[#94A3B8] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E8EE] dark:border-[#2E2E2E] space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">داشکاندن ($)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={discountUsd}
                  onChange={(e) => setDiscountUsd(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] font-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] dark:text-[#A1A1AA] mb-1">پارەدراو ($)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  placeholder={totalUsd.toFixed(2)}
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] font-num text-sm"
                />
              </div>
            </div>

            <div className="flex justify-between text-base font-bold">
              <span>کۆی کۆتایی</span>
              <span className="font-num text-[#2563EB] dark:text-[#60A5FA]">{moneyFmt(totalUsd)}</span>
            </div>
            {remainingDebt > 0 && (
              <div className="flex justify-between text-xs font-semibold text-[#DC2626] dark:text-[#F87171]">
                <span>دەبێتە قەرز</span>
                <span className="font-num">{moneyFmt(remainingDebt)}</span>
              </div>
            )}

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleCheckout}
              className="w-full h-11 rounded-xl bg-[#2563EB] text-white text-sm font-bold hover:bg-[#1D4ED8] disabled:opacity-40 transition-colors"
            >
              تۆمارکردن و دەرکردنی پسوولە
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
