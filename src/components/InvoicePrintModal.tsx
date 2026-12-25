import { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, MessageCircle, Printer, X } from 'lucide-react';
import { Customer, SaleInvoice } from '../types/erp';
import { BRANCHES } from '../data/seedData';
import { formatNumber } from '../utils/analytics';
import { JustLogo } from './JustLogo';

interface InvoicePrintModalProps {
  invoice: SaleInvoice | null;
  customer?: Customer;
  exchangeRateIqd: number;
  onClose: () => void;
}

export function buildInvoiceWhatsAppText(
  invoice: SaleInvoice,
  exchangeRateIqd: number,
): string {
  const remaining = Math.max(0, invoice.totalUsd - invoice.paidUsd);
  const lines = [
    `*پسوولەی فەرمیی JUST*`,
    `ژمارە: ${invoice.invoiceNo}`,
    `بەروار: ${invoice.date}`,
    `کڕیار: ${invoice.customerName}`,
    `----------------`,
    ...invoice.items.map(
      (item) => `• ${item.productName} × ${item.qty} = $${(item.qty * item.unitPrice).toFixed(2)}`,
    ),
    `----------------`,
    invoice.discountUsd > 0 ? `داشکاندن: $${invoice.discountUsd.toFixed(2)}` : '',
    `کۆی گشتی: $${invoice.totalUsd.toFixed(2)} (${Math.round(invoice.totalUsd * exchangeRateIqd).toLocaleString('en-US')} IQD)`,
    `پارەدراو: $${invoice.paidUsd.toFixed(2)}`,
    remaining > 0 ? `قەرزی ماوە: $${remaining.toFixed(2)}` : `بارودۆخ: تەواو دراوە`,
    `سوپاس بۆ مامەڵەکردنتان لەگەڵ JUST`,
  ];
  return lines.filter(Boolean).join('\n');
}

export function normalizeIraqPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('0')) return `964${digits.slice(1)}`;
  return digits;
}

function BarcodeSvg({ value }: { value: string }) {
  const bars: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    bars.push(((code % 3) + 1), (((code >> 2) % 2) + 1), (((code >> 3) % 3) + 1));
  }
  let x = 2;
  return (
    <svg viewBox={`0 0 ${Math.max(120, bars.length * 4)} 36`} className="h-9 w-40" aria-hidden="true">
      {bars.map((w, idx) => {
        const rectX = x;
        x += w + 1.8;
        if (idx % 2 === 1) return null;
        return <rect key={idx} x={rectX} y={0} width={w} height={28} fill="currentColor" />;
      })}
    </svg>
  );
}

