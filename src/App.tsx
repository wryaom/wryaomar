import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AppViewId,
  BranchId,
  ChatSession,
  CurrencyCode,
  DashboardTabId,
  DateRangeId,
  ErpState,
  SaleInvoice,
  UserRole,
} from './types/erp';
import { EMPTY_ERP_STATE, REFERENCE_TODAY } from './data/seedData';
import { getExpiringProducts } from './utils/analytics';
import {
  loadAutoBackupEnabled,
  loadErpState,
  loadTheme,
  resetErpState,
  saveAutoBackupEnabled,
  saveErpState,
  saveTheme,
} from './utils/storage';
import {
  appendBackupSnapshot,
  BackupHistoryState,
  captureSafetySnapshot,
  createBackupSnapshot,
  EMPTY_BACKUP_HISTORY,
  prepareRestoreFromSnapshot,
} from './utils/backupHistory';
import {
  loadBackupHistory,
  saveBackupHistory,
} from './utils/backupHistoryStore';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  CloudSnapshotHashes,
  getWorkspaceHashes,
  hasWorkspaceChanged,
  loadOrCreateUserProfile,
  loadWorkspaceFromCloud,
  subscribeToWorkspace,
  saveWorkspaceToCloud,
  updateUserRoleAndBranch,
  WorkspaceCounts,
} from './services/firestoreSync';
import { TopBar } from './components/TopBar';
import { AppLauncher } from './components/AppLauncher';
import { DashboardViews } from './components/DashboardViews';
import { AiAssistantView } from './components/AiAssistantView';
import { OperationalModules } from './components/OperationalModules';
import { PosView } from './components/PosView';
import { BranchComparisonView } from './components/BranchComparisonView';
import { InvoicePrintModal } from './components/InvoicePrintModal';
import { CloudAuthModal, CloudSyncStatus } from './components/CloudAuthModal';

