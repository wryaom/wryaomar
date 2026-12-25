import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Download,
  History,
  Pin,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { ErpState } from '../types/erp';
import {
  BackupHistoryState,
  BackupSnapshot,
  computeSnapshotDiff,
  formatSnapshotReason,
  formatSnapshotTimestamp,
} from '../utils/backupHistory';

interface BackupHistoryPanelProps {
  currentState: ErpState;
  history: BackupHistoryState;
  onCreateSnapshot: (note: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onReturnToLatest: () => void;
  onTogglePin: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onDownloadSnapshot: (snapshot: BackupSnapshot) => void;
}

function formatDelta(value: number, label: string): string | null {
  if (value === 0) return null;
  const sign = value > 0 ? '+' : '';
  return `${sign}${value} ${label}`;
}

export function BackupHistoryPanel({
  currentState,
  history,
  onCreateSnapshot,
  onRestoreSnapshot,
  onReturnToLatest,
  onTogglePin,
  onDeleteSnapshot,
  onDownloadSnapshot,
}: BackupHistoryPanelProps) {
  const [noteDraft, setNoteDraft] = useState('');
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const returnToLatestSnapshot = useMemo(() => {
    if (!history.returnToLatestId) return null;
    return history.snapshots.find((s) => s.id === history.returnToLatestId) ?? null;
  }, [history]);

  const pendingRestoreSnapshot = useMemo(() => {
    if (!pendingRestoreId) return null;
    return history.snapshots.find((s) => s.id === pendingRestoreId) ?? null;
  }, [history.snapshots, pendingRestoreId]);

  const pendingDiff = useMemo(() => {
    if (!pendingRestoreSnapshot) return null;
    return computeSnapshotDiff(currentState, pendingRestoreSnapshot.state);
  }, [currentState, pendingRestoreSnapshot]);

  function showFeedback(msg: string) {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg(''), 3500);
  }

  function handleSaveManual() {
    onCreateSnapshot(noteDraft);
    setNoteDraft('');
    showFeedback('باکئەپی نوێ لە مێژوو تۆمار کرا.');
  }

  function handleConfirmRestore() {
    if (!pendingRestoreSnapshot) return;
    const isLatest = pendingRestoreSnapshot.id === history.returnToLatestId;
    onRestoreSnapshot(pendingRestoreSnapshot.id);
    setPendingRestoreId(null);
    showFeedback(
      isLatest
        ? 'گەڕایتەوە بۆ دوایین دۆخی تازە بێ بزر بوونی داتا.'
        : 'داتاکان گەڕێندرانەوە. دۆخی پێشووت بە پارێزراوی لە مێژوو ماوەتەوە.',
    );
  }

  function handleQuickReturnToLatest() {
    if (!returnToLatestSnapshot) return;
    onReturnToLatest();
    setPendingRestoreId(null);
    showFeedback('گەڕایتەوە بۆ دوایین دۆخی تازە بێ بزر بوونی داتا.');
  }

  return (
    <div className="pt-5 border-t border-[#E5E8EE] dark:border-[#2E2E2E] space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5] inline-flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>مێژووی باکئەپەکان و گەڕانەوە</span>
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] mt-1 leading-5">
            هەموو گۆڕانکارییە گرنگەکان خۆکار تۆمار دەبن. هەر کاتێک دەتوانیت بگەڕێیتەوە بۆ باکئەپێکی کۆن و دواتر دیسان بگەڕێیتەوە بۆ دۆخی تازە.
          </p>
        </div>
        <span className="shrink-0 px-2.5 py-1 rounded-lg bg-[#F1F5F9] dark:bg-[#262626] text-[11px] font-semibold font-num text-[#475569] dark:text-[#D4D4D8]">
          {history.snapshots.length}
        </span>
      </div>

