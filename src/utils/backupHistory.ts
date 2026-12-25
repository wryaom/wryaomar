import { ErpState } from '../types/erp';

export type BackupReason =
  | 'initial'
  | 'auto'
  | 'manual'
  | 'before_restore'
  | 'before_cloud_restore'
  | 'before_json_restore'
  | 'before_reset'
  | 'cloud_restore'
  | 'json_restore';

export interface BackupSnapshotCounts {
  invoices: number;
  products: number;
  customers: number;
  expenses: number;
  safes: number;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  reason: BackupReason;
  note?: string;
  pinned?: boolean;
  counts: BackupSnapshotCounts;
  exchangeRateIqd: number;
  fingerprint: string;
  state: ErpState;
}

export interface BackupHistoryState {
  snapshots: BackupSnapshot[];
  returnToLatestId: string | null;
}

export interface RestoreDiff {
  invoices: number;
  products: number;
  customers: number;
  expenses: number;
  exchangeRateChanged: boolean;
  fromRate: number;
  toRate: number;
}

export const EMPTY_BACKUP_HISTORY: BackupHistoryState = {
  snapshots: [],
  returnToLatestId: null,
};

export const MAX_BACKUP_SNAPSHOTS = 40;

const PROTECTED_REASONS = new Set<BackupReason>([
  'manual',
  'before_restore',
  'before_cloud_restore',
  'before_json_restore',
  'before_reset',
]);

const FORCE_SAVE_REASONS = new Set<BackupReason>([
  'manual',
  'before_restore',
  'before_cloud_restore',
  'before_json_restore',
  'before_reset',
  'cloud_restore',
  'json_restore',
]);

export function cloneErpState(state: ErpState): ErpState {
  return JSON.parse(JSON.stringify(state)) as ErpState;
}

export function computeSnapshotCounts(state: ErpState): BackupSnapshotCounts {
  return {
    invoices: state.invoices.length,
    products: state.products.length,
    customers: state.customers.length,
    expenses: state.expenses.length,
    safes: state.safes.length,
  };
}

