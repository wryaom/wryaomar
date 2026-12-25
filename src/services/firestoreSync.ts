import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  onSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BranchId, ChatSession, ErpState, UserRole } from '../types/erp';
import { normalizeErpState } from '../utils/analytics';

const MODULE_KEYS = [
  'products',
  'customers',
  'suppliers',
  'invoices',
  'purchases',
  'safes',
  'cashTransactions',
  'expenses',
  'employees',
  'projects',
  'chatSessions',
] as const;

type ModuleKey = (typeof MODULE_KEYS)[number];

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  branchId: BranchId;
}

export interface WorkspaceCounts {
  invoices: number;
  products: number;
  customers: number;
}

export interface CloudSnapshotHashes {
  meta: string;
  modules: Record<ModuleKey, string>;
  existingModules: ModuleKey[];
}

export interface CloudSaveResult {
  hashes: CloudSnapshotHashes;
  updatedAt: string;
  counts: WorkspaceCounts;
}

export interface CloudWorkspaceResult {
  state: ErpState;
  updatedAt: string | null;
  counts: WorkspaceCounts;
  presentModules: ModuleKey[];
}

const inFlightProfiles = new Map<string, Promise<CloudUserProfile>>();
const workspaceLocks = new Map<string, Promise<void>>();

async function withWorkspaceLock<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const prev = workspaceLocks.get(uid) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  workspaceLocks.set(uid, prev.then(() => current));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (workspaceLocks.get(uid) === current) {
      workspaceLocks.delete(uid);
    }
  }
}

function cleanDisplayName(value: string): string {
  const trimmed = value.trim();
  return (trimmed || 'بەکارهێنەری JUST').slice(0, 120);
}

