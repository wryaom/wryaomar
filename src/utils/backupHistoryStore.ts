import {
  BackupHistoryState,
  EMPTY_BACKUP_HISTORY,
} from './backupHistory';

const DB_NAME = 'just_erp_history_db';
const DB_VERSION = 1;
const STORE_NAME = 'history';
const RECORD_KEY = 'backup_history_v1';
const FALLBACK_KEY = 'just_erp_history_fallback_v1';

function isValidHistory(raw: unknown): raw is BackupHistoryState {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<BackupHistoryState>;
  return (
    Array.isArray(candidate.snapshots) &&
    (candidate.returnToLatestId === null ||
      candidate.returnToLatestId === undefined ||
      typeof candidate.returnToLatestId === 'string')
  );
}

function openHistoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function loadFallbackHistory(): BackupHistoryState {
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return EMPTY_BACKUP_HISTORY;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidHistory(parsed)) return EMPTY_BACKUP_HISTORY;
    return {
      snapshots: parsed.snapshots,
      returnToLatestId: parsed.returnToLatestId ?? null,
    };
  } catch {
    return EMPTY_BACKUP_HISTORY;
  }
}

function saveFallbackHistory(history: BackupHistoryState): void {
  try {
    // Keep localStorage fallback compact so it never interferes with live ERP state storage
    const compact: BackupHistoryState = {
      snapshots: history.snapshots
        .filter((s, idx) => idx < 5 || s.id === history.returnToLatestId)
        .slice(0, 6),
      returnToLatestId: history.returnToLatestId,
    };
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(compact));
  } catch {
    // Ignore quota errors on fallback store
  }
}

export async function loadBackupHistory(): Promise<BackupHistoryState> {
  try {
    const db = await openHistoryDb();
    const result = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to read history'));
      tx.oncomplete = () => db.close();
    });
    if (isValidHistory(result)) {
      return {
        snapshots: result.snapshots,
        returnToLatestId: result.returnToLatestId ?? null,
      };
    }
    return loadFallbackHistory();
  } catch {
    return loadFallbackHistory();
  }
}

export async function saveBackupHistory(history: BackupHistoryState): Promise<void> {
  try {
    const db = await openHistoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(history, RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to save history'));
      };
    });
  } catch {
    saveFallbackHistory(history);
  }
}