export function InvoicePrintModal({
  invoice,
  customer,
  exchangeRateIqd,
  onClose,
}: InvoicePrintModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!invoice) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [invoice, onClose]);

  if (!invoice) return null;

  const remaining = Math.max(0, invoice.totalUsd - invoice.paidUsd);
  const branchName = BRANCHES.find((b) => b.id === invoice.branchId)?.name ?? 'سلێمانی';
  const waText = buildInvoiceWhatsAppText(invoice, exchangeRateIqd);
  const waPhone = customer?.phone ? normalizeIraqPhone(customer.phone) : '';
  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(waText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-sm print:p-0 print:bg-white"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="پسوولەی فەرمی JUST"
    >
      <div
        className="animate-just-in w-full max-w-2xl max-h-[90dvh] print:max-h-none flex flex-col rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-2xl overflow-hidden print:overflow-visible print:shadow-none print:border-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action bar (hidden when printing) */}
        <div className="no-print shrink-0 px-3.5 sm:px-5 py-3 bg-[#F8FAFC] dark:bg-[#171717] border-b border-[#E5E8EE] dark:border-[#2E2E2E] flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="گەڕانەوە"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#383838] text-xs font-semibold text-[#0F172A] dark:text-[#F4F4F5] hover:bg-[#F1F5F9] dark:hover:bg-[#303030] transition-colors shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">گەڕانەوە</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>چاپ</span>
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] transition-colors shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>واتسئەپ</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#383838] text-xs font-medium text-[#334155] dark:text-[#E4E4E7] hover:bg-[#F1F5F9] dark:hover:bg-[#303030] shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'کۆپی کرا' : 'کۆپی دەق'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="داخستن"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#383838] text-[#334155] dark:text-[#E4E4E7] hover:bg-[#F1F5F9] dark:hover:bg-[#303030] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Invoice Surface */}
        <div id="just-printable-invoice" className="flex-1 min-h-0 overflow-y-auto overscroll-contain print:overflow-visible p-4 sm:p-7 text-[#0F172A] dark:text-[#F4F4F5] space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-[#E5E8EE] dark:border-[#303030] pb-5">
            <div>
              <JustLogo size="lg" />
              <p className="mt-2 text-xs text-[#64748B] dark:text-[#A1A1AA]">
                {invoice.isReturn ? 'پسوولەی گەڕانەوەی کاڵا' : 'پسوولەی فەرمیی فرۆشتن'} · لقی {branchName}
              </p>
            </div>
            <div className="text-left flex flex-col items-end">
              <p className="font-num text-sm font-bold">{invoice.invoiceNo}</p>
              <p className="font-num text-xs text-[#64748B] dark:text-[#A1A1AA] mt-0.5">{invoice.date}</p>
              <div className="mt-2 text-[#0F172A] dark:text-[#F4F4F5]">
                <BarcodeSvg value={invoice.invoiceNo} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">کڕیار</p>
              <p className="font-bold mt-0.5">{invoice.customerName}</p>
              {customer?.phone && (
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                  <span dir="ltr" className="inline-block font-num">{customer.phone}</span>
                </p>
              )}
            </div>
            <div className="text-left">
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">بارودۆخ</p>
              <p className="font-bold mt-0.5">
                {invoice.isReturn
                  ? 'گەڕێندراوە'
                  : invoice.status === 'paid'
                    ? 'تەواو دراوە'
                    : invoice.status === 'partial'
                      ? 'بەشێکی دراوە'
                      : 'قەرز'}
              </p>
              <p className="text-xs font-num text-[#475569] dark:text-[#A1A1AA] mt-0.5" dir="ltr">
                1 USD = {formatNumber(exchangeRateIqd)} IQD
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E8EE] dark:border-[#303030] overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-[#F8FAFC] dark:bg-[#262626] text-xs text-[#64748B] dark:text-[#A1A1AA] border-b border-[#E5E8EE] dark:border-[#303030]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">کاڵا</th>
                  <th className="py-2.5 px-3 font-semibold">بڕ</th>
                  <th className="py-2.5 px-3 font-semibold">نرخ</th>
                  <th className="py-2.5 px-3 font-semibold">کۆی گشتی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#2E2E2E]">
                {invoice.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="py-2.5 px-3 font-num text-xs text-[#64748B]">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-medium">{item.productName}</td>
                    <td className="py-2.5 px-3 font-num">{item.qty}</td>
                    <td className="py-2.5 px-3 font-num">${formatNumber(item.unitPrice, 2)}</td>
                    <td className="py-2.5 px-3 font-num font-semibold">${formatNumber(item.qty * item.unitPrice, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">کۆی سەرەتایی</span>
                <span className="font-num">${formatNumber(invoice.subtotalUsd, 2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#A1A1AA]">داشکاندن</span>
                <span className="font-num text-[#DC2626]">-${formatNumber(invoice.discountUsd, 2)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5E8EE] dark:border-[#303030] font-bold text-base">
                <span>کۆی کۆتایی (USD)</span>
                <span className="font-num">${formatNumber(invoice.totalUsd, 2)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#64748B] dark:text-[#A1A1AA]">
                <span>هاوتا بە دیناری عێراقی</span>
                <span className="font-num">{formatNumber(Math.round(invoice.totalUsd * exchangeRateIqd))} IQD</span>
              </div>
              <div className="flex justify-between text-[#059669] dark:text-[#34D399] font-medium">
                <span>پارەدراو</span>
                <span className="font-num">${formatNumber(invoice.paidUsd, 2)}</span>
              </div>
              {remaining > 0 && !invoice.isReturn && (
                <div className="flex justify-between text-[#DC2626] dark:text-[#F87171] font-bold">
                  <span>قەرزی ماوە</span>
                  <span className="font-num">${formatNumber(remaining, 2)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E8EE] dark:border-[#303030] text-center text-xs text-[#64748B] dark:text-[#A1A1AA]">
            سوپاس بۆ مامەڵەکردنتان لەگەڵ JUST — ئەم پسوولەیە لە ڕێگەی سیستەمی فەرمیی JUST دەرچووە.
          </div>
        </div>
      </div>
    </div>
  );
}