      {/* Prominent one-tap Return to Latest banner */}
      {returnToLatestSnapshot && (
        <div className="p-3.5 rounded-xl bg-[#EFF6FF] dark:bg-[#1E2A3D] border border-[#BFDBFE] dark:border-[#2E4B73] space-y-2.5">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
              ئێستا لەسەر باکئەپێکی پێشووتر کار دەکەیت
            </p>
            <p className="text-[11px] text-[#1E40AF] dark:text-[#BFDBFE] leading-5">
              دوایین دۆخی تازە پارێزراوە (
              <span dir="ltr" className="inline-block font-num">
                {formatSnapshotTimestamp(returnToLatestSnapshot.createdAt)}
              </span>
              ) و دەتوانیت بێ بزربوونی هیچ داتایەک بگەڕێیتەوە سەری.
            </p>
          </div>
          <button
            type="button"
            onClick={handleQuickReturnToLatest}
            className="w-full h-9 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] inline-flex items-center justify-center gap-1.5"
          >
            <ArrowRight className="w-4 h-4" />
            <span>گەڕانەوە بۆ دۆخی تازە</span>
          </button>
        </div>
      )}

      {/* Manual snapshot form */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={noteDraft}
          maxLength={120}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="تێبینی بۆ باکئەپی نوێ (ئارەزوومەندانە)"
          className="flex-1 h-10 px-3 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#363636] text-xs text-[#0F172A] dark:text-[#F4F4F5] placeholder:text-[#94A3B8]"
        />
        <button
          type="button"
          onClick={handleSaveManual}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
        >
          <Bookmark className="w-4 h-4" />
          <span>تۆمارکردنی باکئەپ</span>
        </button>
      </div>

      {feedbackMsg && (
        <p className="inline-flex items-center gap-1.5 text-xs text-[#059669] dark:text-[#34D399] font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </p>
      )}

      {/* Inline restore confirmation box */}
      {pendingRestoreSnapshot && pendingDiff && (
        <div className="p-3.5 rounded-xl bg-[#FFFBEB] dark:bg-[#332712] border border-[#FCD34D] dark:border-[#785315] space-y-2.5">
          <p className="text-xs font-bold text-[#92400E] dark:text-[#FCD34D]">
            {pendingRestoreSnapshot.id === history.returnToLatestId
              ? 'گەڕانەوە بۆ دوایین دۆخی تازە:'
              : 'دڵنیایت دەتەوێت بگەڕێیتەوە بۆ ئەم باکئەپە؟'}{' '}
            <span dir="ltr" className="inline-block font-num">
              {formatSnapshotTimestamp(pendingRestoreSnapshot.createdAt)}
            </span>
          </p>
          <p className="text-[11px] text-[#92400E] dark:text-[#FDE68A] leading-5">
            دۆخی ئێستات خۆکار لە مێژوو پاشەکەوت دەکرێت پێش گۆڕانکاری، هیچ داتایەک بزر نابێت.
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-[#78350F] dark:text-[#FDE68A]">
            {[
              formatDelta(pendingDiff.invoices, 'پسوولە'),
              formatDelta(pendingDiff.products, 'کاڵا'),
              formatDelta(pendingDiff.customers, 'کڕیار'),
              formatDelta(pendingDiff.expenses, 'خەرجی'),
            ]
              .filter((x): x is string => Boolean(x))
              .map((label) => (
                <span key={label} dir="ltr" className="inline-block font-num">
                  {label}
                </span>
              ))}
            {pendingDiff.exchangeRateChanged && (
              <span className="inline-flex items-center gap-1">
                <span>نرخی دۆلار:</span>
                <span dir="ltr" className="inline-block font-num whitespace-nowrap">
                  {pendingDiff.fromRate} → {pendingDiff.toRate} IQD
                </span>
              </span>
            )}
            {pendingDiff.invoices === 0 &&
              pendingDiff.products === 0 &&
              pendingDiff.customers === 0 &&
              pendingDiff.expenses === 0 &&
              !pendingDiff.exchangeRateChanged && (
                <span>ژمارەی تۆمارەکان وەک یەکن</span>
              )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleConfirmRestore}
              className="flex-1 h-9 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857]"
            >
              بەڵێ، بگەڕێوە
            </button>
            <button
              type="button"
              onClick={() => setPendingRestoreId(null)}
              className="px-4 h-9 rounded-lg bg-white dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#3A3A3A] text-xs font-medium text-[#334155] dark:text-[#E4E4E7]"
            >
              پاشگەزبوونەوە
            </button>
          </div>
        </div>
      )}

      {/* History timeline */}
      {history.snapshots.length === 0 ? (
        <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#333333] text-center text-xs text-[#64748B] dark:text-[#A1A1AA]">
          هێشتا هیچ باکئەپێک لە مێژوو تۆمار نەکراوە.
        </div>
      ) : (
        <div className="max-h-96 overflow-y-auto space-y-2.5 pl-0.5">
          {history.snapshots.map((snap) => {
            const isReturnAnchor = snap.id === history.returnToLatestId;
            const isDeleting = pendingDeleteId === snap.id;
            const reasonLabel = formatSnapshotReason(snap.reason);

            return (
              <div
                key={snap.id}
                className={`p-3 rounded-xl border space-y-2 ${
                  isReturnAnchor
                    ? 'bg-[#EFF6FF] dark:bg-[#1C283B] border-[#93C5FD] dark:border-[#365582]'
                    : 'bg-[#F8FAFC] dark:bg-[#262626] border-[#E5E8EE] dark:border-[#333333]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                        {isReturnAnchor ? 'دوایین دۆخی تازە' : reasonLabel}
                      </span>
                      {snap.pinned && !isReturnAnchor && (
                        <Pin className="w-3 h-3 text-[#2563EB] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] leading-5">
                      <span dir="ltr" className="inline-block font-num whitespace-nowrap">
                        {formatSnapshotTimestamp(snap.createdAt)}
                      </span>
                      {' · '}
                      <span className="whitespace-nowrap">
                        <span className="font-num">{snap.counts.invoices}</span> پسوولە
                      </span>
                      {' · '}
                      <span className="whitespace-nowrap">
                        <span className="font-num">{snap.counts.products}</span> کاڵا
                      </span>
                      {' · '}
                      <span className="whitespace-nowrap">
                        <span className="font-num">{snap.counts.customers}</span> کڕیار
                      </span>
                    </p>
                    {snap.note && (
                      <p className="text-[11px] text-[#334155] dark:text-[#D4D4D8] break-words">
                        {snap.note}
                      </p>
                    )}
                  </div>
                </div>

                {isDeleting ? (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] text-[#DC2626] dark:text-[#F87171] font-medium flex-1">
                      ئەم باکئەپە بسڕدرێتەوە؟
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSnapshot(snap.id);
                        setPendingDeleteId(null);
                      }}
                      className="px-3 h-7 rounded-lg bg-[#DC2626] text-white text-[11px] font-semibold"
                    >
                      بەڵێ
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(null)}
                      className="px-3 h-7 rounded-lg bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#3A3A3A] text-[11px] font-medium text-[#334155] dark:text-[#E4E4E7]"
                    >
                      نەخێر
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDeleteId(null);
                        setPendingRestoreId(snap.id);
                      }}
                      className={`inline-flex items-center gap-1 px-3 h-8 rounded-lg text-[11px] font-semibold transition-colors ${
                        isReturnAnchor
                          ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                          : 'bg-[#0F172A] dark:bg-[#3A3A3A] text-white hover:opacity-90'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isReturnAnchor ? 'گەڕانەوە بۆ تازە' : 'گەڕانەوە'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadSnapshot(snap)}
                      aria-label="داگرتنی ئەم باکئەپە"
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#CBD5E1] dark:border-[#3E3E3E] text-[11px] font-medium text-[#334155] dark:text-[#E4E4E7] hover:bg-white dark:hover:bg-[#303030]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>داگرتن</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePin(snap.id)}
                      aria-label={snap.pinned ? 'لابردنی نیشانە' : 'دیاریکردن وەک گرنگ'}
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${
                        snap.pinned
                          ? 'border-[#93C5FD] bg-[#EFF6FF] dark:bg-[#1E2A3D] text-[#2563EB] dark:text-[#93C5FD]'
                          : 'border-[#CBD5E1] dark:border-[#3E3E3E] text-[#64748B] dark:text-[#A1A1AA] hover:bg-white dark:hover:bg-[#303030]'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    {!isReturnAnchor && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingRestoreId(null);
                          setPendingDeleteId(snap.id);
                        }}
                        aria-label="سڕینەوەی باکئەپ"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#FECACA] dark:border-[#5C2222] text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#3B1D1D]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