function normalizeProfile(
  uid: string,
  data: Partial<CloudUserProfile>,
  fallbackName: string,
): CloudUserProfile {
  return {
    uid,
    displayName: cleanDisplayName(data.displayName || fallbackName),
    role: data.role === 'accountant' || data.role === 'cashier' ? data.role : 'admin',
    branchId:
      data.branchId === 'sulaymaniyah' || data.branchId === 'erbil' || data.branchId === 'duhok'
        ? data.branchId
        : 'all',
  };
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function formatCloudTimestamp(ts: unknown): string | null {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString('en-GB', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (ts instanceof Date) {
    return ts.toLocaleString('en-GB', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return null;
}

function trimModuleItemsForCloud(key: ModuleKey, rawItems: unknown[]): unknown[] {
  const cleaned = stripUndefined(rawItems.slice(0, 500));
  if (key !== 'chatSessions') return cleaned;

  // Keep chat sessions compact so AI history cannot push the Firestore doc over 1MB
  let sessions = (cleaned as ChatSession[]).slice(0, 30).map((s) => ({
    ...s,
    messages: Array.isArray(s.messages)
      ? s.messages.slice(-40).map((m) => ({
          ...m,
          content: typeof m.content === 'string' ? m.content.slice(0, 4000) : '',
        }))
      : [],
  }));

  while (sessions.length > 0 && JSON.stringify(sessions).length > 650_000) {
    sessions = sessions.slice(0, Math.max(0, sessions.length - 2));
  }
  return sessions;
}

function computeCounts(state: ErpState): WorkspaceCounts {
  return {
    invoices: state.invoices.length,
    products: state.products.length,
    customers: state.customers.length,
  };
}

export async function loadOrCreateUserProfile(
  uid: string,
  fallbackName: string,
): Promise<CloudUserProfile> {
  const existingRequest = inFlightProfiles.get(uid);
  if (existingRequest) {
    return existingRequest;
  }

  const path = `users/${uid}`;
  const request = (async () => {
    let op: OperationType = OperationType.GET;
    try {
      const userRef = doc(db, 'users', uid);
      return await runTransaction(db, async (tx) => {
        op = OperationType.GET;
        const snap = await tx.get(userRef);
        if (snap.exists()) {
          return normalizeProfile(uid, snap.data() as Partial<CloudUserProfile>, fallbackName);
        }

        op = OperationType.CREATE;
        const profile: CloudUserProfile = {
          uid,
          displayName: cleanDisplayName(fallbackName),
          role: 'admin',
          branchId: 'all',
        };
        tx.set(userRef, {
          ...profile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return profile;
      });
    } catch (error) {
      handleFirestoreError(error, op, path);
    } finally {
      inFlightProfiles.delete(uid);
    }
  })();

  inFlightProfiles.set(uid, request);
  return request;
}

export async function updateUserRoleAndBranch(
  uid: string,
  displayName: string,
  role: UserRole,
  branchId: BranchId,
): Promise<void> {
  const path = `users/${uid}`;
  let op: OperationType = OperationType.UPDATE;
  try {
    const userRef = doc(db, 'users', uid);
    await runTransaction(db, async (tx) => {
      op = OperationType.GET;
      const snap = await tx.get(userRef);
      const safeName = cleanDisplayName(displayName);
      if (snap.exists()) {
        op = OperationType.UPDATE;
        tx.update(userRef, {
          displayName: safeName,
          role,
          branchId,
          updatedAt: serverTimestamp(),
        });
      } else {
        op = OperationType.CREATE;
        tx.set(userRef, {
          uid,
          displayName: safeName,
          role,
          branchId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, op, path);
  }
}

export function getWorkspaceHashes(
  state: ErpState,
  existingModules: ModuleKey[] = [],
): CloudSnapshotHashes {
  const companyName = state.companyName.trim().slice(0, 80) || 'JUST';
  const exchangeRateIqd = Math.min(3000, Math.max(1000, Number(state.exchangeRateIqd) || 1500));
  const modules = {} as Record<ModuleKey, string>;
  for (const key of MODULE_KEYS) {
    const rawItems = Array.isArray(state[key]) ? state[key] : [];
    modules[key] = JSON.stringify(trimModuleItemsForCloud(key, rawItems));
  }
  return {
    meta: JSON.stringify({ companyName, exchangeRateIqd }),
    modules,
    existingModules: [...new Set(existingModules)],
  };
}

export function hasWorkspaceChanged(
  prev: CloudSnapshotHashes | null,
  next: CloudSnapshotHashes,
): boolean {
  if (!prev) return true;
  if (prev.meta !== next.meta) return true;
  for (const key of MODULE_KEYS) {
    if (prev.modules[key] !== next.modules[key]) return true;
  }
  return false;
}

export async function saveWorkspaceToCloud(
  uid: string,
  state: ErpState,
  options?: { previousHashes?: CloudSnapshotHashes | null; forceFull?: boolean },
): Promise<CloudSaveResult> {
  return withWorkspaceLock(uid, async () => {
    const forceFull = options?.forceFull === true;
    const prevHashes = forceFull ? null : (options?.previousHashes ?? null);
    const nextHashes = getWorkspaceHashes(state, prevHashes?.existingModules ?? []);

    if (prevHashes && !hasWorkspaceChanged(prevHashes, nextHashes)) {
      return {
        hashes: nextHashes,
        updatedAt: formatCloudTimestamp(new Date()) || '',
        counts: computeCounts(state),
      };
    }

    const wsPath = `workspaces/${uid}`;
    let op: OperationType = OperationType.GET;
    let errorPath = wsPath;
    try {
      const metaRef = doc(db, 'workspaces', uid);
      let metaSnap;
      try {
        metaSnap = await getDocFromServer(metaRef);
      } catch {
        metaSnap = await getDoc(metaRef);
      }

      const metaExists = metaSnap.exists();
      const existingModuleSet = new Set<ModuleKey>(
        metaExists && prevHashes ? prevHashes.existingModules : [],
      );

      // When doing a full/first save against an existing workspace, query which module docs exist
      if (metaExists && (!prevHashes || existingModuleSet.size === 0)) {
        op = OperationType.LIST;
        errorPath = `${wsPath}/modules`;
        const modQuery = query(
          collection(db, 'workspaces', uid, 'modules'),
          where('ownerId', '==', uid),
          limit(20),
        );
        let modSnap;
        try {
          modSnap = await getDocsFromServer(modQuery);
        } catch {
          modSnap = await getDocs(modQuery);
        }
        modSnap.forEach((docSnap) => {
          const id = docSnap.id as ModuleKey;
          if (MODULE_KEYS.includes(id)) {
            existingModuleSet.add(id);
          }
        });
      }

      const batch = writeBatch(db);
      let writeCount = 0;
      const companyName = state.companyName.trim().slice(0, 80) || 'JUST';
      const exchangeRateIqd = Math.min(3000, Math.max(1000, Number(state.exchangeRateIqd) || 1500));

      errorPath = wsPath;
      if (metaExists) {
        if (!prevHashes || prevHashes.meta !== nextHashes.meta) {
          op = OperationType.UPDATE;
          batch.update(metaRef, {
            companyName,
            exchangeRateIqd,
            updatedAt: serverTimestamp(),
          });
          writeCount += 1;
        }
      } else {
        op = OperationType.CREATE;
        batch.set(metaRef, {
          ownerId: uid,
          companyName,
          exchangeRateIqd,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        writeCount += 1;
      }

      for (const key of MODULE_KEYS) {
        const changed =
          !metaExists || !prevHashes || prevHashes.modules[key] !== nextHashes.modules[key];
        const missing = !existingModuleSet.has(key);
        if (!changed && !missing) continue;

        const modRef = doc(db, 'workspaces', uid, 'modules', key);
        const rawItems = Array.isArray(state[key]) ? state[key] : [];
        const items = trimModuleItemsForCloud(key, rawItems);
        errorPath = `${wsPath}/modules/${key}`;

        if (metaExists && existingModuleSet.has(key)) {
          op = OperationType.UPDATE;
          batch.update(modRef, {
            items,
            updatedAt: serverTimestamp(),
          });
        } else {
          op = OperationType.CREATE;
          batch.set(modRef, {
            ownerId: uid,
            moduleName: key,
            items,
            updatedAt: serverTimestamp(),
          });
          existingModuleSet.add(key);
        }
        writeCount += 1;
      }

      if (writeCount > 0) {
        await batch.commit();
      }

      return {
        hashes: {
          ...nextHashes,
          existingModules: Array.from(existingModuleSet),
        },
        updatedAt: formatCloudTimestamp(new Date()) || '',
        counts: computeCounts(state),
      };
    } catch (error) {
      handleFirestoreError(error, op, errorPath);
    }
  });
}

export async function loadWorkspaceFromCloud(
  uid: string,
  baseState: ErpState,
): Promise<CloudWorkspaceResult | null> {
  return withWorkspaceLock(uid, async () => {
    const wsPath = `workspaces/${uid}`;
    let op: OperationType = OperationType.GET;
    let errorPath = wsPath;
    try {
      const metaRef = doc(db, 'workspaces', uid);
      let metaSnap;
      try {
        metaSnap = await getDocFromServer(metaRef);
      } catch {
        metaSnap = await getDoc(metaRef);
      }
      if (!metaSnap.exists()) return null;

      const meta = metaSnap.data() as {
        companyName?: string;
        exchangeRateIqd?: number;
        updatedAt?: unknown;
      };

      op = OperationType.LIST;
      errorPath = `${wsPath}/modules`;
      const modQuery = query(
        collection(db, 'workspaces', uid, 'modules'),
        where('ownerId', '==', uid),
        limit(20),
      );
      let modSnap;
      try {
        modSnap = await getDocsFromServer(modQuery);
      } catch {
        modSnap = await getDocs(modQuery);
      }

      if (modSnap.empty) {
        return null;
      }

      const rawMerged: Partial<ErpState> = {
        companyName: meta.companyName || baseState.companyName,
        exchangeRateIqd:
          typeof meta.exchangeRateIqd === 'number'
            ? meta.exchangeRateIqd
            : baseState.exchangeRateIqd,
      };

      const presentModules: ModuleKey[] = [];
      modSnap.forEach((docSnap) => {
        const d = docSnap.data() as { moduleName?: ModuleKey; items?: unknown[] };
        if (d.moduleName && MODULE_KEYS.includes(d.moduleName) && Array.isArray(d.items)) {
          (rawMerged as Record<string, unknown>)[d.moduleName] = d.items;
          presentModules.push(d.moduleName);
        }
      });

      const merged = normalizeErpState(rawMerged, baseState);
      return {
        state: merged,
        updatedAt: formatCloudTimestamp(meta.updatedAt),
        counts: computeCounts(merged),
        presentModules,
      };
    } catch (error) {
      handleFirestoreError(error, op, errorPath);
    }
  });
}

export function subscribeToWorkspace(
  uid: string,
  baseState: ErpState,
  onUpdate: (result: CloudWorkspaceResult) => void,
): () => void {
  const modQuery = query(
    collection(db, 'workspaces', uid, 'modules'),
    where('ownerId', '==', uid),
    limit(20),
  );

  const unsubscribe = onSnapshot(
    modQuery,
    (modSnap) => {
      if (modSnap.empty) return;

      const rawMerged: Partial<ErpState> = {
        companyName: baseState.companyName,
        exchangeRateIqd: baseState.exchangeRateIqd,
      };

      const presentModules: ModuleKey[] = [];
      modSnap.forEach((docSnap) => {
        const d = docSnap.data() as { moduleName?: ModuleKey; items?: unknown[] };
        if (d.moduleName && MODULE_KEYS.includes(d.moduleName) && Array.isArray(d.items)) {
          (rawMerged as Record<string, unknown>)[d.moduleName] = d.items;
          presentModules.push(d.moduleName);
        }
      });

      const merged = normalizeErpState(rawMerged, baseState);
      onUpdate({
        state: merged,
        updatedAt: formatCloudTimestamp(new Date()) || '',
        counts: computeCounts(merged),
        presentModules,
      });
    },
    (error) => {
      console.error('Realtime sync error:', error);
    },
  );

  return unsubscribe;
}