export default function App() {
  const [state, setState] = useState<ErpState>(() => loadErpState());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [activeView, setActiveView] = useState<AppViewId>('dashboard');
  const [activeTab, setActiveTab] = useState<DashboardTabId>('sales');
  const [branch, setBranch] = useState<BranchId>('all');
  const [dateRange, setDateRange] = useState<DateRangeId>('month');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [launcherOpen, setLauncherOpen] = useState(false);

  // Cloud auth, role-based access, sync & printable invoice modal state
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('admin');
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(() => loadAutoBackupEnabled());
  const [cloudReadyUid, setCloudReadyUid] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState('');
  const [cloudCounts, setCloudCounts] = useState<WorkspaceCounts | null>(null);
  const [cloudConflict, setCloudConflict] = useState(false);
  const [printInvoice, setPrintInvoice] = useState<SaleInvoice | null>(null);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryState>(EMPTY_BACKUP_HISTORY);
  const [backupHistoryLoaded, setBackupHistoryLoaded] = useState(false);

  const stateRef = useRef<ErpState>(state);
  const backupHistoryRef = useRef<BackupHistoryState>(backupHistory);
  const skipNextAutoHistoryRef = useRef(false);
  const historyTimerRef = useRef<number | null>(null);
  const lastSyncedHashesRef = useRef<CloudSnapshotHashes | null>(null);
  const initializedUidRef = useRef<string | null>(null);
  const pendingBackupTimerRef = useRef<number | null>(null);
  const seedHashesRef = useRef<CloudSnapshotHashes>(getWorkspaceHashes(EMPTY_ERP_STATE));

  function commitBackupHistory(next: BackupHistoryState) {
    backupHistoryRef.current = next;
    setBackupHistory(next);
    void saveBackupHistory(next);
  }

  function clearPendingAutoHistory() {
    if (historyTimerRef.current !== null) {
      window.clearTimeout(historyTimerRef.current);
      historyTimerRef.current = null;
    }
  }

  function clearPendingAutoBackup() {
    if (pendingBackupTimerRef.current !== null) {
      window.clearTimeout(pendingBackupTimerRef.current);
      pendingBackupTimerRef.current = null;
    }
  }

  useEffect(() => {
    stateRef.current = state;
    saveErpState(state);
  }, [state]);

  useEffect(() => {
    saveAutoBackupEnabled(autoBackupEnabled);
  }, [autoBackupEnabled]);

  // Hydrate persistent backup history from IndexedDB on startup
  useEffect(() => {
    let active = true;
    void loadBackupHistory().then((loaded) => {
      if (!active) return;
      if (loaded.snapshots.length === 0) {
        const baseline = createBackupSnapshot(stateRef.current, 'initial', {
          note: 'دۆخی سەرەتایی کاتی کردنەوەی سیستەم',
        });
        const next = appendBackupSnapshot(loaded, baseline);
        commitBackupHistory(next);
      } else {
        backupHistoryRef.current = loaded;
        setBackupHistory(loaded);
      }
      setBackupHistoryLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Automatically record deduplicated history snapshots after edits settle
  useEffect(() => {
    if (!backupHistoryLoaded) return;
    if (skipNextAutoHistoryRef.current) {
      skipNextAutoHistoryRef.current = false;
      return;
    }
    clearPendingAutoHistory();
    historyTimerRef.current = window.setTimeout(() => {
      historyTimerRef.current = null;
      const snap = createBackupSnapshot(stateRef.current, 'auto');
      const next = appendBackupSnapshot(backupHistoryRef.current, snap);
      if (next !== backupHistoryRef.current) {
        commitBackupHistory(next);
      }
    }, 4000);
    return () => clearPendingAutoHistory();
  }, [state, backupHistoryLoaded]);

  useEffect(() => {
    saveTheme(theme);
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Lock background scroll while any full-screen dialog is open
  const anyOverlayOpen = launcherOpen || cloudModalOpen || printInvoice !== null;
  useEffect(() => {
    if (!anyOverlayOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyOverlayOpen]);

  // Sync browser/mobile hardware Back button with modals and module navigation
  const navStateRef = useRef({ launcherOpen, cloudModalOpen, printInvoice, activeView });
  const prevDepthRef = useRef(0);
  const fromPopStateRef = useRef(false);

  useEffect(() => {
    navStateRef.current = { launcherOpen, cloudModalOpen, printInvoice, activeView };
    const depth =
      (activeView !== 'dashboard' ? 1 : 0) +
      (launcherOpen ? 1 : 0) +
      (cloudModalOpen ? 1 : 0) +
      (printInvoice ? 1 : 0);

    if (fromPopStateRef.current) {
      fromPopStateRef.current = false;
      prevDepthRef.current = depth;
      return;
    }

    if (depth > prevDepthRef.current) {
      try {
        window.history.pushState({ justNav: depth }, '');
      } catch {
        // Ignore restricted history environments
      }
    }
    prevDepthRef.current = depth;
  }, [launcherOpen, cloudModalOpen, printInvoice, activeView]);

  useEffect(() => {
    function handlePopState() {
      const cur = navStateRef.current;
      if (cur.printInvoice) {
        fromPopStateRef.current = true;
        setPrintInvoice(null);
      } else if (cur.cloudModalOpen) {
        fromPopStateRef.current = true;
        setCloudModalOpen(false);
      } else if (cur.launcherOpen) {
        fromPopStateRef.current = true;
        setLauncherOpen(false);
      } else if (document.querySelector('[data-just-module-modal="true"]')) {
        // Handled by the open module modal's own popstate listener
        return;
      } else if (cur.activeView !== 'dashboard') {
        fromPopStateRef.current = true;
        setActiveView('dashboard');
      }
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        clearPendingAutoBackup();
        initializedUidRef.current = null;
        lastSyncedHashesRef.current = null;
        setCloudReadyUid(null);
        setLastSyncedAt(null);
        setCloudCounts(null);
        setCloudConflict(false);
        setSyncStatus('idle');
        setSyncMessage('');
        return;
      }

      if (initializedUidRef.current === nextUser.uid) {
        return;
      }
      initializedUidRef.current = nextUser.uid;
      setSyncStatus('saving');

      try {
        const profile = await loadOrCreateUserProfile(
          nextUser.uid,
          nextUser.displayName || nextUser.email || 'بەکارهێنەری JUST',
        );
        setRole(profile.role);
        if (profile.branchId !== 'all') {
          setBranch(profile.branchId);
        }

        const cloudResult = await loadWorkspaceFromCloud(nextUser.uid, EMPTY_ERP_STATE);
        if (cloudResult) {
          const localHashes = getWorkspaceHashes(stateRef.current);
          const cloudHashes = getWorkspaceHashes(cloudResult.state, cloudResult.presentModules);
          const localIsFreshSeed = !hasWorkspaceChanged(seedHashesRef.current, localHashes);
          const matchesCloud = !hasWorkspaceChanged(cloudHashes, localHashes);

          setCloudCounts(cloudResult.counts);
          setLastSyncedAt(cloudResult.updatedAt);

          if (localIsFreshSeed || matchesCloud) {
            lastSyncedHashesRef.current = cloudHashes;
            setCloudConflict(false);
            if (!matchesCloud) {
              setState(cloudResult.state);
            }
            setSyncStatus('saved');
            setSyncMessage('داتاکانت لە هەور هاوکات کران و باکئەپی ئۆتۆماتیکی چالاکە.');
          } else {
            // Preserve local offline edits instead of silently wiping them with older cloud data
            lastSyncedHashesRef.current = cloudHashes;
            setCloudConflict(true);
            setSyncStatus('pending');
            setSyncMessage('داتای ئەم ئامێرە جیاوازە لە هەور. تکایە یەکێکیان هەڵبژێرە.');
          }
          setCloudReadyUid(nextUser.uid);
          // چالاککردنی هاوکاتبوونی ڕاستەوخۆ (Real-time Sync)
        subscribeToWorkspace(nextUser.uid, EMPTY_ERP_STATE, (liveResult) => {
          const liveHashes = getWorkspaceHashes(liveResult.state, liveResult.presentModules);
          const localHashes = getWorkspaceHashes(stateRef.current);
          if (hasWorkspaceChanged(liveHashes, localHashes)) {
            lastSyncedHashesRef.current = liveHashes;
            setCloudCounts(liveResult.counts);
            setLastSyncedAt(liveResult.updatedAt);
            setCloudConflict(false);
            setState(liveResult.state);
            setSyncStatus('saved');
          }
        });
        } else if (loadAutoBackupEnabled()) {
          const saved = await saveWorkspaceToCloud(nextUser.uid, stateRef.current, { forceFull: true });
          lastSyncedHashesRef.current = saved.hashes;
          setCloudCounts(saved.counts);
          setLastSyncedAt(saved.updatedAt);
          setCloudConflict(false);
          setSyncStatus('saved');
          setSyncMessage('یەکەم باکئەپی ئۆتۆماتیکی بە سەرکەوتوویی دروست کرا.');
          setCloudReadyUid(nextUser.uid);
        } else {
          setSyncStatus('idle');
          setCloudReadyUid(nextUser.uid);
        }
      } catch {
        setCloudReadyUid(nextUser.uid);
        setSyncStatus('error');
        setSyncMessage('پەیوەندی بە هەور نەکرا. گۆڕانکارییەکان لەسەر ئامێرەکە پارێزراون.');
      }
    });
    return () => unsub();
  }, []);

  // Automatic debounced incremental cloud backup when signed in
  const activeUid = user?.uid ?? null;
  useEffect(() => {
    if (!activeUid || cloudReadyUid !== activeUid || !autoBackupEnabled || cloudConflict) {
      return;
    }

    const nextHashes = getWorkspaceHashes(state, lastSyncedHashesRef.current?.existingModules ?? []);
    if (!hasWorkspaceChanged(lastSyncedHashesRef.current, nextHashes)) {
      return;
    }

    clearPendingAutoBackup();
    setSyncStatus('pending');

    pendingBackupTimerRef.current = window.setTimeout(async () => {
      pendingBackupTimerRef.current = null;
      setSyncStatus('saving');
      try {
        const saved = await saveWorkspaceToCloud(activeUid, stateRef.current, {
          previousHashes: lastSyncedHashesRef.current,
        });
        lastSyncedHashesRef.current = saved.hashes;
        setCloudCounts(saved.counts);
        setLastSyncedAt(saved.updatedAt);
        setSyncStatus('saved');
        setSyncMessage('باکئەپی ئۆتۆماتیکی نوێ کرایەوە.');
      } catch {
        setSyncStatus('error');
        setSyncMessage('باکئەپی ئۆتۆماتیکی سەرکەوتوو نەبوو. کلیک لە «دووبارە پاشەکەوت» بکە.');
      }
    }, 2500);

    return () => clearPendingAutoBackup();
  }, [state, activeUid, cloudReadyUid, autoBackupEnabled, cloudConflict]);

  const lowStockCount = state.products.filter((p) => p.stockQty <= p.minStockQty).length;
  const overdueDebtCount = state.customers.filter((c) => c.debtUsd > 0).length;
  const expiringCount = getExpiringProducts(state.products, branch, 30).length;

  function handleUpdateState(updater: (prev: ErpState) => ErpState) {
    setState((prev) => updater(prev));
  }

  function handleUpdateChatSessions(sessions: ChatSession[]) {
    setState((prev) => ({ ...prev, chatSessions: sessions }));
  }

  function handleResetDemoData() {
    clearPendingAutoHistory();
    const { nextHistory } = captureSafetySnapshot(
      backupHistoryRef.current,
      stateRef.current,
      'before_reset',
      { note: 'دۆخی پێش ڕێکخستنەوەی داتا' },
    );
    commitBackupHistory(nextHistory);
    skipNextAutoHistoryRef.current = true;
    setState(resetErpState());
  }

  function handleRestoreJsonState(nextState: ErpState, fileName: string) {
    clearPendingAutoHistory();
    const { nextHistory: withSafety } = captureSafetySnapshot(
      backupHistoryRef.current,
      stateRef.current,
      'before_json_restore',
      { note: `پێش گەڕاندنەوەی ${fileName}` },
    );
    const restoredSnap = createBackupSnapshot(nextState, 'json_restore', {
      note: `فایل: ${fileName}`,
    });
    commitBackupHistory(appendBackupSnapshot(withSafety, restoredSnap, { allowDuplicate: true }));
    skipNextAutoHistoryRef.current = true;
    setState(nextState);
  }

  function handleCreateManualSnapshot(note: string) {
    clearPendingAutoHistory();
    const snap = createBackupSnapshot(stateRef.current, 'manual', {
      note: note.trim() || undefined,
      pinned: true,
    });
    commitBackupHistory(appendBackupSnapshot(backupHistoryRef.current, snap, { allowDuplicate: true }));
  }

  function handleRestoreSnapshot(snapshotId: string) {
    clearPendingAutoHistory();
    const result = prepareRestoreFromSnapshot(
      backupHistoryRef.current,
      stateRef.current,
      snapshotId,
    );
    if (!result) return;
    commitBackupHistory(result.nextHistory);
    skipNextAutoHistoryRef.current = true;
    setState(result.restoredState);
  }

  function handleReturnToLatest() {
    const anchorId = backupHistoryRef.current.returnToLatestId;
    if (!anchorId) return;
    handleRestoreSnapshot(anchorId);
  }

  function handleTogglePinSnapshot(snapshotId: string) {
    const current = backupHistoryRef.current;
    commitBackupHistory({
      ...current,
      snapshots: current.snapshots.map((s) =>
        s.id === snapshotId ? { ...s, pinned: !s.pinned } : s,
      ),
    });
  }

  function handleDeleteSnapshot(snapshotId: string) {
    const current = backupHistoryRef.current;
    if (snapshotId === current.returnToLatestId) return;
    commitBackupHistory({
      ...current,
      snapshots: current.snapshots.filter((s) => s.id !== snapshotId),
    });
  }

  function handlePosCompleteSale(invoice: SaleInvoice) {
    const debtAdded = Math.max(0, invoice.totalUsd - invoice.paidUsd);
    const qtyByProduct = new Map<string, number>();
    for (const item of invoice.items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + item.qty);
    }

    setState((prev) => ({
      ...prev,
      invoices: [invoice, ...prev.invoices],
      products: prev.products.map((p) => {
        const soldQty = qtyByProduct.get(p.id);
        return soldQty ? { ...p, stockQty: Math.max(0, p.stockQty - soldQty) } : p;
      }),
      customers: prev.customers.map((c) =>
        c.id === invoice.customerId
          ? {
              ...c,
              debtUsd: c.debtUsd + debtAdded,
              totalPurchasedUsd: c.totalPurchasedUsd + invoice.totalUsd,
              invoiceCount: c.invoiceCount + 1,
              lastActivityDate: REFERENCE_TODAY,
            }
          : c,
      ),
      cashTransactions:
        invoice.paidUsd > 0 && prev.safes[0]
          ? [
              {
                id: `ct-${Date.now()}`,
                date: REFERENCE_TODAY,
                branchId: invoice.branchId,
                safeId: prev.safes[0].id,
                safeName: prev.safes[0].name,
                direction: 'in',
                category: 'فرۆشی خێرا (POS)',
                partyName: invoice.customerName,
                amountUsd: invoice.paidUsd,
                note: `پسوولەی ${invoice.invoiceNo}`,
              },
              ...prev.cashTransactions,
            ]
          : prev.cashTransactions,
      safes:
        invoice.paidUsd > 0
          ? prev.safes.map((s, idx) =>
              idx === 0 ? { ...s, balance: s.balance + invoice.paidUsd } : s,
            )
          : prev.safes,
    }));

    setPrintInvoice(invoice);
  }

  async function handleSignIn() {
    setSyncing(true);
    setSyncMessage('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await loadOrCreateUserProfile(
        cred.user.uid,
        cred.user.displayName || cred.user.email || 'بەکارهێنەری JUST',
      );
      setRole(profile.role);
      setSyncMessage('چوونەژوورەوە بە سەرکەوتوویی تەواو بوو.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleSignOut() {
    setSyncing(true);
    setSyncMessage('');
    try {
      await signOut(auth);
      setRole('admin');
      setLastSyncedAt(null);
      setSyncMessage('لە هەژمارەکەت دەرچوویت.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleSaveCloud() {
    if (!user) return;
    clearPendingAutoBackup();
    setSyncing(true);
    setSyncStatus('saving');
    setSyncMessage('');
    try {
      const saved = await saveWorkspaceToCloud(user.uid, stateRef.current, {
        forceFull: cloudConflict || syncStatus === 'error' || !lastSyncedHashesRef.current,
        previousHashes: lastSyncedHashesRef.current,
      });
      lastSyncedHashesRef.current = saved.hashes;
      setCloudCounts(saved.counts);
      setCloudConflict(false);
      setCloudReadyUid(user.uid);
      setLastSyncedAt(saved.updatedAt);
      setSyncStatus('saved');
      setSyncMessage('هەموو داتاکان بە سەرکەوتوویی لە هەور پاشەکەوت کران.');
    } catch (err) {
      setSyncStatus('error');
      throw err;
    } finally {
      setSyncing(false);
    }
  }

  async function handleLoadCloud() {
    if (!user) return;
    clearPendingAutoBackup();
    setSyncing(true);
    setSyncStatus('saving');
    setSyncMessage('');
    try {
      const cloudResult = await loadWorkspaceFromCloud(user.uid, EMPTY_ERP_STATE);
      if (cloudResult) {
        const localHashes = getWorkspaceHashes(stateRef.current);
        const cloudHashes = getWorkspaceHashes(cloudResult.state, cloudResult.presentModules);
        if (hasWorkspaceChanged(localHashes, cloudHashes)) {
          clearPendingAutoHistory();
          const { nextHistory: withSafety } = captureSafetySnapshot(
            backupHistoryRef.current,
            stateRef.current,
            'before_cloud_restore',
            { note: 'دۆخی پێش هێنانەوە لە هەور' },
          );
          const cloudSnap = createBackupSnapshot(cloudResult.state, 'cloud_restore', {
            note: 'هێنراوەتەوە لە پاشەکەوتی هەوری',
          });
          commitBackupHistory(appendBackupSnapshot(withSafety, cloudSnap, { allowDuplicate: true }));
          skipNextAutoHistoryRef.current = true;
        }
        lastSyncedHashesRef.current = cloudHashes;
        setState(cloudResult.state);
        setCloudCounts(cloudResult.counts);
        setCloudConflict(false);
        setCloudReadyUid(user.uid);
        setLastSyncedAt(cloudResult.updatedAt);
        setSyncStatus('saved');
        setSyncMessage('هەموو داتاکان بە سەرکەوتوویی لە هەور هێنرانەوە و دۆخی پێشووت لە مێژوو پارێزرا.');
      } else {
        setSyncStatus('idle');
        setSyncMessage('هیچ پاشەکەوتێکی هەوری بۆ ئەم هەژمارە نەدۆزرایەوە.');
      }
    } catch (err) {
      setSyncStatus('error');
      throw err;
    } finally {
      setSyncing(false);
    }
  }

  function handleChangeRole(nextRole: UserRole) {
    setRole(nextRole);
    if (nextRole === 'cashier' && activeView === 'settings-module') {
      setActiveView('pos-module');
    }
    if (user) {
      void updateUserRoleAndBranch(
        user.uid,
        user.displayName || user.email || 'بەکارهێنەری JUST',
        nextRole,
        branch,
      ).catch(() => {
        // Ignore background profile update errors
      });
    }
  }

  const printCustomer = printInvoice
    ? state.customers.find((c) => c.id === printInvoice.customerId)
    : undefined;

  return (
    <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#121212] text-[#0F172A] dark:text-[#F4F4F5] transition-colors">
      <TopBar
        activeView={activeView}
        activeTab={activeTab}
        branch={branch}
        lowStockCount={lowStockCount}
        overdueDebtCount={overdueDebtCount}
        expiringCount={expiringCount}
        user={user}
        onSelectTab={setActiveTab}
        onNavigateView={setActiveView}
        onBranchChange={setBranch}
        onOpenLauncher={() => setLauncherOpen(true)}
        onOpenCloudModal={() => setCloudModalOpen(true)}
      />

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        {activeView === 'dashboard' && (
          <DashboardViews
            state={state}
            activeTab={activeTab}
            branch={branch}
            dateRange={dateRange}
            currency={currency}
            theme={theme}
            onDateRangeChange={setDateRange}
            onCurrencyChange={setCurrency}
            onNavigateView={setActiveView}
          />
        )}

        {activeView === 'ai' && (
          <AiAssistantView
            state={state}
            onUpdateSessions={handleUpdateChatSessions}
            onBack={() => setActiveView('dashboard')}
          />
        )}

        {activeView === 'pos-module' && (
          <PosView
            state={state}
            branch={branch}
            currency={currency}
            onCompleteSale={handlePosCompleteSale}
            onBack={() => setActiveView('dashboard')}
          />
        )}

        {activeView === 'branches-module' && (
          <BranchComparisonView
            state={state}
            dateRange={dateRange}
            currency={currency}
            theme={theme}
            onBack={() => setActiveView('dashboard')}
          />
        )}

        {activeView !== 'dashboard' &&
          activeView !== 'ai' &&
          activeView !== 'pos-module' &&
          activeView !== 'branches-module' && (
            <OperationalModules
              view={activeView}
              state={state}
              branch={branch}
              currency={currency}
              role={role}
              onUpdateState={handleUpdateState}
              onResetDemoData={handleResetDemoData}
              onPrintInvoice={setPrintInvoice}
              onOpenPos={() => setActiveView('pos-module')}
              onBack={() => setActiveView('dashboard')}
              backupHistory={backupHistory}
              onCreateSnapshot={handleCreateManualSnapshot}
              onRestoreSnapshot={handleRestoreSnapshot}
              onReturnToLatest={handleReturnToLatest}
              onTogglePinSnapshot={handleTogglePinSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              onRestoreJsonState={handleRestoreJsonState}
            />
          )}
      </main>

      <AppLauncher
        open={launcherOpen}
        theme={theme}
        activeView={activeView}
        role={role}
        onClose={() => setLauncherOpen(false)}
        onSelectView={setActiveView}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <InvoicePrintModal
        invoice={printInvoice}
        customer={printCustomer}
        exchangeRateIqd={state.exchangeRateIqd}
        onClose={() => setPrintInvoice(null)}
      />

      <CloudAuthModal
        open={cloudModalOpen}
        user={user}
        role={role}
        syncing={syncing}
        syncStatus={syncStatus}
        autoBackupEnabled={autoBackupEnabled}
        lastSyncedAt={lastSyncedAt}
        syncMessage={syncMessage}
        cloudCounts={cloudCounts}
        localCounts={{
          invoices: state.invoices.length,
          products: state.products.length,
          customers: state.customers.length,
        }}
        cloudConflict={cloudConflict}
        historyCount={backupHistory.snapshots.length}
        canReturnToLatest={Boolean(backupHistory.returnToLatestId)}
        onClose={() => setCloudModalOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSaveCloud={handleSaveCloud}
        onLoadCloud={handleLoadCloud}
        onToggleAutoBackup={setAutoBackupEnabled}
        onChangeRole={handleChangeRole}
        onOpenBackupHistory={() => {
          setCloudModalOpen(false);
          setActiveView('settings-module');
        }}
        onReturnToLatest={handleReturnToLatest}
      />
    </div>
  );
}
