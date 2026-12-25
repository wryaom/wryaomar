import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ERP_STATE } from '../data/seedData';
import {
  appendBackupSnapshot,
  captureSafetySnapshot,
  computeSnapshotDiff,
  createBackupSnapshot,
  EMPTY_BACKUP_HISTORY,
  prepareRestoreFromSnapshot,
} from './backupHistory';

test('createBackupSnapshot deep-clones state so later mutations do not corrupt history', () => {
  const mutable = structuredClone(INITIAL_ERP_STATE);
  const snap = createBackupSnapshot(mutable, 'manual', {
    id: 'snap-1',
    createdAt: '2026-12-23T10:00:00.000Z',
    note: '  پێش گۆڕینی نرخ  ',
  });

  mutable.exchangeRateIqd = 1650;
  mutable.invoices.pop();

  assert.equal(snap.state.exchangeRateIqd, INITIAL_ERP_STATE.exchangeRateIqd);
  assert.equal(snap.state.invoices.length, INITIAL_ERP_STATE.invoices.length);
  assert.equal(snap.note, 'پێش گۆڕینی نرخ');
  assert.equal(snap.pinned, true);
});

test('appendBackupSnapshot deduplicates identical auto snapshots while keeping manual ones', () => {
  const s1 = createBackupSnapshot(INITIAL_ERP_STATE, 'auto', { id: 'a1' });
  const s2 = createBackupSnapshot(INITIAL_ERP_STATE, 'auto', { id: 'a2' });
  const manual = createBackupSnapshot(INITIAL_ERP_STATE, 'manual', { id: 'm1' });

  let history = appendBackupSnapshot(EMPTY_BACKUP_HISTORY, s1);
  history = appendBackupSnapshot(history, s2);
  assert.equal(history.snapshots.length, 1);

  history = appendBackupSnapshot(history, manual);
  assert.equal(history.snapshots.length, 2);
  assert.equal(history.snapshots[0].id, 'm1');
});

test('lossless time-travel: go back twice then return to latest keeps every version and edits', () => {
  const v1 = structuredClone(INITIAL_ERP_STATE);
  v1.exchangeRateIqd = 1480;
  const v2 = structuredClone(INITIAL_ERP_STATE);
  v2.exchangeRateIqd = 1500;
  const v3 = structuredClone(INITIAL_ERP_STATE);
  v3.exchangeRateIqd = 1550;

  let history = EMPTY_BACKUP_HISTORY;
  history = appendBackupSnapshot(history, createBackupSnapshot(v1, 'auto', { id: 'snap-v1', createdAt: '2026-12-20T10:00:00.000Z' }));
  history = appendBackupSnapshot(history, createBackupSnapshot(v2, 'auto', { id: 'snap-v2', createdAt: '2026-12-21T10:00:00.000Z' }));
  history = appendBackupSnapshot(history, createBackupSnapshot(v3, 'auto', { id: 'snap-v3', createdAt: '2026-12-22T10:00:00.000Z' }));

  // Step 1: Go back from v3 -> v2
  const backToV2 = prepareRestoreFromSnapshot(history, v3, 'snap-v2', {
    nowIso: '2026-12-23T12:00:00.000Z',
    makeId: () => 'safety-latest',
  });
  assert.ok(backToV2);
  assert.equal(backToV2.restoredState.exchangeRateIqd, 1500);
  assert.equal(backToV2.returnedToLatest, false);
  assert.equal(backToV2.nextHistory.returnToLatestId, 'safety-latest');

  // Step 2: Go even further back from v2 -> v1 (must keep original returnToLatestId!)
  const backToV1 = prepareRestoreFromSnapshot(backToV2.nextHistory, backToV2.restoredState, 'snap-v1', {
    nowIso: '2026-12-23T12:05:00.000Z',
    makeId: () => 'safety-v2',
  });
  assert.ok(backToV1);
  assert.equal(backToV1.restoredState.exchangeRateIqd, 1480);
  assert.equal(backToV1.nextHistory.returnToLatestId, 'safety-latest');

  // Step 3: Edit while viewing v1, then return to latest (edits must be preserved as a safety snapshot!)
  const editedOnV1 = structuredClone(backToV1.restoredState);
  editedOnV1.exchangeRateIqd = 1495;
  const returnLatest = prepareRestoreFromSnapshot(
    backToV1.nextHistory,
    editedOnV1,
    backToV1.nextHistory.returnToLatestId!,
    {
      nowIso: '2026-12-23T12:10:00.000Z',
      makeId: () => 'safety-edited-v1',
    },
  );
  assert.ok(returnLatest);
  assert.equal(returnLatest.returnedToLatest, true);
  assert.equal(returnLatest.restoredState.exchangeRateIqd, 1550);
  assert.equal(returnLatest.nextHistory.returnToLatestId, null);
  assert.ok(
    returnLatest.nextHistory.snapshots.some(
      (s) => s.id === 'safety-edited-v1' && s.state.exchangeRateIqd === 1495,
    ),
  );
});

test('appendBackupSnapshot preserves pinned and returnToLatest snapshots when trimming', () => {
  let history = EMPTY_BACKUP_HISTORY;
  const pinnedSnap = createBackupSnapshot(
    { ...INITIAL_ERP_STATE, exchangeRateIqd: 1410 },
    'manual',
    { id: 'pinned-old', pinned: true },
  );
  history = appendBackupSnapshot(history, pinnedSnap);

  const anchor = captureSafetySnapshot(
    history,
    { ...INITIAL_ERP_STATE, exchangeRateIqd: 1420 },
    'before_reset',
    { id: 'anchor-id' },
  );
  history = anchor.nextHistory;

  for (let i = 0; i < 10; i += 1) {
    history = appendBackupSnapshot(
      history,
      createBackupSnapshot(
        { ...INITIAL_ERP_STATE, exchangeRateIqd: 1500 + i },
        'auto',
        { id: `auto-${i}` },
      ),
      { maxSnapshots: 5 },
    );
  }

  assert.ok(history.snapshots.some((s) => s.id === 'pinned-old'));
  assert.ok(history.snapshots.some((s) => s.id === 'anchor-id'));
});

test('computeSnapshotDiff reports accurate record deltas and exchange rate changes', () => {
  const target = structuredClone(INITIAL_ERP_STATE);
  target.invoices = target.invoices.slice(0, target.invoices.length - 2);
  target.products = [...target.products, target.products[0]];
  target.exchangeRateIqd = 1525;

  const diff = computeSnapshotDiff(INITIAL_ERP_STATE, target);
  assert.equal(diff.invoices, -2);
  assert.equal(diff.products, 1);
  assert.equal(diff.customers, 0);
  assert.equal(diff.exchangeRateChanged, true);
  assert.equal(diff.fromRate, 1500);
  assert.equal(diff.toRate, 1525);
});
