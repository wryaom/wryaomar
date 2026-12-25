import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  History,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { UserRole } from '../types/erp';
import { WorkspaceCounts } from '../services/firestoreSync';

export type CloudSyncStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

interface CloudAuthModalProps {
  open: boolean;
  user: User | null;
  role: UserRole;
  syncing: boolean;
  syncStatus: CloudSyncStatus;
  autoBackupEnabled: boolean;
  lastSyncedAt: string | null;
  syncMessage: string;
  cloudCounts: WorkspaceCounts | null;
  localCounts: WorkspaceCounts;
  cloudConflict: boolean;
  historyCount: number;
  canReturnToLatest: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveCloud: () => Promise<void>;
  onLoadCloud: () => Promise<void>;
  onToggleAutoBackup: (enabled: boolean) => void;
  onChangeRole: (role: UserRole) => void;
  onOpenBackupHistory: () => void;
  onReturnToLatest: () => void;
}

const ROLE_OPTIONS: { id: UserRole; label: string; desc: string }[] = [
  { id: 'admin', label: 'بەڕێوەبەر', desc: 'دەسەڵاتی تەواو بۆ هەموو بەش و ڕێکخستنەکان' },
  { id: 'accountant', label: 'ژمێریار', desc: 'قاسە، قەرزەکان، خەرجی، ڕاپۆرت و فرۆشتن' },
  { id: 'cashier', label: 'فرۆشیار (POS)', desc: 'فرۆشتنی خێرا و پسوولە و کڕیاران' },
];

