import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectBackupPayload,
  formatBytes,
  getBackupReminderStatus,
  validateBackupPayload,
} from './storage';

test('formatBytes formats storage sizes into human-readable units', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(12 * 1024 * 1024), '12 MB');
  assert.equal(formatBytes(null), 'Unavailable');
});

test('getBackupReminderStatus identifies never, ok, and due states', () => {
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  assert.equal(getBackupReminderStatus(null, now).level, 'never');

  const twoDaysAgo = now - 2 * 24 * 60 * 60 * 1000;
  const recent = getBackupReminderStatus(twoDaysAgo, now);
  assert.equal(recent.level, 'ok');
  assert.equal(recent.daysSinceBackup, 2);

  const nineDaysAgo = now - 9 * 24 * 60 * 60 * 1000;
  const overdue = getBackupReminderStatus(nineDaysAgo, now);
  assert.equal(overdue.level, 'due');
  assert.equal(overdue.daysSinceBackup, 9);
});

test('buildProjectBackupPayload and validateBackupPayload round-trip cleanly', () => {
  const payload = buildProjectBackupPayload(
    { title: 'Dusk at the Crimson Pier' },
    { chapters: [], scenes: [] },
    '2026-12-15T12:00:00.000Z'
  );
  assert.equal(payload.format, 'otg-author-backup');
  assert.equal(validateBackupPayload(payload), true);
  assert.equal(validateBackupPayload({ ...payload, format: 'aksara-backup' }), true);
  assert.equal(validateBackupPayload({ format: 'wrong' }), false);
});