export function computeStateFingerprint(state: ErpState): string {
  const payload = JSON.stringify({
    r: state.exchangeRateIqd,
    c: state.companyName,
    p: state.products,
    cu: state.customers,
    su: state.suppliers,
    i: state.invoices,
    pu: state.purchases,
    sa: state.safes,
    ct: state.cashTransactions,
    ex: state.expenses,
    em: state.employees,
    pr: state.projects,
    cs: state.chatSessions,
  });

  // Fast non-cryptographic 64-bit-ish hash pair (length + two FNV-1a passes)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let idx = 0; idx < payload.length; idx += 1) {
    const ch = payload.charCodeAt(idx);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + idx;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${payload.length}:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}`;
}

function generateSnapshotId(prefix = 'snap'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function createBackupSnapshot(
  state: ErpState,
  reason: BackupReason,
  options?: {
    id?: string;
    createdAt?: string;
    note?: string;
    pinned?: boolean;
  },
): BackupSnapshot {
  const cloned = cloneErpState(state);
  const cleanNote = options?.note?.trim().slice(0, 120);
  return {
    id: options?.id ?? generateSnapshotId(reason),
    createdAt: options?.createdAt ?? new Date().toISOString(),
    reason,
    note: cleanNote || undefined,
    pinned: options?.pinned ?? reason === 'manual',
    counts: computeSnapshotCounts(cloned),
    exchangeRateIqd: cloned.exchangeRateIqd,
    fingerprint: computeStateFingerprint(cloned),
    state: cloned,
  };
}

export function appendBackupSnapshot(
  history: BackupHistoryState,
  snapshot: BackupSnapshot,
  options?: {
    allowDuplicate?: boolean;
    maxSnapshots?: number;
  },
): BackupHistoryState {
  const maxSnapshots = options?.maxSnapshots ?? MAX_BACKUP_SNAPSHOTS;
  const allowDuplicate = options?.allowDuplicate ?? FORCE_SAVE_REASONS.has(snapshot.reason);

  const latest = history.snapshots[0];
  if (!allowDuplicate && latest && latest.fingerprint === snapshot.fingerprint) {
    return history;
  }

  const next = [snapshot, ...history.snapshots];
  if (next.length > maxSnapshots) {
    // Evict oldest unprotected snapshots first; never drop returnToLatestId or pinned snapshots
    const kept: BackupSnapshot[] = [];
    const overflow = next.length - maxSnapshots;
    let evicted = 0;

    for (let i = next.length - 1; i >= 0; i -= 1) {
      const item = next[i];
      const isProtected =
        item.pinned === true ||
        item.id === history.returnToLatestId ||
        PROTECTED_REASONS.has(item.reason);

      if (evicted < overflow && !isProtected && i !== 0) {
        evicted += 1;
        continue;
      }
      kept.push(item);
    }
    kept.reverse();

    // Hard safety cap if user created dozens of protected entries
    const hardCap = maxSnapshots + 25;
    const bounded = kept.length > hardCap
      ? kept.filter((item, idx) => idx < hardCap || item.id === history.returnToLatestId || item.pinned)
      : kept;

    return {
      snapshots: bounded,
      returnToLatestId: history.returnToLatestId,
    };
  }

  return {
    snapshots: next,
    returnToLatestId: history.returnToLatestId,
  };
}

export function captureSafetySnapshot(
  history: BackupHistoryState,
  currentState: ErpState,
  reason: Extract<BackupReason, 'before_restore' | 'before_cloud_restore' | 'before_json_restore' | 'before_reset'>,
  options?: {
    note?: string;
    setAsReturnToLatest?: boolean;
    id?: string;
    createdAt?: string;
  },
): { nextHistory: BackupHistoryState; safetySnapshot: BackupSnapshot } {
  const safetySnapshot = createBackupSnapshot(currentState, reason, {
    id: options?.id,
    createdAt: options?.createdAt,
    note: options?.note,
    pinned: true,
  });

  const appended = appendBackupSnapshot(history, safetySnapshot, { allowDuplicate: true });
  const shouldAnchor = options?.setAsReturnToLatest !== false && !history.returnToLatestId;

  return {
    safetySnapshot,
    nextHistory: {
      snapshots: appended.snapshots,
      returnToLatestId: shouldAnchor ? safetySnapshot.id : history.returnToLatestId,
    },
  };
}

export function prepareRestoreFromSnapshot(
  history: BackupHistoryState,
  currentState: ErpState,
  targetSnapshotId: string,
  options?: {
    nowIso?: string;
    makeId?: () => string;
  },
): {
  restoredState: ErpState;
  nextHistory: BackupHistoryState;
  safetySnapshot: BackupSnapshot;
  targetSnapshot: BackupSnapshot;
  returnedToLatest: boolean;
} | null {
  const targetSnapshot = history.snapshots.find((s) => s.id === targetSnapshotId);
  if (!targetSnapshot) return null;

  const returningToLatest = history.returnToLatestId === targetSnapshot.id;
  const safetySnapshot = createBackupSnapshot(currentState, 'before_restore', {
    id: options?.makeId ? options.makeId() : undefined,
    createdAt: options?.nowIso,
    note: returningToLatest
      ? 'دۆخی پێش گەڕانەوە بۆ تازە'
      : `پێش گەڕانەوە بۆ ${formatSnapshotTimestamp(targetSnapshot.createdAt)}`,
    pinned: !returningToLatest,
  });

  // Skip saving a redundant safety copy when returning to latest with zero new edits
  const hasUnsavedDiff = safetySnapshot.fingerprint !== targetSnapshot.fingerprint;
  let nextSnapshots = history.snapshots;
  if (hasUnsavedDiff || !returningToLatest) {
    nextSnapshots = appendBackupSnapshot(history, safetySnapshot, { allowDuplicate: true }).snapshots;
  }

  // When hopping backwards multiple times (latest -> v3 -> v1), keep the original returnToLatestId
  const nextReturnToLatestId = returningToLatest
    ? null
    : history.returnToLatestId ?? safetySnapshot.id;

  return {
    restoredState: cloneErpState(targetSnapshot.state),
    nextHistory: {
      snapshots: nextSnapshots,
      returnToLatestId: nextReturnToLatestId,
    },
    safetySnapshot,
    targetSnapshot,
    returnedToLatest: returningToLatest,
  };
}

export function computeSnapshotDiff(currentState: ErpState, targetState: ErpState): RestoreDiff {
  return {
    invoices: targetState.invoices.length - currentState.invoices.length,
    products: targetState.products.length - currentState.products.length,
    customers: targetState.customers.length - currentState.customers.length,
    expenses: targetState.expenses.length - currentState.expenses.length,
    exchangeRateChanged: targetState.exchangeRateIqd !== currentState.exchangeRateIqd,
    fromRate: currentState.exchangeRateIqd,
    toRate: targetState.exchangeRateIqd,
  };
}

export function formatSnapshotReason(reason: BackupReason): string {
  switch (reason) {
    case 'initial':
      return 'دۆخی سەرەتایی';
    case 'auto':
      return 'باکئەپی ئۆتۆماتیکی';
    case 'manual':
      return 'باکئەپی دەستی';
    case 'before_restore':
      return 'پێش گەڕاندنەوە';
    case 'before_cloud_restore':
      return 'پێش هێنانەوە لە هەور';
    case 'before_json_restore':
      return 'پێش گەڕاندنەوەی فایل';
    case 'before_reset':
      return 'پێش ڕێکخستنەوەی داتا';
    case 'cloud_restore':
      return 'هێنراوەتەوە لە هەور';
    case 'json_restore':
      return 'گەڕێندراوەتەوە لە فایل';
  }
}

export function formatSnapshotTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