export function CloudAuthModal({
  open,
  user,
  role,
  syncing,
  syncStatus,
  autoBackupEnabled,
  lastSyncedAt,
  syncMessage,
  cloudCounts,
  localCounts,
  cloudConflict,
  historyCount,
  canReturnToLatest,
  onClose,
  onSignIn,
  onSignOut,
  onSaveCloud,
  onLoadCloud,
  onToggleAutoBackup,
  onChangeRole,
  onOpenBackupHistory,
  onReturnToLatest,
}: CloudAuthModalProps) {
  const [error, setError] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmRestore(false);
      setError('');
      return;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (confirmRestore) setConfirmRestore(false);
        else onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmRestore, onClose]);

  if (!open) return null;

  async function runAction(fn: () => Promise<void>) {
    setError('');
    try {
      await fn();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
        setError('مۆڵەتی دەستگەیشتن بە بنکەی زانیاری نییە. تکایە دووبارە بچۆ ژوورەوە.');
      } else if (raw.includes('Quota exceeded')) {
        setError('سنووری بەکارهێنانی ڕۆژانەی بنکەی زانیاری تەواو بووە.');
      } else if (raw.includes('offline') || raw.includes('network')) {
        setError('پەیوەندی ئینتەرنێت نییە. گۆڕانکارییەکان لەسەر ئامێرەکە پاشەکەوتن.');
      } else {
        setError('هەڵەیەک ڕوویدا لە کاتی پەیوەندیکردن بە هەورەوە.');
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="هەژمار و پاشەکەوتی هەوری JUST"
    >
      <div
        className="animate-just-in w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-white dark:bg-[#1E1E1E] border-b border-[#E5E8EE] dark:border-[#2E2E2E]">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="w-5 h-5 text-[#2563EB] shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#F4F4F5] truncate">
              پاشەکەوتی هەوری و دەسەڵاتەکان
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="داخستن"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F1F5F9] dark:bg-[#2A2A2A] text-[#334155] dark:text-[#E4E4E7] hover:bg-[#E2E8F0] dark:hover:bg-[#363636] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {!user ? (
            <div className="space-y-4">
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-6">
                بە ئەکاونتی گووگڵ بچۆ ژوورەوە بۆ ئەوەی هەموو داتاکانی کۆمپانیای JUST بە شێوەی ئۆتۆماتیکی لە هەور پاشەکەوت بن و لەسەر هەر ئامێرێک بەردەست بن.
              </p>
              <button
                type="button"
                disabled={syncing}
                onClick={() => runAction(onSignIn)}
                className="w-full h-11 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                <span>چوونەژوورەوە بە Google</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#333333]">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#F4F4F5] truncate">
                    {user.displayName || 'بەکارهێنەری JUST'}
                  </p>
                  <p className="text-xs font-num text-[#64748B] dark:text-[#A1A1AA] truncate">
                    {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => runAction(onSignOut)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#3B1D1D] shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>دەرچوون</span>
                </button>
              </div>

              {cloudConflict && (
                <div className="p-3 rounded-xl bg-[#FFFBEB] dark:bg-[#332712] border border-[#FCD34D] dark:border-[#785315] space-y-1.5">
                  <p className="text-xs font-bold text-[#B45309] dark:text-[#FCD34D] inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    جیاوازی هەیە لە نێوان ئەم ئامێرە و هەور
                  </p>
                  <p className="text-[11px] text-[#92400E] dark:text-[#FDE68A] leading-5">
                    سەر ئەم ئامێرە: <span className="font-num font-bold">{localCounts.invoices}</span> پسوولە، <span className="font-num font-bold">{localCounts.products}</span> کاڵا، <span className="font-num font-bold">{localCounts.customers}</span> کڕیار.
                    {cloudCounts && (
                      <>
                        {' · '}لە هەور: <span className="font-num font-bold">{cloudCounts.invoices}</span> پسوولە، <span className="font-num font-bold">{cloudCounts.products}</span> کاڵا، <span className="font-num font-bold">{cloudCounts.customers}</span> کڕیار.
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-[#92400E] dark:text-[#FDE68A]">
                    بۆ پاراستنی داتاکانت خۆکار نەگۆڕدرا؛ تکایە یەکێک هەڵبژێرە: یان داتای ئێرە پاشەکەوت بکە یان هی هەور بهێنەرەوە.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#333333]">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                    باکئەپی ئۆتۆماتیکی
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] mt-0.5">
                    هەر گۆڕانکارییەک دوای چەند چرکەیەک خۆی پاشەکەوت دەبێت
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoBackupEnabled}
                  aria-label="گۆڕینی دۆخی باکئەپی ئۆتۆماتیکی"
                  onClick={() => onToggleAutoBackup(!autoBackupEnabled)}
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    autoBackupEnabled ? 'bg-[#059669]' : 'bg-[#CBD5E1] dark:bg-[#404040]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                      autoBackupEnabled ? 'right-0.5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={syncing || syncStatus === 'saving'}
                  onClick={() => {
                    setConfirmRestore(false);
                    void runAction(onSaveCloud);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {syncing || syncStatus === 'saving' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  <span>{syncStatus === 'error' ? 'دووبارە پاشەکەوت' : 'پاشەکەوتی ئێستا'}</span>
                </button>
                <button
                  type="button"
                  disabled={syncing || syncStatus === 'saving'}
                  onClick={() => setConfirmRestore(true)}
                  className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-[#F1F5F9] dark:bg-[#2A2A2A] text-[#0F172A] dark:text-[#F4F4F5] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <CloudDownload className="w-4 h-4" />
                  <span>هێنانەوە لە هەور</span>
                </button>
              </div>

              {confirmRestore && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#331B1B] border border-[#FECACA] dark:border-[#6B2626] space-y-2.5">
                  <p className="text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] leading-5">
                    دڵنیایت دەتەوێت داتای ئەم ئامێرە بگۆڕیت بە دوایین باکئەپی هەور؟ دۆخی ئێستات خۆکار لە مێژوو پاشەکەوت دەکرێت.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        setConfirmRestore(false);
                        void runAction(onLoadCloud);
                      }}
                      className="flex-1 h-9 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] disabled:opacity-50"
                    >
                      بەڵێ، بیهێنەوە
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestore(false)}
                      className="px-4 h-9 rounded-lg bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#3A3A3A] text-xs font-medium text-[#334155] dark:text-[#E4E4E7]"
                    >
                      نەخێر
                    </button>
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#333333] space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B] dark:text-[#A1A1AA]">دۆخی هاوکاتبوون</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      syncStatus === 'error'
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : syncStatus === 'saving' || syncStatus === 'pending'
                          ? 'text-[#D97706] dark:text-[#FBBF24]'
                          : 'text-[#059669] dark:text-[#34D399]'
                    }`}
                  >
                    {syncStatus === 'saving' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {syncStatus === 'saved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {syncStatus === 'error' && <AlertTriangle className="w-3.5 h-3.5" />}
                    <span>
                      {syncStatus === 'saving'
                        ? 'لە پاشەکەوتکردن...'
                        : syncStatus === 'pending'
                          ? 'گۆڕانکاری نوێ هەیە...'
                          : syncStatus === 'error'
                            ? 'پاشەکەوت نەکرا'
                            : syncStatus === 'saved'
                              ? 'هاوکات کراوە'
                              : 'ئامادە'}
                    </span>
                  </span>
                </div>
                {lastSyncedAt && (
                  <div className="flex items-center justify-between gap-2 text-[#64748B] dark:text-[#A1A1AA]">
                    <span>دوایین باکئەپ</span>
                    <span className="font-num">{lastSyncedAt}</span>
                  </div>
                )}
                {cloudCounts && (
                  <div className="flex items-center justify-between gap-2 text-[#64748B] dark:text-[#A1A1AA]">
                    <span>داتای ناو هەور</span>
                    <span>
                      <span className="font-num">{cloudCounts.invoices}</span> پسوولە ·{' '}
                      <span className="font-num">{cloudCounts.products}</span> کاڵا ·{' '}
                      <span className="font-num">{cloudCounts.customers}</span> کڕیار
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Backup History Quick Access */}
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#333333] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F4F4F5] inline-flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span>مێژووی باکئەپەکان</span>
              </p>
              <span className="text-[11px] font-semibold font-num text-[#64748B] dark:text-[#A1A1AA]">
                {historyCount} تۆمار
              </span>
            </div>
            {canReturnToLatest && (
              <button
                type="button"
                onClick={onReturnToLatest}
                className="w-full h-9 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] inline-flex items-center justify-center gap-1.5"
              >
                <ArrowRight className="w-4 h-4" />
                <span>گەڕانەوە بۆ دۆخی تازە</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenBackupHistory}
              className="w-full h-9 rounded-lg bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#3A3A3A] text-xs font-semibold text-[#0F172A] dark:text-[#F4F4F5] hover:bg-[#F1F5F9] dark:hover:bg-[#303030]"
            >
              بینین و گەڕانەوە لە مێژوو
            </button>
          </div>

          {/* Active Role Selector */}
          <div className="pt-4 border-t border-[#E5E8EE] dark:border-[#2E2E2E] space-y-2.5">
            <p className="text-xs font-bold text-[#475569] dark:text-[#A1A1AA] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#059669]" />
              دەسەڵاتی کارمەندی چالاک
            </p>
            <div className="space-y-2">
              {ROLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeRole(opt.id)}
                  className={`w-full text-right p-3 rounded-xl border transition-colors ${
                    role === opt.id
                      ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#2A2A2A]'
                      : 'border-[#E5E8EE] dark:border-[#303030] hover:bg-[#F8FAFC] dark:hover:bg-[#262626]'
                  }`}
                >
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F4F4F5]">{opt.label}</p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {(syncMessage || error) && (
            <p
              className={`text-xs font-medium text-center leading-5 ${
                error || syncStatus === 'error'
                  ? 'text-[#DC2626] dark:text-[#F87171]'
                  : 'text-[#059669] dark:text-[#34D399]'
              }`}
            >
              {error || syncMessage}
            </p>
          )}
        </div>

        <div className="shrink-0 px-4 sm:px-5 py-3 bg-[#F8FAFC] dark:bg-[#171717] border-t border-[#E5E8EE] dark:border-[#2E2E2E]">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-xl bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-xs font-semibold text-[#0F172A] dark:text-[#F4F4F5] hover:bg-[#F1F5F9] dark:hover:bg-[#303030] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>گەڕانەوە و داخستن</span>
          </button>
        </div>
      </div>
    </div>
  );
}
